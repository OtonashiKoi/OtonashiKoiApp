let lastFieldGate=null;
let roomId = hero.room,
  room = regions[roomId],
  mobs = [],
  loot = [],
  pickups = [],
  floaters = [],
  spawnIn = 0,
  recentDrops = [],
  spawnSerial = 0;
const worldCache = new Map(),
  imagesByKey = {},
  icons = new Map();
function imageAt(url, priority="auto") {
  const i = new Image();
  i.fetchPriority=priority;
  i.src = url;
  return i;
}
for (const [k, path] of Object.entries({
  actors: "assets/world/actors-hd.webp",
  grove: "assets/world/grove-hd.webp",
  plain: "assets/world/plain-hd.webp",
  town: "assets/world/town-hd.webp",
  snow: "assets/scenes/snow.png",
}))
  imagesByKey[k] = imageAt(path);
// A new region can introduce dozens of thumbnails at once. Leave bandwidth
// for newly equipped actions, while actual drops bypass speculative loading.
const preparedDropIcons = new Set(),pendingIcons=new Set();
let warmingIcons=0;
function warmDropIcons(){
  while(warmingIcons<2 && pendingIcons.size){
    const url=pendingIcons.values().next().value;
    pendingIcons.delete(url);
    if(icons.has(url))continue;
    const image=imageAt(url,"low");
    icons.set(url,image);warmingIcons++;
    const done=()=>{
      if(!image.naturalWidth)icons.delete(url);
      warmingIcons--;warmDropIcons();
    };
    image.onload=done;image.onerror=done;
  }
}
function queueDropIcon(id){
  const url=catalog.items[id]?.icon;
  if(url&&!icons.has(url))pendingIcons.add(url);
}
function prepareDropIcons(type) {
  if (preparedDropIcons.has(type.id)) return;
  preparedDropIcons.add(type.id);
  for(const material of MonsterMaterials[type.id]||[])queueDropIcon(material.id);
  for (const id of Object.keys(FieldLoot.metals)) queueDropIcon(id);
  for (const [id] of type.drops) queueDropIcon(id);
  queueDropIcon(rules.ENHANCE_GEMS[FieldLoot.gemTier(type.zone)]);
  warmDropIcons();
}
function iconFor(id) {
  const url = catalog.items[id]?.icon;
  if (!url) return null;
  pendingIcons.delete(url);
  if (!icons.has(url)) icons.set(url, imageAt(url,"high"));
  const i = icons.get(url);
  if(i.fetchPriority==="low")i.fetchPriority="high";
  return i.complete && i.naturalWidth ? i : null;
}
const shopX = 520;
// Match the source game's pickWeightedNextMonster for a monster encounter.
function pickNextMonster(pool, previous, random = Math.random, weights) {
  const eligible = pool.filter((m) => pool.length === 1 || m.id !== previous);
  const total = eligible.reduce((sum, m) => sum + (weights?.[m.id] || m.spawnRate || 10), 0);
  let roll = random() * Math.max(1, total);
  for (const monster of eligible) {
    roll -= weights?.[monster.id] || monster.spawnRate || 10;
    if (roll <= 0) return monster;
  }
  return eligible.at(-1);
}
// Pick uniformly from the free portions of a lane, including the entire ground.
function spawnPoint(players) {
  const spans = [];
  let length = 0;
  for (const [left, y, width] of surfaces) {
    const start = left + (y === groundY ? 85 : 12);
    const end = left + width - (y === groundY ? 70 : 12);
    const blocked = [];
    for (const player of players) {
      if (Math.abs(y - player.y) < 70) blocked.push([player.x - 90, player.x + 90]);
    }
    for (const gate of room.portals) {
      if (Math.abs(y - gate.y) < 34) blocked.push([gate.x - 66, gate.x + 66]);
    }
    for (const m of mobs) {
      if (Math.abs(y - m.y) < 28) blocked.push([m.x - 47, m.x + 47]);
    }
    blocked.sort((a,b) => a[0] - b[0]);
    let cursor = start;
    for (const [lo, hi] of [...blocked, [end, end]]) {
      const gap = Math.min(lo, end) - cursor;
      if (gap > 0) {
        spans.push({cursor, gap, y, start, end});
        length += gap;
      }
      cursor = Math.max(cursor, hi);
      if (cursor >= end) break;
    }
  }
  let distance = Math.random() * length;
  for (const span of spans) {
    if (distance < span.gap) {
      const x = span.cursor + distance;
      return [x, span.y, Math.max(span.start, x - 65), Math.min(span.end, x + 65)];
    }
    distance -= span.gap;
  }
}
function refillField(players = [p]) {
  const count = Math.min(3, Math.ceil((room.cap - mobs.length) / 3));
  for (let i = 0; i < count; i++) setSpawn(false, players);
  return 1.1 + Math.random() * .8;
}
function setSpawn(nearEntrance = false, players = [p]) {
  if(roomId==="learnCombat")return spawnLessonEnemy();
  if (!room.zone) return;
  const boss = catalog.monsters[room.bossId];
  let choices;
  if (boss) choices = [room.width * .64, groundY, 45, room.width - 38];
  else if (nearEntrance) choices = [198, groundY, 165, 246];
  else choices = spawnPoint(players);
  if (!choices) return;
  const type = boss || pickNextMonster(
    encounterPools[room.zone],
    hero.lastSpawnByZone[room.zone], undefined, room.spawnWeights,
  );
  if (!type) return;
  if (!boss) hero.lastSpawnByZone[room.zone] = type.id;
  spawnLocalMonster(type,choices,!!boss);
}
// Nominal height in world units, followed by the standing width/height
// measured over four walking cels. The female adventurer stands 44 units tall.
// Keep one scale across walk, attack, spell, hit, death and contact masks.
// 24 is the smallest body whose 88% damageable height clears both basic swings.
const monsterSilhouettes = {
  0: [24, .91],    // 小史(小)
  2: [27, .94],    // 蘑菇怪
  3: [30, 1.4],    // 小史(中)
  18: [26, 1.16],  // 小史
  19: [31, .95],   // 哥布
  20: [24, 1.22],  // 小狼
  21: [39, .63],   // 石頭
  22: [66, 1],     // 大史(B)
  23: [24, 1.11],  // 小金(稀)
  24: [26, 1.44],  // 青草地精
  25: [30, 1.45],  // 綠野狼
  5: [24, 1.87],   // 甲蟹
  6: [35, 1.42],   // 牙牙狼
  7: [60, 1.04],   // 巨巨
  8: [42, .95],    // 黑暗弓手
  9: [47, .66],    // 米拉桑(B)
  10: [41, 1.06],  // 林地妖靈(樹樹)
  11: [56, .76],   // 森林古樹
  12: [32, 1.65],  // 暗夜獵豹
  13: [44, .94],   // 森林巫師
  14: [38, 1.04],  // 森林盜賊
  15: [50, 1.14],  // 森林之獸
  26: [33, 1.46], // 廢墟蠍兵
  27: [29, 1.76], // 毒霧蜘蛛
  28: [44, .97],  // 古城弓手
  29: [47, .92],  // 古城法師
  30: [40, .94], // 古城刺客
  31: [46, 1.23], // 石像鬼
  32: [50, .94],  // 詛咒祭司
  33: [76/.88, 1], // 城門只使用 76 格高的受擊區，不取整座城堡的輪廓。
  16: [32, 1.12],  // 中金(稀)
};
function monsterDimensions(type){
  const [h,aspect]=monsterSilhouettes[type.id]??[
    (type.fieldHeight??44)*actorScale, type.artCrop ? type.artCrop[2]/type.artCrop[3] : 1
  ];
  return {h,bodyRadius:type.id===33 ? 38 : h*aspect*.34};
}
function spawnLocalMonster(type,choices,boss=false){
  if (type.fieldArt) imagesByKey[type.fieldArt] ??= imageAt(type.fieldArt);
  const typeId = type.id;
  const [x, y, lo, hi] = choices;
  mobs.push({
    serial: ++spawnSerial,
    type,
    surface: supportAt(x, y),
    vy: 0,
    airTarget: null,
    alert: Boolean(boss),
    stagger: 0,
    knockTime: 0,
    nextCast: boss ? time + 1.1 : 0,
    cast: null,
    x,
    y,
    ...monsterDimensions(type),
    lo,
    hi,
    dir: Math.random() < 0.5 ? -1 : 1,
    hp: type.hp,
    hurt: 0,
    phase: Math.random() * 4,
    speed: boss ? (typeId === 33 ? 0 : typeId === 9 ? 82 : 69) : 14 + Math.random() * 13,
    ambush: 0,
  });
  if(typeId===33)anchorCitadel(mobs.at(-1));
}
function cameraFor(x) {
  return (room.facility || room.tutorial || room.bossId!=null) && room.width < view.width
    ? (room.width - view.width) / 2
    : clamp(x, 0, Math.max(0, room.width - view.width));
}
function enter(to, from = null, returnPoint = null) {
  if (to!==roomId && room.tutorial && !playablePortals().some(g=>g.to===to))return;
  if (!regions[to] || (hero.downed && hero.downed.room !== to)) return;
  if((!regions[to].zone || regions[to].bossId!=null) && hero.level<regions[to].minLevel)return notice(regions[to].area+" 需要 Lv."+regions[to].minLevel);
  if(to!==roomId && cloudSession && !cloudHalted) {
    if(cloudExpedition && roomId===cloudExpedition.map){
      if(to!=="town")return;
      if(loot.length || leadingExpedition())return openExpedition();
      return settleLocalVisit();
    }
    if(regions[to].zone && regions[to].bossId==null && !cloudExpedition)return beginLocalVisit(to);
  }
  if(to!==roomId)lastFieldGate=from && room.bossId==null && !room.tutorial ? {room:roomId,x:p.x,y:p.y} : null;
  if(to!==roomId && sharedWanted && room.bossId!=null && socketRoom===roomId && roomSocket?.readyState===WebSocket.OPEN) roomSocket.send(JSON.stringify({type:"exitMap"}));
  if(guildTrialActive())endGuildTrial();
  rescueFieldChanged();
  if(to!==roomId) {
    closeWindow("trade");closeWindow("map");closeWindow("boss");accountView=null;
    worldCache.delete(roomId);worldCache.delete(to);
  } else if (from || to===roomId) worldCache.set(roomId,{mobs:sharedWanted?[]:mobs,loot});
  sharedWanted=usesSharedField(to,rescueToken());
  resetSharedField();
  if(!cloudExpedition)clearVisitDisplay();
  if(summaryGroundVisit!==cloudExpedition?.visit){
    clearSummaryGround();
    summaryGroundVisit=cloudExpedition?.visit;
    summaryGroundKeys.clear();
  }
  updateHuntUI(null);
  if (regions[to].facility !== "shop") closeWindow("shop");
  if (room?.facility && room.facility !== regions[to].facility) closeWindow(room.facility);
  restingTime = 0;
  finishMelee();
  resetWeaponSkill(weaponReadyAt);
  resetRun();
  preparedReroll = null;
  supportWaves.length = activeCastSeals.length = techniqueBolts.length = techniqueTrails.length = techniqueImpacts.length = 0;
  p.skillCue=null;
  if (p.badgeAction) { p.at=0; p.badgeAction=null; }
  roomId = to;
  room = regions[to];
  if(to==="town" && from==="learnGuild")hero.lesson=7;
  if(to==="learnAttack")hero.lesson=Math.max(3,hero.lesson);
  if(to==="learnGuild" || to==="learnCombat")hero.lesson=Math.max(5,hero.lesson);
  bossMeter.hidden=true;bossTimeEnd=0;bossWon=false;
  gameAudio.setZone(room);
  loadStreetArt(to, room);
  prepareTerrain();
  hero.room = to;
  if(room.tutorial)refreshLesson();
  else lessonPanel.hidden=true;
  if (!hero.visited.includes(to)) hero.visited.push(to);
  journeyVisit();
  const arrival = room.portals.find((g) => g.to === from);
  p.x = arrival ? arrival.x + (arrival.x > room.width / 2 ? -22 : 22) : 72;
  p.y = arrival ? arrival.y : groundY;
  if(to==="town" && from && !arrival)p.x=240;
  // Older saves kept the last map entrance in checkpoint. Retain it for login only.
  const entry = hero.mapEntry ?? hero.checkpoint;
  if (returnPoint) {
    p.x = returnPoint.x;
    p.y = returnPoint.y;
  } else if (!from && !hero.downed && entry?.room === to &&
      Number.isFinite(entry.x) && entry.x >= 0 && entry.x <= room.width &&
      Number.isFinite(entry.y) && entry.y >= 0 && entry.y <= groundY) {
    p.x = entry.x;
    p.y = entry.y;
  }
  if (room.zone && !hero.downed && !returnPoint && !arrival) {
    // A saved entrance on an older platform may now be in mid-air.
    p.y = surfaces[supportAt(p.x, p.y)][1];
  }
  if (!hero.downed) hero.mapEntry = {room: to, x: p.x, y: p.y};
  hero.checkpoint = returnDestination("checkpoint");
  Object.assign(p, {
    rope: null,
    ropeReadyAt: 0,
    climbPhase: 0,
    floorY:p.y,
    recoil: 0,
    hitTime: 0,
    vx: 0,
    vy: 0,
    ground: true,
    wind: 0,
    jumpQueued: 0,
    grace: 0,
    safe: 3,
    mapProtectionUntil: time+3,
    hurtProtection: true,
    pickupUntil: 0,
    at: 0,
  });
  if (hero.downed) { p.x = hero.downed.x; p.y = hero.downed.y; hero.hp = 0; }
  cam = cameraFor(p.x - view.width * 0.39);
  const cache = worldCache.get(to);
  mobs = !sharedWanted && cache?.mobs.filter(m => m.hp > 0) || [];
  for (const m of mobs) {
    m.alert = room.bossId != null;
    if (m.alert) m.nextCast = time + 1.1;
    m.route = null;
    m.cast = m.melee = null;
    m.releaseUntil = m.nextMelee = 0;
    m.knockTime = 0;
    const [x, , w] = surfaces[m.surface];
    m.lo = clamp(m.x - 42, x + 4, x + w - 4);
    m.hi = clamp(m.x + 42, x + 4, x + w - 4);
  }
  loot = room.bossId==null ? cache?.loot || [] : [];
  pickups = [];
  dice = [];
  sparks = [];
  strikes.length = 0;
  if(typeof talentCombat!=="undefined")talentCombat.reset();
  swingTrail.length = 0;
  floaters = [];
  spawnIn = 0.8;
  buffs = {};stoneRegen={uses:0,ready:0,swings:0};
  jobBuffs.clear();
  // Cooldowns follow the character across portals.
  if (!sharedWanted && room.bossId==null && (!cache || mobs.length === 0)) {
    for (let i = 0; i < room.cap; i++)
      setSpawn(i === 0 && roomId === "brook" && !from);
  }
  // Apply after removing field buffs and before saving, including boss and death returns.
  const arrivalStats=stats();
  if(to==="town" && !hero.downed){
    hero.hp=arrivalStats.hp;
    hero.mp=arrivalStats.maxMp;
  }else hero.hp=Math.min(hero.hp,arrivalStats.hp);
  // Join at the portal, with the arrival coordinates already set. The first
  // authoritative snapshot can arrive while the rest of the map is loading.
  save();
  if(cloudSession && !cloudExpedition && !cloudHalted)flushCloud().catch(reportSave);
  syncRoomSocket(rescueToken(),performance.now());
  syncHUD();
  if (typeof villageArrival==="function") villageArrival(from,to);
}
function scatterDrops(rewards, m) {
  // Map and world finds have their own cue on the confirmed notice.
  if(!rewards.some(([id])=>lootNoticeKind(catalog.items[id])) &&
      rewards.some(([id])=>rareFind(catalog.items[id])))gameAudio.chime("rare");
  const min = 8, max = room.width - 8;
  const spacing = Math.min(28, (max - min) / Math.max(1, rewards.length - 1));
  const span = (rewards.length - 1) * spacing;
  // Each defeat has its own row. Earlier drops may occupy the same positions.
  const start = clamp(m.x - span / 2, min, max - span);
  for (const [i, [id, count]] of rewards.entries()) {
    const targetX = start + i * spacing;
    const startX = m.x + (targetX - m.x) * 0.25;
    loot.push({ id, count, rare:!!rareFind(catalog.items[id]), x: startX, startX, targetX,
      y: m.y - 16, land: null, vy: -65 - (i % 3) * 6, age: 0 });
  }
}
// The server chooses the landing point. Interpolate only the flight and
// preserve the original coordinates and receipt for pickup validation.
let summaryGroundVisit;
const summaryGroundKeys=new Set();
function releaseSummaryDrop(l){
  if(l.summaryItem?.variant && !hero.variants[l.id] && catalog.items[l.id]===l.preview)
    delete catalog.items[l.id];
}
function clearSummaryGround(){
  for(const l of loot)releaseSummaryDrop(l);
  loot=loot.filter(l=>!l.summaryItem);
}
function moveSummaryDrop(l){
  const item=l.summaryItem;
  if(l.age>=l.flight){
    l.x=item.targetX;l.y=l.land=item.landY;
    return;
  }
  const t=l.age/l.flight,spread=Math.min(1,l.age/.52);
  l.x=item.x+(item.targetX-item.x)*(1-(1-spread)**2);
  l.y=item.y+(item.landY-item.y)*t-134*l.flight*l.flight*t*(1-t);
}
function summaryScatter(items,restored=false){
  if(cloudExpedition?.summaryMode!==1 || roomId!==cloudExpedition.map)return;
  const now=cloudTime(),fresh=[];
  for(const [i,item] of items.entries()){
    if(item.expiresAt<=now || (summaryGroundKeys.has(item.key) &&
        (!restored || loot.some(l=>l.summaryItem?.key===item.key))))continue;
    if(item.variant)materialize(item.id,item.variant);
    const preview=catalog.items[item.id];
    if(!preview)continue;
    summaryGroundKeys.add(item.key);
    const speed=65+i%3*6;
    const flight=(speed+Math.sqrt(speed*speed+536*Math.max(0,item.landY-item.y)))/268;
    const age=restored?Math.max(0,65-(item.expiresAt-now)/1000):0;
    const l={id:item.id,count:item.count,targetX:item.targetX,land:null,age,flight,
      summaryItem:item,preview,rare:!!rareFind(preview)};
    moveSummaryDrop(l);
    loot.push(l);fresh.push(l);
  }
  if(fresh.length && !restored){
    gameAudio.effect("drop");
    if(!fresh.some(l=>lootNoticeKind(l.preview)) && fresh.some(l=>l.rare))gameAudio.chime("rare");
  }
}
function summaryRestoreItems(items){
  if(cloudExpedition?.summaryMode!==1 || roomId!==cloudExpedition.map)return;
  clearSummaryGround();
  summaryScatter(items,true);
}
function updateSummaryDrops(dt){
  if(!loot.length)return;
  const now=cloudTime();
  let count=0;
  for(const l of loot){
    if(!l.summaryItem || l.summaryItem.expiresAt<=now){
      releaseSummaryDrop(l);
      continue;
    }
    if(l.land===null){l.age+=dt;moveSummaryDrop(l);}
    loot[count++]=l;
  }
  loot.length=count;
  pickUpNearby();
}
function withinReach(l) {
  return l.land != null && Math.abs(l.x - p.x) < 43 && Math.abs(l.y - (p.y - 18)) < 45;
}
function collect(l) {
  if (l.id) {
    put(l.id, l.count);
  } else hero.gold += l.count;
}
const pickupFlight = 0.28;
function lootDrawY(item) {
  return item.y + (item.land === null ? 0 : Math.sin(time * 4 + item.targetX) * 1.4);
}
function pickUpNearby() {
  const summary=cloudExpedition?.summaryMode===1;
  if((cloudExpedition && !summary) || !loot.length || !ready || hero.downed || hero.hp<=0 || awaitingFieldState())return;
  if(summary && (closingVisit || accountBusy))return;
  const nearby=[];
  for(const item of loot){
    if(!withinReach(item))continue;
    if(summary){
      const receipt=item.summaryItem;
      if(!receipt || receipt.expiresAt<=cloudTime() || summaryPickup(receipt,p.x,p.y)!==true)continue;
      if(receipt.variant)hero.variants[item.id]=receipt.variant;
    }
    collect(item);
    nearby.push(item);
  }
  if (!nearby.length) return;
  const taken=new Set(nearby);
  loot=loot.filter(l=>!taken.has(l));
  animatePickup(nearby);
  save();
  syncHUD();
}
function animatePickup(nearby) {
  const totals = new Map();
  p.pickupUntil = time + 0.19;
  for (const [index, item] of nearby.entries()) {
    pickups.push({ id: item.id, count: item.count, x: item.x, y: lootDrawY(item),
      start: time + Math.min(index, 4) * 0.016 });
    if(item.id){
      recentDrops.unshift(catalog.items[item.id].name);
      recentDrops.length = Math.min(3,recentDrops.length);
    }
    totals.set(item.id, (totals.get(item.id) || 0) + item.count);
  }
  fieldChat.recordLoot(totals);
  gameAudio.effect("pickup-pearl.wav");
}
function updateLocalDrops(dt) {
  for (const l of loot) {
    l.age += dt;
    if (l.land !== null) continue;
    const flight = Math.min(1, l.age / 0.52);
    l.x = l.startX + (l.targetX - l.startX) * (1 - (1 - flight) ** 2);
    const prev = l.y;
    l.vy += 268 * dt;
    l.y += l.vy * dt;
    const surface = landingSurface(l.x, prev + 5, l.y + 5);
    if (surface !== null) {
      l.land = surfaces[surface][1] - 5;
      l.y = l.land;
      l.targetX = l.x;
      l.vy = 0;
    }
  }
  loot = loot.filter((l) => l.age < 65);
  pickUpNearby();
}
function updateField(dt) {
  advanceTechniqueBolts(dt);
  p.safe = p.safe <= dt + 1e-9 ? 0 : p.safe - dt;
  if (sharedWanted) interpolateField();
  else updateLocalMonsters(dt);
  if(cloudExpedition?.summaryMode===1)updateSummaryDrops(dt);
  else if(cloudExpedition)interpolateVisitDrops(performance.now());
  else updateLocalDrops(dt);
  if (pickups.length) pickups = pickups.filter(item => time < item.start + pickupFlight);
  for (const f of floaters) {
    f.ttl -= dt;
    f.y -= dt * 18;
  }
  floaters = floaters.filter((f) => f.ttl > 0);
}
const arrowHalfSize = [6, 2], otherShotHalfSize = [4, 4];
function shotHalfSize(weapon) {
  return weapon === "bow" ? arrowHalfSize : otherShotHalfSize;
}
function projectileCheck(d) {
  const [halfWidth, halfHeight] = shotHalfSize(d.weapon);
  const m = mobs.find(
    (m) =>
      m.hp > 0 && onAttackFloor(m,d.floorY) &&
      overlapsBody(d.x, d.y, halfWidth, halfHeight,
        m, m.bodyRadius, m.h * .88),
  );
  if (m) {
    d.life = 0;
    const point=shotContact(d,m.x-m.bodyRadius,m.y-m.h*.88,m.x+m.bodyRadius,m.y-1);
    directHit(m,d.weapon,false,d.itemId,{...point,action:d.action,launchX:d.launchX,floorY:d.floorY,arrowBonus:d.arrowBonus},d.frostAttack);
  }
}
function jumpOffRope() {
  if (!p.rope) return false;
  p.rope = null;
  p.ropeReadyAt = time + .24;
  p.vx = (Number(down("right")) - Number(down("left"))) * 101;
  p.vy = down("down") ? 48 : -246;
  p.jumpQueued = p.grace = p.wind = 0;
  gameAudio.effect("jump-air.wav");
  return true;
}
function updateRope(dt, horizontal) {
  if (!room.ropes.length || p.ropeReadyAt > time) return false;
  if (p.stun > time || p.hitTime > 0 || p.at > 0 || p.dashUntil > time) {
    p.rope = null;
    return false;
  }
  const axis = Number(down("down")) - Number(down("up"));
  if (!p.rope) {
    if (!axis || p.wind > 0 || p.jumpQueued > 0) return false;
    const rope = room.ropes.find(([x, top, tip]) => {
      if (Math.abs(p.x - x) > 9) return false;
      if (p.ground) return axis > 0 && p.y === top;
      return p.y > top && p.y - ropeGripHeight <= tip;
    });
    if (!rope) return false;
    p.rope = rope;
    p.x = rope[0];
    p.vx = p.vy = p.grace = 0;
    p.ground = p.runPose = false;
    p.climbPhase = 0;
  }
  if (horizontal && !axis) {
    p.rope = null;
    p.ropeReadyAt = time + .18;
    return false;
  }
  const [, top, tip] = p.rope;
  const bottom = tip + ropeGripHeight;
  const distance = axis * dt * (p.slow > time ? 36 : 80);
  p.climbPhase = (p.climbPhase + Math.abs(distance) / 9) % 4;
  p.y = clamp(p.y + distance, top, bottom);
  if (p.y === top) {
    if(roomId==="learnMove" && axis<0)advanceLesson(3);
    p.rope = null;
    p.ground = true;
  } else if (axis > 0 && p.y === bottom) {
    // Release at hand height. Normal gravity and platform collisions take over.
    p.rope = null;
    p.ropeReadyAt = time + .18;
    p.vy = distance / dt;
    p.ground = false;
  }
  return true;
}
function atPortal(gate) {
  return p.ground &&
    Math.abs(p.x - gate.x) <= 14 && Math.abs(p.y - gate.y) <= 8;
}
function bossWaitText(ready,now) {
  const seconds=Math.max(1,Math.ceil((ready-now)/1000));
  return "副本冷卻 · 剩餘 "+Math.floor(seconds/60)+" 分 "+seconds%60+" 秒";
}
function usePortal() {
  const gate = playablePortals().find(atPortal);
  if (!gate)return;
  enter(gate.to,roomId);
}

