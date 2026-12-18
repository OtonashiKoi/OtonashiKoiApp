// Story's independent JOB track. Run the same code in the browser and in
// settlement. Leave the shared Paradise badge system and its saves untouched.
globalThis.StoryJobs=(()=>{
  const cap=30, transfer=40;
  const promotionOpen=cap>=transfer;
  const baseStats=["str","agi","vit","int","dex","luk"];
  function grantBasePoints(h,levels=1){
    h.statusPoints=(h.statusPoints??0)+2*levels;
  }
  // A manual allocation is tracked separately from the old automatic roll.
  // Only convert a complete, balanced ledger. No rolls remain on a second pass.
  function refundRolls(h){
    if(!h?.allocatedAttrs||!h.attributes||!Number.isSafeInteger(h.level))return 0;
    const free=h.statusPoints??0;
    if(!Number.isSafeInteger(free)||free<0)return 0;
    let total=free,refund=0;
    const next={};
    for(const key of baseStats){
      const n=h.attributes[key],paid=h.allocatedAttrs[key]??0;
      if(!Number.isSafeInteger(n)||!Number.isSafeInteger(paid)||paid<0||n<paid+1)return 0;
      next[key]=paid+1;
      total+=n-1;
      refund+=n-next[key];
    }
    if(!refund||total!==2*(h.level-1)||refund>h.level-1)return 0;
    h.attributes=next;
    h.statusPoints=free+refund;
    return refund;
  }
  // Monster ID -> solo JOB. BASE keeps the existing catalog value.
  const values=Object.freeze({
    0:32, 2:56, 3:50,
    18:74, 19:118, 20:80, 21:162, 22:520, 23:360, 24:135, 25:125,
    5:475, 6:294, 7:580, 8:410, 9:3600, 10:320, 11:423, 12:225,
    13:465, 14:335, 15:405, 16:1150,
    26:910, 27:980, 28:825, 29:1110, 30:1210, 31:1540, 32:1480, 33:13200,
  });
  const promotions={
    job_swordsman_v1: {id:"job_holyblade_t2_v1",quest:"1768251b-0f40-4de2-ba5a-3bbd9c1209b9"},
    job_warrior_v1: {id:"job_berserker_t2_v1",quest:"7434396a-7637-409f-8046-3624a83e4342"},
    job_dwarf_warrior_v1: {id:"job_dwarflord_t2_v1",quest:"2f29610e-c779-4053-bd3b-eb4a18c91687"},
    job_rogue_v1: {id:"job_shadowdancer_t2_v1",quest:"d3df88a7-18c3-4d03-a31b-0a757a035b9c"},
    job_mage_v1: {id:"job_elementalist_t2_v1",quest:"98ee72c4-d77c-4617-8a52-abae8fb1159a"},
    job_healer_v1: {id:"job_spiritmaster_t2_v1",quest:"df21910a-2ed5-4ff7-a074-95d65749ab95"},
    job_archer_v1: {id:"job_sniper_t2_v1",quest:"feb767c2-b9eb-4a63-8d34-1ab6d4eeeede"},
    job_tactician_v1: {id:"job_sage_t2_v1",quest:"2587bd3c-4453-422f-acd1-982311fbde0b"},
    job_bard_v1: {id:"job_minstrel_t2_v1",quest:"72cddf5d-803d-4e70-a816-79f73fda5593"},
    job_barrier_mage_v1: {id:"job_sanctum_t2_v1",quest:"89d7c3d7-6074-4202-b805-6247473c09bf"},
    job_gambler_v1: {id:"job_dicegod_t2_v1",quest:"b34246b2-a661-483b-a752-61fa4d71c2a0"},
  };
  const badges=new Set([...Object.keys(promotions),...Object.values(promotions).map(q=>q.id)]);
  const totals=[0,0],legacy=[0,0];
  for(let lv=1;lv<cap;lv++){
    const n=lv-1;
    totals.push(totals[lv]+Math.round((60+35*n+6*n**3)/10)*10);
    if(lv<20)legacy.push(legacy[lv]+2+lv);
  }
  const threshold=level=>totals[Math.max(1,Math.min(cap,level))];
  // Old saves contain cumulative encounters. Preserve the attained level
  // and fraction, including the old cap. Never spend overflow from a capped job.
  function fromLegacy(raw){
    const old=Math.max(0,Number(raw)||0);
    let lv=1;
    while(lv<20 && old>=legacy[lv+1])lv++;
    if(lv===20)return totals[20];
    return totals[lv]+Math.floor((old-legacy[lv])*(totals[lv+1]-totals[lv])/(lv+2));
  }
  function read(h,id){
    // Keep historical XP in storage. Only the playable track is capped.
    const xp=Math.min(totals[cap],h.jobXp?.[id]??fromLegacy(h.badgeExp?.[id]));
    let level=1;
    while(level<cap&&xp>=totals[level+1])level++;
    const atMax=level===cap;
    return {level,maxLevel:cap,exp:xp,atMax,expIntoLevel:atMax?0:xp-totals[level],
      expToNext:atMax?0:totals[level+1]-totals[level],canTransfer:promotionOpen&&level>=transfer};
  }
  function add(h,id,amount){
    if(!badges.has(id)||!Number.isSafeInteger(amount)||amount<=0)return 0;
    const before=read(h,id);
    if(before.atMax)return 0;
    const delta=Math.min(amount,totals[cap]-before.exp);
    (h.jobXp??={})[id]=before.exp+delta;
    const level=read(h,id).level;
    // Keep the legacy 10/20 stat breakpoints. This projection never drives
    // the JOB meter after the first award.
    h.badgeExp??={};
    h.badgeExp[id]=Math.max(h.badgeExp[id]||0,legacy[Math.min(20,level)]);
    return delta;
  }
  function share(typeId,flags={},size=1,index=0){
    const base=values[typeId]||0;
    const total=flags.lord?base*15:flags.elite?base*3:flags.golden?base*2:base;
    return Math.floor(total/size)+Number(index<total%size);
  }
  return {cap,transfer,promotionOpen,grantBasePoints,refundRolls,values,promotions,badges,threshold,read,add,share};
})();
if(typeof catalog!=="undefined"){
  for(const m of Object.values(catalog.monsters))m.jobExp=StoryJobs.values[m.id];
}
