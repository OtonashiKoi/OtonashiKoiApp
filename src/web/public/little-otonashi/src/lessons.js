// The practice bow is a field prop, never an inventory item.
const lessonBells=[{x:151,y:213,ring:0},{x:300,y:213,ring:0}];
const lessonPanel=document.createElement("aside");
lessonPanel.id="lesson";lessonPanel.hidden=true;
lessonPanel.setAttribute("role","status");
document.querySelector("main").append(lessonPanel);
function practiceBells(shot){
  if(roomId==="snow")return bells;
  if(roomId!=="learnAttack")return [];
  if(shot && hero.lesson===4)return [lessonBells[1]];
  return !shot && hero.lesson===3?[lessonBells[0]]:[];
}
function advanceLesson(next){
  if(!room.tutorial || next!==hero.lesson+1)return;
  hero.lesson=next;
  if(roomId==="learnMove" && next>=2)hero.mapEntry={room:roomId,x:p.x,y:p.y};
  save();refreshLesson();
  if(roomId==="learnAttack")syncHUD();
}
function refreshLesson(){
  let keys=[],goal;
  const entry=room.portals[0],at=atPortal(entry);
  if(roomId==="learnMove" && hero.lesson<3){
    if(hero.lesson===0){keys=["right"];goal="向右移動";}
    else if(hero.lesson===1 || p.ground && p.y===groundY){keys=["jump"];goal="跳上第一層平台";}
    else if(p.rope){keys=["up"];goal="按住向上，爬到繩頂";}
    else {keys=["jump","up"];goal="站在繩下，跳起按住上";}
  }else if(roomId==="learnAttack" && hero.lesson<5){
    const shot=hero.lesson===4,dx=lessonBells[shot?1:0].x-p.x;
    keys=[shot?"weaponAttack":"attack"];
    goal=shot?"練習弓 · 站穩用遠攻射中遠鈴":"近身普攻 · 靠近敲響金鈴";
    if(dx*p.dir<0)goal="轉身面向金鈴 · "+goal;
  }else if(roomId==="learnCombat" && !combatLessonDone(hero)){
    keys=["attack"];
    goal="擊倒"+lessonTarget().name+" "+((hero.trainingKills||0)%3)+"/3　·　Lv."+hero.level+"/3";
  }else if(guildTrialActive()){
    goal=firstBadges.get(hero.gear.job_eq)+" · 滿級試用 · 消耗 0 MP";
  }else if(roomId==="learnGuild" && !hero.firstProfession){
    goal=padActive?"按 R3 與櫃檯交談":"點選冒險協會櫃檯，選擇職業";
  }else{
    keys=["up"];goal=(at?"進入":"前往")+" · "+regions[entry.to].name;
  }
  const keyText=keys.map(key=>padActive && key==="right"?"→":actionHint(key)).join(" ＋ ");
  const signature=roomId+hero.lesson+keyText+goal;
  if(!lessonPanel.hidden && lessonPanel.dataset.step===signature)return;
  lessonPanel.toggleAttribute("data-enrolled",roomId==="learnGuild" && !!hero.firstProfession);
  lessonPanel.hidden=false;
  lessonPanel.dataset.step=signature;lessonPanel.replaceChildren();
  const progress=roomId==="learnGuild"?7:roomId==="learnMove"?Math.min(3,hero.lesson+1):roomId==="learnAttack"?Math.min(5,hero.lesson+1):6;
  for(const [tag,text] of [["small",guildTrialActive()?"":progress+" / 7"],["kbd",keyText],["b",goal]]){
    if(!text)continue;
    const el=document.createElement(tag);el.textContent=text;lessonPanel.append(el);
  }
  if(guildTrialActive()){
    const back=document.createElement("button");
    back.textContent="結束試用";
    back.onclick=()=>openPanel("quest");
    lessonPanel.append(back);
  }
}
function drawLessonBells(){
  for(const [i,b] of lessonBells.entries()){
    const x=b.x-cam;
    drawBellStand(b);
    if(hero.lesson>i+3)glint(x,groundY-42,3,"#98ffe1");
  }
  if(hero.lesson===5)labelPlate(regions.learnCombat.name,room.portals[0].x-cam,groundY-53);
}
function drawLessonPointer(){
  let {x,y}=room.portals[0];y-=61;
  if(roomId==="learnMove"){
    if(hero.lesson===0){x=117;y=groundY-22;}
    else if(hero.lesson===1 || (p.ground && p.y===groundY)){x=165;y=199;}
    else if(hero.lesson===2){x=248;y=112;}
  }
  if(roomId==="learnAttack" && hero.lesson<5){x=lessonBells[hero.lesson-3].x;y=groundY-58;}
  if(roomId==="learnCombat" && !combatLessonDone(hero)){
    const target=mobs.find(m=>m.hp>0);
    if(!target)return;
    x=target.x;y=target.y-target.h-18;
  }
  if(guildTrialActive())return;
  if(roomId==="learnGuild"){
    if(!hero.firstProfession){x=townNpcs.quest.npcX;y=groundY-88;}
    else y=groundY-84;
  }
  x=Math.round(clamp(x-cam,12,view.width-12));y=Math.round(y+Math.sin(time*4)*2);
  for(let i=0;i<6;i++){
    rect(x-7+i,y+i,15-2*i,2,"#754524");
    rect(x-5+i,y+i,11-2*i,1,i<2?"#fff9bc":"#ffce50");
  }
}
const firstWeapons={job_tactician_v1:"sword_1h",job_barrier_mage_v1:"staff_1h"};
function beginnerWeapon(q){
  const type=firstWeapons[q.rewardItemId]||q.unlockWeaponTypes[0];
  return Object.keys(catalog.items).find(id=>{
    const i=catalog.items[id];return i.weapon===type && i.tier==="D" && i.name.startsWith("木製") && !i.baseId;
  });
}
function enrolFirstJob(q){
  const id=q.rewardItemId,weapon=beginnerWeapon(q);
  const returning=atGuildDesk() && hero.lesson===7;
  if((!returning && (roomId!=="learnGuild" || !combatLessonDone(hero) || hero.lesson!==5)) || guildTrialActive() || hero.firstProfession || hero.gear.job_eq ||
      q.isT2Trial || !townData.jobs.includes(q) || hero.claimed[q.id] || !firstBadges.has(id) ||
      !weapon || !canUseJobWeapon(id,catalog.items[weapon].weapon))return false;
  hero.firstProfession=id;hero.lastProfession=id;hero.claimed[q.id]=true;
  if(hero.gear.weapon && hero.gear.weapon!==weapon)put(hero.gear.weapon);
  if(hero.gear.weapon!==weapon && weapon===starterId && hero.bag[weapon])put(weapon,-1);
  hero.gear.weapon=weapon;hero.gear.job_eq=id;
  hero.badgeExp[id]??=0;
  hero.hp=stats().hp;hero.mp=stats().maxMp;
  const potions=5;
  put(manaPotionId,potions);
  if(returning)save();else advanceLesson(6);
  syncHUD();closeWindow("quest");
  fieldChat.recordLoot([[manaPotionId,potions]]);
  notice(firstBadges.get(id)+" · 已裝備"+catalog.items[weapon].name+" · 取得"+catalog.items[manaPotionId].name+" ×"+potions);
  return true;
}
function enrolmentDesk({body,add,btn,showPanel},state){
  if(hero.firstProfession){
    add("strong",firstBadges.get(hero.firstProfession)+"，歡迎加入冒險協會！",body);
    add("p","從左側出口到新手村，點「戰鬥地圖」選擇草叢。",body);
    return;
  }
  const jobs=townData.jobs.filter(q=>!q.isT2Trial && firstBadges.has(q.rewardItemId));
  const grid=add("div","",body,"guild-jobs");
  const choice=jobs.find(q=>q.id===(state.choice||guildChoice))||jobs[0];
  for(const q of jobs){
    const id=q.rewardItemId;
    const option=btn("",()=>{state.choice=q.id;showPanel();body.querySelector('[data-job="'+id+'"]').focus({preventScroll:true});},grid);
    option.dataset.job=id;option.setAttribute("aria-pressed",String(choice===q));
    const img=add("img","",option);img.src=skillIcon(id);img.alt="";
    add("b",firstBadges.get(id),option);
  }
  const id=choice.rewardItemId,weapon=catalog.items[beginnerWeapon(choice)];
  const card=add("div","",body,"guild-kit");
  const img=add("img","",card);img.src=weapon.icon;img.alt="";
  add("strong",weapon.name,card);
  if(roomId==="learnGuild")btn("滿級試用",()=>startGuildTrial(choice),card,"guild-try");
  const job=firstBadges.get(id);
  btn("成為"+job,()=>{
    if(confirm("確定成為"+job+"？"+(gmJobSwap()?"":"\n職業選定後固定。想玩其他職業，請建立新角色。")))enrolFirstJob(choice);
  },card,"guild-confirm");
  add("small",gmJobSwap()?"GM · 可切換已持有職業":"職業選定後固定 · JOB 上限 "+StoryJobs.cap,body,"job-binding");
  const icons=add("div","",body,"guild-actions");
  for(const slot of skillDisplayOrder){
    const sk=catalog.items[id].jobSkills[slot];
    if(!sk)continue;
    const item=add("div","",icons),icon=add("img","",item);
    icon.src=skillIcon(id,sk);icon.alt="";item.title=describeNode(id,sk,1).effect;
    add("small",sk.name,item);
    add("small",sk.role==="attack1"?"入職習得":"技能點學習",item,"guild-learn");
  }
}

