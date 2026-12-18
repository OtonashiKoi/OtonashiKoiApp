// Characters own their loadouts. In a shared field the room owns every monster.
let sharedWanted=false, sharedInstance="", sharedSeq=0, pulseDue=0, fieldWaitSince=0;
let huntRound="";
function chooseHuntCard(kind){
  if(!fieldCommand("huntChoice",{kind,round:huntRound}))notice("連線恢復後請再選一次");
}
const pendingStrikes=new Map(), comboLabels=new Map();
// A reconnect can replay a reward until its gold and token are saved together.
const pendingRewardReceipts = new Set();
function acknowledgeRewards() {
  if (!pendingRewardReceipts.size || roomSocket?.readyState !== WebSocket.OPEN) return;
  for (const token of pendingRewardReceipts) {
    if (!acknowledged?.fieldClaims?.includes(token)) continue;
    roomSocket.send(JSON.stringify({type:"received",token}));
    pendingRewardReceipts.delete(token);
  }
}
// Freeze input on a broken link without tearing down a live hunt. Only a
// fresh frame from the rejoined visit can release the frozen scene.
let reconnectingVisit="";
function awaitingFieldState() {
  return sharedWanted && (!sharedInstance || !!reconnectingVisit);
}
function resetSharedField() {
  reconnectingVisit="";
  for(const seq of pendingStrikes.keys()) discardPendingHit(seq);
  sharedInstance="";pulseDue=0;fieldWaitSince=performance.now();comboLabels.clear();
}
function usesSharedField(to,token) {
  return !!regions[to]?.zone && /^(?:\d{15,20}|guest_[a-f0-9]{32})(?::[2-9])?$/.test(tokenOwner(token));
}
function fieldConnection(token) {
  if(cloudExpedition){sendLocalInput();return;}
  acknowledgeRewards();
  const wanted=usesSharedField(roomId,token);
  if(wanted!==sharedWanted)enter(roomId);
  if(!sharedWanted || roomSocket?.readyState!==WebSocket.OPEN || socketRoom!==roomId)return;
  const now=performance.now();
  if(now>=pulseDue) {
    roomSocket.send(JSON.stringify({type:"pulse",bossPhases:1}));pulseDue=now+90;
  }
}
function fieldCommand(type,data) {
  if(!sharedWanted || awaitingFieldState() || socketRoom!==roomId || roomSocket?.readyState!==WebSocket.OPEN)return null;
  const seq=++sharedSeq;
  if(cloudExpedition)return sendLocalInput({...data,type,seq})?seq:null;
  roomSocket.send(JSON.stringify({...data,type,instance:sharedInstance,seq}));
  return seq;
}
function monsterEffects(m) {
  const out={};
  for(const k of ["stun","freeze","slow","weak","blind","charm","bleed","tear","burn","poison","ambushUntil","goblinUntil","curseUntil"])out[k]=m[k];
  return out;
}
function changedEffects(m,before) {
  const flags={};
  for(const [key,old] of Object.entries(before)) {
    const v=m[key];if(v===old || !v)continue;
    if(key==="bleed" || key==="tear" || key==="burn" || key==="poison")flags[key]={n:v.n,left:v.left};
    else if(key==="curseUntil")flags[key]={duration:v-time,value:m.curse};
    else if(key==="ambushUntil" || key==="goblinUntil")flags[key]={duration:v-time,value:key==="ambushUntil"?m.ambush:m.goblinWeak};
    else flags[key]=v-time;
  }
  return flags;
}
// The room advances before applying a hit, so the first reply still has the
// pre-hit position. Start the same short motion here, then aim at its server end.
function previewKnock(m,seq,damage,remaining,flags,weapon,chain=0,attackerX,gale=0,axeLeg,hammerLaunch,magic=false) {
  if(m.lord || !(damage>0 && remaining>0))return;
  const launch=hammerLaunch && m.type.id!==33 && damage<remaining;
  const heavy=launch || (!magic && heavyReaction(m.type,damage,gale,weapon)),profile=launch?hammerThrow:monsterBDProfile(weapon,heavy,chain,m,attackerX);
  const lethal=damage>=remaining;
  const pull=!lethal && axeLeg && axePull(m,p.x,attackFloor(),axeLeg);
  if(pull)m.recoil={seq,start:performance.now(),from:m.x,to:pull.to,duration:pull.duration*1000};
  if(!lethal && !heavy && ((m.bdHeavy && m.bdUntil>time) || (m.bdPreview?.heavy && m.bdPreview.until>time)))return;
  const dir=Math.sign(m.x-p.x)||p.dir;
  m.bdPreview={seq,heavy,until:time+(lethal?.45:profile.pose),dir:-dir,lethal,start:time};
  // Show pain on contact but never predict a kill, a loot roll or a change of phase.
  if(magic || lethal || pull)return;
  if(launch){
    m.recoil={seq,start:performance.now(),from:m.x,y0:m.y,
      to:clamp(m.x+dir*profile.speed*profile.push,6,room.width-6),duration:profile.push*1000};
    return;
  }
  if(m.type.id===33 || (!heavy && arenaBosses.has(m.type.id)) || enemyDisabled(m) || m.stunFall || flags?.stun || flags?.freeze)return;
  m.recoil={seq,start:performance.now(),from:m.x,
    to:clamp(m.x+dir*profile.speed*profile.push,6,room.width-6),duration:profile.push*1000};
}
function alignKnock(m,now) {
  if(m.type.id===33)return;
  const prior=m.recoil;
  if((enemyDisabled(m) && Math.abs(m.knockSpeed)!==hammerThrow.speed) || m.stunFall){
    m.recoil=null;
    return;
  }
  if(prior?.seq && pendingStrikes.has(prior.seq))return;
  if(!(m.knockTime>0 && m.knockSpeed)){
    m.recoil=null;
    return;
  }
  // Consecutive snapshots carry remaining knock time. Never add a second push.
  const to=clamp(m.toX+m.knockSpeed*m.knockTime,6,room.width-6);
  const remaining=prior && Math.sign(prior.to-prior.from)===Math.sign(m.knockSpeed)
    ? prior.start+prior.duration-now : Infinity;
  const duration=Math.max(32,Math.min(remaining,m.knockTime*1000));
  m.recoil={start:now,from:m.x,to,duration};
}
function sharedStrike(m,amount,critical,first,strike,weapon,flags,style,skill) {
  if(!m.shared || !sharedWanted || m.finale)return null;
  if(cloudExpedition && first)return null;
  const requested=Math.max(0,Math.round(amount));
  const basic=strike?.basic===true;
  const floorY=basic || skill || strike?.role ? (strike?.floorY ?? attackFloor()) : undefined;
  // A confirmed close contact carries its original floor. Room simulation
  // verifies both positions if the target has left that lane in the meantime.
  if(floorY!=null && !onAttackFloor(m,floorY) &&
      !(strike?.floorY!=null && (style==="melee" || style==="control" && skill)))return null;
  if(strike?.beat || strike?.axeLeg || strike?.shadow || strike?.hammerLaunch)sendPose(performance.now());
  const seq=fieldCommand("hit",{damageScale:2,hammerLaunch:strike?.hammerLaunch,axeLeg:strike?.axeLeg,beat:strike?.beat,floorY,gale:strike?.gale,id:m.serial,amount:requested,basic,critical,combo:first?.seq||null,weapon,style,flags,skill});
  if(!seq)return null;
  if(!requested || pendingStrikes.size>=256)return {seq};
  // The room owns HP, kill credit and rewards. Predict only visible feedback.
  let remaining=m.hp;
  let prior=m.localChain;
  for(const hit of pendingStrikes.values())if(hit.target===m){
    remaining-=hit.amount;
    if(hit.chain)prior={step:groundChainStep(prior,hit.at),at:hit.at};
  }
  const predicted=Math.max(0,Math.min(requested,remaining));
  const magic=spellImpact(weapon,style,skill);
  const chain=!magic && (basic || strike?.beat) && !first && predicted && groundChainTarget(m)
    ? meleeReaction(weapon,strike.beat)||groundChainStep(prior) : 0;
  if(chain)strike.chain=chain;
  if(predicted && !(first && strike?.chain))previewKnock(m,seq,requested,remaining,flags,weapon,strike?.gale||chain,style==="melee"?p.x:null,strike?.gale,strike?.axeLeg,strike?.hammerLaunch,magic);
  const parent=first?.label;
  const label=predicted && (!first || parent) ? showMobDamage(m,requested,critical,parent,strike) : null;
  if(label && strike && !first && m.impactBeat)m.impactBeat.seq=seq;
  pendingStrikes.set(seq,{target:m,chain,at:time,amount:predicted,damage:requested,label,parent,strike});
  return {seq,label};
}
function discardPendingHit(seq) {
  const hit=pendingStrikes.get(seq);
  if(!hit)return;
  pendingStrikes.delete(seq);
  if(hit.target.recoil?.seq===seq){
    const m=hit.target;
    if(m.recoil.y0!=null){m.fromX=m.x;m.fromY=m.y;m.motionStart=performance.now();}
    m.recoil=null;
  }
  if(hit.target.impactBeat?.seq===seq)hit.target.impactBeat=null;
  if(hit.target.bdPreview?.seq===seq)hit.target.bdPreview=null;
  if(!hit.label)return;
  if(hit.parent){
    delete hit.label.comboTotal;
    delete hit.label.revealAt;
  }else{
    hit.label.cancelled=true;
    floaters=floaters.filter(f=>f!==hit.label);
  }
}
function confirmedHit(m,event,first) {
  const hit=event.mine ? pendingStrikes.get(event.seq) : null;
  if(hit && event.chain && !event.combo)m.localChain={step:event.chain,at:hit.at};
  if(event.hp===0) {
    if(hit && event.amount>0)refundShadowKill(hit.strike);
    const preview=hit && m.bdPreview?.seq===event.seq ? m.bdPreview : null;
    const push=preview ? -preview.dir : event.mine ? Math.sign(m.x-p.x)||p.dir : -m.dir;
    const elapsed=preview?.until>time ? Math.min(.085,time-preview.start) : 0;
    markMonsterFall(m,event.damage??hit?.damage??event.amount,push,elapsed,event.weapon??hit?.strike?.weapon?.replace(/_bash$/,""),event.gale||event.chain||hit?.strike?.gale||hit?.chain,event.gale||hit?.strike?.gale,event.magic??hit?.strike?.magic);
  }
  if(hit)pendingStrikes.delete(event.seq);
  if(hit && m.bdPreview?.seq===event.seq){
    if(m.bdHeavy===m.bdPreview.heavy && m.bdUntil>time)m.bdUntil=m.bdPreview.until;
    m.bdPreview=null;
  }
  const shown=event.damage ?? hit?.damage ?? event.amount;
  const label=hit?.label;
  if(!label || label.cancelled || (event.combo && first!==hit.parent))
    return showMobDamage(m,shown,event.critical,first,hit?.strike);
  if(hit.parent){
    label.comboTotal=label.damage+shown;
  }else{
    if(label.comboTotal!==undefined)label.comboTotal+=shown-label.damage;
    label.damage=shown;
    label.critical=!!event.critical;
    label.text=(event.critical ? "✦ " : "")+shown;
  }
  return label;
}
function applyFieldReward(message) {
  const {token,id,typeId,x,y,xp,weapon} = message;
  const history = hero.fieldClaims ??= [];
  pendingRewardReceipts.add(token);
  if (history.includes(token)) return;
  history.push(token);
  if (history.length > 512) history.shift();
  for (const [key,variant] of Object.entries(message.variants || {})) {
    hero.variants[key] = variant;
    materialize(key,variant);
  }
  const origin = message.atPlayer ? p : {x,y};
  defeat({serial:id,type:catalog.monsters[typeId],x:origin.x,y:origin.y},
    weapon,xp,message.countKill!==false,message.drops,message.gold,message);
  if (message.bossReady && !message.atPlayer) notice("副本通關 · 30 分鐘後可再次挑戰");
}
// A room tick can be followed by many hit packets at the exact same simulation
// time. Keep one movement sample per tick and reconcile from the displayed pose.
function sampleFieldMotion(m,row,clock,now) {
  const dt=clock-m.motionClock;
  if(dt===0 && row.x===m.toX && row.y===m.toY)return;
  const vx=dt>0 && dt<=.36 ? (row.x-m.toX)/dt : 0;
  const limit=row.airTarget!=null ? (arenaBosses.has(row.type)?138:leapSpeed) : row.speed;
  m.travelX=Math.sign(vx)===row.dir && Math.abs(vx)<=limit+.01 ? vx : 0;
  m.motionClock=clock;
  m.motionStart=now;
  m.fromX=m.x;m.fromY=m.y;m.toX=row.x;m.toY=row.y;
}
function advanceFieldMotion(m,now) {
  const age=Math.max(0,(now-m.motionStart)/1000);
  // Cover a normal packet gap only. Never continue through a long disconnect.
  const dt=Math.min(.15,age);
  const blocked=m.cast || m.finale || m.releaseUntil>time || m.recoverUntil>time ||
    m.stagger>time || m.knockTime>0 || m.stunFall || enemyDisabled(m);
  let x=m.toX, y=m.toY;
  if(!blocked && m.travelX) {
    let dx=m.travelX*dt;
    if(m.airTarget!=null)dx=clamp(m.airTarget-x,Math.min(0,dx),Math.max(0,dx));
    // Do not predict past the room's stop point or substitute the local
    // player for another party member who is being chased.
    else if(m.chaseStopX!=null)dx=clamp(m.chaseStopX-x,Math.min(0,dx),Math.max(0,dx));
    if(!m.alert && m.airTarget==null)dx=clamp(dx,Math.min(0,m.lo-x),Math.max(0,m.hi-x));
    x=clamp(x+dx,6,room.width-6);
  }
  if(m.vy || m.airTarget!=null){
    y+=m.vy*dt+.5*fieldGravity*dt*dt;
    const landing=landingSurface(x,m.toY,y);
    if(landing!==null)y=surfaces[landing][1];
  }
  // Decay the correction, not the velocity. A repeated hit must not reapply
  // a pre-knockback offset when the room finishes the push.
  const residual=1-Math.min(1,age/.09);
  const recoil=m.recoil;
  if(recoil && now-recoil.start>Math.max(350,recoil.duration+95)) {
    m.recoil=null;
    m.fromX=m.x;m.fromY=m.y;m.motionStart=now;m.travelX=0;
    return;
  }
  m.x=recoil ? recoil.from+(recoil.to-recoil.from)*clamp((now-recoil.start)/recoil.duration,0,1)
    : x+(m.fromX-m.toX)*residual;
  m.y=y+(m.fromY-m.toY)*residual;
  if(recoil?.y0!=null && pendingStrikes.has(recoil.seq)){
    const t=clamp((now-recoil.start)*.001,0,.48);
    m.y=recoil.y0+Math.min(0,.5*fieldGravity*t*t-hammerThrow.rise*t);
  }
}
// On legacy tickets the frozen entry level determines combat stats. A worker snapshot
// previews the verified run without spending points or changing that loadout.
let visitProgress=null;
function visitDisplayProgress(){
  if(cloudExpedition?.summaryMode===1)return hero;
  return visitProgress && visitProgress.visit===cloudExpedition?.visit ? visitProgress : hero;
}
function clearVisitDisplay(){
  if(!visitProgress)return;
  // The settlement may already have materialized a permanent item at this ID.
  for(const [id,item] of visitProgress.tempItems)
    if(catalog.items[id]===item)delete catalog.items[id];
  visitProgress=null;
}
function previewVisitItem(state,id,variant){
  if(!variant || state.tempItems.has(id))return;
  materialize(id,variant);
  state.tempItems.set(id,catalog.items[id]);
}
function syncVisitBag(state,bag,variants){
  // Apply the change in picked totals only. Potion and arrow consumption
  // already happened separately and must never be undone on reconnect.
  for(const id of new Set([...Object.keys(state.bag),...Object.keys(bag)])){
    const delta=(bag[id]||0)-(state.bag[id]||0);
    if(!delta)continue;
    const n=(hero.bag[id]||0)+delta;
    if(n>0){
      if(variants[id]){
        previewVisitItem(state,id,variants[id]);
        hero.variants[id]=variants[id];
      }
      hero.bag[id]=n;
    }else{
      delete hero.bag[id];
      if(state.tempItems.has(id))delete hero.variants[id];
    }
  }
  state.bag=bag;
}
function interpolateVisitDrops(now){
  for(const l of loot){
    const m=l.motion;
    if(!m)continue;
    const t=clamp((now-m.start)/100,0,1);
    l.x=m.fromX+(m.x-m.fromX)*t;
    l.y=m.fromY+(m.y-m.fromY)*t;
    if(t===1)l.motion=null;
  }
}
function syncVisitLoot(frame,resumed,now){
  if(!visitProgress || visitProgress.visit!==cloudExpedition.visit){
    clearVisitDisplay();
    hero.bag={...hero.bag};
    hero.variants={...hero.variants};
    visitProgress={visit:cloudExpedition.visit,tick:-1,xp:0,level:hero.level,exp:hero.exp,
      bag:{},tempItems:new Map()};
  }
  const state=visitProgress;
  if(!resumed && frame.tick<=state.tick)return;
  state.tick=frame.tick;
  const hadLoot=loot.length>0;
  interpolateVisitDrops(now);
  const previous=new Map(loot.map(l=>[l.key,l]));
  const fresh=[];
  loot=frame.ground.map(item=>{
    const old=previous.get(item.key);
    previewVisitItem(state,item.id,item.variant);
    if(!old && !resumed)fresh.push(item);
    const l={...item,rare:old?.rare??!!rareFind(catalog.items[item.id])};
    if(old && !resumed && (old.x!==item.x || old.y!==item.y)){
      l.motion={start:now,fromX:old.x,fromY:old.y,x:item.x,y:item.y};
      l.x=old.x;l.y=old.y;
    }
    return l;
  });
  if(fresh.length){
    gameAudio.effect("drop");
    if(!fresh.some(l=>lootNoticeKind(catalog.items[l.id])) &&
      fresh.some(l=>rareFind(catalog.items[l.id])))gameAudio.chime("rare");
  }
  if(frame.bag)syncVisitBag(state,frame.bag,frame.variants||{});
  if(!resumed && frame.picked.length)animatePickup(frame.picked);
  const gained=frame.xp-state.xp;
  if(gained){
    const oldLevel=state.level;
    state.xp=frame.xp;
    state.level=hero.level;
    state.exp=hero.exp+frame.xp;
    while(state.level<characterCap && state.exp>=catalog.levels[state.level-1]){
      state.exp-=catalog.levels[state.level-1];
      state.level++;
    }
    if(state.level>=characterCap)state.exp=0;
    if(!resumed && gained>0){
      stamp({experience:gained});
      if(state.level>oldLevel){
        notice("升到 Lv."+state.level+"！");
        journeyLevelUp();
        spark(p.x,p.y-28,"#ffdc71",24);
      }
    }
  }
  if(gained || frame.bag || hadLoot!==!!loot.length)syncHUD();
}
function fieldFrame(message) {
  if(message.room!==roomId || (!sharedWanted && message.type!=="fieldReward"))return;
  if(message.type==="fieldHitRejected"){
    if(message.instance===sharedInstance)discardPendingHit(message.seq);
    return;
  }
  if(message.type==="fieldReward") {
    if(cloudExpedition?.summaryMode!==1)applyFieldReward(message);
    return;
  }
  if(reconnectingVisit){
    if(message.instance!==reconnectingVisit || cloudExpedition?.visit!==reconnectingVisit)return;
    // The old socket may have closed with one last worker frame in flight.
    if(localHunt?.socket===roomSocket && expeditionConnected(cloudExpedition))reconnectingVisit="";
  }
  if(message.instance!==sharedInstance){resetSharedField();mobs=[];hostileShots=[];sharedInstance=message.instance;}
  const existing=new Map(mobs.map(m=>[m.serial,m]));
  const now=performance.now();
  const next=message.mobs.map(row=>{
    const type=huntMonsterType(catalog.monsters[row.type],row),old=existing.get(row.serial);
    const m=old||{shared:true,type,x:row.x,y:row.y};
    if(old && m.motionClock!==message.time)advanceFieldMotion(m,now);
    const x=m.x,y=m.y,stamp=m.poseHold,priorCast=m.cast;
    sampleFieldMotion(m,row,message.time,now);
    // Anchor each room reaction once. Repeated snapshots must not restart a hit.
    const bdUntil=row.bdUntil>message.time
      ? (m.bdClock===row.bdUntil ? m.bdUntil : time+row.bdUntil-message.time) : 0;
    Object.assign(m,row,{type,shared:true,sampled:now,x,y,poseHold:stamp,bdUntil,bdClock:row.bdUntil});
    if(m.bdPreview && (m.bdPreview.until<=time || (row.bdHeavy && bdUntil>time && !m.bdPreview.heavy && !m.bdPreview.lethal)))m.bdPreview=null;
    m.finale=row.finale?{...row.finale,sampleLeft:row.finale.left}:null;
    if(m.finale){m.bdPreview=null;m.recoil=null;m.poseHold=0;}
    if(m.cast) {
      const c=m.cast;
      c.sampleLeft=c.left;
      if(!m.lord && c.art && c.art===priorCast?.art && c.left>castLockTime) {
        c.aim={from:priorCast.x,to:c.x};
      }
    }
    if(type.fieldArt)imagesByKey[type.fieldArt]??=imageAt(type.fieldArt);
    for(const key of ["primaryControlUntil","stun","freeze","slow","stagger","releaseUntil","recoverUntil","weak","blind","charm","ambushUntil","goblinUntil","curseUntil"])
      m[key]=row[key]>message.time?time+(row[key]-message.time):0;
    m.bleed=row.bleed;m.tear=row.tear;m.burn=row.burn;m.poison=row.poison;
    m.melee=null; // Ignore stale strike poses from a room crossing the release.
    if(row.effects)m.jobEffects=new Map(Object.entries(row.effects).map(([k,e])=>[k,{...e,until:time+e.until-message.time}]));
    existing.set(m.serial,m);return m;
  });
  if(cloudExpedition && message.verifiedPose)talentCombat.receive(message.talent??null);
  for(const event of message.events||[]) {
    if(event.kind==="talentGuard"){
      stamp(event.label,p.x,p.y-48,"#a6f8ed");continue;
    }
    if(event.kind==="talentCleanse"){
      if(p.stun>time)p.stun=0;else if(p.bleed?.left)p.bleed=null;else p.slow=0;
      continue;
    }
    if(event.kind==="bleed"){stamp("−"+event.loss,p.x,p.y-43,"#ff726b");continue;}
    if(event.kind==="rejected"){discardPendingHit(event.seq);continue;}
    if(event.kind==="contact" && cloudExpedition && event.loss){
      if(!hero.downed){
        gameAudio.effect("hit/monster",.7);p.safe=2;p.hitTime=.23;p.hurtProtection=true;
        if(!event.steady){p.vy=-90;p.ground=false;p.recoil=event.dir*75;}impact(p.x,p.y-25,"player",event.dir);
        stamp("−"+event.loss,p.x,p.y-48,"#ffb0ae");applyEnemyAilment(event.attack,event.loss);
      }
      continue;
    }
    const m=existing.get(event.id);
    if(event.kind==="contact" && m && !hero.downed) contact(m,event.mult,event.dir,event.attack);
    if(event.kind!=="damage" || !m)continue;
    const first=event.combo?comboLabels.get(event.comboKey):null;
    if(event.crashDir)hammerCrashFx(m,event.crashDir);
    const label=confirmedHit(m,event,first);
    if(event.mine)metric("damage_total",event.amount);
    if(!event.combo && event.labelKey)comboLabels.set(event.labelKey,label);
    if(comboLabels.size>64)comboLabels.delete(comboLabels.keys().next().value);
  }
  for(const m of next)if(m.recoil || m.knockTime>0)alignKnock(m,now);
  mobs=next;
  if(cloudExpedition && message.verifiedPose && !hero.downed) {
    const v=message.verifiedPose,changed=hero.hp!==v.hp||hero.mp!==v.mp;
    if(message.resumed && v.active && (Math.abs(p.x-v.x)>48 || Math.abs(p.y-v.y)>32)){
      Object.assign(p,{x:v.x,y:v.y,dir:v.dir,ground:false,vy:0,vx:0,rope:null});
      cam=cameraFor(p.x-view.width*.39);
      sendLocalInput();
    }
    hero.hp=v.hp;hero.mp=v.mp;
    if(!hero.hp)fallPlayer();
    else if(changed)syncHUD();
  }
  if(cloudExpedition && message.aid)updateVisitAid(message);
  // Summary rewards arrive separately from combat frames.
  if(cloudExpedition?.summaryMode!==1){
    if(cloudExpedition && message.visitLoot)syncVisitLoot(message.visitLoot,message.resumed,now);
    else for (const reward of message.rewards || []) applyFieldReward(reward);
  }
  huntRound=message.hunt?.round||"";
  updateHuntUI(message.hunt||null);
  syncBossMeter();syncEncounterClock(message);
  const previous=new Map(hostileShots.filter(s=>s.id).map(s=>[s.id,s]));
  hostileShots=message.shots.map(s=>{
    const old=previous.get(s.id);
    return {...s,owner:existing.get(s.owner),sampled:now,baseWait:s.wait||0,baseX:s.x,baseY:s.y,baseLife:s.life,
      correctionX:old ? old.x-s.x : 0,correctionY:old ? old.y-s.y : 0};
  }).filter(s=>s.owner);
  groundFlashes=message.waves.map(w=>({...w,sampled:now,baseWait:w.wait||0,baseLife:w.life}));
}
function interpolateField() {
  const now=performance.now();
  for(const s of hostileShots)if(s.sampled!=null) {
    const elapsed=clamp((now-s.sampled)/1000,0,.14),dt=Math.max(0,elapsed-s.baseWait);
    const residual=1-Math.min(1,elapsed/.09);
    s.wait=Math.max(0,s.baseWait-elapsed);
    s.x=s.baseX+s.vx*dt+s.correctionX*residual;
    s.y=s.baseY+s.vy*dt+s.correctionY*residual;
    if(s.bounce>0 && s.y>groundY)s.y=groundY-(s.y-groundY)*.77;
    s.life=Math.max(0,s.baseLife-dt);
  }
  for(const w of groundFlashes)if(w.sampled!=null){
    const elapsed=(now-w.sampled)/1000;
    w.wait=Math.max(0,w.baseWait-elapsed);
    w.life=Math.max(0,w.baseLife-Math.max(0,elapsed-w.baseWait));
  }
  for(const m of mobs)if(m.shared) {
    const t=clamp((now-m.sampled)/90,0,1);
    if(m.finale)m.finale.left=Math.max(0,m.finale.sampleLeft-clamp((now-m.sampled)/1000,0,.16));
    if(m.cast) {
      const c=m.cast;
      c.left=Math.max(0,c.sampleLeft-(now-m.sampled)/1000);
      if(c.aim)c.x=c.aim.from+(c.aim.to-c.aim.from)*(c.left<=castLockTime ? 1 : t);
    }
    advanceFieldMotion(m,now);
  }
}
