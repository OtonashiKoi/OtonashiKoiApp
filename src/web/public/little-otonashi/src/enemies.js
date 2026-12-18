// Surface zero is the continuous ground. Ledges follow in map order.
let surfaces = [],
  pathsBySpeed = new Map(),
  hostileShots = [],
  groundFlashes = [];
const supportAt = (x, y) =>
  surfaces.reduce(
    (best, s, i) =>
      x >= s[0] - 1 &&
      x <= s[0] + s[2] + 1 &&
      y <= s[1] + 1 &&
      s[1] < surfaces[best][1]
        ? i
        : best,
    0,
  );
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const jumpVelocity = 258;
const leapSpeed = 86;
const fieldGravity = 550;
// One-way platforms only catch a body that crossed their top while descending.
function landingSurface(x, previousY, y) {
  if (y < previousY) return null;
  let landing = null;
  for (let i = 0; i < surfaces.length; i++) {
    const [left, top, width] = surfaces[i];
    if (x >= left - 1 && x <= left + width + 1 &&
        previousY <= top + .1 && y >= top && (landing === null || top < surfaces[landing][1]))
      landing = i;
  }
  return landing;
}
function prepareTerrain() {
  surfaces = [[0, groundY, room.width], ...room.ledges];
  pathsBySpeed.clear();
  hostileShots = [];
  groundFlashes = [];
}
// Build links from actual landings, including any intervening ledge. Planning
// and movement use the same launch impulse, fixed physics step and collision.
function platformPaths(airSpeed) {
  if (pathsBySpeed.has(airSpeed)) return pathsBySpeed.get(airSpeed);
  const graph = surfaces.map(() => []);
  for (const [from, [left, top, width]] of surfaces.entries()) {
    const tried = new Set();
    function trace(start, target, drop) {
      const key = [start, target, drop].join("/");
      if (tried.has(key)) return;
      tried.add(key);
      let x = start, y = top, vy = drop ? 0 : -jumpVelocity;
      for (let n = 1; n <= 240; n++) {
        const prev = y;
        x += clamp(target - x, -airSpeed * step, airSpeed * step);
        vy += fieldGravity * step;
        y += vy * step;
        const to = landingSurface(x, prev, y);
        if (to === null) continue;
        if (to !== from) graph[from].push({ to, start, target, end: x, drop, flight: n * step });
        break;
      }
    }
    for (const [to, [other, y, w]] of surfaces.entries()) {
      if (from === to || top - y > jumpVelocity ** 2 / (2 * fieldGravity)) continue;
      for (const target of [other + 5, other + w / 2, other + w - 5]) {
        if (from > 0 && y > top) {
          for (const [edge, dir] of [[left - 1, -1], [left + width + 1, 1]]) {
            if ((target - edge) * dir > 0 && Math.abs(target - edge) <= airSpeed * 1.4)
              trace(edge, target, true);
          }
        }
        const start = clamp(target, left + 3, left + width - 3);
        if (Math.abs(target - start) <= airSpeed * 1.4) trace(start, target, false);
      }
    }
    if (from > 0) {
      trace(left - 1, Math.max(6,left - 12), true);
      trace(left + width + 1, Math.min(room.width - 6,left + width + 12), true);
    }
  }
  pathsBySpeed.set(airSpeed, graph);
  return graph;
}
function chaseStep(m, goal, speed, airSpeed) {
  if (!m.alert || goal === m.surface) return null;
  if (m.route?.from === m.surface && m.route.goal === goal && m.route.airSpeed === airSpeed)
    return m.route.first;
  const graph = platformPaths(airSpeed);
  const queue = [{ at: m.surface, x: m.x, cost: 0, first: null }];
  const visited = new Set();
  let first = null;
  while (queue.length) {
    queue.sort((a,b) => b.cost - a.cost);
    const node = queue.pop();
    if (node.at === goal) { first = node.first; break; }
    if (visited.has(node.at)) continue;
    visited.add(node.at);
    for (const edge of graph[node.at]) {
      if (!visited.has(edge.to)) queue.push({ at: edge.to, x: edge.end,
        cost: node.cost + Math.abs(edge.start-node.x)/speed + edge.flight,
        first: node.first || edge });
    }
  }
  m.route = { from: m.surface, goal, airSpeed, first };
  return first;
}
// Light enemies turn in a pack, heavy ones commit to a short, readable windup.
// Only a direct player hit starts a pack response. It cannot cascade across a field.
const packHunters=new Set([6,12,20,25]);
function callPack(m){
  if(room.tutorial || !packHunters.has(m.type.id) || m.packCalled)return;
  m.packCalled=true;
  let nearest=null, distance=86;
  for(const ally of mobs){
    if(ally===m || ally.hp<=0 || ally.alert || ally.surface!==m.surface || !packHunters.has(ally.type.id))continue;
    const gap=Math.abs(m.x-ally.x);
    if(gap<distance){distance=gap;nearest=ally;}
  }
  if(nearest){
    nearest.alert=true;
    nearest.focus=m.focus;
    nearest.nextCast=time+1;
  }
}
// Same distance, impulse and animation clock on the client and in the room.
const lightBD = {speed:40, push:.08, pose:.16};
const heavyBD = {speed:96, push:.15, pose:.26};
// World distances for weak and strong hits. Timing and boss immunity stay shared.
const weaponPush = {
  dagger:[1.8,8], unarmed:[2.4,10], sword_1h:[3.2,14.4], sword_2h:[4.5,18],
  axe_1h:[3.5,15], axe_2h:[4.7,19], mace_1h:[3.8,16], mace_2h:[5,21],
  bow:[2,9], staff_1h:[2.8,12], staff_2h:[4,17], dice:[2.2,10],
};
// A chain belongs to one attacker and one target. No client-supplied step.
// Leave enough time for two consecutive swings of a slow weapon at AGI 1.
// Recovery and ground recoil use different clocks. Stage 3 is the heavy
// reaction, even for a two-hit finisher or the fourth dagger input.
const meleeLengths={dagger:4,sword_1h:3,axe_1h:3,mace_1h:3,sword_2h:2,axe_2h:2,mace_2h:2};
function meleeReaction(weapon,beat) {
  const count=meleeLengths[weapon];
  return count && Number.isInteger(beat) && beat>=1 && beat<=count ?
    (beat===count ? 3 : beat===1 ? 1 : 2) : 0;
}
function onAttackFloor(m,y) {
  // Use the supporting platform, never a tall sprite's head or weapon tip.
  // Equal-height ledges share a lane. A flying mob keeps its departure floor.
  if(m.practiceBell)return true;
  const feet=surfaces[m.surface]?.[1] ?? m.y;
  return y==null || Math.abs(feet-y)<=1;
}
const groundChainWindow=1.65;
function groundChainStep(last,now=time) {
  return last && now>=last.at && now-last.at<=groundChainWindow ? last.step%3+1 : 1;
}
function groundChainTarget(m) {
  return !m.lord && !arenaBosses.has(m.type.id) && !m.finale && !m.vy && m.airTarget==null && !m.stunFall;
}
// Cap early horizontal travel at a conservative distance from the near body edge.
// This limits recoil only. Contact still uses the actual sweep on every swing.
const chainReach={
  dagger:22,unarmed:18,sword_1h:29,sword_2h:32,axe_1h:22,axe_2h:28,
  mace_1h:20,mace_2h:29,bow:19,staff_1h:22,staff_2h:24,dice:16
};
function monsterBDProfile(weapon,heavy,chain=0,m,attackerX) {
  const base=heavy?heavyBD:lightBD;
  const distances=weaponPush[weapon];
  const reach=distances?.[heavy?1:0];
  if(!Number.isFinite(reach))return base;
  if(!chain)return {...base,speed:reach/base.push};
  // Keep reactions close to the player until the third contact. Cast interruption
  // follows the heavy reaction, independently of the distance limit.
  const finish=chain===3;
  const push=finish?.15:.08;
  let distance=finish ? (heavy?reach:reach*1.8) :
    distances[0]*(heavy ? (chain===1?.7:1) : (chain===1?.4:.6));
  if(!finish && m && Number.isFinite(attackerX)){
    const gap=Math.abs(m.x-attackerX)-m.bodyRadius;
    distance=Math.min(distance,Math.max(0,chainReach[weapon]-gap));
  }
  const stagger=finish ? (heavy?.30:.18) : (heavy?.17:.12);
  return {...base,push,speed:distance/push,stagger};
}
function spellImpact(weapon,style,skill) {
  // A staff bash is physical. A bow can deliver a bard's spell or an arrow.
  return ((weapon==="staff_1h" || weapon==="staff_2h") && style!=="melee") ||
    skill==="bard_crescendo" || skill==="bard_silence_song";
}
function monsterBDThreshold(type,weapon) {
  // Rare outdoor spawns share the boss flag, but only arena bosses use 10% max HP.
  if(arenaBosses.has(type.id))return Math.ceil(type.hp/10);
  const pct=meleeLengths[weapon] ? (weapon.endsWith("_2h")?60:80) : 100;
  return Math.max(1,Math.ceil(type.bd*pct/100));
}
// Gale has two light cuts and one finisher. Arena rules take precedence.
function heavyReaction(type,damage,gale=0,weapon){
  return gale && !arenaBosses.has(type.id) ? gale===3 : damage>=monsterBDThreshold(type,weapon);
}
function applyMonsterBD(m, damage, dir, weapon, chain=0, attackerX, gale=0, magic=false) {
  if (m.lord || m.finale || !(damage>0)) return;
  const interrupts=heavyReaction(m.type,damage,gale,weapon);
  if(magic)m.slow=Math.max(m.slow||0,time+.35);
  // Do not cancel an ally's ongoing launch or turn a spell into a launch.
  if(interrupts && m.cast && !m.hammerFlight) {
    m.cast=null;
    m.nextCast=Math.max(m.nextCast||0,time+.65);
  }
  const heavy=!magic && interrupts;
  if (m.hammerFlight || (!heavy && m.bdHeavy && m.bdUntil>time)) return;
  const profile=monsterBDProfile(weapon,heavy,chain,m,attackerX);
  m.bdHeavy=heavy;
  m.bdUntil=time+profile.pose;
  m.bdDir=-dir;
  if(magic)return;
  if (m.type.id===33 || (!heavy && arenaBosses.has(m.type.id)) || enemyDisabled(m) || m.stunFall) return;
  if (heavy || (chain && !m.cast && !(m.releaseUntil>time)))
    m.stagger=Math.max(m.stagger||0,time+(profile.stagger??.17));
  m.knockTime=profile.push;
  m.knockSpeed=dir*profile.speed;
}
// Both client prediction and room simulation use the same ledge-bounded endpoint.
// Outbound damage still triggers BD, but won't knock prey beyond the turnaround.
function axePull(m,x,floorY,leg){
  if(!leg || m.finale || m.practiceBell || m.type.boss || arenaBosses.has(m.type.id) ||
     !Number.isFinite(x) || !Number.isFinite(floorY) || !onAttackFloor(m,floorY) ||
     m.vy || m.airTarget!=null || m.stunFall || enemyDisabled(m))return null;
  const surface=surfaces[m.surface];
  if(!surface)return null;
  const [left,,width]=surface;
  if(x<left-1 || x>left+width+1)return null;
  const gap=m.x-x, stop=13+m.bodyRadius;
  const travel=leg===2 ? Math.min(96,Math.max(0,Math.abs(gap)-stop)) : 0;
  const to=clamp(m.x-Math.sign(gap)*travel,left+3,left+width-3);
  return {to:travel?to:m.x,duration:clamp(travel/370,.09,.25)};
}
function applyAxeLeg(m,x,floorY,leg){
  if(!m.hp)return;
  const pull=axePull(m,x,floorY,leg);
  if(!pull)return;
  m.knockTime=pull.to===m.x ? 0 : pull.duration;
  m.knockSpeed=(pull.to-m.x)/pull.duration;
  if(leg===2)m.stagger=Math.max(m.stagger||0,time+pull.duration+.14);
}
// Shared by local encounters and the authoritative room. A struck monster
// follows ordinary gravity and can fall off a ledge. Only the initial swing launches.
const hammerThrow={speed:200,push:.36,rise:132,pose:.48,ratio:.5};
function startHammerFlight(m,dir,amount,character){
  if(m.lord || m.type.id===33 || m.finale || m.practiceBell || m.hp<=0 || !(amount>0))return;
  const h=hammerThrow;
  m.airTarget=m.route=m.cast=null;
  m.stunFall=false;
  m.knockSpeed=dir*h.speed;m.knockTime=h.push;m.vy=-h.rise;
  m.bdHeavy=true;m.bdDir=-dir;m.bdUntil=time+h.pose;
  m.stagger=Math.max(m.stagger||0,time+h.pose);
  m.nextCast=Math.max(m.nextCast||0,time+.65);
  m.hammerFlight={character,dir,amount:Math.max(1,Math.round(amount*h.ratio)),
    floor:surfaces[m.surface]?.[1]??m.y,stun:m.stun||0,freeze:m.freeze||0};
}
function hammerCrashes(m,x0,y0,deal){
  const f=m.hammerFlight;
  if(!f)return;
  if(m.hp<=0 || m.finale || m.stunFall || m.knockSpeed!==f.dir*hammerThrow.speed ||
      (m.x-x0)*f.dir<=0){m.hammerFlight=null;return;}
  for(const other of mobs){
    if(other===m || other.hp<=0 || other.finale || other.practiceBell ||
       !onAttackFloor(other,f.floor) || other.shared)continue;
    if(other.hammerFlight?.character===f.character && other.hammerFlight.dir===f.dir)continue;
    const dx=(other.x-x0)*f.dir;
    if(dx<0 || dx>Math.abs(m.x-x0)+m.bodyRadius+other.bodyRadius ||
       Math.min(y0,m.y)-m.h>=other.y || Math.max(y0,m.y)<=other.y-other.h)continue;
    // Several bodies from one sweep can cross the same victim. Keep credit
    // independent per attacker, including across a persisted room reload.
    const recent=other.hammerContacts=(other.hammerContacts||[]).filter(c=>c.until>time);
    if(recent.some(c=>c.by===f.character))continue;
    recent.push({by:f.character,until:time+hammerThrow.push+.15});
    other.alert=true;
    if(f.character)other.focus=f.character;
    deal(other,f);
  }
  if(m.knockTime<=0)m.hammerFlight=null;
}
function anchorCitadel(m) {
  const x=room.width/2;
  Object.assign(m,{x,lo:x,hi:x,y:groundY,surface:0,dir:1,speed:0,vy:0,airTarget:null,
    route:null,stunFall:false,stagger:0,knockTime:0,knockSpeed:0});
}
// Centre-to-centre range on level ground. Only walking contact uses this
// horizontal margin. The body that receives player attacks stays unchanged.
const touchRanges={0:19,2:20,3:26,6:29,20:22,21:20,22:35};
function bodyContactRange(m){
  if(m.type.id===33)return 0;
  return (!m.maxHp ? touchRanges[m.type.id] : null) ?? Math.round((heroBodyRadius+m.bodyRadius)*1.14*10)/10;
}
const pursuitInset=1.5;
function moveEnemy(m, dt) {
  if(m.type.id===33)return;
  m.chaseStopX=null;
  if(m.finale || (m.recoverUntil>time && !m.knockTime)){
    if(!m.vy && m.airTarget===null)return;
    m.stunFall=true;
  }
  if(m.alert && !m.packCalled && m.hp<m.type.hp && packHunters.has(m.type.id))callPack(m);
  const motion=typeof talentCombat==="undefined"?null:talentCombat;
  const slow = Math.min(m.slow > time ? 0.45 : 1,motion?.slow(m)??1);
  const speed = m.speed * slow;
  const airSpeed = (arenaBosses.has(m.type.id) ? 138 : leapSpeed) * slow;
  let velocity = 0;
  const recoiling=m.knockTime>0;
  // Existing disables prevent actions but allow forced movement. A fresh
  // stun or freeze during flight still drops the target straight down.
  const flight=m.hammerFlight;
  const launched=flight && (m.stun||0)<=flight.stun && (m.freeze||0)<=flight.freeze;
  if ((enemyDisabled(m) && !launched) || m.stunFall) {
    // Drop vertically until the first surface below, even if the stun ends in midair.
    if (m.airTarget !== null || m.vy !== 0) m.stunFall = true;
    m.airTarget = null;
    m.knockTime = 0;
    m.vy = Math.max(0, m.vy);
  } else if (m.knockTime > 0) {
    velocity = m.knockSpeed * (dt>0 ? Math.min(1,m.knockTime/dt) : 1);
    m.knockTime = m.knockTime <= dt+1e-9 ? 0 : m.knockTime-dt;
  } else if (m.airTarget !== null) {
    velocity = clamp((m.airTarget - m.x) / dt, -airSpeed, airSpeed);
  } else if (!m.cast && !(m.releaseUntil > time) && !(m.stagger > time) && m.vy === 0) {
    const quarry=motion?.decoy(m)||p;
    const goal = m.alert ? supportAt(quarry.x,quarry.y) : m.surface;
    const edge = chaseStep(m, goal, speed, airSpeed);
    if (m.alert && (goal === m.surface || edge)) {
      const [left, , width] = surfaces[m.surface];
      // Follow the actual launch point across floors. On the same surface
      // face the target even when easing apart after a player walks through.
      if(!edge){
        m.dir=Math.sign(quarry.x-m.x)||m.dir;
        const gap=bodyContactRange(m)-pursuitInset;
        const margin=room.tutorial ? 6 : 3;
        m.chaseStopX=clamp(quarry.x-m.dir*gap,left+margin,left+width-margin);
      }
      const target=edge ? edge.start : m.chaseStopX;
      velocity = clamp((target - m.x) / dt, -speed, speed);
      if (edge && Math.abs(m.x - target) < .01) {
        m.airTarget = edge.target;
        m.vy = edge.drop ? 0 : -jumpVelocity;
        velocity = clamp((edge.target - m.x) / dt, -airSpeed, airSpeed);
      }
      if (edge && Math.abs(velocity) > 1) m.dir = Math.sign(velocity);
    } else {
      velocity = m.dir * speed;
      if ((m.dir < 0 && m.x <= m.lo) || (m.dir > 0 && m.x >= m.hi)) {
        m.dir *= -1;
        velocity = -velocity;
      }
    }
  }
  // A jump can change horizontal direction at takeoff; knockback keeps the struck facing.
  if (velocity && m.chaseStopX===null && !recoiling && !enemyDisabled(m) && !m.stunFall && !(m.stagger > time))
    m.dir = Math.sign(velocity);
  const oldY = m.y;
  m.x = clamp(m.x + velocity * dt, 6, room.width - 6);
  m.vy += fieldGravity * dt;
  m.y += m.vy * dt;
  if (m.vy >= 0) {
    const landing = landingSurface(m.x, oldY, m.y);
    if (landing !== null) {
      m.y = surfaces[landing][1];
      if (landing !== m.surface || m.airTarget !== null) m.route = null;
      if (landing !== m.surface) {
        const [left, , width] = surfaces[landing];
        m.lo = Math.max(left + 4, m.x - 42);
        m.hi = Math.min(left + width - 4, m.x + 42);
      }
      m.surface = landing;
      m.stunFall = false;
      m.vy = 0;
      m.airTarget = null;
    }
  }
  if (!(enemyDisabled(m) || m.stunFall || m.stagger > time || m.cast || m.releaseUntil > time))
    m.phase += dt * (3.8 + Math.abs(velocity) * .055);
}
// These are action-game attacks. The source mid-zone monsters have no active skill entries.
function enemyAttackKind(type) {
  if (arenaBosses.has(type.id)) return type.id === 22 ? "slimeBoss" : "boss";
  if (type.zone==="ancient_city")return ({28:"arrow",29:"spell",31:"shock",32:"spell"})[type.id]||null;
  if (type.zone !== "mid" || type.level < 15) return null;
  if (type.id === 8) return "arrow";
  if (type.id === 13) return "spell";
  return "shock";
}
const royalSlimeId = 22;
const castLockTime = .48;
const shockHeight = 12;
// Only the walking body can inflict touch damage. Cast areas resolve
// separately. Neither the old strike frames nor the spell's reach are used.
function walkFrame(m){return Math.floor(m.phase)%4;}
function updateBodyContact(m){
  if(m.type.id===33 || m.finale || m.recoverUntil>time)return;
  if(m.hp<=0 || m.cast || m.releaseUntil>time || m.stunFall || enemyDisabled(m) ||
     m.stagger>time || m.knockTime>0 || Math.abs(p.x-m.x)>=bodyContactRange(m) ||
     p.y<=m.y-m.h*.88 || p.y-heroBodyHeight>=m.y)return;
  // Tall monsters cannot damage someone standing on the next floor.
  if(p.y<m.y && p.y===surfaces[supportAt(p.x,p.y)]?.[1] &&
      m.y===surfaces[m.surface]?.[1] && !m.vy)return;
  if(touchesContactCel(m,m.dir))contact(m,1,Math.sign(p.x-m.x)||m.dir);
}
// Offsets are shared by the warning, the burst, and the authoritative hit test.
const bossCastPatterns = {
  33: [
    {kind:"shock",art:"golem_slam",name:"墜城巨岩",radius:40,height:25,duration:1.52,origins:[[0,-172]]},
    {kind:"fan",art:"golem_shards",name:"雙塔晶雨",spreads:[-66,0,66],speed:166,duration:1.12,origins:[[-118,-134],[118,-134]]},
    {kind:"shock",art:"golem_pillars",name:"天罰雷陣",offsets:[-188,-94,0,94,188],radius:20,height:246,duration:1.65,origins:[[-118,-134],[0,-172],[118,-134]]},
    {kind:"spell",art:"golem_core",name:"魔核連星",spreads:[0,0,0],speed:228,duration:1.22,origins:[[0,-172]]},
  ],
  22: [
    {kind:"shock", art:"royal_surge", radius:68, height:20, duration:1.08},
    {kind:"spell", art:"royal_comet", duration:.92},
    {kind:"shock", art:"royal_fountains", name:"雙泉夾擊", offsets:[-56,56], radius:32, height:22, duration:1.16},
    {kind:"spell", art:"royal_bubbles", name:"王冠泡陣", spreads:[-.66,-.33,0,.33,.66], speed:127, duration:1.03},
  ],
  9: [
    {kind:"fan", art:"mirasa_fan", spreads:[-.46,-.23,0,.23,.46], duration:.94},
    {kind:"shock", art:"mirasa_fault", radius:58, height:20, duration:1.06},
    {kind:"arrow", art:"mirasa_snipe", name:"破風狙擊", spreads:[0], speed:265, duration:1.09},
    {kind:"shock", art:"mirasa_spikes", name:"三裂地刺", offsets:[-86,0,86], radius:26, height:22, duration:1.19},
  ],
};
// Same geometry and timings in the solo loop and in the room worker.
const secondPhasePatterns={
  9:[
    {...bossCastPatterns[9][2],name:"聽力測驗",spreads:[-.21,0,.21],speed:218},
    {...bossCastPatterns[9][3],name:"五十音階",offsets:[-152,-76,0,76,152],radius:20},
    {...bossCastPatterns[9][0],name:"突擊小考",spreads:[-.68,-.45,-.22,0,.22,.45,.68],speed:170},
    {...bossCastPatterns[9][1],name:"錯題重考",offsets:[-57,57],radius:31},
  ],
  33:[
    {...bossCastPatterns[33][3],name:"分裂魔星",spreads:[0,-74,74]},
    {...bossCastPatterns[33][0],name:"三重崩城",offsets:[-112,0,112],radius:34},
    {...bossCastPatterns[33][1],name:"王城齊射",origins:[[-118,-134],[0,-172],[118,-134]],speed:181},
    {...bossCastPatterns[33][2],name:"雷牢夾擊",offsets:[-200,-120,-40,40,120,200],radius:18},
  ]
};
const finaleFractions=[.5,.2];
function clearedFinales(m){
  return finaleFractions.filter(f=>m.hp<=Math.round(m.type.hp*f)).length;
}
function resolveMonsterDamage(m,n){
  if(m.finale || m.hp<=0 || n<=0)return 0;
  const before=m.hp;
  const stage=secondPhasePatterns[m.type.id] ? clearedFinales(m) : finaleFractions.length;
  const threshold=stage<finaleFractions.length ? Math.round(m.type.hp*finaleFractions[stage]) : 0;
  m.hp=Math.max(threshold,before-n);
  if(threshold && m.hp===threshold){
    m.hammerFlight=null;
    m.finales=stage+1;
    m.finale={art:m.type.id===9?"lesson":"eclipse",duration:7.6,left:7.6,variant:stage};
    m.finaleContacts={};
    m.cast=m.melee=null;
    m.castIndex=stage*2;
    m.releaseUntil=m.stagger=m.knockTime=m.freeze=m.stun=m.recoverUntil=0;
    m.bleed=m.tear=m.burn=m.poison=null;
    hostileShots=hostileShots.filter(s=>s.owner!==m);
    groundFlashes=[];
  }
  return before-m.hp;
}
function advanceFinale(m,dt,actors,hit){
  const f=m.finale;
  f.left-=dt;
  if(f.left<=1e-8){
    m.finale=null;
    m.finaleContacts=null;
    m.nextCast=m.recoverUntil=time+1.65;
    return;
  }
  const lesson=f.art==="lesson";
  const zones=lesson?lessonHazards(f):eclipseHazards(f);
  for(const a of actors){
    const id=a.character||"solo";
    if(m.finaleContacts[id]>time)continue;
    const area=zones.find(h=>overlapsBody(h.x+h.w/2,h.y+h.h/2,h.w/2,h.h/2,a,heroBodyRadius,heroBodyHeight));
    if(!area)continue;
    m.finaleContacts[id]=time+1.25;
    hit(a,lesson?1.14:f.variant?1.32:1.52,lesson?-1:Math.sign(a.x-area.x-area.w/2)||1,f.art);
  }
}
function waveHits(w, actor) {
  if(w.wait>0 || w.impact)return false;
  const h=w.height || shockHeight;
  return overlapsBody(w.x,w.y-h/2,w.r,h/2,actor,heroBodyRadius,heroBodyHeight);
}
function hostileShotHits(s, actor) {
  if(s.wait>0)return false;
  if(s.huntArt)return overlapsBody(s.x,s.y,6,5,actor,heroBodyRadius,heroBodyHeight);
  const width=s.art ? 7 : 4;
  const height=s.kind==="arrow" ? (s.art ? 3 : 2) : (s.art ? 6 : 4);
  return overlapsBody(s.x,s.y,width,height,actor,heroBodyRadius,heroBodyHeight);
}
function finishHostileShot(s) {
  s.life=0;
  if(s.huntArt)groundFlashes.push({x:s.x,y:s.y,huntArt:s.huntArt,impact:true,life:.35,duration:.35});
  else if(s.art)groundFlashes.push({x:s.x,y:s.y,art:s.art,impact:true,life:.48,duration:.48});
}
function shockCenters(cast) {
  return (cast.offsets || [0]).map(offset => cast.x + offset);
}
// Resolve the locked point once. Twin towers fan out, the central spire sends
// three successive comets down the same path at different speeds.
function launchCitadelVolley(m,cast){
  const comets=cast.art==="golem_core";
  for(const [dx,dy] of cast.origins){
    const x=m.x+dx,y=m.y+dy;
    cast.spreads.forEach((offset,i)=>{
      const aimX=cast.x+offset-x,aimY=Math.max(24,cast.y-y);
      const travel=Math.hypot(aimX,aimY)/cast.speed+(comets?i*.32:0);
      hostileShots.push({owner:m,id:m.serial+"/"+Math.round(time*1000)+"/"+dx+"/"+i,
        art:cast.art,x,y,vx:aimX/travel,vy:aimY/travel,trackLeft:0,life:3.5,kind:cast.kind});
    });
  }
}
function advanceHostileShot(s,dt){
  if(s.wait>0){s.wait=Math.max(0,s.wait-dt);return false;}
  if(s.huntArt)moveHuntShot(s,dt);
  s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
  if(s.owner.hp<=0){s.life=0;return false;}
  if((s.huntArt || s.owner.type.id===33) && s.y>=groundY){
    if(s.bounce>0){s.y=groundY-1;s.vy=-Math.abs(s.vy)*.77;s.bounce--;return true;}
    s.y=groundY;finishHostileShot(s);return false;
  }
  return true;
}
function castTargetY(kind,art){
  if(art==="golem_pillars")return groundY;
  return kind==="shock" ? surfaces[supportAt(p.x,p.y)][1] : p.y-heroBodyHeight/2;
}
// The projectile position sent to the client is the collision centre. Rain
// and crossing shots materialize outside the target's body and travel inward.
function launchHuntVolley(m,c){
  huntSalvo(m,c).forEach((shot,i)=>hostileShots.push({
    owner:m,id:m.serial+"/"+Math.round(time*1000)+"/"+i,huntArt:c.motif,kind:c.kind,...shot
  }));
}
function followHuntCast(m,c){
  // A saved field can still contain a cast started before the rules changed.
  if(c.lock==null){
    const def=huntSpecies.get(m.type.id).skills.find(sk=>sk.name===c.name)||huntPrism;
    Object.assign(c,def);
  }
  if(c.lock===c.duration && c.left<c.duration && c.formation!=="echo")return;
  aimHunt(m,c,p,castTargetY(c.kind,c.art),room.width);
}
function advanceWaves(dt,actors,hit){
  for(const w of groundFlashes){
    if(!(w.wait>0)){w.life-=dt;continue;}
    const owner=mobs.find(m=>m.serial===w.caster && m.hp>0);
    if(!owner){w.life=0;continue;}
    w.wait=Math.max(0,w.wait-dt);
    if(w.wait>0)continue;
    for(const actor of actors)if(waveHits(w,actor))hit(actor,owner,Math.sign(actor.x-w.x)||owner.dir);
  }
  groundFlashes=groundFlashes.filter(w=>w.life>0);
}
function updateEnemyAttack(m, dt) {
  if(m.finale || m.recoverUntil>time)return;
  const boss = m.lord || arenaBosses.has(m.type.id);
  if (!m.alert || enemyDisabled(m) || m.stunFall || (!boss && m.stagger > time)) {
    m.releaseUntil = 0;
    m.cast = null;
    return;
  }
  if (m.releaseUntil > time || (!m.cast && m.knockTime>0 && m.bdHeavy)) return;
  if (m.cast) {
    if(m.lord)followHuntCast(m,m.cast);
    else if (boss && m.cast.left > castLockTime) {
      m.cast.x = p.x;
      m.cast.y = castTargetY(m.cast.kind,m.cast.art);
    }
    m.cast.left -= dt;
    if (m.cast.left > 0) return;
    const cast = m.cast;
    m.cast = null;
    m.releaseUntil = time + .22;
    if(m.lord && cast.kind==="shock"){
      const bursts=huntFootprints(m,cast,room.width).map(cell=>({...cell,caster:m.serial,
        huntArt:cast.motif,life:.56,duration:.56}));
      groundFlashes.push(...bursts);
      if(bursts.some(w=>waveHits(w,p)))contact(m,1.65,Math.sign(p.x-cast.x)||m.dir,"shock");
    }else if (cast.kind === "shock") {
      let struck = false;
      for (const x of shockCenters(cast)) {
        const duration=boss ? 1.05 : .3;
        const wave={x,y:cast.y,r:cast.radius,height:cast.height,art:cast.art,royal:m.type.id===royalSlimeId,life:duration,duration};
        groundFlashes.push(wave);
        struck ||= waveHits(wave,p);
      }
      if (struck) contact(m,boss?1.65:1.35,Math.sign(p.x-cast.x)||m.dir,"shock");
    } else if(m.lord){
      launchHuntVolley(m,cast);
    } else if(m.type.id===33){
      launchCitadelVolley(m,cast);
    } else {
      const x = m.x,
        y = m.y - m.h * 0.52,
        angle = Math.atan2(cast.y - y, cast.x - x);
      const speed = cast.speed || (boss ? 152 : cast.kind === "arrow" ? 158 : 109);
      for (const spread of cast.spreads || [0]) {
        const a = angle + spread;
        hostileShots.push({
          owner: m,
          id: m.serial+"/"+Math.round(time*1000)+"/"+spread,
          art:cast.art,
          x,
          y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          trackLeft: boss && !cast.name && spread === 0 ? .56 : 0,
          life: 2.5,
          kind: cast.kind,
        });
      }
    }
    m.nextCast = time + (m.finales ? 1.3 : boss ? 1.8 : cast.kind === "shock" ? 4.2 : 3.5);
    return;
  }
  let kind = m.lord?"spell":enemyAttackKind(m.type);
  if (!kind || m.nextCast > time || m.airTarget !== null || m.vy !== 0) return;
  const goal = supportAt(p.x, p.y);
  if (!m.lord && goal !== m.surface && m.route?.goal === goal && m.route.first) return;
  let cycle = m.finales ? secondPhasePatterns[m.type.id] : bossCastPatterns[m.type.id];
  if(m.lord){
    cycle=huntSpecies.get(m.type.id).skills;
    if(m.shiny)cycle=[...cycle,huntPrism];
  }
  const pattern = cycle?.[(m.castIndex || 0) % cycle.length];
  if (pattern) kind = pattern.kind;
  const dist = Math.hypot(p.x - m.x, p.y - m.y);
  if (m.type.id!==33 && dist > (m.lord?345:boss ? (kind === "shock" ? 185 : 325) : kind === "shock" ? 106 : 232)) return;
  if (boss) m.stagger = 0;
  if (pattern) m.castIndex = ((m.castIndex || 0) + 1) % cycle.length;
  if(m.type.id!==33)m.dir = Math.sign(p.x - m.x) || m.dir;
  const duration = pattern?.duration || (kind === "shock" ? 0.88 : 0.67);
  m.cast = {
    kind,
    x: p.x,
    y: castTargetY(kind,pattern?.art),
    spreads: kind === "fan" ? [-.32, -.16, 0, .16, .32] : null,
    radius: boss ? (m.type.id === 9 ? 45 : 55) : 29,
    ...pattern,
    left: duration,
    duration,
  };
  if(m.lord)followHuntCast(m,m.cast);
}
function updateHostiles(dt) {
  const active = hostileShots;
  for (const shot of active) {
    if (!(shot.wait>0) && shot.trackLeft > 0) {
      const angle = Math.atan2(shot.vy, shot.vx);
      const delta = Math.atan2(p.y - heroBodyHeight / 2 - shot.y, p.x - shot.x) - angle;
      const turn = Math.min(dt, shot.trackLeft) * (shot.turn||1.65);
      const heading = angle + clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -turn, turn);
      const speed = Math.hypot(shot.vx, shot.vy);
      shot.vx = speed * Math.cos(heading);
      shot.vy = speed * Math.sin(heading);
      shot.trackLeft -= dt;
    }
    if(!advanceHostileShot(shot,dt))continue;
    if (
      hostileShotHits(shot,p)
    ) {
      finishHostileShot(shot);
      contact(shot.owner, shot.kind === "arrow" ? 1 : 1.2, Math.sign(shot.vx), shot.kind);
      if (active !== hostileShots) return;
    }
  }
  hostileShots = active.filter((s) => s.life > 0);
  advanceWaves(dt,[p],(_,owner,dir)=>contact(owner,1.65,dir,"shock"));
}
