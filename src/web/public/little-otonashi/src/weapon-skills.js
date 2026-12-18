// C belongs to the main-hand family. Changing gear or rooms cannot refresh it.
function weaponArtDef(name,cooldown,mpCost,description) {
  return {name,cooldown,mpCost,description};
}
// Percent of ATK per contact, independent of how many enemies a sweep reaches.
// The hammer mark and matching dice have separate follow-up rules.
// The skill has a fixed 120 Hz timeline independent of the basic AGI clock.
const galeCuts=[
  {end:14,hit:7, take:0,reach:42,width:6,power:65,stop:.030},
  {end:30,hit:21,take:1,reach:44,width:6,power:65,stop:.036},
  {end:54,hit:40,take:0,reach:52,width:8,power:120,stop:.075},
];
const galeDuration=galeCuts[2].end/120;
function beginGaleCut(c,i){
  const cut=galeCuts[i], start=i ? galeCuts[i-1].end : 0;
  c.cut=i;
  c.locked=lockMelee(sweepContacts(c,cut.reach,cut.width));
  if(i)startWeaponMotion(c.family,false,Infinity,cut.take);
  const duration=(cut.end-start)/120;
  Object.assign(p.attackMotion,{gale:i+1,duration,release:(cut.hit-start)/(cut.end-start)});
  p.at=duration;
  gameAudio.weaponAttack(c.family,i===2?"attack2":i===1?"attack1":undefined);
}
function advanceGale(c,t){
  const frame=t*120+1e-7;
  if(frame>=galeCuts[2].end || (c.released && c.hits && (c.hits===c.cut || frame>=galeCuts[c.cut].end)))
    return endWeaponCast();
  if(frame>=galeCuts[c.cut].end)beginGaleCut(c,c.cut+1);
  const cut=galeCuts[c.cut];
  p.at=(cut.end-frame)/120;
  if(!p.shot && frame>=cut.hit){
    p.shot=true;
    if(!c.hits){
      if(cloudExpedition)sendLocalInput({type:"special",weapon:c.family});
      weaponReadyAt=time+weaponSkillDefs[c.family].cooldown;
      updateSkillCooldowns();
    }
    if(sharedWanted)sendPose(performance.now());
    weaponSweep(c,cut.reach,cut.width,cut.power);
    c.hits++;
  }
}

