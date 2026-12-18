// Tile ids are stable offer / listing ids. A refresh can reorder or remove a lot.
const coinArt="assets/items/12.webp";
function tradeIcon(id) {
  return catalog.items[id]?.icon || "assets/world/hud-bag.webp";
}
function marketPrice(amount,currency){
  return amount.toLocaleString()+(currency==="gold"?" 金":" 鑽");
}
function marketSummary(ui,text,refreshShop=false){
  const line=ui.add("div","",ui.body,"market-summary");
  ui.add("b",text,line);
  ui.btn(refreshShop?"更新":"更新進度",()=>{
    accountView=null;
    if(refreshShop)offers=null;
    viewError="";
    ui.showPanel();
  },line);
}
function marketItem(ui,page,entry,kind){
  const line=ui.add("div","",page,"market-item");
  journalImage(ui,line,entry.icon);
  const heading=ui.add("div","",line);
  ui.add("small",kind,heading);
  ui.add("strong",entry.title,heading);
}
function renderAccountRewards(ui,tab,state){
  if(!withAccount(ui))return;
  const {add,btn}=ui,v=accountView;
  if(tab==="attendance"){
    const today=serviceDate(),checked=v.claims.includes("checkin/"+today);
    const days=v.claims.filter(k=>k.startsWith("giftDay/"+serviceData.season+"/"));
    const taken=days.includes("giftDay/"+serviceData.season+"/"+today);
    const gifts=serviceData.gifts.map((g,i)=>({
      id:"day-"+i,title:"第 "+(i+1)+" 日",icon:tradeIcon(g.itemId),gift:g,
      status:i<days.length?"已領取":i===days.length?(taken?"明日開放":"可領取"):"未開放"
    }));
    const checkin={id:"today",title:"每日打卡",icon:coinArt,status:checked?"已打卡":"可打卡"};
    marketSummary(ui,"五日禮　"+days.length+" / "+gifts.length);
    return serviceDesk(ui,state,tab,[checkin,...gifts],(page,entry)=>{
      marketItem(ui,page,entry,entry.gift?"星願初雪 · 五日禮":today);
      const gift=entry.gift;
      const reward=gift?{items:[gift]}:{gold:100};
      add("div",gift?catalog.items[gift.itemId].name:"打卡獎勵",page,"trial-region");
      rewardStrip(ui,page,reward);
      const actions=add("div","",page,"quest-actions");
      if(gift){
        const ready=entry===gifts[days.length]&&!taken;
        btn(ready?"領取":entry.status,()=>runService(ui,"gift",{},"五日禮已入袋"),actions).disabled=!ready;
      }else{
        btn(checked?"今日已打卡":"今日打卡 · 100 金",()=>runService(ui,"checkin",{},"打卡成功"),actions).disabled=checked;
      }
    },"",{selectedId:checked&&!taken?gifts[days.length]?.id:checkin.id});
  }
  const lv=Math.min(serviceData.pass.length,Math.floor(v.points/serviceData.pointsPerLevel));
  marketSummary(ui,"Lv."+lv+"　"+v.points.toLocaleString()+" 點"+(v.paid?" · 進階已開通":""));
  const claimed=(track,level)=>v.claims.includes([serviceData.season,track,level].join("/"));
  const levels=serviceData.pass.map(l=>{
    const ready=l.level<=lv&&(!claimed("free",l.level)||(v.paid&&!claimed("paid",l.level)));
    const item=l.free.items?.at(-1) || l.paid.items?.at(-1);
    return {id:String(l.level),title:"Lv."+l.level,icon:item?tradeIcon(item.itemId):coinArt,
      status:ready?"可領取":l.level>lv?"未達成":"已領取",l,ready};
  });
  const focus=levels.find(x=>x.ready)||levels[Math.max(0,lv-1)];
  return serviceDesk(ui,state,tab,levels,(page,{l,title})=>{
    const required=l.level*serviceData.pointsPerLevel;
    add("strong",title+" 獎勵",page);
    journalProgress(ui,page,Math.min(v.points,required),required);
    for(const track of ["free","paid"]){
      const done=claimed(track,l.level),locked=track==="paid"&&!v.paid;
      const row=add("div","",page,"market-pass");
      const head=add("div","",row,"market-pass-head");
      add("b",track==="free"?"免費":"進階",head);
      if(locked&&!cloudIdentity.guest){
        const open=btn("開通進階 · 5 鑽",()=>{
          if(confirm("使用橫向版 5 鑽開通本季進階通行證？"))runService(ui,"passOpen",{},"進階通行證已開通");
        },head);
        open.disabled=v.diamonds<5;
        if(open.disabled)open.title="持有 "+v.diamonds+" 鑽";
      }else{
        const label=done?"已領取":locked?"需 Discord 帳號":lv<l.level?"未達成":"領取";
        const take=btn(label,()=>runService(ui,"passClaim",{level:l.level,track},"通行證獎勵已入袋"),head);
        take.disabled=done||lv<l.level||locked;
        take.setAttribute("aria-label",title+(track==="free"?" 免費 ":" 進階 ")+label);
      }
      rewardStrip(ui,row,l[track]);
    }
  },"尚無通行證獎勵",{selectedId:focus?.id});
}
function openTownMarket(tab="market"){
  openPanel("trade");
  gameWindows.get("trade")?.marketTab?.(tab);
}
function renderRanking(ui,state){
  const {body,add,btn,showPanel}=ui;
  if(!inTownHub())return add("p","回城後可查看排行榜。");
  const bar=add("div","",body,"market-summary");
  add("b","本季狩獵榜 · 前 50 名",bar);
  const refresh=btn("更新",()=>{state.rows=null;showPanel();},bar);
  if(!state.rows){
    refresh.disabled=true;
    const wait=add("p","讀取中…",body);
    cloudRpc({op:"view"}).then(v=>{
      if(!wait.isConnected)return;
      if(!v.townMarket)throw Error("尚未完成回城同步");
      state.rows=v.ranking;showPanel();
    }).catch(e=>{wait.textContent=e.message;refresh.disabled=false;});
    return;
  }
  const rows=state.rows,perPage=8,limit=Math.max(0,Math.ceil(rows.length/perPage)-1);
  const page=state.rankPage=Math.min(limit,state.rankPage||0);
  const list=add("ol","",body,"market-ranking");
  list.setAttribute("aria-label","狩獵積分排行榜");
  for(const row of rows.slice(page*perPage,(page+1)*perPage)){
    const line=add("li","",list);
    line.classList.toggle("mine",row.mine);
    if(row.rank<=3)line.dataset.medal=row.rank;
    add("b",String(row.rank),line);
    journalImage(ui,line,actorPortrait(row.template));
    add("strong",row.name+(row.mine?" · 我":""),line);
    add("span",row.points.toLocaleString()+" 分",line);
  }
  if(!rows.length)add("p","本季尚無狩獵積分",body,"summary");
  if(limit){
    const nav=add("div","",body,"quest-pages");
    btn("‹",()=>{state.rankPage=page-1;showPanel();},nav).disabled=!page;
    add("strong",(page+1)+" / "+(limit+1),nav);
    btn("›",()=>{state.rankPage=page+1;showPanel();},nav).disabled=page===limit;
  }
}
// The market's selection key is a listing ID. Only the inspection uses
// the rolled item, never inserting gear into the buyer's inventory.
function marketDesk(ui,state,key,entries,detail,empty){
  const desk=serviceDesk(ui,state,key,entries,detail,empty);
  const byId=new Map(entries.map(entry=>[entry.id,entry]));
  for(const el of desk.querySelectorAll(".trial-grid [data-entry],.market-item")){
    const entry=byId.get(el.dataset.entry||state.serviceSelection.get(key));
    const lot=entry.lot,base=lot?.base||lot?.item||entry.id;
    const item=catalog.items[base];
    if(item?.type!=="equipment")continue;
    const variant=lot?.variant;
    if(variant?.enchantments?.length)el.dataset.quality=String(equipmentQuality(variant));
    el.removeAttribute("title");
    if(!el.dataset.entry)el.tabIndex=0;
    attachInspection(el,()=>{
      const label=lot?"交易 · "+entry.price:key==="send"?"指定交易":"上架";
      if(!variant)return showInspection(el,base,null,undefined,label);
      const preview="market/"+lot.id;
      materialize(preview,variant);
      try{showInspection(el,preview,null,undefined,label);}
      finally{delete catalog.items[preview];}
    });
  }
  return desk;
}
function tradePeerPicker(ui,state){
  const {body,add,btn,showPanel}=ui;
  const search=add("input","",body,"trade-search");
  search.type="search";
  search.placeholder="搜尋城鎮玩家名字或 ID";
  search.setAttribute("aria-label",search.placeholder);
  const list=add("div","",body,"trade-peers");
  const status=add("p","讀取城鎮玩家…",body,"summary");
  status.setAttribute("role","status");
  cloudRpc({op:"tradePeers"}).then(({peers})=>{
    if(!list.isConnected)return;
    function filter(){
      const query=search.value.trim().toUpperCase();
      list.replaceChildren();
      for(const peer of peers){
        if(!peer.name.toUpperCase().includes(query)&&!peer.code.includes(query))continue;
        const button=btn("",()=>{
          state.tradeTarget=peer;showPanel();
          body.querySelector('.trial-grid [aria-pressed="true"]')?.focus({preventScroll:true});
        },list);
        journalImage(ui,button,actorPortrait(peer.template));
        add("strong",peer.name,button);
        add("code",peer.code,button);
      }
      status.hidden=!!list.childElementCount;
      status.textContent=peers.length?"找不到符合的城鎮玩家":"目前沒有其他可交易的城鎮玩家";
    }
    search.oninput=filter;filter();
  }).catch(e=>{status.textContent=e.message;});
}
function renderTrade(ui,state){
  const {add,btn}=ui;
  if(room.tutorial || hero.downed || !(room.district||room.facility))
    return add("p","請先回城再開啟交易所。");
  const win=gameWindows.get("trade");
  if(win && !win.marketTab){
    accountView=null;
    win.marketTab=tab=>{state.tab=tab;ui.showPanel();};
  }
  const incoming=accountView?.incoming?.length;
  serviceTabs([["market","拍賣場"],["sell","上架"],["direct",incoming?"指定交易 ("+incoming+")":"指定交易"],
    ["history","交易紀錄"],["member","會員商店"]],ui,state,"market");
  if(!withAccount(ui,state.tab==="member"))return;
  const v=accountView;
  if(!v.townMarket)return marketSummary(ui,"尚未完成回城同步",true);
  const tradeGold=Math.min(hero.gold,v.verifiedGold);
  const total=state.tab==="member"?"持有 "+marketPrice(hero.gold,"gold"):"可交易 "+marketPrice(tradeGold,"gold");
  marketSummary(ui,total+"　"+marketPrice(v.diamonds,"diamond"),true);
  if(state.tab==="member")return renderMemberOffers(ui,state,v);
  if(["sell","direct"].includes(state.tab)&&!v.canTrade)return add("p","上架與指定交易限鯉民以上。可至拍賣場購買，或到交易紀錄取回商品和款項。");
  if(state.tab==="sell")return renderMarketStock(ui,state,v);
  const history=state.tab==="history",direct=state.tab==="direct";
  if(direct){
    if(!v.tradeCode)return add("p","指定交易需 Discord 帳號。");
    const row=add("div","",ui.body,"trade-code");
    add("span","我的 ID",row);
    const code=add("code",v.tradeCode,row);
    btn("複製",async()=>{
      try{await navigator.clipboard.writeText(code.textContent);notice("已複製玩家 ID");}
      catch{window.getSelection()?.selectAllChildren(code);notice("請複製選取的玩家 ID");}
    },row);
    state.sending??=!incoming;
    for(const [send,title] of [[false,"收到"],[true,"提出交易"]]){
      const button=btn(title,()=>{state.sending=send;state.tradeTarget=null;ui.showPanel();},row);
      button.setAttribute("aria-pressed",String(!!state.sending===send));
    }
    if(state.sending){
      if(!state.tradeTarget)return tradePeerPicker(ui,state);
      const target=add("div","",ui.body,"trade-code");
      add("strong",state.tradeTarget.name,target);
      add("code",state.tradeTarget.code,target);
      btn("換人",()=>{
        state.tradeTarget=null;ui.showPanel();
        ui.body.querySelector(".trade-search")?.focus();
      },target);
      return renderMarketStock(ui,state,v,true);
    }
  }
  const entries=(history?v.history:direct?v.incoming:v.lots)
    .filter(lot=>history||lot.mine||(!FieldLoot.suspendedPet(catalog.items[lot.base||lot.item]) && !FieldLoot.retiredWeapon(lot.base||lot.item,catalog.items[lot.base||lot.item]))).map(lot=>{
    const mine=lot.mine,price=marketPrice(lot.price,lot.currency),id=lot.base||lot.item;
    const status=lot.status==="returned"?"已取回":lot.status==="sold"?(mine&&!lot.paid?"待領款":"已成交"):
      lot.declined?"已婉拒":lot.expires<=cloudTime()?"已到期":history?(lot.direct?"待對方確認":"上架中"):price;
    return {id:lot.id,title:catalog.items[id]?.name||"未知道具",icon:tradeIcon(id),status,lot,mine,price};
  });
  return marketDesk(ui,state,state.tab,entries,(page,entry)=>{
    const {lot:l,mine,price}=entry;
    marketItem(ui,page,entry,"×"+l.qty+"　"+(mine?(l.direct?"指定給 "+l.recipient:"我的商品"):l.name));
    add("div","總價　"+price,page,"trial-region");
    if(l.status==="open"&&!l.declined)add("small","到期　"+new Date(l.expires).toLocaleString("zh-TW",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}),page);
    if(mine&&l.currency==="gold"&&l.status!=="returned"){
      add("small","成交實收　"+marketPrice(l.price-Math.floor(l.price*.1),"gold"),page);
    }
    const actions=add("div","",page,"quest-actions");
    if(l.status==="open"&&mine){
      btn(l.declined||l.expires<=cloudTime()?"取回":l.direct?"撤回":"下架",()=>runService(ui,"cancel",{id:l.id},"商品已取回"),actions);
    }else if(l.status==="open"){
      const reason=cloudIdentity.guest?"需 Discord 帳號":l.sameAccount?"同帳號商品":
        l.expires<=cloudTime()?"已到期":l.price>(l.currency==="gold"?tradeGold:v.diamonds)?"餘額不足":"";
      btn(reason||(direct?"接受並付款":"購買"),()=>{
        if(confirm("支付 "+price+" 向「"+l.name+"」購買「"+entry.title+"」×"+l.qty+"？"))runService(ui,"buy",{id:l.id},"購買完成");
      },actions).disabled=!!reason;
      if(direct)btn("婉拒",()=>{
        if(confirm("婉拒「"+l.name+"」的交易？"))runService(ui,"decline",{id:l.id},"已婉拒交易");
      },actions);
    }else if(l.status==="sold"&&mine&&!l.paid){
      btn("領取成交款",()=>runService(ui,"collect",{id:l.id},"已領取成交款"),actions);
    }else add("b",entry.status,actions);
  },history?"目前沒有交易紀錄":direct?"尚未收到指定交易":"目前沒有上架商品");
}
function renderMemberOffers(ui,state,v){
  const entries=[];
  if(!cloudIdentity.guest)for(const s of serviceData.shop){
    if(!(s.currency==="diamond"||s.allowedTiers?.length||s.price>=1000000)||!offers.includes(s.id))continue;
    const done=s.maxPerMonth===1&&v.claims.includes("shop/"+s.id+"/"+serviceDate().slice(0,7));
    const price=marketPrice(s.price,s.currency);
    const title=s.name.replace(/^【(.+)】的每月俸祿$/,"$1俸祿").replace(/^【圖片】(.+)-收藏用$/,"$1");
    entries.push({id:s.id,title,icon:tradeIcon(s.itemLibraryId),status:done?"本月已領":s.price?price:"可領取",s,done,price});
  }
  return serviceDesk(ui,state,"member",entries,(page,entry)=>{
    const {s,done,price}=entry;
    marketItem(ui,page,{...entry,title:s.name},s.maxPerMonth===1?"每月限領一次":"商店");
    const effect=s.effect?.type;
    const grant=effect==="grant_diamond"?marketPrice(s.effect.value,"diamond"):
      effect==="grant_gold"?marketPrice(s.effect.value,"gold"):s.name+" ×1";
    ui.add("div","取得　"+grant,page,"trial-region");
    const insufficient=s.price>(s.currency==="gold"?hero.gold:v.diamonds);
    const actions=ui.add("div","",page,"quest-actions");
    const action=done?"本月已領":insufficient?"餘額不足":s.price?"購買 · "+price:"領取";
    ui.btn(action,()=>{
      if(!s.price||confirm("支付 "+price+" 購買「"+s.name+"」？"))runService(ui,"shop",{id:s.id},"已取得 "+s.name);
    },actions).disabled=done||insufficient;
  },cloudIdentity.guest?"會員與鑽石商品需 Discord 帳號。":"目前沒有可購買的商品");
}
function renderMarketStock(ui,state,v,direct=false){
  const {add,btn}=ui;
  const entries=[];
  if(!cloudIdentity.guest)for(const x of v.stock){
    const id=x.item,item=catalog.items[id],available=Math.min(hero.bag[id]||0,x.qty);
    if(!available||!item||FieldLoot.retiredWeapon(id,item)||FieldLoot.suspendedPet(item)||item.locked||rules.isBoundItemId(id))continue;
    const potion=potionResource(id)==="hp"||Object.values(rescueItems).includes(id);
    if(!(potion||isWorkshopGear(id)||["gem","pet","card"].includes(itemGroup(id,item))))continue;
    const count=item.type==="equipment"?1:available;
    entries.push({id,title:item.name,icon:tradeIcon(id),status:"×"+available,count,potion});
  }
  return marketDesk(ui,state,direct?"send":"sell",entries,(page,entry)=>{
    marketItem(ui,page,entry,"可上架 "+entry.status);
    const form=add("div","",page,"market-fields");
    function field(label,options,value){
      const wrap=add("label",label,form),input=add(options?"select":"input","",wrap);
      if(options)for(const [key,text] of options)add("option",text,input).value=key;
      else {input.type="number";input.min=1;input.required=true;}
      input.value=value;
      return input;
    }
    const qty=field("數量",null,1),price=field("總價",null,5000);
    qty.max=entry.count;
    const currency=field("幣別",[["gold","金幣"],["diamond","鑽石"]],"gold");
    const hours=field("時限",[1,6,12,24].map(h=>[h,h+" 小時"]),1);
    const hint=add("small","",page);
    const actions=add("div","",page,"quest-actions");
    let checking=false;
    const submit=btn(direct?"核對交易":"確認上架",async()=>{
      if(!valid())return;
      const params={item:entry.id,qty:+qty.value,price:+price.value,hours:+hours.value,currency:currency.value};
      const charge=marketPrice(params.price,params.currency);
      let target="";
      if(direct){
        params.code=state.tradeTarget.code;
        checking=submit.disabled=true;
        try{
          params.recipient=(await cloudRpc({op:"tradePeer",code:params.code})).name;
          if(params.recipient!==state.tradeTarget?.name)throw Error("請重新核對交易對象");
        }catch(e){
          if(form.isConnected){state.tradeTarget=null;ui.showPanel(e.message);}
          return;
        }finally{checking=false;valid();}
        if(!form.isConnected||!inTownHub())return;
        target="給「"+params.recipient+"」 ("+params.code+")";
      }
      if(confirm("以總價 "+charge+" "+(direct?"指定交易":"上架")+"「"+entry.title+"」×"+params.qty+target+"，時限 "+params.hours+" 小時？")){
        await runService(ui,direct?"direct":"list",params,direct?"已提出交易，請至交易紀錄查看":"商品已上架");
      }
    },actions);
    function valid(){
      const gold=currency.value==="gold";
      price.min=gold&&!entry.potion?5000:1;
      price.max=gold?10000000:200000;
      const validQty=qty.validity.valid,validPrice=price.validity.valid;
      submit.disabled=checking||!validQty||!validPrice;
      hint.textContent=!validQty?"數量 1～"+entry.count:!validPrice?
        "總價 "+Number(price.min).toLocaleString()+"～"+Number(price.max).toLocaleString():
        "成交實收　"+marketPrice(+price.value-(gold?Math.floor(+price.value*.1):0),currency.value);
      return !submit.disabled;
    }
    form.oninput=valid;
    valid();
  },cloudIdentity.guest?"訪客可查看拍賣場，交易需 Discord 帳號。":"目前沒有可上架的道具。");
}
