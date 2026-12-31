/**
 * 班级积分大师 · 云端同步服务
 * Cloudflare Worker + KV
 *  - 登录 / 注册（首位注册的老师自动成为管理员）
 *  - 电脑端与手机端共用班级数据（加减分、记录、排行榜）
 *  - 删除随机点名记录校验当前登录老师自己的登录密码
 *  - 养宠物：领养 / 喂食（加分）/ 伤心（扣分）/ 抚摸 / 生病 / 死亡 / 3 天冷却
 */
const MOBILE_HTML = __MOBILE_HTML_JSON__;

const SESSION_TTL = 60 * 60 * 24 * 30;
const STATE_KEY = 'state';
const USERS_KEY = 'users';
let opChain = Promise.resolve(); // 同一 isolate 内串行处理写操作，避免连点摸头等并发覆盖

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400'
  };
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders() }
  });
}
function round1(n) { return Math.round((Number(n) || 0) * 10) / 10; }
function now() { return Date.now(); }


/* ===== 宠物属性：不同动物好养程度不同 ===== */
const PET_ATTRS = {
  cat:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  dog:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  rabbit:{ease:'hard', hungerDecay:1.22, hpDecay:1.18, intimacyGain:0.86},
  hamster:{ease:'hard', hungerDecay:1.25, hpDecay:1.15, intimacyGain:0.85},
  panda:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  fox:{ease:'hard', hungerDecay:1.28, hpDecay:1.2, intimacyGain:0.82},
  bear:{ease:'easy', hungerDecay:0.8, hpDecay:0.78, intimacyGain:1.12},
  pig:{ease:'easy', hungerDecay:0.76, hpDecay:0.82, intimacyGain:1.15},
  koala:{ease:'hard', hungerDecay:1.3, hpDecay:1.22, intimacyGain:0.84},
  tiger:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  lion:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  monkey:{ease:'hard', hungerDecay:1.2, hpDecay:1.18, intimacyGain:0.88},
  frog:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  penguin:{ease:'easy', hungerDecay:0.8, hpDecay:0.8, intimacyGain:1.1},
  chick:{ease:'easy', hungerDecay:0.78, hpDecay:0.82, intimacyGain:1.15},
  owl:{ease:'hard', hungerDecay:1.24, hpDecay:1.2, intimacyGain:0.84},
  cow:{ease:'easy', hungerDecay:0.8, hpDecay:0.78, intimacyGain:1.1},
  sheep:{ease:'easy', hungerDecay:0.78, hpDecay:0.8, intimacyGain:1.12},
  mouse:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  whale:{ease:'easy', hungerDecay:0.78, hpDecay:0.76, intimacyGain:1.15},
  octopus:{ease:'hard', hungerDecay:1.28, hpDecay:1.25, intimacyGain:0.82},
  turtle:{ease:'easy', hungerDecay:0.75, hpDecay:0.75, intimacyGain:1.1},
  bee:{ease:'hard', hungerDecay:1.25, hpDecay:1.22, intimacyGain:0.84},
  butterfly:{ease:'hard', hungerDecay:1.3, hpDecay:1.26, intimacyGain:0.8},
  fish:{ease:'easy', hungerDecay:0.8, hpDecay:0.76, intimacyGain:1.12},
  snail:{ease:'easy', hungerDecay:0.76, hpDecay:0.78, intimacyGain:1.15},
  crab:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  unicorn:{ease:'hard', hungerDecay:1.26, hpDecay:1.22, intimacyGain:0.85},
  dragon:{ease:'hard', hungerDecay:1.3, hpDecay:1.26, intimacyGain:0.82},
  dino:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1}
};
const PET_EASE_TEXT = { easy:'好养', normal:'一般', hard:'难养' };
function petAttrOf(kind){
  return PET_ATTRS[String(kind || '')] || PET_ATTRS.cat;
}
function petTraitText(kind){
  const a = petAttrOf(kind);
  const food = a.hungerDecay <= 0.85 ? '小' : a.hungerDecay >= 1.15 ? '大' : '中';
  const body = a.hpDecay <= 0.85 ? '强' : a.hpDecay >= 1.15 ? '弱' : '中';
  const bond = a.intimacyGain >= 1.1 ? '高' : a.intimacyGain <= 0.9 ? '低' : '中';
  return { easeKey:a.ease, ease:PET_EASE_TEXT[a.ease] || '一般', food:food, body:body, bond:bond };
}

