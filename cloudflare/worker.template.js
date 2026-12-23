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

/* ===== 宠物养成引擎（电脑端 / 云端 Worker 共用同一套规则） =====
 * 生命值 hp：饥饿值归零后开始下降，归零死亡。
 * 饥饿值 hunger：喂食（加分）后 30 分钟开始下降；亲密值越高掉得越慢。
 * 亲密值 intimacy：抚摸 +1，加分 +(分值×2，最少 1，最多 20)；越高饥饿 / 生命掉得越慢。
 * 加分 = 喂食：所有存活的宠物都吃饱、心情变开心，生病也会痊愈。
 * 扣分 = 伤心：亲密下降；未喂食期间累计扣分满 10 分 → 生病。
 * 生病后 48 小时内没有喂食 → 死亡；饥饿值归零也会生病。
 * 死亡后 3 天（72 小时）内该学生不能重新领养。
 * 领养扣 15 积分，积分不够可以扣成负数。
 */
var PET_ADOPT_COST = 15;
var PET_MAX = 100;
var PET_DEATH_COOLDOWN = 3 * 24 * 3600 * 1000;
var PET_BUY_COOLDOWN = 3 * 24 * 3600 * 1000;
var PET_REPLACE_COST = 5;
var PET_ABANDON_COST = 5;
var PET_SICK_DEATH = 2 * 24 * 3600 * 1000;
var PET_HUNGER_GRACE = 30 * 60 * 1000;
var PET_SAD_SICK_POINTS = 10;

function petNum(v, d){
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}
function petClamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
function petRound1(v){ return Math.round(v * 10) / 10; }

function normalizePet(p){
  if(!p || typeof p !== 'object') return null;
  const adoptedAt = petNum(p.adoptedAt, 0) || 0;
  return {
    id: String(p.id || ('p' + adoptedAt)),
    kind: String(p.kind || 'cat'),
    name: String(p.name || '').slice(0, 12),
    adoptedAt: adoptedAt,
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
    deadAt: petNum(p.deadAt, 0)
  };
}
function normalizePets(arr){
  return Array.isArray(arr) ? arr.map(normalizePet).filter(Boolean) : [];
}

/* 纯函数：按经过的时间推进一只宠物的饥饿 / 生命 / 生病 / 死亡（不修改原对象） */
function evolvePet(p, now){
  const q = Object.assign({}, p);
  if(q.dead) return q;
  const t = Math.max(petNum(q.lastTickAt, 0), petNum(q.adoptedAt, 0));
  if(!(now > t)) return q;
  const intimacy = petClamp(petNum(q.intimacy, 0), 0, 100);
  const petAttr = petAttrOf(q.kind);
  const hungMin = (6 + 18 * intimacy / 100) / petAttr.hungerDecay;   // 宠物属性影响饥饿速度
  const hpMin = (20 + 60 * intimacy / 100) / petAttr.hpDecay;        // 宠物属性影响生命速度
  const decayStart = Math.max(t, petNum(q.lastFedAt, 0) + PET_HUNGER_GRACE);
  let hunger = petClamp(petNum(q.hunger, 0), 0, 100);
  let hp = petClamp(petNum(q.hp, 100), 0, 100);
  let sick = !!q.sick;
  let sickAt = petNum(q.sickAt, 0);
  let hungerZeroAt = 0;

  if(hunger > 0){
    if(now > decayStart){
      const need = hunger * hungMin * 60000;
      if(now - decayStart >= need){ hungerZeroAt = decayStart + need; hunger = 0; }
      else hunger = hunger - (now - decayStart) / (hungMin * 60000);
    }
  }else{
    hungerZeroAt = decayStart || t;
  }
  if(hunger <= 0 && !sick){ sick = true; sickAt = hungerZeroAt || now; }
  if(hunger <= 0 && hp > 0){
    const hpFrom = Math.max(t, hungerZeroAt || t);
    if(now > hpFrom) hp = Math.max(0, hp - (now - hpFrom) / (hpMin * 60000));
  }
  if(sick && sickAt && now - sickAt >= PET_SICK_DEATH){
    q.dead = true; q.deadAt = sickAt + PET_SICK_DEATH; hp = 0; sick = false;
  }else if(hp <= 0){
    q.dead = true; q.deadAt = q.deadAt || now; hp = 0; sick = false;
  }
  q.hunger = petRound1(petClamp(hunger, 0, 100));
  q.hp = petRound1(petClamp(hp, 0, 100));
  q.sick = sick; q.sickAt = sick ? sickAt : 0;
  q.lastTickAt = now;
  return q;
}

