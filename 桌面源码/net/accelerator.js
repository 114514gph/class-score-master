'use strict';
/**
 * 系统级网络加速（Watt Toolkit 本地加速思路的轻量实现）
 * - 对 GitHub / Steam / Google 相关域名做 DNS over HTTPS 解析，把结果写入系统 hosts
 * - 只维护一个带标记的区块，关闭时精确移除，不碰用户其它 hosts 记录
 * - 写入前把原 hosts 备份到应用数据目录，方便手工还原
 * - 需要管理员权限；没有权限时返回 admin 错误，由界面提示
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const https = require('https');

const MARK_START = '# >>> ClassScoreMaster NetAccel >>>';
const MARK_END = '# <<< ClassScoreMaster NetAccel <<<';

// 加速项全开：GitHub、Steam、Google 及其常用子域
const GROUPS = {
  github: [
    'github.com', 'api.github.com', 'raw.githubusercontent.com', 'gist.githubusercontent.com',
    'objects.githubusercontent.com', 'codeload.github.com', 'github.githubassets.com',
    'avatars.githubusercontent.com', 'user-images.githubusercontent.com', 'github.io',
    'githubusercontent.com', 'github-releases.githubusercontent.com'
  ],
  steam: [
    'store.steampowered.com', 'api.steampowered.com', 'steamcommunity.com',
    'steamcdn-a.akamaihd.net', 'cdn.akamai.steamstatic.com', 'media.steampowered.com'
  ],
  google: [
    'google.com', 'www.google.com', 'accounts.google.com', 'apis.google.com',
    'www.gstatic.com', 'fonts.gstatic.com', 'fonts.googleapis.com', 'ajax.googleapis.com',
    'translate.googleapis.com', 'dl.google.com', 'play.google.com', 'storage.googleapis.com',
    'www.youtube.com', 'i.ytimg.com', 'yt3.ggpht.com'
  ],
  huggingface: [
    'huggingface.co', 'hf.co', 'hf.space', 'cdn-lfs.huggingface.co',
    'lj1995-gpt-sovits-proplus.hf.space', 'api-inference.huggingface.co'
  ]
};

function allDomains(){
  return [...GROUPS.github, ...GROUPS.steam, ...GROUPS.google, ...GROUPS.huggingface];
}

function hostsPath(){
  if(process.platform === 'win32'){
    return path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'drivers', 'etc', 'hosts');
  }
  return '/etc/hosts';
}

function backupPath(userDataDir){
  return path.join(userDataDir, 'hosts-backup.txt');
}

async function fetchJson(url, ms = 6000){
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try{
    const res = await fetch(url, { signal: ctrl.signal, headers:{ accept:'application/dns-json' } });
    if(!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  }finally{
    clearTimeout(timer);
  }
}

/** 用 DoH 解析 A 记录；AliDNS 优先，Cloudflare 兜底 */
async function resolveA(domain){
  const urls = [
    'https://dns.alidns.com/resolve?type=A&name=' + encodeURIComponent(domain),
    'https://cloudflare-dns.com/dns-query?type=A&name=' + encodeURIComponent(domain)
  ];
  for(const u of urls){
    try{
      const data = await fetchJson(u);
      const answers = (data && data.Answer) || [];
      for(const a of answers){
        if(a && a.type === 1 && /^\d{1,3}(\.\d{1,3}){3}$/.test(a.data || '')) return a.data;
      }
    }catch(e){}
  }
  return '';
}

async function resolveAll(domains, concurrency = 8){
  const out = new Map();
  let i = 0;
  async function worker(){
    while(i < domains.length){
      const d = domains[i++];
      const ip = await resolveA(d);
      if(ip) out.set(d, ip);
    }
  }
  const n = Math.min(concurrency, domains.length);
  await Promise.all(Array.from({ length:n }, worker));
  return out;
}

/**
 * 校验解析结果：用该 IP 强制解析目标域名，走一次真实 TLS 握手。
 * 被污染的 IP 通常证书不匹配或握手失败，会被丢掉，避免写进 hosts 反而打不开。
 */