/* ===== 节假日 / 宠物有效时钟 ===== */
/* 周末与老师在后台配置的节假日期间，宠物饥饿、生命、生病、死亡冷却与玩具亲密计时全部暂停 */
function normalizeHolidays(raw){
  if(!Array.isArray(raw)) return [];
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const validDate = s => {
    if(!re.test(s)) return false;
    const d = new Date(s + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  };
  const out = [];
  raw.slice(0, 80).forEach((h, i) => {
    if(!h || typeof h !== 'object') return;
    let start = String(h.start || '').slice(0, 10);
    let end = String(h.end || start).slice(0, 10);
    if(!validDate(start) || !validDate(end)) return;
    if(end < start){ const tmp = start; start = end; end = tmp; }
    const name = String(h.name || '假期').trim().slice(0, 20) || '假期';
    out.push({ id: String(h.id || ('h' + (i + 1))).slice(0, 40), name: name, start: start, end: end });
  });
  out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  return out;
}
let PET_HOLIDAYS = [];
function petHolidayList(){
  return Array.isArray(PET_HOLIDAYS) ? PET_HOLIDAYS : [];
}
function petDayKey(ms){
  const d = new Date((Number(ms) || 0) + 8 * 3600 * 1000);
  const p = v => String(v).padStart(2, '0');
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}
function petIsRestDay(ms, holidays){
  const d = new Date((Number(ms) || 0) + 8 * 3600 * 1000);
  const dow = d.getUTCDay();
  if(dow === 0 || dow === 6) return true;
  const key = petDayKey(ms);
  const list = holidays || [];
  for(let i = 0; i < list.length; i++){
    const h = list[i];
    if(h && key >= h.start && key <= h.end) return true;
  }
  return false;
}
/* 统计 [from, to) 内计入宠物成长的有效毫秒数（中国时区 UTC+8 的周末与节假日不算） */
function petActiveMs(from, to, holidays){
  from = Number(from) || 0; to = Number(to) || 0;
  if(!(to > from)) return 0;
  const shift = 8 * 3600 * 1000;
  let cur = from, total = 0, guard = 0;
  while(cur < to && guard++ < 20000){
    const shifted = cur + shift;
    const dayEnd = (Math.floor(shifted / 86400000) + 1) * 86400000 - shift;
    const segEnd = Math.min(to, dayEnd);
    if(segEnd <= cur){ cur = Math.max(cur + 1, dayEnd); continue; }
    if(!petIsRestDay(cur, holidays)) total += segEnd - cur;
    cur = segEnd;
  }
  return total;
}
/* 从真实时间 from 起，向后数 activeMs 有效毫秒，返回对应的真实时间戳 */
function petAddActiveMs(from, activeMs, holidays){
  let cur = Number(from) || 0;
  let left = Math.max(0, Number(activeMs) || 0);
  if(!(left > 0)) return cur;
  const shift = 8 * 3600 * 1000;
  let guard = 0;
  while(left > 1e-6 && guard++ < 20000){
    const shifted = cur + shift;
    const dayEnd = (Math.floor(shifted / 86400000) + 1) * 86400000 - shift;
    if(petIsRestDay(cur, holidays)){
      cur = Math.max(cur + 1, dayEnd);
      continue;
    }
    const avail = Math.max(0, dayEnd - cur);
    if(avail <= 0){ cur = Math.max(cur + 1, dayEnd); continue; }
    if(left <= avail) return cur + left;
    left -= avail;
    cur = dayEnd;
  }
  return cur;
}

/* ===== 宠物养成引擎（电脑端 / 云端 Worker / 手机端共用同一套规则） =====
 * 生命值 hp：生病后持续下降（每 hpMin 分钟掉 1 点，亲密越高掉得越慢，整条生命值约 33~133 有效小时耗尽）；
 *           生命值归零立即死亡（不再等待生病死亡倒计时）。
 * 饥饿值 hunger：喂食（加分）后 30 分钟（有效时间）开始下降；亲密值越高掉得越慢。
 * 亲密值 intimacy：加分 +(分值×2，最少 1，最多 20)；越高饥饿 / 生命掉得越慢；玩具每小时 +1。
 * 加分 = 喂食：所有存活的宠物都吃饱、心情变开心，生病也会痊愈；有食物槽时还会存粮。
 * 扣分 = 伤心：亲密下降；未喂食期间累计扣分满 10 分 → 生病。
 * 年龄：每只宠物记录出生时间 bornAt，按有效时间依次经历 幼年 → 成年 → 中年 → 老年 → 离世；
 *       图标随成长先变大，进入老年后逐渐变小；自然寿命 20 个有效天。
 * 死亡：生命值归零或自然寿终时立即死亡；死亡后可以直接重新领养（更换宠物后的 3 天购买冷却仍保留）。
 * 领养扣 15 积分，积分不够可以扣成负数。
 * 周末、周日与后台配置的节假日：以上计时全部暂停。
 */
var PET_ADOPT_COST = 15;
var PET_MAX = 100;
var PET_BUY_COOLDOWN = 3 * 24 * 3600 * 1000;
var PET_REPLACE_COST = 5;
var PET_ABANDON_COST = 2;
var PET_DAY_MS = 24 * 3600 * 1000;
var PET_STAGES = [
  { id:'baby', name:'幼年', until: 2 * PET_DAY_MS, scaleFrom: 0.56, scaleTo: 0.72 },
  { id:'adult', name:'成年', until: 7 * PET_DAY_MS, scaleFrom: 0.74, scaleTo: 0.86 },
  { id:'middle', name:'中年', until: 13 * PET_DAY_MS, scaleFrom: 0.88, scaleTo: 1.00 },
  { id:'old', name:'老年', until: 20 * PET_DAY_MS, scaleFrom: 1.00, scaleTo: 0.60 }
];
var PET_LIFESPAN_MS = PET_STAGES[PET_STAGES.length - 1].until;
var PET_HUNGER_GRACE = 30 * 60 * 1000;
var PET_SAD_SICK_POINTS = 10;
var PET_ENHANCE_MAX = 30;
var PET_ENHANCE_STEP = 5;
var PET_TROUGH_CAP = 50;
var PET_TROUGH_PER_POINT = 5;
var PET_TROUGH_LOW = 25;
var PET_TROUGH_GOAL = 60;
var PET_TROUGH_RESTORE = 2;
var PET_TOY_PER_HOUR = 1;
var PET_ARMOR_FACTOR = 1.33;
var PET_SHOP_ITEMS = [
  { id:'medicine', name:'强化药水', icon:'💊', price:4, desc:'治愈生病，生命 +30，强化 +5（最高 30）' },
  { id:'armor', name:'盔甲', icon:'🛡️', price:6, desc:'生命消耗 -25%，PK 战力 +15' },
  { id:'toy', name:'玩具', icon:'🧸', price:4, desc:'每小时亲密 +1' },
  { id:'trough', name:'食物槽', icon:'🥣', price:5, desc:'加分时存粮（每分 +5），饥饿低于 25 自动吃' }
];
var PET_SHOP_MAP = {};
PET_SHOP_ITEMS.forEach(it => { PET_SHOP_MAP[it.id] = it; });

function petNum(v, d){
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}
function petClamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
function petRound1(v){ return Math.round(v * 10) / 10; }
function petEquipOf(p){
  const e = p && p.equip && typeof p.equip === 'object' ? p.equip : {};
  return { armor: !!e.armor, toy: !!e.toy, trough: !!e.trough };
}
function petEquipText(p){
  const parts = [];
  if(p && p.enhance > 0) parts.push('强化 +' + p.enhance);
  if(p && p.equip && p.equip.armor) parts.push('盔甲');
  if(p && p.equip && p.equip.toy) parts.push('玩具');
  if(p && p.equip && p.equip.trough) parts.push('食物槽 ' + Math.round(petNum(p.troughFood, 0)) + '/' + PET_TROUGH_CAP);
  return parts.join(' · ');
}

/* 出生时间：旧数据没有 bornAt 时按 adoptedAt / lastTickAt 回退，避免升级后老宠物直接老死 */
function petBornAt(p){
  const b = petNum(p && p.bornAt, 0);
  if(b > 0) return b;
  const a = petNum(p && p.adoptedAt, 0);
  const t = petNum(p && p.lastTickAt, 0);
  return Math.max(0, Math.max(t, a) || a);
}
/* 年龄与成长阶段：按有效时间（周末 / 节假日暂停）推进，图标缩放先变大、老年后再变小 */
function petAgeInfo(p, now){
  const t = Number(now) || Date.now();
  const bornAt = petBornAt(p);
  const ageMs = bornAt > 0 ? Math.max(0, petActiveMs(bornAt, t, petHolidayList())) : 0;
  let idx = PET_STAGES.length - 1;
  for(let i = 0; i < PET_STAGES.length; i++){
    if(ageMs < PET_STAGES[i].until){ idx = i; break; }
  }
  const stage = PET_STAGES[idx];
  const prevUntil = idx > 0 ? PET_STAGES[idx - 1].until : 0;
  const span = Math.max(1, stage.until - prevUntil);
  const progress = Math.max(0, Math.min(1, (ageMs - prevUntil) / span));
  const rawScale = stage.scaleFrom + (stage.scaleTo - stage.scaleFrom) * progress;
  const dead = !!(p && p.dead);
  return {
    stage: stage.id, name: stage.name, index: idx,
    bornAt: bornAt, ageMs: ageMs, progress: progress,
    remainMs: Math.max(0, stage.until - ageMs),
    toNextMs: Math.max(0, stage.until - ageMs),
    toDeathMs: Math.max(0, PET_LIFESPAN_MS - ageMs),
    scale: dead ? Math.max(0.5, Math.min(rawScale, 0.6)) : rawScale,
    dead: dead
  };
}
function petStageName(p, now){ return petAgeInfo(p, now).name; }
function petIconScale(p, now){ return petAgeInfo(p, now).scale; }
function petIconSize(p, base, now){
  const b = Number(base) || 24;
  return Math.max(10, Math.round(b * petIconScale(p, now)));
}
function petSvgFor(p, base, now){
  return petSvg(p && p.kind, petIconSize(p, base, now === undefined ? nowMs() : now));
}
function petBirthText(p){
  const ms = petBornAt(p);
  if(!(ms > 0)) return '未知';
  const d = new Date(ms + 8 * 3600 * 1000);
  const p2 = n => (n < 10 ? '0' : '') + n;
  return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
}
function petFormatAge(ms){
  const totalMin = Math.max(0, Math.floor((Number(ms) || 0) / 60000));
  if(totalMin < 1) return '不到 1 分钟';
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if(d > 0) return d + ' 天 ' + h + ' 小时';
  if(h > 0) return h + ' 小时 ' + m + ' 分钟';
  return m + ' 分钟';
}
function petAgeLineHTML(p, now){
  const age = petAgeInfo(p, now);
  const birth = petBirthText(p);
  if(p && p.dead) return '<div class="pet-age-line">出生 ' + esc(birth) + ' · ' + esc(age.name) + ' · 已离开</div>';
  const nextName = age.index < PET_STAGES.length - 1 ? PET_STAGES[age.index + 1].name : '自然离世';
  return '<div class="pet-age-line">出生 ' + esc(birth) + ' · <b>' + esc(age.name) + '</b> · 已出生 ' + esc(petFormatAge(age.ageMs)) + ' · 距' + esc(nextName) + ' ' + esc(petFormatAge(age.toNextMs)) + '</div>';
}

function normalizePet(p){
  if(!p || typeof p !== 'object') return null;
  const adoptedAt = petNum(p.adoptedAt, 0) || 0;
  return {
    id: String(p.id || ('p' + adoptedAt)),
    kind: String(p.kind || 'cat'),
    name: String(p.name || '').slice(0, 12),
    adoptedAt: adoptedAt,
    bornAt: petNum(p.bornAt, 0),
    lastFedAt: petNum(p.lastFedAt, adoptedAt) || adoptedAt,
    lastPetAt: petNum(p.lastPetAt, 0),
    lastTickAt: petNum(p.lastTickAt, adoptedAt) || adoptedAt,
    hp: petClamp(petRound1(petNum(p.hp, 100)), 0, 100),
    hunger: petClamp(petRound1(petNum(p.hunger, 100)), 0, 100),
    intimacy: petClamp(petRound1(petNum(p.intimacy, 0)), 0, 100),
    mood: (p.mood === 'sad') ? 'sad' : 'happy',
    sadPoints: petNum(p.sadPoints, 0),
    sick: !!p.sick,
    sickAt: petNum(p.sickAt, 0),
    dead: !!p.dead,
    deadAt: petNum(p.deadAt, 0),
    enhance: petClamp(Math.floor(petNum(p.enhance, 0)), 0, PET_ENHANCE_MAX),
    equip: petEquipOf(p),
    troughFood: petClamp(Math.round(petNum(p.troughFood, 0)), 0, PET_TROUGH_CAP),
    toyClock: Math.max(0, petNum(p.toyClock, 0))
  };
}
function normalizePets(arr){
  return Array.isArray(arr) ? arr.map(normalizePet).filter(Boolean) : [];
}

/* 纯函数：按有效经过时间推进一只宠物的饥饿 / 生命 / 生病 / 年龄 / 死亡（不修改原对象） */
function evolvePet(p, now){
  const q = normalizePet(p);
  if(!q) return null;
  /* 旧数据没有 bornAt：按已同步的 lastTickAt / adoptedAt 作为成长起点，不会直接按很久以前领养时间老死 */
  if(!(petNum(q.bornAt, 0) > 0)) q.bornAt = Math.max(petNum(q.lastTickAt, 0), petNum(q.adoptedAt, 0)) || now;
  if(q.dead) return q;
  /* 生命值已经为 0 的宠物直接死亡，不等待任何倒计时 */
  if(petNum(q.hp, 100) <= 0){
    q.dead = true;
    q.deadAt = petNum(q.deadAt, 0) || petNum(q.sickAt, 0) || petNum(q.lastTickAt, 0) || now;
    q.hp = 0; q.sick = false; q.sickAt = 0;
    return q;
  }
  const holidays = petHolidayList();
  /* 寿终时刻先算出，但不提前返回：先模拟饥饿/生病/生命值，最后与 20 个有效天的自然寿终取更早的时间，
     避免长期离线生病的宠物把死亡时间误记为寿终时刻（生命值先归零就是那时死亡）。 */
  const ageActive = petActiveMs(q.bornAt, now, holidays);
  const oldAgeDeathAt = ageActive >= PET_LIFESPAN_MS - 1e-6 ? (petAddActiveMs(q.bornAt, PET_LIFESPAN_MS, holidays) || now) : 0;
  const t = Math.max(petNum(q.lastTickAt, 0), petNum(q.adoptedAt, 0));
  if(!(now > t)){
    if(oldAgeDeathAt){
      q.dead = true; q.deadAt = oldAgeDeathAt; q.hp = 0; q.sick = false; q.sickAt = 0;
    }
    return q;
  }
  const A = petActiveMs(t, now, holidays);
  if(A <= 1e-6){
    q.lastTickAt = now;
    if(oldAgeDeathAt){
      q.dead = true; q.deadAt = oldAgeDeathAt; q.hp = 0; q.sick = false; q.sickAt = 0;
    }
    return q;
  }
  const intimacy = petClamp(petNum(q.intimacy, 0), 0, 100);
  const petAttr = petAttrOf(q.kind);
  const hungMin = (6 + 18 * intimacy / 100) / petAttr.hungerDecay;
  const hpMin = ((20 + 60 * intimacy / 100) / petAttr.hpDecay) * ((q.equip && q.equip.armor) ? PET_ARMOR_FACTOR : 1);
  const lastFed = Math.min(t, petNum(q.lastFedAt, t) || t);
  const activeSinceFedAtTick = petActiveMs(lastFed, t, holidays);
  const graceLeft = Math.max(0, PET_HUNGER_GRACE - activeSinceFedAtTick);
  const decayActive = Math.max(0, A - graceLeft);

  let hunger = petClamp(petNum(q.hunger, 0), 0, 100);
  let hp = petClamp(petNum(q.hp, 100), 0, 100);
  let sick = !!q.sick;
  let sickAt = petNum(q.sickAt, 0);
  let troughFood = petClamp(Math.round(petNum(q.troughFood, 0)), 0, PET_TROUGH_CAP);
  let toyClock = Math.max(0, petNum(q.toyClock, 0));
  let intimacyOut = intimacy;

  /* 玩具：按有效时间累计，满 1 小时加 1 点亲密 */
  if(q.equip && q.equip.toy){
    const prog = toyClock + A;
    const gainHours = Math.floor(prog / 3600000);
    if(gainHours > 0) intimacyOut = Math.min(100, petRound1(intimacyOut + gainHours * PET_TOY_PER_HOUR));
    toyClock = prog % 3600000;
  }else{
    toyClock = 0;
  }

  /* 食物槽：进入新 tick 时如果饥饿已经很低，先自动吃粮 */
  if(q.equip && q.equip.trough && troughFood > 0 && hunger <= PET_TROUGH_LOW + 1e-9){
    const needUnits = Math.max(1, Math.ceil((PET_TROUGH_GOAL - hunger) / PET_TROUGH_RESTORE));
    const eat = Math.min(troughFood, needUnits);
    if(eat > 0){
      troughFood -= eat;
      hunger = Math.min(100, hunger + eat * PET_TROUGH_RESTORE);
    }
  }
  let zeroReached = hunger <= 0;
  let zeroReal = 0;
  let hpZeroReal = 0;
  const hpAtStart = hp;
  if(zeroReached){
    zeroReal = t;
  }else if(decayActive > 0){
    const foodRate = 1 / (hungMin * 60000);
    let rem = decayActive;
    let simPos = 0;
    let guard = 0;
    while(rem > 1e-6 && hunger > 1e-9 && guard++ < 2000){
      const canTrough = !!(q.equip && q.equip.trough && troughFood > 0);
      if(canTrough && hunger <= PET_TROUGH_LOW + 1e-9){
        const needUnits = Math.max(1, Math.ceil((PET_TROUGH_GOAL - hunger) / PET_TROUGH_RESTORE));
        const eat = Math.min(troughFood, needUnits);
        if(eat > 0){
          troughFood -= eat;
          hunger = Math.min(100, hunger + eat * PET_TROUGH_RESTORE);
          continue;
        }
      }
      const target = (canTrough && hunger > PET_TROUGH_LOW) ? PET_TROUGH_LOW : 0;
      const tNeed = (hunger - target) / foodRate;
      if(rem < tNeed - 1e-9){
        hunger = Math.max(0, hunger - rem * foodRate);
        simPos += rem;
        rem = 0;
        if(hunger <= 1e-9){ hunger = 0; zeroReached = true; zeroReal = petAddActiveMs(t, graceLeft + simPos, holidays) || now; }
        break;
      }
      hunger = target;
      rem = Math.max(0, rem - tNeed);
      simPos += tNeed;
      if(target <= 0){
        hunger = 0;
        zeroReached = true;
        zeroReal = petAddActiveMs(t, graceLeft + simPos, holidays) || now;
        break;
      }
      /* 到达食物槽阈值：下一轮循环自动吃粮；若刚好没剩余时间，等下一次 tick 再吃 */
    }
    if(hunger <= 1e-9 && !zeroReached){
      zeroReached = true;
      zeroReal = petAddActiveMs(t, graceLeft + simPos, holidays) || now;
    }
  }

  if(zeroReached && !sick){ sick = true; sickAt = zeroReal || t; }
  /* 生病（饥饿归零或扣分满 10 分）后生命值持续下降，不再按生病时长单独判死 */
  if(sick && hp > 0){
    const hpFrom = Math.max(t, Math.min(now, sickAt || t));
    if(now > hpFrom){
      const hpActive = petActiveMs(hpFrom, now, holidays);
      if(hpActive > 0){
        const hpRate = 1 / (hpMin * 60000);
        hp = Math.max(0, hp - hpActive * hpRate);
        if(hp <= 0){
          hpZeroReal = petAddActiveMs(hpFrom, hpAtStart * hpMin * 60000, holidays) || now;
        }
      }
    }
  }
  let deadAtOut = 0;
  if(hp <= 0){
    deadAtOut = hpZeroReal || (sick ? (sickAt || t) : now) || now;
  }
  /* 自然寿终：满 20 个有效天时生命值归零并立即死亡（如果生命值更早归零，取更早的时间） */
  if(oldAgeDeathAt){
    if(!deadAtOut || oldAgeDeathAt < deadAtOut) deadAtOut = oldAgeDeathAt;
  }
  if(deadAtOut > 0){
    q.dead = true;
    q.deadAt = deadAtOut;
    hp = 0; sick = false;
  }
  q.hunger = petRound1(petClamp(hunger, 0, 100));
  q.hp = petRound1(petClamp(hp, 0, 100));
  q.sick = sick;
  q.sickAt = sick ? sickAt : 0;
  q.intimacy = petRound1(petClamp(intimacyOut, 0, 100));
  q.troughFood = troughFood;
  q.toyClock = toyClock;
  q.lastTickAt = now;
  return q;
}

/* 加分 = 喂食：所有存活宠物都吃饱、开心、病愈；有食物槽的宠物还会存粮 */
function feedPets(stu, delta, now){
  const list = normalizePets(stu.pets);
  const d = Math.max(0, Number(delta) || 0);
  stu.pets = list.map(p => {
    const q = evolvePet(p, now);
    if(q.dead) return q;
    if(q.equip && q.equip.trough && q.troughFood < PET_TROUGH_CAP){
      const add = Math.max(1, Math.round(d * PET_TROUGH_PER_POINT));
      q.troughFood = Math.min(PET_TROUGH_CAP, q.troughFood + add);
    }
    q.hunger = Math.min(100, petRound1(q.hunger + 10 + Math.min(30, d * 2)));
    q.hp = Math.min(100, petRound1(q.hp + Math.max(2, Math.min(20, d))));
    q.intimacy = Math.min(100, petRound1(q.intimacy + Math.max(1, Math.min(20, d * 2)) * petAttrOf(q.kind).intimacyGain));
    if(q.mood !== 'happy' || q.sick) q.mood = 'happy';
    q.sadPoints = 0;
    q.sick = false; q.sickAt = 0;
    q.lastFedAt = now;
    return q;
  });
  return stu.pets;
}

/* 扣分 = 伤心：亲密下降；未喂食期间累计扣分满 10 分就会生病 */
function saddenPets(stu, delta, now){
  const list = normalizePets(stu.pets);
  const d = Math.abs(Number(delta) || 0);
  stu.pets = list.map(p => {
    const q = evolvePet(p, now);
    if(q.dead) return q;
    q.mood = 'sad';
    q.sadPoints = petNum(q.sadPoints, 0) + d;
    q.intimacy = Math.max(0, petRound1(q.intimacy - Math.min(10, 1 + d)));
    if(q.sadPoints >= PET_SAD_SICK_POINTS && !q.sick){ q.sick = true; q.sickAt = now; }
    return q;
  });
  return stu.pets;
}

/* 冷却：生老病死的宠物可以直接重新领养；花 5 积分更换宠物后 3 天内不能再买宠物 */
function petAdoptBlock(stu, now){
  const buyUntil = petNum(stu && stu.petBuyBlockUntil, 0);
  if(now < buyUntil) return { blocked:true, reason:'buy', until:buyUntil, remainMs:buyUntil - now };
  return { blocked:false, reason:'', until:0, remainMs:0 };
}
function petFormatRemain(ms){
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if(d > 0) return d + ' 天 ' + h + ' 小时';
  if(h > 0) return h + ' 小时 ' + m + ' 分钟';
  return m + ' 分钟';
}

/* 每位学生只有第一次领养免费；之后即使宠物离世或被舍弃，再领养都要按价格扣分 */
function petAdoptCountOf(stu){
  const list = normalizePets(stu && stu.pets);
  return Math.max(Math.floor(petNum(stu && stu.petAdoptCount, 0)), list.length > 0 ? 1 : 0);
}
function petFirstFreeUsed(stu){ return petAdoptCountOf(stu) > 0; }

/* 领养：扣 15 分（不够扣成负数）；冷却中拒绝 */
function adoptPetForStudent(stu, kind, now, makeId, cost){
  const block = petAdoptBlock(stu, now);
  if(block.blocked) return { ok:false, error:'更换宠物后要过 3 天才能再买宠物（还剩 ' + petFormatRemain(block.remainMs) + '）' };
  const list = normalizePets(stu.pets);
  const fallback = (typeof cost === 'number' && isFinite(cost)) ? Math.max(0, Math.round(cost)) : PET_ADOPT_COST;
  const prevCount = petAdoptCountOf(stu);
  const firstFree = prevCount === 0;
  const price = firstFree ? 0 : fallback;
  const pet = normalizePet({
    id:'p' + now.toString(36) + (makeId ? makeId() : Math.random().toString(36).slice(2, 7)),
    kind:String(kind || 'cat'),
    name:'',
    adoptedAt:now, bornAt:now, lastFedAt:now, lastPetAt:0, lastTickAt:now,
    hp:100, hunger:100, intimacy:0, mood:'happy', sadPoints:0,
    sick:false, sickAt:0, dead:false, deadAt:0
  });
  stu.pets = list.concat([pet]);
  stu.petAdoptCount = prevCount + 1;
  stu.score = petRound1(petNum(stu.score, 0) - price);
  return { ok:true, pet:pet, cost:price, free:firstFree };
}

/* 花 5 积分更换已有宠物，之后 3 天内不能买宠物 */
function petReplaceForStudent(stu, petId, newKind, now){
  const list = normalizePets(stu.pets);
  const target = list.find(p => String(p.id) === String(petId));
  if(!target) return { ok:false, error:'没有找到这只宠物' };
  if(target.dead) return { ok:false, error:'这只宠物已经离开了' };
  const kind = String(newKind || '');
  if(!PET_ATTRS[kind]) return { ok:false, error:'宠物种类不正确' };
  if(kind === target.kind) return { ok:false, error:'已经是这种宠物' };
  const oldKind = target.kind;
  target.kind = kind;
  stu.pets = list;
  stu.score = petRound1(petNum(stu.score, 0) - PET_REPLACE_COST);
  stu.petBuyBlockUntil = Math.max(petNum(stu.petBuyBlockUntil, 0), now + PET_BUY_COOLDOWN);
  return { ok:true, pet:target, oldKind:oldKind, cost:PET_REPLACE_COST, blockUntil:stu.petBuyBlockUntil };
}

/* 花 2 积分舍弃已有宠物：移除宠物，保留历史领养次数（之后领养不再免费） */
function petAbandonForStudent(stu, petId, now, classZoo){
  const list = normalizePets(stu.pets);
  const idx = list.findIndex(p => String(p.id) === String(petId));
  if(idx < 0) return { ok:false, error:'没有找到这只宠物' };
  const target = list[idx];
  if(target.dead) return { ok:false, error:'这只宠物已经离开了' };
  const oldKind = target.kind;
  const hadCount = petAdoptCountOf(stu);
  list.splice(idx, 1);
  stu.petAdoptCount = Math.max(1, hadCount);
  stu.pets = list;
  stu.score = petRound1(petNum(stu.score, 0) - PET_ABANDON_COST);
  if(classZoo && Array.isArray(classZoo.items)){
    classZoo.items = classZoo.items.filter(it => !(it && String(it.ownerId) === String(stu.id) && String(it.petId) === String(petId)));
  }
  return { ok:true, pet:target, oldKind:oldKind, cost:PET_ABANDON_COST };
}

/* 宠物商店：用学生积分兑换道具 */
function petShopBuy(stu, petId, itemId, now){
  const item = PET_SHOP_MAP[String(itemId || '')];
  if(!item) return { ok:false, error:'道具不存在' };
  const list = normalizePets(stu.pets);
  const idx = list.findIndex(p => String(p.id) === String(petId));
  if(idx < 0) return { ok:false, error:'没有找到这只宠物' };
  const q = evolvePet(list[idx], now);
  if(q.dead) return { ok:false, error:'这只宠物已经离开了' };
  if(petNum(stu.score, 0) < item.price) return { ok:false, error:'积分不足，需要 ' + item.price + ' 分' };
  if(item.id === 'medicine'){
    if(q.enhance >= PET_ENHANCE_MAX && q.hp >= 100 && !q.sick) return { ok:false, error:'强化已满，生命也满了' };
    q.enhance = Math.min(PET_ENHANCE_MAX, q.enhance + PET_ENHANCE_STEP);
    q.hp = Math.min(100, petRound1(q.hp + 30));
    q.sick = false; q.sickAt = 0;
    if(q.mood === 'sad') q.mood = 'happy';
  }else if(item.id === 'armor'){
    if(q.equip.armor) return { ok:false, error:'已经装备盔甲' };
    q.equip.armor = true;
  }else if(item.id === 'toy'){
    if(q.equip.toy) return { ok:false, error:'已经有玩具了' };
    q.equip.toy = true;
    q.toyClock = 0;
  }else if(item.id === 'trough'){
    if(q.equip.trough) return { ok:false, error:'已经有食物槽了' };
    q.equip.trough = true;
    q.troughFood = petClamp(Math.round(petNum(q.troughFood, 0)), 0, PET_TROUGH_CAP);
  }
  list[idx] = q;
  stu.pets = list;
  stu.score = petRound1(petNum(stu.score, 0) - item.price);
  return { ok:true, pet:q, cost:item.price, item:item };
}

/* 宠物 PK：按属性、强化、盔甲、亲密与状态算战力，强的一方胜率高，弱的一方仍有 10% 机会 */
function petPkScore(p){
  if(!p || p.dead) return 0;
  const tr = petTraitText(p.kind);
  let score = (tr.body === '强' ? 30 : tr.body === '弱' ? 10 : 20)
    + (tr.food === '小' ? 20 : tr.food === '大' ? 10 : 15)
    + (tr.bond === '高' ? 20 : tr.bond === '低' ? 10 : 15);
  score += petClamp(petNum(p.enhance, 0), 0, PET_ENHANCE_MAX) * 0.6;
  if(p.equip && p.equip.armor) score += 15;
  score += petClamp(petNum(p.intimacy, 0), 0, 100) * 0.1;
  score += petClamp(petNum(p.hp, 0), 0, 100) * 0.05;
  score += petClamp(petNum(p.hunger, 0), 0, 100) * 0.02;
  return Math.round(score * 10) / 10;
}
function petPkCalc(a, b, rng){
  const sa = petPkScore(a), sb = petPkScore(b);
  let pa = 1 / (1 + Math.pow(10, (sb - sa) / 18));
  pa = Math.round(petClamp(pa, 0.1, 0.9) * 1000) / 1000;
  const r = (typeof rng === 'function' ? rng() : Math.random());
  return { scoreA: sa, scoreB: sb, probA: pa, probB: Math.round((1 - pa) * 1000) / 1000, winner: (r < pa) ? 'a' : 'b', roll: r };
}

/* ===== 动物园（电脑端 / 云端 Worker / 手机端共用规则，2.18.0） =====
 * 宠物可送进全班共用的动物园；每分钟有 1 位人机游客参观并积攒金币进度。
 * 普通同学：每 3 小时（180 分钟）1 枚金币（每分钟 1/180 枚）。
 * 班级积分前 N 名（默认 6，0 表示不限制）：宠物也能送进动物园，但收益较慢，
 * 每 7 小时（420 分钟）1 枚金币（每分钟 1/420 枚）。
 * 小数进度用 1260 份进度单位记录（180 与 420 的最小公倍数）：
 * 普通每分钟 +7 单位，较慢每分钟 +3 单位；名次变化时已有进度保留。
 */
const ZOO_NORMAL_PERIOD_MS = 3 * 60 * 60 * 1000;
const ZOO_SLOW_PERIOD_MS = 7 * 60 * 60 * 1000;
const ZOO_COIN_PERIOD_MS = ZOO_NORMAL_PERIOD_MS;
const ZOO_MINUTE_MS = 60 * 1000;
const ZOO_MINUTES_PER_COIN = ZOO_NORMAL_PERIOD_MS / ZOO_MINUTE_MS;
const ZOO_SLOW_MINUTES_PER_COIN = ZOO_SLOW_PERIOD_MS / ZOO_MINUTE_MS;
const ZOO_PROGRESS_UNITS = 1260;
const ZOO_UNITS_PER_MINUTE = ZOO_PROGRESS_UNITS / ZOO_MINUTES_PER_COIN;
const ZOO_SLOW_UNITS_PER_MINUTE = ZOO_PROGRESS_UNITS / ZOO_SLOW_MINUTES_PER_COIN;
const ZOO_VISITOR_PER_MINUTE = 1;
const ZOO_COIN_MAX = 999999;
function zooKeyOf(ownerId, petId){ return String(ownerId) + '|' + String(petId); }
function normalizeZooTopLimit(v){
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? Math.min(999, n) : 6;
}
/* 与排行榜一致的排序：积分高的在前，同分按姓名（再按学号）排，保证“前 N 名”和排行榜一致 */
function zooRankedStudents(students){
  return (Array.isArray(students) ? students : []).slice().sort((a, b) => {
    const ds = petNum(b && b.score, 0) - petNum(a && a.score, 0);
    if(ds) return ds;
    const nc = String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'zh-Hans-CN');
    if(nc) return nc;
    return String((a && a.id) == null ? '' : a.id).localeCompare(String((b && b.id) == null ? '' : b.id));
  });
}
/* 前 N 名学生名次表：ownerId -> { slow:true, rank, limit, name } */
function zooTopRankMap(students, limit){
  const lim = normalizeZooTopLimit(limit);
  const map = Object.create(null);
  if(lim <= 0) return map;
  const list = zooRankedStudents(students);
  list.slice(0, Math.min(lim, list.length)).forEach((s, idx) => {
    map[String(s.id)] = { slow:true, rank:idx + 1, limit:lim, name:String((s && s.name) || '该同学') };
  });
  return map;
}
function zooRankInfo(students, ownerId, limit){
  const lim = normalizeZooTopLimit(limit);
  if(lim <= 0) return { slow:false, rank:0, limit:0, name:'' };
  const map = zooTopRankMap(students, lim);
  const hit = map[String(ownerId)];
  if(hit) return hit;
  const list = zooRankedStudents(students);
  const idx = list.findIndex(s => String(s.id) === String(ownerId));
  return {
    slow:false,
    rank: idx >= 0 ? idx + 1 : 0,
    limit: lim,
    name: idx >= 0 ? String((list[idx] && list[idx].name) || '该同学') : ''
  };
}
function zooIsSlowOwner(students, ownerId, topLimit){
  return !!zooRankInfo(students, ownerId, topLimit).slow;
}
function zooSlowTip(info){
  if(!info || !info.slow) return '';
  return '班级积分前 ' + info.limit + ' 名（' + info.name + ' 目前第 ' + info.rank + ' 名）的宠物可以进动物园，但收益较慢：每 7 小时 1 枚金币（普通为每 3 小时 1 枚）';
}
function zooRateLabel(slow){ return slow ? '收益较慢 · 每 7 小时 1 枚金币' : '普通收益 · 每 3 小时 1 枚金币'; }
/* 进度单位（0–1259）：优先读取新字段 coinUnits，旧数据按原 180 分钟制 coinMin 无损换算 */
function zooUnitsOf(it){
  if(it && it.coinUnits !== undefined && it.coinUnits !== null && it.coinUnits !== ''){
    const u = Number(it.coinUnits);
    if(Number.isFinite(u)) return ((Math.floor(u) % ZOO_PROGRESS_UNITS) + ZOO_PROGRESS_UNITS) % ZOO_PROGRESS_UNITS;
  }
  const cm = Math.max(0, Math.floor(petNum(it && it.coinMin, 0)));
  return ((cm * ZOO_UNITS_PER_MINUTE) % ZOO_PROGRESS_UNITS + ZOO_PROGRESS_UNITS) % ZOO_PROGRESS_UNITS;
}
function emptyZoo(){ return { items: [] }; }
function normalizeZoo(raw){
  const z = emptyZoo();
  const src = raw && typeof raw === 'object' ? raw : {};
  const arr = Array.isArray(src.items) ? src.items : (Array.isArray(src) ? src : []);
  const seen = new Set();
  arr.forEach(it => {
    if(!it || typeof it !== 'object') return;
    const ownerId = String(it.ownerId == null ? '' : it.ownerId).trim();
    const petId = String(it.petId == null ? '' : it.petId).trim();
    if(!ownerId || !petId) return;
    const key = zooKeyOf(ownerId, petId);
    if(seen.has(key)) return;
    seen.add(key);
    const since = Math.max(0, Math.floor(petNum(it.since, 0)));
    const lastTickAt = Math.max(since, Math.floor(petNum(it.lastTickAt, since) || since));
    const coins = Math.max(0, Math.floor(petNum(it.coins, 0)));
    const coinUnits = zooUnitsOf(it);
    const coinMin = Math.floor(coinUnits / ZOO_UNITS_PER_MINUTE);
    const visits = Math.max(0, Math.floor(petNum(it.visits, 0)));
    z.items.push({ ownerId: ownerId, petId: petId, since: since, lastTickAt: lastTickAt, coins: coins, coinMin: coinMin, coinUnits: coinUnits, visits: visits });
  });
  return z;
}
function zooFindStudent(students, ownerId){
  return (Array.isArray(students) ? students : []).find(s => String(s.id) === String(ownerId)) || null;
}
function zooPetEntry(students, ownerId, petId, now){
  const owner = zooFindStudent(students, ownerId);
  if(!owner) return null;
  const t = now === undefined || now === null ? Date.now() : now;
  const pet = normalizePets(owner.pets).map(p => evolvePet(p, t)).find(p => String(p.id) === String(petId));
  if(!pet || pet.dead) return null;
  return { owner: owner, pet: pet };
}
function zooPrune(zoo, students, now){
  if(!zoo || typeof zoo !== 'object') return false;
  if(!Array.isArray(zoo.items)) zoo.items = [];
  const before = zoo.items.length;
  zoo.items = zoo.items.filter(it => {
    if(!it || !zooKeyOf(it.ownerId, it.petId)) return false;
    return !!zooPetEntry(students, it.ownerId, it.petId, now);
  });
  let changed = zoo.items.length !== before;
  zoo.items.forEach(it => {
    if(!(Number(it.lastTickAt) > 0)){
      it.lastTickAt = Math.max(0, petNum(it.since, 0)) || (now || Date.now());
      changed = true;
    }
  });
  return changed;
}
function zooTickOne(it, now, slow){
  if(!it || typeof it !== 'object') return false;
  if(!(Number(it.lastTickAt) > 0)) it.lastTickAt = Math.max(0, petNum(it.since, 0)) || now;
  const elapsed = now - Number(it.lastTickAt || 0);
  if(!(elapsed >= ZOO_MINUTE_MS)) return false;
  const n = Math.floor(elapsed / ZOO_MINUTE_MS);
  if(n <= 0) return false;
  const curCoins = Math.max(0, Math.floor(petNum(it.coins, 0)));
  const curUnits = zooUnitsOf(it);
  const rate = slow ? ZOO_SLOW_UNITS_PER_MINUTE : ZOO_UNITS_PER_MINUTE;
  const totalUnits = curUnits + n * rate;
  const add = Math.floor(totalUnits / ZOO_PROGRESS_UNITS);
  it.coins = Math.min(ZOO_COIN_MAX, curCoins + add);
  it.coinUnits = totalUnits % ZOO_PROGRESS_UNITS;
  it.coinMin = Math.floor(it.coinUnits / ZOO_UNITS_PER_MINUTE);
  it.visits = Math.min(999999999, Math.max(0, Math.floor(petNum(it.visits, 0))) + n * ZOO_VISITOR_PER_MINUTE);
  it.lastTickAt = Number(it.lastTickAt || 0) + n * ZOO_MINUTE_MS;
  return true;
}
function zooTickAll(zoo, students, now, rng, topLimit){
  if(!zoo || typeof zoo !== 'object') return false;
  const z = normalizeZoo(zoo);
  zoo.items = z.items;
  let changed = zooPrune(zoo, students, now);
  const topMap = zooTopRankMap(students, topLimit);
  zoo.items.forEach(it => {
    const slow = !!topMap[String(it.ownerId)];
    if(zooTickOne(it, now, slow)) changed = true;
  });
  return changed;
}
function zooRemainingMs(it, now, slow){
  const t = now || Date.now();
  const last = Number(it && it.lastTickAt) > 0 ? Number(it && it.lastTickAt) : (Number(it && it.since) || t);
  const units = zooUnitsOf(it);
  const need = Math.max(1, ZOO_PROGRESS_UNITS - units);
  const rate = slow ? ZOO_SLOW_UNITS_PER_MINUTE : ZOO_UNITS_PER_MINUTE;
  const mins = Math.ceil(need / rate);
  const elapsed = Math.max(0, t - last);
  const fracMs = elapsed % ZOO_MINUTE_MS;
  return Math.max(0, mins * ZOO_MINUTE_MS - fracMs);
}
function zooWholeCoins(it){ return Math.max(0, Math.floor(petNum(it && it.coins, 0))); }
function zooCoinTotal(it){
  const whole = zooWholeCoins(it);
  return whole + zooUnitsOf(it) / ZOO_PROGRESS_UNITS;
}
function zooCoinValueText(v){
  const n = Math.max(0, Number(v) || 0);
  if(Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}
function zooCoinText(it){ return zooCoinValueText(zooCoinTotal(it)); }
function zooVisibleItems(zoo, students, now, topLimit){
  const z = normalizeZoo(zoo);
  zooTickAll(z, students, now || Date.now(), null, topLimit);
  return z.items.filter(it => !!zooPetEntry(students, it.ownerId, it.petId, now));
}
function zooView(zoo, students, now, topLimit){
  return { items: zooVisibleItems(zoo, students, now || Date.now(), topLimit) };
}
function zooIsInZoo(zoo, ownerId, petId){
  const z = normalizeZoo(zoo);
  const key = zooKeyOf(ownerId, petId);
  return z.items.some(it => zooKeyOf(it.ownerId, it.petId) === key);
}
function zooPlacePet(zoo, students, ownerId, petId, now, topLimit){
  if(!zoo || typeof zoo !== 'object') return { ok:false, error:'动物园不存在' };
  const t = now || Date.now();
  zooTickAll(zoo, students, t, null, topLimit);
  const entry = zooPetEntry(students, ownerId, petId, t);
  if(!entry) return { ok:false, error:'没有找到这只存活的宠物' };
  const key = zooKeyOf(ownerId, petId);
  if(zoo.items.some(it => zooKeyOf(it.ownerId, it.petId) === key)) return { ok:true, already:true, msg:'这只宠物已经在动物园里了' };
  const info = zooRankInfo(students, ownerId, topLimit);
  zoo.items.push({ ownerId:String(ownerId), petId:String(petId), since:t, lastTickAt:t, coins:0, coinMin:0, coinUnits:0, visits:0 });
  return {
    ok:true,
    slow: !!info.slow,
    rank: info.rank || 0,
    limit: info.limit || 0,
    msg: info.slow ? '已把宠物送进动物园（前 ' + info.limit + ' 名收益较慢：每 7 小时 1 枚金币）' : '已把宠物送进动物园'
  };
}
function zooRemovePet(zoo, students, ownerId, petId){
  if(!zoo || typeof zoo !== 'object') return { ok:false, error:'动物园不存在' };
  const z = normalizeZoo(zoo);
  const key = zooKeyOf(ownerId, petId);
  const before = z.items.length;
  z.items = z.items.filter(it => zooKeyOf(it.ownerId, it.petId) !== key);
  zoo.items = z.items;
  if(before === z.items.length) return { ok:true, msg:'宠物不在动物园里' };
  return { ok:true, msg:'已把宠物接回' };
}
function zooExchangeable(it){
  return !!it && Number.isInteger(Number(it.coins)) && Number(it.coins) >= 1;
}
/* 兑换：清洗到当前时间，按整金币兑换（1 金币 = 1 积分），不足 1 金币的进度保留。 */
function zooExchangeForStudent(zoo, students, ownerId, petId, now, topLimit){
  if(!zoo || typeof zoo !== 'object') return { ok:false, error:'动物园不存在' };
  const t = now || Date.now();
  zooTickAll(zoo, students, t, null, topLimit);
  const key = zooKeyOf(ownerId, petId);
  const it = zoo.items.find(x => zooKeyOf(x.ownerId, x.petId) === key);
  if(!it) return { ok:false, error:'宠物不在动物园里' };
  const entry = zooPetEntry(students, ownerId, petId, t);
  if(!entry) return { ok:false, error:'这只宠物已经离开了' };
  const coins = Math.floor(petNum(it.coins, 0));
  if(!zooExchangeable(it) || coins < 1) return { ok:false, error:'金币还没攒满 1 枚，暂时不能兑换' };
  it.coins = 0;
  entry.owner.score = petRound1(petNum(entry.owner.score, 0) + coins);
  feedPets(entry.owner, coins, t);
  return { ok:true, coins:coins, owner:entry.owner, pet:entry.pet, msg:'已兑换 ' + coins + ' 积分到 ' + entry.owner.name + ' 的账上' };
}

/* 状态：dead / sick / hungry / sad / happy */
function petKindOfName(id){
  const names = {cat:'橘猫',dog:'小狗',rabbit:'兔子',hamster:'仓鼠',panda:'熊猫',fox:'狐狸',bear:'小熊',pig:'小猪',koala:'考拉',tiger:'老虎',lion:'狮子',monkey:'猴子',frog:'青蛙',penguin:'企鹅',chick:'小鸡',owl:'猫头鹰',cow:'奶牛',sheep:'绵羊',mouse:'老鼠',whale:'鲸鱼',octopus:'章鱼',turtle:'乌龟',bee:'蜜蜂',butterfly:'蝴蝶',fish:'小鱼',snail:'蜗牛',crab:'螃蟹',unicorn:'独角兽',dragon:'小龙',dino:'小恐龙'};
  return names[String(id || '')] || '宠物';
}
function petStatusOf(p){
  if(p.dead) return 'dead';
  if(p.sick) return 'sick';
  if(p.hunger <= 0) return 'hungry';
  if(p.mood === 'sad') return 'sad';
  return 'happy';
}
function petBubbleText(p, scene, rand){
  const r = rand || Math.random;
  const list = PET_PHRASES[scene] || PET_PHRASES.pet;
  return list[Math.floor(r() * list.length) % list.length];
}

async function readJSON(env, key, fallback) {
  try {
    const v = await env.KV.get(key, 'json');
    return v == null ? fallback : v;
  } catch (e) { return fallback; }
}
async function writeJSON(env, key, value, opts) {
  await env.KV.put(key, JSON.stringify(value), opts || {});
}

const DEFAULT_SHOP = { avatar: 25, name: 20, pet: 15 };
function normalizeShop(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const pick = (v, d) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= 0 && n <= 999 ? n : d;
  };
  return { avatar: pick(src.avatar, DEFAULT_SHOP.avatar), name: pick(src.name, DEFAULT_SHOP.name), pet: pick(src.pet, DEFAULT_SHOP.pet) };
}
function emptyState() {
  return { students: [], records: [], history: [], addItems: null, subItems: null, version: 0, updatedAt: 0, className: '默认班级', shop: { ...DEFAULT_SHOP }, zoo: emptyZoo(), zooTopLimit: 6, pureMode: false, holidays: [] };
}
/* ===== 多班级：每个班级使用独立 KV 状态键；默认班级沿用 state 键兼容旧数据 ===== */
const CLASSES_KEY = 'classes';
function normClassId(id){
  const s = String(id == null ? '' : id).trim();
  return /^[A-Za-z0-9_-]{1,40}$/.test(s) ? s : 'default';
}
function classStateKey(id){
  const cid = normClassId(id);
  return cid === 'default' ? STATE_KEY : 'state:' + cid;
}
function sanitizeClassName(name){
  return String(name == null ? '' : name).trim().slice(0, 20);
}
function newClassId(){
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return 'c' + Array.from(bytes, b => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
}
async function getClassMeta(env){
  let meta = await readJSON(env, CLASSES_KEY, null);
  if(!meta || !Array.isArray(meta.list) || !meta.list.length){
    const legacy = await readJSON(env, STATE_KEY, null);
    const legacyName = sanitizeClassName(legacy && legacy.className) || '默认班级';
    meta = { list: [{ id: 'default', name: legacyName, createdAt: (legacy && Number(legacy.updatedAt)) || now() }], activeClassId: 'default' };
    await writeJSON(env, CLASSES_KEY, meta);
  }
  const seen = new Set();
  meta.list = meta.list.filter(c => c && c.id).map(c => ({
    id: normClassId(c.id),
    name: sanitizeClassName(c.name) || '默认班级',
    createdAt: Math.max(0, Number(c.createdAt) || 0) || now()
  })).filter(c => { if(seen.has(c.id)) return false; seen.add(c.id); return true; });
  if(!meta.list.length) meta.list = [{ id:'default', name:'默认班级', createdAt:now() }];
  if(!meta.activeClassId || !meta.list.some(c => c.id === meta.activeClassId)) meta.activeClassId = meta.list[0].id;
  return meta;
}
async function ensureClass(env, rawId, rawName){
  const meta = await getClassMeta(env);
  const cid = rawId ? normClassId(rawId) : meta.activeClassId || 'default';
  const name = sanitizeClassName(rawName);
  let entry = meta.list.find(c => c.id === cid);
  if(!entry){
    entry = { id:cid, name:name || (cid === 'default' ? '默认班级' : '新班级'), createdAt:now() };
    meta.list.push(entry);
    await writeJSON(env, CLASSES_KEY, meta);
  } else if(name && name !== entry.name){
    entry.name = name;
    await writeJSON(env, CLASSES_KEY, meta);
  }
  return cid;
}
async function listClasses(env){
  const meta = await getClassMeta(env);
  const out = [];
  for(const c of meta.list){
    const st = await readJSON(env, classStateKey(c.id), null);
    const students = st && Array.isArray(st.students) ? st.students.length : 0;
    out.push({
      id: c.id,
      name: sanitizeClassName(st && st.className) || c.name || '默认班级',
      createdAt: c.createdAt || 0,
      updatedAt: (st && Number(st.updatedAt)) || 0,
      studentCount: students
    });
  }
  return { list: out, activeClassId: meta.activeClassId || (out[0] && out[0].id) || 'default' };
}
async function resolveClassId(env, classId){
  const raw = String(classId == null ? '' : classId).trim();
  if(raw) return normClassId(raw);
  const meta = await getClassMeta(env);
  return normClassId(meta.activeClassId);
}
async function getState(env, classId) {
  const cid = await resolveClassId(env, classId);
  const st = await readJSON(env, classStateKey(cid), null);
  if (!st || typeof st !== 'object'){ const empty = emptyState(); empty.classId = cid; return empty; }
  if (!Array.isArray(st.students)) st.students = [];
  if (!Array.isArray(st.records)) st.records = [];
  if (!Array.isArray(st.history)) st.history = [];
  if (typeof st.version !== 'number') st.version = 0;
  st.shop = normalizeShop(st.shop);
  st.zooTopLimit = normalizeZooTopLimit(st.zooTopLimit);
  st.pureMode = !!st.pureMode;
  st.holidays = normalizeHolidays(st.holidays);
  PET_HOLIDAYS = st.holidays;
  st.students.forEach(s => {
    s.pets = normalizePets(s.pets);
    s.petAdoptCount = Math.max(Math.floor(petNum(s.petAdoptCount, 0)), s.pets.length > 0 ? 1 : 0);
    s.petBuyBlockUntil = petNum(s.petBuyBlockUntil, 0);
  });
  st.zoo = normalizeZoo(st.zoo);
  zooTickAll(st.zoo, st.students, now(), Math.random, st.zooTopLimit);
  st.classId = cid;
  return st;
}
async function saveState(env, st, classId) {
  const cid = normClassId(classId || st.classId || 'default');
  st.classId = cid;
  st.version = (Number(st.version) || 0) + 1;
  st.updatedAt = now();
  if (st.records.length > 300) st.records = st.records.slice(-300);
  if (st.history.length > 1500) st.history = st.history.slice(-1500);
  st.holidays = normalizeHolidays(st.holidays);
  PET_HOLIDAYS = st.holidays;
  st.zoo = normalizeZoo(st.zoo);
  await writeJSON(env, classStateKey(cid), st);
  return st;
}

function newToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
function newSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
async function hashPassword(password, salt) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(String(password)), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 60000, hash: 'SHA-256' }, key, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
}
async function createSession(env, user) {
  const token = newToken();
  await writeJSON(env, 'sess:' + token, { name: user.name, role: user.role }, { expirationTtl: SESSION_TTL });
  return token;
}
async function authUser(request, env) {
  const header = request.headers.get('Authorization') || '';
  const m = header.match(/^Bearer\s+([a-f0-9]{32,})$/i);
  if (!m) return null;
  const sess = await readJSON(env, 'sess:' + m[1], null);
  if (!sess) return null;
  return { ...sess, token: m[1] };
}
async function requireAuth(request, env) {
  const user = await authUser(request, env);
  if (!user) return null;
  return user;
}
async function getUsers(env) {
  const users = await readJSON(env, USERS_KEY, []);
  return Array.isArray(users) ? users : [];
}

