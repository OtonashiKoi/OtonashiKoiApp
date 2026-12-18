// Each member owns a deterministic simulation. Only the current host advances
// its clock. Others mirror ordered input deltas, never another client's drops.
import {createReplay,combatBuild} from "./expedition-engine.js?v=bfd939603a55";

const STEP=100;
const byteLength=value=>new TextEncoder().encode(JSON.stringify(value)).length;
let ticket,me,leader,count,replay,stopped=false,online=false;
let queue=[],last=[],departed=new Set(),latest;
// 4 * (4500 bytes of stats + 16 * 420-byte commands + pose) fits both
// the 51,500-byte history page and the 65,536-byte room relay envelope.
const BUILD_BYTES=4500;
let desiredBuild=null;
function updateBuild(profile){
  if(ticket.summaryMode!==1)return;
  const build=combatBuild(profile);
  if(!build || byteLength(build)>BUILD_BYTES)return;
  if(desiredBuild && JSON.stringify(build)===JSON.stringify(desiredBuild))return;
  desiredBuild=build;
  enqueue(me,{build});
}
function restoreInputs(input){
  if(input)enqueue(me,input);
  if(desiredBuild)enqueue(me,{build:desiredBuild});
}
// Record socket events even on followers so handover cannot resurrect an absent slot.
let absent=new Set(),left=new Set(),simAway=new Set();
function presence(index,action) {
  if(!validSlot(index) || index===me)return;
  if(action==="expeditionBack" && !absent.has(index))return;
  if(action==="expeditionLeave")left.add(index);
  if(action==="expeditionBack")absent.delete(index);
  else absent.add(index);
  queue[index]=null;
}
function updatePresence(present) {
  if(!Array.isArray(present))return;
  for(let i=0;i<count;i++)presence(i,present.includes(i)?"expeditionBack":"expeditionAway");
}
let previous=0,carry=0,lastSync=-Infinity,wireAt=0;
const relay=data=>{if(count>1 && online)postMessage({kind:"wire",data});};
const validSlot=i=>Number.isInteger(i) && i>=0 && i<count;

