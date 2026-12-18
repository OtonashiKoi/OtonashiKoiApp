// Character services for the standalone adventure. Period keys use Taipei civil time.
function serviceDate(now = cloudTime()) {
  return new Date(now + 8 * 3600000).toISOString().slice(0, 10);
}
function questPeriod(cadence, now = cloudTime()) {
  const day = serviceDate(now);
  if (cadence === "daily") return day;
  if (cadence === "weekly") {
    const date = new Date(day);
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return date.toISOString().slice(0, 10);
  }
  return cadence === "season" ? serviceData.season : "onboarding";
}
function questBook(cadence) {
  const books = hero.activities ??= {};
  const period = questPeriod(cadence);
  if (books[cadence]?.period !== period)
    books[cadence] = {period, counts: {}, claims: {}};
  return books[cadence];
}
function tallyActivity(key, n) {
  for (const cadence of ["daily","weekly","season"]) {
    const counts = questBook(cadence).counts;
    counts[key] = (counts[key] || 0) + n;
  }
}
function questCount(q) {
  const book = questBook(q.cadence);
  const counts = q.cadence === "onboarding" ? hero.counters : book.counts;
  if (q.type === "winter_potion_craft")return Math.min(10,counts.winter_heal||0)+Math.min(10,counts.winter_revive||0);
  if (q.type === "daily_score")
    return serviceData.quests.reduce((s, v) => s + (v.cadence === "daily" && v.dailyPoints && (counts[v.type] || 0) >= v.target ? v.dailyPoints : 0), 0);
  if (q.type.endsWith("_complete_count"))
    return serviceData.quests.filter(v => v.cadence === q.cadence && v.id !== q.id &&
      (q.cadence === "onboarding" ? hero.claimed[v.id] : book.claims[v.id])).length;
  if (q.type === "level_10_job_badge") return Number(hero.level >= 10 && !!hero.gear.job_eq);
  if (q.type === "stream_bind_count") return Number(!!cloudIdentity?.streamLinked);
  return counts[q.type] || 0;
}
function watchQuest(q){
  hero.trackedQuest=hero.trackedQuest===q.id?null:q.id;
  save();syncHUD();
}
function serviceTabs(labels, ui, state, initial) {
  state.tab ??= initial;
  const bar=ui.add("div","",ui.body,"toolbar");
  for(const [key,label] of labels) {
    const b=ui.btn(label,()=>{state.tab=key;ui.showPanel();},bar);
    b.setAttribute("aria-pressed",String(state.tab===key));
  }
}
const journalTabs=[
  ["guild","職業","assets/items/67.webp","starter-village-fields.webp"],
  ["journey","旅程","assets/world/hud-map.webp","story/orchard.webp"],
  ["onboarding","新手","assets/world/hud-bag.webp","starter-village-fields.webp"],
  ["daily","每日","assets/world/hud-map.webp","grove-hd.webp"],
  ["gather","收集委託","assets/world/hud-bag.webp","village-room-quest.webp"],
  ["weekly","每週","assets/items/20.webp","plain-hd.webp"],
  ["season","賽季","assets/scenes/snow.png","village-district-garden.webp"],
  ["attendance","五日禮","assets/items/12.webp","village-room-quest.webp"],
  ["pass","通行證","assets/world/hud-stats.webp","starter-village-fields.webp"],
];
function journalImage(ui,parent,url,label=""){
  const img=ui.add("img","",parent);img.src=url;img.alt=label;return img;
}
function rewardStrip(ui,parent,reward){
  const strip=ui.add("div","",parent,"journal-rewards");
  function chip(src,amount,label){
    const chip=ui.add("span","",strip);
    if(src)journalImage(ui,chip,src,label);
    ui.add("small",amount,chip);chip.title=label;
  }
  if(reward.gold)chip("assets/items/12.webp",reward.gold.toLocaleString(),"金幣");
  if(reward.diamond)chip(null,reward.diamond+" 鑽","鑽石");
  if(reward.exp)chip(null,reward.exp+" EXP","經驗值");
  if(reward.points)chip(null,reward.points+" 積分","每日積分");
  for(const {itemId,qty,caption} of reward.items||[]){
    const item=catalog.items[itemId];
    if(item)chip(item.icon,caption?caption+" ×"+qty:item.icon?"×"+qty:item.name+" ×"+qty,item.name);
  }
}
function journalProgress(ui,parent,value,total){
  const row=ui.add("div","",parent,"journal-progress"),bar=ui.add("progress","",row);
  bar.max=Math.max(total,1);bar.value=value;bar.setAttribute("aria-label","進度");
  ui.add("small",value.toLocaleString()+" / "+total.toLocaleString(),row);
}
function renderJournal(ui,state){
  const {add,btn}=ui;
  state.tab??=nextRoad()?"journey":"daily";
  const book=add("div","",ui.body,"quest-book"),nav=add("nav","",book,"journal-nav");
  nav.setAttribute("aria-label","手冊分類");
  for(const [key,title,icon] of journalTabs){
    const tab=btn("",()=>{if(key==="gather")resetGather(state);state.tab=key;ui.showPanel();ui.body.querySelector('[data-tab="'+key+'"]').focus({preventScroll:true});},nav);
    tab.dataset.tab=key;tab.setAttribute("aria-pressed",String(key===state.tab));
    journalImage(ui,tab,icon);
    add("span",title,tab);
  }
  const page=add("div","",book,"journal-page");
  const [,title,,scene]=journalTabs.find(t=>t[0]===state.tab);
  const banner=add("div","",page,"journal-banner");
  banner.style.backgroundImage='linear-gradient(90deg,#102a2fee,transparent), url("assets/world/'+scene+'")';
  add("h3",({gather:"收集委託",attendance:"打卡與五日禮",pass:"星願初雪通行證"})[state.tab]||title+"任務",banner);
  const inside={...ui,body:page,add:(tag,text,parent=page,cls)=>add(tag,text,parent,cls),btn:(text,fn,parent=page,cls)=>btn(text,fn,parent,cls)};
  if(state.tab==="gather")return renderGather(inside,state);
  if(state.tab==="journey")return renderJourney(inside,state);
  if(state.tab==="guild")return renderGuildTrials(inside,state,false);
  if(state.tab==="pass"||state.tab==="attendance")return renderAccountRewards(inside,state.tab,state);
  renderQuestRows(inside,serviceData.quests.filter(q=>q.cadence===state.tab),state);
}
// Both NPC and journal use a fresh authenticated inventory after pending pickups.
async function freshStockView(){
  save();
  await flushCloud();
  if(viewPending)await viewPending;
  accountView=null;offers=null;viewError="";
  requestView(()=>{});
  await viewPending;
  if(!accountView)throw Error(viewError||"背包暫時無法讀取");
  return accountView;
}
function resetGather(state){
  state.gatherView=null;
  state.gatherError="";
}
function gatherInTown(){
  return ["town","garden","foundry"].includes(roomId) || (roomId.startsWith("house-") && !!townNpcs[roomId.slice(6)]);
}
function renderGather(ui,state){
  const {add,btn,body,showPanel}=ui;
  function refresh(){
    resetGather(state);
    if(state.tab==="gather")showPanel();
  }
  if(state.gatherError){
    btn(state.gatherError+" · 重試",refresh,body);
    return;
  }
  const key=JSON.stringify([serviceDate(),hero.level,roomId,Object.entries(hero.bag).filter(([id])=>catalog.items[id]?.type==="monster_material")]);
  if(state.gatherBusy || state.gatherPending || !state.gatherView || state.gatherKey!==key){
    add("p",state.gatherBusy?"同步中…":"確認委託中…",body,"summary");
    if(!state.gatherBusy && !state.gatherPending){
      state.gatherPending=true;
      freshStockView().then(view=>{
        if(!Array.isArray(view.gatherTasks)||!view.gatherRanks?.length)throw Error("委託暫時無法讀取");
        state.gatherView=view;state.gatherKey=key;
      }).catch(e=>{state.gatherError=e.message;}).finally(()=>{
        state.gatherPending=false;
        if(state.tab==="gather")showPanel();
      });
    }
    return;
  }
  const view=state.gatherView, ranks=view.gatherRanks;
  const recommended=ranks.filter(r=>r.minLevel<=hero.level && r.remaining && !["S","A"].includes(r.rank)).at(-1);
  const chosen=ranks.find(r=>r.rank===state.gatherRank) || recommended || ranks.find(r=>r.remaining && r.minLevel<=hero.level) || ranks[0];
  state.gatherRank=chosen.rank;
  const bar=add("nav","",body,"gather-ranks");
  bar.setAttribute("aria-label","委託等級與今日剩餘次數");
  for(const r of ranks){
    const b=btn("",()=>{state.gatherRank=r.rank;showPanel();},bar);
    b.setAttribute("aria-pressed",String(r===chosen));b.dataset.rank=r.rank;
    add("b",r.rank,b);
    add("small",hero.level<r.minLevel?"Lv."+r.minLevel:!r.limit?"特別":r.remaining?r.remaining+" / "+r.limit:"完成",b);
    b.disabled=hero.level<r.minLevel;
    b.title=r.rank+" 級　"+(b.disabled?"Lv."+r.minLevel+" 開放":"今日剩餘 "+r.remaining+" 次");
  }
  const line=add("div","",body,"market-summary");
  const names={D:"新手補給",C:"一般收集",B:"進階收集",A:"BOSS 素材",S:"製作人特別委託"};
  add("b",names[chosen.rank]+(chosen.limit?"　今日剩 "+chosen.remaining+" 次":""),line);
  btn("更新行情",refresh,line);
  async function perform(op,payload,success){
    if(state.gatherBusy)return;
    state.gatherBusy=true;
    try{success(await accountAction(op,payload));}
    catch(e){notice(e.message);}
    finally{
      accountView=null;offers=null;viewError="";
      state.gatherBusy=false;refresh();
    }
  }
  if(chosen.rank==="S"&&!chosen.limit && view.canPublishGather){
    return drawSpecialGather(ui,state,view.gatherDay,perform);
  }
  const entries=view.gatherTasks.filter(q=>q.rank===chosen.rank).map(q=>{
    const item=catalog.items[q.item],stock=Math.min(q.stock,hero.bag[q.item]||0);
    return {...q,quote:q.id,id:q.code,stock,icon:item?.icon,status:stock>=q.qty?"可交付":stock+" / "+q.qty};
  });
  serviceDesk(ui,state,"gather-"+chosen.rank,entries,(page,q)=>{
    const item=catalog.items[q.item],local=q.kind==="town";
    add("small",local?"新手村交付":"一般交付",page);
    add("strong",q.title,page);
    add("div","來源　"+q.monster,page,"trial-region");
    add("b",(item?.name||q.item)+" ×"+q.qty,page);
    journalProgress(ui,page,q.stock,q.qty);
    const prizes=add("div","",page,"quest-prizes");
    const price=add("div","",prizes,"gather-price");
    add("b","實收",price);
    add("span","行情 "+q.rate+"%",price);
    rewardStrip(ui,prizes,{gold:q.gold,items:[{itemId:potionId,qty:q.hp,caption:"HP"},{itemId:manaPotionId,qty:q.mp,caption:"MP"}].filter(i=>i.qty)});
    const demand=add("small","原價 "+q.baseGold.toLocaleString()+" 金 · 全服已交 "+q.supplied+" 次",prizes,"gather-demand");
    demand.title="同一委託全服每交 5 次，金幣減少原價的 10%，最低 60%。每日台灣時間 0 點重算。";
    const canDeliver=()=>!cloudExpedition&&!!item&&!state.gatherBusy&&!hero.downed&&q.stock>=q.qty&&(hero.bag[q.item]||0)>=q.qty&&(!local||gatherInTown());
    const label=cloudExpedition?"請先結算":hero.downed?"請先復活":local&&!gatherInTown()?"請先回城":q.stock<q.qty?"素材不足":"交付並領取";
    const submit=btn(label,async()=>{
      if(!submit.isConnected || !canDeliver())return;
      const rewards=[q.gold.toLocaleString()+" 金",q.hp&&"回復藥水 ×"+q.hp,q.mp&&"魔力藥水 ×"+q.mp].filter(Boolean);
      if(!confirm("交付「"+item.name+"」×"+q.qty+"，領取 "+rewards.join("、")+"？"))return;
      submit.disabled=true;
      await perform("gatherTurnIn",{id:q.quote},result=>{
        rewards[0]="+"+result.soldGold.toLocaleString()+" 金";
        notice(q.title+"　"+rewards.join("　"));
      });
    },add("div","",page,"quest-actions"));
    submit.disabled=!canDeliver();
  },!chosen.limit?"今天尚未頒布特別委託":!chosen.remaining?"今天的 "+chosen.rank+" 級委託已完成":"目前沒有收集委託");
}
function drawSpecialGather(ui,state,day,perform){
  const {add,btn,body}=ui;
  if(cloudExpedition || !gatherInTown())return add("p","回城後可頒布今日委託",body);
  if(state.specialDraft?.day!==day)state.specialDraft={day,title:"",qty:1,gold:null,limit:1};
  const draft=state.specialDraft,form=add("form","",body,"gather-form");
  const fields=add("div","",form,"market-fields");
  function field(key,label,max){
    const el=add(key==="item"?"select":"input","",add("label",label,fields));
    el.name=key;el.required=true;
    if(key==="item"){
      for(const m of Object.values(FieldLoot.materials)){
        add("option",m.name+" · "+m.monster,el).value=m.id;
      }
      draft.item??=el.value;
    }else if(key==="title")el.maxLength=18;
    else {el.type="number";el.min=1;el.max=max;el.step=1;}
    el.value=draft[key];
    el.oninput=()=>{draft[key]=el.type==="number"?el.valueAsNumber:el.value;};
    return el;
  }
  const title=field("title","委託名稱"),item=field("item","收集素材");
  const qty=field("qty","每次交付數量",99),gold=field("gold","基礎金幣",1000000);
  field("limit","每帳號次數",10);
  const preview=journalImage(ui,fields,FieldLoot.materials[item.value].icon);
  const ceiling=add("span","",gold.parentElement);
  function updateLimit(){
    draft.item=item.value;
    preview.src=FieldLoot.materials[item.value].icon;
    if(!qty.validity.valid)return;
    const max=FieldLoot.gatherCap(item.value,qty.valueAsNumber);
    if(draft.gold==null || draft.gold===Number(gold.max) || draft.gold>max){
      draft.gold=max;gold.value=max;
    }
    gold.max=max;
    ceiling.textContent="（上限 "+max.toLocaleString()+"）";
  }
  item.onchange=updateLimit;
  qty.addEventListener("input",updateLimit);
  gold.before(ceiling);updateLimit();
  add("small","每日限頒布一張，台灣時間午夜結束。",form);
  const publish=btn("頒布 S 級委託",()=>{},form);publish.type="submit";
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!title.value.trim()||state.gatherBusy||!form.isConnected)return;
    if(!confirm("頒布「"+draft.title+"」給所有玩家？\n"+FieldLoot.materials[draft.item].name+" ×"+draft.qty+"　原價 "+draft.gold+" 金，每帳號 "+draft.limit+" 次。\n今日無法再次頒布。"))return;
    publish.disabled=true;
    await perform("gatherPublish",{...draft,title:title.value.trim()},()=>{state.specialDraft=null;notice("已頒布 S 級委託");});
  };
}
function questArt(q){
  if(q.type==="christmas_boss_clear")return bossArt(challengeMaps[0]);
  if(q.type==="daily_score")return "assets/items/17.webp";
  if(q.type.includes("potion"))return "assets/items/121.webp";
  if(q.type.includes("block"))return "assets/items/34.webp";
  if(q.type.includes("equip"))return "assets/world/hud-gear.webp";
  if(q.type.includes("enhance"))return "assets/items/16.webp";
  const skills={damage_total:"swordsman_armor_rend",combo_count:"rogue_backstab",stun_count:"swordsman_shield_bash",dodge_count:"rogue_smoke_bomb",
    battle_win:"warrior_berserk",level_10_job_badge:"job_warrior_v1",death_count:"warrior_death_will"};
  if(skills[q.type])return "assets/skill-icons/"+skills[q.type]+".webp";
  if(q.type==="battle_count")return "assets/items/67.webp";
  return "assets/world/hud-map.webp";
}
const questObjectives={
  battle_count:"出戰次數",battle_win:"擊倒怪物",equip_count:"穿戴裝備",enhance_count:"強化裝備",damage_total:"累計傷害",
  combo_count:"觸發連擊",stun_count:"擊暈敵人",dodge_count:"成功迴避",block_count:"成功格擋",death_count:"角色倒下",
  stream_bind_count:"完成直播綁定",checkin_count:"完成打卡",level_10_job_badge:"達 Lv.10 並選定職業",
  onboarding_complete_count:"領取其他新手任務獎勵",daily_score:"累積每日積分",weekly_complete_count:"領取其他每週任務獎勵",
  christmas_boss_clear:"聖誕世界王開放後討伐",winter_potion_craft:"製作冬季治療、復活藥水各 10 瓶",
};
function questEntry(q){
  const book=questBook(q.cadence);
  const target=q.type==="onboarding_complete_count"?serviceData.quests.filter(v=>v.cadence==="onboarding"&&v.id!==q.id).length:q.target;
  const progress=Math.min(target,questCount(q));
  const claimed=(q.cadence==="onboarding"?hero.claimed:book.claims)[q.id];
  const locked=hero.level<(q.unlockLevel||0);
  const ready=!claimed && !q.dailyPoints && !locked && progress>=target;
  const status=claimed?"已領取":locked?"Lv."+q.unlockLevel:ready?(cloudExpedition?"回城領取":"可領取"):q.dailyPoints&&progress>=target?"已計分":hero.trackedQuest===q.id?"追蹤中":"進行中";
  return {q,claimed,ready,progress,target,status};
}
function renderQuestRows(ui,quests,state,report=false){
  const {body,add,btn,showPanel}=ui;
  const entries=quests.map(questEntry).filter(e=>!report||e.ready);
  if(!entries.length)return add("p","目前沒有可回報的任務。",body,"trial-empty");
  const choices=state.quests??={};
  const entry=entries.find(e=>e.q.id===choices[state.tab]) || entries.find(e=>e.ready) ||
    entries.find(e=>e.q.id===hero.trackedQuest) || entries.find(e=>!e.claimed) || entries[0];
  choices[state.tab]=entry.q.id;
  const desk=add("section","",body,"trial-desk quest-desk"),left=add("div","",desk,"quest-options");
  const grid=add("div","",left,"trial-grid");
  const size=9,page=Math.floor(entries.indexOf(entry)/size),pages=Math.ceil(entries.length/size);
  function select(e){
    choices[state.tab]=e.q.id;
    showPanel();
    body.querySelector('.quest-desk [aria-pressed="true"]')?.focus({preventScroll:true});
  }
  for(const e of entries.slice(page*size,page*size+size)){
    const tile=btn("",()=>select(e),grid);
    tile.dataset.status=e.status;
    tile.setAttribute("aria-pressed",String(e===entry));
    tile.title=e.q.title;
    journalImage(ui,tile,questArt(e.q));
    add("strong",e.q.title,tile);add("small",e.status,tile);
  }
  if(pages>1){
    const bar=add("div","",left,"quest-pages");
    btn("上一頁",()=>select(entries[(page-1)*size]),bar).disabled=page===0;
    add("b",(page+1)+" / "+pages,bar);
    btn("下一頁",()=>select(entries[(page+1)*size]),bar).disabled=page===pages-1;
  }
  const {q,progress,target,ready,claimed,status}=entry;
  const info=add("article","",desk,"trial-detail");
  add("small",({daily:"每日",weekly:"每週",season:"賽季",onboarding:"新手"})[q.cadence]+"任務 · "+status,info);
  add("strong",q.title,info);
  add("div",questObjectives[q.type]||q.title,info,"trial-region");
  journalProgress(ui,info,progress,target);
  if(q.type==="winter_potion_craft"){
    const c=questBook(q.cadence).counts;
    add("small","治療 "+Math.min(10,c.winter_heal||0)+" / 10　復活 "+Math.min(10,c.winter_revive||0)+" / 10",info);
  }
  const rewards=add("div","",info,"quest-prizes");
  add("b","任務獎勵",rewards);
  rewardStrip(ui,rewards,{gold:q.rewardGold,diamond:q.rewardDiamond,exp:q.rewardExp,points:q.dailyPoints,
    items:[...(q.rewardItemId?[{itemId:q.rewardItemId,qty:1}]:[]),...(q.rewardItems||[])]});
  const controls=add("div","",info,"quest-actions");
  if(!report && !claimed)btn(hero.trackedQuest===q.id?"取消追蹤":"追蹤",()=>{watchQuest(q);showPanel();},controls);
  const action=btn(claimed?"已領取":ready&&cloudExpedition?"回城領取":q.dailyPoints?(progress===target?"已計分":"累積中"):report?"回報任務":"領取",()=>{
    action.disabled=true;
    runService(ui,"quest",{id:q.id},"已領取 "+q.title);
  },controls);
  action.disabled=!ready||!!cloudExpedition;
}
function isWorkshopGear(id) {
  const i=catalog.items[id];
  return !!i && !FieldLoot.retiredWeapon(id,i) && i.type==="equipment" && !i.cardOf && ["weapon",...autoEquipSlots].includes(i.slot);
}
function ownedGear(id,slot) {return slot ? hero.gear[slot]===id : hero.bag[id]>0;}
function alterGear(id,slot,changes) {
  if (!isWorkshopGear(id)||!ownedGear(id,slot))return null;
  let key;
  if(changes.locked===true)key=variantOf(id,{locked:true,unlockedId:id});
  else if(changes.locked===false && hero.variants[id]?.unlockedId){
    key=hero.variants[id].unlockedId;
    if(key!==hero.variants[id].baseId && !hero.variants[key]){
      const {locked,unlockedId,...original}=hero.variants[id];hero.variants[key]=original;materialize(key,original);
    }
  }else key=variantOf(id,{...changes,...(catalog.items[id].locked?{unlockedId:null}:{})});
  if(slot)hero.gear[slot]=key;
  else {put(id,-1);put(key);}
  for(const preset of Object.values(hero.presets||{}))
    for(const s of Object.keys(preset))if(preset[s]===id && !hero.bag[id] && !Object.values(hero.gear).includes(id))preset[s]=key;
  save();syncHUD();return key;
}
function workshopSockets(item) {
  const elements=rules.resolveElementsMap(item);
  const total=Object.values(elements).reduce((s,n)=>s+n,0);
  const capacity=({D:1,C:2,B:3,A:4,S:5})[item.tier]||0;
  return {elements,total,capacity};
}
function renderWorkshop(ui,state) {
  const {btn,body,showPanel,add}=ui;
  const target=state.target;
  if(!target || !ownedGear(target.id,target.slot)) {
    state.target=null;
    state.confirm=null;
    const entries=[];
    for(const [slot,id] of [...Object.entries(hero.gear),...Object.keys(hero.bag).map(id=>[null,id])]){
      if(!isWorkshopGear(id))continue;
      const i=catalog.items[id];
      entries.push({id:(slot||"bag")+"/"+id,itemId:id,slot,title:i.name,icon:i.icon,
        status:slot?slots[slot]:"背包 ×"+hero.bag[id]});
    }
    return serviceDesk(ui,state,"workshop",entries,(page,entry)=>{
      const {itemId:id,slot}=entry, i=catalog.items[id];
      const {total,capacity}=workshopSockets(i);
      add("small",entry.status+" · "+i.tier+" 階",page);
      add("strong",i.name+(i.enhance?" +"+i.enhance:""),page);
      add("div","鑲嵌 "+total+" / "+capacity+"　拆除 "+(i.elementRemovals||0)+" / 3",page,"trial-region");
      const stats=itemFactGroups(id,true)["能力與詞條"];
      if(stats.length)displayFacts(add("div","",page,"merchant-facts"),stats);
      btn("選擇加工方式",()=>{
        state.target={slot,id};
        showPanel();
      },page,"merchant-action");
    },"沒有可加工的裝備");
  }
  const {id,slot}=target,i=catalog.items[id];
  const {elements:els,total,capacity}=workshopSockets(i);
  const bar=add("div","",body,"workshop-target");
  btn("‹ 換裝備",()=>{state.target=null;state.confirm=null;showPanel();},bar);
  journalImage(ui,bar,i.icon);
  add("b",i.name+(i.enhance?" +"+i.enhance:""),bar);
  add("span","鑲嵌 "+total+" / "+capacity,bar);
  function operate(key,fn) {
    if(!ownedGear(id,slot))return showPanel("裝備已變更");
    if(state.confirm!==id+key){state.confirm=id+key;return showPanel();}
    state.confirm=null;fn();save();syncHUD();
  }
  function result(changes,msg){
    if(changes)state.target={id:alterGear(id,slot,changes),slot};
    showPanel(msg);
  }
  const choices=[];
  for(const [el,label] of Object.entries(rules.ELEMENT_LABELS)){
    const level=els[el]||0,cost=serviceData.socket[level],stone="element-stone-"+el;
    if(total<capacity && cost)choices.push({
      id:"in"+el,title:label+"屬性石",icon:catalog.items[stone]?.icon,status:"鑲嵌",
      description:label+"屬性 Lv."+level+" → Lv."+(level+1),rate:cost.success,
      material:stone,qty:cost.stones,fee:cost.gold,
      apply(){
        if((hero.bag[stone]||0)<cost.stones||hero.gold<cost.gold)return;
        put(stone,-cost.stones);hero.gold-=cost.gold;
        const ok=Math.random()*100<cost.success;
        result(ok?{elements:{...els,[el]:level+1}}:null,ok?"鑲嵌成功":"鑲嵌失敗");
      }
    });
    if(level && (i.elementRemovals||0)<3){
      const gold=serviceData.socket[Math.min(level,4)].gold*3,rate=serviceData.remove[total];
      choices.push({
        id:"out"+el,title:label+" Lv."+level,status:"拆除",icon:catalog.items[stone]?.icon,
        description:label+"屬性 Lv."+level+" → Lv."+(level-1),rate,fee:gold,
        apply(){
          if(hero.gold<gold)return;
          hero.gold-=gold;const ok=Math.random()*100<rate;
          result(ok?{elements:{...els,[el]:level-1},elementRemovals:(i.elementRemovals||0)+1}:null,ok?"已拆除一顆":"拆除失敗");
        }
      });
    }
  }
  const potion="enchant_reroll_potion";
  if(capacity && !rules.isBoundItemId(i.baseId||id))choices.push({
    id:"reroll",title:"附魔重骰",status:"重骰",icon:catalog.items[potion]?.icon,
    description:"重新產生全部附魔詞條",material:potion,qty:1,fee:0,
    apply(){
      if(!hero.bag[potion])return;
      put(potion,-1);result({enchantments:rules.rollEnchantments(i.tier,townData.enchant)},"已重骰詞條");
    }
  });
  return serviceDesk(ui,state,"workshop-actions",choices,(page,choice)=>{
    if(state.confirm!==id+choice.id)state.confirm=null;
    add("small",i.name+" · "+i.tier+" 階",page);
    add("strong",choice.title,page);
    add("div",choice.description,page,"trial-region");
    if(choice.rate!=null)add("b","成功率 "+choice.rate+"%",page);
    if(choice.status==="拆除")add("span","已拆除 "+(i.elementRemovals||0)+" / 3 次",page);
    if(choice.id==="reroll"){
      const attrs=(i.enchantments||[]).map(enchantFact);
      if(attrs.length)displayFacts(add("div","",page,"merchant-facts"),attrs);
    }
    const have=hero.bag[choice.material]||0;
    if(choice.material){
      const row=add("div","",page,"merchant-cost");
      journalImage(ui,row,choice.icon);
      add("span",catalog.items[choice.material].name,row);
      add("b",have+" / "+choice.qty,row).classList.toggle("short",have<choice.qty);
    }
    const title=(state.confirm?"確認":"")+choice.status+(choice.fee?" · "+choice.fee.toLocaleString()+" 金":"");
    const submit=btn(title,()=>operate(choice.id,choice.apply),page,"merchant-action");
    submit.disabled=hero.gold<choice.fee || (!!choice.material && have<choice.qty);
    submit.classList.toggle("confirming",!!state.confirm);
  },"此裝備沒有可用的加工方式");
}
function renderPresets(ui,state) {
  const {add,btn,showPanel}=ui,presets=hero.presets??={};
  const cap=({SS:7,S:7,A:7,B:5,C:3})[cloudIdentity?.tier]||1;
  const entries=Array.from({length:cap},(_,idx)=>{
    const n=idx+1,target=presets[n]?{...presets[n]}:null;
    if(target){
      if(hero.gear.job_eq)target.job_eq=hero.gear.job_eq;
      else delete target.job_eq;
    }
    return {id:String(n),title:"方案 "+n,icon:catalog.items[target?.weapon]?.icon||"assets/world/hud-gear.webp",
      status:target?"已儲存":"空白",target,n};
  });
  return serviceDesk(ui,state,"presets",entries,(page,{target,n,title})=>{
    add("strong",title,page);
    if(target){
      const grid=add("div","",page,"preset-gear");
      for(const [slot,id] of Object.entries(target)){
        const i=catalog.items[id];
        if(!i)continue;
        const name=slots[slot]+" · "+i.name;
        journalImage(ui,grid,i.icon||"assets/world/hud-gear.webp",name).title=name;
      }
    }else add("small","尚未儲存裝備",page);
    const actions=add("div","",page,"quest-actions");
    btn("儲存",()=>{presets[n]={...hero.gear};save();showPanel("已儲存方案 "+n);},actions);
    const b=btn("套用",()=>{
      if(!target)return;
      const stock={...hero.bag};for(const id of Object.values(hero.gear))stock[id]=(stock[id]||0)+1;
      for(const id of Object.values(target))if(!stock[id]--)return showPanel("方案裝備已不在身上或背包");
      hero.bag=Object.fromEntries(Object.entries(stock).filter(([,v])=>v>0));
      hero.gear={...target};hero.hp=Math.min(hero.hp,stats().hp);save();syncHUD();showPanel("已套用方案 "+n);
    },actions);b.disabled=!target;
  },"沒有可用的裝備方案",{pageSize:4});
}
let accountView=null,offers=null,viewPending=null,viewError="";
function requestView(render,shop=false) {
  if(viewPending)return;
  viewPending=cloudRpc({op:shop?"shopList":"view"}).then(v=>{
    accountView=v;if(v.offers)offers=v.offers;viewError="";
  }).catch(e=>{viewError=e.message;}).finally(()=>{viewPending=null;render();});
}
function withAccount(ui,shop=false) {
  if(accountView && (!shop||offers))return true;
  if(viewError)ui.btn(viewError+" · 重試",()=>{viewError="";requestView(ui.showPanel,shop);});
  else {ui.add("p","讀取中…");requestView(ui.showPanel,shop);}
  return false;
}
async function runService(ui,op,params,message){
  try {const result=await accountAction(op,params);
    if(typeof message==="function")message=message(result);
    else if(result.mult===2)message="大成功 · "+message;
    accountView=null;offers=null;viewError="";
    await cloudRpc({op:"shopList"}).then(v=>{accountView=v;offers=v.offers;}).catch(()=>{});
    ui.showPanel(message);notice(message);
  }catch(e){ui.showPanel(e.message);notice(e.message);}
}
function rewardText(r){
  return [r.gold&&r.gold.toLocaleString()+" 金",r.diamond&&r.diamond+" 鑽",
    ...(r.items||[]).map(x=>(catalog.items[x.itemId]?.name||x.itemId)+" ×"+x.qty)].filter(Boolean).join("、");
}
// Account rewards and trading are rendered by market.js.
for (const offer of serviceData.shop) {
  if (offer.currency==="gold" && !offer.allowedTiers?.length && offer.price>0 && offer.price<1000000) catalog.shop[offer.itemLibraryId]=offer.price;
}


