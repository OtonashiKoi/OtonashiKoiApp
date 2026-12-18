"use strict";
const canvas = document.getElementById("world"),
  ctx = canvas.getContext("2d");
const view = { width: 560, height: 294, scale: 1 };
const held = new Map(),
  step = 1 / 120,
  floor = groundY;
let ready = false;
const p = {
  x: 85,
  y: floor,
  vx: 0,
  vy: 0,
  dir: 1,
  ground: true,
  wind: 0,
  at: 0,
  nextAttackAt: 0,
  dashUntil: 0,
  dodgeInvulnerableUntil: 0,
  shot: false,
  walk: 0,
  jumpQueued: 0,
  grace: 0,
};
const bells = [
  { x: 225, y: 182, ring: 0 },
  { x: 440, y: 118, ring: 0 },
  { x: 619, y: 211, ring: 0 },
  { x: 866, y: 108, ring: 0 },
  { x: 1064, y: 159, ring: 0 },
];
let dice = [],
  sparks = [],
  cam = 0,
  time = 0,
  hitCount = 0,
  last = 0,
  acc = 0;
const down = (k) => [...held.values()].includes(k);
let lastTap = null, runningDirection = null;
let bufferedAction = null;
function resetRun() {
  bufferedAction = null;
  p.rope = null;
  p.ropeReadyAt = 0;
  lastTap = null;
  p.dashUntil = 0;
  p.jobTravel = null;
  p.dodgeInvulnerableUntil = 0;
  runningDirection = null;
  p.runPose = false;
}
function movePress(k) {
  const now = performance.now();
  const doubleTap = !keys.mobility.length && lastTap?.direction === k && now - lastTap.at <= 270;
  runningDirection = doubleTap && ready && !(p.stun > time) ? k : null;
  lastTap = { direction: k, at: now };
}
function attackFloor() {
  return p.ground ? p.y : p.floorY ?? p.y;
}
function jumpDown() {
  if (!p.ground || p.hitTime || p.stun > time) return;
  const ledge = room.ledges.find(([x, y, w]) =>
    p.x >= x - 1 && p.x <= x + w + 1 && Math.abs(p.y - y) < 1 && y < floor - 1);
  if (!ledge) return;
  // Start below this surface. Lower ledges still use normal landing collision.
  p.floorY=p.y;
  p.y = ledge[1] + 1;
  p.ground = false;
  p.vy = 48;
  p.jumpQueued = p.grace = p.wind = 0;
  gameAudio.effect("jump-air.wav");
}
const isAttack = (action) => action === "attack" || action === "weaponAttack";
// One physical press advances one beat. Use simulation time so a dropped
// render frame does not consume the player's link window.
const linkWindow=.45;
const meleePatterns={
  // [painted take, duration in 120 Hz steps, contact step, share of job power]
  dagger:   [[0,24,6,18],[1,22,6,20],[0,21,5,24],[1,36,14,38]],
  sword_1h: [[0,34,10,27],[1,30,8,30],[0,46,18,43]],
  axe_1h:   [[1,38,12,26],[0,35,13,32],[1,49,21,42]],
  mace_1h:  [[0,40,16,30],[1,32,10,25],[0,52,24,45]],
  sword_2h: [[1,48,19,41],[0,63,31,59]],
  axe_2h:   [[0,55,27,46],[1,59,24,54]],
  mace_2h:  [[1,52,20,38],[0,70,37,62]],
};
const comboSkills=new Set(["swordsman_armor_rend","warrior_cleave","dwarf_quake_strike",
  "dwarflord_quake_strike","rogue_backstab"]);
