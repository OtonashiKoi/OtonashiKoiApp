// The same visit may be announced by the entry RPC and during socket renewal.
// No credential, party socket or player save is handed to the simulation worker.
const expeditionThreadURL = new URL("expedition-thread.js?v=41094f501a59",document.currentScript.src);
let localHunt = null;
// Load the module graph in town. The worker does not open IndexedDB or
// start the simulation until the server-issued ticket arrives.
let spareHuntWorker=null;
function newHuntWorker(){
  return new Worker(expeditionThreadURL,{type:"module",name:"Otonashi Story"});
}
function prepareHuntWorker(){
  if(localHunt || spareHuntWorker || typeof Worker==="undefined")return;
  try{
    const w=spareHuntWorker=newHuntWorker();
    w.onerror=()=>{
      if(spareHuntWorker===w){spareHuntWorker=null;w.terminate();}
    };
  }catch{/* Retry on departure with the normal failure message. */}
}
function takeExpeditionWorker(){
  const w=spareHuntWorker || newHuntWorker();
  spareHuntWorker=null;
  return w;
}

function expeditionConnected(ticket) {
  return socketRoom===ticket.map && roomSocket?.readyState===WebSocket.OPEN;
}
// A closing connection must pause the clock before an old leader can
// accumulate steps outside the team's history. Renewal binds a new socket.
function observeHuntSocket(host) {
  if (!expeditionConnected(host.ticket) || host.socket===roomSocket) return;
  const socket=host.socket=roomSocket;
  socket.addEventListener?.("close",()=>{
    if (localHunt===host && host.socket===socket && !host.stopped) {
      host.socket=null;
      host.worker.postMessage({kind:"link",online:false});
    }
  },{once:true});
}
function startLocalHunt(ticket) {
  if (!ticket?.visit || !Array.isArray(ticket.roster) || !ticket.roster[ticket.index]) return false;
  if (localHunt?.ticket.visit === ticket.visit) {
    observeHuntSocket(localHunt);
    localHunt.ticket.leaderIndex=ticket.leaderIndex??localHunt.ticket.leaderIndex;
    if (!localHunt.stopped) localHunt.worker.postMessage({kind:"sync",leader:ticket.leaderIndex,present:ticket.present,online:expeditionConnected(ticket)});
    return true;
  }
  cancelLocalHunt();
  let worker;
  try {
    worker=takeExpeditionWorker();
  } catch {
    notice("無法啟動狩獵，請回城後再試");
    return false;
  }
  const host=localHunt={worker,ticket,stopped:false,waiting:new Map(),serial:0};
  observeHuntSocket(host);
  function fail() {
    if (localHunt!==host || host.failed) return;
    host.failed=host.stopped=true;
    worker.terminate();
    for (const request of host.waiting.values()) request.reject(Error("無法讀取狩獵紀錄"));
    host.waiting.clear();
    const message="無法讀取狩獵紀錄，請重新登入恢復";
    if (typeof onLocalHuntFailure==="function") onLocalHuntFailure(message);
    else notice(message);
  }
  worker.onerror=worker.onmessageerror=fail;
  worker.onmessage=({data:m})=>{
    if (localHunt!==host) return;
    if (m.kind==="snapshot") {
      host.waiting.get(m.id)?.resolve(m);
      host.waiting.delete(m.id);
      return;
    }
    if (m.kind==="error") return fail();
    if (m.kind==="pulse") {
      const online=expeditionConnected(ticket) && roomSocket===host.socket;
      if (online) roomSocket.send(JSON.stringify({type:"expeditionPulse",visit:ticket.visit}));
      worker.postMessage({kind:"link",online});
      return;
    }
    if (m.kind==="wire") {
      if (ticket.roster.length>1 && socketRoom===ticket.map && roomSocket?.readyState===WebSocket.OPEN)
        roomSocket.send(JSON.stringify({type:"relay",visit:ticket.visit,data:m.data}));
      return;
    }
    if (roomId!==ticket.map) return;
    if (m.kind==="frame"){
      fieldFrame(m.packet);
      if(m.packet.huntDelta)summaryFrame(m.packet.huntDelta);
      if(m.packet.hunt?.phase==="return")queueFirstReturn(host);
      const drops=m.packet.visitLoot;
      if(drops && !m.packet.resumed && drops.picked.some(v=>lootNoticeKind(catalog.items[v.id]))){
        host.noticeTarget=drops.tick;
        if(!host.notifying)verifyPickedLoot(host);
      }
    }
    if (m.kind==="notice")notice(m.message);
  };
  worker.postMessage({kind:"start",ticket,online:expeditionConnected(ticket)});
  sendLocalInput();
  return true;
}
function sendLocalInput(hit=null) {
  const host=localHunt;
  if (!host || host.stopped || host.ticket.map!==roomId) return false;
  const input={x:Math.round(p.x*10)/10,y:Math.round(p.y*10)/10,dir:p.dir,down:!!hero.downed};
  const key=[input.x,input.y,input.dir,+input.down].join("/");
  if (!hit && key===host.last) return true;
  host.last=key;
  if (hit) {
    const {amount,critical,flags,instance,...command}=hit;
    input.hits=[command];
  }
  host.worker.postMessage({kind:"input",input});
  return true;
}
function relayLocalHunt(msg) {
  const host=localHunt;
  if (!host || host.stopped || msg.visit!==host.ticket.visit) return;
  if (msg.type==="hostChanged") {
    host.ticket.leaderIndex=msg.leaderIndex;
    host.worker.postMessage({kind:"sync",leader:msg.leaderIndex,online:true});
    if (typeof gameWindows!=="undefined") gameWindows.get("map")?.render();
  }
  else if (["expeditionLeave","expeditionAway","expeditionBack"].includes(msg.type))
    host.worker.postMessage({kind:"presence",action:msg.type,index:msg.index});
  else if (msg.type==="relay") host.worker.postMessage({kind:"relay",from:msg.from,data:msg.data});
}
function snapshotLocalHunt(stop,start) {
  const host=localHunt;
  if (!host || host.failed) return Promise.reject(Error("狩獵紀錄尚未就緒"));
  if (stop) host.stopped=true;
  return new Promise((resolve,reject)=>{
    const id=++host.serial;
    const timeout=setTimeout(()=>{
      host.waiting.delete(id);
      reject(Error("讀取狩獵紀錄逾時，請重試"));
    },15000);
    host.waiting.set(id,{
      resolve({ticks,log,end}){clearTimeout(timeout);resolve(start===undefined?{ticks,log}:{start,end,ticks,log})},
      reject(e){clearTimeout(timeout);reject(e)},
    });
    host.worker.postMessage({kind:"snapshot",stop,id,start});
  });
}
function readLocalHunt(){return snapshotLocalHunt(false)}
function stopLocalHunt(){return snapshotLocalHunt(true)}
function cancelLocalHunt() {
  const host=localHunt;
  if (!host) return;
  localHunt=null;
  for (const req of host.waiting.values()) req.reject(Error("已離開狩獵地圖"));
  host.worker.terminate();
}

