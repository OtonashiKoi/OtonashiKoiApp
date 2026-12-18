function renderGuildTrials({body,add,btn,showPanel},state,desk){
  const id=hero.gear.job_eq;
  if(!firstBadges.has(id)){
    if(desk&&atGuildDesk())return enrolmentDesk({body,add,btn,showPanel},state);
    add("p","到冒險者公會選擇初始職業",body);return;
  }
  const page=add("section","",body,"career-path");
  const next=StoryJobs.promotions[id],parent=baseBadgeId(id);
  const {level,canTransfer,maxLevel}=professionProgress(id);
  const current=add("div","",page,"career-steps");
  function emblem(key,caption){
    const tile=add("div","",current);
    const icon=add("img","",tile);icon.src=skillIcon(key);icon.alt="";
    add("strong",firstBadges.get(key),tile);
    add("small",caption,tile);
    if(key===id)tile.className="current";
  }
  if(!StoryJobs.promotionOpen){
    emblem(id,"JOB Lv."+level+" / "+maxLevel);
    add("b",availableSP(id)+" SP",page);
    const progress=add("progress","",page);
    progress.max=maxLevel;progress.value=level;progress.setAttribute("aria-label","職業等級");
    btn("職業技能樹",()=>openPanel("skills"),page,"trial-action");
    return;
  }
  emblem(parent,next?"JOB "+level:"一轉");
  add("span","➜",current);
  emblem(next?.id||id,next?"JOB "+StoryJobs.transfer+" 開放":"JOB "+level);
  add("b","JOB Lv."+level+" / "+maxLevel+"　·　"+availableSP(id)+" SP",page);
  const bar=add("progress","",page);bar.max=maxLevel;bar.value=level;bar.setAttribute("aria-label","職業等級");
  if(!next){add("small","已完成二轉",page);return;}
  if(!canTransfer){add("small","距離二轉還有 "+(StoryJobs.transfer-level)+" 級",page);return;}
  const extra=maxLevel-level,name=firstBadges.get(next.id);
  if(extra)add("small","練到 JOB "+maxLevel+" 再轉可多得 "+extra+" SP",page);
  if(!desk||!atGuildDesk()){add("small","至公會櫃檯二轉",page);return;}
  btn("二轉 · "+name,()=>{
    const warning=extra?"現在轉職會少拿 "+extra+" 點一轉 SP。":"";
    if(!confirm("確定轉為"+name+"？\n二轉從 JOB 1 開始，保留已學技能和剩餘 SP，另加 "+transferSP+" SP。"+warning))return;
    runService({showPanel},"promoteJob",{id:next.id},"已轉為"+name+" · JOB 1");
  },page,"trial-action");
}

function villageArt(kind, id) {
  return "assets/world/village-" + kind + "-" + id + ".webp";
}
function npcArt(id) {
  return villageArt("npc", id);
}
const villageImages = {},
  districtViews = {},
  streetProps = {},
  streetSigns = {};