function meleeDelay(family,sk,agi) {
  if(!sk)return basicAttackInterval(family,agi);
  if(chantPlans[sk.key])return chantTiming(sk,stats().dex).duration;
  if(sk.role==="attack1"){
    // Keep the cooldown reduction purchased in the talent tree as a ratio.
    const ratio=sk.cooldownTurns/skillPlans[sk.key][1];
    const interval=basicAttackInterval(family,agi);
    const base=sk.tempo ? sk.tempo.fixed+interval*sk.tempo.weapon : interval;
    return Math.round(1000*base*ratio)/1000;
  }
  return Math.round(sk.cooldownTurns*(1-.25*clamp((agi-1)/39,0,1))*100)/100;
}
function finishMelee(){
  const series=p.melee;
  if(!series)return;
  p.melee=null;
  if(bufferedAction?.series===series)bufferedAction=null;
  if(series.skill) {
    if(series.paid){
      jobTimers.set(series.skill.key,time+series.delay);
      if(series.skill.role==="attack1")p.nextAttackAt=Math.max(p.nextAttackAt,time+series.delay);
    }
  } else p.nextAttackAt=Math.max(p.nextAttackAt,time+series.delay);
  updateAttackCooldown();
  updateSkillCooldowns();
}
function tickMelee(){
  const s=p.melee;
  if(!s)return;
  if(hero.downed || p.stun>time || s.item!==hero.gear.weapon || s.weapon!==equippedFamily() || s.badge!==hero.gear.job_eq ||
     (s.until && time+1e-9>=s.until))return finishMelee();
  if(!s.until && p.at<=0) {
    if(s.beat===s.count || (s.skill && !s.paid))return finishMelee();
    s.until=time+linkWindow;
    updateAttackCooldown();
    updateSkillCooldowns();
  }
}
function startMeleeBeat(weapon,action,skill=null) {
  if(p.melee && p.melee.action!==action)finishMelee();
  const s=p.melee??={weapon,action,skill,beat:0,count:meleeLengths[weapon],
    item:hero.gear.weapon,badge:hero.gear.job_eq,delay:meleeDelay(weapon,skill,stats().agi)};
  const [take,frames,contact,share]=meleePatterns[weapon][s.beat++];
  s.until=0;
  startWeaponMotion(weapon,false,Infinity,take);
  const release=contact/frames;
  const haste=talentCombat.speed();
  Object.assign(p.attackMotion,{basic:!skill,beat:s.beat,duration:frames*step/haste,release,
    timing:[release*43,release*57,10,90-release*100]});
  p.at=p.attackMotion.duration;
  if(skill)p.badgeAction={sk:s.skill,badge:s.badge,series:s,share};
  captureMeleeBeat(skill);
  gameAudio.weaponAttack(weapon,s.beat===s.count?"attack2":s.beat%2?"attack1":undefined);
  updateAttackCooldown();
  updateSkillCooldowns();
}
function tryAttack(action) {
  if(usesPrimary() || recoveringSpell())return;
  if (!ready || hero.downed || p.dashUntil > time || (p.at > 0 && !(p.badgeAction && p.shot)) || p.hitTime > 0 || p.stun > time || time + 1e-9 < p.nextAttackAt) return;
  const weapon = equippedFamily();
  if(action==="attack" && meleePatterns[weapon])return startMeleeBeat(weapon,action);
  if (action === "weaponAttack" && (!p.ground || p.jumpQueued > 0 || p.wind > 0)) return;
  if (action === "weaponAttack" && (!shotRanges[weapon] || !canPayAttackCost(weapon))) {
    // Empty resources end this hold, so the notice only fires once.
    for (const [id, binding] of held) if (binding === action) held.delete(id);
    buttons();
    return;
  }
  const closeAttack = action === "attack" && !!shotRanges[weapon];
  const interval = basicAttackInterval(weapon, stats().agi);
  p.nextAttackAt = time + interval;
  updateAttackCooldown();
  startWeaponMotion(weapon, closeAttack, interval);
  if(closeAttack || !shotRanges[weapon])captureMeleeBeat();
  gameAudio.weaponAttack(contactFamily(weapon,closeAttack));
}
// Retain at most one deliberate next input. A held melee key cannot advance a series.
function requestAction(action) {
  if (!ready || hero.downed || p.hitTime || p.stun > time || p.dashUntil > time) return;
  if(p.freeze>time)return;
  if(action==="skill1" && channelingMagic() && equippedSkills()[0]?.move)return castBadgeSkill(0);
  if(action==="attack" && usesPrimary())action="skill2";
  if(action==="skill2" && !usesPrimary())return;
  tickMelee();
  if(p.melee?.action===action && p.at>0){
    const s=p.melee;
    if(s.beat<s.count)
      bufferedAction={action,series:s,until:time+p.at+linkWindow,weapon:s.item,badge:s.badge};
    return;
  }
  if (weaponCast) {
    if ((action==="attack" || action==="skill2") && weaponCast.family==="sword_1h") {
      const end=weaponCast.start+galeDuration;
      if(end-time<=.09+step)bufferedAction={action,until:end+2*step,weapon:hero.gear.weapon,badge:hero.gear.job_eq};
    }
    return;
  }
  if (action==="weaponSkill") {
    // A tap early in a long chant must not fire seconds later.
    if(p.badgeAction?.chant && p.at>.09+step)return;
    if(p.badgeAction?.pair && !p.badgeAction.second)return;
    if (p.at>0 && (!p.shot || recoveringSpell())) {
      bufferedAction={action,until:time+p.at+2*step,weapon:hero.gear.weapon,badge:hero.gear.job_eq,cross:!p.badgeAction?.chant};
    } else {
      bufferedAction=null;
      startWeaponSkill();
    }
    return;
  }
  const skill = !isAttack(action) && equippedSkills()[skillSlotActions.indexOf(action)];
  if(!skill && action==="skill1"){
    if(!firstBadges.has(hero.gear.job_eq))return notice("裝備職業徽章才能迴避");
    return notice(actionHint("skills")+" 可學習職業位移技");
  }
  if(!isAttack(action) && !skill)return;
  bufferedAction = null;
  // The two clocks are independent. Queue cross-input until the current
  // release frame, then allow it to take over the recovery pose.
  const cross=!!(p.at>0 && (isAttack(action)?p.badgeAction:skill && (skill.range||skill.move) && !p.badgeAction));
  if(cross && !p.shot){
    bufferedAction={action,until:time+p.at+step,weapon:hero.gear.weapon,badge:hero.gear.job_eq,cross:true};
    return;
  }
  const poseLock=cross?0:p.at;
  const delay = skill && action!=="skill2" ? (skill.range || skill.move ? poseLock : 0) : Math.max(poseLock, p.nextAttackAt - time);
  if (delay > 1e-9 && delay <= .09 + step && (action !== "weaponAttack" || p.ground)) {
    bufferedAction = {action, until: time + .09 + step, weapon: hero.gear.weapon, badge: hero.gear.job_eq};
    return;
  }
  if (isAttack(action)) tryAttack(action);
  else if (skill) castBadgeSkill(skillSlotActions.indexOf(action));
}
function consumeAction() {
  const b = bufferedAction;
  if (!b) return;
  if(b.series && p.hitTime && p.melee===b.series)return;
  if (b.until < time || p.hitTime || p.stun > time || p.dashUntil > time || hero.downed ||
      b.weapon !== hero.gear.weapon || b.badge !== hero.gear.job_eq) {
    bufferedAction = null;
    return;
  }
  if (recoveringSpell() || (p.at > 0 && !(b.cross && p.shot)) || ((isAttack(b.action) || b.action==="skill2") && p.nextAttackAt > time + 1e-9)) return;
  bufferedAction=null;
  requestAction(b.action);
}
function press(k, id) {
  if (held.has(id) || hero.downed || awaitingFieldState()) return;
  if(hotbarTip.ownerNode && (k==="weaponSkill" || isAttack(k) || /^skill[1-5]$/.test(k) || k==="mobility"))dismissHotbarTip();
  if (k === "rescue") { helpGrave(nearGrave()); return; }
  if ((p.stun > time || p.dashUntil > time) && (k === "jump" || k === "up")) return;
  if (k === "up" && ready && playablePortals().some(atPortal)) {
    usePortal();
    return;
  }
  if (k === "pickup") {
    if (ready) openRoadChest();
    return;
  }
  if (Object.hasOwn(potionDefaults, k)) {
    if (ready) drink(hero.potionSlots[k]);
    return;
  }
  if (skillSlotActions.includes(k)) {
    requestAction(k);
    return;
  }
  if (k === "left" || k === "right") movePress(k);
  held.set(id, k);
  if (k === "jump" && !weaponCast) {
    if (jumpOffRope()) { buttons(); return; }
    if (down("down")) jumpDown();
    else p.jumpQueued = 0.13;
  }
  if (isAttack(k) || k==="weaponSkill") requestAction(k);
  buttons();
}
function release(id) {
  if (held.get(id)==="weaponSkill" && weaponCast) {
    weaponCast.released=true;
    weaponCast.releaseAt??=time-weaponCast.start;
    captureChargedSweep(weaponCast);
  }
  if (held.get(id) === runningDirection) runningDirection = null;
  held.delete(id);
  buttons();
}
function buttons() {
  for (const b of document.querySelectorAll("[data-k]"))
    b.classList.toggle("on", down(b.dataset.k));
}
function typingInGame(target) {
  if (target?.isContentEditable || target?.matches?.("textarea")) return true;
  return target instanceof HTMLInputElement &&
    !["button", "checkbox", "radio", "range", "reset", "submit", "image"].includes(target.type);
}
window.addEventListener("keydown", (e) => {
  if (!ready || changingSession || !accountHome.hidden || e.isComposing || e.metaKey || e.ctrlKey) return;
  // Let the Alt key itself be bound. Leave system chords to the browser.
  if (e.altKey && e.code!=="AltLeft" && e.code!=="AltRight" &&
      !(held.has("AltLeft") || held.has("AltRight"))) return;
  if (weaponGuide.open || hero.downed && graveChoices.contains(e.target)) return;
  if (typingInGame(e.target) && e.code !== "Escape") return;
  if (captureKey(e)) return;
  const action = actionForKey(e.code);
  if (e.code === "Escape") {
    if(e.repeat){e.preventDefault();return;}
    if (inspection && document.activeElement === inspectionAnchor) {
      hideInspection();
      e.preventDefault();
      return;
    }
    if (frontWindow()) {
      e.preventDefault();
      closeWindow(frontWindow().mode);
    } else {
      e.preventDefault();
      openPanel("system");
    }
    return;
  }
  if (e.code === "Space" && action) e.preventDefault();
  if (!action) return;
  e.preventDefault();
  if (e.repeat) return;
  if (["map", "bag", "gear", "stats", "skills", "settings", "party", "directory", "journal"].includes(action)) {
    if (frontWindow()?.mode === action) closeWindow(action);
    else openPanel(action);
  } else press(action, e.code);
});
window.addEventListener("keyup", (e) => {
  if ((e.code === "Space" || e.code==="AltLeft" || e.code==="AltRight") && actionForKey(e.code) && ready && accountHome.hidden && !typingInGame(e.target))
    e.preventDefault();
  release(e.code);
});
function clear() {
  if(castingSpell() || p.badgeAction?.sk.normalBow)cancelChant();
  endWeaponCast();
  if(p.melee){p.at=0;p.badgeAction=null;finishMelee();}
  resetRun();
  held.clear();
  p.jumpQueued = 0;
  buttons();
  last = 0;
  acc = 0;
}
window.addEventListener("blur", clear);
document.addEventListener("visibilitychange", clear);
document.addEventListener("focusin", (event) => {
  if (event.target.matches("input,textarea,select,[contenteditable=true]")) clear();
});
for (const b of document.querySelectorAll("[data-k]")) {
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    press(b.dataset.k, "p" + e.pointerId);
  });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"])
    b.addEventListener(ev, (e) => release("p" + e.pointerId));
  b.addEventListener("click", (e) => {
    if (e.detail === 0) {
      press(b.dataset.k, "kb");
      setTimeout(() => release("kb"), 110);
    }
  });
}
function spark(x, y, color, n) {
  for (let i = 0; i < n; i++)
    sparks.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 88,
      vy: -18 - Math.random() * 72,
      ttl: 0.18 + Math.random() * 0.18,
      color,
    });
}
function movePlayer(dt, d, stunned) {
  p.jumpQueued = Math.max(0, p.jumpQueued - dt);
  p.grace = p.ground ? 0.10 : Math.max(0, p.grace - dt);
  if (!stunned && !p.hitTime && p.jumpQueued > 0 && p.grace > 0 && p.wind <= 0) {
    p.jumpQueued = 0;
    p.wind = 0.025;
  }
  if (p.wind > 0) {
    // A negative jump timer would keep both running and resting disabled after landing.
    p.wind = Math.max(0, p.wind - dt);
    if (p.wind <= 0) {
      gameAudio.effect("jump-air.wav");
      p.vy = -246;
      p.ground = false;
      p.grace = 0;
      spark(p.x, p.y, "#ccedf7", 3);
    }
  }
  const running = d !== 0 && (down("mobility") || runningDirection === (d > 0 ? "right" : "left"));
  p.runPose = running && p.ground && !p.hitTime && p.at <= 0 && !p.wind && !(p.dashUntil > time);
  const moveSpeed = weaponCast?.family==="staff_2h" ? 0 : castingSpell() ? 101*.30 : p.at > 0 && p.ground ? attackWalkSpeed() : running ? 155 : 101;
  const speed = p.hitTime
    ? p.recoil * (p.hitTime / 0.23)
    : d * moveSpeed * (p.slow > time ? 0.45 : 1);
  // A skill follows a bounded trajectory and has no residual dash momentum.
  // Feed its per-tick displacement through the usual wall, stair and ledge tests.
  const route = p.jobTravel;
  if (stunned || p.hitTime) {
    if (route) {
      p.jobTravel=null;
      p.dashUntil=p.dodgeInvulnerableUntil=0;
    }
    p.vx=stunned ? 0 : speed;
  } else if (route) {
    const t=clamp((time-route.start)/route.seconds,0,1);
    const u=route.blink ? (t<.35 ? 0 : 1) : 1-(1-t)**2;
    p.vx=(route.startX+route.delta*u-p.x)/dt;
  }
  else {
    const acceleration = !p.ground ? 850 : !d ? 1500 : p.vx * d < 0 ? 1800 : 1050;
    p.vx += clamp(speed - p.vx, -acceleration * dt, acceleration * dt);
    if(castingSpell())p.vx=clamp(p.vx,-moveSpeed,moveSpeed);
  }
  const previousX = p.x;
  p.x = clamp(previousX + p.vx * dt, 18, room.width - 18);
  const travel = p.x - previousX;
  if (route && p.jobTravel && time+1e-9>=p.dashUntil) {
    p.jobTravel=null;
    p.vx=0;
  }
  // A held key against a wall generates no stride or residual momentum.
  if (!travel && p.vx && (p.x === 18 || p.x === room.width - 18)) {
    p.vx = 0;
    p.runPose = false;
  }
  if (!route && p.ground && !p.hitTime && !stunned && p.at <= 0 && p.dashUntil <= time) {
    if (travel) p.dir = Math.sign(travel);
    if (Math.abs(p.vx) > 7) {
      // One half-cycle per step. Acceleration, running and slow all use actual travel.
      const distance = p.runPose && playerTemplate() === "female" ? femaleRunDistance : 101 * stridePeriod;
      p.walk = (p.walk + Math.abs(travel) * stridePeriod / distance) % stridePeriod;
    } else if (!d || !travel) {
      p.walk = 0;
    }
  }
  const stair = room.stairs?.find(([x, end]) => p.x >= x && p.x <= end);
  const stairY = stair
    ? stair[2] +
      ((stair[3] - stair[2]) * (p.x - stair[0])) / (stair[1] - stair[0])
    : floor;
  if (p.ground && room.district) {
    const landing = room.ledges.find(
      ([x, y, w]) => p.x >= x && p.x <= x + w && Math.abs(y - p.y) < 5,
    );
    const walkY = landing ? landing[1] : stairY;
    if (Math.abs(walkY - p.y) < 5) p.y = walkY;
  }
  const prev = p.y;
  p.vy += dt * 550;
  p.y += p.vy * dt;
  p.ground = false;
  if (p.vy >= 0) {
    let land = prev <= stairY + 0.01 ? stairY : floor;
    for (const [x, y, w] of room.ledges)
      if (p.x >= x - 1 && p.x <= x + w + 1 && prev <= y + 0.01 && p.y >= y)
        land = Math.min(land, y);
    if (p.y >= land && prev <= land + 0.2) {
      if (p.vy > 110) spark(p.x, land, "#d1efff", 4);
      p.y = land;
      p.vy = 0;
      p.ground = true;
    }
  }
}
let nextTalentPaint=0;
function tick(dt) {
  time += dt;
  if(!cloudExpedition)talentCombat.tick(dt);
  if(time>=nextTalentPaint){nextTalentPaint=time+.1;updateTalentMeter();}
  tickMelee();
  if (time >= nextFrostHudTick) updateFrostHUD();
  if (time >= nextBuffTick) syncBuffBar();
  if (time + 1e-9 >= nextAttackHudTick) updateAttackCooldown();
  if (time >= nextSkillHudTick) updateSkillCooldowns();
  while (strikes.length && time - strikes[0].start > 0.28) strikes.shift();
  let expired = false;
  for (const [key, effect] of jobBuffs) {
    if (effect.until <= time) {
      jobBuffs.delete(key);
      expired = true;
    }
  }
  if (expired) syncHUD();
  const chant=castingSpell();
  if(channelingMagic() && (hero.downed || !hero.hp || p.stun>time || p.freeze>time ||
      p.attackItem!==hero.gear.weapon || (chant && chant.badge!==hero.gear.job_eq)))cancelChant();
  if (hero.downed) { bufferedAction = null; tickWeaponSkills(dt); updateField(dt); return; }
  p.hitTime = Math.max(0, p.hitTime - dt);
  const stunned = p.stun > time || p.freeze > time;
  if (stunned && (lastTap || p.jobTravel)) resetRun();
  const d = stunned ? 0 : Number(down("right")) - Number(down("left"));
  if (d && p.at <= 0 && !(p.dashUntil > time)) p.dir = d;
  consumeAction();
  if (!stunned && (p.at <= 0 || p.badgeAction && p.shot) && held.size) {
    let action;
    for (const binding of held.values()) if (isAttack(binding)) action = binding;
    if(action==="attack" && usesPrimary()){
      // Holding a ranged primary repeats it. Melee still takes one press per beat.
      if(!p.melee && !weaponCast && p.at<=0 && time+1e-9>=p.nextAttackAt && !bufferedAction){
        const sk=catalog.items[hero.gear.job_eq].jobSkills[1];
        if(!comboSkills.has(sk.key) && (jobTimers.get(sk.key)||0)<=time+1e-9 && (!sk.arrow || p.ground && !p.wind && !p.jumpQueued))
          requestAction(action);
      }
    }else if (action && !(action==="attack" && meleePatterns[equippedFamily()])) tryAttack(action);
  }
  if(p.ground)p.floorY=p.y;
  const traveling = p.jobTravel;
  if (!updateRope(dt, d)) movePlayer(dt, d, stunned);
  if(p.ground)p.floorY=p.y;
  if (traveling) sampleTravelWake(traveling.wake,p.x,stairFootY());
  if(roomId==="learnMove"){
    if(hero.lesson===0 && p.x>=105)advanceLesson(1);
    if(hero.lesson===1 && p.ground && p.y===219)advanceLesson(2);
  }
  if(roomId==="learnAttack" && !hero.weaponGuideRead && !weaponGuide.open)showWeaponGuide();
  if(room.tutorial)refreshLesson();
  tickWeaponSkills(dt);
  tickMelee();
  for (const d of dice) {
    const travel = Math.min(dt, d.life);
    d.x += d.vx * travel;
    // Level out from the drawn release hand over the first part of the flight.
    const riseTime = 44 / Math.abs(d.vx);
    const settling = Math.min(travel, Math.max(0, riseTime - d.age));
    d.y += d.vy * travel + (d.levelOffset || 0) * settling / riseTime;
    if(d.weapon!=="staff_1h" && d.weapon!=="staff_2h")d.vy += 16 * travel;
    d.age += travel;
    projectileCheck(d);
    for (const b of practiceBells(true)) {
      if (
        d.life > 0 &&
        Math.abs(d.x - b.x) < 10 &&
        Math.abs(d.y - (b.y + 28)) < 15
      ) {
        d.life = 0;
        ringBell(b);
        weaponImpact(d.weapon, false, shotContact(d, b.x-10, b.y+13, b.x+10, b.y+43));
      }
    }
    d.life = Math.max(0, d.life - travel);
  }
  dice = dice.filter((s) => s.life > 0);
  for (const b of roomId==="learnAttack"?lessonBells:bells) b.ring = Math.max(0, b.ring - dt);
  if(guildTrialActive())guildPractice.target.ring=Math.max(0,guildPractice.target.ring-dt);
  for (const s of sparks) {
    s.ttl -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 200 * dt;
  }
  sparks = sparks.filter((s) => s.ttl > 0);
  tickTrainingHeal();
  tickPlayerBleed();
  updateField(dt);
  updateRecovery(dt, d !== 0);
  // Only scroll when the character crosses the central band. No trailing motion.
  const screenX = p.x - cam;
  const edge = clamp(screenX, view.width * 0.35, view.width * 0.61);
  cam = cameraFor(p.x - edge);
}
function rect(x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}
function poly(pts, c) {
  ctx.fillStyle = c;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}