function petViewOfStudent(s, t) {
  const pets = normalizePets(s.pets).map(p => evolvePet(p, t));
  return { ...s, pets, petAdoptCount:Math.max(Math.floor(petNum(s.petAdoptCount, 0)), pets.length > 0 ? 1 : 0), petBuyBlockUntil:petNum(s.petBuyBlockUntil, 0) };
}
function publicState(st, extra) {
  const t = now();
  st.holidays = normalizeHolidays(st.holidays);
  PET_HOLIDAYS = st.holidays;
  const students = st.students.map(s => petViewOfStudent(s, t));
  return {
    ok: true,
    classId: st.classId || 'default',
    version: st.version,
    updatedAt: st.updatedAt,
    className: st.className || '默认班级',
    serverTime: t,
    students: students,
    records: st.records,
    history: st.history,
    addItems: st.addItems,
    subItems: st.subItems,
    shop: normalizeShop(st.shop),
    zooTopLimit: normalizeZooTopLimit(st.zooTopLimit),
    pureMode: !!st.pureMode,
    zoo: zooView(st.zoo, st.students, t, normalizeZooTopLimit(st.zooTopLimit)),
    holidays: st.holidays,
    ...extra
  };
}
function sanitizeInitial(v) {
  const s = String(v || '').toUpperCase();
  return /^[A-Z]$/.test(s) ? s : '#';
}
const SURNAME_GROUPS = {
  A:'安艾敖阿奥',
  B:'白包鲍毕卞邴薄卜步别暴贝贲边柏班巴',
  C:'曹岑柴常车陈成程池充储楚褚淳从崔蔡苍巢晁昌',
  D:'戴邓狄刁丁董窦都杜段堵端东党但',
  E:'鄂',
  F:'范方房费冯凤伏扶符傅富封丰樊法奉',
  G:'甘高郜戈葛耿弓公龚巩勾古谷顾关管桂郭国盖干',
  H:'韩郝何贺洪侯后胡花华桓黄惠霍红弘宦衡呼海哈和',
  J:'姬吉纪季蓟冀贾简江姜蒋焦金靳荆井景居鞠巨晋郏汲嵇计家',
  K:'康柯孔寇匡夔阚亢况空',
  L:'赖蓝郎劳雷冷黎李利厉连廉梁廖林蔺凌刘柳龙娄卢鲁陆路逯吕栾罗骆隆闾郦',
  M:'马毛茅梅蒙孟糜米宓苗闵明莫牟牧慕满麻',
  N:'那倪聂宁牛农钮南年能',
  O:'欧区',
  P:'潘庞裴彭皮平蒲濮浦逄朴',
  Q:'戚齐祁钱强乔秦邱裘曲屈瞿全权却钦漆亓阙覃仇',
  R:'冉任荣茹阮芮汝',
  S:'沙单商赏邵佘申沈盛施石时史舒帅双水司松宋苏宿隋孙索韶山',
  T:'谈汤唐陶滕田通童涂屠拓台太',
  W:'万汪王危韦卫魏温文闻翁巫邬吴伍武乌沃蔚微',
  X:'小奚郗习席夏鲜咸相向项萧谢辛邢幸熊徐许胥薛荀轩西',
  Y:'严言阎颜晏燕羊阳杨姚叶伊易殷尹应雍尤于余俞虞禹郁喻元袁岳云越阴印养游有乐',
  Z:'臧曾翟詹张章赵甄郑支钟周朱诸祝庄卓訾宗邹祖左宰湛仲战查'
};
const COMPOUND_INITIALS = {
  '欧阳':'O','司马':'S','上官':'S','夏侯':'X','诸葛':'Z','闻人':'W','东方':'D','赫连':'H',
  '皇甫':'H','尉迟':'Y','公羊':'G','澹台':'T','公冶':'G','宗政':'Z','濮阳':'P','淳于':'C',
  '单于':'C','太叔':'T','申屠':'S','公孙':'G','仲孙':'Z','轩辕':'X','令狐':'L','钟离':'Z',
  '宇文':'Y','长孙':'Z','慕容':'M','鲜于':'X','闾丘':'L','司徒':'S','司空':'S','亓官':'Q',
  '司寇':'S','子车':'Z','颛孙':'Z','端木':'D','巫马':'W','公西':'G','漆雕':'Q','乐正':'Y',
  '壤驷':'R','公良':'G','拓跋':'T','夹谷':'J','宰父':'Z','谷梁':'G','段干':'D','百里':'B',
  '东郭':'D','南门':'N','呼延':'H','羊舌':'Y','微生':'W','梁丘':'L','左丘':'Z','东门':'D',
  '西门':'X','南宫':'N','第五':'D'
};
const SURNAME_PY = {"谭": "t", "檀": "t", "邰": "t", "曾": "z", "单": "s", "解": "x", "仇": "q", "区": "o", "查": "z", "朴": "p", "乐": "y", "盖": "g", "缪": "m", "覃": "q", "召": "s", "繁": "p", "员": "y", "尉": "y", "秘": "b", "冼": "x", "折": "s", "都": "d", "隗": "w", "郇": "x", "郗": "x", "逄": "p", "仉": "z", "佴": "n", "幺": "y", "长": "z", "重": "c", "种": "c", "祭": "z", "藏": "z", "相": "x", "能": "n", "阚": "k", "訾": "z", "过": "g", "华": "h", "任": "r", "燕": "y", "纪": "j", "舍": "s", "万": "w", "句": "g", "勾": "g", "费": "f", "宓": "m", "那": "n", "蕃": "p", "缴": "j"};
const SURNAME_MAP = {};
Object.keys(SURNAME_GROUPS).forEach(k => { for (const ch of SURNAME_GROUPS[k]) SURNAME_MAP[ch] = k; });
function initialForName(name) {
  const n = String(name || '').trim();
  if (!n) return '#';
  if (/^[A-Za-z]/.test(n)) return n[0].toUpperCase();
  const two = n.slice(0, 2);
  if (COMPOUND_INITIALS[two]) return COMPOUND_INITIALS[two];
  const py = SURNAME_PY[n[0]];
  if (py) return py[0].toUpperCase();
  return SURNAME_MAP[n[0]] || '#';
}