// At most one partial block is retained while playing. Older installations
// stored the same keys with an expiry, which is ignored for unfinished visits.
const BLOCK=64, PER_READ=8, PAGE_TICKS=6000, PAGE_BYTES=599500;
let db,key,tail=[],hash=0,baseHash=0;
const bounds=(start=0,end=Number.MAX_SAFE_INTEGER)=>IDBKeyRange.bound([key,start],[key,end]);
function openCache(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("otonashi-story-hunts",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("blocks");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=request.onblocked=()=>reject(Error("storage"));
  });
}
async function* blocks(start=0,end=Number.MAX_SAFE_INTEGER){
  let index=Math.floor(start/BLOCK);
  while(index*BLOCK<end){
    const page=await new Promise((resolve,reject)=>{
      const store=db.transaction("blocks").objectStore("blocks");
      const q=store.getAll(bounds(index,Math.floor((end-1)/BLOCK)),PER_READ);
      q.onsuccess=()=>resolve(q.result);
      q.onerror=()=>reject(q.error);
    });
    if(!page.length)return;
    for(const block of page){
      if(!Number.isSafeInteger(block.end)||block.end<=index*BLOCK||block.end>(index+1)*BLOCK||
         !Array.isArray(block.rows)||block.rows.length>BLOCK)throw Error("Invalid hunt block");
      yield block;
      index++;
    }
    if(page.length<PER_READ)return;
  }
}
// Lightweight continuity check detects diverged team prefixes. The server
// independently verifies the actual replay; this is not a security signature.
function digest(previous,row){
  const s=JSON.stringify(row);
  let v=previous;
  for(let i=0;i<s.length;i++)v=Math.imul(v^s.charCodeAt(i),16777619);
  return v>>>0;
}
async function prefixAt(tick){
  if(tick===replay.tick)return hash;
  if(!tick)return 0;
  for await(const block of blocks(tick-1,tick)){
    if(block.baseHash==null)return null;
    let h=block.baseHash;
    for(const row of block.rows)if(row[0]<tick)h=digest(h,row);
    return h;
  }
  return null;
}
async function portion(start,ticks,maxTicks,maxBytes){
  const log=[];
  let end=start,bytes=0;
  const limit=Math.min(ticks,start+maxTicks);
  for await(const block of blocks(start,limit)){
    for(const row of block.rows){
      if(row[0]<start||row[0]>=limit)continue;
      const size=byteLength(row)+1;
      if(bytes+size>maxBytes){
        if(row[0]<=start)throw Error("Invalid hunt action");
        return {start,end:row[0],ticks,log};
      }
      bytes+=size;
      log.push(row);
    }
    end=Math.min(block.end,limit);
  }
  if(end!==limit)throw Error("Missing hunt history");
  return {start,end,ticks,log};
}
function reset(){
  replay=createReplay(ticket,{live:true});
  tail=[];hash=baseHash=0;last=[];queue=[];departed.clear();simAway.clear();
}
function apply(inputs){
  if(replay.tick%BLOCK===0){tail=[];baseHash=hash;}
  if(inputs.length){
    const row=[replay.tick,inputs];
    hash=digest(hash,row);tail.push(row);
    for(const [i,v] of inputs.entries())if(v){
      if(v.left)departed.add(i);
      else if(typeof v.away==="boolean"){
        if(v.away)simAway.add(i);else simAway.delete(i);
      }else if(Number.isFinite(v.x))last[i]=v;
    }
  }
  replay.advance(inputs);
}
function replayUntil(ticks,rows,write=false,replace=false){
  let store;
  if(write){
    const tx=db.transaction("blocks","readwrite");
    tx.onabort=fail;
    store=tx.objectStore("blocks");
    if(replace)store.delete(bounds());
  }
  let j=0;
  try{
    while(replay.tick<ticks){
      const inputs=rows[j]?.[0]===replay.tick?rows[j++][1]:[];
      apply(inputs);
      if(store && (replay.tick%BLOCK===0 || replay.tick===ticks))
        store.put({baseHash,end:replay.tick,rows:tail},[key,Math.floor((replay.tick-1)/BLOCK)]);
    }
    if(j!==rows.length)throw Error("Unordered hunt history");
  }catch(error){store?.transaction.abort();throw error;}
}
function snapshotFrame(restored=false) {
  const packet=replay.frame(me,restored);
  // A restored state includes HP and monster positions but must not repeat
  // transient damage, stun or credit from the last frame of the saved prefix.
  if(restored){
    packet.events=[];
    if(packet.visitLoot)packet.visitLoot.picked=[];
    packet.resumed=true;
  }
  postMessage({kind:"frame",packet});
}
function enqueue(i,v) {
  if (!validSlot(i) || !v || departed.has(i) || absent.has(i) || left.has(i))return;
  const input=queue[i]??{hits:[]};
  if(ticket.summaryMode===1 && v.build){
    const build=combatBuild(v.build);
    if(build && byteLength(build)<=BUILD_BYTES){
      input.build=build;
      queue[i]=input;
    }
  }
  if(!Number.isFinite(v.x) || !Number.isFinite(v.y))return;
  const hits=input.hits;
  for(const command of Array.isArray(v.hits)?v.hits:[]) {
    if(hits.length>=16)break;
    if(!command || !["hit","ice","huntChoice","dash","potion","resource","skill","chest","aid","special","prepare"].includes(command.type))continue;
    const clean={};
    for(const k of ["type","seq","id","weapon","style","skill","basic","combo","beat","axeLeg","hammerLaunch","floorY","gale","kind","round","item"]){
      const value=command[k];
      if (typeof value==="boolean" || Number.isFinite(value) || typeof value==="string" && value.length<=96) clean[k]=value;
    }
    if(byteLength(clean)<=420)hits.push(clean);
  }
  queue[i]={x:v.x,y:v.y,dir:v.dir===-1?-1:1,down:!!v.down,hits,...(input.build?{build:input.build}:{})};
}
function takeInputs() {
  const inputs=[];
  for (let i=0;i<count;i++) {
    let v=queue[i],prev=last[i];
    if(departed.has(i))continue;
    if(left.has(i))v={left:true};
    else if(absent.has(i)!==simAway.has(i))v={away:absent.has(i)};
    if(!v || !v.left && v.away===undefined && prev && !v.build && !v.hits.length && v.x===prev.x && v.y===prev.y && v.dir===prev.dir && v.down===prev.down)continue;
    while(inputs.length<i) inputs.push(null);
    inputs.push(v);
  }
  queue=queue.map((v,i)=>inputs[i]?.away===false?v:null);
  return inputs;
}
function hostStep(){
  const start=replay.tick,base=hash,inputs=takeInputs();
  const log=inputs.length?[[start,inputs]]:[];
  replayUntil(start+1,log,true);
  relay({op:"step",start,base,ticks:start+1,log});
  snapshotFrame();
}
// The receiver pulls one bounded page at a time. Normal reconnects transfer
// only the missing suffix. A divergent prefix is replaced from tick zero.
let syncing=false,syncId=0;
const sent=[];
function requestSync(nextPage=false){
  if(me===leader || !online || !nextPage && performance.now()-lastSync<900)return;
  lastSync=performance.now();
  syncing=true;
  relay({op:"sync",id:++syncId,start:replay.tick,base:hash});
}
async function sendHistory(to,d){
  if(!Number.isSafeInteger(d.start)||d.start<0||!Number.isSafeInteger(d.id))return;
  const now=performance.now(),prev=sent[to];
  if(prev && now-prev.at<850 && (d.start!==prev.end || d.start<=prev.start))return;
  const valid=d.start<=replay.tick && await prefixAt(d.start)===d.base;
  const page=await portion(valid?d.start:0,replay.tick,2048,51500);
  sent[to]={at:now,start:page.start,end:page.end};
  relay({...page,op:"history",id:d.id,to,reset:!valid});
}
async function receive(from,d){
  if(!validSlot(from)||!d||departed.has(from)||!online)return;
  if(leader===me){
    if(from===me)return;
    if(d.op==="input")enqueue(from,d.input);
    if(d.op==="sync")await sendHistory(from,d);
    return;
  }
  if(from!==leader || !Number.isSafeInteger(d.ticks) || d.ticks<0 || !Array.isArray(d.log))return;
  if(d.op==="history" && d.to===me && syncing && d.id===syncId){
    if(!Number.isSafeInteger(d.start)||!Number.isSafeInteger(d.end)||d.end>d.ticks||
       d.start!==(d.reset?0:replay.tick)||d.end<d.start||d.end-d.start>2048)return;
    const pending=queue[me];
    if(d.reset)reset();
    replayUntil(d.end,d.log,true,d.reset);
    wireAt=performance.now();
    if(d.end<d.ticks)return requestSync(true);
    syncing=false;
    if(replay.tick)snapshotFrame(true);
    restoreInputs(pending||latest);
  }else if(d.op==="step"){
    if(syncing)return;
    if(d.start!==replay.tick || d.ticks!==d.start+1 || d.base!==hash)return requestSync();
    wireAt=performance.now();
    replayUntil(d.ticks,d.log,true);
    snapshotFrame();
  }
}
function link(active,newLeader=leader) {
  if(!validSlot(newLeader))return;
  if(leader!==newLeader || active!==online){
    previous=performance.now(); carry=0; syncing=false;
    queue=[];leader=newLeader;online=active;
    restoreInputs(latest);
    lastSync=-Infinity;
    requestSync();
  }
}
function clock() {
  const now=performance.now(),elapsed=now-previous;
  previous=now;
  if(stopped)return;
  // Hidden tabs can get 1s timers. Accumulate short delays, never simulate
  // a suspended machine's sleep as combat or repeat old button presses.
  if(elapsed>2000){carry=0;queue=[];restoreInputs(latest);requestSync();return;}
  if(!online)return;
  if(me!==leader) {
    if(!syncing && queue[me]){relay({op:"input",input:queue[me]});queue[me]=null;}
    if(now-wireAt>1500)requestSync();
    return;
  }
  carry+=elapsed;
  while(!stopped && carry>=STEP) {
    carry-=STEP;
    hostStep();
  }
}
async function start(msg) {
  ticket=msg.ticket;count=ticket.roster.length;me=ticket.index;leader=ticket.leaderIndex??0;
  key=ticket.visit+":"+me;
  // Keep presence alive while recovering an unusually long visit.
  const pulse=()=>postMessage({kind:"pulse"});
  pulse();setInterval(pulse,2800);
  reset();
  db=await openCache();
  for await(const block of blocks()){
    // Backfill legacy prefixes once, otherwise a peer could never acknowledge
    // the second history page of an older visit.
    if(block.baseHash!=null && block.baseHash!==hash)throw Error("Inconsistent hunt prefix");
    replayUntil(block.end,block.rows,block.baseHash==null);
  }
  if(replay.tick)snapshotFrame(true);
  previous=wireAt=performance.now();
  updatePresence(ticket.present);
  link(msg.online);
  setInterval(()=>{try{clock()}catch{fail()}},50);
}
async function handle(m){
  if(m.kind==="snapshot"){
    if(m.stop)stopped=true;
    if(ticket.summaryMode===1&&m.start===-1){postMessage({kind:"snapshot",id:m.id,ticks:replay.tick});return;}
    const segment=m.start!==undefined;
    const result=await portion(m.start??0,replay.tick,segment?PAGE_TICKS:Infinity,segment?PAGE_BYTES:Infinity);
    postMessage({kind:"snapshot",id:m.id,...result});
    return;
  }
  if(stopped)return;
  if(m.kind==="build")updateBuild(m.profile);
  if(m.kind==="input"){
    latest={...m.input,hits:[]};
    enqueue(me,m.input);
  }
  if(m.kind==="relay")await receive(m.from,m.data);
  if(m.kind==="sync"){updatePresence(m.present);link(m.online,m.leader);requestSync();}
  if(m.kind==="link")link(m.online);
  if(m.kind==="presence")presence(m.index,m.action);
}
function fail(){stopped=true;postMessage({kind:"error"})}
let task=Promise.resolve();
self.onmessage=({data})=>{
  task=task.then(()=>data.kind==="start"?start(data):handle(data)).catch(fail);
};