function villageSells(vendor,id){
  const item=catalog.items[id];
  if(!item || FieldLoot.retiredWeapon(id,item) || !Number.isFinite(catalog.shop[id]))return false;
  if(vendor==="smith")return item.type==="equipment" && item.tier==="D" && !item.cardOf;
  return vendor==="shop" && (id===arrowId || potionResource(id) || Object.values(rescueItems).includes(id) || item.name.endsWith("藥水"));
}
function guildCollectibles(ui,state){
  if(!withAccount(ui,true))return;
  const {add,btn}=ui,entries=[];
  for(const offer of serviceData.shop){
    const item=catalog.items[offer.itemLibraryId];
    if(!item || itemGroup(offer.itemLibraryId,item)!=="collection")continue;
    entries.push({id:offer.id,title:offer.name.replace(/^【圖片】|[-－]收藏用$/g,""),icon:item.icon,
      status:offer.price.toLocaleString()+(offer.currency==="gold"?" 金":" 鑽"),offer,item});
  }
  return serviceDesk(ui,state,"collectibles",entries,(page,{offer,item,status,title})=>{
    const gold=offer.currency==="gold",unit=gold?"金":"鑽";
    const funds=gold?hero.gold:accountView.diamonds;
    const eligible=room.facility==="quest" && offers.includes(offer.id) && (!cloudIdentity.guest || gold);
    add("small","持有 "+funds.toLocaleString()+" "+unit,page);
    add("strong",title,page);
    if(item.icon)journalImage(ui,page,item.icon,title).className="merchant-preview";
    if(item.description)add("div",item.description,page,"merchant-facts");
    const buy=btn(eligible?"購買 · "+status:"目前無法購買",()=>{
      if(room.facility==="quest" && confirm("購買「"+offer.name+"」？"))runService(ui,"shop",{id:offer.id},"已取得 "+offer.name);
    },page,"merchant-action");
    buy.disabled=!eligible || funds<offer.price;
  },"目前沒有收藏品");
}

