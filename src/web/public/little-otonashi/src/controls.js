// Controls are device preferences, independent of character progress.
const skillSlotActions = ["skill1", "skill2", "skill3", "skill4", "skill5", "skill6"];
// The badge data and gamepad use move, attack I, attack II, support.
const skillDisplayOrder = [1, 2, 3, 0, 4, 5];
const skillDefaultCodes = ["ShiftLeft", null, "Digit3", "Digit4", "Digit6", "Digit7"];
const defaultKeys = {
  ...Object.fromEntries(skillSlotActions.map((action, i) => [action, [skillDefaultCodes[i]]]).filter(([a])=>a!=="skill2")),
  down: ["ArrowDown"],
  left: ["ArrowLeft"],
  right: ["ArrowRight"],
  jump: ["AltLeft", "Space"],
  mobility: [],
  up: ["ArrowUp"],
  attack: ["Digit1"],
  weaponSkill: ["Digit2"],
  weaponAttack: ["KeyV"],
  pickup: ["KeyZ"],
  rescue: ["KeyR"],
  potion: ["F1"],
  mana: ["F2"],
  bag: ["KeyI"],
  gear: ["KeyE"],
  stats: ["KeyP"],
  map: ["KeyM"],
  directory: ["KeyU"], journal: ["KeyQ"],
  skills: ["KeyK"],
  party: ["KeyT"],
  settings: ["KeyO"],
};
const actionNames = {
  down: "向下／沿繩下降",
  left: "向左",
  right: "向右",
  jump: "跳躍",
  mobility: "跑步",
  up: "向上／攀繩／進入傳送陣",
  attack: "主攻",
  weaponSkill: "武器技能",
  weaponAttack: "遠程攻擊",
  pickup: "開寶箱",
  rescue: "救援",
  get potion() { return potionLabel(hero.potionSlots.potion); },
  get mana() { return potionLabel(hero.potionSlots.mana); },
  bag: "道具背包",
  gear: "角色裝備",
  stats: "角色能力",
  map: "冒險地圖",
  directory: "城鎮服務", journal: "任務手冊",
  skills:"職業技能樹",
  party: "組隊",
  settings: "遊戲設定",
};
for (const [slot, action] of skillSlotActions.entries()) {
  if(slot===1)continue;
  Object.defineProperty(actionNames, action, { enumerable: true,
    get: () => equippedSkills()[slot]?.name || ["職業迴避",null,"攻擊 Ⅱ","輔助","二轉 Ⅰ","二轉 Ⅱ"][slot] });
}
const controlsVersion = 17;
const previousCombatKeys = {attack:"KeyX",weaponSkill:"KeyC",skill1:"KeyF",skill2:"Digit1",
  skill3:"Digit2",skill4:"Digit3",skill5:"Digit5",skill6:"Digit6"};
