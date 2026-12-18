// Contacts are sampled from the same baked pose as the visible character.
// Four painted full-body poses per take: load, leading edge, contact, follow-through.
// Each take is baked with its full step and lean around the common foot pivot.
function move(name, duration, release, reach = 1) {
  return { name, duration, release, reach };
}
const weaponMotions = {
  sword_1h: [move("提劍斜斬", .43, .46), move("收腰平斬", .39, .41)],
  sword_2h: [move("沉肩重斬", .54, .54), move("低架挑斬", .52, .51)],
  axe_1h: [move("提斧下劈", .45, .49), move("反手鉤斬", .42, .45)],
  axe_2h: [move("掄斧破地", .58, .56), move("沉斧橫掃", .55, .51)],
  mace_1h: [move("舉槌下擊", .46, .50), move("收槌推撞", .41, .45)],
  mace_2h: [move("重槌墜擊", .60, .57), move("平肩破陣", .55, .53)],
  dagger: [move("踏步突刺", .32, .39), move("低身刺入", .34, .42)],
  unarmed: [move("踏步直拳", .32, .39), move("收肩追拳", .31, .43)],
  staff_1h: [move("抬腕點星", .43, .49), move("低杖放術", .46, .56, .94)],
  staff_2h: [move("抱杖送星", .49, .54), move("低架揚杖", .52, .59, .94)],
  bow: [move("立弓滿引", .46, .58), move("蹲姿快放", .40, .48, .94)],
  dice: [move("翻腕擲星", .40, .46), move("低手拋骰", .44, .53, .90)],
};
const contactMotions = {
  bow: [move("弓身推擊", .38, .46), move("踏步撞弓", .40, .51)],
  staff_1h: [move("短杖點擊", .41, .49), move("低杖橫敲", .39, .45)],
  staff_2h: [move("長杖前敲", .49, .51), move("杖身前推", .47, .48)],
  dice: [move("握骰出拳", .33, .43), move("踏步骰拳", .31, .40)],
};
const weaponShape = {
  unarmed:[3,2,3], dagger:[15,3,2], sword_1h:[26,5,2], sword_2h:[34,7,2.5],
  axe_1h:[25,15,4], axe_2h:[33,22,5], mace_1h:[24,14,4], mace_2h:[32,20,5],
  staff_1h:[15,0,2], staff_2h:[23,0,2], bow:[7,0,2], dice:[2,0,2],
};
// Socket zero corresponds to cel 8. Free ranged-weapon melee uses the next row.
for (const [library, row] of [[weaponMotions, 0], [contactMotions, 8]]) {
  for (const [family, moves] of Object.entries(library)) {
    moves.forEach((motion, take) => {
      motion.family = family;
      motion.firstSocket = row + take * 4;
    });
  }
}
// Attacks per second relative to a one-handed sword of the same AGI.
const weaponTempo = {
  unarmed: 1.5, dice: 1.5, dagger: 1.5, staff_1h: 1.2,
  mace_1h: 1.08, axe_1h: 1.04, sword_1h: 1, bow: 1,
  staff_2h: .94, mace_2h: .90, axe_2h: .88, sword_2h: .86,
};
function basicAttackInterval(weapon, agi) {
  const fastest = rules.calculateBattleTickMs(40);
  const baseMs = fastest + (rules.calculateBattleTickMs(agi) - fastest) * .70;
  return Math.round(baseMs / (weaponTempo[weapon] || 1)) / 1000 /
    (typeof talentCombat==="undefined"?1:talentCombat.speed());
}
// Skill wind-ups in 60 Hz frames, hit stop, ground steering before/after
// release and the small on-screen response (forward, up). No AI or camera freeze.
function handling(load,stop,walk,kick,flight) {
  return {load,stop,walk,kick,flight};
}
const weaponFeel = {
  dagger:   handling([5,8],   2,[96,88], [2,0]),
  unarmed:  handling([7,9],   2,[80,76], [2,1]),
  sword_1h: handling([9,14],  4,[74,69], [3,1]),
  sword_2h: handling([14,20], 6,[42,64], [5,1]),
  axe_1h:   handling([15,10], 4,[58,74], [2,3]),
  axe_2h:   handling([21,15], 5,[34,55], [4,4]),
  mace_1h:  handling([12,16], 4,[56,65], [1,2]),
  mace_2h:  handling([23,18], 7,[24,48], [2,4]),
  // Projectile speed in world units/s for C, attack 1 and attack 2.
  bow:      handling([12,17], 2,[47,83], [4,0],[396,510,445]),
  staff_1h: handling([8,13],  3,[81,79], [1,2],[325,398,355]),
  staff_2h: handling([17,21], 5,[35,59], [3,3],[238,306,269]),
  dice:     handling([7,16],  2,[90,78], [2,3],[275,360,290]),
};
function attackWalkSpeed() {
  const feel=weaponFeel[p.attackMotion.family];
  return feel.walk[p.shot ? 1 : 0];
}
function shotVelocity(weapon,role) {
  return weaponFeel[weapon]?.flight?.[role==="attack1"?1:role==="attack2"?2:0] ?? 320;
}
function contactFamily(weapon,close) {
  return close && contactMotions[weapon] ? weapon+"_bash" : weapon;
}
// Percent of one AGI-scaled cycle: anticipation, swing, contact, recovery.
// Only a confirmed local contact can borrow from recovery to hold the contact cel.
const basicTiming = {
  dagger:        [[10, 8,5,77],[13, 9,6,72]],
  unarmed:       [[14,10,6,70],[16,11,5,68]],
  sword_1h:      [[17, 9,6,68],[14,10,7,69]],
  sword_2h:      [[32,14,7,47],[28,14,6,52]],
  axe_1h:        [[22,12,6,60],[19,11,7,63]],
  axe_2h:        [[36,15,7,42],[30,14,6,50]],
  mace_1h:       [[25,12,7,56],[20,12,6,62]],
  mace_2h:       [[42,16,7,35],[37,14,7,42]],
  bow:           [[26, 8,6,60],[19, 9,6,66]],
  staff_1h:      [[29,11,7,53],[32,12,6,50]],
  staff_2h:      [[37,12,8,43],[39,14,7,40]],
  dice:          [[17,11,6,66],[21,12,6,61]],
  bow_bash:      [[19,12,6,63],[22,11,6,61]],
  staff_1h_bash: [[20,10,6,64],[18,10,6,66]],
  staff_2h_bash: [[28,12,6,54],[25,11,7,57]],
  dice_bash:     [[15,10,6,69],[12,10,6,72]],
};
const swingIndices = new Map();
function startWeaponMotion(weapon, closeAttack = false, interval = Infinity, take = null) {
  p.badgeAction = null;
  swingTrail.length = 0;
  p.closeAttack = closeAttack && !!contactMotions[weapon];
  const moves = p.closeAttack ? contactMotions[weapon] : weaponMotions[weapon] || weaponMotions.unarmed;
  const sequence = p.closeAttack ? weapon + ":contact" : weapon;
  // Each attack skill has a dedicated full-body take. Casting does not
  // advance the alternating basic attack chain.
  const i = (take ?? swingIndices.get(sequence) ?? 0) % moves.length;
  if (take == null) swingIndices.set(sequence, i + 1);
  p.frostAttack = startFrostAttack();
  p.attackItem = hero.gear.weapon;
  p.attackSheet = sheetName(weapon);
  const motion = moves[i];
  // Input is sampled before this tick advances the animation. Complete recovery
  // one physics step before the next permitted start, even at maximum AGI.
  const tempoScale = Math.min(1, interval / basicAttackInterval(weapon, 1));
  const duration = Math.min(motion.duration * tempoScale, interval - step);
  const timing = take == null ? basicTiming[contactFamily(motion.family,p.closeAttack)][i] : null;
  const release = timing ? (timing[0]+timing[1])/100 : weaponFeel[motion.family].load[i]/60/motion.duration;
  p.attackMotion = { ...motion, duration, release, timing, basic:take==null };
  p.attackWeapon = weaponMotions[weapon] ? weapon : "unarmed";
  p.at = p.attackMotion.duration;
  p.shot = false;
  p.contactHold = 0;
}
// The hand, weapon, bowstring and silhouette all change on the same exposure.
function motionFrame(motion, phase) {
  if (playerTemplate() === "female") {
    return [0,1,1,1,2,3,4,0][femaleTakeFrame(motion,phase)];
  }
  if (phase < .07) return 0;
  const gather = motion.family === "bow" ? .48 : .38;
  if (phase < (motion.timing ? motion.timing[0]/100 : motion.release*(1-gather))) return 1;
  if (phase < motion.release - 1e-9) return 2;
  if ((phase-motion.release)*motion.duration < Math.max(1/60,(motion.timing?.[2]||0)*motion.duration/100)-1e-9 || p.contactHold>time+1e-9) return 3;
  return phase < .94 ? 4 : 0;
}
function attackSocketIndex(motion, frame) {
  // During the idle bookends, anchor pre-cast effects at the first grip.
  return motion.firstSocket + Math.max(0, frame - 1);
}
function socketAt(motion, frame) {
  const actor = weaponSockets[playerTemplate()] || weaponSockets.male;
  const sheet = p.attackSheet?.split("-")[0] === motion.family ? p.attackSheet : motion.family;
  return actor[sheet][attackSocketIndex(motion, frame)];
}
function motionPose(motion, phase) {
  return socketAt(motion, motionFrame(motion, phase));
}
function weaponPoint(pose, distance) {
  const angle = pose[2] * Math.PI / 180;
  // Painted cels carry the visible reach relative to the weapon’s nominal reach.
  if (pose[3] !== undefined) distance *= pose[3];
  return [pose[0] + Math.cos(angle)*distance, pose[1] + Math.sin(angle)*distance];
}
function damagingEdge(weapon, pose) {
  const [tip, base] = weaponShape[weapon];
  if (weapon === "bow") {
    const limb = [pose[0], pose[1], pose[2] + 90, pose[3] ?? 1];
    return [weaponPoint(limb, -12), weaponPoint(limb, 12)];
  }
  return [weaponPoint(pose, base), weaponPoint(pose, tip)];
}
// Clip against the same widened box used for damage, then put the flash on the body's surface.
function edgeContact(a, b, left, top, right, bottom, radius) {
  let lo = 0, hi = 1;
  for (const [v, delta, min, max] of [
    [a[0], b[0]-a[0], left-radius, right+radius],
    [a[1], b[1]-a[1], top-radius, bottom+radius],
  ]) {
    if (Math.abs(delta) < 1e-8) {
      if (v < min || v > max) return null;
    } else {
      const u = (min-v)/delta, w = (max-v)/delta;
      lo = Math.max(lo, Math.min(u,w));
      hi = Math.min(hi, Math.max(u,w));
      if (lo > hi) return null;
    }
  }
  return [clamp(a[0]+(b[0]-a[0])*lo,left,right), clamp(a[1]+(b[1]-a[1])*lo,top,bottom)];
}
// Visual-only hit stop. Input cooldown, AI, trail and effect clocks never pause.
function registerWeaponContact(m,strike,critical=false) {
  const {weapon,role,dir,projectile,motion}=strike;
  const {stop,kick}=weaponFeel[weapon.replace(/_bash$/, "")] || weaponFeel.unarmed;
  // A fast combo shouldn't pin the contact cel through the return motion.
  const frames=stop+(role==="attack2"?1:0)+(critical?1:0);
  const scale=strike.chain===1?.60:strike.chain===2?.76:1;
  // Keep contact visibly longer than the same cel on a miss at 120 Hz.
  const hold=strike.gale ? galeCuts[strike.gale-1].stop : clamp(frames*scale+(strike.chain===3?1:0),strike.chain===1?1.8:2,8)/60;
  // A delayed projectile or reconciled shared hit cannot arrest a newer swing.
  if (!projectile && motion===p.attackMotion && p.at>0)
    p.contactHold=Math.max(p.contactHold||0,time+Math.min(hold,p.at*(strike.gale?.7:.52)));
  if (m.practiceBell) {
    m.practiceBell.swing=-dir*(.28+.11*stop);
    return;
  }
  if (arenaBosses.has(m.type.id) || m.cast || m.releaseUntil>time) return hold;
  m.poseHold=time+hold;
  m.reaction={start:time,hold,kick,dir,weapon};
  m.frozenDrawing = {
    phase:m.phase, pose:monsterPose(m), dir:m.melee?.dir || m.dir,
    hurt:m.hurt, cast:m.cast && {...m.cast}
  };
  return hold;
}
// Keep the exact contact offset on the target, never its old world position.
// A new motion owns a new set, including each separately pressed combo beat.
function captureMeleeBeat(skill) {
  const motion=p.attackMotion;
  if(skill){
    if(rangedTechnique(skill,motion.family))return;
    const y=p.y-heroBodyHeight*.48;
    motion.locked=lockMelee(techniqueContacts({floorY:attackFloor(),touched:new Set()},
      p.x,y,p.x+p.dir*techniqueReach(skill,motion.family,motion.reach),y,5));
    return;
  }
  const contacts=[], touched=new Set();
  sampleBasicSwing(motion,pose=>resolveSwing(p.attackWeapon,pose,touched,false,contacts));
  motion.locked=lockMelee(contacts);
}
function lockMelee(hits) {
  const floorY=attackFloor();
  return hits.filter(({mob})=>!mob.finale).map(({mob,point,angle})=>({
    mob,serial:mob.serial,floorY,angle,dx:point[0]-mob.x,dy:point[1]-mob.y
  }));
}
function stillHere(hit){
  return hit && hit.mob.serial===hit.serial && hit.mob.hp>0 && !hit.mob.finale && mobs.includes(hit.mob);
}
function mergeMelee(locked,live,limit=Infinity) {
  if(!locked?.length)return live.slice(0,limit);
  const hits=[],seen=new Set();
  for(const h of locked){
    if(!stillHere(h)||seen.has(h.mob))continue;
    const m=h.mob;
    seen.add(m);
    hits.push({mob:m,point:[m.x+h.dx,m.y+h.dy],floorY:h.floorY,angle:h.angle});
  }
  for(const h of live)if(!seen.has(h.mob))hits.push(h);
  return hits.slice(0,limit);
}
function resolveSwing(weapon, pose, touched, fillOnly = false, capture = null) {
  const radius = weaponShape[weapon][2];
  const [a,b] = damagingEdge(weapon, pose);
  for (const point of [a,b]) {
    point[0] = p.x + p.dir * point[0]; point[1] += p.y;
  }
  if(!capture)recordSwingSample(a, b, radius, fillOnly);
  const angle = Math.atan2(b[1]-a[1], (b[0]-a[0])*p.dir);
  for (const m of mobs) {
    if (m.hp <= 0 || touched.has(m) || !onAttackFloor(m,attackFloor())) continue;
    const point = edgeContact(a,b,m.x-m.bodyRadius,m.y-m.h*.88,m.x+m.bodyRadius,m.y-1,radius);
    if (!point) continue;
    touched.add(m);
    if(capture){capture.push({mob:m,point,angle});continue;}
    directHit(m, weapon, p.closeAttack, p.attackItem, {point, dir:p.dir, angle,beat:p.attackMotion.beat}, p.frostAttack);
  }
  if (!capture && (roomId === "snow" || roomId==="learnAttack") && !touched.size) {
    for (const bell of practiceBells(false)) {
      const point = edgeContact(a,b,bell.x-8,bell.y+21,bell.x+8,bell.y+35,radius);
      if (point) {
        touched.add(bell);
        ringBell(bell);
        weaponImpact(weapon, true, {point, dir:p.dir, angle});
        break;
      }
    }
  }
}
// Only a shot already underway on the ground can survive the forced lift.
function lostFiringStance(action) {
  return p.wind>0 || p.jumpQueued>0 || (!p.ground && !action.liftedByHit);
}
// Use the same arrow, first-contact collision and two full-body bow takes
// as V. A pair spends one attack interval, with two separate release frames.
function startArcherMotion(action){
  startWeaponMotion("bow",false,action.interval);
  if(action.pair){
    const duration=Math.min(.18,(action.interval-2*step)/2);
    Object.assign(p.attackMotion,{duration,release:.5,timing:[30,20,16,34]});
    p.at=duration;
  }
  p.badgeAction=action;
  gameAudio.weaponAttack("bow");
}
function canReleaseArcherShot(action,motion){
  return !hero.downed && hero.hp>0 && !(p.stun>time || p.freeze>time) &&
    hero.gear.job_eq===action.badge && hero.gear.weapon===action.item && usesPrimary() &&
    !lostFiringStance(motion) && (guildTrialActive() || hero.bag[arrowId]>0);
}
function fireBasicProjectile(motion,arrowBonus=0,volley){
  stoneRegen.swings++;
  const shot=basicShot(motion);
  shot.action=volley||{};shot.launchX=p.x;
  if(arrowBonus)shot.arrowBonus=arrowBonus;
  fireOrbit();
  dice.push(shot);
}
function updateWeaponMotion(dt) {
  if (p.at <= 0) return;
  const motion = p.attackMotion, weapon = p.attackWeapon;
  p.at = p.at <= dt + 1e-9 ? 0 : p.at - dt;
  const phase = 1 - p.at / motion.duration;
  if (p.badgeAction) {
    if (!p.shot && phase + 1e-9 >= motion.release) {
      p.shot = true;
      releaseBadgeAction(p.badgeAction,motion,weapon);
    }
    if(p.at<=0){
      const action=p.badgeAction;
      p.badgeAction=null;
      if(action?.pair && action.fired && !action.second && canReleaseArcherShot(action,motion)){
        startArcherMotion({...action,second:true,fired:false});
        p.attackMotion.liftedByHit=motion.liftedByHit;
      }
    }
    return;
  }
  if (shotRanges[weapon] && !p.closeAttack) {
    if (lostFiringStance(motion)) {
      p.at = 0;
      return;
    }
    if (p.shot || phase + 1e-9 < motion.release) return;
    if (!payAttackCost(weapon)) {
      p.at = 0;
      for (const [id, binding] of held) if (binding === "weaponAttack") held.delete(id);
      buttons();
      return;
    }
    fireBasicProjectile(motion);
    p.shot = true;
    return;
  }
  // The painted leading pose snaps to contact in one exposure. Sweep the space between
  // the two sockets on that tick so damage, edge light and hit reaction share one clock.
  if (p.shot || phase + 1e-9 < motion.release) return;
  fireOrbit();
  stoneRegen.swings++;
  const touched = new Set();
  for(const {mob,point,angle,floorY} of mergeMelee(motion.locked,[])){
    touched.add(mob);
    directHit(mob,weapon,p.closeAttack,p.attackItem,{point,dir:p.dir,angle,floorY,beat:motion.beat},p.frostAttack);
  }
  sampleBasicSwing(motion, (pose, fillOnly) => resolveSwing(weapon, pose, touched, fillOnly));
  p.shot = true;
}
// Launch art follows the current hand. Both V shots use the first take's
// flight path, including its origin, so even the last partial tick matches.
function shotSocket(motion) {
  const weapon=motion.family;
  const origin=motion.basic && femaleBeatCount===4 && playerTemplate()==='female'
    ? femaleLaunchPoints[weapon+'-'+motion.firstSocket] : null;
  return origin ? femaleTilePoint(...origin) : weaponPoint(motionPose(motion,motion.release),weaponShape[weapon][0]);
}
function basicShot(motion) {
  const weapon=motion.family, speed=shotVelocity(weapon);
  const staff=weapon==="staff_1h" || weapon==="staff_2h";
  const [handX,handY]=shotSocket(motion);
  const [x,tipY]=motion.firstSocket===0 ? [handX,handY] :
    shotSocket({...weaponMotions[weapon][0],basic:motion.basic});
  const y=staff && playerTemplate()!=="female" ? -staffCastHeight : tipY;
  return {weapon,floorY:attackFloor(),frostAttack:p.frostAttack,itemId:p.attackItem,x:p.x+p.dir*x,
    y:p.y+y,vx:p.dir*speed,vy:staff?0:-8,
    handX:p.x+p.dir*handX,handY:p.y+handY,
    levelOffset:(staff ? -staffCastHeight : -18)-y,
    life:shotRanges[weapon]/speed,age:0,dir:p.dir};
}
// Sample the forward section of each new attack arc only. Points are in
// the unmirrored 408x312 tile, from the handle to the tip. Keep the old
// reference sprite, other actors, badge skills and 8-frame playback independent.
// Projectile origin on drawing 6. Late collisions still use projectileCheck.
const femaleLaunchPoints = {
  'bow-0':[253,181], 'bow-4':[253,188],
  'staff_1h-0':[278,177], 'staff_1h-4':[275,216],
  'staff_2h-0':[292,198], 'staff_2h-4':[296,180],
  'dice-0':[250,150], 'dice-4':[253,182]
};
function femaleTilePoint(x,y) {
  const scale=heroScale/heldTile.density;
  return [(x-heldTile.footX*heldTile.density)*scale,(y-heldTile.footY*heldTile.density)*scale];
}
const femaleContactArcs = {
  'sword_1h-0': [[219,156,258,102],[242,193,309,180]],
  'sword_1h-4': [[196,199,264,202],[242,187,314,182]],
  'sword_2h-0': [[212,159,272,86],[227,237,319,272]],
  'sword_2h-4': [[182,243,249,277],[218,154,280,102]],
  'axe_1h-0': [[211,150,240,114],[232,236,262,254]],
  'axe_1h-4': [[194,191,238,184],[230,203,269,203]],
  'axe_2h-0': [[202,150,257,90],[211,235,278,266]],
  'axe_2h-4': [[183,222,249,233],[215,210,299,213]],
  'mace_1h-0': [[202,174,222,137],[229,198,260,197]],
  'mace_1h-4': [[216,198,239,196],[229,198,258,196]],
  'mace_2h-0': [[204,151,250,99],[205,232,268,249]],
  'mace_2h-4': [[183,213,247,227],[238,201,311,199]],
  'dagger-0': [[201,215,239,209],[230,201,269,180]],
  'dagger-4': [[196,235,228,249],[237,218,278,227]],
  'unarmed-0': [[205,189,218,188],[233,180,253,177]],
  'unarmed-4': [[193,182,214,173],[203,151,217,132]],
  // The bow's contact edge is perpendicular to its facing direction.
  'bow-8': [[246,197,274,200],[259,191,285,194]],
  'bow-12': [[240,211,264,217],[253,216,277,223]],
  'staff_1h-8': [[200,221,246,234],[236,197,281,187]],
  'staff_1h-12': [[206,232,240,218],[223,228,260,226]],
  'staff_2h-8': [[197,210,256,174],[238,183,293,162]],
  'staff_2h-12': [[198,224,258,199],[236,216,289,211]],
  'dice-8': [[199,216,215,203],[238,196,248,193]],
  'dice-12': [[196,200,209,193],[241,173,255,158]]
};
function femaleContactPose(family, [x,y,tx,ty]) {
  const scale=heroScale/heldTile.density;
  return [...femaleTilePoint(x,y),
    Math.atan2(ty-y,tx-x)*180/Math.PI,Math.hypot(tx-x,ty-y)*scale/weaponShape[family][0]];
}
function sampleBasicSwing(motion, visit) {
  // Try the displayed edge first so sparks land on the blade. Complete its
  // coverage with the other take, sharing one hit set and one lit footprint.
  sampleSwingTake(motion,visit);
  if(!motion.basic)return;
  const takes=contactMotions[motion.family] || weaponMotions[motion.family];
  for(const take of takes) {
    if(take.firstSocket!==motion.firstSocket)
      sampleSwingTake({...take,basic:true},pose=>visit(pose,true));
  }
}
function sampleSwingTake(motion, visit) {
  const arc=femaleContactArcs[motion.family+'-'+motion.firstSocket];
  if (arc && motion.basic && playerTemplate()==='female' && femaleBeatCount===4) {
    const [start,end]=arc.map(edge=>femaleContactPose(motion.family,edge));
    return sweepWeaponSegment(motion.family,start,end,visit);
  }
  const weapon=motion.family, to=socketAt(motion,3);
  sweepWeaponSegment(weapon,socketAt(motion,2),to,visit);
  // Include the descending edge of high attacks in both preview and contact.
  if (playerTemplate() === "female" &&
      ((weapon === "dagger" && motion.firstSocket === 0) ||
       ((weapon === "staff_1h" || weapon === "dice") && motion.firstSocket === 8))) {
    sweepWeaponSegment(weapon,to,socketAt(motion,4),visit);
  }
}
function sweepWeaponSegment(weapon, from, to, visit) {
  const turn = ((to[2] - from[2] + 540) % 360) - 180;
  const travel = Math.hypot(to[0]-from[0], to[1]-from[1]) +
    Math.abs(turn) * Math.PI / 180 * weaponShape[weapon][0] * Math.max(from[3], to[3]);
  const steps = Math.max(1, Math.ceil(travel));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pose = [from[0]+(to[0]-from[0])*t, from[1]+(to[1]-from[1])*t,
      from[2]+turn*t, from[3]+(to[3]-from[3])*t];
    visit(pose);
  }
}

