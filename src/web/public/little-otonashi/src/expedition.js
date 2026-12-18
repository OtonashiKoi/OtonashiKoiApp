// A destination is a field, never a village door, tutorial or queued arena.
const expeditionMaps = Object.keys(regions).filter(id => regions[id].zone && regions[id].bossId == null);
function huntAreaState(map){
  const group=areaLords(map),index=areaLordPools.indexOf(group);
  const done=hero.huntClears||[],prev=areaLordPools[index-1]?.[0];
  const cleared=done.includes(group[0]);
  const locked=!cleared && !!prev && !done.includes(prev);
  const status=locked?"通關"+regions[prev].area+"開放":cleared?"已通關 · 自由狩獵":"首通後回城";
  return {cleared,locked,status};
}
function currentExpeditionTicket() {
  return typeof localHunt!=="undefined" && localHunt?.ticket.map===roomId ? localHunt.ticket : null;
}
function leadingExpedition() {
  const t=currentExpeditionTicket();
  return t && t.roster.length>1 && t.leaderIndex===t.index;
}
function expeditionBossMap() {
  return challengeMaps.includes(selectedChallenge)?selectedChallenge:challengeMaps[0];
}
function openExpedition() {
  openPanel("map");
}
function teamExpeditionReady() {
  return typeof openTeamHunt === "function" && roomSocket?.readyState === WebSocket.OPEN && socketRoom === roomId;
}
function startExpedition(id, team=false) {
  if (!inTownHub() || !expeditionMaps.includes(id) || hero.downed || accountBusy || changingSession) return;
  if (challengeState?.token) {
    notice("請先取消目前的預約");
    return openChallenge(challengeState.map);
  }
  if(packFull())return notice("背包已滿，請先整理或存入倉庫");
  const access=huntAreaState(id);
  if(access.locked)return notice(access.status);
  if (team && !teamExpeditionReady()) return notice("連線後可組隊出發");
  closeWindow("map");
  if (team) return openTeamHunt(id);
  clear();
  enter(id, roomId);
  canvas.focus({preventScroll:true});
}
function returnFromExpedition() {
  if (!expeditionMaps.includes(roomId) || hero.downed || accountBusy || changingSession) return;
  closeWindow("map");
  clear();
  if(cloudExpedition && roomId===cloudExpedition.map)settleLocalVisit();
  else enter("town", roomId);
  canvas.focus({preventScroll:true});
}