function mergeAttackBinding(old,version=14) {
  const previous={...(version<15?previousCombatKeys:{skill1:"Digit5"}),
    mobility:"ShiftLeft",potion:"Insert",mana:"Home"};
  const used=new Set(), out={};
  const bind=(a,key)=>{
    if(out[a] || !allowedKey(key) || used.has(key))return;
    used.add(key);
    out[a]=[key];
  };
  // Reserve player changes before assigning any of the new defaults.
  for(const a of Object.keys(defaultKeys)){
    const key=old[a]?.[0];
    if(key && key!==previous[a])bind(a,key);
  }
  if(old.skill2?.[0] && old.skill2[0]!==previousCombatKeys.skill2)bind("attack",old.skill2[0]);
  out.mobility??=[]; // A double tap follows left/right without reserving an extra key.
  for(const [a,[key]] of Object.entries(defaultKeys))bind(a,key);
  for(const a of Object.keys(defaultKeys))if(!out[a]){
    for(const code of [old[a]?.[0], ...Object.values(previous),
      ...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ",c=>"Key"+c)])bind(a,code);
  }
  return out;
}
const controlsKey = "little-otonashi-controls-v1";
let jumpSlot = 0;
let keys = structuredClone(defaultKeys),
  impactShake = true,
  leftHanded = false,
  listening = null;
const allowedKey = (code) =>
  /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|F([1-9]|1[0-2])|Insert|Home|Space|(Alt|Shift)(Left|Right)|Numpad[0-9]|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Minus|Equal)$/.test(
    code,
  );
try {
  const saved = JSON.parse(localStorage.getItem(controlsKey));
  if (saved) {
    if (saved.keys) delete saved.keys.use;
    leftHanded = saved.leftHanded === true;
    impactShake = saved.impactShake !== false;
    for(const key in visualPreferences)if(typeof saved.visualPreferences?.[key]==="boolean")visualPreferences[key]=saved.visualPreferences[key];
    if (saved.keys && !saved.keys.stats) {
      const used = Object.values(saved.keys).flat();
      const free = [
        "KeyP",
        "KeyU",
        "KeyO",
        "KeyB",
        "Digit9",
        ...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (k) => "Key" + k),
      ].find((k) => !used.includes(k));
      if (free) saved.keys.stats = [free];
    }
    if (
      (saved.version || 1) < 2 &&
      saved.keys?.gear?.join() === "KeyG" &&
      !Object.values(saved.keys).flat().includes("KeyQ")
    )
      saved.keys.gear = ["KeyQ"];
    // Move only former defaults. A player's custom binding owns its key.
    if (saved.keys) {
      // C used to fire projectiles. Reserve it for the new skill only if
      // this player was still using that default. Keep custom keys intact.
      if ((saved.version || 1)<13 && !saved.keys.weaponSkill && saved.keys.weaponAttack?.[0]==="KeyC") {
        saved.keys.weaponSkill=["KeyC"];
        saved.keys.weaponAttack=null;
      }
      const moves = [
        [8, "gear", "KeyQ"], [8, "journal", "KeyL"], [8, "settings", "KeyK"],
        [9, "skills", "KeyS"],
        [11, "potion", "KeyH"], [11, "mana", "KeyJ"],
        // Free F first. If R is customized, swap only the old default pair.
        [12, "rescue", "KeyF"], [12, "skill1", "Digit1"],
        // Shift in order, so each vacated digit can be used by the next skill.
        [14, "skill2", "Digit2"], [14, "skill3", "Digit3"], [14, "skill4", "Digit4"],
      ];
      for (const [version, action, previous] of moves) {
        if ((saved.version || 1) >= version || saved.keys[action]?.[0] !== previous) continue;
        const next = ({potion:"Insert",mana:"Home"})[action] || previousCombatKeys[action] || defaultKeys[action][0];
        if (!Object.values(saved.keys).some(binding => binding?.[0] === next))
          saved.keys[action] = [next];
        else if(version===12 && action==="skill1" && saved.keys.rescue?.[0]==="KeyF"){
          saved.keys.rescue=[previous];
          saved.keys.skill1=[next];
        }
      }
    }
    if(saved.keys && (saved.version||1)<16)saved.keys=mergeAttackBinding(saved.keys,saved.version||1);
    for (const action of ["up", "pickup", "mana", "weaponSkill", "weaponAttack", "down", ...skillSlotActions.filter(a=>a!=="skill2"), "rescue", "skills", "party", "directory", "journal"]) {
      if (!saved.keys || saved.keys[action]) continue;
      const used = Object.values(saved.keys).flat();
      const nearby = ["weaponSkill","weaponAttack"].includes(action) ? ["KeyB","KeyN"] : [];
      const free = [...defaultKeys[action], ...nearby, "KeyF", "KeyC", ...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (k) => "Key" + k), ...Array.from("0123456789", n => "Digit" + n)]
        .find((code) => !used.includes(code));
      if (free) saved.keys[action] = [free];
    }
    // Keep the primary binding shown on the HUD when importing older multi-key settings.
    const primary = Object.fromEntries(Object.keys(defaultKeys).map(action => [
      action, Array.isArray(saved.keys?.[action]) ? saved.keys[action].slice(0, action==="jump" && saved.version>=17 ? 2 : 1) : [],
    ]));
    // Upgrade only the old default. Keep customized jumps and intentional removals.
    if ((saved.version||1)<17 && primary.jump[0]==="Space" && !Object.values(primary).flat().includes("AltLeft"))
      primary.jump=[...defaultKeys.jump];
    const assigned = Object.values(primary).flat();
    if (
      Object.keys(defaultKeys).every(
        (k) =>
          k==="jump" ? Array.isArray(saved.keys?.jump) && primary.jump.every(allowedKey) : (k==="mobility" && !primary[k].length) || (primary[k].length === 1 && allowedKey(primary[k][0])),
      ) &&
      new Set(assigned).size === assigned.length
    ) {
      keys = primary;
      if (saved.version !== controlsVersion) localStorage.setItem(controlsKey,
        JSON.stringify({ version: controlsVersion, keys, leftHanded, impactShake, visualPreferences }));
    }
  }
} catch {}
function potionLabel(id) {
  return potionResource(id) === "mp" ? "回魔" : "補血";
}
function setPotionSlot(action, id) {
  if (!Object.hasOwn(potionDefaults, action) || !potionResource(id) || !hero.bag[id]) return;
  const other = action === "potion" ? "mana" : "potion";
  if (hero.potionSlots[other] === id) hero.potionSlots[other] = hero.potionSlots[action];
  hero.potionSlots[action] = id;
  save();
  syncHUD();
  gameWindows.get("settings")?.render();
  notice(catalog.items[id].name + " → " + keyLabel(keys[action][0]));
}
function keyLabel(code) {
  const labels = {
    Space: "空白",
    AltLeft: "左 Alt",
    AltRight: "右 Alt",
    ArrowLeft: "←",
    ArrowRight: "→",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ShiftLeft: "左 Shift",
    ShiftRight: "右 Shift",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Semicolon: ";",
    Quote: "'",
    BracketLeft: "[",
    BracketRight: "]",
    Minus: "-",
    Equal: "=",
  };
  return (
    labels[code] || code.replace(/^Key|^Digit/, "").replace("Numpad", "數字 ")
  );
}
function actionForKey(code) {
  return Object.keys(keys).find((action) => keys[action].includes(code));
}
function refreshControls() {
  document.body.classList.toggle("southpaw", leftHanded);
  byId("mobility").hidden=!keys.mobility.length && !padActive && !matchMedia("(pointer:coarse)").matches;
  for (const el of document.querySelectorAll("[data-hint]"))
    el.textContent = actionHint(el.dataset.hint);
  byId("hudJob").title = "職業技能樹 · " + actionHint("skills");
  for (const action of Object.keys(potionDefaults))
    byId(action).title = catalog.items[hero.potionSlots[action]].name + " · " + keyLabel(keys[action][0]);
}
function persistControls() {
  refreshControls();
  try {
    localStorage.setItem(
      controlsKey,
      JSON.stringify({ version: controlsVersion, keys, leftHanded, impactShake, visualPreferences }),
    );
    return true;
  } catch {
    return false;
  }
}
function captureKey(e) {
  const win = gameWindows.get("settings");
  if (!listening || !win || frontWindow() !== win) return false;
  if (e.code === "Tab" || e.code === "Enter") return false;
  e.preventDefault();
  if (e.repeat) return true;
  if (e.code === "Escape") {
    const previous = keys[listening][listening==="jump"?jumpSlot:0];
    const adding = listening==="jump";
    listening = null;
    win.render();
    if(previous)win.body.querySelector('[data-code="' + previous + '"]')?.focus();
    else win.body.querySelector(adding?"#add-jump":"#assign-run")?.focus();
  } else if (allowedKey(e.code)) {
    moveBinding(listening, e.code, win);
  } else {
    byId("keyMessage").textContent = "請選鍵盤上可用的鍵。";
  }
  return true;
}
function moveBinding(action, code, win, slot=action==="jump"?jumpSlot:0) {
  if (!Object.hasOwn(actionNames, action) || !allowedKey(code)) return;
  const previous = keys[action][slot], owner = actionForKey(code);
  if (slot>keys[action].length || slot>=(action==="jump"?2:1)) return;
  if (owner===action && previous!==code) {
    byId("keyMessage").textContent="這個鍵已綁定跳躍。";
    return;
  }
  if(owner && !previous){
    byId("keyMessage").textContent="這個鍵已在使用，請選空鍵。";
    return;
  }
  if (owner && owner !== action) keys[owner][keys[owner].indexOf(code)] = previous;
  keys[action][slot] = code;
  listening = null;
  const saved = persistControls();
  win.render();
  win.body.querySelector('[data-code="' + code + '"]').focus({ preventScroll: true });
  const change = actionNames[action] + " → " + keyLabel(code);
  byId("keyMessage").textContent = change +
    (owner && owner !== action ? "　" + actionNames[owner] + " → " + keyLabel(previous) : "") +
    (saved ? "" : "（本次生效，無法保存）");
}
const keyboardRows = [
  Array.from({length:12},(_,i)=>"F"+(i+1)),
  ["~", ...Array.from("1234567890", n => "Digit" + n), "Minus", "Equal", "⌫"],
  ["Tab", ...Array.from("QWERTYUIOP", k => "Key" + k), "BracketLeft", "BracketRight"],
  ["Caps", ...Array.from("ASDFGHJKL", k => "Key" + k), "Semicolon", "Quote", "Enter"],
  ["ShiftLeft", ...Array.from("ZXCVBNM", k => "Key" + k), "Comma", "Period", "Slash", "ShiftRight"],
  ["Ctrl", "AltLeft", "Space", "AltRight", "ArrowLeft", "ArrowUp", "ArrowDown", "ArrowRight"],
];
const padRows = ["789", "456", "123", "0"].map(row => Array.from(row, n => "Numpad" + n));
padRows.unshift(["Insert","Home"]);
const capActions = { ...actionNames, attack: "主攻", weaponSkill: "武技", weaponAttack: "遠攻", up: "攀繩／傳送", bag: "背包", gear: "裝備",
  stats: "能力", map: "路線", settings: "設定" };
