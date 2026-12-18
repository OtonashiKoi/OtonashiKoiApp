// Shared equipment workspace. All changes still go through the character's wear/unwear rules.
const linkedKey = "little-otonashi-link-equipment";
let linkedGear = true;
try {
  linkedGear = localStorage.getItem(linkedKey) !== "false";
} catch {}
const isLoadout = (mode) => mode === "bag" || mode === "gear";
const otherLoadout = (mode) => (mode === "bag" ? "gear" : "bag");
function updateBindingButtons() {
  for (const b of document.querySelectorAll(".bind-gear")) {
    b.textContent = linkedGear ? "已連動" : "連動";
    b.setAttribute("aria-label", "連動裝備與背包");
    b.setAttribute("aria-pressed", String(linkedGear));
    b.closest(".game-window").classList.toggle("linked", linkedGear);
  }
}
function dockLoadout(anchor, x, y) {
  const gear = gameWindows.get("gear")?.el,
    bag = gameWindows.get("bag")?.el;
  if (!gear || !bag) return;
  updateBindingButtons();
  const offset = gear.offsetWidth + 3,
    w = offset + bag.offsetWidth;
  const saved = !anchor && savedPosition("linked-loadout");
  const left = clamp(
    anchor
      ? anchor.mode === "bag"
        ? x - offset
        : x
      : (saved?.[0] ?? Math.round((innerWidth - w) / 2)),
    0,
    Math.max(0, innerWidth - w),
  );
  const top = clamp(
    anchor ? y : (saved?.[1] ?? Math.round(innerHeight * 0.13)),
    0,
    Math.max(0, innerHeight - Math.max(gear.offsetHeight, bag.offsetHeight)),
  );
  gear.style.left = left + "px";
  bag.style.left = left + offset + "px";
  gear.style.top = bag.style.top = top + "px";
}
let inspectionAnchor = null,
  inspection = null,
  inspectionTimer = null,
  draggedGear = null;