function initialFor(student) {
  return sanitizeInitial(student.initial);
}

async function handleRegister(request, env) {
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  const password = String(body.password || '');
  if (!name || name.length > 20) return json({ ok: false, error: '请输入老师姓名（20 字以内）' }, 400);
  if (password.length < 6) return json({ ok: false, error: '密码至少 6 位' }, 400);
  const users = await getUsers(env);
  if (users.some(u => u.name === name)) return json({ ok: false, error: '这个名字已经注册，请直接登录' }, 400);
  const salt = newSalt();
  const hash = await hashPassword(password, salt);
  const isFirst = users.length === 0;
  const user = { name, salt, hash, role: isFirst ? 'admin' : 'teacher', createdAt: now() };
  users.push(user);
  await writeJSON(env, USERS_KEY, users);
  const token = await createSession(env, user);
  return json({ ok: true, token, name, role: user.role, isAdmin: isFirst, first: isFirst });
}

async function handleLogin(request, env) {
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  const password = String(body.password || '');
  const users = await getUsers(env);
  const user = users.find(u => u.name === name);
  if (!user) return json({ ok: false, error: '没有找到这位老师，请先注册' }, 401);
  const hash = await hashPassword(password, user.salt);
  if (hash !== user.hash) return json({ ok: false, error: '密码不正确' }, 401);
  const token = await createSession(env, user);
  return json({ ok: true, token, name, role: user.role, isAdmin: user.role === 'admin' });
}

