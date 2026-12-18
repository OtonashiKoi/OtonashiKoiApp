"use strict";
const el = id => document.getElementById(id);
const slots = {
  skin:{label:"造型",field:"skin",empty:"原色條紋",clear:"換回原色"},
  plate:{label:"名牌",field:"style",empty:"原本名牌",clear:"換回原本名牌"},
  title:{label:"稱號",field:"title",empty:"無稱號",clear:"卸下稱號"}
};
let shop, wallet, category="skin", edits={}, quote, pending=false, version=0, loginTimer, loginOpener;
let profile={}, profileAt=0;
const byId = id => shop?.catalog.find(item=>item.id===id);
const has = id => wallet?.owned.includes(id);
const worn = key => wallet?.[slots[key].field] ?? null;
const selection = key => Object.hasOwn(edits,key) ? edits[key] : worn(key);
const outfit = () => Object.fromEntries(Object.keys(slots).map(key=>[key,selection(key)]));
const selectedItems = () => Object.values(outfit()).map(byId).filter(Boolean);
const price = () => selectedItems().reduce((sum,item)=>sum+(has(item.id)?0:item.price),0);
const dirty = () => Object.keys(slots).some(key=>worn(key)!==selection(key));
const message = text => {el("feedback").textContent=text;};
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
  el("model-name").textContent=wallet?.name||"小浪花";
  el("model-title").textContent=byId(selection("title"))?.name||"";
  el("model-label").textContent=wallet?"我的直播魚":"展示魚";
}
function drawShelf(){
  const items=shop.catalog.filter(item=>item.category===category);
  const focused=el("items").contains(document.activeElement)?document.activeElement.dataset.id:null;
  const cards=items.map(item=>{
    const card=node("button",null,"product"),swatch=node("span",null,"swatch");
    card.type="button";card.dataset.id=item.id;card.dataset[category]=item.id;
    card.setAttribute("aria-pressed",String(selection(category)===item.id));
    card.setAttribute("aria-label","試穿"+item.name+"，"+(has(item.id)?"已收藏":item.price+" 枚"));
    if(category==="skin")swatch.append(node("span",null,"fish"));
    if(category==="plate")swatch.append(node("span",wallet?.name||"小浪花","name"));
    if(category==="title")swatch.append(node("span",item.name,"fish-title"));
    swatch.setAttribute("aria-hidden","true");
    const info=node("span",null,"product-info"),amount=node("span",null,"price");
    if(has(item.id))amount.textContent=worn(category)===item.id?"已穿戴":"已收藏";
    else amount.append(icon("coin"),document.createTextNode(String(item.price)));
    info.append(node("strong",item.name),amount);card.append(swatch,info);
    return card;
  });
  el("items").replaceChildren(...cards);
  if(focused)cards.find(card=>card.dataset.id===focused)?.focus({preventScroll:true});
  el("count").textContent=items.length+" 款";
  el("detail").textContent=byId(selection(category))?.description||"點選商品，在水槽裡試穿。";
  el("clear-slot").textContent=slots[category].clear;
  el("clear-slot").disabled=!selection(category);
}
function draw(){
  if(!shop)return;
  drawModel(); drawShelf();
  el("balance").textContent=wallet?wallet.balance.toLocaleString():"—";
  el("account").textContent=wallet?"登出":"聊天室登入";el("account").disabled=pending;
  el("reset").disabled=!dirty();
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
function pick(id){
  edits[category]=id;message("");draw();
}
function selectTab(event){
  const key=event.target.closest("button")?.dataset.category;
  if(!slots[key]||!shop)return;
  category=key;draw();
  if(event.currentTarget===el("loadout"))el("categories").querySelector('[aria-pressed=true]').focus();
}
el("categories").onclick=selectTab;el("loadout").onclick=selectTab;
el("items").onclick=e=>{const card=e.target.closest("[data-id]");if(card)pick(card.dataset.id);};
el("clear-slot").onclick=()=>{pick(null);el("categories").querySelector('[aria-pressed=true]').focus();};
el("reset").onclick=()=>{edits={};draw();message("已還原穿搭。");el("categories").querySelector('[aria-pressed=true]').focus();};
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
    profile={};profileAt=0;
    if(el("confirm").open)el("confirm").close();
  }
  shop=data;wallet=data.wallet;
  el("broadcast").textContent=shop.live?"直播中":"收播中";
  el("broadcast").classList.toggle("on",shop.live);
  el("rule").textContent="開播時跟魚群擊退地圖怪，每位參戰觀眾可獲得 "+shop.winCoins+" 枚。收播後也能回來試穿、兌換。";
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
el("login").onclose=()=>{clearTimeout(loginTimer);(loginOpener?.disabled?el("account"):loginOpener)?.focus();};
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
    row.append(node("span",slot.label+" · "+(item?.name||slot.empty)),node("small",!item?"免費":has(item.id)?"已收藏":item.price+" 枚"));return row;
  }));
  el("after").textContent="合計 "+price()+" 枚　／　穿上後餘額 "+(wallet.balance-price())+" 枚";
  el("commit").textContent=price()?"兌換並穿上":"免費穿上";
  el("confirm").showModal();
};
el("cancel").onclick=()=>el("confirm").close();
el("confirm").oncancel=e=>{if(pending)e.preventDefault();};
el("confirm").onclose=()=>{(el("checkout").disabled?el("categories").querySelector('[aria-pressed=true]'):el("checkout")).focus({preventScroll:true});};
el("commit").onclick=async()=>{
  if(pending||!quote)return;
  pending=true;version++;el("commit").disabled=true;el("cancel").disabled=true;
  try{
    const result=await api("/outfit",quote);
    Object.assign(wallet,result);edits={};message("已穿上整套搭配。");
  }catch(e){message(e.message);try{await refresh();}catch{/* The draft is still available for retry. */}}
  finally{quote=null;pending=false;el("commit").disabled=false;el("cancel").disabled=false;draw();el("confirm").close();}
};
function refreshVisible(){
  if(!document.hidden&&!pending&&!el("login").open&&!el("confirm").open)
    refresh().catch(e=>{if(!shop){message(e.message);el("broadcast").textContent="連線中斷";}});
}
refreshVisible();setInterval(refreshVisible,25000);document.addEventListener("visibilitychange",refreshVisible);