function attackDrawingPose() {
  const motion = p.attackMotion;
  const phase = 1 - p.at / motion.duration;
  if(playerTemplate()==='female' && femaleBeatCount===4 && (motion.basic || motion.gale || weaponCast?.shadow)){
    const seq=femaleAttackOrders[motion.family+'-'+motion.firstSocket];
    const beat=femaleAttackBeat(seq,phase,motion.release,motion.duration,p.contactHold>time+1e-9,motion.timing);
    return {sheet:p.attackSheet,cel:8+motion.firstSocket+beat,dx:0,tilt:0};
  }
  const frame = motionFrame(motion, phase);
  // The return drawings use the two remaining cells in the last row.
  const recover = frame === 4 && phase >= motion.release + (1 - motion.release) * .68;
  const cel = frame === 0 ? 4 : recover && !p.closeAttack ?
    (motion.firstSocket === 0 ? 25 : 27) : 8 + attackSocketIndex(motion, frame);
  return {sheet: p.attackSheet, cel, dx: 0, tilt: 0};
}
function drawAttackCharacter(x,y) {
  const pose=attackDrawingPose();
  ctx.save(); ctx.translate(x,y); ctx.scale(p.dir,1);
  if (p.hurtProtection && p.safe>0) ctx.globalAlpha=protectedAlpha();
  if(weaponCast?.shadow && !reducedFlash.matches){
    const age=time-weaponCast.blinkAt;
    ctx.globalAlpha*=clamp((age-.045)/.038,0,1);
  }
  drawHeldSprite(pose.sheet,pose.cel,false,playerTemplate(),hero.gear.job_eq,true);
  ctx.restore();
}
