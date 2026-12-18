// The independent character stores its grave until the shared service confirms a rescue.
let rescueRoomGraves = [], nextRescuePoll = 0, rescueEpoch = 0, rescueBusy = false;
let rescueHelping = false, rescueFailures = 0, rescueMessage = "", rescueLogin = false;
const rescueBanner = document.getElementById("rescueStatus");
const graveChoices=document.getElementById("graveChoices");
let returningFromGrave=false;
function rescueToken() {
  return cloudSession || "";
}
function rescueFieldChanged() {
  if (gameWindows.has("aid")) closeWindow("aid");
  rescueEpoch++; rescueRoomGraves = []; nextRescuePoll = 0;
}
function showRescueStatus(message = "", login = false) {
  graveChoices.hidden=!hero.downed;
  for(const button of graveChoices.querySelectorAll("button")){
    const point=returnDestination(button.dataset.return);
    button.disabled=returningFromGrave || !point;
    button.title = button.dataset.return === "checkpoint" ? regions[point.room].name + "・" + townNpcs.shop.venue + "旁" : regions[point.room].name;
  }
  if (message === rescueMessage && login === rescueLogin) return;
  rescueMessage = message; rescueLogin = login;
  rescueBanner.hidden = !message;
  rescueBanner.querySelector("span").textContent = message;
  rescueBanner.querySelector("a").hidden = !login;
}
function layGrave(grave) {
  hero.downed = grave;
  if (roomId !== grave.room) enter(grave.room);
  hero.hp = 0;
  Object.assign(p,{x:grave.x,y:grave.y,vx:0,vy:0,ground:true,wind:0,at:0,
    hitTime:0,stun:0,slow:0,bleed:null,jumpQueued:0,healUntil:0});
  clear(); dice = []; sparks = []; restingTime = 0;
  for (const m of mobs) { m.alert = false; m.cast = m.melee = null; }
  for (const id of Object.keys(townNpcs)) closeWindow(id);
  cam = cameraFor(p.x - view.width * .39);
  save(); syncHUD();
}
function fallPlayer() {
  if (hero.downed) return;
  let y = surfaces[supportAt(p.x,p.y)][1];
  for (const [start,end,y0,y1] of room.stairs || []) {
    if (p.x < start || p.x > end) continue;
    const slope = y0 + (y1-y0)*(p.x-start)/(end-start);
    if (slope >= p.y-1) y = Math.min(y,slope);
  }
  metric("death_count");
  layGrave({id:crypto.randomUUID(),room:roomId,x:p.x,y,name:hero.name,born:Date.now()});
  rescueFieldChanged();
  if(cloudExpedition)return showRescueStatus("倒下了，可回城結算");
  showRescueStatus(rescueToken() ? "倒下了，正在呼叫救援…" : "倒下了，登入後可請人救援", !rescueToken());
}
function acceptRescue(aid) {
  hero.downed = null;
  const max = stats().hp;
  restoreVital("hp", Math.max(1,Math.ceil(max * (aid?.pct || 30)/100)), max);
  p.safe = 1.20; p.hurtProtection = true;
  for (const m of mobs) if (arenaBosses.has(m.type.id)) { m.alert = true; m.nextCast = time + 1.2; }
  rescueFieldChanged(); showRescueStatus(); save(); syncHUD();
  notice((aid?.name || "隊友")+" 使用"+(aidNames[aid?.method] || "復活")+"救了你");
}
function returnDestination(choice) {
  if(choice==="town")return {room:"town",x:72,y:groundY};
  if (choice === "checkpoint") {
    const shop = townNpcs.shop;
    return {room: shop.street, x: shop.door + 28, y: shop.floor};
  }
  return null;
}
function finishReturn(choice) {
  const point=returnDestination(choice);
  if(!point || !hero.downed)return;
  hero.downed=null;
  hero.hp=Math.max(1,Math.ceil(stats().hp*.30));
  clear();enter(point.room,null,point);
  showRescueStatus();notice("已返回"+regions[point.room].name);
}
async function chooseReturn(choice) {
  const grave=hero.downed,token=rescueToken();
  if(choice !== "town" || returningFromGrave || !grave || !token)return;
  if(cloudExpedition)return settleLocalVisit();
  returningFromGrave=true;rescueEpoch++;
  showRescueStatus("正在返回…");
  try{
    save();await flushCloud();
    const result=await rescueRequest("return",{choice,death:grave.id,character:hero.fieldCharacter,
      room:grave.room,x:grave.x,y:grave.y},token);
    if(hero.downed?.id!==grave.id)return;
    if(result.returned)finishReturn(result.returned);
    else if(result.revived)acceptRescue(result.aid);
  }catch{
    if(hero.downed?.id===grave.id)showRescueStatus("正在確認返回結果，可稍後重試");
  }finally{
    returningFromGrave=false;nextRescuePoll=0;showRescueStatus(rescueMessage,rescueLogin);
  }
}
graveChoices.addEventListener("click",event=>{
  const button=event.target.closest("button[data-return]");
  if(button)chooseReturn(button.dataset.return);
});
async function rescueRequest(action, data, token) {
  const response = await fetch("/api/little-otonashi/rescue/"+action,{
    method:"POST", headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
    body:JSON.stringify(data), cache:"no-store", signal:AbortSignal.timeout(9000)
  });
  if (!response.ok) { const data = await response.json().catch(()=>({})); throw Object.assign(Error("rescue"),data,{status:response.status}); }
  return response.json();
}
function pollRescue(ts) {
  if(cloudExpedition || (room.bossId==null && !hero.downed))return;
  if (returningFromGrave || rescueBusy || ts < nextRescuePoll) return;
  const downed = hero.downed, token = rescueToken(), epoch = rescueEpoch;
  if (!token) {
    rescueRoomGraves = [];
    showRescueStatus(downed ? "倒下了，登入後可請人救援" : "", !!downed);
    nextRescuePoll = ts + 1500; return;
  }
  const payload = {room:roomId,x:p.x,y:p.y,name:hero.name,character:hero.fieldCharacter,death:downed?.id};
  rescueBusy = true;
  const current = () => epoch === rescueEpoch && token === rescueToken() && downed?.id === hero.downed?.id;
  rescueRequest("field",payload,token).then(result => {
    if (!current()) return;
    if(result.timeout && room.bossId!=null){exitTimedOutBoss();return;}
    rescueFailures = 0; rescueRoomGraves = result.graves;
    if (result.spiritReady !== undefined) setSpiritTime(result.spiritReady);
    if (result.self && result.self.id !== downed?.id) layGrave(result.self);
    else if (downed && !result.self && result.returned) { finishReturn(result.returned); return; }
    else if (downed && !result.self && result.revived) { acceptRescue(result.aid); return; }
    showRescueStatus(hero.downed ? "等待其他玩家救援" : "");
    if (gameWindows.has("aid") && !result.graves.some(g=>g.id===chosenGrave?.id)) closeWindow("aid");
    nextRescuePoll = performance.now() + (hero.downed ? 1300 : 4000);
  }).catch(error => {
    if (!current()) return;
    rescueRoomGraves = [];
    const login = error.status === 401 || error.status === 403;
    if (downed) showRescueStatus(login ? "請登入倒地角色的音無樂園帳號" : "救援連線中斷，正在重試…",login);
    nextRescuePoll = performance.now() + Math.min(15000,1500 * 2 ** Math.min(++rescueFailures,4));
  }).finally(() => { rescueBusy = false; });
}
window.addEventListener("storage",event => {
  if (event.key?.startsWith("equipmentgame.")) rescueFieldChanged();
});
window.addEventListener("focus",() => { nextRescuePoll = 0; });
const canReachGrave = g => Math.abs(p.x-g.x) <= 32 && Math.abs(p.y-g.y) <= 24;
function nearGrave() {
  if (hero.downed) return;
  return rescueRoomGraves.filter(canReachGrave).sort((a,b) =>
    Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(p.x-b.x,p.y-b.y))[0];
}
function graveAt(event) {
  if (hero.downed || !rescueRoomGraves.length) return;
  const box = canvas.getBoundingClientRect(), scale = view.width / box.width;
  const x = (event.clientX-box.left)*scale + cam;
  const y = (event.clientY-box.top)*scale - sceneOffsetY();
  return rescueRoomGraves.find(g => Math.abs(g.x-x)<=12 && y>=g.y-31 && y<=g.y+2);
}
let chosenGrave, aidRetry=0;
function helpGrave(g) {
  if (!g || hero.downed || rescueHelping) return;
  if (!canReachGrave(g)) return notice("靠近十字架就能救援");
  chosenGrave=g;
  openPanel("aid");
  const win=gameWindows.get("aid");
  win.render();
  const box=canvas.getBoundingClientRect(),scale=box.width/view.width;
  if (!savedPosition("aid")) place(win,box.left+(g.x-cam+14)*scale,box.top+(g.y+sceneOffsetY()-50)*scale);
  win.body.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
}
function drawAidOptions(body,add,btn) {
  if (!chosenGrave) return;
  add("strong",chosenGrave.name,body);
  const methods=hero.gear.job_eq===spiritBadgeId ? ["spirit","small","large"] : ["small","large"];
  for (const m of methods) {
    const item=catalog.items[rescueItems[m]], count=item ? hero.bag[rescueItems[m]] || 0 : 0;
    const b=btn("",()=>useAid(chosenGrave,m),body,"aid-choice");
    const image=add("img","",b); image.alt=""; image.src=item?.icon || catalog.items[spiritBadgeId].icon;
    add("span",aidNames[m]+" · "+(m==="large"?70:30)+"% HP",b);
    add("small",item?"×"+count:hero.spiritReady?"需召回聖靈":"聖靈在場",b);
    b.disabled=!!hero.pendingAid || (item?count<1:!!hero.spiritReady);
    b.dataset.method=m;
  }
}
function setSpiritTime(readyAt) {
  if ((hero.spiritReady||0)===readyAt && (!readyAt || jobTimers.has("spirit_revive_self"))) return;
  hero.spiritReady=readyAt;
  jobTimers.set("spirit_revive_self",time+Math.max(0,(readyAt-Date.now())/1000));
  updateSkillCooldowns(); save();
}
function tokenOwner(token) {
  if (token?.startsWith("side.")) return characterOwner || cloudIdentity?.id;
  try { return JSON.parse(atob(token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).discordId; }
  catch { return ""; }
}
async function recallSpirit() {
  if (rescueHelping || hero.downed || hero.gear.job_eq!==spiritBadgeId) return;
  if (!hero.spiritReady) return notice("聖靈已在場");
  if (hero.spiritReady>Date.now()) return notice("召回冷卻 "+Math.ceil((hero.spiritReady-Date.now())/1000)+" 秒");
  if(cloudExpedition)return requestVisitAid("recall");
  rescueHelping=true;
  try {
    await rescueRequest("spirit",{room:roomId,x:p.x,y:p.y,character:hero.fieldCharacter},rescueToken());
    setSpiritTime(0); startCastSeal({key:"spirit_revive_self"},null); notice("已召回聖靈");
  } catch { notice("目前無法召回聖靈"); }
  finally {rescueHelping=false;}
}
async function useAid(g,method) {
  if (!g || hero.downed || rescueHelping || hero.pendingAid || !canReachGrave(g)) return;
  if (p.stun>time || p.hitTime>0 || p.dashUntil>time) return notice("稍後再施救");
  if (roomSocket?.readyState!==WebSocket.OPEN) return notice("正在連接同圖玩家，請稍後再試");
  if (method==="spirit" && (hero.gear.job_eq!==spiritBadgeId || hero.spiritReady)) return notice("需要在場的聖靈");
  if (method!=="spirit" && !(hero.bag[rescueItems[method]]>0)) return notice("沒有這瓶復活藥水");
  if(cloudExpedition){
    if(!rescueRoomGraves.some(v=>v.id===g.id))return notice("隊友已離開或復活");
    return requestVisitAid(method,g.id);
  }
  sendPose(performance.now());
  hero.pendingAid={op:crypto.randomUUID(),target:g.id,character:hero.fieldCharacter,room:roomId,x:p.x,y:p.y,
    owner:tokenOwner(rescueToken()),method,name:g.name};
  save(); closeWindow("aid");
  await finishAid(false);
}
function recoverAid() { return finishAid(true); }
async function finishAid(lookup) {
  const pending=hero.pendingAid,token=rescueToken();
  if (!pending || !token || pending.owner!==tokenOwner(token)) {aidRetry=performance.now()+2500;return;}
  rescueHelping=true;
  try {
    const result=await rescueRequest("help",{...pending,lookup},token);
    if (pending.method==="spirit") {
      setSpiritTime(result.ready); startCastSeal({key:"spirit_revive_player"},null);
    } else { put(rescueItems[pending.method],-1); gameAudio.drink(); }
    delete hero.pendingAid;
    save(); syncHUD(); nextRescuePoll=0; notice("已救起"+pending.name);
  } catch(error) {
    if ([400,404,409].includes(error.status)) {
      delete hero.pendingAid; save();
      notice(({NO_SPIRIT:"需先召回聖靈",NO_POTION:"沒有可用的復活藥水",NO_RECEIPT:"救援未完成，資源已保留"})[error.code] || "救援未成功，請靠近仍在等待的十字架");
    } else { aidRetry=performance.now()+3000; notice("正在確認救援結果"); }
  } finally {rescueHelping=false;}
}
function drawGraves() {
  const own = hero.downed, near = nearGrave();
  for (const g of own ? [...rescueRoomGraves,own] : rescueRoomGraves) {
    const x = Math.round(g.x-cam), y = Math.round(g.y);
    if (x < -40 || x > view.width+40) continue;
    const t = clamp((Date.now()-g.born)/700,0,1), height = Math.round(29*(1-(1-t)**3));
    ctx.save(); ctx.translate(x,y);
    rect(-10,-1,20,2,"#5a4f4c");
    ctx.save(); ctx.beginPath(); ctx.rect(-13,-31,26,31); ctx.clip(); ctx.translate(0,29-height);
    const outline = "#493e50", stone = "#b8afaa", light = "#ede3cb", shade = "#817487";
    rect(-4,-29,8,27,outline); rect(-11,-22,22,8,outline); rect(-3,-28,6,25,stone);
    rect(-10,-21,20,6,stone); rect(-3,-28,5,2,light); rect(-10,-21,7,2,light);
    rect(3,-21,7,2,light); rect(1,-27,2,23,shade); rect(-9,-17,6,2,shade); rect(3,-17,7,2,shade);
    rect(-2,-21,4,5,"#947749"); rect(-1,-20,2,3,"#ffe39b");
    rect(-7,-5,14,5,outline); rect(-6,-4,12,2,light); rect(-6,-2,12,2,shade);
    ctx.restore();
    if (t < 1) for (const i of [-2,-1,1,2]) {
      rect(i*(3+5*t),-Math.sin(t*Math.PI)*(4+Math.abs(i)*2),2,2,"#93724f");
    }
    ctx.restore();
    if (height > 18) {
      caption(g.name || "冒險者",x,y-height-4,"#fff0cf",8);
      if (near?.id === g.id) caption(actionHint("rescue")+" 救援",x,y+10,"#d6ffce",8);
    }
  }
}

// A field visit uses its deterministic replay for both the grave and the
// inventory debit. Boss instances continue to use the shared rescue service.
function requestVisitAid(kind,id) {
  if(!fieldCommand("aid",{kind,id}))return notice("救援連線中，請稍後再試");
  closeWindow("aid");
}
function updateVisitAid(packet){
  const a=packet.aid,t=cloudExpedition;
  if(!a || !t || packet.room!==roomId || packet.instance!==t.visit)return;
  let changed=false;
  for(const [method,id] of Object.entries(rescueItems)){
    if((hero.bag[id]||0)===a[method])continue;
    if(a[method]>0)hero.bag[id]=a[method];else delete hero.bag[id];
    changed=true;
  }
  if((hero.spiritReady||0)!==a.spiritReady)setSpiritTime(a.spiritReady);
  let received=null;
  for(const e of packet.events||[]){
    if(e.kind==="recall"){
      startCastSeal({key:"spirit_revive_self"},null);
      notice("已召回聖靈");
    }
    if(e.kind!=="rescue")continue;
    rescueFlash={...e,start:performance.now()};
    if(e.target===t.index)received=e;
    if(e.mine){
      if(e.method==="spirit")startCastSeal({key:"spirit_revive_player"},null);
      else gameAudio.drink();
      notice("已救起"+e.victim);
    }
  }
  if(a.self){
    if(!hero.downed)fallPlayer();
    const {x,y}=a.self;
    Object.assign(hero.downed,{x,y});
    Object.assign(p,{x,y,vx:0,vy:0,recoil:0,ground:true,rope:null,at:0,wind:0});
    showRescueStatus(a.canWait?"等待隊友救援，或回城結算":"倒下了，可回城結算");
  }else if(hero.downed && packet.verifiedPose?.hp>0){
    acceptRescue(received);
    hero.hp=packet.verifiedPose.hp;
    hero.mp=packet.verifiedPose.mp;
    changed=true;
  }
  rescueRoomGraves=a.graves.map(g=>({...g,born:rescueRoomGraves.find(v=>v.id===g.id)?.born??Date.now()}));
  if(gameWindows.has("aid")){
    const grave=rescueRoomGraves.find(g=>g.id===chosenGrave?.id);
    if(!grave || !canReachGrave(grave))closeWindow("aid");
    else if(changed)gameWindows.get("aid").render();
  }
  if(changed)syncHUD();
}
