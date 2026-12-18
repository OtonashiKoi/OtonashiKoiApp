// Only crossing the last tutorial gate starts this tour. Loading a character
// already in town, changing streets and settling an expedition never start it.
const villageTour = (() => {
  const seen = new Set();
  let hint, observer, dialog;
  const world = name => "assets/world/"+name+".webp";
  const house = id => villageArt("house",id);
  function node(tag,parent,text,cls) {
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    parent.append(el);
    return el;
  }
  function art(parent,src,cls) {
    const image=node("img",parent,"",cls);
    image.alt="";image.src=src;
    return image;
  }
  function button(parent,text,click,cls) {
    const b=node("button",parent,text,cls);
    b.type="button";b.onclick=click;
    return b;
  }
  function hideHint() {
    observer?.disconnect();
    observer=null;
    if(!hint)return;
    const opener=document.getElementById("expedition-open");
    opener.classList.remove("vg-target");
    opener.removeAttribute("aria-describedby");
    hint.remove();hint=null;
  }
  function close() {
    if(!dialog)return;
    const box=dialog;
    dialog=null;
    box.close();box.remove();
  }
  function chapters() {
    const bag=world("hud-bag"),gear=world("hud-gear"),map=world("hud-map");
    const up=actionHint("up");
    const store=room.facility==="shop";
    const blue=catalog.items["field-mana-medium"] || catalog.items[manaPotionId];
    const largeBlue=catalog.items["field-mana-large"] || blue;
    const largeRed=catalog.items[itemEntry("回復藥水（大）")];
    const inTown=inTownHub();
    return [
      {name:"狩獵",icon:map,scene:storyScenes[landscapeKey("brook")].src,portrait:npcArt("quest"),
        title:"出發去狩獵",steps:[
          [map,"戰鬥地圖","在村裡選「單人狩獵」，點一張已開放的地圖就能出發。"],
          [bag,"個人掉落","走近落地的道具就會自動拾取。隊友各有自己的掉落。"],
          [house("quest"),"回城結算","點左上角的「回城結算」，查看經驗與拾取的道具。留在地上的物品會消失。"]
        ],action:inTown&&["戰鬥地圖",openExpedition]},
      {name:"組隊",icon:actorPortrait(),scene:storyScenes.meadow.src,portrait:bossArt(challengeMaps[0]),
        title:"和隊友一起出發",steps:[
          [actorPortrait(),"邀請隊友","在城鎮開啟「組隊」，邀請其他玩家。每隊最多 4 人。"],
          [map,"組隊出發","由隊長選地圖並按「邀請全隊」。隊員都確認後，隊長按「全隊出發」。"],
          [world("hunt-xp"),"經驗分配","一般狩獵時，在場且存活的隊員平分擊倒怪物的經驗。"]
        ],action:inTown&&["開啟組隊",()=>openPanel("party")]},
      {name:"裝備",icon:gear,scene:villageArt("room","smith"),portrait:npcArt("smith"),
        title:"穿裝與強化",steps:[
          [gear,"穿上裝備","在背包移到裝備上查看比較，連點兩下穿上。"],
          [house("smith"),"鐵匠鋪","走到主街的鐵匠鋪門口，按 "+up+" 進屋，點鐵匠選「強化」。"],
          [actionArt["強化"],"確認成功率","選身上穿戴的裝備。強化失敗會消耗寶石和金幣，裝備保留。"]
        ],action:["查看裝備",()=>openPanel("gear")]},
      {name:"購物",icon:catalog.items[potionId].icon,scene:villageArt("room","shop"),portrait:npcArt("shop"),
        title:"補充藥水與箭矢",steps:[
          [house("shop"),"雜貨店","走到主街的雜貨店門口，按 "+up+" 進屋，點商店接待員。"],
          [catalog.items[potionId].icon,"回復藥水","小紅每瓶 40 金，回復 80 HP。中紅每瓶 120 金，回復 200 HP。"],
          [catalog.items[arrowId].icon,"購買","箭矢每組 "+arrowBundle+" 支。輸入數量或組數，核對總價再按「購買」。"]
        ],action:store?["開啟雜貨店",()=>openPanel("shop")]:["查看背包",()=>openPanel("bag")]},
      {name:"調藥",icon:blue.icon,scene:villageArt("room","alchemy"),portrait:npcArt("alchemy"),
        title:"工坊街・鍊金工房",note:"輸入組數或按「最大」。每組 100 金，製作 2 瓶，10% 機率獲得 4 瓶。",steps:[
          [blue.icon,"中藍 · 回復 50 MP","小藍 ×2、史萊姆凝膠 ×3"],
          [largeRed.icon,"大紅 · 回復最大 HP 的 50%","中紅 ×2、青草芽 ×2、巫師草藥 ×2"],
          [largeBlue.icon,"大藍 · 回復 100 MP","中藍 ×2、水藍軟膠 ×2、妖靈花粉 ×1"]
        ],action:inTown&&["開啟鍊金工房",()=>openPanel("alchemy")]},
      {name:"交易",icon:coinArt,scene:villageArt("room","appraise"),portrait:npcArt("appraise"),
        title:"拍賣與指定交易",steps:[
          [coinArt,"拍賣場","回城點上方「交易」。訪客可瀏覽拍賣場，買賣需使用 Discord 帳號。"],
          [bag,"上架","選擇可交易的物品，設定數量、總價和時限，再按「確認上架」。"],
          [npcArt("appraise"),"指定交易","選「提出交易」，用名字或 ID 找城鎮玩家。核對對象和價格，對方接受並付款後才成交。"]
        ],action:inTown&&["開啟交易",()=>openPanel("trade")]}
    ];
  }
  function show(first=false) {
    if(dialog?.open)return;
    hideHint();
    clear();
    const topics=chapters();
    const box=dialog=node("dialog",document.querySelector(".stage"),"","vg-book");
    box.setAttribute("aria-labelledby","vg-title");
    box.addEventListener("keydown",e=>e.stopPropagation());
    box.addEventListener("cancel",e=>{e.preventDefault();close()});
    const top=node("header",box);
    art(top,world("hud-map"));
    node("h2",top,first?"第一場狩獵":"遊戲說明").id="vg-title";
    const x=button(top,"×",close);
    x.setAttribute("aria-label","關閉說明");
    const nav=node("nav",box);
    nav.setAttribute("aria-label","說明章節");
    nav.hidden=first;
    const page=node("section",box,"","vg-page");
    page.setAttribute("aria-live","polite");
    const actions=node("footer",box);
    const tabs=[];
    function render(index) {
      const topic=topics[index];
      tabs.forEach((b,i)=>b.setAttribute("aria-pressed",String(index===i)));
      page.replaceChildren();actions.replaceChildren();
      const scene=node("div",page,"","vg-scene");
      art(scene,topic.scene,"vg-backdrop");
      art(scene,topic.portrait,"vg-actor");
      node("h3",scene,first?regions.brook.name:topic.title);
      if(topic.note)node("p",page,topic.note,"vg-recipe");
      const list=node("ol",page);
      for(const [icon,title,tip] of topic.steps) {
        const row=node("li",list);
        art(row,icon);
        const words=node("div",row);
        node("strong",words,title);
        const description=node("span",words);
        if(topic.note){
          for(const material of tip.split(/(?<=、)/))node("span",description,material,"vg-material");
        }else description.textContent=tip;
      }
      page.scrollTop=0;
      button(actions,first?"略過":"關閉",close);
      if(first){
        const target=()=>gameWindows.get("map")?.body.querySelector('[data-region="brook"]:enabled');
        button(actions,"選擇地圖",()=>{close();target()?.focus()});
        button(actions,"前往草叢 1",()=>{close();target()?.click()},"vg-go");
      }else if(topic.action){
        const [title,go]=topic.action;
        button(actions,title,()=>{
          close();
          for(const menu of ["system","directory"])closeWindow(menu);
          go();
        },"vg-go");
      }
    }
    if(!first)topics.forEach(({name,icon},i)=>{
      const tab=button(nav,name,()=>render(i));
      art(tab,icon);tabs.push(tab);
    });
    render(0);
    box.showModal();
    (first?actions.querySelector("button:nth-child(2)"):tabs[0]).focus({preventScroll:true});
  }
  function arrive(from,to) {
    hideHint();close();
    if(from!=="learnGuild" || to!=="town" || hero.lesson!==7 || !inTownHub())return;
    const key="story-village-tour:"+hero.fieldCharacter;
    if(seen.has(key))return;
    seen.add(key);
    try{
      if(localStorage.getItem(key))return;
      localStorage.setItem(key,"1");
    }catch{} // The session Set also covers blocked storage or quota errors.
    const opener=document.getElementById("expedition-open");
    opener.classList.add("vg-target");
    opener.setAttribute("aria-describedby","vg-prompt");
    hint=node("aside",opener.parentElement,"","vg-hint");
    art(hint,npcArt("quest"));
    node("strong",hint,"點這裡選地圖").id="vg-prompt";
    button(hint,"略過",()=>{hideHint();opener.focus({preventScroll:true})});
    // Keep the game's actual map button and key binding. The same window can
    // also be opened via the controller. A reward report isn't a destination.
    observer=new MutationObserver(()=>{
      if(hint && gameWindows.get("map")?.body.querySelector(".expedition-grid"))show(true);
    });
    observer.observe(document.getElementById("windows"),{childList:true,subtree:true});
  }
  return {arrive,show};
})();
function villageArrival(from,to){villageTour.arrive(from,to)}
function openVillageGuide(){villageTour.show()}
