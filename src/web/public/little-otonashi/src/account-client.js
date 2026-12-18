// One active session per account. Only credentials and control preferences stay in the browser.
let packState=null;
let cloudExpedition=null;
let cloudIdentity=null,cloudSession="",cloudInitial=null,accountAuth="",cloudRevision=0;
let acknowledged=null, pendingSnapshot=null, saving=null, saveTimer=0, accountBusy=false, cloudHalted=false;
let serverClock=Date.now(),clockStarted=performance.now();
function cloudTime(){return serverClock+performance.now()-clockStarted;}
const accountPath="/api/little-otonashi/rescue/account";
const accountHome=document.getElementById("account-home"),feedback=document.getElementById("account-feedback");
function entryStep(step){
 accountHome.hidden=false;
 accountHome.dataset.step=step;
 for(const [key,id] of [["account","account-screen"],["character","character-screen"],["loading","map-loading"]])
   document.getElementById(id).hidden=key!==step;
 feedback.textContent="";
}
function entryProgress(percent){
 document.getElementById("loading-progress").value=percent;
 document.getElementById("loading-percent").textContent=percent+"%";
}
function entryFailure(message){
 cloudHalted=true;entryStep("error");document.querySelector("main").inert=true;
 feedback.textContent=message;
 const retry=document.getElementById("entry-retry");retry.hidden=false;retry.focus();
}
document.getElementById("entry-retry").onclick=document.getElementById("back-account").onclick=()=>location.reload();
function coreToken(){try{return localStorage.getItem("equipmentgame.jwt")||JSON.parse(localStorage.getItem("equipmentgame.auth"))?.state?.jwt||"";}catch{return "";}}
function dcToken(){
 const token=coreToken();
 try{const claims=JSON.parse(atob(token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
 return claims.accountType!=="guest" && claims.exp*1000>Date.now() ? token : "";
 }catch{return "";}
}
async function cloudRpc(data,keepalive=false){
 const r=await fetch(accountPath,{keepalive,method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accountAuth},body:JSON.stringify({...data,session:cloudSession})});
 let v;try{v=await r.json();}catch{throw Error("伺服器暫時無法使用");}
 if(!r.ok){const error=Object.assign(Error(v.error||"連線失敗"),{status:r.status});
 if(!["visitLoot","huntSummary","huntResume"].includes(data.op) && cloudSession && [401,409].includes(r.status)){entryFailure(error.message);}throw error;}
 return v;
}
function cloudSave(s){
 if(cloudHalted||cloudExpedition)return;
 pendingSnapshot=s;
 if(!saveTimer && !accountBusy)saveTimer=setTimeout(()=>{saveTimer=0;flushCloud().catch(reportSave);},180);
}
function reportSave(e){if(cloudHalted)return;notice("存檔尚未同步 · "+e.message);clearTimeout(saveTimer);saveTimer=setTimeout(()=>{saveTimer=0;flushCloud().catch(reportSave);},1800);}
async function mutation(data){
 const request={...data,rev:cloudRevision,request:crypto.randomUUID()};
 for(let i=0;;i++)try{const v=await cloudRpc(request);cloudRevision=v.rev;return v;}
 catch(e){if(e.status&&e.status<500)throw e;if(i===3){entryFailure("連線中斷，重新登入可核對伺服器進度。");throw e;}await new Promise(r=>setTimeout(r,300*(i+1)));}
}
async function flushCloud(){
 if(saving)return saving;
 if(!pendingSnapshot||cloudHalted)return;
 saving=(async()=>{while(pendingSnapshot&&!cloudHalted){const s=pendingSnapshot;pendingSnapshot=null;await mutation({op:"save",hero:JSON.parse(s)});acknowledged=JSON.parse(s);}})();
 try{await saving;}finally{saving=null;}
}
async function accountAction(op,params={}){
 if(cloudExpedition)throw Error("回城結算後才能操作");
 if(typeof guildTrialActive==="function" && guildTrialActive())throw Error("請先結束試用");
 if(accountBusy||cloudHalted)throw Error("正在同步帳號");
 clearTimeout(saveTimer);saveTimer=0;accountBusy=true;document.querySelector("main").inert=true;
 try{save();await flushCloud();const base=acknowledged;
 const v=await mutation({op,...params});
 if(v.vault){
   packState=v.vault.pack;
   accountView=null;
   if(op==="vaultMove"&&params.direction==="in"&&!v.hero.bag[params.item]&&!Object.values(v.hero.gear).includes(params.item))
     delete hero.variants[params.item];
 }
 // Combat and shared-room events may continue while the request is in flight.
 for(const [id,variant] of Object.entries(v.hero.variants||{})){if(!hero.variants[id]){hero.variants[id]=variant;materialize(id,variant);}}
 for(const key of new Set([...Object.keys(base.bag),...Object.keys(v.hero.bag)])){
   const delta=(v.hero.bag[key]||0)-(base.bag[key]||0);if(delta)put(key,delta);
 }
 hero.gold+=v.hero.gold-base.gold;
 if(op==="promoteJob"){
   for(const key of ["gear","lastProfession","claimed","jobCarry","jobXp","badgeExp","skillTraining","primaryAttackOff"])
     if(v.hero[key]!=null)hero[key]=v.hero[key];
   hero.counters.t2_transfer_done=v.hero.counters.t2_transfer_done;
   hero.hp=Math.min(hero.hp,stats().hp);hero.mp=Math.min(hero.mp,stats().maxMp);
   buttons();
 }
 if(op==="quest" || op==="journey"){
   // Preserve combat progress accumulated after the submitted save.
   if(op==="journey")hero.claimed[params.id]=v.hero.claimed[params.id];
   else {
     const q=serviceData.quests.find(q=>q.id===params.id);
     Object.assign(hero.claimed,v.hero.claimed);
     if(q.cadence!=="onboarding")Object.assign(questBook(q.cadence).claims,v.hero.activities[q.cadence].claims);
   }
   if(hero.trackedQuest===params.id)hero.trackedQuest=null;
   if(v.questExp){
     if(hero.exp===base.exp && hero.level===base.level){
       for(const key of Object.keys(hero.attributes))hero.attributes[key]+=v.hero.attributes[key]-base.attributes[key];
       hero.statusPoints+=v.hero.statusPoints-base.statusPoints;hero.level=v.hero.level;hero.exp=v.hero.exp;
       if(v.hero.level>base.level){
         if(!hero.downed){hero.hp=stats().hp;hero.mp=stats().maxMp;}
         if(typeof journeyLevelUp==="function")journeyLevelUp();
       }
     }else gainXP(v.questExp);
   }
 }
 for(const [k,n] of Object.entries(v.hero.counters)){const delta=n-(base.counters[k]||0);if(delta)metric(k,delta);}
 acknowledged=v.hero;save();
 for(const [id,variant] of Object.entries(hero.variants))materialize(id,variant);
 syncHUD();return v;}finally{accountBusy=false;document.querySelector("main").inert=cloudHalted;if(pendingSnapshot&&!cloudHalted)flushCloud().catch(reportSave);}
}
let entryCharacter=null,activeSlot=1,characterOwner=null,changingSession=false;
const resumeKey="little-otonashi-return-to-roster";
async function changeSession(action){
 if(changingSession || accountBusy || cloudHalted)return;
 if(cloudExpedition)return notice("請先回城結算，斷線超過 3 分鐘將失去本場獎勵");
 changingSession=true;document.querySelector("main").inert=true;clear();
 try{
   save();await flushCloud();
     if(action==="character")sessionStorage.setItem(resumeKey,JSON.stringify({id:cloudIdentity.id,kind:cloudIdentity.guest?"guest":"dc"}));
     else sessionStorage.removeItem(resumeKey);
     await cloudRpc({op:"logout"});closePeers();location.reload();
 }catch(e){sessionStorage.removeItem(resumeKey);notice(e.message);}
 finally{changingSession=false;document.querySelector("main").inert=cloudHalted;}
}
async function startAccount(token){
 if(cloudHalted){location.reload();return;}
 accountAuth=token;feedback.textContent="正在登入…";
 const result=await cloudRpc({op:"login"});
 if(!result.identity?.id||!result.session||!Number.isInteger(result.rev))throw Error("角色服務正在更新，請稍後再登入");
 serverClock=Number.isFinite(result.now)?result.now:Date.now();clockStarted=performance.now();
 cloudIdentity=result.identity;cloudSession=result.session;cloudRevision=result.rev;cloudInitial=result.hero;
 if(!Array.isArray(result.slots))throw Error("角色服務更新中，請重新登入");
 feedback.textContent="";
 await prepareStoryMedia();
 if(cloudHalted)return;
 entryStep("character");
 const slot=await chooseSlot(result.slots,result.slotLimit);
 if(!slot.character)await createAdventurer(cloudIdentity,slot.slot===1?cloudInitial:null,
   input=>cloudRpc({...input,slot:slot.slot}));
 const selected=await cloudRpc({op:"selectCharacter",slot:slot.slot});
 packState=selected.pack;
 cloudInitial=selected.hero;cloudSession=selected.session;cloudRevision=selected.rev;
 entryCharacter=selected.character;characterOwner=selected.owner;cloudExpedition=selected.expedition||null;activeSlot=selected.slot;
 entryStep("loading");entryProgress(0);document.getElementById("loading-title").focus();
 const scripts=[...document.querySelectorAll('script[type="text/otonashi"]')];
 let loaded=0;
 for(const stub of scripts){
   await new Promise((ok,no)=>{const script=document.createElement("script");script.src=stub.dataset.src;script.onload=ok;script.onerror=()=>no(Error("遊戲檔案載入失敗"));document.body.append(script);});
   entryProgress(Math.floor(++loaded/scripts.length*50));
 }
 const main=document.querySelector("main");
 main.inert=true;main.hidden=false;
 await prepareEntryMap();
 if(cloudHalted)throw Error("角色連線已中斷");
 accountHome.hidden=true;main.inert=false;canvas.focus({preventScroll:true});
 ready=true;requestAnimationFrame(loop);
}
let loginBusy=false;
async function loginFlow(kind){
 if(loginBusy)return;if(cloudSession){location.reload();return;}loginBusy=true;
 try{
 let token;
 if(kind==="guest"){
  const r=await fetch("/api/auth/guest",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:"{}"});
  const v=await r.json();if(!r.ok||!v.data?.token)throw Error(v.message||"訪客登入失敗");token=v.data.token;
 }else{
  token=dcToken();
  if(!token){
   const popup=open("/api/auth/discord/login?returnTo=%2Fauth%2Fdiscord%2Fcallback","otonashi-discord","popup,width=550,height=720");
   if(!popup)throw Error("請允許 Discord 登入視窗");
   feedback.textContent="請在 Discord 視窗完成登入";const until=Date.now()+300000;
   do{await new Promise(r=>setTimeout(r,500));token=dcToken();}while(!token&&!popup.closed&&Date.now()<until);
   if(!token)throw Error("尚未完成 Discord 登入");popup.close();
  }
 }
 await startAccount(token);
 }catch(e){if(cloudSession)entryFailure(e.message);else feedback.textContent=e.message;}finally{loginBusy=false;}
}
document.getElementById("guest-entry").onclick=()=>loginFlow("guest");
document.getElementById("dc-entry").onclick=()=>loginFlow("dc");
document.addEventListener("visibilitychange",()=>{if(document.hidden&&cloudSession&&!accountBusy)flushCloud().catch(reportSave);});
window.addEventListener("beforeunload",e=>{if(pendingSnapshot||saving||accountBusy){e.preventDefault();e.returnValue="";}});

try{
 const resume=JSON.parse(sessionStorage.getItem(resumeKey));sessionStorage.removeItem(resumeKey);
 if(resume && (resume.kind==="guest" || resume.kind==="dc"&&dcToken()))loginFlow(resume.kind);
}catch{}