// Mounted once so HUD refreshes and monster ticks cannot lose keyboard focus.
const expeditionBar = (() => {
  const bar = document.createElement("nav");
  bar.className = "expedition-bar";
  bar.setAttribute("aria-label","新手村快捷選單");
  bar.hidden = true;
  document.querySelector(".stage").append(bar);
  function shortcut(parent, id, title, src, click) {
    const button = document.createElement("button");
    button.type = "button";
    button.id = id;
    const art = document.createElement("img");
    art.src = src;
    art.alt = "";
    button.append(art,title);
    button.onclick = click;
    parent.append(button);
    return button;
  }
  shortcut(bar,"expedition-open","戰鬥地圖","assets/world/hud-map.webp",openExpedition);
  const boss = shortcut(bar,"expedition-boss","BOSS 挑戰","assets/world/hud-gear.webp",()=>openChallenge(expeditionBossMap()));
  shortcut(bar,"expedition-market","交易",coinArt,()=>openPanel("trade"));
  shortcut(bar,"expedition-ranking","排行榜",MonsterMaterials[9][0].icon,()=>openPanel("ranking"));
  const home = shortcut(document.querySelector(".mini"),"expedition-home","回城結算",
    villageArt("house","quest"),()=>leadingExpedition() || loot.length ? openExpedition() : returnFromExpedition());
  home.hidden = true;
  const progress=document.createElement("progress");
  progress.max=100;progress.hidden=true;
  progress.setAttribute("aria-label","狩獵結算進度");
  document.querySelector(".stage").append(progress);
  progress.className="hunt-progress";
  return {bar,boss,home,progress};
})();
function huntProgress(value){
  const el=expeditionBar.progress;
  el.hidden=value==null;
  el.value=value??0;
  el.title="驗證狩獵紀錄 "+el.value+"%";
}
function syncExpedition() {
  const {bar,boss,home} = expeditionBar;
  const show = inTownHub();
  if (show && bar.hidden) {
    prepareHuntWorker();
    boss.querySelector("img").src = bossArt(challengeMaps[0]);
  }
  bar.hidden = !show;
  home.hidden = !expeditionMaps.includes(roomId) || !!hero.downed;
}
// Ordinary spawns exclude the previous species. The stationary share of
// species i is proportional to w_i * (sum(w) - w_i), not its raw weight.
function mapPopulation(region){
  const weights=Object.entries(region.spawnWeights);
  const total=weights.reduce((s,[,w])=>s+w,0);
  const rows=weights.map(([id,w])=>({id:+id,name:catalog.monsters[id].name,weight:w*(total-w)}));
  const sum=rows.reduce((s,r)=>s+r.weight,0);
  return rows.sort((a,b)=>b.weight-a.weight).map(r=>({...r,pct:(r.weight*100/sum).toFixed(1)}));
}
function drawHuntLayout(canvas,region){
  canvas.width=360;canvas.height=148;
  const g=canvas.getContext("2d"),sx=344/region.width,sy=.67;
  const X=x=>8+Math.round(x*sx),Y=y=>8+Math.round((y-80)*sy);
  for(const [x,top,end] of region.ropes){
    const h=Y(end)-Y(top)+4;
    g.fillStyle="#5f3823";g.fillRect(X(x)-2,Y(top),5,h);
    g.fillStyle="#ffd580";g.fillRect(X(x)-1,Y(top),3,h);
  }
  for(const [x,y,w] of [...region.ledges,[0,groundY,region.width]]){
    const l=X(x),t=Y(y),width=X(x+w)-l;
    g.fillStyle="#101e2f";g.fillRect(l-2,t-2,width+4,11);
    g.fillStyle=region.theme==="city"?"#ab9dc7":"#449985";g.fillRect(l,t,width,7);
    g.fillStyle=region.theme==="city"?"#f4e4ff":"#dcffb9";g.fillRect(l,t,width,3);
  }
}
function renderExpedition({body,add,btn,showPanel},state) {
  const summary=huntReports.get(body);
  if (summary) return renderHuntSummary({body,add,btn},summary);
  if (!inTownHub()) {
    const banner = add("section","",body,"expedition-exit");
    const image = add("img","",banner);
    image.alt = "";
    image.src = storyScenes[landscapeKey(roomId)].src;
    add("strong",room.name,banner);
    if (hero.downed || room.bossId != null) {
      add("span",hero.downed ? "角色已倒下" : bossWon ? "請從出口返回新手村" : "BOSS 挑戰中",banner);
    } else {
      if (leadingExpedition()) add("strong","提前回城會將隊長交給其他在線隊員",banner);
      if (loot.length) add("span","地上還有未撿取的物品，回城後將消失。",banner);
      else if (currentExpeditionTicket()) add("span","回城將結算經驗與已拾取的道具。",banner);
      const actions = add("div","",banner);
      btn("繼續戰鬥",()=>closeWindow("map"),actions);
      btn(leadingExpedition()?"交接並回城":"回城結算",returnFromExpedition,actions,"expedition-confirm");
    }
    return;
  }
  const header=add("div","",body,"expedition-heading");
  const modes=add("div","",header,"expedition-modes");
  const team=state.team===true && teamExpeditionReady();
  for (const [isTeam,label] of [[false,"單人狩獵"],[true,"組隊出發"]]) {
    const option=btn(label,()=>{
      state.team=isTeam;
      showPanel();
      body.querySelector('.expedition-modes [aria-pressed="true"]').focus({preventScroll:true});
    },modes);
    if (isTeam && !teamExpeditionReady()) {
      option.disabled=true;
      option.title="連線後可組隊出發";
    }
    option.setAttribute("aria-pressed",String(team===isTeam));
  }
  add("span","Lv." + hero.level,header);
  const boss=btn("BOSS 挑戰",()=>{closeWindow("map");openChallenge(expeditionBossMap());},header);
  const art=add("img","",boss);
  art.alt="";
  art.src=bossArt(expeditionBossMap());
  const grid=add("section","",body,"expedition-grid");
  const tip=add("aside","",body,"talent-tooltip expedition-tip");
  tip.id="expedition-field-tip";tip.setAttribute("role","tooltip");
  tip.setAttribute("popover","manual");
  if(!tip.showPopover)tip.hidden=true;
  for (const id of expeditionMaps) {
    const region=regions[id], rows=mapPopulation(region);
    const leaders=areaLords(id).map(k=>huntLords[k].name).join("、");
    const tile=btn("",()=>startExpedition(id,team),grid,"expedition-tile");
    tile.dataset.region=id;
    const {cleared,locked,status}=huntAreaState(id);
    tile.disabled=locked;
    tile.dataset.progress=locked?"locked":cleared?"cleared":"first";
    const badge=add("span",locked?"":cleared?"✓":"★",tile,"area-pass");
    badge.setAttribute("aria-hidden","true");
    tile.setAttribute("aria-label",(team?"組隊":"單人")+" · "+region.name+" · "+status);
    tile.title=region.name+" · "+status+"\n一般怪出沒占比（約）\n"+
      rows.map(r=>r.name+"　"+r.pct+"% · BASE "+catalog.monsters[r.id].exp+" · JOB "+catalog.monsters[r.id].jobExp).join("\n")+"\n滿 150 隻隨機出現一位領主\n"+leaders;

    const image=add("img","",tile,"expedition-scene");
    image.src=storyScenes[landscapeKey(id)].src;
    image.alt="";
    const preview=add("canvas","",tile,"expedition-layout");
    preview.setAttribute("aria-hidden","true");
    drawHuntLayout(preview,region);
    const portrait=add("canvas","",tile,"expedition-monster");
    portrait.width=156;portrait.height=124;
    portrait.setAttribute("aria-hidden","true");
    portrait.getContext("2d").drawImage(storyMonsterSheet(rows[0].id),18,24,156,124,0,0,156,124);
    add("small",status,tile);
    add("strong",region.name,tile);
    if(region.cache) {
      const chest=add("img","",tile,"expedition-cache");
      const opened=hero.journey?.["opened-"+id];
      chest.src=storyScenes[opened?"open":"closed"].src;
      chest.alt="";
      tile.title+=opened?" ｜ 寶箱已開啟":" ｜ 寶箱未開啟";
    }
    tile.setAttribute("aria-description",tile.title);
    tile.removeAttribute("title");
    attachTreeTip(tile,tip,box=>{
      add("strong",region.name+" · "+region.route,box);
      add("small",cleared?"任一隊員首次通關，全隊結算回城":"擊倒任一領主，全隊通關並回城結算",box);
      const labels=add("div","",box,"map-species map-yield");
      for(const label of ["一般怪物","出沒率","BASE","JOB"])add("span",label,labels);
      for(const row of rows){
        const line=add("div","",box,"map-species");
        const icon=add("canvas","",line);
        icon.width=156;icon.height=124;
        icon.getContext("2d").drawImage(storyMonsterSheet(row.id),18,24,156,124,0,0,156,124);
        const monster=catalog.monsters[row.id];
        add("span",row.name,line);add("b",row.pct+"%",line);
        add("b",monster.exp.toLocaleString(),line);add("b",monster.jobExp.toLocaleString(),line);
      }
      add("small","擊倒 150 隻，隨機出現一位領主",box);
      add("p",leaders,box);
      if(region.cache)add("small",hero.journey?.["opened-"+id]?"寶箱已開啟":"寶箱未開啟",box);
    });
  }
}

