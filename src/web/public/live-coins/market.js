"use strict";
const el = id => document.getElementById(id);
const guestName = el("model-name").textContent;
const slots = {
  skin:{label:"造型",field:"skin",empty:"原色條紋",clear:"換回原色"},
  head:{label:"頭飾",field:"head",empty:"身分預設",clear:"恢復預設頭飾"},
  plate:{label:"名牌",field:"style",empty:"原本名牌",clear:"換回原本名牌"},
  title:{label:"稱號",field:"title",empty:"無稱號",clear:"卸下稱號"}
};
const initialCategory=location.hash.slice(1);
let shop, wallet, category=Object.hasOwn(slots,initialCategory)||initialCategory==="tickets"?initialCategory:"all", activeSlot="skin", edits={}, quote, pending=false, version=0, loginTimer, loginOpener;
let profile={}, profileAt=0;
const byId = id => shop?.catalog.find(item=>item.id===id);
const has = id => wallet?.owned.includes(id);
const worn = key => wallet?.[slots[key].field] ?? null;
const selection = key => Object.hasOwn(edits,key) ? edits[key] : worn(key);
const tryingItem = (key,id) => id != null && edits[key] === id && id !== worn(key);
const outfit = () => Object.fromEntries(Object.keys(slots).map(key=>[key,selection(key)]));
const selectedItems = () => Object.values(outfit()).map(byId).filter(Boolean);
const price = () => selectedItems().reduce((sum,item)=>sum+(has(item.id)?0:item.price),0);
const dirty = () => Object.keys(slots).some(key=>worn(key)!==selection(key));
const message = text => {el("feedback").textContent=text;if(!shop){el("catalog-state").textContent=text;el("catalog-state").hidden=false;}};
function node(tag,text,cls) {
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function icon(id){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  const use=document.createElementNS(svg.namespaceURI,"use");
  svg.setAttribute("class","icon");svg.setAttribute("aria-hidden","true");
  use.setAttribute("href","#"+id);svg.append(use);return svg;
}
async function api(path="",body){
  const options=body===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json","X-Live-Shop":"1"},body:JSON.stringify(body)};
  const res=await fetch("/api/live-coins"+path,{...options,cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(res.status===204)return;
  if(!res.ok){const error=await res.json().catch(()=>({}));throw Error(error.message||"無法連線，請稍後再試。");}
  return res.json();
}
function dress(){
  const tiers=["C","B","A","S","SS"];
  function rank(value){
    if(/鯉[市事]長/.test(value))return 2;
    if(/鯉長/.test(value))return 1;
    if(/鯉民/.test(value))return 0;
    return tiers.indexOf(String(value||"").trim().toUpperCase());
  }
  const level=Math.max(rank(wallet?.tier),rank(profile.membershipTier));
  return level>=2?"crown":level>=0||wallet?.member||profile.isMember?"sash":"plain";
}
function drawModel(){
  const model=el("model");
  for(const key of Object.keys(slots))model.dataset[key]=selection(key)||"";
  model.dataset.dress=dress();
  el("model-name").textContent=wallet?.name||guestName;
  el("model-title").textContent=byId(selection("title"))?.name||"";
  el("model-label").textContent=wallet?"我的直播魚":"展示魚";
}
function drawShelf(){
  const items=Object.keys(slots).flatMap(key=>shop.catalog.filter(item=>item.category===key && (category==="all" || key===category)));
  el("catalog-state").hidden=true;
  const focused=el("items").contains(document.activeElement)?document.activeElement.dataset.id:null;
  const cards=items.map(item=>{
    const card=node("button",null,"product"),swatch=node("span",null,"swatch");
    card.type="button";card.dataset.id=item.id;card.dataset[item.category]=item.id;
    card.setAttribute("aria-pressed",String(selection(item.category)===item.id));
    card.setAttribute("aria-label",(tryingItem(item.category,item.id)?"取消試穿":"試穿")+item.name+"，"+(has(item.id)?"已收藏":item.price+" 枚"));
    if(item.category==="title")swatch.append(node("span",item.name,"fish-title"));
    if(item.category==="plate")swatch.append(node("span",wallet?.name||guestName,"name"));
    if(item.category==="skin" || item.category==="head"){
      const fish=node("span",null,"fish");
      if(item.category==="head")fish.append(node("i",null,"fish-headwear"));
      swatch.append(fish);
    }
    swatch.setAttribute("aria-hidden","true");
    const info=node("span",null,"product-info"),amount=node("span",null,"price");
    if(has(item.id))amount.textContent=worn(item.category)===item.id?"已穿戴":"已收藏";
    else if(item.price===0)amount.textContent="免費";
    else amount.append(icon("coin"),document.createTextNode(String(item.price)));
    info.append(node("strong",item.name),amount);card.append(swatch,info);
    return card;
  });
  if(category==="all" || category==="tickets"){
    const tickets=(shop.ticketOffers || []).map(item=>{
      const card=node("button",null,"product ticket"),swatch=node("span",null,"swatch"),img=node("img");
      card.type="button";card.dataset.id=item.id;img.src=item.image;img.alt="";
      card.setAttribute("aria-label",item.name+"，"+item.price+" 枚直播幣");
      swatch.append(img);
      const amount=node("span",null,"price");
      amount.append(icon("coin"),document.createTextNode(String(item.price)));
      card.append(swatch,node("strong",item.name),amount);
      return card;
    });
    cards.unshift(...tickets);
  }
  el("items").replaceChildren(...cards);
  if(focused)cards.find(card=>card.dataset.id===focused)?.focus({preventScroll:true});
  el("item-heading").textContent=byId(selection(activeSlot))?.name||slots[activeSlot].empty;
  el("detail").textContent=byId(selection(activeSlot))?.description||"點選商品即可試穿。";
  el("clear-slot").textContent=tryingItem(activeSlot,selection(activeSlot))?"取消試穿":slots[activeSlot].clear;
  el("clear-slot").disabled=!selection(activeSlot);
}
function draw(){
  if(!shop)return;
  drawModel(); drawShelf();
  el("balance").textContent=wallet?wallet.balance.toLocaleString():"—";
  el("account").textContent=wallet?"登出":"聊天室登入";el("account").disabled=pending;
  el("reset").disabled=!dirty();
  el("open-fitting").disabled=false;
  el("open-fitting").classList.toggle("draft",dirty());
  for(const slot of el("loadout").children)slot.setAttribute("aria-pressed",String(slot.dataset.category===activeSlot));
  for(const tab of el("categories").children)tab.setAttribute("aria-pressed",String(tab.dataset.category===category));
  for(const slot of el("loadout").children)slot.querySelector("b").textContent=byId(selection(slot.dataset.category))?.name||slots[slot.dataset.category].empty;
  const cost=price(),short=wallet&&wallet.balance<cost;
  el("total").textContent=cost;
  el("checkout").disabled=pending||!dirty()||short;
  el("checkout").textContent=short?"還差 "+(cost-wallet.balance)+" 枚":wallet?"確認搭配":"登入兌換";
}
for(const [key,slot] of Object.entries(slots)){
  const button=node("button",null,"slot"),label=node("small");
  label.append(icon(key),document.createTextNode(slot.label));button.dataset.category=key;
  button.append(label,node("b",slot.empty));el("loadout").append(button);
}
const docked=matchMedia("(min-width:1020px)");
let fittingOpener;
function syncDock(){
  if(el("fitting").open)el("fitting").close();
  if(docked.matches)el("fitting").show();
}
syncDock();
docked.addEventListener("change",syncDock);
function openFitting(opener){
  fittingOpener=opener;
  if(!el("fitting").open){if(docked.matches)el("fitting").show();else el("fitting").showModal();}
}
function cardById(id){
  return [...el("items").children].find(card=>card.dataset.id===id);
}
function returnToCatalog(){
  if(docked.matches)return;
  const target=cardById(fittingOpener?.dataset.id)||el("open-fitting");
  target.focus({preventScroll:true});
}
el("open-fitting").onclick=()=>openFitting(el("open-fitting"));
el("back").onclick=el("browse").onclick=()=>el("fitting").close();
el("fitting").onclose=returnToCatalog;
el("help").onclick=()=>el("guide").showModal();
el("categories").onclick=event=>{
  const key=event.target.closest("button")?.dataset.category;
  if(!shop || !(key==="all" || key==="tickets" || Object.hasOwn(slots,key)))return;
  category=key;draw();el("items").parentElement.scrollTop=0;
};
el("loadout").onclick=event=>{
  const key=event.target.closest("button")?.dataset.category;
  if(!Object.hasOwn(slots,key))return;
  activeSlot=key;category=key;draw();el("items").parentElement.scrollTop=0;
  fittingOpener=el("open-fitting");if(!docked.matches)el("fitting").close();
  requestAnimationFrame(()=>el("categories").querySelector('[aria-pressed=true]').focus());
};
function cancelTrial(key){
  delete edits[key];
  message("已取消"+slots[key].label+"試穿。");
}
el("items").onclick=event=>{
  const card=event.target.closest("[data-id]"),item=byId(card?.dataset.id);
  const offer=shop?.ticketOffers?.find(t=>t.id===card?.dataset.id);
  if(offer){openTicket(offer);return;}
  if(!item)return;
  activeSlot=item.category;
  if(tryingItem(activeSlot,item.id))cancelTrial(activeSlot);
  else {
    if(item.id===worn(activeSlot))delete edits[activeSlot];
    else edits[activeSlot]=item.id;
    message("");
  }
  draw();
  openFitting(cardById(item.id));
};
el("clear-slot").onclick=()=>{
  if(tryingItem(activeSlot,selection(activeSlot)))cancelTrial(activeSlot);
  else {edits[activeSlot]=null;message("");}
  draw();(docked.matches?el("loadout").querySelector('[aria-pressed=true]'):el("browse")).focus();};
el("reset").onclick=()=>{edits={};draw();message("已還原穿搭。");(docked.matches?el("loadout").querySelector('[aria-pressed=true]'):el("browse")).focus();};
async function loadProfile(key){
  try{
    const [platform,userId]=key.split(":");
    const response=await fetch("/api/chat/viewer-profile?"+new URLSearchParams({platform,userId}),{signal:AbortSignal.timeout(5000)});
    if(response.ok){const data=await response.json();if(wallet?.key===key){profile=data;drawModel();}}
  }catch{/* Keep the current chat membership decoration when the profile is unavailable. */}
}
async function refresh(){
  const request=++version,data=await api();
  if(request!==version)return;
  const oldKey=wallet?.key,newKey=data.wallet?.key;
  if(oldKey!==newKey){
    if(oldKey)edits={};
    if(oldKey && ticketDialog.open)ticketDialog.close();
    profile={};profileAt=0;
    if(el("confirm").open)el("confirm").close();
  }
  shop=data;wallet=data.wallet;
  el("broadcast").textContent=shop.live?"直播中":"收播中";
  el("broadcast").classList.toggle("on",shop.live);
  el("rule").textContent="每擊退一隻怪，魚群全員各得 "+shop.winCoins+" 枚直播金幣，倒下也有份。開播時留言入缸，連續在缸裡每滿 "+(shop.floatMinutes || 5)+" 分鐘再得 1 枚。最後一次直播留言滿 20 分鐘後停止計時。";
  el("tw").href=shop.channels.twitch;el("yt").href=shop.channels.youtube;
  draw();
  if(newKey&&Date.now()-profileAt>60000){profileAt=Date.now();void loadProfile(newKey);}
}
async function login(opener){
  if(pending)return;
  pending=true;loginOpener=opener;draw();
  try{
    const result=await api("/login",{});
    el("command").textContent=result.command;el("loginState").textContent="等待聊天室驗證，指令五分鐘內有效。";el("login").showModal();
    const deadline=Date.now()+300000;
    const check=async()=>{
      if(!el("login").open)return;
      try{await refresh();if(wallet){if(el("login").open)el("login").close();message("已登入，可以繼續搭配。");return;}}
      catch(e){el("loginState").textContent=e.message;}
      if(Date.now()>=deadline){el("loginState").textContent="指令已到期，請關閉後重新登入。";return;}
      if(el("login").open)loginTimer=setTimeout(check,2200);
    };
    loginTimer=setTimeout(check,2200);
  }catch(e){message(e.message);}finally{pending=false;draw();}
}
el("login").onclose=()=>{clearTimeout(loginTimer);(loginOpener?.disabled?(!docked.matches && el("fitting").open?el("browse"):el("account")):loginOpener)?.focus();};
el("copy").onclick=async()=>{try{await navigator.clipboard.writeText(el("command").textContent);el("loginState").textContent="已複製，可以貼到聊天室。";}catch{el("loginState").textContent="請選取指令並複製。";}};
el("account").onclick=async()=>{
  if(!wallet)return login(el("account"));
  if(pending)return;
  pending=true;version++;draw();
  try{await api("/logout",{});await refresh();message("已登出。");}catch(e){message(e.message);}finally{pending=false;draw();el("account").focus();}
};
el("checkout").onclick=()=>{
  if(!wallet)return login(el("checkout"));
  quote={key:wallet.key,outfit:outfit(),revision:wallet.revision};
  el("receipt").replaceChildren(...Object.entries(slots).map(([key,slot])=>{
    const item=byId(selection(key)),row=node("li");
    row.append(node("span",slot.label+" · "+(item?.name||slot.empty)),node("small",!item?"免費":has(item.id)?"已收藏":item.price===0?"免費":item.price+" 枚"));return row;
  }));
  el("after").textContent="合計 "+price()+" 枚　／　穿上後餘額 "+(wallet.balance-price())+" 枚";
  el("commit").textContent=price()?"兌換並穿上":"免費穿上";
  el("confirm").showModal();
};
el("cancel").onclick=()=>el("confirm").close();
el("confirm").oncancel=e=>{if(pending)e.preventDefault();};
el("confirm").onclose=()=>{(el("checkout").disabled?(docked.matches?el("loadout").querySelector('[aria-pressed=true]'):el("browse")):el("checkout")).focus({preventScroll:true});};
el("commit").onclick=async()=>{
  if(pending||!quote)return;
  pending=true;version++;el("commit").disabled=true;el("cancel").disabled=true;
  try{
    const result=await api("/outfit",quote);
    Object.assign(wallet,result);edits={};message("已穿上整套搭配。");
  }catch(e){message(e.message);try{await refresh();}catch{/* The draft is still available for retry. */}}
  finally{quote=null;pending=false;el("commit").disabled=false;el("cancel").disabled=false;draw();el("confirm").close();}
};
const ticketDialog=el("ticket-checkout"),ticketBuy=el("ticket-buy");
let ticketItem=null,ticketQuote=null,ticketView=0,ticketPaying=false;
function openTicket(offer){
  ticketItem=offer;
  el("ticket-name").textContent=offer.name;
  el("ticket-art").src=offer.image;
  el("ticket-terms").textContent="每張 "+offer.price+" 直播幣 · 每個樂園帳號限購 "+offer.limit+" 張。初雪賽季開放時可在對應金幣池抽 10＋1。";
  ticketDialog.showModal();
  void loadTicket();
}
async function loadTicket(){
  const view=++ticketView;
  ticketQuote=null;ticketBuy.hidden=false;ticketBuy.disabled=true;
  el("ticket-bind").hidden=true;
  if(!wallet){
    el("ticket-state").textContent="請使用已綁定樂園的 YouTube 或 Twitch 帳號登入。";
    ticketBuy.textContent="聊天室登入";ticketBuy.disabled=false;return;
  }
  ticketBuy.textContent="讀取中";el("ticket-state").textContent="";
  try{
    const state=await api("/tickets?id="+encodeURIComponent(ticketItem.id));
    if(view!==ticketView || !ticketDialog.open)return;
    if(!state.bound){
      el("ticket-state").textContent="這個聊天室帳號尚未確認綁定到樂園。";
      el("ticket-bind").hidden=false;ticketBuy.textContent="重新檢查綁定";ticketBuy.disabled=false;return;
    }
    const left=ticketItem.limit-state.count;
    el("ticket-state").textContent="剩餘 "+left+" 張 · 持有 "+wallet.balance+" 直播幣";
    ticketQuote=state.quote;
    ticketBuy.textContent=!left?"已達限購":wallet.balance<ticketItem.price?"直播幣不足":"確認用 "+ticketItem.price+" 直播幣購買 1 張";
    ticketBuy.disabled=!left || wallet.balance<ticketItem.price;
  }catch(e){if(view===ticketView){el("ticket-state").textContent=e.message;ticketBuy.textContent="重新讀取";ticketBuy.disabled=false;}}
}
ticketBuy.onclick=async()=>{
  if(ticketPaying)return;
  if(!wallet){await login(ticketBuy);return;}
  if(!ticketQuote){await loadTicket();return;}
  ticketPaying=true;pending=true;++version;
  el("ticket-close").disabled=true;ticketBuy.disabled=true;
  try{
    const result=await api("/tickets",{key:wallet.key,id:ticketItem.id,quote:ticketQuote});
    ticketQuote=null;ticketBuy.hidden=true;
    el("ticket-state").textContent=result.delivered?"已付 100 直播幣，1 張"+ticketItem.name+"已放入樂園背包。":"已付 100 直播幣，系統正在補發到樂園背包。";
  }catch(e){el("ticket-state").textContent=e.message;ticketBuy.textContent="重新確認這筆訂單";ticketBuy.disabled=false;}
  finally{ticketPaying=false;pending=false;el("ticket-close").disabled=false;await refresh().catch(()=>{});}
};
ticketDialog.oncancel=e=>{if(ticketPaying)e.preventDefault();};
ticketDialog.onclose=()=>{
  ++ticketView;ticketQuote=null;
  const card=[...el("items").children].find(c=>c.dataset.id===ticketItem?.id);
  card?.focus({preventScroll:true});
};
el("login").addEventListener("close",()=>{if(ticketDialog.open)void loadTicket();});
function refreshVisible(){
  if(!document.hidden&&!pending&&!el("login").open&&!el("confirm").open)
    refresh().catch(e=>{if(!shop){message(e.message);el("broadcast").textContent="連線中斷";}});
}
refreshVisible();setInterval(refreshVisible,25000);document.addEventListener("visibilitychange",refreshVisible);