async function verifyPasswordOf(env, name, password) {
  const users = await getUsers(env);
  const u = users.find(x => x.name === name);
  if (!u) return false;
  const hash = await hashPassword(String(password || ''), u.salt);
  return hash === u.hash;
}

async function handleOp(request, env, user) {
  const body = await request.json().catch(() => ({}));
  await ensureClass(env, body.classId, '');
  const st = await getState(env, body.classId);
  const type = String(body.type || '');
  zooTickAll(st.zoo, st.students, now(), Math.random, st.zooTopLimit);

  if (st.pureMode && (type === 'petShop' || type === 'zooPlace' || type === 'zooRemove' || type === 'zooExchange')) {
    return json({ ok: false, error: '纯净模式下已关闭该功能' }, 403);
  }

  if (type === 'pureMode') {
    if (typeof body.pureMode !== 'boolean') return json({ ok: false, error: '纯净模式参数无效' }, 400);
    st.pureMode = body.pureMode;
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'score') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const delta = round1(body.delta);
    if (!delta) return json({ ok: false, error: '分数不能为 0' }, 400);
    s.score = round1((Number(s.score) || 0) + delta);
    const petAt = now();
    if (delta > 0) feedPets(s, delta, petAt);
    else saddenPets(s, delta, petAt);
    if (body.initial && !s.initial) s.initial = initialFor(body);
    const rec = {
      rid, time: Number(body.time) || now(), name: s.name, studentId: s.id,
      item: String(body.item || '自定义').slice(0, 30), delta: delta,
      initial: s.initial || initialFor(body)
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'pick') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const rec = {
      rid, time: Number(body.time) || now(), kind: 'pick',
      name: String(body.name || '').slice(0, 120), studentId: null,
      item: String(body.item || '随机点名').slice(0, 40), delta: 0,
      initial: '#', undeletable: true
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'shop') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const kind = String(body.shopKind || '');
    const price = normalizeShop(st.shop);
    if (!['avatar', 'name', 'combo'].includes(kind)) return json({ ok: false, error: '兑换类型不正确' }, 400);
    const cost = kind === 'avatar' ? price.avatar : kind === 'name' ? price.name : (price.avatar + price.name);
    if ((Number(s.score) || 0) < cost) return json({ ok: false, error: '积分不足：需要 ' + cost + ' 分' }, 409);
    let newName = s.name;
    let newNick = s.nickname || '';
    let newAvatar = s.avatar;
    if (kind === 'name' || kind === 'combo') {
      const hasNickField = Object.prototype.hasOwnProperty.call(body, 'nickname');
      newNick = String((hasNickField ? body.nickname : body.name) || '').trim().slice(0, 20);
      if (hasNickField && typeof body.name === 'string') {
        const realName = body.name.trim().slice(0, 20);
        if (!realName) return json({ ok: false, error: '姓名不能为空' }, 400);
        newName = realName;
      }
      if (!newNick) return json({ ok: false, error: '昵称不能为空' }, 400);
      if (newNick === newName) return json({ ok: false, error: '昵称不能和姓名相同' }, 400);
      if (st.students.some(x => String(x.id) !== String(s.id) && x.name === newName)) {
        return json({ ok: false, error: '已存在同名学生，请换一个姓名' }, 409);
      }
      if (st.students.some(x => String(x.id) !== String(s.id) && (x.name === newNick || String(x.nickname || '') === newNick))) {
        return json({ ok: false, error: '该昵称已被其他同学使用，请换一个昵称' }, 409);
      }
    }
    if (kind === 'avatar' || kind === 'combo') {
      const av = body.avatar;
      if (av === null) {
        newAvatar = null;
      } else if (av && typeof av === 'object') {
        if (av.type === 'image' && typeof av.src === 'string' && /^data:image\/(png|jpe?g|webp);base64,/i.test(av.src) && av.src.length <= 400000) {
          newAvatar = { type: 'image', src: av.src };
        } else if (av.type === 'color' && /^#[0-9a-fA-F]{6}$/.test(String(av.color || ''))) {
          newAvatar = { type: 'color', color: String(av.color) };
        } else {
          return json({ ok: false, error: '头像格式不正确' }, 400);
        }
      } else if (av !== undefined) {
        return json({ ok: false, error: '头像格式不正确' }, 400);
      }
    }
    s.score = round1((Number(s.score) || 0) - cost);
    s.name = newName;
    s.nickname = newNick;
    s.avatar = newAvatar;
    s.initial = initialForName(s.name);
    const item = kind === 'avatar' ? '积分商店 · 换头像' : kind === 'name' ? '积分商店 · 换昵称' : '积分商店 · 换头像+换昵称';
    st.records.forEach(r => {
      if (String(r.studentId) === String(s.id)) { r.name = s.name; r.initial = s.initial; }
    });
    st.history.forEach(r => {
      if (String(r.studentId) === String(s.id)) { r.name = s.name; r.initial = s.initial; }
    });
    const rec = {
      rid, time: Number(body.time) || now(), kind: 'shop', locked: true,
      name: s.name, studentId: s.id, item, delta: -cost,
      initial: s.initial, shopKind: kind, cost
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'shopPrice') {
    const cur = normalizeShop(st.shop);
    const price = normalizeShop({
      avatar: body.avatar !== undefined && body.avatar !== null ? body.avatar : cur.avatar,
      name: body.name !== undefined && body.name !== null ? body.name : cur.name,
      pet: body.pet !== undefined && body.pet !== null ? body.pet : cur.pet
    });
    st.shop = price;
    const curZL = normalizeZooTopLimit(st.zooTopLimit);
    if (body.zooTopLimit !== undefined && body.zooTopLimit !== null) {
      const zlText = String(body.zooTopLimit).trim();
      const zl = Number(zlText);
      if (zlText === '' || !Number.isInteger(zl) || zl < 0 || zl > 999) {
        return json({ ok: false, error: st.pureMode ? '纯净模式下已关闭动物园收益较慢前 N 名设置' : '动物园收益较慢前 N 名需为 0–999 的整数（0 表示不限制）' }, st.pureMode ? 403 : 400);
      }
      if (st.pureMode && zl !== curZL) {
        return json({ ok: false, error: '纯净模式下已隐藏动物园收益较慢前 N 名设置' }, 403);
      }
      st.zooTopLimit = zl;
    }
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'holidays') {
    st.holidays = normalizeHolidays(Array.isArray(body.holidays) ? body.holidays : []);
    PET_HOLIDAYS = st.holidays;
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'verifyPwd') {
    const ok = await verifyPasswordOf(env, user.name, body.password);
    if (!ok) return json({ ok: false, error: '登录密码不正确' }, 403);
    return json({ ok: true, name: user.name });
  }

  if (type === 'undo' || type === 'redo') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const refRid = String(body.refRid || '');
    const rec = st.records.find(r => r.rid === refRid) || st.history.slice().reverse().find(r => r.rid === refRid);
    if (!rec) return json({ ok: false, error: '要操作的记录已不存在' }, 404);
    if (['pick', 'shop', 'pet', 'undo', 'redo'].includes(rec.kind) || rec.locked || rec.undeletable) {
      return json({ ok: false, error: '这条记录不能撤销或恢复' }, 400);
    }
    if (type === 'undo' && rec.undone) return json({ ok: false, error: '该操作已经撤销过了' }, 409);
    if (type === 'redo' && !rec.undone) return json({ ok: false, error: '该操作不需要恢复' }, 409);
    const s = st.students.find(x => String(x.id) === String(rec.studentId));
    if (s) s.score = round1((Number(s.score) || 0) + (type === 'undo' ? -(Number(rec.delta) || 0) : (Number(rec.delta) || 0)));
    const stamp = Number(body.time) || now();
    rec.undone = (type === 'undo');
    if (type === 'undo') rec.undoneAt = stamp; else delete rec.undoneAt;
    const hrec = st.history.find(h => h.rid === refRid);
    if (hrec) { hrec.undone = rec.undone; if (type === 'undo') hrec.undoneAt = stamp; else delete hrec.undoneAt; }
    const audit = {
      rid, time: stamp, kind: type, locked: true, undeletable: true, refRid,
      name: rec.name, studentId: rec.studentId,
      item: (type === 'undo' ? '撤销：' : '恢复：') + String(rec.item || ''), delta: 0,
      initial: rec.initial || (rec.name ? initialForName(rec.name) : '#')
    };
    st.records.push(audit);
    st.history.push({ ...audit });
    if (st.records.length > 300) st.records = st.records.slice(-300);
    if (st.history.length > 1500) st.history = st.history.slice(-1500);
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'batchScore') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid || r.rid.startsWith(rid + '-'))) return json(publicState(st));
    const ids = Array.isArray(body.ids) ? body.ids.map(x => String(x)) : [];
    if (!ids.length) return json({ ok: false, error: '请先选择学生' }, 400);
    const delta = round1(body.delta);
    if (!delta) return json({ ok: false, error: '分数不能为 0' }, 400);
    const item = String(body.item || (delta > 0 ? '批量加分' : '批量扣分')).slice(0, 30);
    const stamp = Number(body.time) || now();
    let n = 0;
    ids.forEach((sid, i) => {
      const s = st.students.find(x => String(x.id) === sid);
      if (!s) return;
      const rrid = (rid + '-' + i).slice(0, 64);
      if (st.records.some(r => r.rid === rrid)) return;
      s.score = round1((Number(s.score) || 0) + delta);
      const petAt = now();
      if (delta > 0) feedPets(s, delta, petAt); else saddenPets(s, delta, petAt);
      const rec = {
        rid: rrid, time: stamp + i, name: s.name, studentId: s.id,
        item, delta, initial: s.initial || initialForName(s.name)
      };
      st.records.push(rec);
      st.history.push({ ...rec });
      n++;
    });
    if (!n) return json({ ok: false, error: '没有可操作的学生' }, 404);
    if (st.records.length > 300) st.records = st.records.slice(-300);
    if (st.history.length > 1500) st.history = st.history.slice(-1500);
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'petAdopt') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const kind = String(body.kind || 'cat');
    const t0 = now();
    s.pets = normalizePets(s.pets).map(p => evolvePet(p, t0));
    const petPrice = normalizeShop(st.shop).pet;
    const res = adoptPetForStudent(s, kind, t0, () => Math.random().toString(36).slice(2, 7), petPrice);
    if (!res.ok) return json({ ok: false, error: res.error }, 409);
    const rec = {
      rid, time: Number(body.time) || t0, kind: 'pet', locked: true,
      name: s.name, studentId: s.id, item: '领养宠物 · ' + (body.label || res.pet.kind) + (res.free ? '（首次免费）' : ''),
      delta: res.free ? 0 : -res.cost, initial: s.initial || initialForName(s.name), petKind: res.pet.kind
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'petPet') {
    return json({ ok: false, error: '摸头功能已移除' }, 400);
  }

  if (type === 'petShop') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const t0 = now();
    s.pets = normalizePets(s.pets).map(p => evolvePet(p, t0));
    const res = petShopBuy(s, body.petId, String(body.itemId || ''), t0);
    if (!res.ok) return json({ ok: false, error: res.error }, 409);
    const rec = {
      rid, time: Number(body.time) || t0, kind: 'pet', locked: true,
      name: s.name, studentId: s.id, item: '宠物商店 · ' + res.item.name,
      delta: -res.cost, initial: s.initial || initialForName(s.name), petKind: res.pet.kind
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'petReplace') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const t0 = now();
    s.pets = normalizePets(s.pets).map(p => evolvePet(p, t0));
    const res = petReplaceForStudent(s, body.petId, body.kind, t0);
    if (!res.ok) return json({ ok: false, error: res.error }, 409);
    const oldK = petKindOfName(res.oldKind), newK = petKindOfName(res.pet.kind);
    const rec = {
      rid, time: Number(body.time) || t0, kind: 'pet', locked: true,
      name: s.name, studentId: s.id, item: '更换宠物 · ' + oldK + ' → ' + newK,
      delta: -res.cost, initial: s.initial || initialForName(s.name), petKind: res.pet.kind
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'petAbandon') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const t0 = now();
    s.pets = normalizePets(s.pets).map(p => evolvePet(p, t0));
    const res = petAbandonForStudent(s, body.petId, t0, st.zoo);
    if (!res.ok) return json({ ok: false, error: res.error }, 409);
    const oldK = petKindOfName(res.oldKind);
    const rec = {
      rid, time: Number(body.time) || t0, kind: 'pet', locked: true,
      name: s.name, studentId: s.id, item: '舍弃宠物 · ' + oldK,
      delta: -res.cost, initial: s.initial || initialForName(s.name), petKind: res.oldKind
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'zooPlace' || type === 'zooRemove' || type === 'zooExchange') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const sid = String(body.studentId || '');
    const pid = String(body.petId || '');
    const t0 = now();
    if (type === 'zooPlace') {
      const res = zooPlacePet(st.zoo, st.students, sid, pid, t0, st.zooTopLimit);
      if (!res.ok) return json({ ok: false, error: res.error }, 409);
    } else if (type === 'zooRemove') {
      const res = zooRemovePet(st.zoo, st.students, sid, pid);
      if (!res.ok) return json({ ok: false, error: res.error }, 409);
    } else {
      const res = zooExchangeForStudent(st.zoo, st.students, sid, pid, t0, st.zooTopLimit);
      if (!res.ok) return json({ ok: false, error: res.error }, 409);
      const rec = {
        rid, time: Number(body.time) || t0, kind: 'zoo', locked: true,
        name: res.owner.name, studentId: res.owner.id,
        item: '动物园金币兑换 · ' + petKindOfName(res.pet.kind) + '（' + res.coins + ' 金币）',
        delta: res.coins, initial: res.owner.initial || initialForName(res.owner.name), petKind: res.pet.kind
      };
      st.records.push(rec);
      st.history.push({ ...rec });
      if (st.records.length > 300) st.records = st.records.slice(-300);
      if (st.history.length > 1500) st.history = st.history.slice(-1500);
    }
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'delete') {
    const rid = String(body.rid || '').slice(0, 64);
    const idx = st.records.findIndex(r => r.rid === rid);
    if (idx < 0) return json({ ok: false, error: '该记录已不存在' }, 404);
    const rec = st.records[idx];
    if (rec.kind === 'undo' || rec.kind === 'redo' || rec.undeletable && rec.locked) {
      return json({ ok: false, error: '撤销/恢复记录不能删除' }, 403);
    }
    if (rec.undone) {
      return json({ ok: false, error: '已撤销的记录不能删除' }, 409);
    }
    if (rec.kind === 'shop' || rec.locked) {
      return json({ ok: false, error: rec.kind === 'pet' ? '领养宠物的记录不能删除' : rec.kind === 'zoo' ? '动物园兑换记录不能删除' : '积分商店消费记录不能删除' }, 403);
    }
    const isPick = rec.kind === 'pick' || rec.undeletable;
    const isNeg = !isPick && Number(rec.delta) < 0;
    if (isPick || isNeg) {
      const ok = await verifyPasswordOf(env, user.name, body.adminPassword);
      if (!ok) return json({ ok: false, error: '登录密码不正确' }, 403);
    }
    if (!isPick && rec.studentId) {
      const s = st.students.find(x => String(x.id) === String(rec.studentId));
      if (s) s.score = round1((Number(s.score) || 0) - (Number(rec.delta) || 0));
    }
    st.records.splice(idx, 1);
    const hi = st.history.findIndex(h => h.rid === rid);
    if (hi >= 0) st.history.splice(hi, 1);
    await saveState(env, st);
    return json(publicState(st));
  }

  return json({ ok: false, error: '未知操作' }, 400);
}