function loadStreetArt(id, room) {
  if (room.facility) {
    const images = (villageImages[room.facility] ??= {});
    for (const kind of ["room", "npc"])
      images[kind] ??= imageAt(villageArt(kind, room.facility));
    streetSigns.exit ??= imageAt(villageArt("way", "exit"));
  } else if (room.district) {
    districtViews[id] ??= storyScenes[id] || imageAt(villageArt("district",id));
    const props = [id, id === "garden" ? "wood-stairs" : "stone-stairs"];
    if (id === "town") props.push("fountain");
    for (const key of props)
      streetProps[key] ??= imageAt(villageArt("prop", key));
    for (const gate of room.portals) {
      const facility = regions[gate.to].facility;
      if (facility) {
        const images = (villageImages[facility] ??= {});
        for (const kind of ["house", "sign"])
          images[kind] ??= imageAt(villageArt(kind, facility));
      } else if (gate.to !== "meadow1") streetSigns[gate.to] ??= imageAt(villageArt("way", gate.to));
    }
  }
}
function labelPlate(text, x, y) {
  const width = text.length * 9 + 12;
  rect(x - width / 2, y - 9, width, 13, "#342b26");
  rect(x - width / 2 + 1, y - 8, width - 2, 1, "#b18b51");
  caption(text, x, y + 1, "#fff1c9", 8);
}
function drawTown(raised = false) {
  if (!raised && roomId === "town") drawFountain(688);
  for (const [id, n] of Object.entries(townNpcs)) {
    if (n.street !== roomId || (n.floor < groundY) !== raised) continue;
    const x = Math.round(n.door - cam),
      im = villageImages[id].house;
    if (x < -96 || x > view.width + 96 || !im.complete || !im.naturalWidth)
      continue;
    const height = Math.round(im.naturalHeight * n.scale),
      width = Math.round(im.naturalWidth * n.scale);
    ctx.drawImage(
      im,
      Math.round(x - width / 2),
      n.floor - height + 3,
      width,
      height,
    );
    const sign = villageImages[id].sign;
    if (sign.complete && sign.naturalWidth) {
      const [dx, above, width] = n.sign,
        h = Math.round((width * sign.naturalHeight) / sign.naturalWidth);
      ctx.drawImage(
        sign,
        Math.round(x + dx - width / 2),
        Math.round(n.floor - above - h / 2),
        width,
        h,
      );
    }
  }
}
function drawWaySign(key, x, y) {
  const im = streetSigns[key];
  if (!im?.naturalWidth) {
    if (regions[key]) labelPlate(regions[key].name, x, y - 4);
    return;
  }
  const w = Math.round(im.naturalWidth / 3),
    h = Math.round(im.naturalHeight / 3);
  rect(x - 2, y - 2, 4, 14, "#725035");
  ctx.drawImage(im, Math.round(x - w / 2), y - h, w, h);
}
function drawTownTerrace(left, y, width) {
  const im = streetProps[roomId];
  if (!im?.naturalWidth) return;
  // The iron and timber railings rise above the walkable deck in these sprites.
  const deck = { town: 0.04, foundry: 0.17, garden: 0.46 }[roomId];
  const h = (groundY - y) / (0.97 - deck);
  ctx.drawImage(im, Math.round(left) - 5, Math.round(y - deck * h), width + 10, Math.round(h));
}
// Normalized positions of the first and last walkable treads within each sprite.
const stairAnchors = {
  town: [0.18, 0.82, 0.23, 0.96],
  foundry: [0.29, 0.78, 0.30, 0.92],
  garden: [0.26, 0.76, 0.34, 0.88],
};
function drawTownStairs() {
  const wood = roomId === "garden";
  const stairs = streetProps[wood ? "wood-stairs" : "stone-stairs"];
  if (!stairs.naturalWidth) return;
  // Anchor the treads, not the transparent sprite edges, to the collision ramp.
  const [lowerX, upperX, upperY, lowerY] = stairAnchors[roomId];
  for (const [start, end, y0, y1] of room.stairs) {
    const width = (end - start) / (upperX - lowerX);
    const height = Math.abs(y1 - y0) / (lowerY - upperY);
    const overhang = width * lowerX;
    if (end + overhang < cam || start - overhang > cam + view.width) continue;
    ctx.save();
    ctx.translate(Math.round((y1 > y0 ? end : start) - cam), Math.min(y0, y1));
    if (y1 > y0) ctx.scale(-1, 1);
    ctx.drawImage(stairs, -Math.round(overhang), -Math.round(upperY * height),
      Math.round(width), Math.round(height));
    ctx.restore();
  }
}
// Physics follows a continuous ramp. Grounded feet land on the drawn tread.
function stairFootY() {
  if (!p.ground || (roomId !== "foundry" && roomId !== "garden")) return p.y;
  const stair = room.stairs.find(([start, end]) => p.x >= start && p.x <= end);
  if (!stair) return p.y;
  const [start, end, y0, y1] = stair;
  const fraction = (p.x - start) / (end - start);
  if (Math.abs(p.y - (y0 + (y1 - y0) * fraction)) > 2) return p.y;
  const steps = roomId === "garden" ? 6 : 9;
  return y0 + (y1 - y0) * Math.round(fraction * steps) / steps;
}
function drawFountain(worldX) {
  const im = streetProps.fountain,
    x = Math.round(worldX - cam);
  if (!im.naturalWidth || x < -50 || x > view.width + 50) return;
  ctx.drawImage(im, x - 38, groundY - 74, 76, 74);
  for (let i = 0; i < 4; i++) {
    const t = (time * 0.7 + i * 0.27) % 1;
    rect(
      x + (i % 2 ? 1 : -1) * (12 + t * 8),
      groundY - 30 + 14 * t * t,
      1,
      2,
      "#ddfff1",
    );
  }
}
function drawTownRoad() {
  const shades = roomId==="foundry" ? ["#887671","#9b7a69","#997261","#ab8a74"] :
    roomId==="garden" ? ["#ac9569","#c7ac80","#b8a478","#b79a69"] :
    ["#b7a28a", "#b19a85", "#bdab90", "#b5a18b"];
  rect(0, groundY, view.width, view.height, "#86766e");
  for (let row = 0, y = groundY; y < view.height + 25; row++) {
    const h = Math.min(14, 4 + row),
      w = h * 3,
      offset = ((row % 2) * w) / 2;
    for (
      let col = Math.floor((cam - offset) / w);
      col * w + offset < cam + view.width;
      col++
    ) {
      const x = Math.round(col * w + offset - cam);
      rect(x + 1, y + 1, w - 2, h - 1, shades[Math.abs(col * 7 + row * 5) % 4]);
      rect(x + 2, y + 1, w - 4, 1, "#ccb9a1");
    }
    y += h;
  }
}
function drawInterior() {
  const art = villageImages[room.facility],
    left = Math.round(-cam),
    w = room.width,
    h = w / 2;
  if (art.room.complete && art.room.naturalWidth)
    ctx.drawImage(art.room, left, groundY - Math.round(h * 0.83), w, h);
  const px = left + townNpcs[room.facility].npcX,
    im = art.npc;
  if (im.complete && im.naturalWidth) {
    const height = 53,
      width = Math.round((height * im.naturalWidth) / im.naturalHeight);
    ctx.drawImage(
      im,
      Math.round(px - width / 2),
      groundY - height,
      width,
      height,
    );
  }
  labelPlate(roomId==="learnGuild"?"冒險協會櫃檯":townNpcs[room.facility].name, px, groundY - 61);
  if(playablePortals().length)drawWaySign("exit", left + indoorDoorX, groundY - 64);
  for (const gate of playablePortals()) portal(gate);
}
function npcAt(event) {
  if (!room.facility) return null;
  const r = canvas.getBoundingClientRect(), scale = view.width / r.width;
  const x = (event.clientX - r.left) * scale + cam;
  const y = (event.clientY - r.top) * scale - sceneOffsetY();
  return Math.abs(x - townNpcs[room.facility].npcX) <= 36 &&
    y >= groundY - 73 && y <= groundY + 3 ? room.facility : null;
}
function drawTownPanel(mode, { body, add, btn, icon, showPanel, stockList }, state) {
  const n = townNpcs[mode],
    banner = add("div", "", body, "npc-banner");
  const portrait = add("img", "", banner);
  portrait.src = npcArt(mode);
  portrait.alt = n.name;
  const sign = add("div", "", banner);
  add("b", roomId==="learnGuild"?"冒險協會櫃檯":n.name, sign);
  add("small", n.venue + "　" + hero.gold.toLocaleString() + " 金", sign);
  function tabs(options) {
    const nav = add("div", "", body, "toolbar");
    for (const [key, label] of options) {
      const b = btn(
        label,
        () => {
          if(key==="gather")resetGather(state);
          state.tab = key;
          state.id = null;
          showPanel();
        },
        nav,
      );
      b.setAttribute("aria-pressed", String(state.tab === key));
    }
  }
  function done(message) {
    save();
    syncHUD();
    showPanel(message);
  }
  const ui={body,add,btn,showPanel};
  function action(page,label,run,allowed=true){
    const control=btn(label,run,add("div","",page,"quest-actions town-actions"));
    control.disabled=!allowed;
  }
  function heading(page,entry,caption){
    const head=add("div","",page,"town-heading");
    journalImage(ui,head,entry.icon||"assets/world/hud-bag.webp");
    const title=add("div","",head);
    add("small",caption,title);
    add("strong",entry.title,title);
  }
  function material(page,id,needed,updates){
    const row=add("div","",page,"town-material");
    journalImage(ui,row,id ? catalog.items[id].icon : "assets/items/12.webp");
    const label=add("span",id ? catalog.items[id].name : "金幣",row);
    const source=FieldLoot.materials[id];
    if(source){
      row.title=source.monster+" 掉落";
      add("small"," · "+source.monster,label);
    }
    const values=add("b","",row);
    function update(groups){
      const held=id ? hero.bag[id]||0 : hero.gold;
      values.textContent=held.toLocaleString()+" / "+(groups?(needed*groups).toLocaleString():"—");
      row.classList.toggle("missing",held<needed*groups);
      return held>=needed*groups;
    }
    updates?.push(update);
    return update(1);
  }
  if(mode==="quest" && roomId==="learnGuild")return enrolmentDesk({body,add,btn,showPanel},state);
  if (mode === "quest") {
    btn("任務手冊", () => openPanel("journal"),banner);
    state.tab ??= "jobs";
    tabs([
      ["jobs","職業進階"], ["tasks", "新手任務"], ["report","回報任務"], ["gather","收集委託"], ["collection","收藏品"],
    ]);
    if(state.tab==="gather")return renderGather(ui,state);
    if(state.tab==="jobs")return renderGuildTrials({body,add,btn,showPanel},state,true);
    if(state.tab==="report")return renderQuestRows({body,add,btn,showPanel},serviceData.quests,state,true);
    if(state.tab==="collection")return guildCollectibles(ui,state);
    return renderQuestRows({body,add,btn,showPanel},serviceData.quests.filter(q=>q.cadence==="onboarding"),state);
  }
  if (mode === "alchemy") {
    const recipes=townData.recipes.map(recipe=>{
      const {itemId,quantity}=recipe.outputs[0],item=catalog.items[itemId];
      const ready=recipe.inputs.every(v=>(hero.bag[v.itemId]||0)>=v.quantity);
      const status=!ready?"缺材料":hero.gold<recipe.goldCost?"金幣不足":"可製作";
      return {id:recipe.id,title:item.name,icon:item.icon,status,recipe,quantity};
    });
    return serviceDesk(ui,state,"alchemy",recipes,(page,entry)=>{
      const {recipe,quantity}=entry;
      const output=recipe.outputs[0].itemId;
      const caption=potionResource(output)?(output===largeHealId?"回復最大 HP 的 50%":"回復 "+potionAmount(output)+" "+potionResource(output).toUpperCase()):null;
      heading(page,entry,caption || (recipe.name===entry.title?"鍊金配方":recipe.name));
      const limit=StoryBrewing.batchLimit(recipe.id);
      if(limit>1){
        const unit=recipe.category==="potions"?"瓶":"顆";
        const updates=[];
        const bar=add("div","",page,"stock-quantity brew-count");
        const label=add("label","組數",bar);
        const input=add("input","",label);
        input.type="number";input.inputMode="numeric";input.step="1";input.min="1";input.value="1";
        input.setAttribute("aria-label","製作組數");
        const available=()=>Math.min(limit,Math.floor(hero.gold/recipe.goldCost),
          ...recipe.inputs.map(v=>Math.floor((hero.bag[v.itemId]||0)/v.quantity)));
        const max=btn("最大",()=>{input.value=String(available());refresh();},bar);
        const capacity=add("span","",bar);
        const preview=add("div","",page,"trial-region brew-preview");
        preview.setAttribute("aria-live","polite");
        for(const v of recipe.inputs)material(page,v.itemId,v.quantity,updates);
        material(page,null,recipe.goldCost,updates);
        const make=btn("製作",()=>{
          if(!make.isConnected||accountBusy||!refresh())return;
          make.disabled=true;
          const groups=input.valueAsNumber;
          runService(ui,"craft",{id:recipe.id,groups},({batch,brew,mult})=>{
            const result=batch??brew;
            const total=batch?.quantity??brew?.bottles??quantity*mult;
            const bonus=result?.bonus??(mult===2?1:0);
            return entry.title+" ×"+total+"　"+(result?.groups??1)+" 組"+(bonus?" · 大成功 "+bonus+" 組":"");
          });
        },add("div","",page,"quest-actions town-actions"));
        function refresh(){
          const n=input.valueAsNumber,cap=available();
          const valid=/^[0-9]+$/.test(input.value)&&Number.isSafeInteger(n)&&n>0&&n<=limit;
          input.max=String(limit);
          max.disabled=cap<1;
          capacity.textContent="可做 "+cap+" 組";
          for(const update of updates)update(valid?n:0);
          preview.textContent=valid?"至少 "+(quantity*n)+" "+unit+"　每組 10% 雙倍":"請輸入 1～"+limit+" 的整數";
          input.setAttribute("aria-invalid",String(!valid||n>cap));
          make.disabled=!valid||n>cap;
          return !make.disabled;
        }
        input.addEventListener("input",refresh);
        input.addEventListener("focus",()=>input.select());
        input.addEventListener("keydown",e=>{
          if(e.key==="Enter"&&!e.repeat&&!e.isComposing){e.preventDefault();make.click();}
        });
        refresh();
        return;
      }
      add("div","產出 ×"+quantity+"　大成功時雙倍",page,"trial-region");
      const costs=recipe.inputs.map(v=>material(page,v.itemId,v.quantity));
      const paid=material(page,null,recipe.goldCost);
      action(page,"製作",()=>runService(ui,"craft",{id:recipe.id},"已製作 "+entry.title),paid && costs.every(Boolean));
    },"目前沒有配方");
  }
  if (mode === "smith") {
    state.tab ??= room.facility==="smith" ? "裝備商店" : "強化";
    tabs([["裝備商店","基礎武器・防具"],["強化","強化"],["加工","鑲嵌與附魔"],["訂製","訂製裝備"]]);
    if(state.tab==="裝備商店")return stockList();
    if(state.tab==="訂製")return renderForge(ui,state);
    if(state.tab==="加工")return renderWorkshop(ui,state);
    const equipment=[];
    for(const [slot,id] of Object.entries(hero.gear)){
      const i=catalog.items[id];
      if(i?.type!=="equipment" || i.cardOf || !i.tier)continue;
      equipment.push({id:slot,itemId:id,title:i.name,icon:i.icon,status:slots[slot]+" +"+(i.enhance||0)});
    }
    // Select by slot so a successful upgrade keeps the same item selected.
    return serviceDesk(ui,state,"enhance",equipment,(page,entry)=>{
      const {id:slot,itemId:id}=entry,i=catalog.items[id],lvl=i.enhance||0;
      heading(page,entry,i.tier+" 階 · "+entry.status);
      const gem=rules.ENHANCE_GEMS[i.tier],
        need=rules.getGemsRequired(i.tier,lvl),
        fee=rules.getGoldRequired(i.tier,lvl),
        chance=rules.getSuccessRate(i.tier,lvl);
      // The preview and actual roll must use the same stat pool and tier increments.
      const weapon=slot==="weapon";
      const keys=weapon ? [i.atkStat || rules.calcPlayerStats(hero.attributes,{weapon:gearEntry(id)}).weaponMainStat]
        : Object.keys(i.stats||{}).filter(k=>i.stats[k]>0);
      const amount=(weapon?{D:1,C:1.5,B:2,A:2,S:3}:{D:1,C:1,B:2,A:3,S:4})[i.tier];
      const fixed=keys.length===1,roll=need>0 && amount>0 && keys.length>0;
      const label=k=>statNames[k]||k;
      const change=(k,a,b)=>label(k)+" "+a+" → "+b;
      const panel=add("div","",page,"smith-stats");
      const last=state.upgradeResult;
      if(last?.id===id){
        const result=add("strong",last.text,panel,"smith-result");
        result.setAttribute("role","status");
        result.classList.toggle("failed",!last.success);
      }
      const values=Object.entries(i.stats||{}).filter(([,n])=>n!==0);
      if(values.length)add("div",values.map(([k,n])=>label(k)+" "+n).join("　"),panel,"smith-current");
      if(roll){
        const k=keys[0],base=i.stats?.[k]||0;
        add("b",fixed?"成功時　"+change(k,base,base+amount):
          "隨機分配 "+amount+" 點　"+keys.map(label).join("／"),panel,"smith-preview");
      }
      if(i.enchantments?.length)displayFacts(infoFold(page,"附魔詞條"),i.enchantments.map(enchantFact));
      if(!roll){
        add("div",need>0?"這件裝備沒有可強化的屬性":"已達強化上限",page,"trial-region");
        return;
      }
      add("div","+"+lvl+" → +"+(lvl+1)+"　成功率 "+chance+"%",page,"trial-region");
      const stones=material(page,gem,need),paid=material(page,null,fee);
      const available=stones && paid;
      add("small","失敗會消耗材料，裝備保留。",page);
      action(page,"強化",()=>{
        if (
          !available ||
          hero.gear[slot] !== id ||
          hero.gold < fee ||
          (hero.bag[gem] || 0) < need
        )
          return;
        put(gem, -need);
        hero.gold -= fee;
        const success = Math.random() * 100 < chance;
        let text="強化失敗 · 屬性不變";
        if (success) {
          const stats={...i.stats};
          if(weapon)stats[keys[0]]=(stats[keys[0]]||0)+amount;
          else for(let j=0;j<amount;j++)stats[keys[Math.floor(Math.random()*keys.length)]]++;
          const gains=keys.filter(k=>stats[k]!==i.stats?.[k])
            .map(k=>change(k,i.stats?.[k]||0,stats[k]));
          text="成功 +"+(lvl+1)+"　"+gains.join("、");
          hero.gear[slot]=variantOf(id,{stats,enhance:lvl+1});
          metric("enhance_count");
        }
        state.upgradeResult={id:hero.gear[slot],text,success};
        done();
      },available);
    },"穿上可強化的裝備後再來。");
  }
  if (mode === "pets") {
    if(!FieldLoot.petsOpen)return add("p","尚未開放",body);
    const eggFeed={D:40,C:60,B:90,A:120};
    const incubating=hero.pets[state.feedIndex];
    if(incubating && !incubating.species){
      const pet=incubating,egg=catalog.items[pet.egg];
      btn("‹ 返回孵化欄",()=>{state.feedIndex=null;showPanel();},banner);
      const feeds=[];
      for(const [id,count] of Object.entries(hero.bag)){
        const i=catalog.items[id],gain=eggFeed[i?.tier];
        if(!gain || i.cardOf || i.type!=="equipment" || !count)continue;
        feeds.push({id,title:i.name+(i.enhance?" +"+i.enhance:""),status:"孵化 +"+gain,icon:i.icon,gain,count});
      }
      return serviceDesk(ui,state,"pet-feed",feeds,(page,entry)=>{
        const {id,gain}=entry;
        heading(page,{title:egg.name,icon:egg.icon},"孵化欄 "+(state.feedIndex+1));
        journalProgress(ui,page,pet.progress,800);
        add("div","孵化進度 +"+gain,page,"trial-region");
        heading(page,entry,"消耗 1 件 · 持有 "+entry.count);
        const attrs=itemFactGroups(id,true)["能力與詞條"];
        if(attrs.length)displayFacts(add("div","",page,"merchant-facts"),attrs);
        action(page,"餵食",()=>{
          if(!hero.bag[id] || pet.species || hero.pets[state.feedIndex]!==pet)return;
          const pool=townData.pets.filter(p=>p.eggType===egg.eggType);
          if(!pool.length)return;
          put(id,-1);
          pet.progress+=gain;
          if(pet.progress>=800){
            let roll=Math.random()*pool.reduce((n,v)=>n+(v.hatchWeight||1),0);
            pet.species=(pool.find(v=>(roll-=v.hatchWeight||1)<=0)||pool.at(-1)).id;
            const r=Math.random()*100;
            pet.rarity=r<60?"D":r<89?"C":r<99?"B":"A";
            state.feedIndex=null;
          }
          done(pet.species?"孵化成功":"已餵食");
        });
      },"背包沒有可餵食的 D～A 階裝備。");
    }
    const pets=hero.pets.map((pet,index)=>{
      const species=townData.pets.find(p=>p.id===pet.species),egg=catalog.items[pet.egg];
      return {id:"pet-"+index,title:species?.name||egg.name,index,pet,species,
        icon:artUrl(species?.imageThumbnailUrl||species?.imageUrl||egg.icon),
        status:species?pet.rarity+" 階":pet.progress+" / 800"};
    });
    for(const [id,count] of Object.entries(hero.bag)){
      const egg=catalog.items[id];
      if(egg?.type==="pet_egg" && count>0)pets.push({id,title:egg.name,icon:egg.icon,status:"背包 ×"+count,egg});
    }
    return serviceDesk(ui,state,"pets",pets,(page,entry)=>{
      const {egg,id,index,pet,species}=entry;
      if(egg){
        heading(page,entry,entry.status);
        add("div","孵化欄 "+hero.pets.length+" / 20",page,"trial-region");
        if(egg.description)add("div",egg.description,page);
        action(page,hero.pets.length<20?"開始孵化":"孵化欄已滿",()=>{
          if(!hero.bag[id] || hero.pets.length>=20)return;
          put(id,-1);
          hero.pets.push({egg:id,progress:0});
          state.serviceSelection.set("pets","pet-"+(hero.pets.length-1));
          done("已放入孵化欄");
        },hero.pets.length<20);
        return;
      }
      heading(page,entry,"孵化欄 "+(index+1));
      if(species){
        add("div",entry.status+" · "+catalog.items[pet.egg].name,page,"trial-region");
        journalImage(ui,page,artUrl(species.imageUrl||entry.icon)).className="town-pet";
      }else{
        journalProgress(ui,page,pet.progress,800);
        add("div","餵食背包中的裝備，累積 800 點後孵化。",page);
        action(page,"選飼料",()=>{state.feedIndex=index;showPanel();});
      }
    },"持有寵物蛋後可在此孵化，使用背包裝備餵食。");
  }
  if (mode === "appraise") {
    btn("交易與商店",()=>openPanel("trade"),banner);
    const entries=Object.entries(hero.bag).map(([id,count])=>{
      const i=catalog.items[id];
      return {id,title:i.name+(i.enhance?" +"+i.enhance:""),status:"持有 "+count,icon:i.icon};
    });
    return serviceDesk(ui,state,"appraise",entries,(page,entry)=>{
      const facts=itemFactGroups(entry.id,true);
      heading(page,entry,entry.status);
      add("div",facts["概要"][0],page,"trial-region");
      const detail=add("div","",page,"town-facts");
      for(const [label,lines] of Object.entries(facts)){
        if(label==="概要" || !lines.some(Boolean))continue;
        const open=label==="能力與詞條" || label==="效果";
        const group=open?detail:infoFold(detail,label);
        displayFacts(group,lines);
      }
    },"背包裡沒有可鑑定的物品。");
  }
  if (mode === "story") {
    const chapters=townData.chapters.map((chapter,index)=>{
      const {id,title,nodes}=chapter,previous=townData.chapters[index-1];
      const unlocked=!previous || hero.storyFinished[previous.id] ||
        hero.storyPages[previous.id]>=previous.nodes.length;
      const cursor=hero.storyPages[id]||0;
      // The prologue opens in darkness. Use the first lit scene for the cover only.
      const cover=id==="chapter-prologue"
        ? nodes.find(node=>node.backgroundUrl && node.backgroundUrl!==nodes[0].backgroundUrl)
        : nodes[0];
      return {id,title,chapter,cursor,unlocked,icon:artUrl(cover?.backgroundUrl)||villageArt("room","story"),
        status:!unlocked?"未解鎖":cursor>=nodes.length?"已讀完":cursor+" / "+nodes.length};
    });
    return serviceDesk(ui,state,"story",chapters,(page,entry)=>{
      const {id,title,chapter,cursor,unlocked}=entry;
      const total=chapter.nodes.length,node=chapter.nodes[cursor];
      const reading=state.readChapter===id && node && unlocked;
      add("small",title+" · "+(reading?"第 "+(cursor+1)+" / "+total+" 幕":total+" 幕"),page);
      if(!reading){
        journalImage(ui,page,entry.icon).className="town-scene";
        if(!unlocked)return add("div","讀完前一章即可解鎖。",page);
        journalProgress(ui,page,cursor,total);
        action(page,!node?"重新閱讀":cursor?"繼續閱讀":"閱讀",()=>{
          state.readChapter=id;
          if(!node){
            hero.storyFinished[id]=true;
            hero.storyPages[id]=0;
            return done("");
          }
          showPanel();
        });
        return;
      }
      const speaker=townData.actors.find(a=>a.id===node.npcId);
      if(node.backgroundUrl)journalImage(ui,page,artUrl(node.backgroundUrl)).className="town-scene";
      add("strong",node.nameOverride||speaker?.name||(node.npcId==="player"?hero.name:title),page);
      add("div",node.text||(node.type==="battle"?"遭遇小史，這場劇情戰以敗北收場。":""),page,"town-dialogue");
      const actions=add("div","",page,"quest-actions town-actions");
      btn("‹ 章節",()=>{state.readChapter=null;showPanel();},actions);
      btn(cursor+1===total?"讀完":"下一幕",()=>{
        hero.storyPages[id]=cursor+1;
        if(cursor+1>=total)hero.storyFinished[id]=true;
        done("");
      },actions);
    },"沒有可閱讀的章節");
  }
}