// Pause only once. Each pull materializes one receipt page, and a retry
// starts at exactly the same frozen prefix without consuming the local log.
async function* localHuntSegments(){
  const host=localHunt;
  let cursor=0;
  do{
    if(host!==localHunt)throw Error("狩獵場次已變更");
    const part=await snapshotLocalHunt(true,cursor);
    yield part;
    cursor=part.end;
    if(cursor===part.ticks)break;
  }while(true);
}
async function clearLocalHuntCache(ticket){
  if(!ticket?.visit || !Number.isInteger(ticket.index))return;
  const key=ticket.visit+":"+ticket.index;
  const db=await new Promise((resolve,reject)=>{
    const q=indexedDB.open("otonashi-story-hunts",1);
    q.onupgradeneeded=()=>q.result.createObjectStore("blocks");
    q.onsuccess=()=>resolve(q.result);
    q.onerror=q.onblocked=()=>reject(Error("無法開啟狩獵紀錄"));
  });
  try{
    await new Promise((resolve,reject)=>{
      const tx=db.transaction("blocks","readwrite");
      tx.objectStore("blocks").delete(IDBKeyRange.bound([key,0],[key,Number.MAX_SAFE_INTEGER]));
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(Error("無法清除狩獵紀錄"));
    });
  }finally{db.close()}
}

// A rare pickup sends only the new input prefix for verification. The combat
// worker keeps advancing. An exit independently verifies the entire run,
// recovering undelivered notices without trusting a reported item or count.
async function verifyPickedLoot(host){
  host.notifying=true;
  let restarted=false;
  const active=()=>localHunt===host && !host.stopped && !closingVisit && !cloudHalted;
  try{
    while(active() && (host.noticeCursor||0)<host.noticeTarget){
      const part=await snapshotLocalHunt(false,host.noticeCursor||0);
      if(!active() || part.end<=part.start)return;
      try{
        const reply=await cloudRpc({op:"visitLoot",rev:cloudRevision,visit:host.ticket.visit,...part});
        if(reply.end!==part.end)return;
        host.noticeCursor=reply.end;
        for(const n of reply.notices||[])receiveLootNotice(n);
      }catch(e){
        if(restarted || !active() || e.status!==422)break;
        restarted=true;host.noticeCursor=0;
      }
    }
  }catch{/* The next rare pickup or the exit receipt recovers a missing prefix. */}
  finally{host.notifying=false;}
}