async function handleRoster(request, env, user) {
  const body = await request.json().catch(() => ({}));
  if (!Array.isArray(body.students)) return json({ ok: false, error: '名单格式不正确' }, 400);
  await ensureClass(env, body.classId, body.className || '');
  const st = await getState(env, body.classId);
  const byId = new Map(st.students.map(s => [s.id, s]));
  const next = [];
  for (const raw of body.students.slice(0, 200)) {
    const id = String(raw.id || '').slice(0, 64);
    if (!id) continue;
    const old = byId.get(id);
    const rawPets = Array.isArray(raw.pets) ? normalizePets(raw.pets) : (old ? normalizePets(old.pets) : []);
    const student = {
      id,
      name: String(raw.name || '').slice(0, 20) || (old ? old.name : '未命名'),
      nickname: typeof raw.nickname === 'string' ? raw.nickname.trim().slice(0, 20) : (old ? (old.nickname || '') : ''),
      score: old ? round1(old.score) : round1(raw.score),
      initial: sanitizeInitial(raw.initial || (old ? old.initial : '#')),
      avatar: raw.avatar || (old ? old.avatar : undefined),
      pets: rawPets,
      petAdoptCount: Math.max(Math.floor(petNum(raw.petAdoptCount, old ? petNum(old.petAdoptCount, 0) : 0)), rawPets.length > 0 ? 1 : 0),
      petBuyBlockUntil: petNum(raw.petBuyBlockUntil, old ? petNum(old.petBuyBlockUntil, 0) : 0)
    };
    if (old && old.name !== student.name) {
      const initial = initialForName(student.name);
      student.initial = initial;
      for (const r of st.records) {
        if (String(r.studentId) === String(id)) { r.name = student.name; r.initial = initial; }
      }
      for (const r of st.history) {
        if (String(r.studentId) === String(id)) { r.name = student.name; r.initial = initial; }
      }
    }
    next.push(student);
    byId.delete(id);
  }
  st.students = next;
  if (Array.isArray(body.addItems)) st.addItems = body.addItems.slice(0, 40);
  if (Array.isArray(body.subItems)) st.subItems = body.subItems.slice(0, 40);
  if (body.className) st.className = String(body.className).slice(0, 30);
  await saveState(env, st);
  return json(publicState(st));
}