/* 加分 = 喂食：所有存活宠物都吃饱、开心、病愈 */
function feedPets(stu, delta, now){
  const list = normalizePets(stu.pets);
  const d = Math.max(0, Number(delta) || 0);
  stu.pets = list.map(p => {
    const q = evolvePet(p, now);
    if(q.dead) return q;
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

/* 抚摸一只宠物：这只 +0.5 亲密，其他存活宠物 -0.5 亲密（只照顾一个，其他会吃醋） */
function touchPet(stu, petId, now){
  const list = normalizePets(stu.pets);
  const target = list.find(p => String(p.id) === String(petId));
  if(!target) return { ok:false, error:'没有找到这只宠物' };
  const t = evolvePet(target, now);
  if(t.dead) return { ok:false, error:'这只宠物已经离开了' };
  t.intimacy = Math.min(100, petRound1(t.intimacy + 0.5 * petAttrOf(t.kind).intimacyGain));
  t.lastPetAt = now;
  stu.pets = list.map(p => {
    if(String(p.id) === String(petId)) return t;
    const q = evolvePet(p, now);
    if(q.dead) return q;
    q.intimacy = Math.max(0, petRound1(q.intimacy - 0.5));
    return q;
  });
  return { ok:true, pet:t };
}

/* 冷却：宠物死亡 3 天内不能重新领养；花 5 积分更换宠物后 3 天内不能再买宠物 */
function petAdoptBlock(stu, now){
  const list = normalizePets(stu.pets);
  let deathUntil = 0;
  list.forEach(p => {
    if(p.dead && p.deadAt){ deathUntil = Math.max(deathUntil, p.deadAt + PET_DEATH_COOLDOWN); }
  });
  const buyUntil = petNum(stu && stu.petBuyBlockUntil, 0);
  if(now < deathUntil) return { blocked:true, reason:'death', until:deathUntil, remainMs:deathUntil - now };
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
  if(block.blocked) return { ok:false, error:(block.reason === 'buy' ? '更换宠物后要过 3 天才能再买宠物（还剩 ' : '宠物离世后要过 3 天才能重新领养（还剩 ') + petFormatRemain(block.remainMs) + '）' };
  const list = normalizePets(stu.pets);
  const fallback = (typeof cost === 'number' && isFinite(cost)) ? Math.max(0, Math.round(cost)) : PET_ADOPT_COST;
  const prevCount = petAdoptCountOf(stu);
  const firstFree = prevCount === 0;
  const price = firstFree ? 0 : fallback;
  const pet = {
    id:'p' + now.toString(36) + (makeId ? makeId() : Math.random().toString(36).slice(2, 7)),
    kind:String(kind || 'cat'),
    name:'',
    adoptedAt:now, lastFedAt:now, lastPetAt:0, lastTickAt:now,
    hp:100, hunger:100, intimacy:0, mood:'happy', sadPoints:0,
    sick:false, sickAt:0, dead:false, deadAt:0
  };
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

/* 花 5 积分舍弃已有宠物：移除宠物，保留历史领养次数（之后领养不再免费） */
function petAbandonForStudent(stu, petId, now){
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
  const farm = normalizeFarm(stu.farm);
  if(farm.guardPetId && String(farm.guardPetId) === String(petId)) farm.guardPetId = '';
  stu.farm = farm;
  return { ok:true, pet:target, oldKind:oldKind, cost:PET_ABANDON_COST };
}


/* ===== 开心农场（电脑端 / 云端 Worker / 手机端共用规则） =====
 * 1 积分 = 10 农场币；种子用农场币购买；6 块格子田。
 * 作物成熟后可收获；可去其他同学家偷菜；宠物放在农场看家时防偷。
 * 自动收菜、自动种菜可开关；自动偷菜需要 10 积分解锁。
 */
const FARM_PLOT_COUNT = 6;
const FARM_COIN_RATE = 10;
const FARM_STEAL_UNLOCK_COST = 10;
const FARM_STEAL_RATIO = 0.25;
const FARM_MAX_STEALERS = 2;
const FARM_SEEDS = [
  { id:'carrot', name:'胡萝卜', icon:'🥕', cost:10, growMs:2*60*1000, yield:28 },
  { id:'strawberry', name:'草莓', icon:'🍓', cost:20, growMs:5*60*1000, yield:56 },
  { id:'corn', name:'玉米', icon:'🌽', cost:35, growMs:15*60*1000, yield:100 },
  { id:'tomato', name:'番茄', icon:'🍅', cost:55, growMs:30*60*1000, yield:170 },
  { id:'watermelon', name:'西瓜', icon:'🍉', cost:90, growMs:60*60*1000, yield:300 },
  { id:'grape', name:'葡萄', icon:'🍇', cost:140, growMs:120*60*1000, yield:500 }
];
const FARM_SEED_MAP = {};
FARM_SEEDS.forEach(s => { FARM_SEED_MAP[s.id] = s; });
function farmSeedOf(id){ return FARM_SEED_MAP[String(id || '')] || null; }
function emptyFarm(){
  return { coins:0, seeds:{}, plots:new Array(FARM_PLOT_COUNT).fill(null), autoHarvest:false,
    stealUnlocked:false, autoSteal:false, autoPlant:'', guardPetId:'', logs:[] };
}
function normalizePlot(raw){
  if(!raw || typeof raw !== 'object') return null;
  const sd = farmSeedOf(raw.seed);
  const plantedAt = petNum(raw.plantedAt, 0);
  if(!sd || !plantedAt) return null;
  const steals = {};
  if(raw.steals && typeof raw.steals === 'object'){
    Object.keys(raw.steals).forEach(k => {
      const v = Math.max(0, Math.round(petNum(raw.steals[k], 0)));
      if(v > 0) steals[String(k)] = v;
    });
  }
  return { seed:sd.id, plantedAt:plantedAt, steals:steals };
}
function normalizeFarm(raw){
  const src = raw && typeof raw === 'object' ? raw : {};
  const f = emptyFarm();
  f.coins = Math.max(0, Math.round(petNum(src.coins, 0)));
  if(src.seeds && typeof src.seeds === 'object'){
    Object.keys(src.seeds).forEach(k => {
      if(FARM_SEED_MAP[k]){
        const n = Math.floor(petNum(src.seeds[k], 0));
        if(n > 0) f.seeds[k] = Math.min(9999, n);
      }
    });
  }
  if(Array.isArray(src.plots)){
    for(let i = 0; i < FARM_PLOT_COUNT; i++) f.plots[i] = normalizePlot(src.plots[i]);
  }
  f.autoHarvest = !!src.autoHarvest;
  f.stealUnlocked = !!src.stealUnlocked;
  f.autoSteal = !!(src.autoSteal && f.stealUnlocked);
  f.autoPlant = farmSeedOf(src.autoPlant) ? String(src.autoPlant) : '';
  f.guardPetId = String(src.guardPetId || '');
  if(Array.isArray(src.logs)){
    f.logs = src.logs.filter(x => x && typeof x === 'object').slice(-12).map(x => ({
      time:petNum(x.time, 0), text:String(x.text || '').slice(0, 64)
    }));
  }
  return f;
}
function farmLog(f, time, text){
  if(!Array.isArray(f.logs)) f.logs = [];
  f.logs.push({ time:time, text:String(text || '').slice(0, 64) });
  if(f.logs.length > 12) f.logs = f.logs.slice(-12);
}
function farmPlotStolen(plot){
  if(!plot || !plot.steals) return 0;
  return Object.keys(plot.steals).reduce((a, k) => a + petNum(plot.steals[k], 0), 0);
}
function farmHarvestValue(plot){
  const sd = farmSeedOf(plot && plot.seed);
  if(!sd) return 0;
  return Math.max(1, sd.yield - Math.round(farmPlotStolen(plot)));
}
function farmPlotRipe(plot, now){
  const sd = farmSeedOf(plot && plot.seed);
  return !!(sd && plot && now >= Number(plot.plantedAt) + sd.growMs);
}
function farmGuardActive(stu){
  if(!stu || typeof stu !== 'object') return false;
  const f = normalizeFarm(stu.farm);
  if(!f.guardPetId) return false;
  return normalizePets(stu.pets).some(p => String(p.id) === f.guardPetId && !p.dead);
}
function farmFormatRemain(ms){
  const totalSec = Math.max(1, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if(h > 0) return h + ' 小时 ' + m + ' 分钟';
  if(m > 0) return m + ' 分钟 ' + s + ' 秒';
  return s + ' 秒';
}

/* 自动收菜 / 自动种菜 / 自动偷菜：对整班学生推进一次（本地与云端共用，返回是否有变化） */
function farmTickAll(students, now){
  if(!Array.isArray(students) || !students.length) return false;
  let changed = false;
  students.forEach(s => {
    if(!s || typeof s !== 'object') return;
    s.farm = normalizeFarm(s.farm);
    s.pets = normalizePets(s.pets);
  });
  students.forEach(s => {
    const f = s.farm;
    if(f.autoHarvest){
      f.plots.forEach((p, i) => {
        if(p && farmPlotRipe(p, now)){
          const sd = farmSeedOf(p.seed);
          const v = farmHarvestValue(p);
          f.coins += v;
          farmLog(f, now, '自动收获 ' + sd.name + ' +' + v + ' 农场币');
          f.plots[i] = null;
          changed = true;
        }
      });
    }
    if(f.autoPlant && Number(f.seeds[f.autoPlant] || 0) > 0){
      const sd = farmSeedOf(f.autoPlant);
      if(sd){
        for(let i = 0; i < FARM_PLOT_COUNT; i++){
          if(!f.plots[i] && Number(f.seeds[sd.id] || 0) > 0){
            f.seeds[sd.id] = Number(f.seeds[sd.id] || 0) - 1;
            if(f.seeds[sd.id] <= 0) delete f.seeds[sd.id];
            f.plots[i] = { seed:sd.id, plantedAt:now, steals:{} };
            farmLog(f, now, '自动种植 ' + sd.name);
            changed = true;
          }
        }
      }
    }
  });
  students.forEach(thief => {
    const f = thief.farm;
    if(!f.stealUnlocked || !f.autoSteal) return;
    students.forEach(owner => {
      if(owner === thief) return;
      if(farmGuardActive(owner)) return;
      const of = owner.farm;
      of.plots.forEach(p => {
        if(!p || !farmPlotRipe(p, now)) return;
        if(p.steals && Object.prototype.hasOwnProperty.call(p.steals, String(thief.id))) return;
        if(Object.keys(p.steals || {}).length >= FARM_MAX_STEALERS) return;
        const sd = farmSeedOf(p.seed);
        if(!sd) return;
        const amt = Math.max(1, Math.floor(sd.yield * FARM_STEAL_RATIO));
        if(farmPlotStolen(p) + amt >= sd.yield) return;
        p.steals[String(thief.id)] = amt;
        f.coins += amt;
        farmLog(f, now, '自动偷菜 ' + sd.name + ' +' + amt + ' 农场币');
        farmLog(of, now, '被 ' + String(thief.name || '同学') + ' 偷走 ' + sd.name + ' ' + amt + ' 农场币');
        changed = true;
      });
    });
  });
  return changed;
}

/* 农场操作：本地直接调用，Worker 也调用同一套函数 */
function farmExchangePoints(s, points, now){
  points = Math.floor(petNum(points, 0));
  if(!(points >= 1) || points > 9999) return { ok:false, error:'请输入 1–9999 的整数积分' };
  if(petNum(s.score, 0) < points) return { ok:false, error:'积分不足' };
  s.farm = normalizeFarm(s.farm);
  s.score = petRound1(petNum(s.score, 0) - points);
  s.farm.coins += points * FARM_COIN_RATE;
  farmLog(s.farm, now || Date.now(), '用 ' + points + ' 积分兑换 ' + (points * FARM_COIN_RATE) + ' 农场币');
  return { ok:true, msg:'兑换成功：+' + (points * FARM_COIN_RATE) + ' 农场币' };
}
function farmBuySeed(s, seedId, qty){
  const sd = farmSeedOf(seedId);
  qty = Math.floor(petNum(qty, 0));
  if(!sd) return { ok:false, error:'种子不存在' };
  if(!(qty >= 1) || qty > 99) return { ok:false, error:'购买数量需为 1–99' };
  s.farm = normalizeFarm(s.farm);
  const cost = sd.cost * qty;
  if(s.farm.coins < cost) return { ok:false, error:'农场币不足，需要 ' + cost + ' 农场币' };
  s.farm.coins -= cost;
  s.farm.seeds[sd.id] = Math.min(9999, Number(s.farm.seeds[sd.id] || 0) + qty);
  farmLog(s.farm, Date.now(), '购买 ' + sd.name + '种子 ×' + qty + ' -' + cost + ' 农场币');
  return { ok:true, msg:'已购买 ' + sd.name + '种子 ×' + qty };
}
function farmPlantPlot(s, idx, seedId, now){
  idx = Math.floor(petNum(idx, -1));
  if(!(idx >= 0 && idx < FARM_PLOT_COUNT)) return { ok:false, error:'地块不存在' };
  s.farm = normalizeFarm(s.farm);
  if(s.farm.plots[idx]) return { ok:false, error:'这块地已经种了作物' };
  const sd = farmSeedOf(seedId);
  if(!sd) return { ok:false, error:'请先选择种子' };
  if(Number(s.farm.seeds[sd.id] || 0) < 1) return { ok:false, error:'没有 ' + sd.name + '种子，请先去种子商店购买' };
  s.farm.seeds[sd.id] = Number(s.farm.seeds[sd.id] || 0) - 1;
  if(s.farm.seeds[sd.id] <= 0) delete s.farm.seeds[sd.id];
  s.farm.plots[idx] = { seed:sd.id, plantedAt:now || Date.now(), steals:{} };
  farmLog(s.farm, now || Date.now(), '种下 ' + sd.name);
  return { ok:true, msg:'已种下 ' + sd.name };
}
function farmHarvestPlot(s, idx, now){
  idx = Math.floor(petNum(idx, -1));
  if(!(idx >= 0 && idx < FARM_PLOT_COUNT)) return { ok:false, error:'地块不存在' };
  s.farm = normalizeFarm(s.farm);
  const p = s.farm.plots[idx];
  if(!p) return { ok:false, error:'这块地还是空的' };
  if(!farmPlotRipe(p, now || Date.now())) return { ok:false, error:'作物还没成熟' };
  const sd = farmSeedOf(p.seed);
  const v = farmHarvestValue(p);
  s.farm.coins += v;
  s.farm.plots[idx] = null;
  farmLog(s.farm, now || Date.now(), '收获 ' + sd.name + ' +' + v + ' 农场币');
  return { ok:true, msg:'收获 ' + sd.name + ' +' + v + ' 农场币', value:v, seed:sd.id };
}
function farmStealPlot(thief, owner, idx, now){
  if(!thief || !owner || String(thief.id) === String(owner.id)) return { ok:false, error:'不能偷自己家的菜' };
  idx = Math.floor(petNum(idx, -1));
  if(!(idx >= 0 && idx < FARM_PLOT_COUNT)) return { ok:false, error:'地块不存在' };
  thief.farm = normalizeFarm(thief.farm);
  owner.farm = normalizeFarm(owner.farm);
  if(farmGuardActive(owner)) return { ok:false, error:'对方有宠物看家，偷不了' };
  const p = owner.farm.plots[idx];
  if(!p) return { ok:false, error:'这块地还是空的' };
  if(!farmPlotRipe(p, now || Date.now())) return { ok:false, error:'作物还没成熟' };
  const sd = farmSeedOf(p.seed);
  if(!sd) return { ok:false, error:'作物不存在' };
  if(Object.prototype.hasOwnProperty.call(p.steals || {}, String(thief.id))) return { ok:false, error:'这块地你已经偷过了' };
  if(Object.keys(p.steals || {}).length >= FARM_MAX_STEALERS) return { ok:false, error:'这块地已经被偷光了' };
  const amt = Math.max(1, Math.floor(sd.yield * FARM_STEAL_RATIO));
  if(farmPlotStolen(p) + amt >= sd.yield) return { ok:false, error:'这块地已经被偷光了' };
  if(!p.steals) p.steals = {};
  p.steals[String(thief.id)] = amt;
  thief.farm.coins += amt;
  const t = now || Date.now();
  farmLog(thief.farm, t, '偷到 ' + sd.name + ' +' + amt + ' 农场币');
  farmLog(owner.farm, t, '被 ' + String(thief.name || '同学') + ' 偷走 ' + sd.name + ' ' + amt + ' 农场币');
  return { ok:true, msg:'偷到 ' + sd.name + ' +' + amt + ' 农场币', amount:amt, seed:sd.id };
}
function farmToggleAutoHarvest(s, on){
  s.farm = normalizeFarm(s.farm);
  s.farm.autoHarvest = !!on;
  return { ok:true, msg:s.farm.autoHarvest ? '已开启自动收菜' : '已关闭自动收菜' };
}
function farmSetAutoPlant(s, seedId){
  s.farm = normalizeFarm(s.farm);
  if(!seedId){ s.farm.autoPlant = ''; return { ok:true, msg:'已关闭自动种菜' }; }
  const sd = farmSeedOf(seedId);
  if(!sd) return { ok:false, error:'种子不存在' };
  s.farm.autoPlant = sd.id;
  return { ok:true, msg:'自动种菜已设为 ' + sd.name };
}
function farmUnlockAutoSteal(s){
  s.farm = normalizeFarm(s.farm);
  if(s.farm.stealUnlocked) return { ok:true, msg:'自动偷菜已解锁' };
  if(petNum(s.score, 0) < FARM_STEAL_UNLOCK_COST) return { ok:false, error:'积分不足，解锁自动偷菜需要 ' + FARM_STEAL_UNLOCK_COST + ' 积分' };
  s.score = petRound1(petNum(s.score, 0) - FARM_STEAL_UNLOCK_COST);
  s.farm.stealUnlocked = true;
  s.farm.autoSteal = true;
  farmLog(s.farm, Date.now(), '花费 ' + FARM_STEAL_UNLOCK_COST + ' 积分解锁自动偷菜');
  return { ok:true, msg:'已解锁自动偷菜（-' + FARM_STEAL_UNLOCK_COST + ' 积分）' };
}
function farmToggleAutoSteal(s, on){
  s.farm = normalizeFarm(s.farm);
  if(!s.farm.stealUnlocked) return { ok:false, error:'自动偷菜需要先花 ' + FARM_STEAL_UNLOCK_COST + ' 积分解锁' };
  s.farm.autoSteal = !!on;
  return { ok:true, msg:s.farm.autoSteal ? '已开启自动偷菜' : '已关闭自动偷菜' };
}
function farmSetGuardPet(s, petId){
  s.farm = normalizeFarm(s.farm);
  petId = String(petId || '');
  if(!petId){ s.farm.guardPetId = ''; return { ok:true, msg:'已取消宠物看家' }; }
  const pet = normalizePets(s.pets).find(p => String(p.id) === petId);
  if(!pet) return { ok:false, error:'没有找到这只宠物' };
  if(pet.dead) return { ok:false, error:'这只宠物已经离开了' };
  s.farm.guardPetId = petId;
  return { ok:true, msg:'宠物已去农场看家' };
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
  return { students: [], records: [], history: [], addItems: null, subItems: null, version: 0, updatedAt: 0, className: '班级', shop: { ...DEFAULT_SHOP }, farmOps: [] };
}
async function getState(env) {
  const st = await readJSON(env, STATE_KEY, null);
  if (!st || typeof st !== 'object') return emptyState();
  if (!Array.isArray(st.students)) st.students = [];
  if (!Array.isArray(st.records)) st.records = [];
  if (!Array.isArray(st.history)) st.history = [];
  if (typeof st.version !== 'number') st.version = 0;
  st.shop = normalizeShop(st.shop);
  if(!Array.isArray(st.farmOps)) st.farmOps = [];
  st.students.forEach(s => {
    s.pets = normalizePets(s.pets);
    s.petAdoptCount = Math.max(Math.floor(petNum(s.petAdoptCount, 0)), s.pets.length > 0 ? 1 : 0);
    s.farm = normalizeFarm(s.farm);
    s.petBuyBlockUntil = petNum(s.petBuyBlockUntil, 0);
  });
  return st;
}
async function saveState(env, st) {
  st.version = (Number(st.version) || 0) + 1;
  st.updatedAt = now();
  if (st.records.length > 300) st.records = st.records.slice(-300);
  if (st.history.length > 1500) st.history = st.history.slice(-1500);
  await writeJSON(env, STATE_KEY, st);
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
  return { ...s, pets, petAdoptCount:Math.max(Math.floor(petNum(s.petAdoptCount, 0)), pets.length > 0 ? 1 : 0), farm:normalizeFarm(s.farm), petBuyBlockUntil:petNum(s.petBuyBlockUntil, 0) };
}
function publicState(st, extra) {
  const t = now();
  const students = st.students.map(s => petViewOfStudent(s, t));
  farmTickAll(students, t);
  return {
    ok: true,
    version: st.version,
    updatedAt: st.updatedAt,
    className: st.className || '班级',
    serverTime: t,
    students: students,
    records: st.records,
    history: st.history,
    addItems: st.addItems,
    subItems: st.subItems,
    shop: normalizeShop(st.shop),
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
  const st = await getState(env);
  const type = String(body.type || '');
  if(st.students.length) farmTickAll(st.students, now());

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
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    s.pets = normalizePets(s.pets);
    const tOp = Math.max(now(), Number(body.time) || 0);
    const res = touchPet(s, body.petId, tOp);
    if (!res.ok) return json({ ok: false, error: res.error }, 400);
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
    const res = petAbandonForStudent(s, body.petId, t0);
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

  if (type === 'farmOp') {
    const rid = String(body.rid || '').slice(0, 64);
    if (rid && st.farmOps.includes(rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const action = String(body.action || '');
    const t0 = now();
    let res = { ok: false, error: '未知农场操作' };
    if (action === 'exchange') res = farmExchangePoints(s, body.points, t0);
    else if (action === 'buySeed') res = farmBuySeed(s, body.seedId, body.qty);
    else if (action === 'plant') res = farmPlantPlot(s, body.plotIdx, body.seedId, t0);
    else if (action === 'harvest') res = farmHarvestPlot(s, body.plotIdx, t0);
    else if (action === 'steal') {
      const owner = st.students.find(x => String(x.id) === String(body.targetId));
      if (!owner) return json({ ok: false, error: '对方同学不存在' }, 404);
      res = farmStealPlot(s, owner, body.plotIdx, t0);
    }
    else if (action === 'autoHarvest') res = farmToggleAutoHarvest(s, !!body.value);
    else if (action === 'autoPlant') res = farmSetAutoPlant(s, String(body.seedId || ''));
    else if (action === 'unlockSteal') res = farmUnlockAutoSteal(s);
    else if (action === 'autoSteal') res = farmToggleAutoSteal(s, !!body.value);
    else if (action === 'guardPet') res = farmSetGuardPet(s, String(body.petId || ''));
    if (!res.ok) return json({ ok: false, error: res.error }, 409);
    if (rid) {
      st.farmOps.push(rid);
      if (st.farmOps.length > 300) st.farmOps = st.farmOps.slice(-300);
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
      return json({ ok: false, error: rec.kind === 'pet' ? '领养宠物的记录不能删除' : '积分商店消费记录不能删除' }, 403);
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
  const st = await getState(env);
  const byId = new Map(st.students.map(s => [s.id, s]));
  const next = [];
  for (const raw of body.students.slice(0, 200)) {
    const id = String(raw.id || '').slice(0, 64);
    if (!id) continue;
    const old = byId.get(id);
    const rawPets = Array.isArray(raw.pets) ? normalizePets(raw.pets) : (old ? normalizePets(old.pets) : []);
    const rawFarm = raw.farm ? normalizeFarm(raw.farm) : (old ? normalizeFarm(old.farm) : emptyFarm());
    const student = {
      id,
      name: String(raw.name || '').slice(0, 20) || (old ? old.name : '未命名'),
      nickname: typeof raw.nickname === 'string' ? raw.nickname.trim().slice(0, 20) : (old ? (old.nickname || '') : ''),
      score: old ? round1(old.score) : round1(raw.score),
      initial: sanitizeInitial(raw.initial || (old ? old.initial : '#')),
      avatar: raw.avatar || (old ? old.avatar : undefined),
      pets: rawPets,
      petAdoptCount: Math.max(Math.floor(petNum(raw.petAdoptCount, old ? petNum(old.petAdoptCount, 0) : 0)), rawPets.length > 0 ? 1 : 0),
      farm: rawFarm,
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
  const st = await getState(env);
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
      petBuyBlockUntil: petNum(raw.petBuyBlockUntil, 0),
      farm: normalizeFarm(raw.farm)
    };
  });
  st.records = Array.isArray(body.records) ? body.records.slice(-300).map(r => ({ ...r })) : [];
  st.history = Array.isArray(body.history) ? body.history.slice(-1500).map(r => ({ ...r })) : [];
  if (Array.isArray(body.addItems)) st.addItems = body.addItems.slice(0, 40);
  if (Array.isArray(body.subItems)) st.subItems = body.subItems.slice(0, 40);
  if (body.shop) st.shop = normalizeShop(body.shop);
  if (body.className) st.className = String(body.className).slice(0, 30);
  st.farmOps = [];
  await saveState(env, st);
  const users = await getUsers(env);
  return json(publicState(st, { me: { name: user.name, role: user.role, isAdmin: user.role === 'admin' }, hasAdmin: users.some(u => u.role === 'admin') }));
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
  if (request.method === 'GET' && path === '/api/state') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    const st = await getState(env);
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
