// Shared with services/rescue/journey.json; validated before release.
const journeySteps=[{"id":"road-1","title":"草叢初戰","place":"新手村外的草叢","unlockLevel":3,"goals":[{"key":"beginner","label":"擊倒草叢怪物","target":8},{"key":"caps","label":"到達草叢 2","target":1}],"rewardExp":1700,"rewardGold":300,"rewardItems":[{"itemId":"field-mana-potion","qty":4}]},{"id":"road-2","title":"走訪新手村","place":"新手村主街","unlockLevel":4,"goals":[{"key":"house-shop","label":"走進雜貨店","target":1},{"key":"house-smith","label":"拜訪鐵匠","target":1}],"rewardExp":2200,"rewardGold":400,"rewardItems":[{"itemId":"72fde92d-e33f-42fb-8d86-2e811d03f84d","qty":3}]},{"id":"road-3","title":"草原開路","place":"起始的草原","unlockLevel":5,"goals":[{"key":"normal","label":"擊倒草原怪物","target":20},{"key":"meadow2","label":"到達草原 2","target":1}],"rewardExp":4800,"rewardGold":600,"rewardItems":[{"itemId":"72fde92d-e33f-42fb-8d86-2e811d03f84d","qty":3}]},{"id":"road-4","title":"枝葉之上","place":"戰鬥地圖・各區第 3 張","unlockLevel":7,"goals":[{"key":"chests","label":"開啟第 3 張地圖的寶箱","target":1},{"key":"normal","label":"擊倒草原怪物","target":45}],"rewardExp":6400,"rewardGold":800,"rewardItems":[{"itemId":"556db9e1-b084-4b22-bab5-a66c2b586184","qty":3}]},{"id":"road-5","title":"王冠的主人","place":"新手村・BOSS 挑戰","unlockLevel":10,"goals":[{"key":"slime","label":"參與擊倒大史(B)","target":1},{"key":"house-quest","label":"拜訪公會櫃檯","target":1}],"rewardExp":15000,"rewardGold":1000,"rewardItems":[{"itemId":"556db9e1-b084-4b22-bab5-a66c2b586184","qty":4}]},{"id":"road-6","title":"風車與花園","place":"新手村兩側街區","unlockLevel":11,"goals":[{"key":"foundry","label":"抵達工坊街","target":1},{"key":"garden","label":"抵達花園","target":1}],"rewardExp":17500,"rewardGold":650,"rewardItems":[{"itemId":"field-mana-potion","qty":12}]},{"id":"road-7","title":"林間追蹤","place":"陽光草原","unlockLevel":12,"goals":[{"key":"mid","label":"擊倒陽光草原怪物","target":25},{"key":"midKinds","label":"擊倒不同種類","target":5}],"rewardExp":32000,"rewardGold":1200,"rewardItems":[{"itemId":"8fdfa7d9-f0fa-4e6a-a291-703b1e354072","qty":1}]},{"id":"road-8","title":"月色尋寶","place":"戰鬥地圖・各區第 3 張","unlockLevel":15,"goals":[{"key":"chests","label":"開啟不同區域第 3 張地圖的寶箱","target":3},{"key":"bank","label":"到達陽光草原 2","target":1}],"rewardExp":45000,"rewardGold":1500,"rewardItems":[{"itemId":"8fdfa7d9-f0fa-4e6a-a291-703b1e354072","qty":1}]},{"id":"road-9","title":"日落決戰","place":"新手村・BOSS 挑戰","unlockLevel":18,"goals":[{"key":"mid","label":"擊倒陽光草原怪物","target":90},{"key":"mirasa","label":"參與擊倒米拉桑(B)","target":1}],"rewardExp":51000,"rewardGold":2400,"rewardItems":[{"itemId":"8fdfa7d9-f0fa-4e6a-a291-703b1e354072","qty":2}]},{"id":"road-10","title":"古城探路","place":"戰鬥地圖・古城","unlockLevel":20,"goals":[{"key":"city2","label":"抵達古城 2","target":1},{"key":"ancient_city","label":"擊倒古城怪物","target":30}],"rewardExp":58000,"rewardGold":2300,"rewardItems":[{"itemId":"8fdfa7d9-f0fa-4e6a-a291-703b1e354072","qty":1}]},{"id":"road-11","title":"高牆密藏","place":"戰鬥地圖・古城 3","unlockLevel":23,"goals":[{"key":"opened-cityHidden","label":"開啟古城 3 的寶箱","target":1},{"key":"cityKinds","label":"擊倒不同種類的古城怪物","target":7}],"rewardExp":74000,"rewardGold":3400,"rewardItems":[{"itemId":"8fdfa7d9-f0fa-4e6a-a291-703b1e354072","qty":2}]},{"id":"road-12","title":"城堡守衛","place":"新手村・BOSS 挑戰","unlockLevel":26,"goals":[{"key":"ancient_city","label":"擊倒古城怪物","target":140},{"key":"golem","label":"參與擊倒城堡魔像(B)","target":1}],"rewardExp":96000,"rewardGold":4800,"rewardItems":[{"itemId":"8fdfa7d9-f0fa-4e6a-a291-703b1e354072","qty":3}]}];
const roadIcons=["story/orchard","village-house-smith","story/meadow","story/closed",null,
  "village-house-alchemy","story/sunset","story/moon",null,"story/city1","story/cityHidden",null];
