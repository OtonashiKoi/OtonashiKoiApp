// Only typed town messages use Discord. Pickup history belongs to this browser.
const fieldChat = (() => {
  const dock = document.querySelector(".field-chat"), feed = byId("chatFeed");
  const text = byId("chatText"), send = byId("chatSend"), login = byId("chatLogin");
  const status = byId("chatStatus"), fold = byId("foldChat");
  const limit = 120, lootKey = "little-otonashi-loot-history-v1/"+characterOwner;
  const messages = new Map();
  let drops = [], filter = "all", session = "", source, sending = false, rejected = "";
  try {
    const saved = JSON.parse(localStorage.getItem(lootKey));
    if (Array.isArray(saved)) drops = saved.filter(d => typeof d.content === "string" && Number.isFinite(d.timestamp)).slice(-limit);
  } catch {}
  function render(follow = false) {
    const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 5;
    const oldHeight = feed.scrollHeight, oldTop = feed.scrollTop;
    const rows = [...(filter === "chat" ? [] : drops), ...(filter === "loot" ? [] : messages.values())]
      .sort((a,b) => a.timestamp-b.timestamp).slice(-limit);
    const fragment = document.createDocumentFragment();
    for (const row of rows) {
      const line = document.createElement("div"), who = document.createElement("b");
      line.className = row.id ? "chat-line" : "loot-line";
      who.textContent = row.id ? row.author + "　" : "取得　";
      line.append(who, document.createTextNode(row.content));
      fragment.append(line);
    }
    feed.replaceChildren(fragment);
    feed.scrollTop = follow || atBottom ? feed.scrollHeight : Math.min(oldTop, Math.max(0,oldHeight-feed.clientHeight));
  }
  function recordLoot(totals) {
    const timestamp = Date.now();
    for (const [id,count] of totals) drops.push({
      timestamp, content: (id ? catalog.items[id].name : "金幣") + " ×" + count.toLocaleString(),
    });
    drops = drops.slice(-limit);
    try { localStorage.setItem(lootKey, JSON.stringify(drops)); } catch {}
    render();
  }
  function merge(rows) {
    for (const row of rows) {
      if (!row?.id || typeof row.content !== "string") continue;
      messages.set(String(row.id), {id:String(row.id), author:String(row.author || "玩家"),
        content:row.content, timestamp:Number(row.timestamp) || Date.now()});
    }
    if (messages.size > limit) {
      const ordered = [...messages.values()].sort((a,b)=>a.timestamp-b.timestamp);
      for (const row of ordered.slice(0,-limit)) messages.delete(row.id);
    }
    render();
  }
  function readSession() {
    return cloudIdentity && !cloudIdentity.guest ? accountAuth : "";
  }
  function rejectSession(token) {
    if (token !== session) return;
    rejected = token;
    sync();
    status.textContent = "請重新登入音無樂園後聊天";
  }
  const headers = token => ({ Authorization: "Bearer " + token });
  async function history(token, connection) {
    try {
      const response = await fetch("/api/chat/history",{headers:headers(token),cache:"no-store"});
      if (source !== connection || session !== token) return;
      if (response.status === 401 || response.status === 403) return rejectSession(token);
      if (!response.ok) throw Error();
      const result = await response.json();
      if (source === connection && session === token && Array.isArray(result.data)) merge(result.data);
    } catch { if (source === connection) status.textContent = "聊天紀錄暫時無法載入"; }
  }
  function sync() {
    const stored = readSession(), token = stored !== rejected ? stored : "";
    if (session !== token) {
      source?.close(); source = null; session = token;
      messages.clear(); text.value = ""; status.textContent = "";
      render();
    }
    text.hidden = send.hidden = !session;
    login.hidden = !!session;
    if (document.hidden || !session) { source?.close(); source = null; return; }
    if (source) return;
    const connection = new EventSource("/api/chat/stream?token=" + encodeURIComponent(token));
    source = connection;
    let opened = false;
    history(token, connection);
    connection.onopen = () => {
      if (source !== connection) return;
      status.textContent = "";
      if (opened) history(token, connection);
      opened = true;
    };
    connection.onmessage = event => {
      if (source !== connection) return;
      try { merge([JSON.parse(event.data)]); } catch {}
    };
    connection.onerror = () => {
      if (source === connection) status.textContent = "聊天重新連線中…";
    };
  }
  byId("chatForm").onsubmit = async event => {
    event.preventDefault();
    const message = text.value.trim(), token = session;
    if (!token || !message || sending) return;
    sending = send.disabled = true;
    try {
      const response = await fetch("/api/chat/lobby", { method:"POST", headers:{
        ...headers(token),"Content-Type":"application/json"}, body:JSON.stringify({message}) });
      if (session !== token) return;
      if (response.status === 401) { rejectSession(token); return; }
      if (!response.ok) {
        status.textContent = response.status === 429 ? "說得太快了，請稍候再送。" :
          response.status === 403 ? "此帳號目前無法在城鎮聊天發言。" : "送出失敗，訊息仍在輸入欄。";
        return;
      }
      if (text.value.trim() === message) text.value = "";
      status.textContent = "";
      if (filter === "loot") choose("chat");
      // Use the Discord echo as the displayed message to avoid duplicate lines.
    } catch { if (session === token) status.textContent = "連線中斷，請確認紀錄後再送。"; }
    finally { sending = send.disabled = false; }
  };
  function expand(open) {
    dock.classList.toggle("folded", !open);
    fold.setAttribute("aria-expanded",String(open));
    fold.setAttribute("aria-label",open ? "收起對話欄" : "展開對話欄");
    fold.textContent = open ? "−" : "+";
    if (open) render(true);
  }
  function choose(next) {
    filter=next;
    for (const button of dock.querySelectorAll("[data-feed]"))
      button.setAttribute("aria-pressed",String(button.dataset.feed === next));
    expand(true);
  }
  for (const button of dock.querySelectorAll("[data-feed]")) button.onclick=()=>choose(button.dataset.feed);
  fold.onclick=()=>expand(dock.classList.contains("folded"));
  text.onfocus=clear;
  text.onkeydown=e=>{
    if (e.isComposing || e.keyCode===229) { e.stopPropagation(); return; }
    if (e.key==="Escape") { e.preventDefault(); canvas.focus(); }
    e.stopPropagation();
  };
  window.addEventListener("keydown",e=>{
    if (e.code!=="Enter" || e.defaultPrevented || e.isComposing || e.repeat ||
        e.target.closest?.("input,select,textarea,button,a") || listening) return;
    e.preventDefault(); expand(true); (session ? text : login).focus();
  });
  window.addEventListener("storage",e=>{
    if (!e.key || ["equipmentgame.jwt","equipmentgame.auth"].includes(e.key)) sync();
  });
  window.addEventListener("pageshow",sync);
  window.addEventListener("pagehide",()=>{source?.close();source=null;});
  document.addEventListener("visibilitychange",sync);
  render(true); sync();
  return {recordLoot};
})();
