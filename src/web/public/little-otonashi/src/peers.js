// Gameplay stays in world coordinates. Only the painted pose and the rescue state cross the connection.
const rescueItems = {small:"12bfb110-6489-4784-8537-f3f496759f8f",large:"c4794326-ced1-4efe-983d-17c14ee2f2f8"};
const aidNames = {small:"復活藥水（小）",large:"復活藥水（大）",spirit:"復活隊友"};
const spiritBadgeId = "job_spiritmaster_t2_v1";
hero.fieldCharacter ||= crypto.randomUUID();
hero.reviveEarned ||= Object.fromEntries(Object.entries(rescueItems).map(([k,id])=>[k,hero.bag[id]||0]));
const peers = new Map();
const pulseReceipts=new Map();
function receivePartyPulse(msg,cue,ts) {
  const pulse=partyPulses[cue.key];
  if(!pulse || baseBadgeId(msg.badge)!==pulse.badge ||
      !canUseJobWeapon(msg.badge,msg.sheet.split("-")[0]) || msg.down ||
      !Number.isSafeInteger(cue.id) || !Number.isFinite(cue.x) || !Number.isFinite(cue.y))return;
  // Initial poses are snapshots, not new casts. A repeated pose, or walking
  // into range after a cast, must never cause another heal.
  if(!peers.has(msg.key) || !partyState.members.some(m=>!m.self && m.key===msg.key && m.room===roomId))return;
  const token=msg.key+"/"+cue.key;
  const last=pulseReceipts.get(token);
  if(last && (cue.id<=last.id || ts<last.next))return;
  for(const [k,r] of pulseReceipts)if(r.next+12000<ts)pulseReceipts.delete(k);
  pulseReceipts.set(token,{id:cue.id,next:ts+skillPlans[cue.key][1]*1000-200});
  if(!ready || hero.downed || hero.hp<=0 || guildTrialActive() ||
    Math.hypot(cue.x-p.x,cue.y-p.y)>partyPulseRadius)return;
  const name=jobActionsByKey.get(cue.key).name;
  jobBuffs.set("team:"+cue.key,{value:pulse.value,until:time+pulse.seconds,
    skillKey:cue.key,skillName:"隊伍 · "+name});
  if(pulse.hpPct)restoreVital("hp",playerMaxHp*pulse.hpPct/100,playerMaxHp);
  if(pulse.mp)restoreVital("mp",pulse.mp,playerMaxMp);
  stamp(name,p.x,p.y-heroBodyHeight-10,"#a8ffdf");
  if(pulse.hpPct || pulse.mp)save();
  syncHUD();
}
let roomSocket, socketRoom, socketToken, peerRetry=0, poseDue=0, lastPose="", heartbeat=0, peerDelay=1000;
let rescueFlash=null, firstStateDeadline=0;
let huntRetryAt=0, huntRetryVisit="";
function recordHuntClose(code,reason,ackAt){
  // Keep only transport diagnostics in this tab. Never store tokens, names,
  // server-supplied text or visit IDs.
  try{
    const key="story-link:"+location.pathname;
    const recent=JSON.parse(sessionStorage.getItem(key)||"[]").slice(-7);
    const kind=["renew","pulse timeout","pulse expired","first frame","replaced","session changed","invalid","visit ended"].includes(reason)?reason:"other";
    recent.push({at:Date.now(),code,kind,ackAgeMs:ackAt==null?null:Math.round(performance.now()-ackAt)});
    sessionStorage.setItem(key,JSON.stringify(recent));
  }catch{}
}
function closePeers(retry=false) {
  const ws=roomSocket;
  const keep=retry && sharedWanted && sharedInstance && cloudExpedition?.visit===sharedInstance &&
    cloudExpedition.map===roomId && localHunt?.ticket.visit===sharedInstance && !localHunt.stopped;
  if(keep){
    if(!reconnectingVisit){fieldWaitSince=performance.now();clear();}
    reconnectingVisit=sharedInstance;
  }else if(sharedWanted){
    mobs=[];hostileShots=[];groundFlashes=[];resetSharedField();
  }
  challengeState=null;inspectDue=0;if(!keep)bossMeter.hidden=true;
  gameWindows.get("boss")?.render();
  pulseReceipts.clear();
  roomSocket=null; socketToken=""; peers.clear(); rescueFlash=null;
  clearTimeout(partyExpiry); partyState={members:[],invites:[],capacity:4};byId("partyBadge").textContent="";refreshPartyWindow();
  if (ws && ws.readyState<2) ws.close();
}
function posePacket() {
  let cel=frame(), sheet=sheetName(equippedFamily()), tilt=0, dx=0;
  if (p.at>0 && p.attackMotion) {
    const pose=attackDrawingPose();
    ({cel,sheet,tilt,dx}=pose);
  } else {
    tilt=runTilt(cel);
    if (playerTemplate()==="female") {
      if (p.rope) cel=femaleRopeWire;
      else if (tilt === runLean) {
        const step = femaleRunDrawing();
        cel = step >> 1;
        if (step & 1) tilt = runBetweenLean;
      } else if (walkCels.includes(cel)) cel=femaleWalkDrawing(p.walk)/2;
    }
  }
  const bag={};
  for (const [k,id] of Object.entries(rescueItems)) bag[k]=hero.bag[id]||0;
  return {x:Math.round(p.x*4)/4,y:Math.round(stairFootY()*4)/4,dir:p.dir,sheet,cel,dx,tilt,
    vitals:room.bossId==null?undefined:{hp:Math.max(0,Math.round(hero.hp)),maxHp:playerMaxHp,
      mp:Math.max(0,Math.round(hero.mp)),maxMp:playerMaxMp,
      skills:equippedSkills().filter(Boolean)
        .map(sk=>[sk.key,Math.max(0,Math.ceil((jobTimers.get(sk.key)||0)-time))])},
    talent:!hero.downed && typeof talentCombat!=="undefined" ? talentCombat.aura()||undefined : undefined,
    chant:chantPacket(),
    skillCue:p.skillCue && p.partyCue?.until>time && p.partyCue.room===roomId && p.partyCue.badge===hero.gear.job_eq
      ? p.partyCue : p.skillCue?.until>time ? p.skillCue : undefined, name:hero.name,aura:auraPacket(),down:!!hero.downed,badge:hero.gear.job_eq,earned:hero.reviveEarned,bag,frostStance:hero.frostStance};
}
function sendPose(ts) {
  if(cloudExpedition?.roster.length===1)return;
  if (!ready || awaitingFieldState() || roomSocket?.readyState!==WebSocket.OPEN) return;
  // Training maps listen for world cards without sharing any training actions.
  if(room.tutorial){
    if(ts>=heartbeat){roomSocket.send("{}");heartbeat=ts+60000;}
    return;
  }
  const raw=JSON.stringify(posePacket());
  if (raw!==lastPose || ts>=heartbeat) {
    roomSocket.send(raw); lastPose=raw; heartbeat=ts+1800;
  }
}
function peerPosition(peer,ts) {
  const mix=clamp((ts-peer.start)/80,0,1);
  return {x:peer.fromX+(peer.x-peer.fromX)*mix,y:peer.fromY+(peer.y-peer.fromY)*mix};
}
// Receipts survive room socket changes. Settlement can repeat our own WS receipt.
const lootNoticeIds=new Set(), lootNoticeQueue=[];
let lootNoticeTimer=0, lootNoticeBar;
function lootNoticeKind(item){
  if(item?.cardOf)return "lootCard";
  if(item?.type==="monster_material")
    return item.rarity===2?"lootRare":item.rarity===1?"lootUncommon":null;
}
function receiveLootNotice(msg){
  if(!msg?.id || lootNoticeIds.has(msg.id) || !Array.isArray(msg.items))return;
  lootNoticeIds.add(msg.id);
  if(lootNoticeIds.size>512)lootNoticeIds.delete(lootNoticeIds.values().next().value);
  const now=performance.now();
  for(const [id,n] of msg.items){
    const kind=lootNoticeKind(catalog.items[id]);
    if(!kind || !Number.isSafeInteger(n) || n<1 || (kind==="lootCard")!==(msg.scope==="world"))continue;
    let batch=lootNoticeQueue.find(b=>b.player===msg.player && b.map===msg.map && b.kind===kind &&
      now-b.start<500 && (b.items.has(id) || b.items.size<3));
    if(!batch){
      batch={player:msg.player,map:msg.map,kind,start:now,items:new Map()};
      lootNoticeQueue.push(batch);
    }
    batch.items.set(id,(batch.items.get(id)||0)+n);
  }
  if(!lootNoticeTimer && lootNoticeQueue.length)lootNoticeTimer=setTimeout(showLootNotice,90);
}
function showLootNotice(){
  lootNoticeTimer=0;
  if(lootNoticeBar)lootNoticeBar.hidden=true;
  if(!lootNoticeQueue.length)return;
  if(document.hidden){
    document.addEventListener("visibilitychange",showLootNotice,{once:true});
    return;
  }
  if(document.querySelector("main[inert], main[hidden], dialog[open]")){
    lootNoticeTimer=setTimeout(showLootNotice,300);
    return;
  }
  if(!lootNoticeBar){
    lootNoticeBar=document.createElement("aside");
    lootNoticeBar.id="loot-notice";
    lootNoticeBar.setAttribute("role","status");
    document.querySelector(".stage").append(lootNoticeBar);
  }
  const card=lootNoticeQueue.findIndex(b=>b.kind==="lootCard");
  const [{kind,player,items}]=lootNoticeQueue.splice(Math.max(0,card),1);
  const bar=lootNoticeBar;
  bar.dataset.kind=kind;
  bar.classList.toggle("calm",reducedFlash.matches);
  const label=document.createElement("b"),name=document.createElement("strong");
  label.textContent=kind==="lootCard"?"全服":kind==="lootRare"?"地圖 · 稀有":"地圖 · 少見";
  name.textContent=player;
  bar.replaceChildren(label,name,"打到了");
  for(const [id,n] of items){
    const item=catalog.items[id],icon=document.createElement("img"),slot=document.createElement("span");
    icon.alt="";
    icon.src=item.icon || "assets/world/hud-bag.webp";
    slot.append(icon,item.name+" ×"+n);
    bar.append(slot);
  }
  bar.hidden=false;
  gameAudio.chime(kind);
  lootNoticeTimer=setTimeout(showLootNotice,kind==="lootCard"?4100:2700);
}
function connectPeers(token) {
  firstStateDeadline=performance.now()+12000;
  socketRoom=roomId; socketToken=token;
  const url=new URL("/api/little-otonashi/rescue/live",location.href);
  url.protocol=location.protocol==="https:"?"wss:":"ws:";
  if(cloudExpedition && roomId===cloudExpedition.map)url.searchParams.set("visit",cloudExpedition.visit);
  url.searchParams.set("world","1");
  url.searchParams.set("inlineRewards","1");
  url.searchParams.set("character",hero.fieldCharacter); url.searchParams.set("room",roomId);
  const visit=url.searchParams.get("visit");
  const ws=roomSocket=new WebSocket(url,["otonashi-v2",token]);
  let joinedAt=null,ackAt=null;
  if(visit && visit!==huntRetryVisit){
    huntRetryVisit=visit;huntRetryAt=0;peerDelay=1000;
  }
  ws.onopen=()=>{if(ws!==roomSocket)return; lastPose=""; heartbeat=0; if(!visit)peerDelay=1000; sendPose(performance.now());};
  ws.onmessage=e=>{
    if(ws!==roomSocket)return;
    const msg=JSON.parse(e.data),ts=performance.now();
    if(msg.type==="lootNotice"){receiveLootNotice(msg);return;}
    if(visit && msg.visit===visit){
      if(msg.type==="expeditionJoin"){
        joinedAt=ts;
        firstStateDeadline=ts+12000;
      }
      if(msg.type==="expeditionAck"){
        if(joinedAt!==null){
          ackAt=ts;
          // A confirmed connection can be waiting for local log replay.
          // Bound the extra time so a stuck simulation still recovers.
          if(awaitingFieldState())firstStateDeadline=Math.min(joinedAt+30000,ts+12000);
        }
        return;
      }
    }
    if(handleVisitMessage(msg))return;
    if(["bossQueue","bossQueueEnd","bossTravel"].includes(msg.type)){challengeMessage(msg);return;}
    if(msg.type==="bossTimeout"){if(msg.room===roomId)exitTimedOutBoss();return;}
    if(msg.type==="huntBuffs"){
      if(roomId===socketRoom)updateHuntUI({buffs:msg.buffs});
      return;
    }
    if(msg.type==="huntClosed" && msg.room===roomId){
      if(!hero.downed){
        const back=lastFieldGate;
        enter(back?.room||"town",null,back);
      }
      notice(msg.message);return;
    }
    if(msg.type==="fieldDenied" && msg.room===roomId){
      if(cloudExpedition)return entryFailure(msg.message+"，請重新登入");
      if(!hero.downed && roomId!=="town")enter("town",roomId);
      notice(msg.message);return;
    }
    if(msg.type==="bossDenied") {
      if(roomId===msg.room && regions[roomId]?.bossId!=null) {
        const previous=roomId;
        if(!hero.downed)enter(regions[roomId].portals[0].to,previous);
        notice(msg.ready?bossWaitText(msg.ready,Date.now()):msg.message);
      }
      return;
    }
    if(msg.type==="partyState"){partyChange(msg);return;}
    if(msg.type==="partyNotice"){notice(msg.message);return;}
    if(msg.type==="fieldState" || msg.type==="fieldReward" || msg.type==="fieldHitRejected") { fieldFrame(msg); return; }
    if(!cloudExpedition && room.bossId==null)return;
    if(msg.type==="leave"){if(peers.delete(msg.key))refreshPartyWindow();return;}
    if(msg.type==="aid"){rescueFlash={...msg,start:ts}; if(hero.downed?.id===msg.target){
      showRescueStatus(msg.name+" 使用了"+aidNames[msg.method]); nextRescuePoll=0;
    }return;}
    if(msg.type!=="peer" || !Object.hasOwn(heldSheetVersions,msg.sheet))return;
    if(msg.down){if(peers.delete(msg.key))refreshPartyWindow();return;}
    const old=peers.get(msg.key),from=old?peerPosition(old,ts):msg;
    const cue=msg.skillCue;
    if (cue && cue.id!==old?.skillCue?.id && Object.hasOwn(skillPlans,cue.key)) {
      receivePartyPulse(msg,cue,ts);
      const sk={...jobActionsByKey.get(cue.key),key:cue.key,range:skillPlans[cue.key][3]||0};
      launchTechnique(sk,msg.sheet.split("-")[0],cue.x,cue.y,cue.tx,cue.ty,Math.sign(cue.tx-cue.x)||msg.dir,msg.x,true,msg.key);
    }
    peers.set(msg.key,{...msg,fromX:from.x,fromY:from.y,start:ts});
    if(!old || old.name!==msg.name)refreshPartyWindow();
  };
  ws.onclose=e=>{
    if(ws!==roomSocket)return;
    closePeers(e.code!==4001);
    const now=performance.now(),renewal=e.code===1000 && e.reason==="renew";
    if(visit)recordHuntClose(e.code,e.reason,ackAt);
    if(e.code===4001){peerRetry=Infinity;return;}
    if(visit && visit===cloudExpedition?.visit && visit===reconnectingVisit){
      // First loss on an established link retries on the next update.
      // Opening a socket alone is not evidence that a flapping link is stable.
      if(joinedAt!==null && now-joinedAt>=12000){peerDelay=1000;huntRetryAt=0;}
      if(joinedAt!==null && now>=huntRetryAt){
        huntRetryAt=now+12000;peerRetry=now;return;
      }
      peerRetry=now+peerDelay;
    }else{
      peerRetry=now+(renewal?0:peerDelay);
      if(renewal)return;
    }
    peerDelay=Math.min(peerDelay*2,10000);
  };
}
window.addEventListener("focus",()=>{ if (!roomSocket && peerRetry!==Infinity) peerRetry=0; });
window.addEventListener("online",()=>{
  if(cloudExpedition && !cloudHalted && !closingVisit && !roomSocket && peerRetry!==Infinity && roomId===cloudExpedition.map){
    peerRetry=0;
    syncRoomSocket(rescueToken(),performance.now());
  }
});
function syncRoomSocket(token,ts) {
  if(closingVisit)return;
  if(roomSocket && (socketRoom!==roomId || token!==socketToken ||
      (awaitingFieldState() && ts>=firstStateDeadline))) {
    const timedOut=socketRoom===roomId && token===socketToken;
    if(timedOut && cloudExpedition)recordHuntClose(0,"first frame",null);
    closePeers(timedOut);peerRetry=0;
  }
  if(cloudSession && !cloudExpedition && (acknowledged?.room!==roomId || acknowledged?.fieldCharacter!==hero.fieldCharacter))return;
  if(token && !roomSocket && ts>=peerRetry && (!cloudExpedition || navigator.onLine!==false)) {
    try {connectPeers(token);} catch {peerRetry=ts+10000;}
  }
}
function updatePeers(ts) {
  if(ts<poseDue)return; poseDue=ts+60;
  const token=rescueToken();
  syncRoomSocket(token,ts);
  // The room advances on a pulse. Queue our current feet first on the same socket.
  if(token)sendPose(ts);
  fieldConnection(token);
  if(!token)return;
  if(hero.pendingAid && !rescueHelping && ts>=aidRetry) recoverAid();
}
function drawPeers() {
  if (socketRoom!==roomId || (!cloudExpedition && room.bossId==null)) return;
  const ts=performance.now();
  for(const [key,peer] of peers) {
    if(ts-peer.start>12000){peers.delete(key);continue;}
    const pos=peerPosition(peer,ts),x=Math.round(pos.x-cam),y=Math.round(pos.y);
    if(x< -45 || x>view.width+45)continue;
    ctx.save();ctx.translate(x,y);ctx.scale(peer.dir,1);ctx.translate(peer.dx,0);
    drawPeerPose(peer, pos.y);ctx.restore();
    if(peer.chant && ts-peer.start<500)drawChantMeter(x,y-64*heroScale-5,peer.chant.key,peer.chant.tick/20,false);
    caption(peer.name,x,y+10,"#beedff",8);
  }
  if(rescueFlash && ts-rescueFlash.start<1100) {
    const a=rescueFlash, progress=(ts-a.start)/1100;
    ctx.save();ctx.globalAlpha=1-progress;
    for(let i=0;i<8;i++) {
      const t=(progress+i/8)%1;
      const x=a.x+(a.tx-a.x)*t-cam,y=a.y+(a.ty-a.y)*t-12-Math.sin(t*Math.PI)*14;
      rect(x,y,2,2,"#fff2ae");
    }
    caption(a.name+" · "+aidNames[a.method],a.tx-cam,a.ty-39-progress*6,"#ffe5a4",8);
    ctx.restore();
  }
}

for (const [method,id] of Object.entries(rescueItems)) {
  catalog.shop[id]=method==="small"?12000:30000;
  catalog.items[id].description="靠近隊友的十字架使用，回復其 "+catalog.items[id].effect.value+"% 最大 HP。";
}