const chargeSeconds={sword_2h:.9,axe_1h:.65,mace_1h:.75,mace_2h:.9};
const weaponPower={
  shadow:180, slashMin:155, slashMax:350, flyingAxe:95,
  hammer:170, echo:75, quake:255, snipe:195, orbit:40,
  dice:[165,275,385], doubles:[135,225,315], jackpot:777,
};
const weaponSkillDefs={
  dagger:weaponArtDef("瞬影穿刺",5,3,`鎖定前方同層最近一名敵人，瞬移到身後回身刺擊（${weaponPower.shadow}%）。擊殺時冷卻縮短 2 秒，每次限一次。背後空間不足時在正面安全處刺擊。沒有目標時向前閃身。`),
  sword_1h:weaponArtDef("疾風連斬",4,0,`按住向前連斬，放開停止追加，最多三次（${galeCuts.map(c=>c.power+"%").join("、")}）。前兩刀牽制小怪，最後一刀擊退。`),
  sword_2h:weaponArtDef("斷空斬",6,0,`按住蓄力，放開揮出 ${weaponPower.slashMin}～${weaponPower.slashMax}% 劍氣。蓄滿 0.9 秒時射程最遠。`),
  axe_1h:weaponArtDef("迴旋飛斧",4,0,`按住蓄力 0.65 秒，放開投斧再收回，射程 75～99，去程與回程各造成 ${weaponPower.flyingAxe}% 傷害。回程將同層小怪拉到身前。`),
  axe_2h:weaponArtDef("狂戰旋風",8,1,`按住移動並橫掃兩側。`),
  mace_1h:weaponArtDef("破甲猛擊",5,0,`按住蓄力 0.75 秒，放開重擊 ${weaponPower.hammer}%，擊飛敵人（城堡除外），沿途撞傷其他怪物，造成重擊傷害的 50%。降防 15 點，持續 4～6 秒。再次擊中引爆一次 ${weaponPower.echo}% 震波。`),
  mace_2h:weaponArtDef("天崩地裂",9,0,`按住蓄力 0.9 秒，放開躍起，落地半徑 60～80，震擊兩側 ${weaponPower.quake}%，暈眩 1 秒。`),
  bow:weaponArtDef("精準狙擊",5,0,`按住瞄準，放開射出 ${weaponPower.snipe}% 狙擊箭。準心變金時放開必定暴擊。`),
  staff_1h:weaponArtDef("魔力浮游炮",12,5,`召喚 3 顆魔法球環繞 8 秒，出招時輪流追加一發 ${weaponPower.orbit}% 魔法彈。`),
  staff_2h:weaponArtDef("魔力洪流",8,1,`按住持續放射光束，逐段增傷。`),
  dice:weaponArtDef("命運賭局",6,4,`依總點數（5 以下／6～8／9 以上）造成 ${weaponPower.dice.join("／")}% 傷害。同點打兩下，每下 ${weaponPower.doubles.join("／")}%。雙六單擊 ${weaponPower.jackpot}% 並重置冷卻。`),
};
const weaponArts=[], weaponBolts=[];
let weaponCast=null, weaponReadyAt=0, orbitArt=null;
const weaponSkillCooldown=()=>Math.max(0,weaponReadyAt-time);
function weaponSkillCost(family,free=false) {
  if (family==="bow") return free?"練習箭矢 ∞":"箭矢 ×1";
  const mp=weaponSkillDefs[family].mpCost;
  if (free || !mp) return "0 MP";
  const plan=channels[family];
  return plan ? mp+" MP／"+plan.unit+"，最多 "+mp*plan.count+" MP" : mp+" MP";
}
function endWeaponCast(recover=false) {
  if(!weaponCast)return;
  if(weaponCast.fx)weaponCast.fx.duration=0;
  weaponCast=null;
  if(recover) {
    p.shot=true;
    p.at=p.attackMotion.duration*(1-p.attackMotion.release);
  } else p.at=0;
}
function resetWeaponSkill(readyAt=0) {
  endWeaponCast();
  weaponReadyAt=readyAt;
  weaponArts.length=weaponBolts.length=0;
  orbitArt=null;
}
function weaponArt(family,kind,x,y,dir,duration,extra={}) {
  const fx={family,kind,x,y,dir,start:time,duration,...extra};
  weaponArts.push(fx);
  return fx;
}
function shadowTarget(c) {
  const x=p.x,y=p.y-15;
  const hits=techniqueContacts({touched:new Set(),floorY:attackFloor()},x,y,x+c.dir*84,y,5)
    .filter(({mob})=>!mob.finale && (mob.x-x)*c.dir>=0 && (mob.x-x)*c.dir<=84)
    .sort((a,b)=>(a.mob.x-b.mob.x)*c.dir);
  return lockMelee(hits.slice(0,1))[0];
}
// Work in facing-relative distances. The landing must clear the actual
// contact zone, including enlarged lords, without changing the targeting lane.
function shadowLanding(x,dir,target,floorY,left,right){
  if(!target)return clamp(x+dir*84,left,right);
  const edge=(dir>0?right:left),near=(dir>0?left:right);
  // Stay within the replay movement budget even at maximum acquisition range.
  const lo=Math.max(-164,(near-x)*dir),hi=Math.min(164,(edge-x)*dir);
  const center=(target.x-x)*dir;
  const clear=bodyContactRange(target)+6;
  const ideal=Math.max(clear+5,target.bodyRadius/.68+heroBodyRadius+5);
  const blockers=mobs.filter(m=>m.hp>0&&!m.finale && onAttackFloor(m,floorY))
    .map(m=>[(m.x-x)*dir,bodyContactRange(m)+4]);
  function find(side){
    const min=side>0?Math.max(lo,center+clear):Math.max(lo,center-ideal-16);
    const max=side>0?Math.min(hi,center+ideal+16):Math.min(hi,center-clear);
    if(min>max)return null;
    const preferred=clamp(center+side*ideal,min,max);
    // Include interval boundaries so a narrow gap beside a wall is usable.
    const candidates=[preferred,min,max];
    for(const [at,r] of blockers)candidates.push(at-r,at+r);
    const d=candidates.filter(v=>v>=min&&v<=max&&blockers.every(([at,r])=>Math.abs(v-at)+1e-6>=r))
      .sort((a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred))[0];
    return d==null?null:x+dir*d;
  }
  return find(1)??find(-1);
}
function startShadowPass(c){
  const x=p.x,y=p.y-15,dir=c.dir;
  // If the original target died, never redirect the cut onto a neighbour.
  c.target??=shadowTarget(c);
  const floorY=c.floorY=c.target?.floorY??attackFloor();
  if(c.target && (!stillHere(c.target)||!onAttackFloor(c.target.mob,floorY)))return endWeaponCast();
  const target=c.target?.mob;
  const ledge=surfaces.find(([left,h,width])=>Math.abs(h-floorY)<=1 && x>=left && x<=left+width);
  const left=Math.max(18,ledge?ledge[0]+2:18),right=Math.min(room.width-18,ledge?ledge[0]+ledge[2]-2:room.width-18);
  const landing=shadowLanding(x,dir,target,floorY,left,right);
  if(landing==null){notice("沒有安全落點");return endWeaponCast();}
  // Send the landing and the paid action in the same input even across worker ticks.
  p.x=landing;
  if(!payWeaponSkill(c)){p.x=x;return endWeaponCast();}
  weaponReadyAt=time+weaponSkillDefs.dagger.cooldown;
  if(!cloudExpedition && target)talentCombat.shift();
  c.shadow={readyAt:weaponReadyAt,refunded:false};
  c.hits=1;c.blinkAt=time;
  p.vx=0;p.shot=true;
  if(target)p.dir=Math.sign(target.x-p.x)||-dir;
  p.dodgeInvulnerableUntil=Math.max(p.dodgeInvulnerableUntil||0,time+.3);
  weaponArt("dagger","strike",x,y,dir,.23,{tx:p.x,ty:y,index:0,finish:false,pass:true});
  gameAudio.weaponAttack("dagger","attack1");
  updateSkillCooldowns();save();syncHUD();
}
function advanceShadowPass(c,t){
  const motion=p.attackMotion;
  if(!c.shadow){
    p.at=motion.duration*(1-motion.release*clamp(t/.1,0,.97));
    if(t+1e-9>=.1)startShadowPass(c);
    return;
  }
  const age=time-c.blinkAt;
  p.at=motion.duration*(1-motion.release)*(1-clamp((age-.075)/.16,0,.99));
  if(c.target && c.hits===1 && age+1e-9>=.09){
    c.hits++;
    if(stillHere(c.target)){
      const mob=c.target.mob,y=mob.y-Math.min(21,mob.h*.72);
      c.dir=p.dir=Math.sign(mob.x-p.x)||p.dir;
      c.phantom={index:0,finish:true};
      weaponArt("dagger","strike",mob.x-c.dir*12,y+2,c.dir,.21,
        {tx:mob.x+c.dir*11,ty:y-2,...c.phantom});
      weaponDamage(c,{mob,point:[mob.x,y]},weaponPower.shadow);
    }
  }
  if(age>=.235)endWeaponCast();
}
function refundShadowKill(strike){
  const pass=strike?.shadow;
  if(!pass || pass.refunded || pass.readyAt!==weaponReadyAt || time>=weaponReadyAt)return;
  pass.refunded=true;
  weaponReadyAt=Math.max(time,weaponReadyAt-2);
  updateSkillCooldowns();
  stamp("瞬影 −2 秒",p.x,p.y-48,"#e5bcff");
}