const cacheMaps=()=>Object.keys(regions).filter(id=>regions[id].cache);
function journeyVisit(){
  const j=hero.journey??={};
  for(const id of ["caps","house-shop","house-smith","meadow2","house-quest","foundry","garden","bank","city2"]){
    if(hero.visited.includes(id))j[id]=1;
  }
}
function recordJourneyKill(type){
  const j=hero.journey??={};
  if(type.id===22){j.slime=1;return;}
  if(type.id===9){j.mirasa=1;return;}
  if(type.id===33){j.golem=1;return;}
  const limit={beginner:8,normal:45,mid:90,ancient_city:140}[type.zone];
  if(!limit)return;
  j[type.zone]=Math.min(limit,(j[type.zone]||0)+1);
  if(["mid","ancient_city"].includes(type.zone) && !j["kind"+type.id]){
    j["kind"+type.id]=1;
    const key=type.zone==="mid"?"midKinds":"cityKinds";
    j[key]=(j[key]||0)+1;
  }
}
function roadValue(goal){return Math.min(goal.target,hero.journey?.[goal.key]||0);}
function roadReady(q){
  return hero.level>=q.unlockLevel && !hero.claimed[q.id] && q.goals.every(g=>roadValue(g)>=g.target);
}
function nextRoad(){
  return journeySteps.find(roadReady) || journeySteps.find(q=>!hero.claimed[q.id]);
}
function showRoadTracker(track){
  if(room.tutorial || hero.hideRoad || hero.downed)return;
  const q=journeySteps.find(v=>v.id===hero.roadPin&&!hero.claimed[v.id])||nextRoad();
  if(!q)return;
  track.hidden=false;
  const g=q.goals.find(g=>roadValue(g)<g.target);
  track.textContent=roadReady(q)?q.title+(cloudExpedition?" · 回城領取":" · 可領取"):hero.level<q.unlockLevel?
    q.title+" · Lv."+q.unlockLevel:g.label+(g.target>1?" "+roadValue(g)+"/"+g.target:"");
}
function renderJourney(ui,state){
  const {body,add,btn,showPanel}=ui;
  const gridAndPanel=add("section","",body,"trial-desk road-desk");
  const shelf=add("div","",gridAndPanel,"road-shelf");
  const grid=add("div","",shelf,"trial-grid");
  const selected=journeySteps.find(q=>q.id===state.roadId)||
    journeySteps.find(q=>q.id===hero.roadPin&&!hero.claimed[q.id])||nextRoad()||journeySteps.at(-1);
  const start=journeySteps.indexOf(selected)<9?0:9;
  for(const [i,q] of journeySteps.entries()){
    if(i<start || i>=start+9)continue;
    const tile=btn("",()=>{
      state.roadId=q.id;showPanel();
      body.querySelector('.road-desk [aria-pressed="true"]')?.focus({preventScroll:true});
    },grid);
    tile.setAttribute("aria-pressed",String(q===selected));
    const status=hero.claimed[q.id]?"已領取":roadReady(q)?(cloudExpedition?"回城領取":"可領取"):"Lv."+q.unlockLevel;
    tile.dataset.status=status;
    journalImage(ui,tile,roadIcons[i]?"assets/world/"+roadIcons[i]+".webp":bossArt(i===4?"slimeArena":i===8?"mirasaArena":"golemArena"));
    add("strong",q.title,tile);
    add("small",status,tile);
  }
  const tabs=add("div","",shelf,"quest-pages");
  for(const [first,label] of [[0,"草叢與草原"],[9,"古城"]]){
    const steps=journeySteps.slice(first,first+9);
    const tab=btn(label+(steps.some(roadReady)?" ◆":""),()=>{
      state.roadId=(steps.find(roadReady)||steps.find(q=>!hero.claimed[q.id])||steps[0]).id;
      showPanel();
    },tabs);
    tab.setAttribute("aria-pressed",String(start===first));
  }
  const q=selected, panel=add("article","",gridAndPanel,"trial-detail");
  add("small","旅程 "+(journeySteps.indexOf(q)+1)+" / "+journeySteps.length+"  ·  Lv."+q.unlockLevel,panel);
  add("strong",q.title,panel);
  add("div",q.place,panel,"trial-region");
  for(const goal of q.goals){
    const row=add("div","",panel,"trial-goal");
    add("span",goal.label,row);add("b",roadValue(goal)+" / "+goal.target,row);
    const bar=add("progress","",row);bar.max=goal.target;bar.value=roadValue(goal);bar.setAttribute("aria-label",goal.label);
  }
  const prizes=add("div","",panel,"quest-prizes");
  rewardStrip(ui,prizes,{gold:q.rewardGold,exp:q.rewardExp,items:q.rewardItems});
  const actions=add("div","",panel,"quest-actions");
  const done=hero.claimed[q.id],pin=hero.roadPin===q.id&&!hero.hideRoad&&!hero.trackedQuest;
  if(!done)btn(pin?"取消追蹤":"追蹤",()=>{
    hero.roadPin=pin?null:q.id;hero.hideRoad=pin;hero.trackedQuest=null;save();syncHUD();showPanel();
  },actions);
  const take=btn(done?"已領取":cloudExpedition&&roadReady(q)?"回城領取":hero.level<q.unlockLevel?"Lv."+q.unlockLevel+" 開放":"領取",()=>{
    if(!roadReady(q))return;
    take.disabled=true;
    runService(ui,"journey",{id:q.id},"已領取 "+q.title);
  },actions);
  take.disabled=!!cloudExpedition||!roadReady(q);
}
function cacheSite(){return room.cache;}
function nearCache(x,y){
  return !hero.downed && p.ground && Math.abs(p.x-x)<29 && Math.abs(p.y-y)<4;
}
let chestVisit=null;
function chestPending(){
  return !!chestVisit && typeof cloudExpedition!=="undefined" && cloudExpedition?.visit===chestVisit;
}
function openRoadChest(){
  const site=cacheSite();
  if(!site || !nearCache(...site) || hero.journey?.["opened-"+roomId])return;
  if(typeof cloudExpedition!=="undefined" && cloudExpedition){
    if(chestPending())return;
    if(!sendLocalInput({type:"chest"}))return notice("狩獵尚未連線");
    chestVisit=cloudExpedition.visit;
    gameAudio.chime("chest");spark(site[0],site[1]-16,"#ffdf92",20);
    notice("寶箱將於回城時核對結算");
    return;
  }
  const j=hero.journey??={};
  j["opened-"+roomId]=1;
  j.chests=cacheMaps().filter(key=>j["opened-"+key]).length;
  // Exploration rewards are local supplies, outside the auction stock ledger.
  const cacheTier={brookHidden:"D",meadowHidden:"C",sunnyHidden:"B",cityHidden:"A"}[roomId];
  const prizes=[[rules.ENHANCE_GEMS[cacheTier],1],[potionId,3],[manaPotionId,3]];
  for(const [id,n] of prizes)put(id,n);
  fieldChat.recordLoot(prizes);
  gameAudio.chime("chest");
  spark(site[0],site[1]-16,"#ffdf92",20);
  notice("找到寶箱 "+j.chests+" / "+cacheMaps().length+" · "+cacheTier+" 階強化寶石與補給");
  save();syncHUD();
}
function drawJourneyWorld(){
  const site=cacheSite();
  if(!site)return;
  const [x,y]=site, opened=chestPending()||hero.journey?.["opened-"+roomId];
  const sprite=storyScenes[opened?"open":"closed"],dx=Math.round(x-cam);
  const height=opened?29:23;
  ctx.save();
  ctx.fillStyle="#39203066";ctx.beginPath();ctx.ellipse(dx,y,13,2,0,0,Math.PI*2);ctx.fill();
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  if(sprite.naturalWidth)ctx.drawImage(sprite,dx-12,y-height,24,height);
  if(!opened){
    glint(dx+7,y-22,2.4+Math.sin(time*4),"#fff6b7");
    if(nearCache(x,y))labelPlate(actionHint("pickup")+" 開箱",dx,y-37);
  }
  ctx.restore();
}
let journeyBloom=-10;
function journeyLevelUp(){
  journeyBloom=time;gameAudio.chime("level");
}
function summaryLevelFeedback(gained,oldLevel){
  if(gained>0)stamp({experience:gained});
  if(hero.level>oldLevel){
    notice("升到 Lv."+hero.level+"！");
    journeyLevelUp();
    spark(p.x,p.y-28,"#ffdc71",24);
  }
  syncHUD();
}
function drawJourneyBloom(x,y){
  const t=(time-journeyBloom)/1.12;
  if(t<0||t>=1)return;
  ctx.save();
  ctx.globalAlpha=Math.min(1,(1-t)*2.5);
  if(!reducedFlash.matches){
    const gradient=ctx.createLinearGradient(x,y-75,x,y);
    gradient.addColorStop(0,"#fff5ad00");gradient.addColorStop(1,"#ffe69899");
    ctx.fillStyle=gradient;ctx.fillRect(x-17,y-75,34,75);
    ctx.lineWidth=1.2;ctx.strokeStyle="#ffe891";
    for(let i=0;i<2;i++){
      ctx.beginPath();ctx.ellipse(x,y-3-55*((t+i*.42)%1),21+t*6,4,0,0,Math.PI*2);ctx.stroke();
    }
    for(let i=0;i<10;i++){
      const a=i*2.4+t*3;
      glint(x+Math.cos(a)*26,y-5-((t+i*.27)%1)*72,1.8,"#fff8bb");
    }
  }
  caption("LEVEL UP  ·  "+visitDisplayProgress().level,x,Math.max(12,y-62-12*t),"#ffe694",10);
  ctx.restore();
}
function rareFind(item){
  return item?.cardOf || item?.type==="monster_material" && item.rarity===2 || item?.type==="precious_metal" || item?.type==="equipment" && equipmentQuality(item)===3;
}
function drawRareDrops(){
  for(const l of loot){
    if(!l.rare || (catalog.items[l.id]?.type==="equipment" && !catalog.items[l.id].cardOf) || l.x<cam-16 || l.x>cam+view.width+16)continue;
    const x=l.x-cam,y=lootDrawY(l);
    ctx.save();
    const beam=ctx.createLinearGradient(x,y-40,x,y);
    beam.addColorStop(0,"#ffe79700");beam.addColorStop(1,"#ffd26aba");
    ctx.fillStyle=beam;ctx.fillRect(x-6,y-40,12,40);
    if(!reducedFlash.matches)for(let i=0;i<3;i++)glint(x+8*Math.cos(i*4+time*2),y-32*((time*.65+i*.33)%1),1.6,"#fff5b8");
    ctx.restore();
  }
}
