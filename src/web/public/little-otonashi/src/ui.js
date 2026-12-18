const byId = (id) => document.getElementById(id);
const gameWindows = new Map();
let zOrder = 0,
  msgTimer;
function notice(s) {
  byId("toast").textContent = s;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => (byId("toast").textContent = ""), 1700);
}
let playerMaxHp = 225, playerMaxMp = 0;
let hudBadge, hudRanks, hudWeapon, nextSkillHudTick = Infinity;
const attackSlots = ["fire", "rangedAttack"].map(id => {
  const button = byId(id);
  const countdown = document.createElement("small");
  countdown.className = "attack-countdown";
  countdown.setAttribute("aria-hidden", "true");
  button.append(countdown);
  return { button, countdown };
});
let nextAttackHudTick = Infinity;
function showMeleeWindow(button,match) {
  const s=match && p.melee;
  button.classList.toggle("linking",!!s);
  if(!s)return "";
  const left=s.until?clamp((s.until-time)/linkWindow,0,1):1;
  button.style.setProperty("--link-left",left.toFixed(3));
  return s.beat+"/"+s.count;
}
function updateAttackCooldown() {
  const tenths = Math.max(0, Math.ceil((p.nextAttackAt - time - 1e-9) * 10));
  const seconds = (tenths / 10).toFixed(1);
  for (const { button, countdown } of attackSlots) {
    const count=showMeleeWindow(button,button.id==="fire" && (p.melee?.action==="attack" || p.melee?.action==="skill2"));
    countdown.textContent = count || (tenths ? seconds + "秒" : "");
    button.classList.toggle("cooling",!!tenths && !count);
    const label = button.id === "fire" ? (button.dataset.name || "普通攻擊") : "遠程攻擊 · " + button.dataset.description;
    button.setAttribute("aria-label", count ? label+" "+count : tenths ? label + "，冷卻 " + seconds + " 秒" : label);
  }
  nextAttackHudTick = p.melee?.until ? time+.025 : tenths ? p.nextAttackAt - (tenths - 1) / 10 : Infinity;
}
function updateSkillCooldowns() {
  nextSkillHudTick = Infinity;
  const remainingArt=Math.ceil(weaponSkillCooldown()-1e-9);
  const artButton=byId("weaponSkill");
  artButton.querySelector("small").textContent=remainingArt>0?remainingArt+"秒":"";
  artButton.classList.toggle("cooling",remainingArt>0);
  if(remainingArt>0)nextSkillHudTick=weaponReadyAt-remainingArt+1;
  for (const button of byId("jobBar").children) {
    if (!button.dataset.skill) continue;
    const until = jobTimers.get(button.dataset.skill) || 0;
    const remaining = Math.max(0, Math.ceil(until - time));
    const count=showMeleeWindow(button,p.melee?.skill?.key===button.dataset.skill);
    if(count && p.melee.until)nextSkillHudTick=Math.min(nextSkillHudTick,time+.025);
    button.querySelector("small").textContent = count || (remaining ? remaining + "秒" : "");
    button.classList.toggle("cooling", remaining > 0 || button.dataset.weaponLocked === "true");
    button.setAttribute("aria-label", "施放" + button.querySelector("span").textContent +
      (button.dataset.weaponLocked === "true" ? "，需裝備" + jobWeaponLabel(hudBadge) : "") +
      (remaining ? "，冷卻 " + remaining + " 秒" : ""));
    if (remaining) nextSkillHudTick = Math.min(nextSkillHudTick, until - remaining + 1);
  }
}
// A single non-interactive overlay sits above the active shortcut.
const hotbarTip=document.createElement("aside");
hotbarTip.id="hotbar-tip";
hotbarTip.className="talent-tooltip";
hotbarTip.setAttribute("role","tooltip");
hotbarTip.setAttribute("popover","manual");
if(!hotbarTip.showPopover)hotbarTip.hidden=true;
document.body.append(hotbarTip);
function dismissHotbarTip(){
  if(hotbarTip.ownerNode)hideSkillTip(hotbarTip);
}
window.addEventListener("blur",dismissHotbarTip);
window.addEventListener("resize",dismissHotbarTip);
function hotbarDetails(button,sk){
  const box=hotbarTip;
  const add=(tag,text,parent=box)=>{
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  };
  const head=add("div","");
  const icon=add("img","",head);
  icon.alt="";
  icon.src=sk?skillIcon(hudBadge,sk):button.querySelector("img").src;
  const title=add("strong",button.querySelector("span").textContent,head);
  if(sk && !sk.fixedRank)add("span","Lv."+sk.rank,title);
  add("kbd",button.querySelector("kbd").textContent,head);
  if(sk){
    const family=equippedFamily(), count=comboSkills.has(sk.key) && meleeLengths[family];
    const cd=count || sk.role==="attack1"?meleeDelay(family,sk,stats().agi):sk.cooldownTurns;
    const cost=sk.mpCost+" MP　"+skillClockLabel(sk,cd);
    if(count)add("small","逐按 "+count+" 段 · 每套扣一次 MP · 收招後 "+linkWindow+" 秒內續按");
    add("small",cost);
    add("p",[activeText(sk),techniqueSpecialtyLabel(hudBadge,sk.key)].filter(Boolean).join(" · "));
    add("small",skillReachLabel(hudBadge,sk));
    const gear=add("small","需裝備"+jobWeaponLabel(hudBadge));
    if(button.dataset.weaponLocked==="true")gear.className="missing-weapon";
  }else if(button.id==="fire"){
    const family=equippedFamily(), plan=meleePatterns[family];
    if(plan) {
      add("small",plan.length+" 段 · 收招後 "+linkWindow+" 秒內續按");
      add("p",plan.map(([take])=>weaponMotions[family][take].name).join(" → "));
      add("small","打完或斷招後冷卻 "+meleeDelay(family,null,stats().agi)+" 秒 · AGI 減免");
    }else add("small","按住連打 · 間隔 "+basicAttackInterval(family,stats().agi)+" 秒");
  }else if(button.id==="weaponSkill"){
    const family=equippedFamily(), art=weaponSkillDefs[family];
    if(!art)return;
    add("small",weaponSkillCost(family,guildTrialActive()||practiceBow())+"　冷卻 "+art.cooldown+" 秒");
    add("p",art.description);
    add("small",weapons[family]+(shotRanges[family]||family==="mace_2h"?" · 地面施放":""));
  }else{
    const family=equippedFamily();
    const reach=shotRanges[family];
    add("small",button.dataset.cost+"　攻擊間隔 "+basicAttackInterval(family,stats().agi)+" 秒");
    add("p","站在地面向前"+(family==="bow"?"射箭":family==="dice"?"擲出骰子":"施放魔法")+"，命中第一隻怪物。");
    add("small","前方 "+reach+" 單位");
  }
}
const basicShortcut=byId("fire");
basicShortcut.title="";
attachTreeTip(basicShortcut,hotbarTip,()=>hotbarDetails(basicShortcut,primarySkill()),true);
const rangedShortcut=byId("rangedAttack");
attachTreeTip(rangedShortcut,hotbarTip,()=>hotbarDetails(rangedShortcut),true);
const weaponShortcut=byId("weaponSkill");
attachTreeTip(weaponShortcut,hotbarTip,()=>hotbarDetails(weaponShortcut),true);
function syncSkillBar() {
  const ranks=String(primaryEnabled())+String(guildTrialActive())+JSON.stringify(hero.skillTraining[hero.gear.job_eq]||{});
  if (hudBadge !== hero.gear.job_eq || hudRanks!==ranks || hudWeapon!==equippedFamily()) {
    dismissHotbarTip();
    if(hudBadge!==hero.gear.job_eq)preparedReroll=null;
    const weaponChanged = hudWeapon !== equippedFamily() || hudBadge!==hero.gear.job_eq;
    hudWeapon=equippedFamily();
    hudRanks=ranks;
    hudBadge = hero.gear.job_eq;
    if (weaponChanged) gameWindows.get("skills")?.render();
    const bar = byId("jobBar");
    bar.replaceChildren();
    const skills = equippedSkills();
    const main=usesPrimary()?skills[1]:null;
    if(main){
      basicShortcut.dataset.skill=main.key;
      basicShortcut.dataset.name=main.name;
    }else{
      delete basicShortcut.dataset.skill;
      delete basicShortcut.dataset.name;
    }
    basicShortcut.querySelector("span").textContent=main?.name || "普攻";
    const slots=skillDisplayOrder.filter(slot=>slot!==1);
    const last = slots.findLastIndex(slot => skills[slot]);
    for (const slot of slots.slice(0, last + 1)) {
      const sk = skills[slot];
      if (!sk) {
        // Keep learned skills in place without exposing unlearned bindings.
        const empty = document.createElement("i");
        empty.className = "empty-skill";
        empty.setAttribute("aria-hidden", "true");
        bar.append(empty);
        continue;
      }
      const button = document.createElement("button");
      const key = document.createElement("kbd");
      key.dataset.hint = skillSlotActions[slot];
      key.textContent = actionHint(key.dataset.hint);
      button.dataset.skill = sk.key;
      const allowed = canUseJobWeapon(hudBadge, hudWeapon);
      button.dataset.weaponLocked = String(!allowed);
      button.setAttribute("aria-disabled", String(!allowed));
      attachTreeTip(button,hotbarTip,()=>hotbarDetails(button,sk),true);
      button.setAttribute("aria-label", "施放" + sk.name);
      button.onclick = () => requestAction(skillSlotActions[slot]);
      const icon = document.createElement("canvas");
      icon.setAttribute("aria-hidden", "true");
      paintTechniqueIcon(icon, sk.key);
      const label = document.createElement("span");
      label.textContent = sk.name;
      button.append(key, icon, label, document.createElement("small"));
      bar.append(button);
    }
  }
  updateSkillCooldowns();
}
const cardBuffDisplay = {
  guard:["防禦提升","dwarf_iron_wall"], crit:["暴擊率提升","archer_aim"],
  impact:["暴擊傷害提升","rogue_backstab"], power:["攻擊提升","warrior_berserk"],
  slimeDef:["防禦強化","holyblade_bulwark"], wolfAgi:["敏捷提升","bard_battle_anthem"],
  stoneGuard:["固定防禦提升","dwarf_iron_wall"], grassPower:["攻擊強化","warrior_berserk"],
  highAim:["高位狙擊","archer_aim"], cityMagic:["古城術式","warrior_berserk"],
  cityShadow:["暗影先手","rogue_smoke_bomb"], gargoyle:["石像守勢","dwarf_iron_wall"],
  petrify:["石化再生","holyblade_bulwark"],
  dodge:["迴避提升","rogue_smoke_bomb"],
};
let nextBuffTick=Infinity, buffAuraInk=null;
function syncBuffBar() {
  const currentBuffs=new Map();
  for(const effect of jobBuffs.values()) {
    if(effect.until <= time) continue;
    const previous=currentBuffs.get(effect.skillKey);
    if(!previous || previous.until<effect.until)
      currentBuffs.set(effect.skillKey,{name:effect.skillName,art:effect.skillKey,until:effect.until});
  }
  for(const [key, effect] of Object.entries(buffs)) {
    if(!cardBuffDisplay[key] || effect.until<=time) continue;
    const [name,art]=cardBuffDisplay[key];
    currentBuffs.set(key,{name,art,until:effect.until});
  }
  if(preparedReroll) currentBuffs.set("prepared",{name:"重骰準備",art:"gambler_turn_the_table",until:Infinity});
  if(orbitArt)currentBuffs.set("orbit",{name:"魔力浮游炮",art:"staff_1h",until:orbitArt.start+8});
  const bar=byId("buffBar");
  for(const node of Array.from(bar.children)) if(!currentBuffs.has(node.dataset.buff)) node.remove();
  nextBuffTick=Infinity;
  buffAuraInk=null;
  for(const [key,{name,art,until}] of currentBuffs) {
    const remain=Math.ceil(until-time);
    if(Number.isFinite(remain)) nextBuffTick=Math.min(nextBuffTick,until-remain+1);
    let entry=bar.querySelector('[data-buff="'+key+'"]');
    if(!entry) {
      entry=document.createElement("div");entry.dataset.buff=key;
      const icon=document.createElement(key==="orbit"?"img":"canvas");
      if(key==="orbit"){icon.src=weaponSkillIcon(art);icon.alt="";}else paintTechniqueIcon(icon,art);
      const label=document.createElement("span");label.textContent=name;
      entry.append(icon,label,document.createElement("b"));bar.append(entry);
    }
    entry.lastChild.textContent=Number.isFinite(remain)?remain+"秒":"待觸發";
    if(key!=="orbit")buffAuraInk ||= skillInks[skillArt[art][1]][2];
  }
}
function inTownHub(){return room?.theme==="town" && !room.tutorial && !hero.downed;}
function syncHUD() {
  if(typeof syncExpedition==="function")syncExpedition();
  updateFrostHUD();
  syncSkillBar();
  syncBuffBar();
  heldSheet(sheetName(equippedFamily()));
  const s = stats();
  playerMaxHp = s.hp;
  hero.hp = Math.min(hero.hp,playerMaxHp);
  playerMaxMp = s.maxMp;
  const weaponIcon = basicShortcut.dataset.skill ? skillIcon(hudBadge, {key:basicShortcut.dataset.skill}) :
    practiceBow() ? catalog.items[itemEntry("木製弓")].icon : catalog.items[hero.gear.weapon]?.icon || "assets/world/hud-gear.webp";
  if (byId("weaponActionIcon").getAttribute("src") !== weaponIcon)
    byId("weaponActionIcon").src = weaponIcon;
  const setMeter = (id, label, v, max) => {
    let el = byId(id);
    el.textContent =
      label + " " + v.toLocaleString() + " / " + max.toLocaleString();
    el.nextElementSibling.style.width = Math.min(100, (100 * v) / max) + "%";
  };
  const tracked=serviceData.quests.find(q=>q.id===hero.trackedQuest),track=byId("quest-track");
  track.hidden=!tracked;
  if(!tracked && typeof showRoadTracker==="function")showRoadTracker(track);
  if(tracked)track.textContent=tracked.title+" "+Math.min(tracked.target,questCount(tracked))+"/"+tracked.target;
  byId("mapName").textContent = room.name;
  byId("hudName").textContent = hero.name;
  const portrait=byId("actor-portrait"), art=actorPortrait();
  if(portrait.getAttribute("src")!==art)portrait.src=art;

  byId("hudJob").textContent =
    jobTitle();
  byId("hudGold").textContent = hero.gold.toLocaleString() + " 金";
  const progress=visitDisplayProgress();
  byId("level").textContent = "Lv." + progress.level;

  setMeter("hp", "HP", hero.hp, playerMaxHp);
  setMeter("mp", "MP", hero.mp, playerMaxMp);
  const weaponType = equippedFamily();
  const mobilityLabel = "跑步";
  const mobility = byId("mobility");
  mobility.querySelector("span").textContent = mobilityLabel;
  mobility.setAttribute("aria-label", mobilityLabel);
  mobility.title = mobilityLabel;
  const bowEquipped = weaponType === "bow";
  const weaponArtInfo=weaponSkillDefs[weaponType];
  weaponShortcut.hidden=!weaponArtInfo;
  if(weaponArtInfo && weaponShortcut.dataset.family!==weaponType){
    weaponShortcut.dataset.family=weaponType;
    weaponShortcut.querySelector("img").src=weaponSkillIcon(weaponType);
    weaponShortcut.querySelector("span").textContent=weaponArtInfo.name;
    weaponShortcut.setAttribute("aria-label","武器技能 · "+weaponArtInfo.name);
  }
  const skillButton = byId("rangedAttack");
  skillButton.hidden = !shotRanges[weaponType] || !!basicShortcut.dataset.skill;
  if (!skillButton.hidden) {
    const label = bowEquipped ? "射箭" : weaponType === "dice" ? "擲骰" : "施法";
    const icon = skillButton.querySelector("img");
    if (icon.getAttribute("src") !== weaponIcon) icon.src = weaponIcon;
    skillButton.querySelector("span").textContent = label;
    skillButton.dataset.cost = (practiceBow() || guildTrialActive() ? (bowEquipped?"練習箭矢 ∞":"0 MP") : bowEquipped ? "箭矢 ×1" : mpCosts[weaponType] + " MP");
    skillButton.dataset.description=label+" · "+skillButton.dataset.cost;
  }
  updateAttackCooldown();
  const ammo=byId("ammoCount");
  const ammoSlot=bowEquipped && basicShortcut.dataset.skill ? basicShortcut : skillButton;
  if(ammo.parentElement!==ammoSlot)ammoSlot.append(ammo);
  ammo.hidden = !bowEquipped;
  byId("ammoCount").textContent = (practiceBow() || guildTrialActive() && bowEquipped) ? "∞" : bowEquipped ? String(hero.bag[arrowId] || 0) : "";
  if (progress.level < characterCap)
    setMeter("xp", "BASE Lv."+progress.level, progress.exp, catalog.levels[progress.level - 1]);
  else {
    byId("xp").textContent = "BASE Lv."+characterCap+"  MAX";
    byId("xp").nextElementSibling.style.width = "100%";
  }
  const jobId=hero.gear.job_eq;
  const job=firstBadges.has(jobId)?professionProgress(jobId):null;
  if(job && !job.atMax)setMeter("job-xp","JOB Lv."+job.level,job.expIntoLevel,job.expToNext);
  else {
    byId("job-xp").textContent=job?"JOB Lv."+job.level+"  MAX":"JOB  初心者";
    byId("job-xp").nextElementSibling.style.width=job?"100%":"0%";
  }
  byId("pointsBadge").textContent = hero.statusPoints
    ? String(hero.statusPoints)
    : "";
  for (const action of Object.keys(potionDefaults)) {
    const id = hero.potionSlots[action], item = catalog.items[id], slot = byId(action);
    const image = slot.querySelector("img");
    if (image.getAttribute("src") !== item.icon) image.src = item.icon;
    slot.querySelector("span").textContent = potionLabel(id);
    slot.querySelector("small").textContent = hero.bag[id] || 0;
    slot.setAttribute("aria-label", "使用" + item.name);
    slot.title = item.name + " · " + keyLabel(keys[action][0]);
  }
  for (const win of gameWindows.values()) win.refresh();
}
const actionArt={
  "收集委託":"assets/world/hud-bag.webp","任務手冊":"assets/world/hud-map.webp","裝備方案":"assets/world/hud-gear.webp",
  "一鍵穿裝":"assets/world/hud-gear.webp","職業技能樹":"assets/world/hud-stats.webp",
  "遊戲說明":"assets/world/hud-map.webp","交易與商店":"assets/items/12.webp","切換角色":"assets/world/hud-stats.webp",
  "登出":"assets/world/village-way-exit.webp","儲存並登出":"assets/world/village-way-exit.webp",
  "拍賣場":"assets/items/12.webp","上架":"assets/world/hud-bag.webp","交易紀錄":"assets/world/hud-map.webp",
  "會員與鑽石商店":"assets/world/village-house-shop.webp","職業進階":"assets/items/67.webp","二轉試煉":"assets/items/67.webp",
  "新手任務":"assets/world/hud-map.webp","回報任務":"assets/world/village-npc-quest.webp","收藏品":"assets/items/17.webp",
  "基礎武器・防具":"assets/items/20.webp","強化":"assets/items/16.webp","鑲嵌與附魔":"assets/items/2.webp"
};
function drawResistancePanel(body, add, btn, elements, state) {
  add("h3","屬性抗性",body,"section-heading");
  const grid=add("div","",body,"resistance-grid");
  const detail=add("p","",body,"resistance-detail");
  detail.id="resistance-description";
  const buttons=new Map();
  function show(key){
    const row=elements.find(e=>e.element===key);
    detail.hidden=!row;
    if(row){
      const value=actualResistance(row);
      detail.textContent=row.label+"屬性傷害"+(value>0?"減少 "+value+"%":value<0?"增加 "+(-value)+"%":"維持原值");
    }
    for(const [element,button] of buttons){
      const selected=element===key;
      button.setAttribute("aria-expanded",String(selected));
      if(selected)button.setAttribute("aria-describedby",detail.id);
      else button.removeAttribute("aria-describedby");
    }
  }
  for(const row of elements){
    const key=row.element,value=actualResistance(row);
    const button=btn("",()=>{
      state.resistance=state.resistance===key?null:key;
      show(state.resistance);
    },grid);
    const icon=elementArt(key).cloneNode();icon.alt="";button.append(icon);
    add("b",signedPercent(value),button);
    button.dataset.element=key;
    button.dataset.direction=String(Math.sign(value));
    button.setAttribute("aria-label",row.label+"抗性 "+signedPercent(value));
    button.setAttribute("aria-controls",detail.id);
    buttons.set(key,button);
    button.onpointerenter=e=>{if(e.pointerType!=="touch")show(key);};
    button.onpointerleave=()=>show(state.resistance);
    button.onfocus=()=>show(key);
    button.onblur=()=>show(state.resistance);
  }
  show(state.resistance);
}
function illustrateControl(button,src,compact=false){
  const text=button.textContent;button.classList.add("art-control");
  const img=new Image();img.src=src;img.alt="";button.prepend(img);
  button.title=text;button.setAttribute("aria-label",text);
  if(compact){button.classList.add("art-only");const label=button.lastChild;if(label.nodeType===Node.TEXT_NODE){const span=document.createElement("span");span.textContent=label.textContent;label.replaceWith(span);}}
}
const windowTitles = {
  system: "系統選單",
  trade: "交易與商店",
  ranking: "排行榜",
  boss: "BOSS 挑戰",
  vault: "共用倉庫",
  directory: "城鎮服務",
  journal: "任務手冊",
  skills: "職業技能樹",
  stats: "角色能力",
  gear: "角色裝備",
  bag: "道具背包",
  map: "冒險地圖",
  settings: "遊戲設定",
  aid: "救援",
  party: "組隊",
  ...Object.fromEntries(
    Object.entries(townNpcs).map(([id, n]) => [id, n.venue]),
  ),
};
const startPositions = {
  skills: [0.50, 0.42],
  boss: [0.50, 0.38],
  journal: [0.50, 0.40],
  ranking: [0.66, 0.30],
  stats: [0.04, 0.18],
  gear: [0.18, 0.25],
  bag: [0.66, 0.3],
  map: [0.50, 0.28],
  settings: [0.72, 0.08],
  shop: [0.4, 0.16],
};
function frontWindow() {
  return [...gameWindows.values()].sort((a, b) => b.z - a.z)[0];
}
function raise(win) {
  win.z = ++zOrder;
  win.el.style.zIndex = win.z;
  for (const other of gameWindows.values())
    other.el.classList.toggle("active", other === win);
  if (win.mode !== "settings" && listening) {
    listening = null;
    gameWindows.get("settings")?.render();
  }
}
// Layout belongs to this player on this device. The linked bag/gear pair has its own anchor.
const windowPositions = new Map();
function positionKey(mode) {
  return "little-otonashi-window:" + (cloudIdentity?.id || "local") + ":" + mode;
}
function savedPosition(mode) {
  const key = positionKey(mode);
  if (!windowPositions.has(key)) {
    let point;
    try { point = JSON.parse(localStorage.getItem(key)); } catch {}
    windowPositions.set(key, Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) ? point : null);
  }
  return windowPositions.get(key);
}
function rememberPosition(mode, el) {
  const key = positionKey(mode), point = [el.offsetLeft, el.offsetTop];
  windowPositions.set(key, point);
  try { localStorage.setItem(key, JSON.stringify(point)); } catch {}
}
function place(win, x, y) {
  const w = win.el.offsetWidth,
    h = win.el.offsetHeight;
  win.el.style.left = clamp(x, 0, Math.max(0, innerWidth - w)) + "px";
  win.el.style.top = clamp(y, 0, Math.max(0, innerHeight - h)) + "px";
}
window.addEventListener("resize", () => {
  for (const win of gameWindows.values())
    place(win, ...(savedPosition(win.mode) || [win.el.offsetLeft, win.el.offsetTop]));
  if (linkedGear) dockLoadout();
  hideInspection();
});
function closeWindow(mode, follow = true) {
  const win = gameWindows.get(mode);
  if (!win) return;
  if (isLoadout(mode)) {
    hideInspection();
    if (follow && linkedGear) closeWindow(otherLoadout(mode), false);
  }
  const focused = win.el.contains(document.activeElement);
  gameWindows.delete(mode);
  win.el.remove();
  if (mode === "settings") listening = null;
  document
    .querySelectorAll('[data-window="' + mode + '"]')
    .forEach((b) => b.setAttribute("aria-pressed", "false"));
  const next = frontWindow();
  if (next) {
    raise(next);
    if (focused) next.el.focus({ preventScroll: true });
  } else if (focused)
    (win.opener?.isConnected ? win.opener : byId("world")).focus({
      preventScroll: true,
    });
}
function openPanel(mode, follow = true) {
  if(mode==="pets" && !FieldLoot.petsOpen)return notice("寵物照護所尚未開放");
  if (hero.downed && townNpcs[mode]) return;
  if(guildTrialActive()){
    if(mode==="quest")endGuildTrial();
    else if(!["skills","settings","system"].includes(mode))return notice("請先結束職業試用");
  }
  if(room.tutorial && ["party","directory","journal","map","ranking","boss"].includes(mode))return notice("完成報到後開放");
  if(cloudExpedition && ["loadout","trade","directory","smith","shop","alchemy","pets","quest","appraise"].includes(mode))return notice("回城後可使用此功能");
  if(mode==="vault" && !vaultInTown())return notice("回城後可使用倉庫");
  if(mode==="trade" && !inTownHub())return notice("回城後可交易");
  if(mode==="party" && inTownHub())partyAction("show");
  const existing = gameWindows.get(mode);
  if (existing) {
    if (
      follow &&
      linkedGear &&
      isLoadout(mode) &&
      !gameWindows.has(otherLoadout(mode))
    ) {
      openPanel(otherLoadout(mode), false);
      dockLoadout();
    }
    raise(existing);
    existing.el.focus({ preventScroll: true });
    return;
  }
  if (mode === "shop" && room.facility !== "shop") return;
  const opener = document.activeElement;
  const el = document.createElement("section");
  el.className = "game-window";
  el.tabIndex = -1;
  el.dataset.mode = mode;
  if(mode==="map")el.style.width="min(720px, calc(100vw - 16px))";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", windowTitles[mode]);
  const header = document.createElement("header");
  el.append(header);
  const emblem = document.createElement("img");
  emblem.alt = "";
  emblem.src = mode==="ranking" ? MonsterMaterials[9][0].icon : mode==="boss" ? bossArt(expeditionBossMap()) : mode==="system" ? "assets/world/hud-settings.webp" : mode==="skills" ? "assets/world/hud-stats.webp" : mode==="trade" ? npcArt("appraise") : mode==="directory" ? npcArt("quest") : mode==="journal" ? "assets/world/hud-map.webp" : mode==="party" ? npcArt("quest") : townNpcs[mode]
    ? npcArt(mode)
    : "assets/world/hud-" + (mode==="aid"||mode==="vault" ? "bag" : mode) + ".webp";
  header.append(emblem);
  const title = document.createElement("h2");
  title.textContent = windowTitles[mode];
  header.append(title);
  if (isLoadout(mode)) {
    const link = document.createElement("button");
    link.className = "bind-gear";
    header.append(link);
    link.onclick = () => {
      linkedGear = !linkedGear;
      try {
        localStorage.setItem(linkedKey, String(linkedGear));
      } catch {}
      if (linkedGear) {
        openPanel(otherLoadout(mode), false);
        dockLoadout();
      }
      updateBindingButtons();
      if (!linkedGear) {
        for (const mode of ["gear", "bag"]) {
          const panel = gameWindows.get(mode);
          if (panel) place(panel, ...(savedPosition(mode) || [panel.el.offsetLeft, panel.el.offsetTop]));
        }
      }
    };
  }
  const x = document.createElement("button");
  x.setAttribute("aria-label", "關閉" + windowTitles[mode]);
  x.textContent = "×";
  x.onclick = () => closeWindow(mode);
  header.append(x);
  const body = document.createElement("div");
  body.className = "window-body";
  el.append(body);
  byId("windows").append(el);
  let batch = null, refreshBag = null, bagGrid = null, listTop = 0, listBodyTop = 0;
  let chosen = null,
    state = {},
    lastData = "",
    mapSelection = null,
    expandedStat = null;
  const win = { mode, el, opener, body, render: showPanel, refresh, z: 0 };
  if(mode==="journal")win.showTracked=()=>{
    const quest=serviceData.quests.find(q=>q.id===hero.trackedQuest);
    state.tab=quest?.cadence||"journey";
    if(quest)(state.quests??={})[state.tab]=quest.id;
    else state.roadId=null;
    showPanel();
  };
  if (mode === "smith") win.workshop = (id, slot) => { state.tab = "加工"; state.target = {id, slot}; showPanel(); };
  gameWindows.set(mode, win);
  raise(win);
  showPanel();
  const [px, py] = startPositions[mode] || startPositions.shop,
    small = innerWidth < 650,
    offset = (gameWindows.size - 1) * 17;
  const point = savedPosition(mode) || [
    small ? 8 + offset : (innerWidth - el.offsetWidth) * px,
    small ? 70 + offset : (innerHeight - el.offsetHeight) * py,
  ];
  place(win, ...point);
  if (isLoadout(mode)) {
    if (follow && linkedGear) {
      openPanel(otherLoadout(mode), false);
      dockLoadout();
      raise(win);
    }
    updateBindingButtons();
  }
  win.el.focus({ preventScroll: true });
  document
    .querySelectorAll('[data-window="' + mode + '"]')
    .forEach((b) => b.setAttribute("aria-pressed", "true"));
  el.addEventListener("pointerdown", () => raise(win), true);
  el.addEventListener("focusin", () => {
    if (frontWindow() !== win) raise(win);
  });
  let drag = null;
  header.onpointerdown = (e) => {
    if (e.button !== 0 || e.target.closest("button")) return;
    e.preventDefault();
    drag = {
      id: e.pointerId,
      x: e.clientX - el.offsetLeft,
      y: e.clientY - el.offsetTop,
    };
    header.setPointerCapture(e.pointerId);
  };
  header.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    drag.moved = true;
    if (linkedGear && isLoadout(mode) && gameWindows.has(otherLoadout(mode)))
      dockLoadout(win, e.clientX - drag.x, e.clientY - drag.y);
    else place(win, e.clientX - drag.x, e.clientY - drag.y);
  };
  header.onlostpointercapture = () => {
    if (drag?.moved) {
      const gear = linkedGear && isLoadout(mode) && gameWindows.get("gear");
      if (gear && gameWindows.has("bag")) rememberPosition("linked-loadout", gear.el);
      else rememberPosition(mode, el);
    }
    drag = null;
  };
  function snapshot() {
    if (mode==="settings" && state.tab && state.tab!=="keys")
      return state.tab==="effects"?hero.gear.weapon:state.tab;
    if (mode === "settings" || mode==="skills") return JSON.stringify([hero.gear.job_eq,hero.gear.weapon,hero.badgeExp,hero.jobXp,hero.skillTraining,hero.primaryAttackOff,hero.gear.shield,hero.talentPaths,hero.jobCarry,roomId,!!cloudExpedition]);
    if (mode === "stats")
      return JSON.stringify([
        hero.attributes,
        hero.allocatedAttrs,
        hero.hp,
        [...jobBuffs.entries()].filter(([, effect]) => effect.until > time),
        hero.badgeExp,hero.jobXp,
        hero.statusPoints,
        hero.exp,
        hero.gear,
        hero.level,
      ]);
    if (mode === "bag" || mode === "gear")
      return JSON.stringify([
        hero.bag,packState?.limit,roomId,
        hero.gear,
        hero.badgeExp,hero.jobXp,
        hero.level,
        hero.gold,
        hero.attributes,
      ]);
    if (mode === "boss") return [roomId,hero.level,!!hero.downed].join("/");
    if (mode === "map") return [roomId,hero.level,!!hero.downed,!!loot.length,bossWon,teamExpeditionReady()].join("/");
    if(mode==="vault")return JSON.stringify([roomId,hero.downed,hero.bag,cloudExpedition?.visit]);
    if (mode === "directory") return roomId+Boolean(hero.downed);
    if (mode === "journal" || townNpcs[mode])
      return JSON.stringify([
        mode==="shop"||mode==="smith"||state.tab==="gather" ? roomId : null,
        state.tab==="gather" ? [serviceDate(),hero.downed] : null,
        hero.activities, hero.diamonds, hero.journey, !!cloudExpedition,
        hero.gold,
        hero.bag,
        hero.gear,
        hero.attributes,
        hero.pets,
        hero.level,hero.lastProfession,hero.activeTrial,hero.trialStats,hero.counters,
        hero.badgeExp,hero.jobXp,
        hero.claimed,
      ]);
    return "";
  }
  function statusLine() {
    return "Lv." + visitDisplayProgress().level + "　HP " + hero.hp + " / " + playerMaxHp + "　MP " + hero.mp + " / " + playerMaxMp;
  }
  function refresh() {
    if (mode === "stats") {
      const line = body.querySelector(".status-line");
      if (line && line.textContent !== statusLine())
        line.textContent = statusLine();
    }
    const data = snapshot();
    if (data === lastData) return;
    if (chosen && mode === "gear" && hero.gear[chosen.slot] !== chosen.id)
      chosen = null;
    if (chosen && mode === "bag" && !hero.bag[chosen.id]) chosen = null;
    if (refreshBag) {
      lastData = data;
      refreshBag();
      return;
    }
    const scroll = body.scrollTop;
    showPanel();
    if (!bagGrid) body.scrollTop = scroll;
  }
  function add(tag, text, parent = body, cls = "") {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    parent.append(e);
    return e;
  }
  function btn(text, fn, parent = body, cls = "") {
    const e = add("button", text, parent, cls);
    e.onclick = fn;
    const art=actionArt[text];if(art)illustrateControl(e,art);
    return e;
  }
  function icon(item, parent) {
    if (item.icon) {
      let im = add("img", "", parent);
      im.src = item.icon;
      im.alt = "";
    }
  }
  function drawItemCell(cell, id) {
    const item = catalog.items[id];
    cell.classList.add("item-cell");
    if (item.icon) icon(item, cell);
    else add("span", item.name, cell, "fallback");
    cell.dataset.tier = item.tier || "";
    add("span", item.name, cell, "item-caption");
    if (item.tier) add("small", item.tier, cell, "item-grade");
    if (item.enchantments?.length) cell.dataset.quality=String(equipmentQuality(item));
    if (item.enhance) add("small", "+" + item.enhance, cell, "item-plus");
    const els = Object.keys(rules.resolveElementsMap(item));
    if (els.length)
      add(
        "small",
        els.map((k) => rules.ELEMENT_LABELS[k]).join("·"),
        cell,
        "item-element",
      );
  }
  // The account view may predate the last hunt. Wait for the room and bag
  // to reach the server before asking which items this merchant can buy.
  async function refreshVendor() {
    state.vendorPending=true;
    state.vendorError="";
    try {
      const view=await freshStockView();
      if(!view.vendorStock || !view.vendorPrices)throw Error("商店暫時無法使用");
      state.vendorView=view;
    }catch(e){state.vendorError=e.message;}
    finally{
      state.vendorPending=false;
      if(el.isConnected && state.selling)showPanel();
    }
  }
  function vendorList() {
    if(state.vendorError){
      btn(state.vendorError+" · 重試",()=>{state.vendorError="";showPanel();});
      return;
    }
    if(state.vendorPending || state.vendorBusy || !state.vendorView || state.vendorView!==accountView){
      serviceDesk({body,add,btn,showPanel},state,"vendor-loading",[],null,
        state.vendorBusy?"出售中…":"正在確認背包…");
      if(!state.vendorPending && !state.vendorBusy)refreshVendor();
      return;
    }
    const {vendorStock,vendorPrices,surplus}=state.vendorView;
    const stock=Object.entries(surplus?.items||{});
    const eligible=()=>stock.length>0 && surplus.gold>0 && stock.every(([id,n])=>
      catalog.items[id]?.type==="monster_material" && Number.isSafeInteger(n) && n>0 &&
      n<=vendorStock[id] && n<=(hero.bag[id]||0));
    const bulk=btn("出售多餘素材"+(eligible()?" · "+surplus.gold.toLocaleString()+" 金":""),async()=>{
      if(!bulk.isConnected||state.vendorBusy||room.facility!==mode||!eligible())return;
      const list=stock.map(([id,n])=>catalog.items[id].name+" ×"+n).join("、");
      if(!confirm("已保留委託所需的素材。\n"+list+"\n出售以上素材，取得 "+surplus.gold.toLocaleString()+" 金？"))return;
      state.vendorBusy=true;bulk.disabled=true;
      try{
        const result=await accountAction("vendorSurplus",{items:surplus.items});
        notice("已售出多餘素材　+"+result.soldGold.toLocaleString()+" 金");
      }catch(e){notice(e.message);}
      finally{
        state.vendorBusy=false;state.vendorView=null;
        accountView=null;offers=null;viewError="";
        if(el.isConnected)showPanel();
      }
    },body.querySelector(".vendor-tabs"),"vendor-surplus");
    bulk.disabled=!eligible()||room.facility!==mode;
    bulk.title="保留委託用量，只出售多餘的怪物素材";
    const panel=add("section","",body,"vendor-panel");
    panel.dataset.service="vendor-"+mode;
    const filters=add("div","",panel,"toolbar vendor-filters");
    const tabs=new Map(),selected=new Map(),entries=new Map();
    let active=null,visible=[],group="all";
    for(const [key,label] of [["all","全部"],["equipment","裝備"],["produce","怪物素材"],["metal","貴金屬"],["chosen","已選"]]){
      const tab=btn(label,()=>{group=key;if(key==="chosen")search.value="";filter();},filters);
      tab.dataset.group=key;
      tabs.set(key,tab);
    }
    const search=add("input","",filters,"vendor-search");
    search.type="search";search.placeholder="搜尋名稱";
    search.setAttribute("aria-label","搜尋出售物品");
    search.oninput=()=>{if(group==="chosen")group="all";filter();};
    const tools=add("div","",panel,"vendor-tools");
    const label=add("label","",tools);
    const protect=add("input","",label,"vendor-protect");
    protect.type="checkbox";protect.checked=true;
    add("span","保留委託素材",label);
    const count=add("span","",tools);
    const all=btn("全選",()=>{
      for(const e of visible)if(limit(e)>0)selected.set(e.id,limit(e));
      edit(visible.find(e=>limit(e)>1)||visible.find(e=>limit(e)>0));
    },tools,"vendor-all");
    all.title="選取符合篩選的全部可售數量";
    const clear=btn("取消全選",()=>{
      selected.clear();group=group==="chosen"?"all":group;filter();
    },tools,"vendor-clear");
    const grid=add("div","",panel,"inventory-grid vendor-grid");
    const empty=add("p","",panel,"vendor-empty");
    const editor=add("div","",panel,"vendor-editor");
    const name=add("b","",editor);
    const price=add("span","",editor);
    const quantity=add("input","",editor,"vendor-qty");
    quantity.type="number";quantity.min="1";quantity.step="1";
    quantity.setAttribute("aria-label","出售數量");
    quantity.onfocus=()=>quantity.select();
    const max=add("span","",editor);
    const footer=add("div","",panel,"vendor-checkout");
    const amount=add("span","",footer);
    icon({icon:"assets/items/12.webp"},footer);
    const total=add("b","",footer,"vendor-total");
    total.setAttribute("aria-live","polite");
    const submit=btn("出售已選",async()=>{
      if(!submit.isConnected||!quote())return;
      const items=Object.fromEntries(selected);
      const sum=estimate();
      const names=new Map();
      let reserved=false;
      for(const [id,n] of selected){
        const {item}=entries.get(id);
        if(item.type==="monster_material" && n>(surplus?.items[id]||0))reserved=true;
        names.set(item.name,(names.get(item.name)||0)+n);
      }
      const list=Array.from(names,([title,n])=>title+" ×"+n);
      const preview=list.slice(0,10).join("、")+(list.length>10?" 等 "+list.length+" 種物品":"");
      const warning=reserved?"注意，包含委託需要的素材！\n":"";
      if(!confirm(warning+preview+"\n確認出售 "+amount.textContent+"，取得 "+sum.toLocaleString()+" 金？"))return;
      state.vendorBusy=true;submit.disabled=true;
      try{
        const result=await accountAction("vendorBatch",{items,expectedGold:sum,protectTasks:protect.checked});
        notice("已售出 "+amount.textContent+"　+"+result.soldGold.toLocaleString()+" 金");
      }catch(e){notice(e.message);}
      finally{
        state.vendorBusy=false;state.vendorView=null;
        accountView=null;offers=null;viewError="";
        if(el.isConnected)showPanel();
      }
    },footer,"vendor-submit");
    function limit(e){
      if(protect.checked && e.item.type==="monster_material")return Math.min(e.qty,surplus?.items[e.id]||0);
      return e.qty;
    }
    function estimate(){
      let sum=0;
      for(const [id,n] of selected)sum+=n*entries.get(id).price;
      return sum;
    }
    function quote(){
      const sum=estimate();
      let nItems=0,hidden=0,valid=Number.isSafeInteger(sum)&&sum>0;
      for(const [id,n] of selected){
        const e=entries.get(id);
        nItems+=n;
        if(!e.cell.isConnected)hidden++;
        if(!Number.isSafeInteger(n)||n<=0||n>limit(e)||n>(hero.bag[id]||0)||catalog.items[id]?.locked)valid=false;
      }
      amount.textContent=selected.size+" 格 · "+nItems.toLocaleString()+" 件"+(hidden?"（含篩選外 "+hidden+" 格）":"");
      total.textContent=sum.toLocaleString()+" 金";
      submit.disabled=!valid||state.vendorBusy||room.facility!==mode||quantity.getAttribute("aria-invalid")==="true";
      clear.disabled=!selected.size;
      tabs.get("chosen").textContent="已選 "+selected.size;
      return !submit.disabled;
    }
    function mark(e){
      const n=selected.get(e.id);
      e.cell.setAttribute("aria-checked",String(!!n));
      e.badge.textContent=limit(e)===0?"預留":n?"✓"+(e.qty>1?" "+n:""):e.qty>1?"×"+limit(e):"";
      e.cell.setAttribute("aria-disabled",String(!limit(e)));
      e.cell.setAttribute("aria-label",e.item.name+"　可售 "+limit(e)+" 件　單價 "+e.price+" 金");
    }
    function edit(e,changed=visible){
      if(active)active.cell.classList.remove("vendor-active");
      active=e;
      if(active)active.cell.classList.add("vendor-active");
      name.textContent=e?.item.name||"選取物品";
      price.textContent=e?"單價 "+e.price.toLocaleString()+" 金":"";
      const cap=e?limit(e):0;
      quantity.disabled=!cap;
      quantity.max=String(cap);
      quantity.value=cap?String(selected.get(e.id)||cap):"";
      quantity.setAttribute("aria-invalid","false");
      max.textContent=e?"／ "+cap+(cap<e.qty?"　預留 "+(e.qty-cap):""):"";
      for(const row of changed)mark(row);
      quote();
    }
    quantity.oninput=()=>{
      if(!active)return;
      const n=quantity.valueAsNumber,valid=/^[0-9]+$/.test(quantity.value)&&n>=1&&n<=limit(active);
      quantity.setAttribute("aria-invalid",String(!valid));
      if(valid){selected.set(active.id,n);mark(active);}
      quote();
    };
    protect.onchange=()=>{
      for(const [id,n] of selected){
        const cap=limit(entries.get(id));
        if(!cap)selected.delete(id);
        else if(n>cap)selected.set(id,cap);
      }
      filter();
    };
    function filter(){
      if(inspectionAnchor&&grid.contains(inspectionAnchor))hideInspection();
      for(const [key,tab] of tabs)tab.setAttribute("aria-pressed",String(group===key));
      const query=search.value.trim().toLowerCase();
      visible=Array.from(entries.values()).filter(e=>
        (group==="all"||group===e.group||group==="chosen"&&selected.has(e.id))&&e.item.name.toLowerCase().includes(query));
      grid.replaceChildren(...visible.map(e=>e.cell));
      grid.scrollTop=0;
      empty.hidden=!!visible.length;
      empty.textContent=entries.size?"沒有符合條件的物品":"沒有可出售的裝備、素材或貴金屬";
      count.textContent=visible.length+" 格";
      all.disabled=!visible.some(e=>limit(e)>0);
      edit(visible.find(e=>selected.has(e.id)));
    }
    for(const [id,stock] of Object.entries(vendorStock)){
      const item=catalog.items[id],price=vendorPrices[id],qty=Math.min(stock,hero.bag[id]||0);
      if(!item||item.locked||!Number.isSafeInteger(qty)||qty<=0||!Number.isSafeInteger(price)||price<=0)continue;
      const cell=btn("",()=>{
        if(!limit(e)||state.vendorBusy)return;
        if(selected.has(id))selected.delete(id);else selected.set(id,limit(e));
        if(group==="chosen"&&!selected.has(id))filter();
        else edit(e,[e]);
      },grid,"slot");
      cell.dataset.itemId=id;cell.setAttribute("role","checkbox");
      drawItemCell(cell,id);
      const e={id,price,qty,item,cell,group:itemGroup(id,item),badge:add("b","",cell,"qty")};
      entries.set(id,e);
      // An inventory double-click equips gear. This grid only selects for sale.
      const inspect=()=>{
        showInspection(cell,id);
        const label=inspection?.querySelector(".inspect-head small");
        if(label)label.textContent="單價 "+price.toLocaleString()+" 金　可售 ×"+limit(e);
        // A second, open inventory can anchor the tooltip over the sale grid.
        if(!inspection)return;
        const bounds=el.getBoundingClientRect(),width=inspection.offsetWidth;
        if(bounds.right+width+10<=innerWidth)inspection.style.left=(bounds.right+6)+"px";
        else if(bounds.left>=width+10)inspection.style.left=(bounds.left-width-6)+"px";
        else inspection.style.pointerEvents="none";
      };
      cell.onpointerenter=event=>{if(event.pointerType!=="touch")inspect();};
      cell.onfocus=inspect;
      cell.onpointerleave=cell.onblur=deferInspectionClose;
    }
    grid.onscroll=()=>{if(inspectionAnchor&&grid.contains(inspectionAnchor))hideInspection();};
    filter();
  }
  function stockList() {
    if(room.facility!==mode)state.selling=false;
    const tabs=add("div","",body,"toolbar vendor-tabs");
    for(const [sale,label,image] of [[false,"購買","assets/world/hud-bag.webp"],[true,"出售","assets/items/12.webp"]]){
      const tab=btn(label,()=>{
        state.selling=sale;state.vendorView=null;state.vendorError="";
        showPanel();
      },tabs);
      tab.setAttribute("aria-pressed",String(!!state.selling===sale));
      tab.disabled=sale && room.facility!==mode;
      illustrateControl(tab,image);
    }
    if(state.selling)return vendorList();
    const entries=Object.entries(catalog.shop).filter(([id])=>villageSells(mode,id))
      .sort((a,b)=>a[1]-b[1]).map(([id,price])=>{
        const {name,icon}=catalog.items[id];
        const quantity=id===arrowId?arrowBundle:1;
        return {id,icon,title:name+(quantity>1?" ×"+quantity:""),price,quantity,status:price.toLocaleString()+" 金"};
      });
    serviceDesk({body,add,btn,showPanel},state,"stock-"+mode,entries,(page,entry)=>{
      const {id,quantity,title,price}=entry;
      const info=add("div","",page,"shop-info");
      describeItem(info,id,"背包持有 ×"+(hero.bag[id]||0));
      equipmentComparison(info,id,null,defaultSlot(id),true);
      if(mode==="shop"){
        const effect=Array.from(info.querySelectorAll("details")).find(e=>e.querySelector("summary")?.textContent==="效果");
        if(effect)effect.open=true;
      }
      const row=add("label","",page,"stock-quantity");
      const unit=quantity>1?"組數":"數量";
      add("span",unit,row);
      const input=add("input","",row);
      input.type="number";input.inputMode="numeric";input.min="1";input.step="1";input.value="1";
      input.setAttribute("aria-label","購買"+unit);
      input.addEventListener("focus",()=>input.select());
      const received=add("span","",row);
      const cost=add("div","",page,"service-cost");
      add("span","總價",cost);
      const total=add("b","",cost);
      const actions=add("div","",page,"quest-actions");
      const buy=btn("購買",async()=>{
        if(!buy.isConnected || !refreshPrice() || !villageSells(mode,id))return;
        const count=input.valueAsNumber;
        if(id===mediumHealId && cloudSession){
          buy.disabled=true;
          try{await accountAction("buyMediumHeal",{qty:count,expectedGold:price*count})}
          catch(error){showPanel(error.message);return}
        }else{
          hero.gold-=price*count;
          put(id,quantity*count);
          save();syncHUD();
        }
        showPanel("已買入 "+catalog.items[id].name+" ×"+(quantity*count).toLocaleString());
        body.querySelector(".service-desk .quest-actions button:not(:disabled)")?.focus({preventScroll:true});
      },actions);
      function refreshPrice(){
        const n=input.valueAsNumber,sum=price*n,items=n*quantity;
        const valid=/^[0-9]+$/.test(input.value) && n>0 && Number.isSafeInteger(sum) &&
          Number.isSafeInteger(items+(hero.bag[id]||0));
        const onsite=room.facility===mode;
        received.textContent=valid?"× "+items.toLocaleString()+(quantity>1?" 支":""):"";
        total.textContent=valid?sum.toLocaleString()+" 金":"—";
        total.classList.toggle("insufficient",!valid||sum>hero.gold);
        input.setAttribute("aria-invalid",String(!valid));
        buy.disabled=!onsite||!valid||sum>hero.gold;
        buy.textContent=!onsite?"請到"+townNpcs[mode].venue:!valid?"請輸入正整數":sum>hero.gold?"金幣不足":"購買";
        return !buy.disabled;
      }
      input.addEventListener("input",refreshPrice);
      input.addEventListener("keydown",e=>{
        if(e.key==="Enter"&&!e.repeat&&!e.isComposing){e.preventDefault();buy.click();}
      });
      refreshPrice();
    },"目前沒有商品");
  }
  function details(id, fromSlot = null) {
    const item = catalog.items[id],
      box = add("div", "", body, "detail");
    btn(
      "‹ 返回",
      () => {
        chosen = null;
        showPanel();
      },
      box,
    );
    describeItem(box, id, fromSlot ? "穿戴中 · " + slots[fromSlot] : "背包");
    equipmentComparison(box,id,fromSlot);
    if (!cloudExpedition && isWorkshopGear(id)) {
      btn(item.locked ? "解除鎖定" : "鎖定裝備", () => {
        const next = alterGear(id, fromSlot, {locked: !item.locked});
        if (next) chosen = {id: next, slot: fromSlot};
        showPanel();
      }, box);
      btn("裝備加工", () => { openPanel("smith"); gameWindows.get("smith")?.workshop(id, fromSlot); }, box);
    }
    const drops = !cloudExpedition && dismantleYield(id);
    if (drops && chosen?.confirmDismantle) {
      const source = fromSlot ? "身上的" : "背包中的";
      const reward = "50% 取得 " + catalog.items[drops.gem].name + " ×1" +
        (drops.stone ? "，另有 " + Math.round(drops.rate*100) + "% 取得 " + catalog.items[drops.stone].name + " ×" + drops.count : "");
      add("p","將消耗" + source + item.name + " ×1。" + reward + "。",box);
      const cancel = btn("取消",() => { chosen.confirmDismantle = false; showPanel(); },box);
      btn("確認分解",() => {
        if (chosen?.id !== id || !chosen.confirmDismantle || (chosen.slot || null) !== fromSlot) return;
        chosen = null;
        const rewards = dismantleItem(id,fromSlot);
        syncHUD();
        showPanel(rewards ? "已分解 " + item.name + " · " + (rewards.join("、") || "未取得素材") : "物品已變更");
      },box);
      cancel.focus({preventScroll:true});
      return;
    }
    if (drops) btn("分解",() => { chosen.confirmDismantle = true; showPanel(); },box);
    if(fromSlot==="job_eq"){add("small",gmJobSwap()?"GM · 從背包切換職業":"固定職業",box);return;}
    if (fromSlot) {
      btn(
        "卸下",
        () => {
          if (!unwear(fromSlot)) return;
          chosen = null;
          syncHUD();
          showPanel();
        },
        box,
      );
      return;
    }
    const options = fittingSlots(id);
    if (options.length) {
      const bar = add("div", "", box, "toolbar");
      for (const k of options) {
        const old = catalog.items[hero.gear[k]],
          b = btn(
            item.cardOf
              ? slots[k] + (old ? " · 替換" + old.name : " · 裝上")
              : "裝備" + (old ? " · 替換" + old.name : ""),
            () => {
              if (wear(id, k)) {
                chosen = null;
                showPanel();
                syncHUD();
                notice("已裝備 " + item.name);
              } else showPanel("請確認等級、雙手武器或重複卡片限制");
            },
            bar,
          );
        if (
          item.type === "equipment" &&
          !item.cardOf &&
          ["A", "S"].includes(item.tier) &&
          hero.level < 30
        ) {
          b.disabled = true;
          b.textContent = "Lv.30 可穿戴";
        }
      }
    } else if (!cloudExpedition && item.effect?.type === "grant_gold") {
      btn(
        "打開 · " + item.effect.value.toLocaleString() + " 金幣",
        () => {
          if (!hero.bag[id]) return;
          put(id, -1);
          hero.gold += item.effect.value;
          save();
          syncHUD();
          chosen = null;
          showPanel();
        },
        box,
      );
    } else if(!cloudExpedition && item.effect?.type==="reroll_attributes" && hero.bag[id]){
      btn("使用屬性重製藥水",()=>{
        const keys=Object.keys(statNames);
        const refund=keys.reduce((sum,key)=>sum+hero.attributes[key]-1,0);
        if(!refund)return notice("目前沒有可退回的屬性點");
        if(!confirm("退回 "+refund+" 點屬性，重新自由分配？")||!hero.bag[id])return;
        for(const k of keys)hero.attributes[k]=1;
        hero.statusPoints+=refund;hero.allocatedAttrs={};put(id,-1);
        hero.hp=Math.min(hero.hp,stats().hp);save();syncHUD();showPanel("已重製屬性");
      },box);
    } else if (potionResource(id)) {
      btn(
        "使用藥水",
        () => {
          drink(id);
          chosen = null;
          showPanel();
        },
        box,
      );
    }
  }
  function closeDismantle(message = "") {
    batch = null;
    showPanel(message);
    body.querySelector(".dismantle-entry")?.focus({preventScroll: true});
  }
  function drawDismantle() {
    const selection = batch.selection;
    const count = [...selection.values()].reduce((sum, n) => sum + n, 0);
    const controls = add("div", "", body, "bag-search");
    if (batch.review) {
      btn("‹ 返回勾選", () => { batch.review = false; showPanel(); }, controls);
      add("strong", "分解 " + count + " 件裝備？", body);
      add("p", "確認後會消耗勾選的裝備。每件有 " + Math.round(gemChance * 100) + "% 機率取得同階強化寶石。", body, "summary");
      for (const [id, n] of selection) {
        const drops = dismantleYield(id);
        const item = catalog.items[id];
        const row = add("div", "", body, "dismantle-row");
        icon(item, row);
        add("span", [item.tier, item.name, item.enhance ? "+" + item.enhance : "", "×" + n].filter(Boolean).join(" "), row);
        row.title = facts(id).join("\n");
        if(item.enchantments?.length)displayFacts(row,item.enchantments.map(enchantFact));
        if (drops?.stone) add("small", Math.round(drops.rate * 100) + "% · " +
          catalog.items[drops.stone].name + " ×" + drops.count + "／件", row);
      }
      btn("確認分解 " + count + " 件", () => {
        if (!batch?.review || batch.selection !== selection) return;
        batch = null;
        const result = dismantleBagSelection(selection);
        syncHUD();
        closeDismantle("已分解 " + result.consumed + " 件" +
          (result.skipped ? "，略過 " + result.skipped + " 件" : "") + " · " +
          (result.rewards.join("、") || "未取得素材"));
      });
      return;
    }
    btn("‹ 返回背包", () => closeDismantle(), controls);
    const review = btn("分解已選 " + count + " 件", () => {
      batch.review = true;
      showPanel();
      body.querySelector("button")?.focus({preventScroll: true});
    }, controls);
    review.disabled = !count;
    const readEntries = bagControls({body, add, btn}, batch, showPanel);
    const visible = readEntries();
    if (!visible.length) {
      add("p", "目前沒有符合條件的可分解裝備", body, "summary");
      return;
    }
    const redraw = (focusId) => {
      const y = body.scrollTop;
      showPanel();
      body.scrollTop = y;
      const next = [...body.querySelectorAll("[data-pick]")].find(el => el.dataset.pick === focusId);
      next?.focus({preventScroll: true});
    };
    const all = visible.every(([id, n]) => selection.get(id) === n);
    const selectAll = btn(all ? "取消本頁全選" : "全選顯示裝備", () => {
      for (const [id, n] of visible) {
        if (all) selection.delete(id);
        else selection.set(id, n);
      }
      redraw("*");
    }, controls);
    selectAll.dataset.pick = "*";
    const grid = add("div", "", body, "inventory-grid");
    for (const [id, n] of visible) {
      const cell = btn("", () => {
        if (selection.has(id)) selection.delete(id);
        else selection.set(id, n);
        redraw(id);
      }, grid, "slot");
      drawItemCell(cell, id);
      cell.dataset.pick = id;
      cell.setAttribute("role", "checkbox");
      cell.setAttribute("aria-checked", String(selection.has(id)));
      cell.setAttribute("aria-label", catalog.items[id].name + " ×" + n);
      cell.title = facts(id).join("\n");
      add("b", selection.has(id) ? "✓" : "□", cell, "dismantle-check");
      if (n > 1) add("b", selection.has(id) && selection.get(id) !== n ? selection.get(id) + "/" + n : "×" + n, cell, "qty");
    }
  }
  function showPanel(message = "") {
    if (inspectionAnchor && body.contains(inspectionAnchor)) hideInspection();
    if (bagGrid) {
      listTop = bagGrid.scrollTop;
      listBodyTop = body.scrollTop;
      bagGrid = refreshBag = null;
    }
    const journalPage=mode==="journal"?body.querySelector(".journal-page"):null;
    const journalTop=journalPage && journalPage.dataset.tab===state.tab ? journalPage.scrollTop : 0;
    body.replaceChildren();
    lastData = snapshot();
    if (mode==="skills") return drawSkillTree(body,add,btn,state,showPanel);
    if (mode==="party") return drawParty(body,add,btn);
    if (mode==="aid") return drawAidOptions(body,add,btn);
    if (message)
      add("p", message, body, "summary").setAttribute("role", "status");
    if (mode==="system"){
      btn("遊戲說明",()=>openVillageGuide());
      btn("切換角色",()=>changeSession("character"));
      btn("登出",()=>changeSession("logout"));
      return;
    }
    if (mode === "ranking") return renderRanking({body,add,btn,showPanel},state);
    if (mode === "boss") return drawBossChallenges({body,add,btn,showPanel});
    if (mode === "trade") return renderTrade({body, add, btn, showPanel}, state);
    if(mode==="vault")return renderVault({body,add,btn,showPanel,drawItemCell},state);
    if (mode === "directory") {
      const entries=Object.entries(townNpcs).map(([id,npc])=>({
        id,title:npc.venue,icon:villageArt("house",id),status:id==="pets" && !FieldLoot.petsOpen ? "尚未開放" : streetLabel(npc.street),npc
      }));
      function streetLabel(id){return id==="town"?"主街":regions[id].name.split("・").at(-1);}
      entries.unshift({id:"vault",title:"共用倉庫",icon:"assets/world/hud-bag.webp",status:"帳號共用"});
      entries.push(
        {id:"trade",title:"交易與商店",icon:npcArt("appraise"),status:"拍賣場"},
        {id:"ranking",title:"排行榜",icon:MonsterMaterials[9][0].icon,status:"狩獵積分"},
        {id:"boss",title:"BOSS 挑戰",icon:bossArt(expeditionBossMap()),status:"挑戰預約"},
        {id:"journal",title:"任務手冊",icon:"assets/world/hud-map.webp",status:"旅程與任務"}
      );
      serviceDesk({body,add,btn,showPanel},state,"directory",entries,(page,entry)=>{
        const {id,npc,title,status}=entry;
        journalImage({add},page,npc?villageArt("room",id):entry.icon).className="directory-scene";
        add("strong",title,page);
        add("div",npc?status+" · "+npc.name:status,page,"trial-region");
        const offsite=id==="shop"&&room.facility!==id;
        if(id==="pets"&&!FieldLoot.petsOpen)return;
        if(offsite)add("small","請到主街的雜貨店內購買。",page);
        const actions=add("div","",page,"quest-actions");
        btn("開啟",()=>id==="boss"?openChallenge(expeditionBossMap()):openPanel(id),actions).disabled=offsite || !!(npc&&hero.downed);
      });
      btn("遊戲說明",()=>openVillageGuide());
      btn("儲存並登出",()=>changeSession("logout"));
      return;
    }
    if (mode === "journal") {
      renderJournal({body, add, btn, showPanel}, state);
      const page=body.querySelector(".journal-page");page.dataset.tab=state.tab;page.scrollTop=journalTop;
      return;
    }
    if (mode === "stats") {
      const st = stats();
      const banner = add("div", "", body, "character-banner");
      const portrait = add("img", "", banner);
      portrait.src = actorPortrait();
      portrait.alt = "";
      const tag = add("div", "", banner);
      add(
        "strong",
        hero.name + " · " +
          jobTitle(),
        tag,
      );
      add("small", statusLine(), tag, "status-line");
      btn("職業技能樹",()=>openPanel("skills"),tag);
      const badge = add("div", "", banner, "point-balance");
      add("small", "可分配", badge);
      badge.title="BASE 每升一級可自由分配 2 點";
      add("b", String(hero.statusPoints), badge);
      const list = add("div", "", body, "attribute-list");
      for (const [key, label] of Object.entries(statNames)) {
        const row = add("div", "", list, "attribute-line");
        const name = btn(
          label,
          () => {
            expandedStat = expandedStat === key ? null : key;
            showPanel();
            body.querySelector('[data-inspect="' + key + '"]').focus();
          },
          row,
          "inspect-stat",
        );
        name.dataset.inspect = key;
        name.setAttribute("aria-expanded", String(expandedStat === key));
        add("small", key.toUpperCase(), name);
        const total = Number(st[key].toFixed(1)),
          bonus = total - hero.attributes[key];
        const value = add("strong", String(total), row);
        value.title =
          "角色 " +
          hero.attributes[key] +
          "，加成 " +
          bonus +
          "，已自主分配 " +
          (hero.allocatedAttrs[key] || 0);
        if (bonus) add("small", "加成 +" + bonus, value);
        const plus = btn(
          "+",
          () => {
            if (allocatePoint(key)) {
              body
                .querySelector('[data-stat="' + key + '"]:not(:disabled)')
                ?.focus();
            }
          },
          row,
        );
        plus.dataset.stat = key;
        plus.disabled = hero.statusPoints < 1 || visitBuildLocked();
        plus.setAttribute("aria-label", "提高" + label);
        if (expandedStat === key) {
          const next = stats(key);
          const effects = [
            ["攻擊", "atk"],
            ["固定減傷", "flatDef"],
            ["命中值", "hit"],
            ["迴避值", "dodge"],
            ["連擊率", "combo"],
            ["最大 HP", "hp"],
            ["HP 自然恢復", "hpRegen"],
            ["最大 MP", "maxMp"],
            ["MP 自然恢復", "mpRegen"],
          ]
            .filter(([, k]) => next[k] > st[k])
            .map(([name, k]) => name + " +" + (next[k] - st[k]));
          if(key==="dex"){
            const pct=value=>Number((chantReduction(value)*100).toFixed(1))+"%";
            effects.push(st.dex>=40?"詠唱時間已縮短 30%":"詠唱縮短 "+pct(st.dex)+" → "+pct(next.dex));
          }
          if (next.crit > st.crit)
            effects.push(
              "暴擊率 +" +
                Number(((next.crit - st.crit) * 100).toFixed(1)) +
                "%",
            );
          add(
            "small",
            "角色 " +
              hero.attributes[key] +
              "（已配 " +
              (hero.allocatedAttrs[key] || 0) +
              "）　加成 +" +
              bonus +
              "。下一點：" +
              (effects.join("、") || "目前武器的戰鬥數值無增幅"),
            row,
            "stat-effect",
          );
        }
      }
      const strip = (title, values) => {
        add("h3", title, body, "section-heading");
        const grid = add("div", "", body, "stats-strip");
        for (const [label, val] of values) {
          const cell = add("div", "", grid);
          add("small", label, cell);
          add("b", String(val), cell);
        }
      };
      const num = (n) => Number(Number(n || 0).toFixed(1)),
        pct = (n) => num(n) + "%";
      strip("戰鬥能力", [
        ["最大 HP", st.hp],
        ["HP 自然恢復", "+" + st.hpRegen + " HP／5秒"],
        ["最大 MP", st.maxMp],
        ["MP 自然恢復", "+" + st.mpRegen + " MP／5秒"],
        ["攻擊", st.atk],
        ["物防率", pct(st.def)],
        ["魔防率", pct(st.magicDef)],
        ["抗擊退", pct(st.knockResist)],
        ["命中值", num(st.hit)],
        ["迴避值", num(st.dodge)],
        ["格擋", pct(st.blockChance)],
        ["暴擊", pct(st.crit * 100)],
        ["連擊", pct(st.combo)],
      ]);
      add("p", "HP 脫戰站定每 5 秒回復，每 5 VIT 多回 1 HP。MP 在移動和戰鬥中也每 5 秒回復，每 5 INT 多回 1 MP。", infoFold(body,"自然回復條件"), "profile-note");
      const elements = rules.getElementCombatProfile(st.equipment).elements;
      drawResistancePanel(body, add, btn, elements, state);
      const att = elements.filter((e) => e.attackLevel);
      add(
        "p",
        "武器屬性　" +
          (att.map((e) => e.label + " Lv." + e.attackLevel).join("、") || "無"),
        body,
        "profile-note",
      );
      const sets = [
        ...rules.getEquippedSetInfo(st.equipment),
        ...rules.getTierSetInfo(st.equipment),
      ];
      add("h3", "套裝與附魔", body, "section-heading");
      for (const set of sets)
        add(
          "p",
          set.name +
            " · " +
            set.count +
            " 件　" +
            (set.tiers
              .filter((t) => t.active)
              .map((t) => t.desc)
              .join("、") || "未達套裝效果"),
          body,
          "profile-note",
        );
      add(
        "p",
        "附魔　" +
          (rules
            .summarizeEquippedEnchantments(st.equipment)
            .map((e) => e.label + " +" + e.value + e.unit)
            .join("、") || "無"),
        body,
        "profile-note",
      );
      return;
    }
    if (mode === "settings") {
      settingsPanel({ add, btn, body, state, showPanel });
      return;
    }
    if (mode === "map") return renderExpedition({body,add,btn,showPanel},state);
    if (townNpcs[mode] && mode !== "shop") {
      drawTownPanel(mode, { body, add, btn, icon, showPanel, stockList }, state);
      return;
    }
    if (mode === "shop") {
      const banner=add("div","",body,"npc-banner");
      journalImage({add},banner,npcArt(mode),townNpcs[mode].name);
      const info=add("div","",banner);
      add("b",townNpcs[mode].name,info);
      add("small","持有 "+hero.gold.toLocaleString()+" 金",info);
      stockList();
      return;
    }
    if (chosen) {
      details(chosen.id, chosen.slot);
      return;
    }
    if (mode === "gear") {
      const bar = add("div", "", body, "loadout-actions");
      if(!cloudExpedition){
        btn("裝備方案", () => { state.presets = !state.presets; showPanel(); }, bar);
        if (state.presets) renderPresets({body, add, btn, showPanel},state);
      }
      if (frostBadgeEquipped()) {
        const frost = btn("❄ 凍霜姿態", () => {
          hero.frostStance = !hero.frostStance;
          save(); updateFrostHUD(); showPanel();
          body.querySelector(".frost-stance")?.focus({preventScroll:true});
        }, bar, "frost-stance");
        frost.setAttribute("aria-pressed", String(!!hero.frostStance));
        frost.textContent = hero.frostStance ? "❄ 凍霜中" : "❄ 啟用凍霜";
        frost.title = "攻擊帶水屬性 Lv.2，每次命中累積 1 點冰凍值";
      }
      const autoEquip = btn(comparingArmor ? "配裝中…" : "一鍵穿裝", equipRecommended, bar, "auto-equip");
      autoEquip.disabled = comparingArmor || visitBuildLocked();
      autoEquip.title = "保留目前武器，以面板 ATK 搭配防具與飾品";
      const equip = add("div", "", body, "paperdoll");
      const figure = add("div", "", equip, "figure");
      figure.setAttribute("aria-label",hero.name);
      const doll=add("img","",figure,"figure-sprite");doll.src=actorIdle();doll.alt="";
      for (const [slot, label] of Object.entries(slots)) {
        const id = hero.gear[slot],
          item = catalog.items[id];
        const el = item
          ? btn(
              "",
              () => {
                chosen = { id, slot };
                showPanel();
              },
              equip,
              "slot equipped",
            )
          : add("div", "", equip, "slot vacant");
        el.dataset.slot = slot;
        if (slot === "shield" && catalog.items[hero.gear.weapon]?.hand2) {
          const reason = "雙手武器占用副手";
          el.classList.add("offhand-blocked");
          el.setAttribute("role", "img");
          el.setAttribute("aria-label", reason);
          el.title = reason;
          add("span", "━", el, "offhand-bar").setAttribute("aria-hidden", "true");
          add("small", label, el);
          continue;
        }
        if (item) {
          drawItemCell(el, id);
          attachItem(el, id, slot);
          el.setAttribute("aria-label", label + " · " + item.name);
        } else {
          const sample = Object.values(catalog.items).find(
            (a) =>
              a.icon && (slot.startsWith("card") ? a.cardOf : a.slot === slot && (slot !== "shield" || !a.weapon)),
          );
          if (sample) icon(sample, el);
        }
        makeSlotTarget(el, slot);
        add("small", label, el, item ? "equipped-slot-label" : "");
      }
      const s = stats(),
        strip = add("div", "", body, "stats-strip");
      for (const [label, value] of [
        ["攻擊", s.atk],
        ["物防率", Number(s.def.toFixed(1))+"%"],
        ["生命", s.hp],
        ["暴擊", Number((s.crit * 100).toFixed(1)) + "%"],
      ]) {
        const cell = add("div", "", strip);
        add("small", label, cell);
        add("b", String(value), cell);
      }
      if (!linkedGear)
        btn("打開背包", () => openPanel("bag"), body, "switch-window");
      return;
    }
    if (batch && !cloudExpedition) {
      drawDismantle();
      return;
    }
    const readEntries = bagControls({body, add, btn}, state, showPanel, cloudExpedition ? null : () => {
      batch = {selection: new Map(), review: false, filters: {...defaultBagFilters(), group: "equipment"}};
      showPanel();
      body.querySelector("button")?.focus({preventScroll: true});
    });
    const grid = bagGrid = add("div", "", body, "inventory-grid");
    makeBagTarget(grid);
    const foot = add("div", "", body, "inventory-foot");
    const gold = add("strong", "", foot);
    const pack=btn("",()=>openPanel("vault"),foot,"pack-limit");
    pack.title="已用格數／背包上限 · 回城開啟共用倉庫或擴充";
    if (!linkedGear) btn("角色裝備", () => openPanel("gear"), foot, "switch-window");
    const cells = new Map();
    let lastFit;
    refreshBag = () => {
      const top = grid.scrollTop, outer = body.scrollTop;
      const result = readEntries(), owned = new Set(result.map(([id]) => id));
      const fit = JSON.stringify([hero.gear, hero.badgeExp,hero.jobXp, hero.level, hero.attributes]);
      const fitChanged = fit !== lastFit;
      let before, traits;
      const anchor = inspectionAnchor && grid.contains(inspectionAnchor) ? inspectionAnchor : null;
      if (anchor) hideInspection();
      for (const [id, cell] of cells) {
        if (owned.has(id)) continue;
        cell.remove();
        cells.delete(id);
      }
      for (const [index, [id, n]] of result.entries()) {
        let cell = cells.get(id);
        if (!cell) {
          cell = createBagCell(id, grid);
          cells.set(id, cell);
        }
        if (cell !== grid.children[index]) grid.insertBefore(cell, grid.children[index] || null);
        const rating = cell.querySelector(".item-rating");
        if (rating && (fitChanged || !rating.hasAttribute("aria-label"))) {
          before ??= stats();
          traits ??= loadoutTraits(before.equipment);
          const slot = defaultSlot(id), lock = wearBlock(id, slot);
          const rank = lock ? "equal" : evaluateFit(id, slot, before, traits).rank;
          const [symbol, label] = grades[rank];
          const text = lock ? "限制" : symbol + " " + ({better:"提升",worse:"降低",mixed:"取捨",different:"不同",equal:"持平"}[rank]);
          if (rating.textContent !== text) rating.textContent = text;
          const className = "item-rating " + (lock ? "locked" : rank);
          if (rating.className !== className) rating.className = className;
          if (rating.getAttribute("aria-label") !== (lock || label)) rating.setAttribute("aria-label", lock || label);
        }
        if (cell.dataset.count !== String(n)) {
          cell.dataset.count = String(n);
          cell.setAttribute("aria-label", catalog.items[id].name + " ×" + n);
          const qty = cell.querySelector(".qty");
          if (n > 1) (qty || add("b", "", cell, "qty")).textContent = "×" + n;
          else qty?.remove();
        }
      }
      const capacity = Math.max(25, Math.ceil(result.length / 5) * 5);
      while (grid.childElementCount < capacity)
        add("div", "", grid, "slot vacant").setAttribute("aria-hidden", "true");
      while (grid.childElementCount > capacity) grid.lastElementChild.remove();
      lastFit = fit;
      const count=bagUsed(),limit=bagLimit();
      pack.textContent=count+"/"+limit+" 格 · 倉庫";
      pack.classList.toggle("full",count>=limit);
      const goldText = hero.gold.toLocaleString() + " 金幣";
      if (gold.textContent !== goldText) gold.textContent = goldText;
      grid.scrollTop = top;
      body.scrollTop = outer;
      if (anchor?.isConnected) showInspection(anchor, anchor.dataset.itemId);
    };
    refreshBag();
    grid.scrollTop = listTop;
    body.scrollTop = listBodyTop;
  }
  function createBagCell(id, grid) {
    const openDetails = () => { chosen = {id}; showPanel(); };
    const cell = btn("", openDetails, grid, "slot");
    if (fittingSlots(id).length) {
      add("small", "", cell, "item-rating");
      cell.oncontextmenu = event => { event.preventDefault(); openDetails(); };
      cell.title = "右鍵開啟物品詳情";
      cell.onclick = event => {
        if (!event.detail || event.pointerType === "touch") openDetails();
        else showInspection(cell, id);
      };
    }
    drawItemCell(cell, id);
    attachItem(cell, id);
    return cell;
  }
}
for (const action of Object.keys(potionDefaults)) {
  const slot = byId(action);
  slot.ondragover = e => {
    if (!draggedPotion) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "link";
    slot.classList.add("drop-ready");
  };
  slot.ondragleave = () => slot.classList.remove("drop-ready");
  slot.ondrop = e => {
    if (!draggedPotion) return;
    e.preventDefault();
    setPotionSlot(action, draggedPotion);
    finishDrag();
  };
}
for (const opener of document.querySelectorAll("[data-window]")) {
  opener.setAttribute("aria-pressed", "false");
  opener.onclick = () => {
    openPanel(opener.dataset.window);
    if(opener.id==="quest-track")gameWindows.get("journal")?.showTracked();
  };
}
const miniCanvas = byId("miniMap"),
  miniCtx = miniCanvas.getContext("2d");
