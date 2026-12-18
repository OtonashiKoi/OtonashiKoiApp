// Shared by the browser's local fallback and the authoritative room settlement.
globalThis.FieldLoot=(()=>{
  // The reduced field and replay catalogs keep slot, but omit weapon type.
  // Only real shields may enter the off-hand slot. Keep historical item IDs
  // for escrow returns, item inspection and existing enchanted instances.
  const shields=new Set([
    "4a7c2dd6-1d33-4613-a5aa-913924d12eed", // 木盾
    "dcb0ab95-aff6-4961-ae44-79bd49a2f0e8", // 鐵盾
    "3824e2ac-5781-422e-a1d2-881e44ca7a28", // 鋼盾
  ]);
  const isShield=id=>shields.has(id);
  const retiredWeapon=(id,item)=>item?.slot==="shield" && !isShield(item.baseId||id);
  function restoreShieldSlot(h){
    const id=h?.gear?.shield;
    if(!id || isShield(h.variants?.[id]?.baseId||id))return h;
    const bag={...h.bag},gear={...h.gear};
    bag[id]=(bag[id]??0)+1;
    delete gear.shield;
    h.bag=bag;h.gear=gear;
    return h;
  }
  const petsOpen=false;
  const suspendedPet=item=>!petsOpen && (item?.type==="pet_egg" || item?.type==="pet");
  const zones={
    beginner:{values:[8,20,200],gear:.04,gem:.06,tier:"D"},normal:{values:[14,35,300],gear:.03,gem:.05,tier:"C"},
    mid:{values:[22,55,500],gear:.02,gem:.04,tier:"C"},ancient_city:{values:[35,85,800],gear:.008,gem:.03,tier:"B"}
  };
  const prices={D:150,C:400,B:1000,A:2500,S:5000};
  const metals={
    "ore-silver":{name:"銀錠",tier:"B",price:1000,rate:.003},
    "ore-gold":{name:"金錠",tier:"A",price:5000,rate:.0008},
    "ore-platinum":{name:"白金錠",tier:"S",price:20000,rate:.0002}
  };
  // Outdoor 小金 and 中金 share the boss flag, but are not ticketed arenas.
  const arena=id=>[9,22,33].includes(Number(id));
  const materials=Object.create(null);
  const special={9:[1500,3000,10000],22:[300,650,2400],33:[3500,7000,25000],
    16:[360,900,2700],23:[90,195,720]};
  function register(monsters){
    for(const [id,list] of Object.entries(MonsterMaterials)){
      const zone=monsters[id].zone;
      const values=special[id]??zones[zone].values;
      list.forEach((item,i)=>materials[item.id]={...item,zone,price:values[i],rarity:i});
    }
  }
  // Replace the outdoor coin bags too. Existing bags in saves remain usable.
  const coinBags=new Set(["1854a2b1-a569-4604-802d-9171f480a9ae","71aaa3a2-abb9-4b01-b024-16e553b08840","63ca559b-ca12-4835-a48d-2150e366f60e"]);
  function roll(id,m,items,gems,award,options={}){
    const {lord=false,rare=false,elite=false,golden=false,boost=1,rareBonus=1}=options;
    const factor=boost*(rare&&lord?1.5:1);
    // The party bonus is relative to the normal roll, including shiny and
    // blessing modifiers. It never changes gear rolls or material quantities.
    const arenaBoss=arena(id),boss=lord||arenaBoss,shiny=lord&&rare;
    const size=boss && Number.isSafeInteger(options.partySize)?Math.max(1,Math.min(4,options.partySize)):1;
    const party=[1,1.005,1.01,1.02][size-1];
    const valuableFactor=factor*party;
    // Shiny odds below already include the upgrade. Apply the original 1.5x
    // only to the other loot tables (materials, ingots and bonus items).
    const zone=zones[m.zone];
    // One base card rate for wild monsters, all lords and ticketed bosses.
    const cardRate=.001;
    const gemRate=boss ? (shiny ? 1 : .5) : zone.gem*(elite ? 3 : golden ? 2 : 1);
    // Story uses a single zone gem roll, only shiny lords guarantee a gem.
    if(Math.random()<gemRate*boost*party)award(gems[zone.tier]);
    const pool=[];
    for(const [key,pct] of m.drops){
      if(coinBags.has(key)||retiredWeapon(key,items[key]))continue;
      const item=items[key];
      if(item?.type==="equipment" && !item.cardOf){
        if(pct>0)pool.push([key,pct]);
      }else if(item?.cardOf){
        if(pct>0 && Math.random()<cardRate*boost*party*rareBonus)award(key);
      }else{
        const valuable=item?.type==="pet_egg" || key.startsWith("element-stone-");
        if(Math.random()*100<pct*(lord?2:1)*(valuable?valuableFactor:factor)*(pct<=5?rareBonus:1) && !suspendedPet(item))award(key);
      }
    }
    // Decide the number of pieces first. Original rates only weight the picks.
    let count=boss ? 1+Number(Math.random()<(shiny ? .5 : .25)*boost) :
      Number(Math.random()<zone.gear*(elite ? 5 : golden ? 2 : 1)*boost);
    while(count-->0 && pool.length){
      // Sunny fields roll a tier per piece. Keep the monster's relative
      // weights within it, falling back to remaining gear if exhausted.
      let choices=pool;
      if(m.zone==="mid" && !arenaBoss){
        const tier=Math.random()<(lord ? .20 : .06) ? "B" : "C";
        const matching=pool.filter(([key])=>items[key].tier===tier);
        if(matching.length)choices=matching;
      }
      let pick=Math.random()*choices.reduce((sum,[,weight])=>sum+weight,0);
      let i=0;
      while(i+1<choices.length && (pick-=choices[i][1])>=0)i++;
      const [key]=choices[i];
      pool.splice(pool.indexOf(choices[i]),1);
      award(key);
    }
    if(options.materials===false)return;
    // Each grade is independent. Only quantities inherit former gold bonuses.
    const rates=boss||special[id]?[1,.35,.05]:[.60,.20,.02];
    const amount=(lord?10:1)*(options.quantity??1);
    for(const [i,entry] of MonsterMaterials[id].entries()){
      if(Math.random()>=rates[i]*(i===2?valuableFactor:factor))continue;
      const qty=Math.floor(amount)+Number(Math.random()<amount%1);
      award(entry.id,qty);
    }
    let draw=Math.random();
    for(const [key,metal] of Object.entries(metals)){
      draw-=metal.rate*valuableFactor;
      if(draw<0){award(key);break;}
    }
  }
  // Use the merchant's total, then round down once for the whole stack.
  function gatherCap(item,qty){
    return Math.min(1000000,Math.floor(materials[item].price*qty*3/2));
  }
  return {isShield,retiredWeapon,restoreShieldSlot,gemTier:zone=>zones[zone].tier,petsOpen,suspendedPet,prices,metals,roll,materials,register,gatherCap};
})();
if(typeof document!=="undefined" && typeof catalog!=="undefined"){
  FieldLoot.register(catalog.monsters);
  for(const m of Object.values(catalog.monsters))
    m.drops=m.drops.filter(([id])=>!FieldLoot.retiredWeapon(id,catalog.items[id]));
  for(const {id,name,monster,icon,price,rarity} of Object.values(FieldLoot.materials)){
    catalog.items[id]={name,icon,type:"monster_material",rarity,
      description:monster+" · "+["常見","少見","稀有"][rarity]+"素材 · 商店售價 "+price.toLocaleString()+" 金"};
  }
  function ingotIcon([top,face,edge]){
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" shape-rendering="crispEdges">'+
      '<path fill="#392838" d="M1 13L15 6L21 8L23 15L9 22L1 19Z"/>'+
      '<path fill="'+edge+'" d="M8 15L20 9L22 14L9 20Z"/>'+
      '<path fill="'+face+'" d="M2 18L3 13L8 15L9 20Z"/>'+
      '<path fill="'+top+'" d="M3 13L15 7L20 9L8 15Z"/>'+
      '<path fill="#fff" d="M6 13L13 9L14 10L8 14ZM17 8H19V10H17ZM6 3H7V10H6ZM3 6H10V7H3Z"/></svg>';
    return "data:image/svg+xml,"+encodeURIComponent(svg);
  }
  const palettes={B:["#f5ffff","#adbed8","#687495"],A:["#fff489","#ffba27","#ce6515"],S:["#fffaff","#9cf4fd","#9071d8"]};
  for(const [id,{name,price,tier}] of Object.entries(FieldLoot.metals)){
    catalog.items[id]={name,tier,type:"precious_metal",icon:ingotIcon(palettes[tier]),
      description:"貴金屬 · 雜貨店或鐵匠鋪可售 "+price.toLocaleString()+" 金"};
  }
}