// Basic, unenchanted alternatives for a new job. These are local shop purchases,
// not server-minted auction stock. Keep the original RPG price list untouched.
for(const [id,item] of Object.entries(catalog.items)){
  if(item.tier!=="D" || item.type!=="equipment" || item.cardOf)continue;
  if(item.slot==="weapon" && item.name.startsWith("木製"))catalog.shop[id]=600;
  if(["木盾","布衣","布帽","布鞋","布披風"].includes(item.name))catalog.shop[id]=300;
}
function renderForge(ui,state){
  const {body,add,btn,showPanel}=ui;
  const active=catalog.items[hero.gear.weapon];
  state.forgeTier??=active?.tier==="C"||active?.tier==="B"?"B":"C";
  const tabs=add("div","",body,"toolbar");
  for(const [k,name] of [["C","C 階 · 鐵製"],["B","B 階 · 鋼製"]]){
    const t=btn(name,()=>{state.forgeTier=k;showPanel()},tabs);
    t.setAttribute("aria-pressed",String(state.forgeTier===k));
  }
  const recipes=smithRecipes.filter(r=>catalog.items[r.outputs[0].itemId].tier===state.forgeTier);
  const entries=recipes.map(recipe=>{
    const itemId=recipe.outputs[0].itemId,item=catalog.items[itemId];
    const enough=()=>hero.gold>=recipe.goldCost && recipe.inputs.every(x=>(hero.bag[x.itemId]||0)>=x.quantity);
    return {id:item.weapon,title:passiveWeaponNames[item.weapon]||item.name,icon:item.icon,
      status:enough()?"可訂製":recipe.goldCost.toLocaleString()+" 金",recipe,itemId,item,enough};
  });
  const wrap=serviceDesk(ui,state,"forge",entries,(detail,{itemId,item,recipe,enough})=>{
    add("small",item.tier+" 階 · "+(item.hand2?"雙手":"單手"),detail);
    add("strong",item.name,detail);
    add("div",Object.entries(item.stats).filter(([,n])=>n).map(([k,n])=>statNames[k]+" +"+n).join(" · "),detail,"trial-region");
    const sources=smithLoot.filter(x=>x.item===itemId);
    add("small","也可掉落　"+sources.map(x=>catalog.monsters[x.monster].name+" "+x.rate+"%").join("／"),detail);
    for(const x of recipe.inputs){
      const row=add("div","",detail,"forge-cost"),mat=catalog.items[x.itemId],qty=hero.bag[x.itemId]||0;
      const icon=add("img","",row);icon.src=mat.icon;icon.alt="";
      const note=add("div","",row);add("b",mat.name,note);
      const source={"element-stone-water":"大史(B) 必掉","element-stone-moon":"米拉桑(B) 必掉",
        [rules.ENHANCE_GEMS.D]:"新手村外的草叢 · 分解",
        [rules.ENHANCE_GEMS.C]:"起始的草原、陽光草原 · 分解",
        [rules.ENHANCE_GEMS.B]:"古城 · 鍊金工房升階"}[x.itemId];
      add("small",source,note);
      add("b",qty+" / "+x.quantity,row).classList.toggle("short",qty<x.quantity);
    }
    const here=()=>room.facility==="smith" && !hero.downed;
    const make=btn(here()?"訂製 · "+recipe.goldCost.toLocaleString()+" 金":"請到鐵匠鋪訂製",()=>{
      if(!here()||!enough()||accountBusy||state.forgeBusy)return;
      state.forgeBusy=true;make.disabled=true;
      runService({showPanel(message){
        state.forgeBusy=false;
        if(state.tab==="訂製")showPanel(message);
      }},"craft",{id:recipe.id},"已製作 "+item.name);
    },detail);
    make.disabled=!here() || !enough() || !!state.forgeBusy;
  },"目前沒有配方",{selectedId:active?.weapon||"sword_1h"});
  wrap.classList.add("forge-desk");
}

