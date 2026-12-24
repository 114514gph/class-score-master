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
/* 周末与老师在后台配置的节假日期间，宠物饥饿、生命、生病、死亡冷却、玩具亲密与看家计时全部暂停 */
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
 * 生命值 hp：饥饿值归零后开始下降，归零死亡。
 * 饥饿值 hunger：喂食（加分）后 30 分钟（有效时间）开始下降；亲密值越高掉得越慢。
 * 亲密值 intimacy：加分 +(分值×2，最少 1，最多 20)；越高饥饿 / 生命掉得越慢；玩具每小时 +1。
 * 加分 = 喂食：所有存活的宠物都吃饱、心情变开心，生病也会痊愈；有食物槽时还会存粮。
 * 扣分 = 伤心：亲密下降；未喂食期间累计扣分满 10 分 → 生病。
 * 生病后 48 小时（有效时间）内没有喂食 → 死亡；饥饿值归零也会生病。
 * 死亡后 3 天（有效时间）内该学生不能重新领养。
 * 领养扣 15 积分，积分不够可以扣成负数。
 * 周末、周日与后台配置的节假日：以上计时全部暂停。
 */
var PET_ADOPT_COST = 15;
var PET_MAX = 100;
var PET_DEATH_COOLDOWN = 3 * 24 * 3600 * 1000;
var PET_BUY_COOLDOWN = 3 * 24 * 3600 * 1000;
var PET_REPLACE_COST = 5;
var PET_ABANDON_COST = 2;
var PET_SICK_DEATH = 2 * 24 * 3600 * 1000;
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