// The third field is private. Only these six kills give practice experience.
const lessonTargets=[0,2];
function lessonTarget(){return catalog.monsters[lessonTargets[(hero.trainingKills||0)<3?0:1]];}
function spawnLessonEnemy(){
  const n=hero.trainingKills||0,alive=mobs.filter(m=>m.hp>0);
  if(n>=6 || alive.length>=Math.min(2,3-n%3))return;
  const spawn=[184,338,440,120,255].find(x=>Math.abs(x-p.x)>77 && alive.every(m=>Math.abs(x-m.x)>70));
  if(spawn)spawnLocalMonster(lessonTarget(),[spawn,groundY,spawn-52,spawn+52]);
}
function lessonDefeat(m){
  const n=hero.trainingKills||0;
  if(n>=6 || m.credited || m.type!==lessonTarget())return;
  m.credited=true;
  hero.trainingKills=n+1;
  // Split the remaining XP to this wave's target level without rounding loss.
  const endLevel=n<3?2:3;
  let needed=-hero.exp;
  for(let lv=hero.level;lv<endLevel;lv++)needed+=catalog.levels[lv-1];
  const xp=Math.max(0,Math.ceil(needed/(3-n%3)));
  if(gainXP(xp)){
    notice("升到 Lv."+hero.level+"！");
    spark(p.x,p.y-28,"#ffdc71",24);
  }
  if(xp)stamp({experience:xp});
  spawnIn=.7;
  save();syncHUD();refreshLesson();
}