async function handleSyncUpload(request, env, user) {
  const body = await request.json().catch(() => ({}));
  if (!Array.isArray(body.students)) return json({ ok: false, error: '名单格式不正确' }, 400);
  await ensureClass(env, body.classId, body.className || '');
  const st = await getState(env, body.classId);
  st.students = body.students.slice(0, 200).map((raw, i) => {
    const id = String(raw && raw.id != null ? raw.id : (i + 1)).slice(0, 64) || String(i + 1);
    return {
      id,
      name: String(raw.name || '未命名').slice(0, 20),
      nickname: typeof raw.nickname === 'string' ? raw.nickname.trim().slice(0, 20) : '',
      score: round1(raw.score),
      initial: sanitizeInitial(raw.initial || initialForName(String(raw.name || ''))),
      avatar: raw.avatar || undefined,
      pets: normalizePets(raw.pets),
      petAdoptCount: Math.max(Math.floor(petNum(raw.petAdoptCount, 0)), normalizePets(raw.pets).length > 0 ? 1 : 0),
      petBuyBlockUntil: petNum(raw.petBuyBlockUntil, 0)
    };
  });
  st.records = Array.isArray(body.records) ? body.records.slice(-300).map(r => ({ ...r })) : [];
  st.history = Array.isArray(body.history) ? body.history.slice(-1500).map(r => ({ ...r })) : [];
  if (Array.isArray(body.addItems)) st.addItems = body.addItems.slice(0, 40);
  if (Array.isArray(body.subItems)) st.subItems = body.subItems.slice(0, 40);
  if (body.shop) st.shop = normalizeShop(body.shop);
  if (body.zooTopLimit !== undefined && body.zooTopLimit !== null) st.zooTopLimit = normalizeZooTopLimit(body.zooTopLimit);
  else st.zooTopLimit = normalizeZooTopLimit(st.zooTopLimit);
  if (typeof body.pureMode === 'boolean') st.pureMode = body.pureMode;
  else st.pureMode = !!st.pureMode;
  if (body.className) st.className = String(body.className).slice(0, 30);
  if (body.zoo && typeof body.zoo === 'object') st.zoo = normalizeZoo(body.zoo);
  else st.zoo = emptyZoo();
  if (Array.isArray(body.holidays)) st.holidays = normalizeHolidays(body.holidays);
  PET_HOLIDAYS = st.holidays;
  await saveState(env, st);
  const users = await getUsers(env);
  return json(publicState(st, { me: { name: user.name, role: user.role, isAdmin: user.role === 'admin' }, hasAdmin: users.some(u => u.role === 'admin') }));
}