function updateLocalMonsters(dt) {
  spawnIn -= dt;
  if (spawnIn <= 0 && (room.zone || roomId==="learnCombat") && room.bossId == null) {
    spawnIn = refillField();
  }
  for (const m of mobs) {
    if (m.hp <= 0) continue;
    m.hurt = Math.max(0, m.hurt - dt);
    if(m.practiceBell)continue;
    const x0=m.x,y0=m.y;
    moveEnemy(m, dt);
    if(m.hammerFlight)hammerCrashes(m,x0,y0,(other,f)=>{
      harmMob(other,f.amount,false,null,null,"mace_1h");
      hammerCrashFx(other,f.dir);
    });
    if(m.finale){
      if(!hero.downed)advanceFinale(m,dt,[p],(_,mult,dir,kind)=>contact(m,mult,dir,kind));
      continue;
    }
    const fieldBeforeAttack = mobs;
    if (!hero.downed) updateEnemyAttack(m, dt);
    if (fieldBeforeAttack !== mobs) return;
    for (const key of ["bleed", "tear", "burn", "poison"]) {
      let dot = m[key];
      if (dot && dot.left && time >= dot.next && m.hp > 0) {
        dot.left--;
        dot.next++;
        harmMob(m, dot.n, false, null, null, dot.weapon);
      }
    }
    if (!hero.downed && m.hp > 0) updateBodyContact(m);
    if (fieldBeforeAttack !== mobs) return;
  }
  mobs = mobs.filter((m) => m.hp > 0);
  updateHostiles(dt);
}