// Keep the real character untouched even if the tab closes mid-cast.
let guildChoice;
function resetGuildArena(weaponReadyAt=0){
  clear();
  resetWeaponSkill(weaponReadyAt);
  mobs=[];dice=[];sparks=[];floaters=[];
  supportWaves.length=strikes.length=swingTrail.length=activeCastSeals.length=techniqueBolts.length=techniqueTrails.length=techniqueImpacts.length=0;
  buffs={};jobBuffs.clear();jobTimers.clear();preparedReroll=null;
  Object.assign(p,{x:108,y:groundY,dir:1,ground:true,vx:0,vy:0,wind:0,jumpQueued:0,at:0,
    skillCue:null,badgeAction:null,nextAttackAt:0,castRecoveryUntil:0,shot:false,contactHold:0});
  cam=cameraFor(p.x-view.width*.39);
}
function startGuildTrial(q){
  if(roomId!=="learnGuild" || !combatLessonDone(hero) || hero.firstProfession || guildTrialActive() || accountBusy ||
    !townData.jobs.includes(q) || q.isT2Trial || !firstBadges.has(q.rewardItemId))return;
  const id=q.rewardItemId,weapon=beginnerWeapon(q);
  if(!weapon || !canUseJobWeapon(id,catalog.items[weapon].weapon))return;
  const preview=structuredClone(hero);
  for(const mode of [...gameWindows.keys()])closeWindow(mode,false);
  guildChoice=q.id;
  finishMelee();
  guildPractice={original:hero,timers:new Map(jobTimers),nextAttack:p.nextAttackAt,weaponReadyAt:time+weaponSkillCooldown(),
    target:{x:168,y:211,ring:0}};
  hero=preview;
  hero.gear={weapon,job_eq:id};
  hero.badgeExp[id]=rules.totalExpForLevel?.(20) ?? 228;
  hero.jobXp={...hero.jobXp,[id]:StoryJobs.threshold(StoryJobs.cap)};
  hero.hp=stats().hp;hero.mp=stats().maxMp;
  resetGuildArena();
  const target=guildPractice.target;
  mobs.push({practiceBell:target,serial:++spawnSerial,x:target.x,y:groundY-3,h:33,bodyRadius:11,
    hp:1,type:{...catalog.monsters[0],name:"試招鈴",hp:1,dodge:0,def:0},engaged:true,phase:0,hurt:0,dir:1});
  syncHUD();refreshLesson();canvas.focus({preventScroll:true});
}
function endGuildTrial(){
  if(!guildTrialActive())return;
  for(const mode of [...gameWindows.keys()])closeWindow(mode,false);
  const {original,timers,nextAttack,weaponReadyAt}=guildPractice;
  hero=original;guildPractice=null;
  resetGuildArena(weaponReadyAt);
  for(const [key,value] of timers)jobTimers.set(key,value);
  p.nextAttackAt=nextAttack;
  syncHUD();refreshLesson();
}
function drawGuildBell(){
  const target=guildPractice.target,x=target.x-cam;
  drawBellStand(target);
  labelPlate("試招鈴",x,groundY-53);
}
function drawBellStand(b){
  const x=b.x-cam;
  rect(x-12,groundY-37,3,37,"#724931");rect(x-13,groundY-38,24,4,"#aa6736");
  rect(x-12,groundY-37,21,1,"#ffca80");rect(x-1,groundY-34,2,8,"#643433");
  bell(b);
}