async function handleClasses(request, env, user){
  const meta = await getClassMeta(env);
  if (request.method === 'GET') {
    const lc = await listClasses(env);
    return json({ ok: true, classes: lc.list, activeClassId: lc.activeClassId, me: { name: user.name, role: user.role, isAdmin: user.role === 'admin' } });
  }
  if (request.method !== 'POST') return json({ ok: false, error: '不支持的请求方式' }, 405);
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || '');
  if (action === 'create') {
    const name = sanitizeClassName(body.name);
    if (!name) return json({ ok: false, error: '班级名称不能为空' }, 400);
    let id = body.id ? normClassId(body.id) : newClassId();
    if (meta.list.some(c => c.id === id)) return json({ ok: false, error: '班级已存在' }, 409);
    const entry = { id, name, createdAt: now() };
    meta.list.push(entry);
    await writeJSON(env, CLASSES_KEY, meta);
    const st = emptyState();
    st.classId = id;
    st.className = name;
    await saveState(env, st, id);
    const lc = await listClasses(env);
    return json({ ok: true, class: lc.list.find(c => c.id === id) || null, classes: lc.list, activeClassId: lc.activeClassId });
  }
  if (action === 'rename') {
    const id = normClassId(body.id);
    const name = sanitizeClassName(body.name);
    if (!name) return json({ ok: false, error: '班级名称不能为空' }, 400);
    const entry = meta.list.find(c => c.id === id);
    if (!entry) return json({ ok: false, error: '班级不存在' }, 404);
    entry.name = name;
    await writeJSON(env, CLASSES_KEY, meta);
    const st = await getState(env, id);
    st.className = name;
    await saveState(env, st, id);
    const lc = await listClasses(env);
    return json({ ok: true, classes: lc.list, activeClassId: lc.activeClassId });
  }
  if (action === 'delete') {
    const id = normClassId(body.id);
    if (meta.list.length <= 1) return json({ ok: false, error: '至少保留一个班级' }, 409);
    if (!meta.list.some(c => c.id === id)) return json({ ok: false, error: '班级不存在' }, 404);
    meta.list = meta.list.filter(c => c.id !== id);
    if (meta.activeClassId === id) meta.activeClassId = meta.list[0].id;
    await writeJSON(env, CLASSES_KEY, meta);
    await env.KV.delete(classStateKey(id));
    const lc = await listClasses(env);
    return json({ ok: true, classes: lc.list, activeClassId: lc.activeClassId });
  }
  if (action === 'activate') {
    const id = normClassId(body.id);
    if (!meta.list.some(c => c.id === id)) return json({ ok: false, error: '班级不存在' }, 404);
    meta.activeClassId = id;
    await writeJSON(env, CLASSES_KEY, meta);
    const lc = await listClasses(env);
    return json({ ok: true, classes: lc.list, activeClassId: lc.activeClassId });
  }
  return json({ ok: false, error: '未知班级操作' }, 400);
}

async function handleApi(request, env, url) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (request.method === 'GET' && (path === '/api/health' || path === '/health')) {
    const users = await getUsers(env);
    return json({ ok: true, service: 'class-score-master', hasAdmin: users.some(u => u.role === 'admin'), users: users.length, time: now() });
  }
  if (request.method === 'GET' && path === '/api/me') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    return json({ ok: true, name: user.name, role: user.role, isAdmin: user.role === 'admin' });
  }
  if (request.method === 'POST' && path === '/api/register') return handleRegister(request, env);
  if (request.method === 'POST' && path === '/api/login') return handleLogin(request, env);
  if (request.method === 'POST' && path === '/api/logout') {
    const user = await requireAuth(request, env);
    if (user) await env.KV.delete('sess:' + user.token);
    return json({ ok: true });
  }
  if (request.method === 'GET' && (path === '/api/classes' || path === '/api/classes/')) {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    return handleClasses(request, env, user);
  }
  if (request.method === 'POST' && path === '/api/classes') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    return handleClasses(request, env, user);
  }
  if (request.method === 'GET' && path === '/api/state') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    const st = await getState(env, url.searchParams.get('classId') || undefined);
    if (zooTickAll(st.zoo, st.students, now(), Math.random, st.zooTopLimit)) await saveState(env, st);
    const users = await getUsers(env);
    return json(publicState(st, { me: { name: user.name, role: user.role, isAdmin: user.role === 'admin' }, hasAdmin: users.some(u => u.role === 'admin') }));
  }
  if (request.method === 'POST' && path === '/api/op') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    const run = () => handleOp(request, env, user);
    const p = opChain.then(run, run);
    opChain = p.then(() => {}, () => {});
    return p;
  }
  if (request.method === 'POST' && path === '/api/roster') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    return handleRoster(request, env, user);
  }
  if (request.method === 'POST' && path === '/api/sync-upload') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    return handleSyncUpload(request, env, user);
  }
  return json({ ok: false, error: '接口不存在' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders() });
    try {
      if (url.pathname.startsWith('/api/') || url.pathname === '/health') {
        return await handleApi(request, env, url);
      }
      if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/m' || url.pathname === '/index.html')) {
        return new Response(MOBILE_HTML, {
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...corsHeaders() }
        });
      }
      if (request.method === 'GET' && url.pathname === '/manifest.webmanifest') {
        return new Response(JSON.stringify({
          name: '班级积分大师', short_name: '班级积分', start_url: '/', display: 'standalone',
          background_color: '#f7f3fd', theme_color: '#7C3AED', icons: []
        }), { headers: { 'Content-Type': 'application/manifest+json', ...corsHeaders() } });
      }
      return new Response('班级积分大师云端服务运行中', { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...corsHeaders() } });
    } catch (err) {
      return json({ ok: false, error: String(err && err.message || err) }, 500);
    }
  }
};