function startWeaponSkill(){
  const family=equippedFamily(), def=weaponSkillDefs[family];
  if (!def || weaponCast || recoveringSpell() || p.rope || p.at>0 && !p.shot) return;
  if (weaponSkillCooldown()>1e-9) return notice(def.name+" 冷卻 "+Math.ceil(weaponSkillCooldown())+" 秒");
  if ((shotRanges[family] || family==="mace_2h") && (!p.ground || p.wind>0 || p.jumpQueued>0))
    return notice("請站在地面使用"+def.name);
  if (!guildTrialActive() && !practiceBow()) {
    if (family==="bow" && !(hero.bag[arrowId]>0)) return notice("需要箭矢 ×1");
    if (hero.mp<def.mpCost) return notice("需要 "+def.mpCost+" MP");
  }
  finishMelee();
  startWeaponMotion(family,false,Infinity,0);
  if(cloudExpedition)sendLocalInput({type:"prepare",weapon:family});
  const c=weaponCast={family,item:p.attackItem,dir:p.dir,start:time,hits:0,
    frost:p.frostAttack,free:guildTrialActive()||practiceBow(),released:false};
  if (chargeSeconds[family] || family==="bow")
    c.fx=weaponArt(family,"charge",p.x,p.y-16,p.dir,family==="bow"?1.5:Infinity);
  if(family==="dagger")c.target=shadowTarget(c);
  if(family==="axe_2h")c.locked=lockMelee(sweepContacts(c,channels.axe_2h.range,channels.axe_2h.width,true));
  if(family==="sword_1h")beginGaleCut(c,0);
  else gameAudio.weaponAttack(family,"attack2");
  updateSkillCooldowns();
}
function payWeaponSkill(c) {
  if(c.free)return true;
  if(c.family==="bow") return payAttackCost("bow",true);
  const cost=weaponSkillDefs[c.family].mpCost;
  if(hero.mp<cost)return false;
  if(cloudExpedition)sendLocalInput({type:"special",weapon:c.family});
  if(cost){hero.mp-=cost;if(!cloudExpedition)talentCombat.spendMp(cost);save();syncHUD();}
  return true;
}
// Resolve from actual contacts. Every pulse has a fresh target set. The field
// still owns monster HP, death, rewards and shared debuffs.
function weaponTargets(x,y,tx,ty,width,touched=new Set(),floorY=attackFloor()){
  return techniqueContacts({touched,floorY},x,y,tx,ty,width).slice(0,8);
}
function weaponDamage(c,hit,power,projectile=false) {
  const {mob:m,point}=hit,{family,dir}=c;
  if(m.hp<=0 || m.finale)return;
  const branch=equippedCombatBranch(),s=stats();
  const armor=effectiveCombatArmor(m,branch);
  const damage=Math.max(1,Math.round(s.atk*power/100*(100/(100+Math.max(0,armor)))*
    combatDamageFactor(m,branch,family,projectile)*(c.perfect?s.critDamage:1)));
  const flags={};
  if(family==="mace_2h"){
    applyEnemyControl(m,"stun",1);flags.stun=1;metric("stun_count");
  }
  if (family==="mace_1h" && !c.echo) {
    const prior=m.jobEffects?.get("def_down");
    const value=Math.max(15,jobEffect("def_down",m));
    const until=Math.max(time+4+2*(c.charge||0),prior?.until||0);
    (m.jobEffects??=new Map()).set("def_down",{value,until});
    flags.effects={def_down:{value,duration:until-time}};
    m.hammerMark=time+4+2*(c.charge||0);
  }
  if(!m.engaged){m.engaged=true;recordEncounter();}
  countFrostHit(c.frost);
  const strike={weapon:family,action:c.action??= {},launchX:c.launchX,face:c.face1,frost:c.frost,floorY:hit.floorY??c.floorY,point,dir,angle:0,projectile,motion:projectile?null:p.attackMotion,
    style:impactStyle(family,!projectile),role:"attack2",target:m,originX:m.x,originY:m.y,
    hammerPulse:family==="mace_1h",hammerLaunch:family==="mace_1h" && !c.echo ? true : undefined};
  // Sustained beam and spin ticks retain their target recoil and audio.
  if(channels[family] && c.hits>0)strike.localImpactOnly=true;
  if(c.cut!=null){
    strike.gale=strike.chain=c.cut+1;
    strike.role=c.cut===2?"attack2":"attack1";
  }
  if(family==="axe_1h" && projectile)strike.axeLeg=c.returning?2:1;
  if(strike.gale || strike.axeLeg){
    const labels=c.labels??=new Map();
    if(!labels.has(m))labels.set(m,[]);
    strike.cutLabels=labels.get(m);
    if(strike.axeLeg===2){
      strike.axeVolley=c.returnVolley??={count:0};
      strike.axeRow=strike.axeVolley.count++%2;
    }
  }
  if(family==="dagger"){
    strike.phantom=c.phantom;
    strike.shadow=c.shadow;
  }
  placeContactSpark(strike);
  harmMob(m,damage,!!c.perfect,null,strike,family,flags,projectile&&shotRanges[family]?"shot":family==="axe_1h"?"control":"melee");
  if(!strike.phantom && !strike.cutLabels && family!=="mace_2h")weaponArt(family,"hit",point[0],point[1],dir,.2,{face1:c.face1,face2:c.face2});
}
// Store the sampled attack lane, not the location of the first enemy hit.
// The marker stays in world space as the player moves into recovery.
function markWeaponReach(family,x,y,dir,reach,width,both=false) {
  const duration=.24;
  for(const side of both?[dir,-dir]:[dir])
    weaponArt(family,"reach",x+side*(reach+width),y,side,duration);
}
function breakHammerMark(m,strike){
  if(!(m.hammerMark>time) || strike.hammerPulse)return;
  m.hammerMark=0;
  const x=m.x,y=m.y-m.h*.5;
  weaponArt("mace_1h","strike",x,y,strike.dir,.25,{tx:x,ty:y,radius:32});
  markWeaponReach("mace_1h",x,y,strike.dir,32,6,true);
  for(const hit of weaponTargets(x-32,y,x+32,y,6,new Set(),surfaces[m.surface]?.[1]??m.y))
    weaponDamage({family:"mace_1h",dir:strike.dir,floorY:surfaces[m.surface]?.[1]??m.y,echo:true},hit,weaponPower.echo,true);
}
function sweepContacts(c,reach,width,both=false,offset=15) {
  const x=p.x,y=p.y-offset,dir=c.dir;
  const hits=techniqueContacts({touched:new Set(),floorY:attackFloor()},both?x-dir*reach:x,y,x+dir*reach,y,width);
  return (c.cut!=null ? hits.filter(({mob})=>(mob.x-x)*dir>=0) : hits).slice(0,8);
}
// The release input decides the charged area. Holding a key cannot reserve
// a target forever or lock a monster beyond the earned charge distance.
function captureChargedSweep(c) {
  if(c.locked || !chargeSeconds[c.family])return;
  const q=clamp((c.releaseAt??(time-c.start))/chargeSeconds[c.family],0,1);
  if(c.family==="sword_2h")c.locked=lockMelee(sweepContacts(c,chargedSlash(q),slashPadding));
  if(c.family==="mace_1h")c.locked=lockMelee(sweepContacts(c,48,6));
  if(c.family==="mace_2h")c.locked=lockMelee(sweepContacts(c,60+20*q,9,true,5));
}
function weaponSweep(c,reach,width,power,both=false) {
  const {family,dir}=c, x=p.x, y=p.y-15, tx=x+dir*reach;
  const hits=mergeMelee(c.locked,sweepContacts(c,reach,width,both),8);
  if(c.cut!=null){
    weaponArt(family,"gale",x,y,dir,c.cut===2?.21:.125,{tx:tx+dir*width,ty:y,cut:c.cut});
  }else if(family!=="axe_2h" && family!=="staff_2h"){
    const point=family==="mace_1h" && hits[0]?.point;
    weaponArt(family,"strike",x,y,dir,.2,{tx:point?point[0]:tx,ty:point?point[1]:y});
  }
  if(c.cut==null && !shotRanges[family])markWeaponReach(family,x,y,dir,reach,width,both);
  for(const hit of hits)weaponDamage(c,hit,power,family==="staff_2h");
}
const boltPadding=family=>family==="axe_1h"?8:3;
const chargedSlash=q=>55+50*q;
const slashPadding=9;
function throwWeaponBolt(c,range,speed,power){
  const {family,dir}=c;
  // Follow the active orbit crystal back down to the attack lane over the
  // first 42 units. The visible bolt and its swept collision share this path.
  const angle=c.angle;
  const x=angle==null?p.x:p.x+dir*23*Math.cos(angle);
  const lane=p.y-15, y=angle==null?lane:p.y-21+10*Math.sin(angle);
  const fx=weaponArt(family,"flight",x,y,dir,range/speed*(family==="axe_1h"?2:1)+.2,
    {face1:c.face1,face2:c.face2,travel:0});
  c.action??={};
  weaponBolts.push({...c,launchX:p.x,range,speed,power,fx,lane,floorY:attackFloor(),left:range-(x-p.x)*dir,touched:new Set()});
}
function fireOrbit(){
  if (!orbitArt || orbitArt.start+8<=time || equippedFamily()!=="staff_1h" ||
      orbitArt.item!==hero.gear.weapon)return;
  const angle=(reducedFlash.matches?0:time-orbitArt.start)*3.1+(orbitArt.shots++%3)*2*Math.PI/3;
  throwWeaponBolt({family:"staff_1h",dir:p.dir,angle},shotRanges.staff_1h,360,weaponPower.orbit);
}
function updateWeaponBolts(dt){
  for(let i=weaponBolts.length-1;i>=0;i--){
    const b=weaponBolts[i], {fx,family}=b, axe=family==="axe_1h";
    const x=fx.x,y=fx.y;
    if(b.returning){
      b.left=Math.hypot(p.x-x,p.y-15-y);
      b.dir=fx.dir=Math.sign(p.x-x)||b.dir;
    }
    const travel=Math.min(b.left,b.speed*dt);
    fx.x+=b.returning ? (p.x-x)*travel/(b.left||1) : b.dir*travel;
    if(b.angle!=null)fx.y+=(b.lane-y)*Math.min(1,travel/Math.max(1,42-fx.travel));
    fx.travel+=travel;
    if(b.returning)fx.y+=(p.y-15-y)*travel/(b.left||1);
    b.left-=travel;
    const hits=weaponTargets(x,y,fx.x,fx.y,boltPadding(family),b.touched,b.floorY);
    for(const hit of hits){
      b.touched.add(hit.mob);
      if(axe && b.returning && hit.mob.hp>0 && axePull(hit.mob,p.x,attackFloor(),2))
        weaponArt(family,"hook",hit.mob.x,hit.mob.y-14,b.dir,.19,{tx:p.x,ty:p.y-15});
      weaponDamage(b,hit,b.power,true);
      if(b.double && hit.mob.hp>0)weaponDamage(b,hit,b.power,true);
      if(!axe){b.left=0;break;}
    }
    if(hits.length){save();syncHUD();}
    if(b.left<=1e-8 && axe && !b.returning){
      b.touched.clear();b.returning=fx.returning=true;fx.duration=1.4;
    }else if(b.left<=1e-8 || time>=fx.start+fx.duration){
      fx.duration=0;weaponBolts.splice(i,1);
    }
  }
}
function releaseWeaponSkill(c,t){
  const {family,dir}=c;
  if (!payWeaponSkill(c)){endWeaponCast();return;}
  weaponReadyAt=time+weaponSkillDefs[family].cooldown;
  endWeaponCast(true);
  if(family==="sword_2h"){
    const q=c.charge;
    weaponSweep(c,chargedSlash(q),slashPadding,weaponPower.slashMin+(weaponPower.slashMax-weaponPower.slashMin)*q);
  }else if(family==="axe_1h")throwWeaponBolt(c,75+24*c.charge,310,weaponPower.flyingAxe);
  else if(family==="mace_1h")weaponSweep(c,48,6,weaponPower.hammer);
  else if(family==="mace_2h"){
    const radius=60+20*c.charge,width=9;
    p.contactHold=time+.092;
    gameAudio.weaponHit(family,"attack2",false,true);
    lastMonsterImpactSound=time;
    weaponArt(family,"strike",p.x,p.y,dir,.5,{radius});
    markWeaponReach(family,p.x,p.y-5,dir,radius,width,true);
    for(const hit of mergeMelee(c.locked,sweepContacts(c,radius,width,true,5),8))weaponDamage(c,hit,weaponPower.quake);
  }else if(family==="bow"){
    c.perfect=t>=.55-1e-8&&t<=.82;
    throwWeaponBolt(c,shotRanges.bow,540,weaponPower.snipe);
  }else if(family==="staff_1h"){
    orbitArt=weaponArt(family,"orbit",p.x,p.y-17,dir,8,{item:c.item,shots:0});
  }else if(family==="dice"){
    c.face1=talentRoll(1+Math.floor(Math.random()*6));c.face2=talentRoll(1+Math.floor(Math.random()*6));
    const sum=c.face1+c.face2;
    c.double=c.face1===c.face2 && sum!==12;
    if(sum===12)weaponReadyAt=time;
    stamp(c.face1+" + "+c.face2+(sum===12?" 大獎！":c.double?" 追擊！":""),p.x,p.y-50,"#ffdf7e");
    weaponArt(family,"strike",p.x,p.y-30,dir,.42,{face1:c.face1,face2:c.face2});
    const tier=sum>=9?2:sum>=6?1:0;
    const power=sum===12?weaponPower.jackpot:(c.double?weaponPower.doubles:weaponPower.dice)[tier];
    throwWeaponBolt(c,shotRanges.dice,305,power);
  }
  save();syncHUD();
}
// Hold the painted preparation, then use the contact pose on each damage tick.
// The animation clock is local to C. It never advances X/V's AGI timer.
const channels={
  axe_2h:{gap:.36,count:5,range:51,width:10,power:55,unit:"圈"},
  staff_2h:{gap:.4,count:6,range:shotRanges.staff_2h,width:7,power:35,growth:5,unit:"段"},
};
for(const [family,plan] of Object.entries(channels)){
  const power=plan.growth ? plan.power+"～"+(plan.power+plan.growth*(plan.count-1)) : plan.power;
  weaponSkillDefs[family].description+="每 "+plan.gap+" 秒一"+plan.unit+"，每"+plan.unit+" "+power+"%，最多 "+plan.count+" "+plan.unit+"。";
}
function channelWeapon(c,t,plan){
  const {family,dir}=c, beam=family==="staff_2h", spin=family==="axe_2h";
  const due=(c.hits+1)*plan.gap;
  if(c.hits && (c.released || c.hits===plan.count)){
    if(t>=due-plan.gap+.06)endWeaponCast(true);
    return;
  }
  if(t+1e-9>=due){
    if(!payWeaponSkill(c)){endWeaponCast();return;}
    if(!c.hits) weaponReadyAt=time+weaponSkillDefs[family].cooldown;
    else {
      startWeaponMotion(family,false,Infinity,c.hits%2);
      gameAudio.weaponAttack(family,"attack1");
    }
    p.at=p.attackMotion.duration*(1-p.attackMotion.release);
    if(!c.fx && (spin||beam))
      c.fx=weaponArt(family,spin?"spin":"beam",p.x,p.y-15,dir,plan.gap*plan.count,{radius:plan.range,period:plan.gap});
    weaponSweep(c,plan.range,plan.width,plan.power+(plan.growth||0)*c.hits,spin);
    c.hits++;
    if(spin)c.locked=lockMelee(sweepContacts(c,plan.range,plan.width,true));
    if(!c.free && hero.mp<weaponSkillDefs[family].mpCost)c.released=true;
    save();syncHUD();
  } else {
    const motion=p.attackMotion, until=due-t;
    const phase=c.hits && until>plan.gap*.46 ?
      motion.release+(1-motion.release)*(1-until/plan.gap)*1.65 :
      motion.release*(1-until/(c.hits?plan.gap*.46:plan.gap));
    p.at=motion.duration*(1-clamp(phase,0,.97));
  }
  if(c.fx)Object.assign(c.fx,{x:p.x,y:p.y-15,tx:p.x+dir*plan.range,ty:p.y-15});
}
function advanceWeaponCast(){
  const c=weaponCast,{family,dir}=c,t=time-c.start;
  if (hero.downed || p.stun>time || p.at<=0 || p.rope ||
      c.item!==hero.gear.weapon || family!==equippedFamily() ||
      (shotRanges[family] && lostFiringStance(c))) {
    endWeaponCast();return;
  }
  if(!down("weaponSkill"))c.released=true;
  if(family==="sword_1h")return advanceGale(c,t);
  if(family==="dagger")return advanceShadowPass(c,t);
  if(channels[family])return channelWeapon(c,t,channels[family]);
  const bow=family==="bow", hold=chargeSeconds[family];
  if(hold && c.released)captureChargedSweep(c);
  if(hold && c.charge==null && c.released)
    c.charge=clamp((c.releaseAt??t)/hold,0,1);
  const motion=p.attackMotion, prep=motion.duration*motion.release;
  p.at=motion.duration*(1-motion.release*clamp(t/prep,0,.94));
  if(c.fx) {
    const x=p.x+dir*13,y=p.y-16;
    const progress=c.charge??Math.min(1,t/(bow ? .55 : hold));
    Object.assign(c.fx,{x,y,tx:x+dir*70,ty:y,progress,
      perfect:bow && t>=.55-1e-8 && t<=.82});
  }
  if(!c.released && (hold || (bow && t<1.25)))return;
  if(family==="mace_2h"){
    if(!p.ground){
      if(c.jumped){
        const drop=clamp(p.vy/135,0,1);
        p.at=motion.duration*(1-motion.release*(.62+.37*drop));
      }
      return;
    }
    if(!c.jumped){
      c.jumped=true;
      c.fx.duration=0;
      p.floorY=p.y;
      p.vy=-134-26*c.charge;p.ground=false;p.jumpQueued=p.grace=p.wind=0;
      gameAudio.effect("jump-air.wav");
      return;
    }
  }
  if(t+1e-9>=prep)releaseWeaponSkill(c,t);
}
function tickWeaponSkills(dt){
  if(hero.downed){resetWeaponSkill(weaponReadyAt);return;}
  if(orbitArt){
    if(time>=orbitArt.start+8 || orbitArt.item!==hero.gear.weapon){
      orbitArt.duration=0;orbitArt=null;syncBuffBar();
    }else {orbitArt.x=p.x;orbitArt.y=p.y-17;orbitArt.dir=p.dir;}
  }
  const action=weaponCast || p.attackMotion;
  if(p.ground && action?.liftedByHit) action.liftedByHit=false;
  if(weaponCast)advanceWeaponCast();
  else updateWeaponMotion(dt);
  updateWeaponBolts(dt);
  for(let i=weaponArts.length-1;i>=0;i--)
    if(time>=weaponArts[i].start+weaponArts[i].duration)weaponArts.splice(i,1);
}