const weapons = {
  sword_1h: "單手劍",
  sword_2h: "雙手劍",
  axe_1h: "單手斧",
  axe_2h: "雙手斧",
  mace_1h: "單手槌",
  mace_2h: "雙手槌",
  staff_1h: "單手杖",
  staff_2h: "雙手杖",
  dagger: "匕首",
  offhand_dagger: "副手短匕",
  bow: "弓",
  dice: "骰子",
};
const statRows = [
  ["atk", "攻擊"],
  ["flatDef", "固定減傷"],
  ["def", "物防率", "%"],
  ["magicDef", "魔防率", "%"],
  ["knockResist", "抗擊退", "%"],
  ["hp", "最大生命"],
  ["hpRegen", "HP 自然恢復", " HP／5秒"],
  ["maxMp", "最大 MP"],
  ["mpRegen", "MP 自然恢復", " MP／5秒"],
  ["hit", "命中"],
  ["dodge", "迴避"],
  ["crit", "暴擊率", "%", 100],
  ["blockChance", "格擋率", "%"],
  ["combo", "連擊率", "%"],
];
function markFit(id) {
  const valid = fittingSlots(id);
  for (const cell of document.querySelectorAll(".paperdoll [data-slot]")) {
    const fit = valid.includes(cell.dataset.slot);
    cell.classList.toggle("fits", fit && !wearBlock(id, cell.dataset.slot));
    cell.classList.toggle(
      "fit-locked",
      fit && !!wearBlock(id, cell.dataset.slot),
    );
  }
}
function hideInspection() {
  clearTimeout(inspectionTimer);
  inspection?.remove();
  inspection = null;
  inspectionAnchor?.removeAttribute("aria-describedby");
  inspectionAnchor = null;
  if (!draggedGear) markFit(null);
}
function addText(box, tag, text, cls) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  box.append(el);
  return el;
}
// Grade a roll against its own pool, independent of the equipment tier.
function enchantQuality(e) {
  const attr=townData.enchant.bands[e?.band]?.attrs?.find(a=>a.key===e.key);
  const max=Number(attr?.max)||0;
  const ratio=max>0 ? Number(e.value)/max : 0;
  return {index:ratio>=.95 ? 3 : ratio>=.8 ? 2 : ratio>=.6 ? 1 : 0,max};
}
function equipmentQuality(item) {
  return (item?.enchantments||[]).reduce((best,e)=>Math.max(best,enchantQuality(e).index),0);
}
function enchantFact(e) {
  const {index,max}=enchantQuality(e),unit=e.unit||"";
  const value=(e.value>0?"+":"")+e.value+unit;
  const text=(e.label||e.key)+" "+value+(max>0?" / "+max+unit:"");
  return {index,text};
}
function displayFacts(parent,lines) {
  for(const line of lines){
    if(!line)continue;
    if(typeof line==="string")addText(parent,"p",line);
    else{
      const row=addText(parent,"div",line.text,"enchant-roll");
      row.dataset.quality=String(line.index);
    }
  }
}
function itemFactGroups(id, rich=false) {
  const i = catalog.items[id],
    fit = fittingSlots(id),
    groups={};
  function group(name){return groups[name]??=[];}
  let rows=group("概要");
  rows.push(
    [
      i.tier && i.tier + " 階",
      FieldLoot.retiredWeapon(id,i) ? "已停用" : i.weapon
        ? weapons[i.weapon]
        : i.cardOf
          ? "怪物卡"
          : slots[i.slot] || bagGroups[itemGroup(id, i)],
      i.hand2 ? "雙手" : null,
      i.enhance ? "強化 +" + i.enhance : null,
    ]
      .filter(Boolean)
      .join(" · "),
  );
  rows=group("使用與穿戴");
  if(FieldLoot.retiredWeapon(id,i))rows.push("副手武器已停用 · 不可穿戴或交易");
  if (shotRanges[i.weapon]) {
    const range = shotRanges[i.weapon];
    rows.push("普攻　近身敲擊");
    rows.push("遠攻射程　" + range);
  }
  const art=weaponSkillDefs[i.weapon];
  if (art) rows.push("武技　"+art.name+" · "+weaponSkillCost(i.weapon)+" · "+art.cooldown+" 秒");
  if (mpCosts[i.weapon]) rows.push("遠攻　" + mpCosts[i.weapon] + " MP");
  if (i.weapon === "bow") rows.push("每次射擊　箭矢 ×1");
  if (fit.length)
    rows.push(
      "可穿戴　" +
        fit.map((k) => slots[k]).join("／") +
        (i.type === "equipment" && !i.cardOf && ["A", "S"].includes(i.tier)
          ? "　Lv.30"
          : ""),
    );
  rows=group("能力與詞條");
  const attrs = Object.entries(i.stats || {})
    .filter(([, v]) => v)
    .map(([k, v]) => (statNames[k] || k) + " " + (v > 0 ? "+" : "") + v);
  rows.push(...attrs);
  for (const [el, lv] of Object.entries(rules.resolveElementsMap(i)))
    rows.push(rules.ELEMENT_LABELS[el] + "屬性 Lv." + lv);
  for (const e of i.enchantments || []) {
    const fact=enchantFact(e);
    rows.push(rich?fact:fact.text);
  }
  rows=group("效果");
  if (i.cardOf)
    rows.push(
      [i.card, cardNotes[cardOfMob.get(i.baseId || id)]]
        .filter(Boolean)
        .join(" · "),
    );
  if (i.type === "job_badge") {
    const bp = professionProgress(id);
    rows.push(
      (secondJobs.has(id)?"二轉徽章 Lv.":"徽章 Lv.") +
        bp.level +
        "/"+bp.maxLevel +
        (bp.atMax
          ? "　已滿"
          : "　JOB " + bp.expIntoLevel + "/" + bp.expToNext),
    );
    if(firstBadges.has(id)) {
      const role=badgeProfile(id);
      rows=group(role.name+" · "+jobWeaponLabel(id)+"時生效");
      rows.push("生命 ×"+role.hp+"%　抗擊退 "+role.resist+"%",
        "物防 ×"+role.physical+"%　魔防 ×"+role.magic+"%");
      if(role.outgoing)rows.push("個人攻擊傷害 ×"+role.outgoing+"%");
      rows=group("職業技能");
      rows.push("職業技能樹 · "+availableSP(id)+" SP");
      for(const sk of skillBooks.get(id)){
        const rank=trainingRank(id,sk.key);
        if(!rank){rows.push((sk.passive?"被動":"主動")+" · "+sk.name+" · 未學習");continue;}
        rows.push((sk.passive?"被動":"主動")+" · "+sk.name+" Lv."+rank+" · "+
          (sk.passive?passiveText(sk,rank):skillDescription(activeAtRank(sk,rank,id))));
      }
    } else rows.push("此職業尚未開放");
  }
  rows=group("效果");
  if (i.effect?.type === "grant_gold")
    rows.push("開啟獲得 " + i.effect.value + " 金幣");
  if (potionResource(id)) rows.push("回復 " + potionAmount(id) + " " + potionResource(id).toUpperCase());
  if (i.description) rows.push(i.description);
  for (const effect of (i.type==="job_badge"?[]:i.effectLines)||[])
    if (!rows.includes(effect) && !(i.type === "job_badge" &&
        (/主動技能（|特殊技能（/.test(effect) || i.jobSkills?.some(sk => effect.startsWith("・" + sk.name)))))
      rows.push(effect);
  if (fit.length) {
    rows=group("套裝");
    const sample = { [fit[0]]: gearEntry(id) };
    for (const set of rules.getEquippedSetInfo(sample))
      if (!rows.some((line) => line.includes(set.name) && line.includes("件")))
        rows.push(
          set.name +
            "　" +
            set.tiers.map((t) => t.count + "件 " + t.desc).join("／"),
        );
  }
  const base=i.baseId||id;
  if(smithRecipes.some(r=>r.outputs[0].itemId===base)){
    const sources=smithLoot.filter(x=>x.item===base).map(x=>catalog.monsters[x.monster].name);
    group("取得途徑").push(sources.join("、")+" · 鐵匠鋪訂製");
  }
  if(Object.values(rules.ENHANCE_GEMS).includes(base) || ["element-stone-water","element-stone-moon"].includes(base)){
    if(smithRecipes.some(r=>r.inputs.some(x=>x.itemId===base)))group("加工用途").push("鐵匠鋪 · 訂製裝備");
    if(base==="element-stone-water" || base==="element-stone-moon")group("取得途徑").push(base==="element-stone-water"?"大史(B) 必掉":"米拉桑(B) 必掉");
  }
  return groups;
}
function facts(id){
  return Object.values(itemFactGroups(id)).flat().filter(Boolean);
}
function equipFromBag(id, slot) {
  const why = wearBlock(id, slot);
  if (why) {
    notice(why);
    return false;
  }
  if (!wear(id, slot)) return false;
  hideInspection();
  syncHUD();
  notice("已裝備 " + catalog.items[id].name);
  return true;
}
function defaultSlot(id) {
  const list = fittingSlots(id);
  return list.find((k) => !hero.gear[k]) || list[0];
}
function describeItem(box, id, label, showStats = false) {
  const item = catalog.items[id],
    head = addText(box, "div", "", "inspect-head");
  if (item.icon) {
    const im = new Image();
    im.src = item.icon;
    im.alt = "";
    head.append(im);
  }
  const name = addText(head, "div", "");
  addText(name, "small", label);
  addText(name, "strong", item.name);
  const groups=itemFactGroups(id,true);
  addText(name,"small",groups["概要"][0]||"");
  for(const [label,lines] of Object.entries(groups)){
    if(label==="概要" || !lines.some(Boolean))continue;
    const fold=infoFold(box,label);
    if(label==="能力與詞條" && (showStats || item.enchantments?.length))fold.open=true;
    displayFacts(fold,lines);
  }
}
function showInspection(anchor, id, fromSlot = null, target = defaultSlot(id), previewLabel = "") {
  if (draggedGear) return;
  clearTimeout(inspectionTimer);
  if (
    inspectionAnchor === anchor &&
    inspection?.dataset.target === (target || "")
  )
    return;
  hideInspection();
  inspectionAnchor = anchor;
  const tip = document.createElement("aside");
  inspection = tip;
  tip.id = "item-inspection";
  tip.className = "item-inspection";
  tip.dataset.target = target || "";

  anchor.setAttribute("aria-describedby", tip.id);
  document.body.append(tip);
  tip.setAttribute("role","region");tip.setAttribute("aria-label",catalog.items[id].name+" 裝備資訊");
  tip.onpointerenter=tip.onfocusin=()=>clearTimeout(inspectionTimer);
  tip.onpointerleave=()=>{if(!tip.contains(document.activeElement))deferInspectionClose();};
  tip.onfocusout=e=>{if(!tip.contains(e.relatedTarget)&&e.relatedTarget!==anchor)deferInspectionClose();};
  tip.onkeydown=e=>{if(e.key==="Escape"){e.stopPropagation();anchor.focus();hideInspection();e.preventDefault();}};
  describeItem(tip, id, previewLabel || (fromSlot ? "穿戴中 · " + slots[fromSlot] : "背包"), !!previewLabel);
  equipmentComparison(tip,id,fromSlot,target,!!previewLabel);
  if(!previewLabel && !fromSlot && target)markFit(id);
  const panel = (!previewLabel && gameWindows.get("bag")?.el) || anchor.closest(".game-window");
  const bounds = panel.getBoundingClientRect();
  const gap = 6, margin = 4;
  const roomOnRight = innerWidth - bounds.right - gap - margin;
  // Narrow the card when it still has reading room; at the edge keep it on the right.
  if (roomOnRight >= 215) tip.style.maxWidth = roomOnRight + "px";
  let x = Math.min(bounds.right + gap, innerWidth - tip.offsetWidth - margin);
  if(previewLabel && x<bounds.right){
    const cell=anchor.getBoundingClientRect();
    if(bounds.left>=tip.offsetWidth+gap+margin)x=bounds.left-tip.offsetWidth-gap;
    else{
      // On compact screens the card shares space with another trade control.
      // Keep that control clickable and retain wheel scrolling on the anchor.
      if(cell.right+gap>x && cell.left>=tip.offsetWidth+gap+margin)x=cell.left-tip.offsetWidth-gap;
      tip.style.pointerEvents="none";
    }
  }
  const y = clamp(bounds.top, margin, Math.max(margin, innerHeight - 250));
  tip.style.left = Math.max(margin, x) + "px";
  tip.style.top = y + "px";
  tip.style.maxHeight = Math.min(590, innerHeight - y - margin) + "px";
}
function infoFold(parent,label){
  const fold=addText(parent,"details","","info-fold");
  const summary=addText(fold,"summary",label);
  summary.onkeydown=e=>{if(e.key===" "||e.key==="Enter")e.stopPropagation();};
  return fold;
}
function equipmentComparison(box,id,fromSlot,target=defaultSlot(id),preview=false){
  if(!fromSlot&&!target)return;
  const section=addText(box,"section","","inspect-compare");
  box.querySelector(".inspect-head").after(section);
  if(fromSlot){
    const current=stats(),gear=equipmentEntries();delete gear[fromSlot];
    addText(section,"strong","穿戴貢獻 · "+slots[fromSlot]);
    compactChanges(section,panelChanges(stats(null,gear),current));
    return;
  }
  const blocked=wearBlock(id,target,preview);
  if(blocked)addText(section,"p",blocked,"inspect-warn");
  fitSummary(section,evaluateFit(id,target),target);
  const other=hero.gear[target];
  if(other){
    const fold=infoFold(box,"目前穿戴 · "+catalog.items[other].name);
    describeItem(fold,other,slots[target]);
  }else addText(section,"small",slots[target]+"目前空著");
}
function compactChanges(section,changes){
  const gain=changes.filter(c=>c.d>0),loss=changes.filter(c=>c.d<0);
  const visible=gain.length&&loss.length?[gain[0],loss[0]]:changes.slice(0,2);
  for(const change of changes)if(change.element&&!visible.includes(change))visible.push(change);
  appendComparison(section,visible);
  if(changes.length>visible.length)appendComparison(infoFold(section,"全部差值（"+changes.length+"）"),changes);
}
function actualResistance(profile) {
  return 100 - profile.damageTakenPct;
}
function signedPercent(value) {
  return (value > 0 ? "+" : "") + value + "%";
}
function panelChanges(before, after) {
  const out = [];
  function record(label, d, unit = "") {
    d = Number(d.toFixed(2));
    if (Number.isFinite(d) && d) out.push({ label, d, unit });
  }
  for (const [k, label, unit = "", scale = 1] of statRows)
    record(label, (after[k] - before[k]) * scale, unit);
  for (const [k, label] of Object.entries(statNames))
    record(label, after[k] - before[k]);
  const previousElements = new Map(rules.getElementCombatProfile(before.equipment).elements
    .map(row => [row.element, actualResistance(row)]));
  for (const row of rules.getElementCombatProfile(after.equipment).elements) {
    const from = previousElements.get(row.element), to = actualResistance(row);
    if (from !== to) out.push({label:row.label+"抗性", element:row.element, from, to, d:to-from, unit:"%"});
  }
  const enchantTotals = (gear) =>
    new Map(rules.summarizeEquippedEnchantments(gear).map((e) => [e.key, e]));
  const prev = enchantTotals(before.equipment),
    next = enchantTotals(after.equipment);
  for (const key of new Set([...prev.keys(), ...next.keys()])) {
    const e = next.get(key) || prev.get(key);
    record(
      "附魔・" + e.label,
      (next.get(key)?.value || 0) - (prev.get(key)?.value || 0),
      e.unit,
    );
  }
  return out;
}
function loadoutTraits(gear) {
  const traits = new Set();
  for (const [slot, i] of Object.entries(gear)) {
    const mark = (t) => traits.add(slot + "|" + t);
    if (i.weapon) mark(weapons[i.weapon] || i.weapon);
    if (i.cardOf || i.type === "job_badge") mark(i.name);
    for (const line of i.effectLines || []) mark(line);
    if (i.element && slot === "weapon")
      mark(rules.ELEMENT_LABELS[i.element] + "攻擊 Lv." + i.elementLevel);
  }
  for (const set of [
    ...rules.getEquippedSetInfo(gear),
    ...rules.getTierSetInfo(gear),
  ]) {
    for (const t of set.tiers.filter((t) => t.active))
      traits.add("套裝|" + set.name + " " + t.count + "件 " + t.desc);
  }
  return traits;
}
function evaluateFit(
  id,
  slot,
  before = stats(),
  oldTraits = loadoutTraits(before.equipment),
) {
  const item = catalog.items[id],
    gear = { ...before.equipment, [slot]: gearEntry(id) };
  const lostShield = !!(item.hand2 && gear.shield);
  if (lostShield) delete gear.shield;
  const after = stats(null, gear),
    changes = panelChanges(before, after),
    traits = loadoutTraits(gear);
  const removed = [...oldTraits].filter((t) => !traits.has(t)),
    added = [...traits].filter((t) => !oldTraits.has(t));
  const gain = changes.some((c) => c.d > 0),
    loss = changes.some((c) => c.d < 0);
  const switched = removed.length > 0 || added.length > 0;
  const rank =
    gain && loss
      ? "mixed"
      : gain && removed.length
        ? "mixed"
        : loss && added.length
          ? "mixed"
          : gain
            ? "better"
            : loss
              ? "worse"
              : switched
                ? "different"
                : "equal";
  return { rank, changes, added, removed, lostShield, empty: !hero.gear[slot] };
}
const grades = {
  better: ["↑", "換上提升"],
  worse: ["↓", "換上降低"],
  mixed: ["⇅", "有取捨"],
  different: ["◇", "特性不同"],
  equal: ["＝", "面板持平"],
};
function appendComparison(section, changes) {
  for (const [title, positive] of [
    ["提升", true],
    ["降低", false],
  ]) {
    const list = changes.filter((c) => c.d > 0 === positive);
    if (!list.length) continue;
    const line = addText(section, "div", "", "inspect-deltas");
    addText(line, "b", title, positive ? "gain" : "loss");
    for (const change of list) {
      const {label, d, unit, element} = change;
      const text = element ? signedPercent(change.from)+" → "+signedPercent(change.to)
        : label+" "+(d>0?"+":"")+d+unit;
      const chip=addText(line,"span",text,positive?"gain":"loss");
      if(element){
        const icon=elementArt(element).cloneNode();
        icon.alt=label;icon.className="element-icon";chip.prepend(icon);
        chip.title=label+" "+text;
      }
    }
  }
  if (!changes.length) addText(section, "p", "戰鬥面板數值相同");
}
function fitSummary(section, analysis, slot) {
  const [arrow, caption] = grades[analysis.rank];
  addText(
    section,
    "strong",
    arrow + " " + caption + " · " + slots[slot],
    "verdict " + analysis.rank,
  );
  compactChanges(section, analysis.changes);
  for (const [name, lines] of [
    ["換下失去", analysis.removed],
    ["換上取得", analysis.added],
  ]) {
    if(lines.length){
      const fold=infoFold(section,name+"（"+lines.length+"）");
      for(const t of lines)addText(fold,"p",t.slice(t.indexOf("|")+1));
    }
  }
  if (analysis.lostShield)
    addText(
      section,
      "p",
      "雙手武器會卸下 " + catalog.items[hero.gear.shield].name,
    );
}
// Use the original game's slot order and scoring with the player's weapon held fixed.
const autoEquipSlots = ["shield", "armor", "garment", "shoes", "head_top", "head_mid", "head_low", "accessory_l", "accessory_r"];
let comparingArmor = false;

