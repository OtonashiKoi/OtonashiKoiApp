// The field, town and service use the same counting rule. Equipped slots
// never appear in bag. Identical cards are stacks even though typed equipment.
globalThis.StoryStorage=(()=>{
  const limits={C:300,B:500,A:800,S:1200,SS:1500};
  const base=tier=>Object.hasOwn(limits,tier)?limits[tier]:150;
  function units(item,n){
    if(!Number.isSafeInteger(n)||n<=0||["job_badge","pet","pet_egg","title","collection","collectible"].includes(item?.type)||
       ["job_eq","title_eq","anchor"].includes(item?.slot))return 0;
    return item?.type==="equipment"&&!item.cardOf?n:1;
  }
  function used(h,items){
    let total=0;
    for(const [id,n] of Object.entries(h?.bag||{}))total+=units(items[h.variants?.[id]?.baseId||id],n);
    return total;
  }
  function category(base,item,gems){
    if(item?.cardOf)return "card";
    if(gems.includes(base)||base.startsWith("element-stone-")||Object.hasOwn(FieldLoot.metals,base))return "gem";
    if(FieldLoot.materials[base]?.rarity===2)return "rare";
    return "general";
  }
  // Only plain stacks belong in a special vault. An equipped copy of a
  // card is separate from the remaining copies in the character's bag.
  function specialStacks(h,items,gems){
    const stacks=[];
    for(const [id,qty] of Object.entries(h.bag)){
      if(h.variants?.[id] || !Number.isSafeInteger(qty) || qty<=0)continue;
      const item=items[id];
      if(item?.locked||!units(item,qty))continue;
      if(!item&&!gems.includes(id)&&!Object.hasOwn(FieldLoot.metals,id)&&!Object.hasOwn(FieldLoot.materials,id))continue;
      const section=category(id,item,gems);
      if(section!=="general")stacks.push({item:id,qty,section});
    }
    return stacks;
  }
  return {base,units,used,category,specialStacks,max:2000,step:20,general:60};
})();