/* 纯函数：按有效经过时间推进一只宠物的饥饿 / 生命 / 生病 / 死亡（不修改原对象） */
function evolvePet(p, now){
  const q = normalizePet(p);
  if(!q) return null;
  if(q.dead) return q;
  const t = Math.max(petNum(q.lastTickAt, 0), petNum(q.adoptedAt, 0));
  if(!(now > t)) return q;
  const holidays = petHolidayList();
  const A = petActiveMs(t, now, holidays);
  if(A <= 1e-6){ q.lastTickAt = now; return q; }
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
  if(zeroReached && hp > 0){
    const hpFrom = zeroReal || t;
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
  if(sick && sickAt){
    const sickActive = petActiveMs(sickAt, now, holidays);
    if(sickActive >= PET_SICK_DEATH - 1e-6){
      q.dead = true;
      q.deadAt = petAddActiveMs(sickAt, PET_SICK_DEATH, holidays) || now;
      hp = 0; sick = false;
    }
  }
  if(!q.dead && hp <= 0){
    q.dead = true;
    q.deadAt = hpZeroReal || now;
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

/* 冷却：宠物死亡 3 天（有效时间）内不能重新领养；花 5 积分更换宠物后 3 天内不能再买宠物 */
function petAdoptBlock(stu, now){
  const list = normalizePets(stu.pets);
  const holidays = petHolidayList();
  let deathRemain = 0, deathUntil = 0;
  list.forEach(p => {
    if(p.dead && p.deadAt){
      const left = PET_DEATH_COOLDOWN - petActiveMs(p.deadAt, now, holidays);
      if(left > deathRemain){ deathRemain = left; deathUntil = now + left; }
    }
  });
  const buyUntil = petNum(stu && stu.petBuyBlockUntil, 0);
  if(deathRemain > 0) return { blocked:true, reason:'death', until:deathUntil, remainMs:deathRemain };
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
  const pet = normalizePet({
    id:'p' + now.toString(36) + (makeId ? makeId() : Math.random().toString(36).slice(2, 7)),
    kind:String(kind || 'cat'),
    name:'',
    adoptedAt:now, lastFedAt:now, lastPetAt:0, lastTickAt:now,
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
function petAbandonForStudent(stu, petId, now, classFarm){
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
  if(classFarm){
    if(Array.isArray(classFarm.guardPets)){
      classFarm.guardPets = classFarm.guardPets.filter(g => !(g && String(g.ownerId) === String(stu.id) && String(g.petId) === String(petId)));
    }
    if(String(classFarm.guardPetId || '') === String(petId) && String(classFarm.guardOwnerId || '') === String(stu.id)){
      classFarm.guardPetId = '';
      classFarm.guardOwnerId = '';
    }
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

/* ===== 全班共享农场（电脑端 / 云端 Worker / 手机端共用规则） =====
 * 2.12.0：30 块格子田由全班共用，不标学生姓名；积分与全班农场币双货币（10 农场币 = 1 积分）。
 * 买种子先扣全班农场币，不足时弹窗选学生，用整数积分补足（不出现小数）；收获只加全班农场币。
 * 自动收菜、自动种菜可开关；人机随机时间、随机数量偷菜；多只宠物可同时在学生加扣分面板安排看家。
 */
const FARM_PLOT_COUNT = 30;
const FARM_COIN_RATE = 10;
const FARM_AI_MIN_MS = 10 * 60 * 1000;
const FARM_AI_MAX_MS = 40 * 60 * 1000;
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
    autoPlant:'', guardPets:[], aiNextAt:0, logs:[] };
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
      if(v > 0) steals[String(k).slice(0, 40)] = v;
    });
  }
  return { seed:sd.id, plantedAt:plantedAt, steals:steals };
}
function farmGuardKeyOf(ownerId, petId){
  return String(ownerId == null ? '' : ownerId) + '|' + String(petId == null ? '' : petId);
}
function normalizeGuardPets(src){
  const out = [];
  const seen = new Set();
  (Array.isArray(src) ? src : []).forEach(g => {
    if(!g || typeof g !== 'object') return;
    const sid = String(g.ownerId == null ? '' : g.ownerId).trim();
    const pid = String(g.petId == null ? '' : g.petId).trim();
    if(!sid || !pid) return;
    const key = farmGuardKeyOf(sid, pid);
    if(seen.has(key)) return;
    seen.add(key);
    out.push({ ownerId:sid, petId:pid });
  });
  return out;
}
function normalizeFarm(raw){
  const src = raw && typeof raw === 'object' ? raw : {};
  const f = emptyFarm();
  f.coins = Math.max(0, Math.floor(petNum(src.coins, 0)));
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
  f.autoPlant = farmSeedOf(src.autoPlant) ? String(src.autoPlant) : '';
  let guard = normalizeGuardPets(src.guardPets);
  if(!guard.length && src.guardPetId){
    guard = normalizeGuardPets([{ ownerId:src.guardOwnerId, petId:src.guardPetId }]);
  }
  f.guardPets = guard;
  f.aiNextAt = Math.max(0, Math.round(petNum(src.aiNextAt, 0)));
  if(Array.isArray(src.logs)){
    f.logs = src.logs.filter(x => x && typeof x === 'object').slice(-16).map(x => ({
      time:petNum(x.time, 0), text:String(x.text || '').slice(0, 100)
    }));
  }
  return f;
}
/* 旧版每人一个农场升级到全班共享农场：保留旧种子、已种作物和旧农场币（汇总到全班钱包） */
function migrateClassFarm(students){
  const f = emptyFarm();
  let slot = 0;
  let coins = 0;
  const guards = [];
  (Array.isArray(students) ? students : []).forEach(s => {
    if(!s || typeof s !== 'object') return;
    const old = s.farm && typeof s.farm === 'object' ? s.farm : null;
    if(!old) return;
    const c = Math.floor(petNum(old.coins, 0));
    if(c > 0) coins += c;
    if(old.seeds && typeof old.seeds === 'object'){
      Object.keys(old.seeds).forEach(k => {
        if(FARM_SEED_MAP[k]) f.seeds[k] = Math.min(9999, Number(f.seeds[k] || 0) + Math.floor(petNum(old.seeds[k], 0)));
      });
    }
    if(Array.isArray(old.plots)){
      old.plots.forEach(p => {
        if(p && slot < FARM_PLOT_COUNT){
          const np = normalizePlot({ seed:p.seed, plantedAt:p.plantedAt, steals:p.steals });
          if(np) f.plots[slot++] = np;
        }
      });
    }
    if(old.autoHarvest) f.autoHarvest = true;
    if(!f.autoPlant && old.autoPlant && farmSeedOf(old.autoPlant)) f.autoPlant = String(old.autoPlant);
    if(Array.isArray(old.guardPets)) guards.push(...old.guardPets);
    if(old.guardPetId) guards.push({ ownerId:s.id, petId:old.guardPetId });
  });
  f.coins = Math.min(99999999, coins);
  f.guardPets = normalizeGuardPets(guards);
  return normalizeFarm(f);
}
function farmLog(f, time, text){
  if(!Array.isArray(f.logs)) f.logs = [];
  f.logs.push({ time:time, text:String(text || '').slice(0, 100) });
  if(f.logs.length > 16) f.logs = f.logs.slice(-16);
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
function farmGuardPets(farm, students){
  const f = farm && typeof farm === 'object' ? farm : null;
  if(!f || !Array.isArray(f.guardPets) || !f.guardPets.length) return [];
  const list = Array.isArray(students) ? students : [];
  const out = [];
  const seen = new Set();
  f.guardPets.forEach(g => {
    if(!g || typeof g !== 'object') return;
    const key = farmGuardKeyOf(g.ownerId, g.petId);
    if(seen.has(key)) return;
    const owner = list.find(x => x && String(x.id) === String(g.ownerId));
    if(!owner) return;
    const pet = normalizePets(owner.pets).find(p => !p.dead && String(p.id) === String(g.petId));
    if(pet){ seen.add(key); out.push({ owner:owner, pet:pet }); }
  });
  return out;
}
function farmGuardPet(farm, students){
  const list = farmGuardPets(farm, students);
  return list[0] || null;
}
function farmGuardActive(farm, students){ return farmGuardPets(farm, students).length > 0; }
function farmIsGuarding(farm, students, ownerId, petId){
  return farmGuardPets(farm, students).some(e => String(e.owner.id) === String(ownerId) && String(e.pet.id) === String(petId));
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
function farmAiNextDelay(rng){
  const r = typeof rng === 'function' ? rng() : Math.random();
  return FARM_AI_MIN_MS + Math.floor(Math.max(0, Math.min(0.999999, r)) * (FARM_AI_MAX_MS - FARM_AI_MIN_MS + 1));
}
function farmSchedulerAi(f, now, rng){
  f.aiNextAt = now + farmAiNextDelay(rng);
}
function farmFindStudent(students, id){
  if(!Array.isArray(students)) return null;
  return students.find(s => s && String(s.id) === String(id)) || null;
}
/* 全班农场推进：自动收菜（加全班农场币）、自动种菜、人机随机偷菜；返回是否有变化 */
function farmTickAll(farm, students, now, rng){
  if(!farm || typeof farm !== 'object') return false;
  const list = Array.isArray(students) ? students : [];
  if(!Array.isArray(farm.plots)) farm.plots = new Array(FARM_PLOT_COUNT).fill(null);
  if(!farm.seeds || typeof farm.seeds !== 'object') farm.seeds = {};
  if(!Array.isArray(farm.logs)) farm.logs = [];
  if(!Array.isArray(farm.guardPets)) farm.guardPets = [];
  farm.coins = Math.max(0, Math.floor(petNum(farm.coins, 0)));
  const r = typeof rng === 'function' ? rng : Math.random;
  let changed = false;

  // 清理已经离世、被舍弃或不存在的看家宠物
  const validKeys = new Set(farmGuardPets(farm, list).map(e => farmGuardKeyOf(e.owner.id, e.pet.id)));
  const pruned = farm.guardPets.filter(g => g && validKeys.has(farmGuardKeyOf(g.ownerId, g.petId)));
  if(pruned.length !== farm.guardPets.length){ farm.guardPets = pruned; changed = true; }
  if(!farm.aiNextAt){ farmSchedulerAi(farm, now, r); changed = true; }

  if(farm.autoHarvest){
    for(let i = 0; i < FARM_PLOT_COUNT; i++){
      const p = farm.plots[i];
      if(!p || !farmPlotRipe(p, now)) continue;
      const sd = farmSeedOf(p.seed);
      if(!sd) continue;
      const v = farmHarvestValue(p);
      farm.coins = Math.min(99999999, Math.floor(petNum(farm.coins, 0) + v));
      farm.plots[i] = null;
      farmLog(farm, now, '自动收获 ' + sd.name + ' +' + v + ' 农场币');
      changed = true;
    }
  }
  if(farm.autoPlant && Number(farm.seeds[farm.autoPlant] || 0) > 0){
    const sd = farmSeedOf(farm.autoPlant);
    if(sd){
      for(let i = 0; i < FARM_PLOT_COUNT; i++){
        if(!farm.plots[i] && Number(farm.seeds[sd.id] || 0) > 0){
          farm.seeds[sd.id] = Number(farm.seeds[sd.id] || 0) - 1;
          if(farm.seeds[sd.id] <= 0) delete farm.seeds[sd.id];
          farm.plots[i] = { seed:sd.id, plantedAt:now, steals:{} };
          farmLog(farm, now, '自动种植 ' + sd.name);
          changed = true;
        }
      }
    }
  }

  if(now >= farm.aiNextAt){
    if(!farmGuardActive(farm, list)){
      const ripeIdx = [];
      for(let i = 0; i < FARM_PLOT_COUNT; i++){ if(farm.plots[i] && farmPlotRipe(farm.plots[i], now)) ripeIdx.push(i); }
      if(ripeIdx.length){
        const idx = ripeIdx[Math.min(ripeIdx.length - 1, Math.floor(r() * ripeIdx.length))];
        const p = farm.plots[idx];
        const sd = farmSeedOf(p.seed);
        if(sd){
          const ratio = 0.1 + r() * 0.2;
          let amt = Math.max(1, Math.floor(sd.yield * ratio));
          amt = Math.min(amt, farmHarvestValue(p) - 1);
          if(amt > 0){
            if(!p.steals || typeof p.steals !== 'object') p.steals = {};
            let k = 1;
            while(Object.prototype.hasOwnProperty.call(p.steals, 'ai' + k)) k++;
            p.steals['ai' + k] = amt;
            farmLog(farm, now, '人机偷菜 ' + sd.name + ' -' + amt + ' 农场币，剩余 ' + farmHarvestValue(p) + ' 农场币');
            changed = true;
          }
        }
      }
    }
    farmSchedulerAi(farm, now, r);
    changed = true;
  }
  return changed;
}

/* 买种子报价：先看全班农场币够不够，不够时按 10 农场币 = 1 积分向上取整所需积分（无小数） */
function farmSeedQuote(farm, seedId, qty){
  const sd = farmSeedOf(seedId);
  qty = Math.floor(petNum(qty, 0));
  if(!sd) return { ok:false, error:'种子不存在' };
  if(!(qty >= 1) || qty > 99) return { ok:false, error:'购买数量需为 1–99' };
  const cost = sd.cost * qty;
  const coins = Math.max(0, Math.floor(petNum(farm && farm.coins, 0)));
  const shortfall = Math.max(0, cost - coins);
  const pointsNeeded = shortfall > 0 ? Math.ceil(shortfall / FARM_COIN_RATE) : 0;
  const leftover = coins + pointsNeeded * FARM_COIN_RATE - cost;
  return { ok:true, seed:sd, qty:qty, cost:cost, coins:coins, shortfall:shortfall, pointsNeeded:pointsNeeded, leftover:leftover };
}

/* 农场购买种子：优先扣全班农场币，不足时扣指定学生整数积分兑换农场币补足；积分不足则拒绝且不扣 */
function farmBuySeed(farm, seedId, qty, now, payerStudent){
  if(!farm || typeof farm !== 'object') return { ok:false, error:'农场不存在' };
  const q = farmSeedQuote(farm, seedId, qty);
  if(!q.ok) return q;
  if(q.pointsNeeded > 0 && !payerStudent){
    return { ok:false, needPayer:true, error:'农场币不足，请选择一位学生用积分补足',
      quote:{ cost:q.cost, coins:q.coins, shortfall:q.shortfall, pointsNeeded:q.pointsNeeded } };
  }
  if(q.pointsNeeded > 0){
    const score = petNum(payerStudent.score, 0);
    if(score < q.pointsNeeded){
      return { ok:false, error:'「' + String(payerStudent.name || '同学') + '」积分不足，需要 ' + q.pointsNeeded + ' 分' };
    }
  }
  if(!farm.seeds || typeof farm.seeds !== 'object') farm.seeds = {};
  let pointsUsed = 0;
  if(q.pointsNeeded > 0){
    pointsUsed = q.pointsNeeded;
    payerStudent.score = petRound1(petNum(payerStudent.score, 0) - pointsUsed);
    farm.coins = Math.floor(petNum(farm.coins, 0) + pointsUsed * FARM_COIN_RATE);
  }
  farm.coins = Math.max(0, Math.floor(petNum(farm.coins, 0) - q.cost));
  farm.seeds[q.seed.id] = Math.min(9999, Number(farm.seeds[q.seed.id] || 0) + q.qty);
  let logText = '购买 ' + q.seed.name + '种子 ×' + q.qty + ' -' + q.cost + ' 农场币';
  if(pointsUsed > 0) logText += '（' + pointsUsed + ' 积分兑换 ' + (pointsUsed * FARM_COIN_RATE) + ' 农场币）';
  farmLog(farm, now || Date.now(), logText);
  const msg = '已购买 ' + q.seed.name + '种子 ×' + q.qty
    + (pointsUsed > 0
      ? '（使用 ' + pointsUsed + ' 积分兑换农场币，剩余 ' + farm.coins + ' 农场币）'
      : '（花费 ' + q.cost + ' 农场币，剩余 ' + farm.coins + ' 农场币）');
  return { ok:true, msg:msg, cost:q.cost, pointsUsed:pointsUsed, coinsLeft:farm.coins, payerName:pointsUsed > 0 ? String(payerStudent.name || '同学') : '' };
}
/* 种下作物：只消耗种子库存，不扣积分；全班共用，不记录种植者 */
function farmPlantPlot(farm, idx, seedId, now){
  idx = Math.floor(petNum(idx, -1));
  if(!(idx >= 0 && idx < FARM_PLOT_COUNT)) return { ok:false, error:'地块不存在' };
  if(!farm || typeof farm !== 'object') return { ok:false, error:'农场不存在' };
  if(!Array.isArray(farm.plots)) farm.plots = new Array(FARM_PLOT_COUNT).fill(null);
  if(farm.plots[idx]) return { ok:false, error:'这块地已经种了作物' };
  const sd = farmSeedOf(seedId);
  if(!sd) return { ok:false, error:'请先选择种子' };
  if(!farm.seeds || typeof farm.seeds !== 'object') farm.seeds = {};
  if(Number(farm.seeds[sd.id] || 0) < 1) return { ok:false, error:'没有 ' + sd.name + '种子，请先去种子商店购买' };
  farm.seeds[sd.id] = Number(farm.seeds[sd.id] || 0) - 1;
  if(farm.seeds[sd.id] <= 0) delete farm.seeds[sd.id];
  farm.plots[idx] = { seed:sd.id, plantedAt:now || Date.now(), steals:{} };
  farmLog(farm, now || Date.now(), '种下 ' + sd.name);
  return { ok:true, msg:'已种下 ' + sd.name };
}
/* 收获：成熟作物按剩余产量给全班农场币，不加任何学生积分 */
function farmHarvestPlot(farm, idx, now){
  idx = Math.floor(petNum(idx, -1));
  if(!(idx >= 0 && idx < FARM_PLOT_COUNT)) return { ok:false, error:'地块不存在' };
  if(!farm || !Array.isArray(farm.plots)) return { ok:false, error:'农场不存在' };
  const p = farm.plots[idx];
  if(!p) return { ok:false, error:'这块地还是空的' };
  if(!farmPlotRipe(p, now || Date.now())) return { ok:false, error:'作物还没成熟' };
  const sd = farmSeedOf(p.seed);
  if(!sd) return { ok:false, error:'作物不存在' };
  const v = farmHarvestValue(p);
  farm.coins = Math.min(99999999, Math.floor(petNum(farm.coins, 0) + v));
  farm.plots[idx] = null;
  farmLog(farm, now || Date.now(), '收获 ' + sd.name + ' +' + v + ' 农场币');
  return { ok:true, msg:'收获 ' + sd.name + ' +' + v + ' 农场币', value:v, seed:sd.id, coinsLeft:farm.coins };
}
function farmToggleAutoHarvest(farm, on){
  if(!farm || typeof farm !== 'object') return { ok:false, error:'农场不存在' };
  farm.autoHarvest = !!on;
  return { ok:true, msg:farm.autoHarvest ? '已开启自动收菜' : '已关闭自动收菜' };
}
function farmSetAutoPlant(farm, seedId){
  if(!farm || typeof farm !== 'object') return { ok:false, error:'农场不存在' };
  if(!seedId){ farm.autoPlant = ''; return { ok:true, msg:'已关闭自动种菜' }; }
  const sd = farmSeedOf(seedId);
  if(!sd) return { ok:false, error:'种子不存在' };
  farm.autoPlant = sd.id;
  return { ok:true, msg:'自动种菜已设为 ' + sd.name };
}
/* 看家宠物：key 为 "学生id|宠物id"；支持多只同时看家，enable 明确开启/取消，不传则切换 */
function farmSetGuardPet(farm, students, key, enable){
  if(!farm || typeof farm !== 'object') return { ok:false, error:'农场不存在' };
  if(!Array.isArray(farm.guardPets)) farm.guardPets = [];
  key = String(key || '');
  if(!key){
    if(enable === false){ farm.guardPets = []; return { ok:true, msg:'已取消全部看家' }; }
    return { ok:false, error:'请选择宠物' };
  }
  const parts = key.split('|');
  const sid = parts[0] || '', pid = parts.slice(1).join('|');
  if(!sid || !pid) return { ok:false, error:'宠物信息不正确' };
  const gk = farmGuardKeyOf(sid, pid);
  const idx = farm.guardPets.findIndex(g => g && farmGuardKeyOf(g.ownerId, g.petId) === gk);
  const want = typeof enable === 'boolean' ? enable : (idx < 0);
  if(!want){
    if(idx >= 0) farm.guardPets.splice(idx, 1);
    return { ok:true, msg:'已取消宠物看家' };
  }
  const owner = farmFindStudent(students, sid);
  if(!owner) return { ok:false, error:'没有找到这位学生' };
  const pet = normalizePets(owner.pets).find(p => String(p.id) === String(pid));
  if(!pet) return { ok:false, error:'没有找到这只宠物' };
  if(pet.dead) return { ok:false, error:'这只宠物已经离开了' };
  if(idx < 0) farm.guardPets.push({ ownerId:String(owner.id), petId:String(pet.id) });
  return { ok:true, msg:'宠物已去农场看家' };
}
function farmToggleGuardPet(farm, students, key){
  const parts = String(key || '').split('|');
  const sid = parts[0] || '', pid = parts.slice(1).join('|');
  const guarding = !!(sid && pid && farmIsGuarding(farm, students, sid, pid));
  return farmSetGuardPet(farm, students, key, !guarding);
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
  return { students: [], records: [], history: [], addItems: null, subItems: null, version: 0, updatedAt: 0, className: '默认班级', shop: { ...DEFAULT_SHOP }, farm: emptyFarm(), holidays: [], farmOps: [] };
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
  st.holidays = normalizeHolidays(st.holidays);
  PET_HOLIDAYS = st.holidays;
  if(!Array.isArray(st.farmOps)) st.farmOps = [];
  st.students.forEach(s => {
    s.pets = normalizePets(s.pets);
    s.petAdoptCount = Math.max(Math.floor(petNum(s.petAdoptCount, 0)), s.pets.length > 0 ? 1 : 0);
    s.farm = normalizeFarm(s.farm);
    s.petBuyBlockUntil = petNum(s.petBuyBlockUntil, 0);
  });
  if(!st.farm || typeof st.farm !== 'object') st.farm = migrateClassFarm(st.students);
  st.farm = normalizeFarm(st.farm);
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
  st.farm = normalizeFarm(st.farm);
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
  return { ...s, pets, petAdoptCount:Math.max(Math.floor(petNum(s.petAdoptCount, 0)), pets.length > 0 ? 1 : 0), farm:normalizeFarm(s.farm), petBuyBlockUntil:petNum(s.petBuyBlockUntil, 0) };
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
    farm: normalizeFarm(st.farm),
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
  st.farm = normalizeFarm(st.farm);
  farmTickAll(st.farm, st.students, now(), Math.random);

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
    const res = petAbandonForStudent(s, body.petId, t0, st.farm);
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
    const s = st.students.find(x => String(x.id) === String(body.studentId)) || null;
    const action = String(body.action || '');
    const t0 = now();
    let res = { ok: false, error: '未知农场操作' };
    if (action === 'buySeed') {
      res = farmBuySeed(st.farm, String(body.seedId || ''), body.qty, t0, s);
    } else if (action === 'plant') {
      res = farmPlantPlot(st.farm, body.plotIdx, String(body.seedId || ''), t0);
    } else if (action === 'harvest') {
      res = farmHarvestPlot(st.farm, body.plotIdx, t0);
    } else if (action === 'autoHarvest') {
      res = farmToggleAutoHarvest(st.farm, !!body.value);
    } else if (action === 'autoPlant') {
      res = farmSetAutoPlant(st.farm, String(body.seedId || ''));
    } else if (action === 'guardPet') {
      res = farmSetGuardPet(st.farm, st.students, String(body.guardKey || ''), typeof body.value === 'boolean' ? body.value : undefined);
    }
    if (!res.ok) return json({ ok: false, error: res.error, needPayer: !!res.needPayer, quote: res.quote || null }, 409);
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
  await ensureClass(env, body.classId, body.className || '');
  const st = await getState(env, body.classId);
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
  if (body.farm && typeof body.farm === 'object') st.farm = normalizeFarm(body.farm);
  else st.farm = migrateClassFarm(body.students);
  if (Array.isArray(body.holidays)) st.holidays = normalizeHolidays(body.holidays);
  PET_HOLIDAYS = st.holidays;
  st.farmOps = [];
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
    if (farmTickAll(st.farm, st.students, now(), Math.random)) await saveState(env, st);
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