let miniLast = "";
byId("foldMap").onclick = () => {
  byId("miniOpen").hidden = !byId("miniOpen").hidden;
  const open = !byId("miniOpen").hidden;
  byId("foldMap").textContent = open ? "−" : "+";
  byId("foldMap").setAttribute("aria-expanded", String(open));
  byId("foldMap").setAttribute(
    "aria-label",
    open ? "收起小地圖" : "展開小地圖",
  );
};
function drawMinimap() {
  if (byId("miniOpen").hidden) return;
  const scaleX = 300 / room.width,
    mapY = (y) => Math.round(9 + (y - 80) * 0.38);
  const x = Math.round(10 + p.x * scaleX),
    y = mapY(p.y),
    signature = roomId + "/" + x + "/" + y + "/" + playablePortals().length;
  if (signature === miniLast) return;
  miniLast = signature;
  const c = miniCtx;
  c.clearRect(0, 0, 320, 90);
  for (const [left, top, width] of [[0, groundY, room.width], ...room.ledges]) {
    c.fillStyle = "#749c85";
    c.fillRect(10 + left * scaleX, mapY(top), width * scaleX, 3);
  }
  for (const [start, end, y0, y1] of room.stairs || []) {
    c.strokeStyle = "#749c85";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(10 + start * scaleX, mapY(y0));
    c.lineTo(10 + end * scaleX, mapY(y1));
    c.stroke();
  }
  c.fillStyle = "#d9b379";
  for (const [anchor, top, bottom] of room.ropes)
    c.fillRect(9 + anchor * scaleX, mapY(top), 2, mapY(bottom) - mapY(top));
  for (const gate of playablePortals()) {
    const destination = regions[gate.to];
    if (destination.hidden && !hero.visited.includes(gate.to)) continue;
    c.fillStyle = destination.hidden ? "#ffdb73" : destination.facility ? "#edb47e" : "#8be2e4";
    c.fillRect(8 + gate.x * scaleX, mapY(gate.y) - 8, 5, 7);
  }
  if (room.facility) {
    c.fillStyle = "#f2a4b3";
    c.fillRect(
      8 + townNpcs[room.facility].npcX * scaleX,
      mapY(groundY) - 8,
      5,
      7,
    );
  }
  c.fillStyle = "#342a22";
  c.fillRect(x - 5, y - 12, 10, 10);
  c.fillStyle = "#ffe59a";
  c.fillRect(x - 3, y - 10, 6, 6);
}

// Use the measured free span so additional learned actions never cover the dock.
{
  const deck=document.querySelector(".combat-deck"), vitals=document.querySelector(".readouts"),
    dock=document.querySelector(".adventure-hud .dock"), quick=deck.querySelector(".quickbar"), jobs=byId("jobBar");
  const fit=new ResizeObserver(()=>{
    const left=vitals.getBoundingClientRect().right+6, right=dock.getBoundingClientRect().left-6;
    const narrow=matchMedia("(max-width:880px),(pointer:coarse)").matches;
    const span=narrow ? jobs.offsetWidth : quick.offsetWidth+(jobs.offsetWidth?jobs.offsetWidth+8:0);
    const stacked=span>right-left;
    const half=(stacked&&!narrow ? quick.offsetWidth : span)/2;
    const center=narrow&&stacked ? innerWidth/2 : Math.max(left+half,Math.min(innerWidth/2,right-half));
    deck.classList.toggle("stacked",stacked);
    deck.style.setProperty("--deck-center",Math.round(center)+"px");
  });
  for(const item of [vitals,dock,quick,jobs,deck.parentElement])fit.observe(item);
}