function ice(x, y, w, floating) {
  x = Math.round(x);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, floating ? 19 : view.height - y);
  ctx.clip();
  rect(x, y, w, view.height - y, "#425878");
  rect(x, y + 4, w, 6, "#90c1d4");
  rect(x, y, w, 4, "#e3f2ee");
  for (let k = 0; k < w; k += 9) {
    let q = (k * 23 + Math.floor((x + cam) / 11) * 3) % 13;
    rect(x + k, y + 4, 3, (q % 4) + 1, "#bdddef");
    if (q % 2 === 0)
      poly(
        [
          [x + k, y + 10],
          [x + k + 6, y + 10],
          [x + k + 3, y + 15 + (q % 4)],
        ],
        "#6989a9",
      );
  }
  ctx.restore();
}
function bell(b) {
  let x = Math.round(b.x - cam),
    y = b.y + 28;
  const a = b.ring > 0 ? Math.sin((.65-b.ring)*35) * b.ring * (b.swing ?? -.7) : 0;
  ctx.save();
  ctx.translate(x, y - 11);
  ctx.rotate(a);
  rect(-2, 0, 5, 3, "#684132");
  rect(-4, 3, 8, 3, "#ffdc6a");
  rect(-6, 6, 12, 8, "#e8a744");
  rect(-8, 13, 16, 3, "#713f3b");
  rect(-7, 12, 14, 3, "#ffda65");
  rect(-4, 6, 2, 5, "#ffefa2");
  rect(-1, 16, 3, 3, "#d5913f");
  ctx.restore();
}
// Near contact, support, pass, then the same three phases on the far leg.
const walkCels = [0, 24, 1, 2, 26, 3];
const stridePeriod = .44;
function runTilt(cel) {
  return p.runPose && !p.rope && walkCels.includes(cel) ? runLean : 0;
}
function frame() {
  if (p.rope) return down("up") !== down("down") ? Math.floor(p.climbPhase) : 4;
  if (p.jobTravel) {
    const t=(time-p.jobTravel.start)/p.jobTravel.seconds;
    if (p.jobTravel.blink) return t<.35 ? 5 : 4;
    if (p.jobTravel.lift) return t<.15 ? 5 : p.vy<0 ? 6 : 7;
    return t<.1 || t>.85 ? 5 : 31;
  }
  if (p.hitTime > 0) return 30;
  if (p.wind > 0) return 5;
  if (!p.ground) return p.vy < -12 ? 6 : 7;
  if (p.pickupUntil > time && !(p.stun > time) && Math.abs(p.vx)<1) return 5;
  if (Math.abs(p.vx) > 7 || (p.vx !== 0 && p.walk > 0))
    return walkCels[Math.floor(p.walk / stridePeriod * walkCels.length)];
  return 4;
}
function resizeScene() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  // Preserve square world pixels. Tall screens gain sky above the walkable area.
  const scale = Math.max(rect.height / 370, rect.width / 850);
  view.width = Math.max(225, Math.round(rect.width / scale));
  view.height = (view.width * rect.height) / rect.width;
  const hud = document.querySelector(".adventure-hud").getBoundingClientRect();
  view.hudTop = (hud.top - rect.top) * view.width / rect.width;
  const desktop = rect.width >= 950 && rect.width >= rect.height;
  const density = Math.max(
    devicePixelRatio || 1,
    desktop ? 1920 / rect.width : 1,
    desktop ? 1080 / rect.height : 1,
  );
  const backing = Math.min(density, 4096 / Math.max(rect.width, rect.height));
  canvas.width = Math.round(rect.width * backing);
  canvas.height = Math.round(rect.height * backing);
  view.scale = canvas.width / view.width;
  view.cssScale = rect.width / view.width;
  if(room.bossId!=null)cam=cameraFor(p.x-view.width/2);
}
canvas.addEventListener(
  "pointermove",
  (e) => (canvas.style.cursor = (graveAt(e) || (!hero.downed && npcAt(e))) ? "pointer" : "default"),
);
canvas.addEventListener("click", (e) => {
  if (awaitingFieldState()) return;
  const grave = graveAt(e);
  if (grave) { helpGrave(grave); return; }
  if (hero.downed) return;
  const npc = npcAt(e);
  if (npc && e.detail) openPanel(npc);
});
new ResizeObserver(resizeScene).observe(canvas);
resizeScene();
function draw() {
  const w = view.width;
  ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
  ctx.imageSmoothingEnabled = false;
  if (awaitingFieldState()) {
    // Leave the previous painted scene on screen until the entire destination
    // can be drawn in one frame. A genuinely empty snapshot is ready as well.
    if (performance.now()-fieldWaitSince<(reconnectingVisit?800:150)) return;
    const label = peerRetry===Infinity ? "連線已切換，請重新登入" :
      reconnectingVisit ? "連線中斷，正在重連…" : "正在進入 " + room.name;
    labelPlate(label, w / 2, view.height * .35);
    return;
  }
  for (const m of mobs) {
    if (m.x >= cam - 40 && m.x <= cam + w + 40) prepareDropIcons(m.type);
  }
  const kick=cameraKick();
  if(!kick)return drawWorld(w);
  // Snap to a backing pixel so all layers move by exactly the same amount.
  const offset=Math.round(kick*view.scale/view.cssScale);
  const dx=impactPulse.vertical?0:offset,dy=impactPulse.vertical?offset:0;
  ctx.setTransform(view.scale,0,0,view.scale,dx,dy);
  drawWorld(w);
  // Extend just the exposed edge, without zooming or leaving the last frame
  // behind at map boundaries. The minimap and HUD use separate surfaces.
  ctx.setTransform(1,0,0,1,0,0);
  const {width,height}=canvas;
  if(dx){
    const edge=dx>0?dx:width+dx-1;
    ctx.drawImage(canvas,edge,0,1,height,dx>0?0:width+dx,0,Math.abs(dx),height);
  }else if(dy){
    const edge=dy>0?dy:height+dy-1;
    ctx.drawImage(canvas,0,edge,width,1,0,dy>0?0:height+dy,width,Math.abs(dy));
  }
}
function drawWorld(w) {
  drawField(w);
  talentCombat.draw();
  if(guildTrialActive())drawGuildBell();
  drawMinimap();
  // Tall ground plumes sit behind the party. Contact sparks stay in front.
  for (const wave of groundFlashes) if (wave.art && !wave.impact) drawGroundBurst(wave);
  drawWeaponArts(true);
  drawTravelWakes();
  ctx.save();
  drawSupportWaves();
  drawPeers();
  if (hero.downed) {
    drawHostiles(true); ctx.restore(); drawLoot(); drawFloaters(); drawGraves();
    return;
  }
  drawGraves();
  const f = frame(),
    cx = Math.round(p.x - cam),
    cy = Math.round(stairFootY());
  if (p.ground) {
    ctx.fillStyle = room.theme === "snow" ? "#506b91" : "#53674b";
    ctx.beginPath();
    ctx.ellipse(cx, cy, 13 * heroScale, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawJourneyBloom(cx,cy);
  if (buffAuraInk) drawBuffAura(cx,cy,buffAuraInk);
  if (p.at > 0) drawAttackCharacter(cx, cy);
  else {
    ctx.save();
    ctx.translate(cx, cy);
    if (playerTemplate() !== "female") ctx.rotate(p.dir * runTilt(f));
    if (p.hurtProtection && p.safe > 0) ctx.globalAlpha = protectedAlpha();
    ctx.scale(p.dir, 1);
    drawHeldSprite(sheetName(equippedFamily()), f);
    ctx.restore();
  }
  drawCastSeals();
  drawWeaponArts(false);
  drawSwingTrail();
  drawStrikes();
  for (const d of dice) drawPlayerShot(d);
  drawHostiles(true);
  drawRecoveryAura(p, cx, cy, heroBodyHeight);
  drawBodyAilments(p, cx, cy, heroBodyHeight);
  ctx.restore();
  const barY = Math.round(cy - 64 * heroScale - 5);
  overheadHealth(cx, barY, 32, hero.hp, playerMaxHp);
  const gate = playablePortals().find(atPortal);
  if (gate) caption(actionHint("up"), gate.x - cam + 19, gate.y - 27, "#ffffdc", 10);
  drawLoot();
  caption(hero.name, cx, cy + 10, "#fff4d9", 8);
  const title = catalog.items[hero.gear.title_eq]?.name;
  if (title) caption(title, cx, cy + 20, "#ffda89", 8);
  if(room.tutorial)drawLessonPointer();
  drawFloaters();
  const meter=chantMeter();
  if(meter)drawChantMeter(cx,barY,meter.key,meter.ratio,true);
  for (const s of sparks) rect(s.x - cam, s.y, 2, 2, s.color);
}
// A slow frame must not move the camera by an entire backlog at once.
// Carry the remainder forward at the same 120 Hz, retaining the pause cap.
// On sustained low refresh displays allow enough steps to maintain real time.
let framePeriod=1/60;
function advanceGameFrame(ts) {
  if(awaitingFieldState())acc=0;
  else if(last && ts>last){
    const elapsed=(ts-last)/1000;
    framePeriod+=.1*(Math.min(.09,elapsed)-framePeriod);
    acc=Math.min(.09,acc+elapsed);
  }
  last=ts;
  let budget=Math.max(4,Math.ceil(framePeriod/step)+1);
  while(acc+1e-9>=step && budget > 0){
    budget--;
    tick(step);
    acc=Math.max(0,acc-step);
  }
}
function loop(ts) {
  if (cloudHalted || changingSession) { last=ts;requestAnimationFrame(loop);return; }
  updatePeers(ts);
  pollRescue(ts);
  if (!awaitingFieldState()) pollGamepad(ts);
  advanceGameFrame(ts);
  draw();
  requestAnimationFrame(loop);
}
async function prepareEntryMap() {
  // A pre-instance field has no matching private admission. Keep the save and
  // resume at the village. Existing arenas retain their private reservation.
  if(cloudSession && !cloudExpedition && regions[hero.room]?.zone && regions[hero.room].bossId==null){
    if(hero.downed){
      await rescueRequest("return",{choice:"town",death:hero.downed.id,room:hero.downed.room,
        x:hero.downed.x,y:hero.downed.y,character:hero.fieldCharacter},cloudSession);
      hero.downed=null;hero.hp=Math.max(1,Math.ceil(stats().hp*.30));
    }
    hero.room=roomId="town";room=regions.town;hero.mapEntry={room:"town",x:240,y:groundY};
  }
  const destination=hero.downed?.room || hero.room;
  document.getElementById("loading-map").textContent=regions[destination].name;
  resizeScene();
  enter(destination);
  // A portal changes rooms synchronously. The deck, stairs and buildings
  // must be ready together even on the first trip to a different street.
  for(const [id,area] of Object.entries(regions)){
    if(area.district)loadStreetArt(id,area);
  }
  const images=new Set([
    heldSheet("unarmed"), heldSheet(sheetName(equippedFamily())), thrownDieArt,
    ...Object.values(imagesByKey), ...Object.values(districtViews), ...Object.values(streetProps),
    ...Object.values(streetSigns), ...Object.values(villageImages).flatMap(Object.values),
  ]);
  let completed=0;
  await Promise.all([...images].map(async img=>{
    await img.decode();
    entryProgress(50+Math.floor(++completed/images.size*45));
  }));
  await storyMonsterSheet.ready;
  await flushCloud();
  // At login the game loop has not started yet. Keep the normal reconnect
  // path active under LOADING until the room has answered.
  const deadline=performance.now()+20000;
  while (awaitingFieldState()) {
    const now=performance.now();
    if (cloudHalted || peerRetry===Infinity || now>=deadline)
      throw Error("地圖連線未完成，請重新登入");
    updatePeers(now);
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  await new Promise(resolve=>requestAnimationFrame(resolve));
  draw();
  entryProgress(100);
}