// Shown once on entering the second lesson. The hints use the player's bindings.
const weaponGuide=document.createElement("dialog");
weaponGuide.id="weapon-guide";
weaponGuide.setAttribute("aria-labelledby","weapon-guide-title");
document.querySelector("main").append(weaponGuide);
function dismissWeaponGuide(){
  if(!weaponGuide.open)return;
  // close events arrive on a later frame. Commit acknowledgement first.
  hero.weaponGuideRead=true;
  weaponGuide.close();
  clear();save();canvas.focus({preventScroll:true});
}
weaponGuide.oncancel=event=>{event.preventDefault();dismissWeaponGuide();};
function showWeaponGuide(){
  clear();
  weaponGuide.replaceChildren();
  const append=(host,tag,text)=>{
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    host.append(el);
    return el;
  };
  const title=append(weaponGuide,"h2","武器與攻擊");
  title.id="weapon-guide-title";
  const hint=append(weaponGuide,"p");
  append(hint,"kbd",actionHint("attack"));
  hint.append(" 近戰逐按　");
  append(hint,"kbd",actionHint("weaponSkill"));
  hint.append(" 近戰按住　");
  append(hint,"kbd",actionHint("weaponAttack"));
  hint.append(" 地面遠攻");
  const row=append(weaponGuide,"section");
  row.style.gridTemplateColumns="repeat(4,1fr)";
  for(const [label,name] of [["弓","木製弓"],["單手杖","木製單手法杖"],["雙手杖","木製雙手法杖"],["骰子","木製骰子"]]){
    const item=catalog.items[itemEntry(name)],cell=append(row,"div");
    const icon=append(cell,"img");icon.src=item.icon;icon.alt="";
    append(cell,"b",label);
    append(cell,"small",weaponSkillDefs[item.weapon].name);
    append(cell,"small","遠攻 "+(item.weapon==="bow"?"箭矢 ×1":mpCosts[item.weapon]+" MP"));
  }
  const order=append(weaponGuide,"p","先按 ");
  append(order,"kbd",actionHint("attack"));
  order.append(" 用木劍敲近鈴，再按 ");
  append(order,"kbd",actionHint("weaponAttack"));
  order.append(" 用練習弓射遠鈴。");
  const done=append(weaponGuide,"button",padActive?"A · 開始練習":"開始練習");
  done.autofocus=true;
  done.onclick=dismissWeaponGuide;
  weaponGuide.showModal();
}