function bagUsed(){return StoryStorage.used(hero,catalog.items);}
function bagLimit(){return packState?.limit??StoryStorage.base(cloudIdentity?.tier);}
function packFull(){return bagUsed()>=bagLimit();}
function vaultInTown(){return gatherInTown()&&!hero.downed&&!cloudExpedition&&!guildTrialActive();}
function renderVault({body,add,btn,showPanel,drawItemCell},state){
  if(!vaultInTown())return add("p","回城後可使用共用倉庫。");
  const current=()=>body.isConnected&&gameWindows.get("vault")?.body===body;
  if(!state.vault){
    if(state.error){
      add("p",state.error);
      return btn("重新讀取",()=>{state.error="";showPanel();});
    }
    add("p","正在開啟倉庫…");
    if(state.loading)return;
    state.loading=true;
    (async()=>{
      try{
        save();await flushCloud();
        const result=await cloudRpc({op:"vaultView"});
        if(!current())return;
        state.vault=result;packState=result.pack;
        gameWindows.get("bag")?.refresh();
      }catch(e){state.error=e.message;}
      finally{state.loading=false;if(current())showPanel();}
    })();
    return;
  }
  const v=state.vault,pack=v.pack;
  const names={general:"一般倉",card:"卡片倉",gem:"寶石倉",rare:"稀有素材倉"};
  const tips={general:"帳號內所有角色共用，裝備每件一格，同款堆疊一格",card:"怪物卡",gem:"強化石、屬性石與貴金屬",rare:"怪物掉落的稀有素材"};
  const section=state.section??="general",general=section==="general",locked=!general&&!pack.member;
  const header=add("div","",body,"vault-tabs");
  for(const [key,name] of Object.entries(names)){
    const active=key===section;
    const tab=btn(name+(key!=="general"?(pack.member?" ∞":" · 鯉民"):""),()=>{
      state.section=key;state.selection=null;state.top={};showPanel();
    },header);
    tab.dataset.vaultTab=key;
    tab.title=tips[key];tab.setAttribute("aria-pressed",String(active));
  }
  const grids=add("div","",body,"vault-grids");
  const tabs=add("div","",body,"vault-order");
  const footer=add("div","",body,"vault-foot");
  const count=bagUsed();
  const gems=Object.values(rules.ENHANCE_GEMS);
  const stacks=pack.member?StoryStorage.specialStacks(hero,catalog.items,gems):[];
  const auto=btn("一鍵存入",()=>submit("vaultMove",{direction:"auto"},"已存入專倉 · 空出 "+stacks.length+" 格"),header,"vault-auto");
  auto.disabled=!stacks.length;
  auto.title=!pack.member?"鯉民以上可使用":!stacks.length?"沒有可存入專倉的物品":
    "將背包中的卡片、寶石、貴金屬與稀有素材分別存入專倉，空出 "+stacks.length+" 格";
  const selected=state.selection;
  let found=false;
  async function submit(op,params,text){
    if(state.busy||!current()||!vaultInTown())return;
    state.busy=true;body.inert=true;hideInspection();
    if(params.direction==="auto")auto.textContent="存入中…";
    try{
      const result=await accountAction(op,params);
      state.vault=result.vault;state.selection=null;
      notice(text);gameWindows.get("bag")?.refresh();
    }catch(e){state.vault=null;notice(e.message);}
    finally{state.busy=false;body.inert=false;if(current())showPanel();}
  }
  const top=state.top??={};
  function pane(inBag,title,rows){
    const side=inBag?"in":"out",panel=add("section","",grids);
    const heading=add("strong",title,panel);
    heading.classList.toggle("full",inBag?count>=pack.limit:general&&v.used>=StoryStorage.general);
    const grid=add("div","",panel,"vault-grid");
    grid.dataset.side=side;
    for(const {item:id,qty,variant} of rows){
      const base=variant?.baseId||id,item=catalog.items[base];
      if(!item||!StoryStorage.units(item,qty)||variant?.locked||item.locked||item.effect?.type==="grant_diamond")continue;
      if(inBag&&!general&&StoryStorage.category(base,item,gems)!==section)continue;
      const key=side+"/"+id,active=selected===key;
      const cell=btn("",()=>{
        state.selection=key;top[side]=grid.scrollTop;
        showPanel();
      },grid,"slot");
      cell.setAttribute("aria-pressed",String(active));
      cell.setAttribute("aria-label",item.name+" ×"+qty);
      cell.dataset.stock=id;
      const shown=inBag||!variant?id:"vault/"+id;
      if(shown!==id)materialize(shown,variant);
      drawItemCell(cell,shown);
      if(qty>1)add("b","×"+qty,cell,"qty");
      if(item.type==="equipment")attachInspection(cell,()=>showInspection(cell,shown,null,undefined,inBag?"背包":"共用倉庫"));
      else cell.title=item.name+" ×"+qty;
      if(!active)continue;
      found=true;
      add("strong",item.name,tabs);
      const space=inBag?StoryStorage.general-v.used:pack.limit-count;
      const existing=inBag?v.rows.find(r=>r.section===section&&r.item===id)?.qty:hero.bag[id];
      const max=StoryStorage.units(item,2)===2?Math.max(0,Math.min(qty,space)):space>0||existing?qty:0;
      const amount=add("input","",tabs);
      amount.type="number";amount.min="1";amount.max=String(max);amount.step="1";amount.value="1";
      amount.setAttribute("aria-label","存取數量");
      btn("最大",()=>{amount.value=String(max);check();},tabs).disabled=!max;
      const label=inBag?"存入":"取出";
      const action=btn(!max?(inBag?"倉庫已滿":"背包已滿"):label,()=>{
        if(!amount.reportValidity())return;
        submit("vaultMove",{section,item:id,qty:amount.valueAsNumber,direction:side},label+" "+item.name+" ×"+amount.value);
      },tabs,"vault-confirm");
      amount.required=true;
      function check(){action.disabled=!max||(locked&&inBag)||!amount.validity.valid;}
      check();amount.oninput=check;
    }
    if(!grid.childElementCount)add("small",inBag?"沒有可存入的物品":"尚未存放",grid);
    grid.scrollTop=top[side]||0;grid.onscroll=()=>{top[side]=grid.scrollTop;};
  }
  pane(true,"背包　"+count+" / "+pack.limit,Object.entries(hero.bag).map(([item,qty])=>({item,qty,variant:hero.variants[item]})));
  pane(false,names[section]+"　"+(general?v.used+" / "+StoryStorage.general:locked?"僅可取回":"∞"),v.rows.filter(r=>r.section===section));
  if(!found)add("small",locked?"鯉民以上可存入，已存物品可取回":tips[section],tabs);
  const extra=Math.min(StoryStorage.step,StoryStorage.max-pack.limit);
  const meta=add("span","背包 "+pack.base+" ＋ 永久 "+pack.bonus+" ＋ 賽季 "+pack.season,footer);
  meta.title="上限 2,000 格。裝備逐件計，素材、卡片、寶石與藥水同款一疊一格。";
  add("b",v.diamonds+" 鑽",footer);
  const buy=btn(extra?"1 鑽 · 背包 +"+extra:"背包已達上限",()=>{
    if(confirm("花費 1 鑽永久擴充「"+hero.name+"」的背包？\n"+pack.limit+" → "+(pack.limit+extra)+" 格"))
      submit("expandPack",{expectedLimit:pack.limit},"背包已永久擴充");
  },footer);
  buy.disabled=!extra||v.diamonds<1;
}