function autoEquipCandidates() {
  const main = gearEntry(hero.gear.weapon), off = catalog.items[hero.gear.shield];
  const shieldAvailable = !off?.weapon && !main?.hand2 && rules.equipmentSetPieceWeight(main,"weapon") !== 2;
  const groups = new Map(autoEquipSlots.filter(slot => slot !== "shield" || shieldAvailable).map(slot => [slot, []]));
  const ids = new Set([...Object.keys(hero.bag), ...autoEquipSlots.map(slot => hero.gear[slot])]);
  for (const id of ids) {
    const item = catalog.items[id];
    if (!item || item.weapon || FieldLoot.retiredWeapon(id,item) || item.type !== "equipment" || item.cardOf || !groups.has(item.slot)) continue;
    const entry = gearEntry(id);
    if (rules.byItem.has(entry.itemId) || rules.isUnavailableEquipment(entry) ||
        !rules.isEquipmentLevelAllowed(entry,hero.level)) continue;
    groups.get(item.slot).push({id, entry});
  }
  return groups;
}
function autoEquipInputs(groups) {
  return JSON.stringify([hero.level,hero.attributes,hero.gear,
    hero.gear.job_eq && professionProgress(hero.gear.job_eq).level,
    [...groups.values()].map(options => options.map(option => option.id))]);
}
function autoEquipScore(attributes, equipment, count) {
  const worn = Object.fromEntries(Object.entries(equipment).filter(([,entry]) => entry));
  const s = rules.calcPlayerStats(attributes, worn);
  const atk=actionAttackPower(hero.level,attributes,s,worn);
  return { atk, damage: atk * storySetDamage(worn) * s.tierFinalDamageMultiplier, count };
}
function betterAutoEquip(a,b) {
  return !b || a.atk > b.atk || (a.atk === b.atk &&
    (a.damage > b.damage || (a.damage === b.damage && a.count > b.count)));
}
async function equipRecommended() {
  if (comparingArmor) return;
  if (visitBuildLocked()) return notice("回城後可調整裝備和能力");
  const visit=cloudExpedition?.visit;
  comparingArmor = true;
  hideInspection();
  const setBusy = busy => {
    const button = document.querySelector(".auto-equip");
    if (button) { button.disabled = busy; button.textContent = busy ? "配裝中…" : "一鍵穿裝"; }
  };
  setBusy(true);
  try {
    const groups = autoEquipCandidates(), snapshot = autoEquipInputs(groups);
    const attrs = {...hero.attributes}, equipment = equipmentEntries();
    for (const slot of groups.keys()) delete equipment[slot];
    const chosen = {};
    let score = autoEquipScore(attrs,equipment,0), deadline = performance.now()+8;
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      for (const [slot, options] of groups) {
        if (!options.length) continue;
        const prior = chosen[slot], otherCount = score.count - (prior ? 1 : 0);
        let winner = prior, winnerScore = score;
        equipment[slot] = null;
        if (prior) {
          const empty = autoEquipScore(attrs,equipment,otherCount);
          if (betterAutoEquip(empty,winnerScore)) { winner = null; winnerScore = empty; }
        }
        for (const option of options) {
          if (option.id === prior) continue;
          equipment[slot] = option.entry;
          const trial = autoEquipScore(attrs,equipment,otherCount+1);
          if (betterAutoEquip(trial,winnerScore)) { winner = option.id; winnerScore = trial; }
          if (performance.now() >= deadline) {
            await new Promise(resolve => setTimeout(resolve,0));
            deadline = performance.now() + 8;
          }
        }
        if (winner) equipment[slot] = options.find(option => option.id === winner).entry;
        else equipment[slot] = null;
        chosen[slot] = winner;
        score = winnerScore;
        if (winner !== prior) changed = true;
      }
      if (!changed) break;
    }
    if (visit!==cloudExpedition?.visit || closingVisit || visitBuildLocked()) return;
    if (autoEquipInputs(autoEquipCandidates()) !== snapshot) return notice("裝備或角色資料已變更，請重新配裝");
    const changed = [...groups.keys()].filter(slot => (chosen[slot] || null) !== (hero.gear[slot] || null));
    for (const slot of changed) {
      if (hero.gear[slot]) put(hero.gear[slot]);
      if (chosen[slot]) {
        put(chosen[slot],-1);
        hero.gear[slot] = chosen[slot];
        metric("equip_count");
      } else delete hero.gear[slot];
    }
    if (changed.length) {
      hero.hp = Math.min(hero.hp,stats().hp);
      commitBuildChange();
      syncHUD();
    }
    notice("一鍵穿裝完成 · " + (catalog.items[hero.gear.weapon]?.name || "徒手") + " · ATK " + stats().atk.toLocaleString());
  } finally {
    comparingArmor = false;
    setBusy(false);
  }
}
function deferInspectionClose() {
  clearTimeout(inspectionTimer);
  inspectionTimer = setTimeout(hideInspection, 140);
}
function attachInspection(el, inspect) {
  el.onpointerenter = (e) => {
    if (e.pointerType !== "touch") inspect();
  };
  el.onpointerleave = deferInspectionClose;
  el.addEventListener(
    "wheel",
    (event) => {
      if (
        inspectionAnchor !== el ||
        !inspection ||
        inspection.scrollHeight <= inspection.clientHeight
      )
        return;
      const old = inspection.scrollTop;
      inspection.scrollTop += event.deltaY;
      if (old !== inspection.scrollTop) event.preventDefault();
    },
    { passive: false },
  );
  el.onfocus = inspect;
  el.onblur = e=>{if(!inspection?.contains(e.relatedTarget))deferInspectionClose();};
  el.addEventListener("keydown",e=>{
    if(e.key==="Tab"&&!e.shiftKey&&inspectionAnchor===el){
      const first=inspection?.querySelector("summary");
      if(first){e.preventDefault();first.focus();}
    }
  });
}
function attachItem(el, id, fromSlot = null) {
  el.dataset.itemId = id;
  attachInspection(el, () => showInspection(el, id, fromSlot));
  if (!fromSlot && potionResource(id)) {
    el.draggable = true;
    el.ondragstart = e => {
      hideInspection();
      draggedPotion = id;
      e.dataTransfer.effectAllowed = "all";
      e.dataTransfer.setData("application/x-otonashi-potion", id);
      document.querySelector(".quickbar").classList.add("binding-potion");
    };
    el.ondragend = finishDrag;
    return;
  }
  if (!fittingSlots(id).length) return;
  el.draggable = true;
  el.ondragstart = (e) => {
    draggedGear = { id, fromSlot };
    hideInspection();
    if (!fromSlot) markFit(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("application/x-otonashi-gear", id);
  };
  el.ondragend = finishDrag;
  if (!fromSlot)
    el.ondblclick = (e) => {
      e.preventDefault();
      equipFromBag(id, defaultSlot(id));
    };
}
let draggedPotion = null;
function finishDrag() {
  draggedPotion = null;
  document.querySelector(".quickbar").classList.remove("binding-potion");
  draggedGear = null;
  hideInspection();
  document
    .querySelectorAll(".drop-ready")
    .forEach((el) => el.classList.remove("drop-ready"));
}
function makeSlotTarget(el, slot) {
  el.ondragover = (e) => {
    if (
      draggedGear &&
      !draggedGear.fromSlot &&
      !wearBlock(draggedGear.id, slot)
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      el.classList.add("drop-ready");
    }
  };
  el.ondragleave = () => el.classList.remove("drop-ready");
  el.ondrop = (e) => {
    if (!draggedGear || draggedGear.fromSlot) return;
    e.preventDefault();
    const id = draggedGear.id;
    finishDrag();
    equipFromBag(id, slot);
  };
}
function makeBagTarget(grid) {
  grid.ondragover = (e) => {
    if (draggedGear?.fromSlot) e.preventDefault();
  };
  grid.ondrop = (e) => {
    const d = draggedGear;
    if (!d?.fromSlot || hero.gear[d.fromSlot] !== d.id) return;
    e.preventDefault();
    finishDrag();
    if (!unwear(d.fromSlot)) return;
    syncHUD();
    notice("已卸下 " + catalog.items[d.id].name);
  };
}
