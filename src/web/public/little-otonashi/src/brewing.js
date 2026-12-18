// Local additions to the imported recipes. The browser and the settlement
// service both resolve the same costs, quantities and existing red-potion IDs.
globalThis.StoryBrewing = (()=>{
  const manaMedium="field-mana-medium", manaLarge="field-mana-large";
  function recipes(mediumHeal,largeHeal){
    function brew(id,output,base,materials){
      return {id,category:"potions",goldCost:100,
        inputs:[{itemId:base,quantity:2},...materials.map(([itemId,quantity])=>({itemId,quantity}))],
        outputs:[{itemId:output,quantity:2}]};
    }
    return [
      brew("brew-mana-medium",manaMedium,"field-mana-potion",[["produce-0-0",3]]),
      brew("brew-herbal-large",largeHeal,mediumHeal,[["produce-24-0",2],["produce-13-0",2]]),
      brew("brew-mana-large",manaLarge,manaMedium,[["produce-18-0",2],["produce-10-1",1]])
    ];
  }
  // The server catalog omits the category, but shares these recipe IDs.
  const batchLimit=id=>/^(?:brew-|craft-gem-|craft-element-)/.test(id)?99:1;
  return {recipes,mediumPrice:120,batchLimit};
})();
if(typeof document!=="undefined"){
  catalog.shop[mediumHealId]=StoryBrewing.mediumPrice;
  const brews=StoryBrewing.recipes(mediumHealId,largeHealId);
  townData.recipes=[...brews,...townData.recipes.filter(r=>r.id!=="brew-large" && !brews.some(b=>b.id===r.id))];
}
