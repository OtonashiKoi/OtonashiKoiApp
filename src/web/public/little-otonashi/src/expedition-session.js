// The entry snapshot is immutable. Ordinary autosaves resume after the
// server has returned the new character and its receipt together.
let closingVisit=false,visitError=false;
// A browser may have been closed during settlement or the reconnect window.
// Only replace the pointer after this character's authoritative visit is known.
function rememberVisit(ticket){
  if(typeof characterOwner==="undefined" || !characterOwner)return;
  const key="story-hunt:"+characterOwner;
  try{
    const old=JSON.parse(localStorage.getItem(key)||"null");
    if(old?.visit && old.visit!==ticket?.visit){releaseSummary(old);clearLocalHuntCache(old).catch(()=>{});}
    if(ticket)localStorage.setItem(key,JSON.stringify({visit:ticket.visit,index:ticket.index}));
    else localStorage.removeItem(key);
  }catch{} // The pointer is optional. IndexedDB holds the actual run.
}
rememberVisit(cloudExpedition);
function visitLock(active){
  accountBusy=active;document.querySelector("main").inert=active||cloudHalted;
  if(active){clearTimeout(saveTimer);saveTimer=0;clear();}
  else if(!cloudHalted && !cloudExpedition && pendingSnapshot)flushCloud().catch(reportSave);
}
async function beginLocalVisit(map,visit){
  if(!cloudSession || cloudHalted || cloudExpedition || !inTownHub() || !expeditionMaps.includes(map))return;
  if(accountBusy || changingSession){
    if(visit)setTimeout(()=>beginLocalVisit(map,visit),300);
    return;
  }
  if(guildTrialActive())return notice("請先結束試用");
  visitLock(true);
  try{
    save();await flushCloud();
    const base=acknowledged;
    const result=await mutation({op:"save",expedition:{map,visit,summaryMode:1},hero:{...base,room:map}});
    if(!result.expedition) return entryFailure("地圖服務更新中，請重新登入");
    cloudExpedition=result.expedition;rememberVisit(cloudExpedition);visitError=false;
    pendingSnapshot=null;acknowledged={...base,room:map};
    for(const key of [...gameWindows.keys()])closeWindow(key);
    closePeers();peerRetry=0;
    if(cloudExpedition.summaryMode===1)newSummary(cloudExpedition).ready=true;
    enter(map,roomId,{room:map,x:72,y:groundY});
  }catch(e){if(cloudExpedition)entryFailure(e.message);else notice(e.message);}
  finally{visitLock(false);}
}
function onLocalHuntFailure(message){
  visitError=true;
  if(confirm(message+(cloudExpedition?.summaryMode?"。要用最後同步的進度回城嗎？":"。要放棄本場獎勵並回城嗎？")))settleLocalVisit(true);
  else entryFailure(message);
}
function handleVisitMessage(msg){
  if(!["expeditionJoin","expeditionForfeit","expeditionLeave","expeditionAway","expeditionBack","hostChanged","relay"].includes(msg.type))return false;
  const t=cloudExpedition;
  if(!t || msg.visit!==t.visit || t.map!==roomId)return true;
  if(closingVisit){
    if(msg.type==="expeditionJoin" && localHunt)observeHuntSocket(localHunt);
    if(msg.type==="expeditionForfeit")clearLocalHuntCache(t).catch(()=>{});
    return true;
  }
  if(msg.type==="expeditionForfeit"){
    releaseSummary(t);cancelLocalHunt();clearLocalHuntCache(t).catch(()=>{});entryFailure(msg.message);return true;
  }
  if(msg.type==="expeditionJoin"){
    const changed=t.leaderIndex!==msg.leaderIndex;
    cloudExpedition=msg;
    if(msg.summaryMode===1)attachSummary(msg);
    if(!startLocalHunt(msg))onLocalHuntFailure("無法啟動狩獵");
    else if(changed && msg.leaderIndex!==msg.index)notice("已以隊員身分回到狩獵");
    return true;
  }
  if(msg.type==="hostChanged"){
    t.leaderIndex=msg.leaderIndex;
    notice(t.index===t.leaderIndex?"你已接任隊長":"隊長已交接");
  }
  relayLocalHunt(msg);return true;
}
// Room credentials renew every five minutes. Keep the frozen upload in place
// across renewal, without resuming the battle or extending reconnect grace.
async function awaitExitLink(t){
  const until=performance.now()+12000;
  while(!expeditionConnected(t)){
    const now=performance.now();
    if(now>=until || cloudHalted || peerRetry===Infinity)throw Error("請等連線恢復後再結算");
    if(!roomSocket && now>=peerRetry)connectPeers(rescueToken());
    await new Promise(resolve=>setTimeout(resolve,150));
  }
}
async function verifyLocalVisit(t){
  if(t.summaryMode===1)return settleSummary(t);
  for(let pass=0;;pass++){
    let ticks;
    try{
      huntProgress(0);
      for await(const part of localHuntSegments()){
        ticks=part.ticks;
        const data={op:"expeditionPart",visit:t.visit,rev:cloudRevision,...part,restart:part.start===0};
        for(let n=0;;n++){
          try{
            await awaitExitLink(t);
            const reply=await cloudRpc(data);
            if(reply.end!==part.end)throw Error("分段驗證未完成");
            break;
          }catch(e){
            if(n>=2 || e.status<500 && (e.status!==422 || expeditionConnected(t)))throw e;
            await new Promise(resolve=>setTimeout(resolve,400*(n+1)));
          }
        }
        huntProgress(ticks?Math.floor(98*part.end/ticks):98);
      }
      await awaitExitLink(t);
      return await mutation({op:"settleExpedition",visit:t.visit,segmented:true,ticks});
    }catch(e){
      // A cold exit verifier has no reusable state. Re-send the frozen run.
      if(pass || e.status!==422)throw e;
    }
  }
}
function queueFirstReturn(host){
  if(!host.ticket.firstClear || host.returnQueued)return;
  host.returnQueued=true;
  const attempt=async()=>{
    if(localHunt!==host || cloudExpedition?.visit!==host.ticket.visit || cloudHalted || visitError)return;
    if(!closingVisit && !accountBusy && expeditionConnected(cloudExpedition)){
      await settleLocalVisit();
    }
    // Retry using the same settlement flow after a temporary link failure.
    if(localHunt===host)setTimeout(attempt,2000);
  };
  setTimeout(attempt,0);
}
async function settleLocalVisit(forfeit=false){
  const t=cloudExpedition;
  if(!t || closingVisit || accountBusy || cloudHalted)return;
  if(!forfeit && !expeditionConnected(t))return notice("請等連線恢復後再結算");
  if(!forfeit&&!localHunt?.returnQueued&&t.summaryMode===1&&hero.downed&&loot.length&&!confirm("地上還有未撿取的物品，確定回城嗎？"))return;
  visitLock(true);closingVisit=true;
  try{
    const result=forfeit?await mutation({op:"settleExpedition",visit:t.visit,forfeit:true}):await verifyLocalVisit(t);
    releaseSummary(t);cancelLocalHunt();clearLocalHuntCache(t).catch(()=>{});closePeers();peerRetry=0;
    cloudInitial=result.hero;acknowledged=result.hero;pendingSnapshot=null;
    hero=Object.assign(loadHero(),entryCharacter);
    for(const [id,variant] of Object.entries(hero.variants))materialize(id,variant);
    cloudExpedition=null;accountView=null;visitError=false;
    showRescueStatus();
    enter("town",t.map,{room:"town",x:240,y:groundY});
    if(result.summary?.forfeit)notice("已放棄本場獎勵");
    else {
      showHuntSummary(result.summary,t.map);
      for(const msg of result.summary?.notices || [])receiveLootNotice(msg);
    }
  }catch(e){
    if(!cloudExpedition)return entryFailure("結算已完成，請重新登入讀取進度");
    if(!cloudHalted && !forfeit && (e.status===400||visitError)){
      setTimeout(()=>onLocalHuntFailure(e.message),0);
    }else if(!cloudHalted)notice(e.message+" · 請重試回城");
  }finally{huntProgress(null);closingVisit=false;visitLock(false);}
}
// Reconnect even while requestAnimationFrame is suspended in a background tab.
setInterval(()=>{
  if(cloudExpedition && !closingVisit && !cloudHalted && !roomSocket && roomId===cloudExpedition.map)
    syncRoomSocket(rescueToken(),performance.now());
},1500);