function verifyIp(domain, ip, ms = 4500){
  return new Promise(resolve => {
    let done = false;
    const finish = ok => { if(!done){ done = true; resolve(ok); } };
    try{
      const req = https.request({
        host: domain,
        port: 443,
        path: '/',
        method: 'HEAD',
        servername: domain,
        lookup: (hostname, opts, cb) => {
          if(opts && opts.all) return cb(null, [{ address: ip, family: 4 }]);
          return cb(null, ip, 4);
        },
        timeout: ms,
        headers: { 'User-Agent':'ClassScoreMaster-NetAccel' },
        rejectUnauthorized: true
      }, res => {
        res.resume();
        finish(true);
      });
      req.on('timeout', () => { req.destroy(); finish(false); });
      req.on('error', () => finish(false));
      req.end();
    }catch(e){ finish(false); }
  });
}

async function verifyAll(map, concurrency = 16){
  const entries = [...map.entries()];
  const out = new Map();
  let i = 0;
  async function worker(){
    while(i < entries.length){
      const [domain, ip] = entries[i++];
      if(await verifyIp(domain, ip)) out.set(domain, ip);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, worker));
  return out;
}

function readHosts(){
  return fs.readFileSync(hostsPath(), 'utf8');
}

function stripBlock(text){
  const lines = text.split(/\r?\n/);
  const kept = [];
  let inside = false;
  for(const line of lines){
    if(line.trim() === MARK_START){ inside = true; continue; }
    if(line.trim() === MARK_END){ inside = false; continue; }
    if(!inside) kept.push(line);
  }
  while(kept.length && kept[kept.length - 1] === '') kept.pop();
  return kept.join('\r\n') + '\r\n';
}

function writeHosts(text){
  const file = hostsPath();
  try{
    fs.writeFileSync(file, text, 'utf8');
    return true;
  }catch(e){
    if(e && (e.code === 'EPERM' || e.code === 'EACCES')){
      const err = new Error('需要管理员权限才能写入 hosts');
      err.code = 'ADMIN_REQUIRED';
      throw err;
    }
    throw e;
  }
}

function flushDns(){
  try{
    if(process.platform === 'win32') execFile('ipconfig', ['/flushdns'], { windowsHide:true }, () => {});
  }catch(e){}
}

/** 当前是否已经写入了加速区块 */
function status(){
  try{
    return { applied: readHosts().includes(MARK_START), hosts: hostsPath() };
  }catch(e){
    return { applied:false, hosts:hostsPath(), error:String(e && e.message || e) };
  }
}

async function apply(userDataDir){
  const domains = allDomains();
  const raw = await resolveAll(domains);
  if(!raw.size) throw new Error('加速域名解析失败，请检查网络后重试');
  // 只保留 TLS 握手通过、证书匹配的 IP，过滤被污染或失效的地址
  const resolved = await verifyAll(raw);
  const skipped = raw.size - resolved.size;
  if(!resolved.size) throw new Error('解析到的地址全部不可用（可能被污染），已放弃写入');

  const original = readHosts();
  try{
    fs.mkdirSync(userDataDir, { recursive:true });
    fs.writeFileSync(backupPath(userDataDir), original, 'utf8');
  }catch(e){}

  const lines = [MARK_START, '# 由班级积分大师写入，关闭「网络加速」会自动移除', ''];
  const grouped = [
    ['GitHub', GROUPS.github], ['Steam', GROUPS.steam], ['Google', GROUPS.google]
  ];
  for(const [label, list] of grouped){
    const rows = list.filter(d => resolved.has(d));
    if(!rows.length) continue;
    lines.push('# ' + label);
    for(const d of rows) lines.push(resolved.get(d) + ' ' + d);
    lines.push('');
  }
  lines.push(MARK_END);

  const base = stripBlock(original).replace(/\s*$/, '');
  writeHosts(base + '\r\n\r\n' + lines.join('\r\n') + '\r\n');
  flushDns();
  return { ok:true, applied:true, count:resolved.size, skipped, hosts:hostsPath() };
}

async function revert(userDataDir){
  const original = readHosts();
  if(!original.includes(MARK_START)) return { ok:true, applied:false };
  writeHosts(stripBlock(original));
  flushDns();
  return { ok:true, applied:false, hosts:hostsPath() };
}

module.exports = { apply, revert, status, resolveA, resolveAll, verifyIp, verifyAll, GROUPS, allDomains, hostsPath, backupPath };