// Only accept an action dragged from a learned node in this game window.
let draggedTreeAction=null;
function bindTreeAction(tile,action){
  tile.draggable=true;
  tile.ondragstart=e=>{
    draggedTreeAction=action;
    e.dataTransfer.effectAllowed="move";
    e.dataTransfer.setData("text/plain",action);
    const tip=byId("talent-hover");
    if(tip)hideSkillTip(tip);
  };
  tile.ondragend=()=>{draggedTreeAction=null;};
}
function controlsPanel({ add, btn, body, showPanel }) {
  const win = gameWindows.get("settings");
  const status = add("p", listening
    ? "選擇「" + actionNames[listening] + "」的新鍵位，Esc 取消。"
    : "", body, "key-guide");
  const guide=infoFold(body,"如何改鍵");
  add("p","拖曳動作到鍵位，已占用的鍵會互換。也可以點選動作後按新鍵。",guide);
  status.id = "keyMessage";
  status.setAttribute("role", "status");
  const board = add("div", "", body, "key-layout");
  let dragging = null, dragSlot=0;
  for (const rows of [keyboardRows, padRows]) {
    const group = add("div", "", board, rows === padRows ? "key-pad" : "key-main");
    for (const codes of rows) {
      const row = add("div", "", group, "key-row");
      for (const code of codes) {
        if (!allowedKey(code)) {
          const blank = add("span", code, row, "key-blank");
          blank.setAttribute("aria-hidden", "true");
          continue;
        }
        const owner = actionForKey(code);
        const cap = btn("", () => {
          if (listening) moveBinding(listening, code, win);
          else if (owner) {
            if(owner==="jump")jumpSlot=keys.jump.indexOf(code);
            listening = owner;
            showPanel();
            body.querySelector('[data-code="' + code + '"]').focus();
          }
        }, row, "key-cap");
        cap.dataset.code = code;
        const label = keyLabel(code);
        cap.setAttribute("aria-label", label + " · " + (owner ? actionNames[owner] : "空鍵"));
        add("kbd", code.startsWith("Numpad") ? code.slice(-1) : label, cap);
        if (owner) {
          cap.title = actionNames[owner];
          cap.dataset.bind = owner;
          cap.draggable = true;
          add("span", Object.hasOwn(potionDefaults, owner) || skillSlotActions.includes(owner) ? actionNames[owner] : capActions[owner], cap);
          cap.setAttribute("aria-pressed", String(listening === owner && (owner!=="jump" || jumpSlot===keys.jump.indexOf(code))));
          cap.ondragstart = e => {
            dragging = owner;
            dragSlot=keys[owner].indexOf(code);
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", owner);
            cap.classList.add("key-dragging");
          };
          cap.ondragend = () => {
            dragging = null;
            cap.classList.remove("key-dragging");
            board.querySelectorAll(".key-over").forEach(el => el.classList.remove("key-over"));
          };
        }
        cap.ondragover = e => {
          if (!dragging && !draggedPotion && !draggedTreeAction) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          cap.classList.add("key-over");
        };
        cap.ondragleave = e => {
          if (!cap.contains(e.relatedTarget)) cap.classList.remove("key-over");
        };
        cap.ondrop = e => {
          if (!dragging && !draggedPotion && !draggedTreeAction) return;
          e.preventDefault();
          if (draggedPotion) {
            const id = draggedPotion;
            const assigned = Object.keys(potionDefaults).find(k => hero.potionSlots[k] === id);
            const action = assigned || (potionResource(id) === "mp" ? "mana" : "potion");
            setPotionSlot(action, id);
            finishDrag();
            moveBinding(action, code, win);
            return;
          }
          moveBinding(dragging || draggedTreeAction, code, win, dragging==="jump"?dragSlot:0);
          draggedTreeAction=null;
          dragging = null;
        };
      }
    }
  }
  const skills = equippedSkills();
  if (skills.length) {
    const tray = add("div", "", body, "skill-bindings");
    add("b", "主動技能", tray);
    skillDisplayOrder.forEach(slot => {
      const sk = skills[slot];
      if (!sk || slot===1 && !primarySkill()) return;
      const action = slot===1?"attack":skillSlotActions[slot];
      const chip = btn(sk.name, () => { listening = action; showPanel(); }, tray);
      const icon = add("canvas", "", chip);
      icon.setAttribute("aria-hidden", "true");
      paintTechniqueIcon(icon, sk.key);
      chip.prepend(icon);
      chip.title = skillDescription(sk);
      chip.dataset.skill = sk.key;
      chip.draggable = true;
      chip.ondragstart = e => {
        dragging = action;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", action);
      };
      chip.ondragend = () => { dragging = null; };
    });
  }
  const jumps=add("div","",body,"run-options");
  add("b","跳躍",jumps);
  for(const code of keys.jump){
    const remove=btn(keyLabel(code)+" ×",()=>{
      listening=null;
      keys.jump=keys.jump.filter(k=>k!==code);
      release(code);
      showPanel(persistControls()?"":"本次生效，無法保存");
    },jumps);
    remove.setAttribute("aria-label","移除跳躍鍵 "+keyLabel(code));
  }
  if(keys.jump.length<2){
    const bind=btn("＋ 新增跳躍鍵",()=>{
      jumpSlot=keys.jump.length;
      listening="jump";
      showPanel();
    },jumps);
    bind.id="add-jump";
  }
  const run=add("div","",body,"run-options");
  add("b","跑步",run);
  const hold=keys.mobility[0];
  const double=btn("連按兩下方向鍵",()=>{
    if(!hold && !listening)return;
    listening=null;
    keys.mobility=[];
    runningDirection=lastTap=null;
    const ok=persistControls();
    showPanel(ok?"":"本次生效，無法保存");
  },run);
  double.id="double-run";
  double.setAttribute("aria-pressed",String(!hold));
  const assign=btn(hold?"按住 "+keyLabel(hold):"指定按住鍵",()=>{
    listening="mobility";
    showPanel();
  },run);
  assign.id="assign-run";
  assign.setAttribute("aria-pressed",String(!!hold));
  add("small",hold?"按住跑步鍵再移動":"連按 "+keyLabel(keys.left[0])+" 或 "+keyLabel(keys.right[0])+"，第二下按住",run);
  const bar = add("div", "", body, "toolbar");
  const toggle = btn(
    "觸控方向鍵靠" + (leftHanded ? "右" : "左"),
    () => {
      listening = null;
      leftHanded = !leftHanded;
      const ok = persistControls();
      showPanel(ok ? "已保存觸控配置" : "本次已套用，瀏覽器無法保存設定");
    },
    bar,
  );
  toggle.setAttribute("aria-label", "切換觸控方向鍵左右位置");
  btn(
    "還原預設",
    () => {
      listening = null;
      keys = structuredClone(defaultKeys);
      leftHanded = false;
      lastTap=runningDirection=null;
      const ok = persistControls();
      showPanel(ok ? "已還原預設操控" : "本次已還原，瀏覽器無法保存設定");
    },
    bar,
  );
}
refreshControls();
