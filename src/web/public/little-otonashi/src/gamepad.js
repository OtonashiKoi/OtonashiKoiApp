// Button positions use the browser's standard layout, independent of keyboard bindings.
// Bind the LB + RB chord like any other button without displacing an old binding.
const padChord=16;
const padDefaults = {jump:0, weaponAttack:1, attack:2, pickup:3, mobility:5, potion:6, mana:7, weaponSkill:padChord};
const padNames = ["A／×", "B／○", "X／□", "Y／△", "LB／L1", "RB／R1", "LT／L2", "RT／R2"];
padNames[padChord]="LB+RB／L1+R1";
const padKey = "little-otonashi-gamepad-v1";
let padBindings = {...padDefaults};
try {
  const saved = JSON.parse(localStorage.getItem(padKey));
  if (saved && saved.weaponSkill==null) saved.weaponSkill=padChord;
  const codes = Object.keys(padDefaults).map(k => saved?.[k]);
  if (codes.every(v => Object.values(padDefaults).includes(v)) && new Set(codes).size === codes.length)
    padBindings = Object.fromEntries(Object.keys(padDefaults).map(k => [k,saved[k]]));
} catch {}
let padActive = false, padIndex = -1, previousPadBits = 0, waitForNeutral = false;
let padWindow = null, nextPadMove = 0, padUnavailable = false;
const padHolds = new Map();
function actionHint(action) {
  if(action==="skill2")action="attack";
  if (padActive) {
    if (action in padBindings) return padNames[padBindings[action]].split("／")[0];
    const hints = {skill1:"LB+A",skill3:"LB+X",skill4:"LB+Y",skill5:"LB+LT",skill6:"LB+RT",
      up:"↑",down:"↓",rescue:"R3",party:"LB+View",bag:"View",settings:"Menu",stats:"L3",map:"LB+Menu",skills:"LB+L3",gear:"View"};
    if (hints[action]) return hints[action];
  }
  if(action==="mobility" && !keys.mobility.length)return "";
  if(action==="jump")return keys.jump.map(keyLabel).join("／")||"未綁定";
  return keyLabel(keys[action][0]);
}
function setPadActive(active) {
  if (padActive === active) return;
  padActive = active;
  document.body.classList.toggle("pad-active", active);
  refreshControls();
}
function releasePad() {
  for (const id of padHolds.keys()) release(id);
  padHolds.clear();
}
function suspendPad() {
  releasePad();
  waitForNeutral = true;
  nextPadMove = 0;
}
window.addEventListener("blur", suspendPad);
document.addEventListener("visibilitychange", suspendPad);
window.addEventListener("gamepaddisconnected", event => {
  if (event.gamepad.index !== padIndex) return;
  suspendPad(); padIndex = -1; previousPadBits = 0; setPadActive(false); showPadStatus();
});
window.addEventListener("keydown", () => setPadActive(false));
window.addEventListener("pointerdown", () => setPadActive(false));
function padBits(pad) {
  let mask = 0;
  for (let i = 0; i < 16; i++) if (pad.buttons[i]?.pressed) mask |= 1 << i;
  const [x = 0, y = 0] = pad.axes;
  // A lower release threshold absorbs noise when holding a stick near its dead zone.
  for (const [code, value] of [[12,-y],[13,y],[14,-x],[15,x]]) {
    if (value > ((previousPadBits & (1 << code)) ? .33 : .52)) mask |= 1 << code;
  }
  return mask;
}
const padDirections = ["up","down","left","right"];
function padFocusables(win) {
  return [...win.el.querySelectorAll("button:not(:disabled), select:not(:disabled), input[type=range], summary, a[href]")]
    .filter(el => el.getClientRects().length && !el.closest("[hidden]"));
}
function firstPadControl(win) {
  const controls = padFocusables(win);
  return controls.find(el => el.matches(".detail button, .inventory-grid [data-item-id], .paperdoll [data-item-id], summary")) ||
    controls.find(el => win.body.contains(el)) || controls[0];
}
function focusPad(el) {
  if (!el) return;
  el.focus({preventScroll:true});
  el.scrollIntoView({block:"nearest",inline:"nearest"});
}
function movePadFocus(win, code) {
  const choices = padFocusables(win), current = document.activeElement;
  if (!choices.includes(current)) return focusPad(firstPadControl(win));
  const horizontal = code >= 14, sign = code === 12 || code === 14 ? -1 : 1;
  if (horizontal && current.matches("select, input[type=range]")) {
    if (current.matches("select")) {
      current.selectedIndex = clamp(current.selectedIndex + sign, 0, current.options.length - 1);
      current.dispatchEvent(new Event("change",{bubbles:true}));
    } else {
      if (sign > 0) current.stepUp(); else current.stepDown();
      current.dispatchEvent(new Event("input",{bubbles:true}));
    }
    return;
  }
  const center = el => {
    const r = el.getBoundingClientRect();
    return [r.x+r.width/2,r.y+r.height/2];
  };
  const [x,y] = center(current);
  let best = null, score = Infinity;
  for (const el of choices) {
    const [nx,ny] = center(el);
    const forward = (horizontal ? nx-x : ny-y)*sign, side = Math.abs(horizontal ? ny-y : nx-x);
    if (forward < 2) continue;
    const distance = forward + side*4;
    if (distance < score) { best = el; score = distance; }
  }
  focusPad(best);
}
function padSettingsText() {
  if (!navigator.getGamepads || padUnavailable) return "此瀏覽器無法讀取手把";
  return padIndex < 0 ? "連接標準配置手把後按任一鍵" : "標準配置手把已連接";
}
function showPadStatus() {
  const status = document.getElementById("pad-status");
  if (status) status.textContent = padSettingsText();
}
function gamepadSettings(body) {
  const details = document.createElement("details");
  const title = document.createElement("summary"); title.textContent = "手把操作";
  const status = document.createElement("p"); status.id = "pad-status"; status.textContent = padSettingsText();
  const guide = document.createElement("p");
  guide.textContent = "左搖桿或方向鍵移動，按住跑步鍵加速，向上進入傳送門。按住 LB／L1 再按 RB／R1 使用組合鍵，搭配 A、X、Y 分別使用位移、攻擊二、輔助。View 開背包，LB 加 View 開組隊，Menu 開設定，LB 加 L3 開技能樹，L3 看能力，LB 加 Menu 看地圖，R3 救援附近的玩家或與可見 NPC 對話。視窗內用方向鍵選擇，LB／RB 切換上一項或下一項，A／× 確認，B／○ 返回，View 切換背包與裝備。";
  const grid = document.createElement("div"); grid.className = "pad-bindings";
  title.textContent="手把操作說明";
  details.append(title,guide); body.append(status,grid,details);
  for (const action of Object.keys(padDefaults)) {
    const label = document.createElement("label"); label.textContent = actionNames[action];
    const select = document.createElement("select"); select.dataset.padAction = action;
    for (const code of Object.values(padDefaults))
      select.add(new Option(padNames[code], String(code)));
    select.value = String(padBindings[action]);
    select.onchange = () => {
      const next = Number(select.value), old = padBindings[action];
      const owner = Object.keys(padBindings).find(k => padBindings[k] === next);
      padBindings[owner] = old; padBindings[action] = next;
      grid.querySelector('[data-pad-action="'+owner+'"]').value = String(padBindings[owner]);
      try { localStorage.setItem(padKey,JSON.stringify(padBindings)); } catch {}
      refreshControls();
    };
    label.append(select); grid.append(label);
  }
}
function padNpc() {
  if (hero.downed) return;
  const grave = nearGrave();
  if (grave) { helpGrave(grave); return; }
  if (!room.facility) return;
  const r = canvas.getBoundingClientRect(), scale = r.width/view.width;
  const clientX = r.left+(townNpcs[room.facility].npcX-cam)*scale;
  const clientY = r.top+(groundY-28+sceneOffsetY())*scale;
  if (document.elementFromPoint(clientX,clientY) === canvas && npcAt({clientX,clientY}))
    openPanel(room.facility);
}
function padMenu(win, bits, pressed, ts) {
  if(win.mode==="skills" && (pressed&4) && document.activeElement.matches(".talent-tile")){
    document.activeElement.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}));return;
  }
  if (pressed & (1<<9)) return closeWindow(win.mode);
  if (pressed & (1<<1)) {
    const back = win.body.querySelector(".detail button");
    if (!back) return closeWindow(win.mode);
    back.click(); focusPad(firstPadControl(win)); return;
  }
  if ((pressed & (1<<4)) || (pressed & (1<<5))) {
    const controls = padFocusables(win), index = controls.indexOf(document.activeElement);
    const offset = pressed & (1<<4) ? -1 : 1;
    return focusPad(controls[(index + offset + controls.length) % controls.length]);
  }
  if (pressed & (1<<8)) return openPanel(win.mode === "bag" ? "gear" : "bag");
  if (pressed & 1) {
    const choices = padFocusables(win);
    const current = document.activeElement;
    if (!choices.includes(current)) return focusPad(firstPadControl(win));
    if (current.matches("select")) return movePadFocus(win, 15);
    current.click();
    if (!current.isConnected && frontWindow() === win && !win.body.contains(document.activeElement)) focusPad(firstPadControl(win));
    return;
  }
  const dir = padDirections.findIndex((_,i) => bits & (1<<(12+i)));
  if (dir < 0) return;
  const edge = pressed & (1<<(12+dir));
  if (edge || ts >= nextPadMove) {
    nextPadMove = ts + (edge ? 330 : 135);
    movePadFocus(win, 12+dir);
  }
}
function pollGamepad(ts) {
  if (!navigator.getGamepads || padUnavailable || document.hidden || !document.hasFocus()) return;
  let pads;
  try { pads = navigator.getGamepads(); } catch { padUnavailable = true; showPadStatus(); suspendPad(); return; }
  const pad = pads[padIndex]?.connected ? pads[padIndex] : Array.from(pads).find(p => p?.connected && p.mapping === "standard");
  if ((pad?.index ?? -1) !== padIndex) {
    releasePad();
    waitForNeutral = padIndex >= 0;
    previousPadBits = 0; padIndex = pad?.index ?? -1;
    if (!pad) setPadActive(false);
    showPadStatus();
  }
  if (!pad) return;
  const bits = padBits(pad);
  let pressed = bits & ~previousPadBits;
  previousPadBits = bits;
  const win = frontWindow() || null;
  if (win !== padWindow) {
    suspendPad(); padWindow = win;
    if (win && padActive && document.activeElement === win.el) focusPad(firstPadControl(win));
  }
  if (document.activeElement?.matches("textarea, input:not([type=range]):not([type=checkbox]), [contenteditable=true]")) {
    suspendPad();
    if (pressed & (1<<1)) document.activeElement.blur();
    return;
  }
  if (waitForNeutral) { waitForNeutral = bits !== 0; return; }
  if (pressed) setPadActive(true);
  if(typeof huntUI!=="undefined" && huntUI.pad(pressed)) return;
  if(weaponGuide.open){
    if(pressed & 1)dismissWeaponGuide();
    return;
  }
  if(hero.downed && !graveChoices.hidden && !win){
    const buttons=[...graveChoices.querySelectorAll("button:enabled")];
    const index=buttons.indexOf(document.activeElement);
    const forward=pressed&((1<<13)|(1<<15)),back=pressed&((1<<12)|(1<<14));
    if(buttons.length && (forward||back))buttons[index<0?0:(index+(forward?1:buttons.length-1))%buttons.length].focus();
    else if(index>=0 && (pressed&1))buttons[index].click();
    return;
  }
  if (win) { if (bits) padMenu(win,bits,pressed,ts); return; }
  const shoulders=(1<<4)|(1<<5);
  const chordDown=(bits & shoulders)===shoulders;
  for (const [id,code] of padHolds) {
    if (code===padChord ? chordDown : bits & (1<<code)) continue;
    release(id); padHolds.delete(id);
  }
  // Only convert a fresh RB press. Holding run and then pressing LB for a
  // job skill must not trigger the weapon skill or interrupt running.
  if (chordDown && (pressed & (1<<5))) pressed=(pressed & ~(1<<5)) | (1<<padChord);
  if (!pressed) return;
  const shifted = Boolean(bits & (1<<4));
  if (pressed & (1<<8)) return openPanel(shifted?"party":"bag");
  if (pressed & (1<<9)) return openPanel(shifted ? "map" : "settings");
  if (pressed & (1<<10)) return openPanel(shifted?"skills":"stats");
  if (pressed & (1<<11)) return padNpc();
  function start(code, action) {
    if (!(pressed & (1<<code))) return;
    const id = "gamepad-"+code;
    padHolds.set(id,code); press(action,id);
  }
  for (const [i,action] of padDirections.entries()) start(i+12,action);
  for (const [action,code] of Object.entries(padBindings))
    if(!(shifted && code===1))start(code,shifted && (code < 4 || code >= 6 && code <= 7 && equippedSkills()[code-2]) ? skillSlotActions[code<4?code:code-2] : action);
}