// The report is bound to one window. Gear, chat and gamepad focus continue to use
// the regular window stack. Reopening the map starts a new selection, never a claim.
const huntReports = new WeakMap();
const explainedReports = new Set();
function firstSettlement(){
  const key="story-first-settlement:"+hero.fieldCharacter;
  if(explainedReports.has(key))return false;
  explainedReports.add(key);
  try{
    if(localStorage.getItem(key))return false;
    localStorage.setItem(key,"1");
  }catch{}
  return true;
}
function showHuntSummary(summary,map) {
  if (!inTownHub() || !summary || !expeditionMaps.includes(map)) return;
  closeWindow("map");
  openExpedition();
  const win=gameWindows.get("map");
  if (!win) return;
  huntReports.set(win.body,{summary,map,explain:!summary.forfeit && firstSettlement()});
  const title="狩獵結算 · 已入帳";
  win.el.setAttribute("aria-label",title);
  win.el.querySelector("h2").textContent=title;
  win.el.querySelector("header button").setAttribute("aria-label","關閉"+title);
  win.render();
}
function renderHuntSummary({body,add,btn},{summary,map,explain}) {
  const report=add("section","",body,"expedition-report");
  const title=add("div","",report,"expedition-results");
  const art=add("img","",title);
  art.src=storyScenes[landscapeKey(map)].src;
  art.alt="";
  const monster=add("canvas","",title);
  monster.width=156;monster.height=124;
  monster.getContext("2d").drawImage(storyMonsterSheet(summary.lastLord??mapPopulation(regions[map])[0].id),18,24,156,124,0,0,156,124);
  add("strong",regions[map].name,title);
  add("b",summary.forfeit?"本場未獲得獎勵":"擊倒 "+summary.kills.toLocaleString()+" 隻",title);
  if(summary.firstClear)add("b",summary.unlocked?"首通成功 · 開放"+regions[summary.unlocked].area+"全區":"首通成功 · 本區可自由狩獵",title);
  if (!summary.forfeit) {
    if(explain){
      const note=add("div","",report,"vg-report");
      const icon=add("img","",note);
      icon.src="assets/world/hud-bag.webp";icon.alt="";
      add("span","經驗已計入角色，撿到的道具已放進背包，不用再領取。",note);
    }
    const totals=add("div","",report,"expedition-totals");
    for (const [label,value,icon] of [["BASE",summary.xp,"assets/world/hunt-xp.webp"],["JOB",summary.jobXp||0,hero.gear.job_eq?skillIcon(hero.gear.job_eq):"assets/world/hunt-xp.webp"],["拾取素材",summary.drops.filter(([id])=>FieldLoot.materials[id]).reduce((sum,[,n])=>sum+n,0),catalog.items["produce-0-0"].icon]]) {
      const metric=add("div","",totals);
      const image=add("img","",metric);
      image.alt="";image.src=icon;
      add("span",label,metric);
      add("strong","+"+value.toLocaleString(),metric);
    }
    if (summary.drops.length) {
      const bag=add("div","",report,"expedition-rewards");
      bag.setAttribute("aria-label","已放入背包");
      for (const [id,n] of summary.drops) {
        const item=catalog.items[id];
        const cell=add("div","",bag);
        cell.title=item?.name || "道具";
        if(item?.enchantments?.length){
          cell.dataset.quality=String(equipmentQuality(item));
          cell.tabIndex=0;
          cell.onpointerenter=cell.onfocus=()=>showInspection(cell,id);
          cell.onpointerleave=cell.onblur=()=>deferInspectionClose();
          cell.setAttribute("aria-label",cell.title+" · "+item.enchantments.map(e=>enchantFact(e).text).join("、"));
          cell.removeAttribute("title");
        }
        const icon=add("img","",cell);
        icon.alt="";icon.src=item?.icon || "assets/world/hud-bag.webp";
        add("span",item?.name||"道具",cell);
        add("b","×"+n.toLocaleString(),cell);
      }
    }
  }
  const actions=add("div","",report,"expedition-actions");
  btn("關閉",()=>closeWindow("map"),actions);
  if(!huntAreaState(map).locked)btn("單人再戰",()=>startExpedition(map),actions);
  btn("選擇地圖",()=>{closeWindow("map");openExpedition();},actions);
}
