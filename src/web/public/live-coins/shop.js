"use strict";
const el = id => document.getElementById(id);
const slots = { plate:{field:"style", clear:"換回原本名牌"}, skin:{field:"skin", clear:"換回原色"}, title:{field:"title", clear:"卸下稱號"} };
let category = "skin";
let shop, wallet, activeRequest = false, poll, deadline, version = 0;
async function api(path = "", body) {
  const options = body === undefined ? {} : {method:"POST",headers:{"Content-Type":"application/json","X-Live-Shop":"1"},body:JSON.stringify(body)};
  const res = await fetch("/api/live-coins"+path,{...options,cache:"no-store",signal:AbortSignal.timeout(10000)});
  if (res.status === 204) return;
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "暫時無法連線，請再試一次。");
  return data;
}
function node(tag,txt,cls) {
  const n = document.createElement(tag);
  if (txt !== null) n.textContent = txt;
  if (cls) n.className = cls;
  return n;
}
function render() {
  el("owner").textContent = wallet ? wallet.name+" · "+(wallet.platform==="youtube"?"YouTube":"Twitch") : "我的直播金幣";
  el("balance").textContent = wallet ? wallet.balance.toLocaleString()+" 枚" : "—";
  el("account").textContent = wallet ? "登出" : "聊天室登入";
  el("account").disabled = activeRequest;
  const slot = slots[category];
  el("plain").hidden = !wallet?.[slot.field];
  el("plain").textContent = slot.clear;
  el("plain").disabled = activeRequest;
  for (const tab of el("categories").querySelectorAll("button")) {
    tab.setAttribute("aria-pressed",String(tab.dataset.category === category));
    tab.disabled = activeRequest;
  }
  const items = shop.catalog.filter(item => (item.category || "plate") === category);
  el("items").replaceChildren();
  el("items").dataset.category = category;
  for (const item of items) {
    const card=node("article",null), sample=node("div",null,"sample"), info=node("div",null,"details"), foot=node("div",null,"foot");
    const look = {plate:wallet?.style, skin:wallet?.skin, title:wallet?.title, [category]:item.id};
    card.dataset.plate = look.plate || "";
    card.dataset.skin = look.skin || "";
    card.dataset.title = look.title || "";
    card.id = "item-"+item.id;
    const title = shop.catalog.find(entry => entry.id === look.title);
    sample.append(node("div",null,"fish"),node("span",wallet?.name || "小浪花","name"),node("span",title?.name || "","fish-title"));
    const owned=wallet?.owned.includes(item.id), equipped=wallet?.[slot.field]===item.id;
    const label=equipped?"使用中":owned?"套用":!wallet?"登入兌換":wallet.balance<item.price?"金幣不足":"兌換";
    const button=node("button",label);
    button.disabled=!!(activeRequest || equipped || (wallet && !owned && wallet.balance<item.price));
    button.setAttribute("aria-label",label+" · "+item.name);
    button.onclick=()=>wallet ? change(owned?"equip":"redeem",item.id) : login();
    foot.append(node("strong",owned?"已收藏":item.price+" 枚"),button);
    info.append(node("h3",item.name),node("p",item.description),foot);
    card.append(sample,info);el("items").append(card);
  }
}
async function refresh() {
  const requestVersion = ++version;
  const data = await api();
  if (requestVersion !== version) return;
  const changed = !shop || JSON.stringify(wallet) !== JSON.stringify(data.wallet) || JSON.stringify(shop.catalog) !== JSON.stringify(data.catalog);
  if (!data.catalog.some(item=>(item.category || "plate")===category)) category="plate";
  shop=data;wallet=data.wallet;
  el("broadcast").textContent=shop.live?"直播中":"目前收播";el("broadcast").classList.toggle("on",shop.live);
  el("rule").textContent="直播時合力擊退地圖怪，每位參戰觀眾可獲得 "+shop.winCoins+" 枚直播金幣。";
  el("yt").href=shop.channels.youtube;el("tw").href=shop.channels.twitch;
  if (changed) render();
}
async function change(action,id) {
  if(activeRequest)return;
  version++;activeRequest=true;render();
  const item = shop.catalog.find(entry=>entry.id===id);
  try {
    Object.assign(wallet,await api("/"+action,{id,category}));
    el("feedback").textContent = item ? (action==="redeem" ? "已兌換並套用「" : "已套用「")+item.name+"」。" : "已"+slots[category].clear+"。";
  } catch(e){el("feedback").textContent=e.message;}
  finally{
    activeRequest=false;render();
    (el("item-"+id)?.querySelector("button:not(:disabled)") || (!el("plain").hidden && el("plain")) || el("categories").querySelector('[aria-pressed=true]')).focus({preventScroll:true});
  }
}
async function login() {
  if(activeRequest)return;
  activeRequest=true;render();
  try {
    const result=await api("/login",{});
    el("command").textContent=result.command;
    el("loginState").textContent="等待聊天室驗證，有效時間 5 分鐘。";
    el("login").showModal();deadline=Date.now()+300000;
    const check=async()=>{
      if(!el("login").open)return;
      try{
        await refresh();
        if(wallet){if(el("login").open)el("login").close();el("feedback").textContent="已登入。";return;}
      }catch(e){el("loginState").textContent=e.message;}
      if(Date.now()>=deadline){el("loginState").textContent="指令已到期，請關閉後重新登入。";return;}
      if(el("login").open)poll=setTimeout(check,2200);
    };
    poll=setTimeout(check,2200);
  }catch(e){el("feedback").textContent=e.message;}
  finally{activeRequest=false;render();}
}
el("login").onclose=()=>{clearTimeout(poll);el("account").focus();};
el("copy").onclick=async()=>{try{await navigator.clipboard.writeText(el("command").textContent);el("loginState").textContent="已複製，可以貼到聊天室。";}catch{el("loginState").textContent="請選取上方指令並複製。";}};
el("categories").onclick = event => {
  const tab = event.target.closest("button[data-category]");
  if (!tab || activeRequest || !shop) return;
  category=tab.dataset.category;
  el("feedback").textContent="";
  render();
};
el("plain").onclick=()=>change("equip",null);
el("account").onclick=async()=>{
  if(!wallet)return login();
  try{await api("/logout",{});await refresh();el("feedback").textContent="已登出。";}catch(e){el("feedback").textContent=e.message;}
};
refresh().catch(e=>{el("feedback").textContent=e.message;el("broadcast").textContent="暫時無法連線";});

function refreshVisible() {
  if (!document.hidden && !el("login").open && !activeRequest && shop) refresh().catch(()=>{});
}
document.addEventListener("visibilitychange",refreshVisible);
setInterval(refreshVisible,25000);
