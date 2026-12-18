const challengeMaps=Object.keys(regions).filter(key=>regions[key].bossId!=null);
let selectedChallenge=challengeMaps[0],challengeState=null,challengeClock=0,inspectDue=0;
const arenaPortraits=new Map();
function bossArt(map){
  const type=catalog.monsters[regions[map].bossId];
  if(type.id===33 && !arenaPortraits.has(map))arenaPortraits.set(map,citadelPortrait());
  if(!arenaPortraits.has(map)){
    const art=monsterSheets.get(type.id);
    if(art?.naturalWidth){
      const canvas=document.createElement("canvas");canvas.width=156;canvas.height=124;
      canvas.getContext("2d").drawImage(art,18,24,156,124,0,0,156,124);
      arenaPortraits.set(map,canvas.toDataURL());
    }
  }
  return arenaPortraits.get(map) || type.fieldArt || type.drops.map(([id])=>catalog.items[id]).find(i=>i?.cardOf===type.sourceId)?.icon || "assets/world/hud-map.webp";
}
function openTeamHunt(map){
  if(!inTownHub())return;
  if(partyState.members.length<2){notice("請先邀請隊員");return openPanel("party");}
  if(!partyState.members.some(m=>m.self&&m.leader))return notice("請由隊長選擇地圖");
  openChallenge(map);
}
function bossCommand(action){
  if(["register","confirm","start"].includes(action)&&packFull())return notice("背包已滿，請先整理或存入倉庫");
  if(!inTownHub())return;
  if(roomSocket?.readyState!==WebSocket.OPEN)return notice("正在連接地圖");
  roomSocket.send(JSON.stringify({type:"bossQueue",action,map:selectedChallenge,token:challengeState?.token}));
}
function inspectChallenge(){
  inspectDue=Date.now()+2000;
  if(roomSocket?.readyState===WebSocket.OPEN)bossCommand("inspect");
}
function openChallenge(map=expeditionBossMap()){
  selectedChallenge=challengeState?.token?challengeState.map:map;
  const existing=gameWindows.get("boss");
  inspectChallenge();
  openPanel("boss");
  existing?.render();
}
function refreshChallenge(){
  const win=gameWindows.get("boss");
  if(!win)return;
  const focus=document.activeElement,action=focus?.dataset.bossAction,map=focus?.dataset.arena;
  const scroll=win.body.scrollTop;
  win.render();
  win.body.scrollTop=scroll;
  if(!action&&!map)return;
  const target=map?win.body.querySelector('[data-arena="'+map+'"]'):win.body.querySelector('[data-boss-action="'+action+'"]');
  (target&&!target.disabled?target:win.body.querySelector('.boss-choice[aria-pressed=true]:enabled')||win.el).focus({preventScroll:true});
}
function challengeMessage(msg){
  if(msg.type==="bossTravel"){
    challengeState=null;selectedChallenge=challengeMaps[0];
    if(msg.visit && expeditionMaps.includes(msg.map))return beginLocalVisit(msg.map,msg.visit);
    if(regions[msg.map]?.bossId!=null && roomId!==msg.map && !hero.downed){
      closeWindow("boss");enter(msg.map,regions[msg.map].portals[0].to);
    }
    return;
  }
  if(msg.type==="bossQueueEnd"){
    if(challengeState?.token===msg.token){challengeState=null;inspectDue=0;refreshChallenge();}
    notice(msg.message);return;
  }
  if(!msg.token && msg.map!==selectedChallenge)return;
  const invited=msg.token && msg.token!==challengeState?.token;
  const expired=challengeState?.rows.some(r=>r.readyAt>challengeState.now && r.readyAt<=msg.now);
  const changed=expired||!challengeState||["token","map","who","rows","cooldowns"].some(k=>JSON.stringify(msg[k])!==JSON.stringify(challengeState[k]));
  selectedChallenge=msg.map;challengeState=msg;challengeClock=Date.now()-msg.now;
  if(invited){openChallenge(msg.map);return;}
  if(changed)refreshChallenge();
}
function bossSeconds(until){
  const s=Math.max(0,Math.ceil((until+challengeClock-Date.now())/1000));
  return s?Math.floor(s/60)+":"+String(s%60).padStart(2,"0"):"可入場";
}
function challengeStatus(parent,until,add){
  const el=add("small",bossSeconds(until),parent);el.dataset.until=until;return el;
}
function drawBossChallenges({body,add,btn}){
  const root=add("div","",body,"boss-challenges");
  if(!inTownHub()){add("small","回城後可預約挑戰",root);return;}
  const hunt=expeditionMaps.includes(selectedChallenge),state=challengeState,area=regions[selectedChallenge];
  // A regular team hunt shares the invitation protocol but keeps its own destination.
  const dialog=body.closest(".game-window"),title=hunt?"組隊出發":windowTitles.boss;
  dialog.setAttribute("aria-label",title);
  dialog.querySelector("h2").textContent=title;
  dialog.querySelector("header button").setAttribute("aria-label","關閉"+title);
  dialog.querySelector("header img").src=hunt?"assets/world/hud-map.webp":bossArt(selectedChallenge);
  const nav=add("div","",root,"arena-list");
  for(const map of hunt?[selectedChallenge]:challengeMaps){
    const region=regions[map],boss=catalog.monsters[region.bossId];
    const button=btn("",()=>{
      if(hunt){closeWindow("boss");return openExpedition();}
      selectedChallenge=map;
      inspectChallenge();
      refreshChallenge();
    },nav,"boss-choice");
    button.dataset.arena=map;
    button.disabled=!!state?.token&&(hunt||map!==state.map);
    button.setAttribute("aria-pressed",String(map===selectedChallenge));
    button.style.setProperty("--arena-scene",'url("'+storyScenes[landscapeKey(map)].src+'")');
    if(hunt){
      add("b",region.name,button);
      if(!state?.token)add("small","更換地圖",button);
      continue;
    }
    add("span","Lv."+boss.level,button,"arena-level");
    const art=add("img","",button);art.src=bossArt(map);art.alt="";
    add("span",region.area,button,"arena-region");
    add("b",boss.name,button);
    if(hero.level<region.minLevel)add("small","Lv."+region.minLevel+" 開放",button,"locked");
    else if(state)challengeStatus(button,state.cooldowns[map],add);
    else add("small","…",button);
  }
  if(Date.now()>=inspectDue)inspectChallenge();
  const info=add("section","",root,"arena-party");
  info.setAttribute("aria-label","隊伍成員");
  if(!state||state.map!==selectedChallenge){
    add("small",roomSocket?.readyState===WebSocket.OPEN?"讀取隊伍中…":"連接地圖中…",info).setAttribute("role","status");
    return;
  }
  const roster=add("div","",info,"challenge-roster");
  for(const [i,row] of state.rows.entries()){
    const slot=add("div","",roster,"challenge-member");
    const img=add("img","",slot);img.alt="";
    img.src=actorPortrait(row.template || "male");
    const member=add("b",(i===0?"♛ ":"")+row.name,slot);
    member.title=(i===0?"隊長 · ":"")+row.name;
    if(row.readyAt>state.now)challengeStatus(slot,row.readyAt,add);
    else add("small",row.levelBlocked?"未滿 Lv."+area.minLevel:row.inBoss?"副本中":!row.online?"離線":row.down?"已倒下":row.ok?"✓ 已就緒":state.token?"待確認":"可入場",slot);
  }
  const actions=add("div","",info,"challenge-actions");
  const action=(label,key,disabled)=>{const b=btn(label,()=>bossCommand(key),actions);b.dataset.bossAction=key;b.disabled=disabled;};
  const blocked=r=>(!hunt && hero.level<area.minLevel)||r.levelBlocked||!r.online||r.down||r.inBoss||r.readyAt>state.now;
  if(!state.token){
    if(state.who===0)action(hunt?"邀請全隊":"預約戰鬥","register",blocked(state.rows[0])||state.rows.some(r=>!r.online));
    else add("small","由隊長預約戰鬥",actions);
  }else{
    if(state.who===0)action(hunt?"全隊出發":"進入副本","start",state.rows.some(r=>blocked(r)||!r.ok));
    else action(state.rows[state.who].ok?"✓ 已確認":"確認 OK","confirm",state.rows[state.who].ok||blocked(state.rows[state.who]));
    action(state.who===0?"取消預約":"婉拒","cancel",false);
  }
}
setInterval(()=>{
  updateEncounterClock();
  const root=gameWindows.get("boss")?.body;
  if(!root||!inTownHub())return;
  for(const label of root.querySelectorAll("[data-until]"))label.textContent=bossSeconds(Number(label.dataset.until));
  if(Date.now()>=inspectDue)inspectChallenge();
},500);
const bossMeter=document.getElementById("boss-hud"),bossTimer=document.getElementById("boss-timer");
let bossTimeEnd=0,bossWon=false;
function playablePortals(){
  if(room.tutorial){
    const complete={learnMove:hero.lesson>=3,learnAttack:hero.lesson>=5,
      learnCombat:combatLessonDone(hero),learnGuild:!!hero.firstProfession};
    if(!complete[roomId])return [];
  }
  return room.bossId!=null && !bossWon ? [] : room.portals;
}
function syncEncounterClock(message){
  if(room.bossId==null)return;
  const cleared=message.bossCleared===true;
  if(cleared!==bossWon)gameAudio.setZone(room,cleared);
  bossWon=cleared;
  bossTimeEnd=Number.isFinite(message.bossDeadline)&&Number.isFinite(message.serverNow)
    ? performance.now()+(message.bossDeadline-message.serverNow) : 0;
  updateEncounterClock();
}
function updateEncounterClock(){
  if(bossMeter.hidden || !bossTimeEnd || bossWon){bossTimer.hidden=true;return;}
  bossTimer.hidden=false;
  const left=Math.max(0,Math.ceil(Math.round(bossTimeEnd-performance.now())/1000));
  const label=Math.floor(left/60)+":"+String(left%60).padStart(2,"0");
  if(bossTimer.textContent!==label){bossTimer.textContent=label;bossTimer.setAttribute("aria-label","剩餘 "+label);}
  bossTimer.classList.toggle("urgent",left<=60);
}
function exitTimedOutBoss(){
  if(room.bossId==null)return;
  const point=returnDestination("town");
  if(hero.downed){hero.downed=null;hero.hp=Math.max(1,Math.ceil(stats().hp*.30));}
  clear();enter(point.room,null,point);showRescueStatus();
  notice("挑戰時間到，全隊返回新手村");
}
function syncBossMeter(){
  if(room.bossId==null || !sharedInstance){bossMeter.hidden=true;return;}
  const type=catalog.monsters[room.bossId],m=mobs.find(m=>m.type.id===type.id);
  bossMeter.hidden=false;
  if(m)bossMeter.dataset.maxHp=m.type.hp;
  const maxHp=m?.type.hp || Number(bossMeter.dataset.maxHp) || type.hp;
  const hp=m?.hp??0,art=bossMeter.querySelector("img");
  const url=bossArt(roomId);if(art.getAttribute("src")!==url)art.src=url;
  const title=bossMeter.querySelector("strong");
  const stage=m?.finale?"immune":m?.recoverUntil>time?"open":m?.finales?"second":"";
  const timer=m?.finale ? Math.ceil(m.finale.left) : "";
  const key=type.id+"/"+stage+"/"+timer;
  if(title.dataset.monster!==key){
    title.dataset.monster=key;
    bossMeter.dataset.phase=stage;
    const state=stage==="immune"?"無敵 "+timer+"秒":stage==="open"?"破綻":"";
    title.textContent=type.name+(stage?" Ⅱ":"")+(state?" · "+state:"");
    if(stage==="immune" && m.finale.left>7)gameAudio.chime(m.finale.art);
    const icon=monsterElementIcon(type.element);
    if(icon) title.prepend(icon);
  }
  bossMeter.querySelector("span").textContent=hp.toLocaleString()+" / "+maxHp.toLocaleString();
  bossMeter.querySelector("i").style.width=(100*hp/maxHp)+"%";
}
