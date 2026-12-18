// The field, HUD and guild all use the same playable badge registry.
const firstBadges = new Map(Object.values(rules.BASE_JOBS).map(job => [job.badgeId, job.name]));
// Apply the horizontal game's main-hand rule before building trial and field tables.
for (const q of townData.jobs) {
  if (q.rewardItemId==="job_tactician_v1" || q.rewardItemId==="job_sage_t2_v1")
    q.unlockWeaponTypes=["sword_1h"];
}
const jobWeaponTypes = new Map(townData.jobs.filter(q => firstBadges.has(q.rewardItemId))
  .map(q => [q.rewardItemId, q.unlockWeaponTypes]));
const secondJobs = new Map(townData.jobs.filter(q => q.isT2Trial && firstBadges.has(q.unlockRequireItemIds[0]))
  .map(q => [q.rewardItemId, q]));
const transferSP = 5;
function baseBadgeId(id) {
  return secondJobs.get(id)?.unlockRequireItemIds[0] || id;
}
for (const id of secondJobs.keys()) {
  firstBadges.set(id, catalog.items[id].name.replace(/徽章$/, ""));
  jobWeaponTypes.set(id, jobWeaponTypes.get(baseBadgeId(id)));
}
// Rescue is governed by the shared spirit state, independent of skill rank.
const spiritMaster = catalog.items.job_spiritmaster_t2_v1;
spiritMaster.jobSkills = [...spiritMaster.jobSkills,
  {key:"spirit_revive_player",name:"復活隊友",description:"消耗在場的聖靈，復活附近隊友並回復 30% HP。",procEffects:[],fixedRank:true},
  {key:"spirit_revive_self",name:"召回聖靈",description:"消耗聖靈後，等待 60 秒可再次召回。",procEffects:[],fixedRank:true},
];
function canUseJobWeapon(id, weapon) {
  const types = jobWeaponTypes.get(id);
  return !!types && weapon !== "unarmed" && (types.length === 0 || types.includes(weapon));
}
// Percentages apply once to the equipped badge, including inherited professions.
// Primary power is tuned per action and already includes the role's DPS budget.
const badgeRoles={
  heavy:{name:"重裝近戰",hp:150,physical:150,magic:90,resist:60,damage:120},
  agile:{name:"敏捷近戰",hp:110,physical:100,magic:90,resist:20,damage:130},
  ranged:{name:"遠程物理",hp:100,physical:100,magic:100,resist:10,damage:100},
  caster:{name:"遠程法術",hp:85,physical:75,magic:130,resist:0,damage:110},
  none:{hp:100,physical:100,magic:100,resist:0,damage:100},
};
const badgeRoleKeys=new Map([
  ["job_swordsman_v1","heavy"],["job_warrior_v1","heavy"],["job_dwarf_warrior_v1","heavy"],
  ["job_tactician_v1","heavy"],["job_rogue_v1","agile"],
  ["job_archer_v1","ranged"],["job_gambler_v1","ranged"],
  ["job_mage_v1","caster"],["job_healer_v1","caster"],["job_bard_v1","caster"],["job_barrier_mage_v1","caster"],
]);
function badgeRole(id){
  return badgeRoles[badgeRoleKeys.get(baseBadgeId(id))] || badgeRoles.none;
}
// These overrides apply to the exact badge, not to other jobs sharing
// its role or to a later promotion. Keep party buffs and SP independent.
const firstJobProfiles={
  job_warrior_v1:{...badgeRoles.heavy,hp:165,physical:165,magic:100},
  job_tactician_v1:{...badgeRoles.heavy,hp:130,physical:125,magic:85,outgoing:78},
  job_archer_v1:{...badgeRoles.ranged,outgoing:92},
};
function badgeProfile(id){
  return firstJobProfiles[id] ?? badgeRole(id);
}
function jobWeaponLabel(id) {
  return jobWeaponTypes.get(id)?.map(w => passiveWeaponNames[w]).join("／") || "任一主武器";
}
function skillReachLabel(id, sk) {
  if(sk.normalBow)return "前方 "+shotRanges.bow+" 單位 · 每箭命中第一隻";
  return [skillBaseReach(id,sk),techniqueAreaLabel(sk.key)].filter(Boolean).join(" · ");
}
function skillBaseReach(id, sk) {
  if (sk.key === "spirit_revive_player") return "附近隊友";
  if (sk.move) return "位移";
  if (partyPulses[sk.key]) return "自身與 "+partyPulseRadius+" 單位內隊友";
  if (!sk.range) return "自身";
  if(sk.key==="barrier_mage_barrier")return "近身布陣 · 身後 22 至前方 78";
  const weapon = equippedFamily();
  if (!canUseJobWeapon(id,weapon) && jobWeaponTypes.get(id)?.length === 0) return "依主武器射程";
  if (!rangedTechnique(sk,weapon)) return "前方 " + sk.range + " 單位" +
    (meleeFamilies.has(weapon) ? " · 貼身 32 內 +12%（首領 +18%）" : "");
  const types = canUseJobWeapon(id,weapon) ? [weapon] : jobWeaponTypes.get(id);
  if (!types?.length) return "依主武器射程";
  const reaches = types.flatMap(w => weaponMotions[w].map(m => Math.round(techniqueReach(sk,w,m.reach))));
  const lo = Math.min(...reaches), hi = Math.max(...reaches);
  return "前方 " + (lo === hi ? hi : lo + "～" + hi) + " 單位";
}
const characterCap = 50;
const skillRankCap = 10;
function professionProgress(id) {
  return StoryJobs.read(hero,id);
}
const skillPlans = {
  holyblade_pierce:[4,8,175,79], holyblade_bulwark:[3,12],
  dwarflord_quake_strike:[3,8,221,76], dwarflord_mountain_breaker:[4,7,190,78],
  dwarflord_aftershock:[3,6,145,77], spirit_revive_player:[0,0], spirit_revive_self:[0,60],
  ...jobActionPlans,
};
const effectLabels = {
  block_chance_up:"格擋率",combo_damage_up:"連擊傷害",combo_up:"連擊率",stun_chance_up:"命中暈眩率",
  final_damage_up:"最終傷害",dodge_up:"迴避",def_ignore:"無視防禦",heal_over_time:"回復最大 HP",
  party_damage_up:"隊伍傷害",party_boss_damage_up:"隊伍對王傷害",party_monster_def_down:"隊伍無視防禦",
  party_exp_gain_up:"隊伍打怪經驗",party_agi_up:"隊伍敏捷",def_up:"防禦",party_damage_reduction:"隊伍減傷",
  party_crit_damage_reduction:"隊伍重擊減傷",counter_on_dodge:"閃避反擊",crit_rate_up:"爆擊率",
  crit_damage_up:"爆擊傷害",gold_gain_up:"素材數量",rare_drop_rate_up:"稀有掉落率",
  atk_up:"攻擊",def_down:"敵方防禦",invincible_short:"無敵",stun:"暈眩",atk_down:"敵方攻擊",
  hit_down:"敵方命中",final_damage_down:"敵方傷害",damage_reduction:"減傷",hit_up:"命中",
  agi_up:"敏捷",agi_down:"敵方敏捷",luck_up:"幸運",luk_up:"幸運",dodge_down:"敵方迴避",
  damage_taken_up:"敵方受到傷害",force_crit_fail:"使敵方下次攻擊失敗", 
};
const passiveNames={
  job_swordsman_v1:["劍盾格擋","雙持連斬","大劍架勢"],
  job_warrior_v1:["斧盾格擋","雙持破擊","背水狂斧"],
  job_dwarf_warrior_v1:["槌盾格擋","雙持重擊","震盪槌頭"],
  job_rogue_v1:["匕盾格擋","雙刃連擊","輕身步法"],
  job_mage_v1:["魔力格擋","長杖穿透"],job_healer_v1:["治癒光環","祝福光環","杖盾防護"],
  job_archer_v1:["閃避反射","精準射術"],job_tactician_v1:["討伐指揮","看破弱點"],
  job_bard_v1:["旅途歌謠","輕快節拍"],job_barrier_mage_v1:["法杖守勢","防護結界","抗震結界"],
  job_gambler_v1:["幸運一擲","爆擊加注","採集好手","幸運尋寶"],
};
// A promotion keeps all four bindings. Append profession-only actions after them.
for (const id of secondJobs.keys()) {
  const item=catalog.items[id], inherited=catalog.items[baseBadgeId(id)].jobSkills;
  const upgraded=item.jobSkills.find(sk=>sk.key==="dwarflord_quake_strike");
  const extra=item.jobSkills.filter(sk=>!jobActionsByKey.has(sk.key) && sk!==upgraded);
  item.jobSkills=[...inherited.map(sk=>upgraded && sk.key==="dwarf_quake_strike"
    ? {...sk,...upgraded,branches:sk.branches,role:sk.role} : sk),...extra];
}
function professionEffect(id, effect) {
  // Keep 輕身步法 and its existing rank when the second dagger is retired.
  if(baseBadgeId(id)==="job_rogue_v1" && effect.key==="dodge_up")
    return {...effect,condition:{weaponType:"dagger"}};
  // Keep training_0 and the player's investment. This job equips long staves only.
  if (id==="job_mage_v1" && effect.key==="block_chance_up")
    return {...effect,condition:{weaponType:"staff_2h"},params:{...effect.params,value:10}};
  if (id === "job_sniper_t2_v1" && effect.key === "counter_on_dodge")
    return {...effect, params:{...effect.params, value:100}};
  if ((id === "job_spiritmaster_t2_v1" || id === "job_sanctum_t2_v1") &&
      (effect.key === "heal_over_time" || effect.key.startsWith("party_")))
    return {...effect, params:{...effect.params, value:effect.params.value*2}};
  return effect;
}
const skillBooks = new Map();
for (const [id] of firstBadges) {
  const item=catalog.items[id];
  const passives=[...item.passiveEffects||[],...item.combatEffects||[]].map((effect,i)=>({
    key:"training_"+i, name:passiveNames[baseBadgeId(id)][i], effect:professionEffect(id,effect), passive:true,
  }));
  if (id === "job_archer_v1") passives.push({
    key: "training_1", name: "精準射術", passive: true,
    effect: {key:"crit_rate_up", condition:{weaponType:"bow"}, params:{value:5}},
  });
  // Filter after assigning stable training_N IDs. Hidden dual-wield ranks
  // cost zero SP in spentTotal and cannot activate, even during a trial.
  const available=passives.filter(node=>!node.effect.condition?.all?.some(
    part=>part.any?.some(req=>req.weaponType?.startsWith("offhand_"))));
  skillBooks.set(id,[...available,...item.jobSkills]);
}
// Attack I is the starting action. Fixed rescue actions still follow their
// own spirit rules. Every other node, including passives, starts at zero.
function talentKey(sk,side){return (sk.key==="dwarflord_quake_strike"?"dwarf_quake_strike":sk.saveAs||sk.key)+"_path"+side;}
const talentBooks=new Map();
for(const [id,skills] of skillBooks){
  const nodes=new Map();
  for(const sk of skills){
    nodes.set(sk.key,sk);
    sk.branches?.forEach((branch,side)=>{
      const key=talentKey(sk,side);
      nodes.set(key,{key,name:branch.name,description:branch.description,parent:sk,side});
    });
  }
  talentBooks.set(id,nodes);
}
function rankCap(sk){return sk.fixedRank?1:sk.parent?2:skillRankCap;}
function previewingJob(id){
  return typeof guildTrialActive==="function" && guildTrialActive() && hero.gear.job_eq===id;
}
// Old records only stored upgrades above the previously free Lv.1. Preserve
// that base on already invested nodes until refunded. Snapshot those keys on
// first edit, so subsequent purchases never acquire the legacy bonus.
function baseRank(node,ranks){
  if(node.fixedRank || node.role==="attack1")return 1;
  const key=node.saveAs||node.key;
  if(node.parent || !(ranks?.[key]>0))return 0;
  return !ranks.legacyBase || ranks.legacyBase.includes(key) ? 1 : 0;
}
function trainingRank(id,key) {
  const node=talentBooks.get(id)?.get(key);
  if(!node)return 0;
  if(previewingJob(id))return rankCap(node);
  const ranks=hero.skillTraining?.[id];
  return Math.min(rankCap(node),baseRank(node,ranks)+Math.max(0,Math.trunc(ranks?.[node.saveAs||key])||0));
}
function primaryEnabled(id=hero.gear.job_eq){
  return hero.primaryAttackOff?.[id]!==true;
}
function usesPrimary(){
  const id=hero.gear.job_eq;
  return firstBadges.has(id) && primaryEnabled(id) && canUseJobWeapon(id,equippedFamily()) &&
    !!trainingRank(id,catalog.items[id].jobSkills[1].key);
}
function primarySkill(){
  if(!usesPrimary())return null;
  const id=hero.gear.job_eq, raw=catalog.items[id].jobSkills[1];
  return activeAtRank(raw,trainingRank(id,raw.key),id);
}
function learnedJobSkills(id){
  const skills=[];
  if(firstBadges.has(id))catalog.items[id].jobSkills.forEach((raw,slot)=>{
    const rank=trainingRank(id,raw.key);
    // Keep the configured keys stable when buying or refunding another action.
    if(rank)skills[slot]=activeAtRank(raw,rank,id);
  });
  return skills;
}
function spentSP(id,node){
  return previewingJob(id)?0:trainingRank(id,node.key)-baseRank(node,hero.skillTraining?.[id]);
}
function spentTotal(id){
  let used=0;
  for(const node of talentBooks.get(id).values())used+=spentSP(id,node);
  return used;
}
// Retain the starter SP already spent under the old rules, even on a reset.
// New badges always record legacyBase before their very first purchase.
function priorSP(ranks){
  return ranks && (ranks.legacySP || (!ranks.legacyBase && Object.values(ranks).some(n=>n>0))) ? 1 : 0;
}
function availableSP(id) {
  if(previewingJob(id))return 0;
  const points=professionProgress(id).level-1+(hero.jobCarry?.[id]||0)+priorSP(hero.skillTraining?.[id])+(secondJobs.has(id)?transferSP:0);
  return Math.max(0,points-spentTotal(id));
}
const advancedIcons = new Map();
function skillIcon(id, node) {
  if(node?.key==="archer_blast_arrow")return "assets/skill-icons/job_archer_v1-training_1.webp";
  if (!node && secondJobs.has(id)) return catalog.items[id].icon;
  if (node && /^(dwarflord_|spirit_revive_)/.test(node.key)) {
    if (!advancedIcons.has(node.key)) advancedIcons.set(node.key,techniqueFrame(node.key,6).toDataURL());
    return advancedIcons.get(node.key);
  }
  const key = !node ? id : node.passive ? baseBadgeId(id) + "-" + node.key : node.key;
  if(typeof skillArtPack!=="undefined" && Object.hasOwn(skillArtPack,key))return skillArtPack[key];
  return "assets/skill-icons/" + key + ".webp";
}
function describeNode(id, node, rank, includeSpecialty=true) {
  if (node.passive) return { meta: "被動天賦 · 自動生效", effect: passiveText(node, rank) };
  const active = activeAtRank(node, rank, id);
  const linked=typeof comboSkills!=="undefined" && comboSkills.has(active.key);
  const family=equippedFamily();
  const cd=linked || active.role==="attack1" ? meleeDelay(family,active,stats().agi) : active.cooldownTurns;
  const count=linked && canUseJobWeapon(id,family) && meleeLengths[family];
  return {
    meta: (linked ? (count?count+" 段":"依武器連段")+" · 每套 " : "")+
      active.mpCost + " MP　" + skillClockLabel(active,cd) + "　" +
      skillReachLabel(id, active) + " · " + jobWeaponLabel(id),
    effect: [activeText(active),includeSpecialty && techniqueSpecialtyLabel(id,active.key)].filter(Boolean).join(" · "),
  };
}

function hideSkillTip(tip){
  tip.ownerNode?.removeAttribute("aria-describedby");
  tip.ownerNode=null;
  if(tip.hidePopover)tip.hidePopover();
  else tip.hidden=true;
}
function attachTreeTip(button, tip, content, above=false) {
  function hide(){
    if(tip.ownerNode===button)hideSkillTip(tip);
  }
  function show() {
    if (!button.isConnected) return;
    if (tip.ownerNode && tip.ownerNode !== button) tip.ownerNode.removeAttribute("aria-describedby");
    tip.ownerNode = button;
    tip.replaceChildren();
    content(tip);
    button.setAttribute("aria-describedby", tip.id);
    // Measure offscreen. A browser may paint a newly opened popover before
    // the final position is known, particularly while switching shortcuts.
    tip.style.visibility="hidden";
    if (tip.showPopover) tip.showPopover();
    else tip.hidden = false;
    const anchor = button.getBoundingClientRect(), box = tip.getBoundingClientRect();
    const right = anchor.right + 10;
    const left = above ? anchor.left+(anchor.width-box.width)/2 :
      right + box.width <= innerWidth - 8 ? right : anchor.left - box.width - 10;
    const top=above ? anchor.top-box.height-9 : anchor.top;
    tip.style.left = Math.max(8, Math.min(left, innerWidth - box.width - 8)) + "px";
    tip.style.top = Math.max(8, Math.min(top, innerHeight - box.height - 8)) + "px";
    tip.style.visibility="";
  }
  button.onpointerenter = e => { if(e.pointerType !== "touch") show(); };
  button.onpointerleave = hide;
  button.onfocus = () => { if(button.matches(":focus-visible") && button.getAttribute("aria-pressed")!=="true") show(); };
  button.onblur = hide;
}

function skillTreeLock(){
  return typeof cloudExpedition!=="undefined" && cloudExpedition ? "狩獵中 · 回城後可配點" : "";
}
function upgradeLock(id,sk) {
  if(skillTreeLock())return skillTreeLock();
  if(previewingJob(id))return "試用中 · 已滿級";
  const rank=trainingRank(id,sk.key);
  if(rank>=rankCap(sk))return "已滿級";
  if(sk.parent && trainingRank(id,sk.parent.key)<2)return "需"+sk.parent.name+" Lv.2";
  const level=sk.parent?1:Math.max(sk.passive?3:priorSP(hero.skillTraining?.[id])?1:2,2*rank-1);
  if(professionProgress(id).level+(hero.jobCarry?.[id]||0)<level)return "需職業 Lv."+level;
  if(!availableSP(id))return "需要 1 SP";
  return "";
}
function changeTalent(id,sk,delta) {
  if(skillTreeLock())return skillTreeLock();
  if(previewingJob(id))return "試用中無法配點";
  if(id!==hero.gear.job_eq || talentBooks.get(id)?.get(sk.key)!==sk)return "裝備此徽章可配點";
  const paid=spentSP(id,sk);
  if(delta===1){
    const lock=upgradeLock(id,sk);
    if(lock)return lock;
  }else if(delta===-1){
    if(!paid)return "沒有已投入的點數";
    if(trainingRank(id,sk.key)<=2 && sk.branches?.some((_,i)=>trainingRank(id,talentKey(sk,i))))return "請先退還延伸天賦";
  }else return;
  const ranks=hero.skillTraining[id]??={};
  if(!ranks.legacyBase){
    ranks.legacyBase=Object.keys(ranks).filter(k=>ranks[k]>0);
    if(ranks.legacyBase.length)ranks.legacySP=1;
  }
  const savedKey=sk.saveAs||sk.key;
  ranks[savedKey]=paid+delta;
  if(!ranks[savedKey])ranks.legacyBase=ranks.legacyBase.filter(k=>k!==savedKey);
  save();syncHUD();
  return "";
}
function trainSkill(id,key) {
  const node=talentBooks.get(id)?.get(key);
  return !!node && changeTalent(id,node,1)==="";
}
function jobTitle() {
  const id=hero.gear.job_eq;
  return firstBadges.has(id)?firstBadges.get(id)+" Lv."+professionProgress(id).level:"初心者";
}
// First-job power growth per learned rank, before branch bonuses. Inherited kits keep their own progression.
const primaryRankPower={
  swordsman_armor_rend:10,
  warrior_cleave:14,
  dwarf_quake_strike:22,
  rogue_backstab:12,
  mage_mana_burst:7,
  healer_holy_light:23,
  tactician_formation_break:5,
  bard_crescendo:24,
  barrier_mage_barrier:17,
  gambler_ricochet:26,
};
function activeAtRank(raw,rank,id=hero.gear.job_eq) {
  const [baseMp,cooldown,power=0,range=0]=skillPlans[raw.key];
  const extra=Math.max(0,rank-1);
  const effects=raw.procEffects.map(e=>{
    const p=e.params,instant=e.key==="heal_over_time",binary=["stun","invincible_short","force_crit_fail"].includes(e.key);
    const seconds=instant?0:binary?Math.min(3,p.duration.value+.15*extra):2*p.duration.value+.4*extra;
    return {...e,params:{...p,value:binary?p.value:Math.round(p.value*(1+.08*extra)),
      maxValue:p.maxValue && Math.round(p.maxValue*(1+.08*extra)),duration:{value:Number(seconds.toFixed(2))}}};
  });
  // Training increases power, not MP. Apply discounts to the displayed and
  // charged cost before making guild practice free.
  const firstPrimary=raw.role==="attack1" && badgeRoleKeys.has(id);
  const perRank=(firstPrimary ? primaryRankPower[raw.key] : undefined) ?? raw.rankPower ?? 8;
  const action=enhanceJobAction({...raw,rank,firstPrimary,arrow:!!raw.arrow,mpCost:baseMp,cooldownTurns:cooldown,
    power:power?power+perRank*extra:0,range,procEffects:effects},rank,trainingRank(id,talentKey(raw,0)),trainingRank(id,talentKey(raw,1)));
  // Scale secondary damaging skills only. Buffs, healing and gear skills are unchanged.
  if(action.power && raw.role!=="attack1" && !raw.roll) {
    action.power=Math.round(action.power*badgeRole(id).damage/100);
  }
  action.mpCost=previewingJob(id)?0:Math.max(baseMp?1:0,action.mpCost);
  return action;
}
function passivePower(node,rank) {
  if(!rank)return 0;
  const base=node.effect.params?.value??60;
  return Math.round(base*(1+.1*(rank-1))*10)/10;
}
function passiveCondition(e,equipment) {
  const weapon=equipment?equipment.weapon?.weaponType:equippedFamily();
  const shield=equipment?equipment.shield:catalog.items[hero.gear.shield];
  const off=shield?.weaponType||shield?.weapon;
  function matches(c) {
    if(!c)return true;
    if(c.all && !c.all.every(matches))return false;
    if(c.any){
      const offhandBranch=c.any.every(w=>w.weaponType?.startsWith("offhand_"));
      if(offhandBranch?!off?.startsWith("offhand_"):!c.any.some(matches))return false;
    }
    if(c.weaponType && c.weaponType!==weapon && c.weaponType!==off)return false;
    if(c.notWeaponType?.includes(off) || c.equippedSlot==="shield" && (!shield || off))return false;
    if(c.ownerHpBelowPct && hero.hp*100>=playerMaxHp*c.ownerHpBelowPct)return false;
    return true;
  }
  return matches(e.condition) && (e.trigger!=="on_high_hp" || hero.hp*100>playerMaxHp*(e.params.thresholdPct??90));
}
function localTraining(key,equipment) {
  const id=equipment?equipment.job_eq?.itemId:hero.gear.job_eq;
  if(baseBadgeId(id)==="job_tactician_v1" &&
     !canUseJobWeapon(id,equipment?equipment.weapon?.weaponType:equippedFamily()))return 0;
  let value=0;
  for(const node of skillBooks.get(id)||[])if(node.effect?.key===key && passiveCondition(node.effect,equipment))
    value+=passivePower(node,trainingRank(id,node.key));
  return value;
}
const auraKeys=["heal_over_time","party_damage_up","party_boss_damage_up","party_monster_def_down","party_exp_gain_up","party_agi_up","party_damage_reduction","party_crit_damage_reduction"];
function teamTraining(key,equipment) {
  let result=localTraining(key,equipment);
  for(const member of partyState.members) {
    if(member.self || member.room!==roomId)continue;
    const peer=peers.get(member.key);
    if(peer && performance.now()-peer.start<6000)result=Math.max(result,Number(peer.aura?.[key])||0);
  }
  return result;
}
function auraPacket() {
  if(previewingJob(hero.gear.job_eq))return;
  const entries=auraKeys.map(k=>[k,localTraining(k)]).filter(([,v])=>v>0);
  return entries.length?Object.fromEntries(entries):undefined;
}
let nextTrainingHeal=0;
function tickTrainingHeal() {
  if(time<nextTrainingHeal)return;
  nextTrainingHeal=time+5;
  const pct=teamTraining("heal_over_time");
  if(pct && !hero.downed && hero.hp<playerMaxHp){heal(playerMaxHp*pct/100);save();syncHUD();}
}
function activeText(sk) {
  if(sk.fixedRank)return sk.description;
  const c=sk.condition||{},parts=[];
  if(sk.move)parts.push((sk.move.distance<0?"後撤":"前進")+Math.abs(sk.move.distance)+" 單位");
  if(sk.special)parts.push(sk.special);
  if(c.targetStunned || sk.trigger==="on_target_stunned")parts.push("需暈眩目標");
  if(c.stance==="defense")parts.push("需持盾 · 切換防禦姿態");
  if(c.stance==="attack")parts.push("切換攻擊姿態");
  if(c.ownerHpBelowPct)parts.push("HP 低於 "+c.ownerHpBelowPct+"%");
  if(c.weaponType==="dice")parts.push("持骰");
  if(sk.normalBow)parts.push(guildTrialActive()?"地面持弓 · 練習箭矢 ∞":"地面持弓 · 每發消耗 1 支箭");
  else if(sk.arrow)parts.push(sk.mpCost?"地面持弓 · 箭矢 ×1":"地面持弓 · 練習箭矢 ∞");
  if(sk.trigger==="on_dice_one")parts.push("按鍵準備，下次擲出 1 點時重骰");
  if(sk.chance && sk.chance<100)parts.push(sk.chance+"% 成功");
  if(sk.power && !sk.roll)parts.push((typeof comboSkills!=="undefined" && comboSkills.has(sk.key)?"整套合計 ":"造成 ")+sk.power+"% 攻擊傷害");
  for(const {key,params:p} of sk.procEffects){
    const binary=["invincible_short","stun","force_crit_fail"].includes(key);
    const flat=["def_down","def_up","hit_up","hit_down","dodge_down","dodge_up","agi_up","agi_down","luk_up"].includes(key);
    const minus=["atk_down","def_down","dodge_down","hit_down","agi_down","final_damage_down"].includes(key);
    parts.push(effectLabels[key]+(binary?"":(minus?" −":" +")+p.value+(flat?"":"%"))+
      (key==="heal_over_time"?"（立即）":" "+p.duration.value+" 秒")+(p.maxValue?"，可疊至 "+p.maxValue:""));
  }
  return parts.join(" · ");
}
const passiveWeaponNames={sword_1h:"單手劍",sword_2h:"雙手劍",axe_1h:"單手斧",axe_2h:"雙手斧",mace_1h:"單手槌",mace_2h:"雙手槌",dagger:"匕首",bow:"弓",dice:"骰子",staff_1h:"短杖",staff_2h:"長杖"};
function passiveText(sk,rank) {
  const e=sk.effect,v=passivePower(sk,rank),c=e.condition;
  const requirements=[];
  const choices=c?.all||[c];
  for(const part of choices){
    if(!part)continue;
    if(part.weaponType)requirements.push(passiveWeaponNames[part.weaponType]||part.weaponType);
    if(part.equippedSlot==="shield")requirements.push("盾牌");
    if(part.any)requirements.push(part.any.map(w=>passiveWeaponNames[w.weaponType]||"副手武器").filter((v,i,a)=>a.indexOf(v)===i).join("／"));
    if(part.ownerHpBelowPct)requirements.push("HP 低於 "+part.ownerHpBelowPct+"%");
  }
  if(e.trigger==="on_high_hp")requirements.push("HP 高於 "+(e.params.thresholdPct??90)+"%");
  const team=auraKeys.includes(e.key);
  const value=e.key==="counter_on_dodge"?"閃避時反擊，造成 "+v+"% 攻擊傷害":
    e.key==="heal_over_time"?"每 5 秒回復 "+v+"% 最大 HP":
    e.key==="stun_chance_up"?"命中有 "+v+"% 機率暈眩 1 秒":effectLabels[e.key]+" +"+v+"%";
  if(e.key==="rare_drop_rate_up")requirements.push("基礎掉率 5% 以下");
  return [requirements.join("＋"),team?"自身與同圖隊友":"", value].filter(Boolean).join(" · ");
}
function drawSkillTree(body,add,btn,state,render) {
  const equipped=hero.gear.job_eq;
  if(state.treeBadge!==equipped){
    state.treeBadge=equipped;
    state.jobPreview=state.feedback=state.respec=state.switchPath=null;
  }
  if(!firstBadges.has(equipped)){
    add("p",hero.firstProfession || !room.tutorial?"裝備職業徽章後即可查看技能。":"在冒險者公會試用或選擇職業後，即可查看技能。",body,"tree-empty");
    return;
  }
  const parent=baseBadgeId(equipped);
  const id=state.jobPreview===parent?parent:equipped;
  const bp=professionProgress(id),owned=equipped===id,trial=previewingJob(id);
  const readOnly=!owned?"預覽一轉技能 · 切換至二轉可配點":trial?"試用中 · 離開後還原":skillTreeLock();
  if(hero.talentRefundNotice && !trial){
    state.feedback="已退回舊技能點，可重新配點";
    delete hero.talentRefundNotice;
    if(readOnly)notice(state.feedback);
    else save();
  }
  const current=selectedTalentPath(id), paths=talentPathsFor(id), pathLevel=talentLevel(id);
  const bar=add("div","",body,"tree-toolbar");
  if(secondJobs.has(equipped)){
    const select=add("select","",bar);select.setAttribute("aria-label","切換職業階段");
    for(const key of [parent,equipped]){
      add("option",(key===parent?"一轉 · ":"二轉 · ")+firstBadges.get(key),select).value=key;
    }
    select.value=id;
    select.onchange=()=>{
      state.jobPreview=select.value;state.feedback=state.respec=state.switchPath=null;
      render();body.querySelector("select").focus({preventScroll:true});
    };
  }else add("b",firstBadges.get(id),bar,"job-name");
  add("strong","JOB Lv."+bp.level+"／"+bp.maxLevel,bar);
  const xp=add("div","",bar,"tree-xp");
  const fill=add("div","",xp);
  fill.style.width=(bp.atMax?100:Math.min(100,100*bp.expIntoLevel/bp.expToNext))+"%";
  add("small",bp.atMax?"已滿級":bp.expIntoLevel+" / "+bp.expToNext,xp);
  const route=add("span",current?.name || (pathLevel<5?"Lv.5 開放流派":"選擇流派"),bar,"tree-path-name");
  if(current && !talentGearReady(current)){
    route.classList.add("mismatch");
    route.textContent+=" · 缺少裝備";
  }
  if(owned){
    const enabled=primaryEnabled(id);
    const main=btn("主攻 Ⅰ "+(enabled?"開":"關"),()=>{
      if(hero.gear.job_eq!==id || skillTreeLock())return;
      if(p.melee || p.at>0 || weaponCast)return notice("請在收招後切換");
      const off={...hero.primaryAttackOff};
      if(enabled)off[id]=true;
      else delete off[id];
      hero.primaryAttackOff=off;
      bufferedAction=null;
      for(const [code,action] of held)if(isAttack(action))held.delete(code);
      buttons();save();syncHUD();render();
    },bar,"primary-toggle");
    main.id="primary-toggle";
    main.disabled=!!skillTreeLock();
    main.setAttribute("role","switch");
    main.setAttribute("aria-checked",String(enabled));
    main.title="主武器符合時，以攻擊 Ⅰ 取代普通攻擊。關閉可改回普攻。";
    add("span",trial?"試用中":availableSP(id)+" SP",bar,"tree-sp");
  }
  const tip=add("aside","",body,"talent-tooltip");
  tip.id="talent-hover";tip.setAttribute("role","tooltip");tip.setAttribute("popover","manual");
  if(!tip.showPopover)tip.hidden=true;
  const scroll=add("div","",body,"tree-scroll");
  const board=add("div","",scroll,"star-tree");
  const wires=document.createElementNS("http://www.w3.org/2000/svg","svg");
  wires.setAttribute("viewBox","0 0 1000 500");
  wires.setAttribute("preserveAspectRatio","none");
  wires.setAttribute("aria-hidden","true");
  board.append(wires);
  function wire(from,to,level,points){
    const edge=document.createElementNS(wires.namespaceURI,"polyline");
    edge.setAttribute("points",points.map(([x,y])=>x+","+y).join(" "));
    edge.setAttribute("class",level);
    edge.dataset.from=from;edge.dataset.to=to;wires.append(edge);
  }
  function position(el,[x,y]){
    el.style.left=(x/10)+"%";el.style.top=(y/5)+"%";
    return el;
  }
  function art(host,url,cls){
    const image=add("img","",host,cls);
    image.src=url;image.alt="";image.draggable=false;
  }
  const root=[500,54];
  art(position(add("div","",board,"star-badge"),root),skillIcon(id));
  const roles={move:"位移",attack1:"攻擊 Ⅰ",attack2:"攻擊 Ⅱ",support:"輔助"};
  function rerender(key){
    const x=scroll.scrollLeft,y=body.scrollTop;
    render();
    body.querySelector(".tree-scroll").scrollLeft=x;
    body.scrollTop=y;
    body.querySelector('[data-node="'+key+'"]')?.focus({preventScroll:true});
  }
  function tierButton(path,step,i,point,prev){
    const selected=path.key===current?.key;
    const earned=pathLevel>=step.level,open=selected && earned;
    const ready=talentGearReady(path),key=path.key+"-"+step.level;
    const requirement=passiveWeaponNames[path.weapon]+(path.shield?"＋盾牌":"");
    const lock=readOnly||talentPathBlock(id,path);
    const preview=owned && !ready ? " · 裝備未符合" : "";
    const pending=state.switchPath===path.key;
    const message=!earned?"需職業 Lv."+step.level:selected?(ready?"已啟用":"需裝備"+requirement):lock||"選擇「"+path.name+"」 · 不消耗 SP"+preview;
    const before=i?path.key+"-"+path.steps[i-1].level:id;
    wire(before,key,open?"live":earned?"available":"pending",i?[prev,point]:[root,[point[0]<500?235:765,54],point]);
    const tile=position(btn("",()=>{
      state.respec=null;
      if(!earned || selected || lock){
        state.switchPath=null;state.feedback=message;rerender(key);return;
      }
      if(current && !pending){
        state.switchPath=path.key;state.feedback=null;rerender(key);
        body.querySelector(".confirm-tree")?.focus({preventScroll:true});return;
      }
      choose(path,key);
    },board,"path-gem"),point);
    tile.dataset.node=key;
    tile.dataset.path=path.key;
    tile.dataset.level=step.level;
    tile.setAttribute("aria-pressed",String(open));
    tile.setAttribute("aria-label",[path.name,step.level+" 級",i?step.name:path.passive,message].join(" "));
    tile.classList.toggle("keystone",!i);
    tile.classList.toggle("ultimate",i===path.steps.length-1);
    tile.classList.toggle("inactive",open && !ready);
    tile.classList.toggle("can-choose",earned && !selected && !lock);
    tile.classList.toggle("locked",!earned);
    if(!i){
      const name=add("span",path.name,tile,"path-label");
      add("small",requirement,name);
    }
    const icon=add("span","",tile,"node-art");
    art(icon,i?step.icon:path.icon);
    add("small","Lv."+step.level,icon,"node-rank");
    add("b",i?step.name:path.passive,tile,"node-name");
    attachTreeTip(tile,tip,box=>{
      add("strong",i?step.name:path.passive,box);
      add("small",path.name+" · "+requirement+" · 職業 Lv."+step.level,box);
      add("p",(i?"":step.name+"　")+step.text,box);
      add("small",message,box);
    });
  }
  function choose(path,key){
    state.switchPath=null;
    if(!readOnly && !skillTreeLock() && chooseTalentPath(id,path)){
      state.feedback=path.name+(talentGearReady(path)?" 已啟用":" · 裝備符合後啟用");
    }else state.feedback=readOnly||talentPathBlock(id,path);
    rerender(key);
  }
  for(const [i,path] of paths.entries()){
    let prev=root;
    path.steps.forEach((step,k)=>{
      const point=[i?904:96,[112,228,333,438][k]];
      tierButton(path,step,k,point,prev);
      prev=point;
    });
  }
  function tile(node,point,style){
    const rank=trainingRank(id,node.key),cap=rankCap(node),paid=spentSP(id,node);
    const lock=readOnly||upgradeLock(id,node);
    const label=node.parent?"延伸":node.passive?"被動":roles[node.role]||"二轉";
    function adjust(step){
      if(readOnly)return;
      const reason=changeTalent(id,node,step);
      state.respec=state.switchPath=null;
      state.feedback=reason||node.name+"　"+(step<0?"退回 1 SP":rank?"強化至 Lv."+(rank+1):"已學習");
      rerender(node.key);
    }
    const tile=position(btn("",()=>adjust(1),board,"talent-tile "+style),point);
    tile.dataset.node=node.key;
    tile.classList.toggle("learned",rank>0);
    tile.classList.toggle("spent",paid>0);
    tile.classList.toggle("locked",!rank && !!lock);
    tile.classList.toggle("mastered",rank===cap);
    tile.setAttribute("aria-label",[label,node.name,rank+"／"+cap,lock].join(" "));
    tile.oncontextmenu=e=>{e.preventDefault();adjust(-1);};
    tile.onkeydown=e=>{if(e.key==="Backspace" || e.key==="-"){e.preventDefault();e.stopPropagation();adjust(-1);}};
    const face=add("span","",tile,"node-art");
    art(face,skillIcon(id,node.parent||node));
    if(node.parent)art(face,skillIcon(id,{key:extensionEmblem(node)}),"node-mark");
    add("small",rank+"/"+cap,face,"node-rank");
    add("b",node.name,tile,"node-name");
    const slot=catalog.items[id].jobSkills.indexOf(node);
    if(slot>=0){
      const learned=owned && rank && (slot!==1 || usesPrimary());
      const action=slot===1?"attack":skillSlotActions[slot];
      const role=add("span",label,tile,"node-role");
      if(learned){
        const key=add("kbd",actionHint(action),role);
        key.dataset.hint=action;
        bindTreeAction(tile,action);
      }
    }
    attachTreeTip(tile,tip,box=>{
      add("strong",node.name+"　"+rank+"／"+cap,box);
      if(node.parent){
        add("small",node.parent.name+" · 延伸天賦",box);
        add("p","每級　"+node.description,box);
        add("small",node.parent.name+" Lv.2 解鎖",box);
      }else{
        const info=describeNode(id,node,rank||1);
        add("small",label+" · "+info.meta,box);
        add("p",info.effect,box);
        if(rank && rank<cap){
          const next=describeNode(id,node,rank+1,false);
          add("p","下級　"+next.effect,box);
          if(!node.passive)add("small",next.meta,box);
        }
      }
      add("small",lock||(rank?"強化 1 SP":"學習 1 SP"),box);
    });
    return rank?"live":lock?"pending":"available";
  }
  const nodes=skillBooks.get(id),other=nodes.filter(sk=>!sk.role);
  const actions=skillDisplayOrder.map(i=>catalog.items[id].jobSkills[i]).filter(sk=>sk?.role);
  for(const [i,sk] of actions.entries()){
    const point=[260+i*160,167];
    wire(id,sk.key,tile(sk,point,"active-root"),[root,point]);
    sk.branches.forEach((_,side)=>{
      const child=talentBooks.get(id).get(talentKey(sk,side));
      const end=[point[0]+(side?40:-40),286];
      wire(sk.key,child.key,tile(child,end,"extension"),[point,end]);
    });
  }
  const origin=[500,361];
  wire(id,"traits",pathLevel>=3?"available":"pending",[root,origin]);
  position(add("span",other.some(sk=>!sk.passive)?"被動與專屬技能":"被動天賦 · Lv.3",board,"traits-label"),origin);
  for(const [i,node] of other.entries()){
    const point=[500+(i-(other.length-1)/2)*Math.min(150,552/other.length),438];
    wire("traits",node.key,tile(node,point,"trait"),[origin,point]);
  }
  const foot=add("div","",body,"talent-foot");
  const points=spentTotal(id);
  const pending=paths.find(path=>path.key===state.switchPath);
  if(!readOnly && (state.respec===id || pending)){
    const msg=add("span",pending?"切換為「"+pending.name+"」？":"退回 "+points+" SP？保留主攻初級與流派。",foot);
    msg.setAttribute("role","status");
    btn(pending?"確認切換":"確認重置",()=>{
      if(pending){choose(pending,pending.key+"-5");return;}
      if(hero.gear.job_eq!==id || skillTreeLock() || previewingJob(id))return;
      hero.skillTraining[id]={legacyBase:[],legacySP:priorSP(hero.skillTraining[id])};
      state.feedback="已重置 · 可用 "+availableSP(id)+" SP";state.respec=null;
      save();syncHUD();render();
    },foot,"confirm-tree");
    btn("取消",()=>{state.switchPath=state.respec=null;render();},foot);
    return;
  }
  if(!readOnly)add("small",padActive?"A 強化 · X 退點":"左鍵強化 · 右鍵退點",foot);
  const msg=add("span",readOnly||state.feedback||(bp.level===1 && !secondJobs.has(id) && !priorSP(hero.skillTraining?.[id])?"職業 Lv.2 開始獲得 SP":"技能 Lv.2 開啟延伸"),foot);
  msg.setAttribute("role","status");
  if(!readOnly){
    const reset=btn("重置天賦",()=>{
      if(hero.gear.job_eq!==id || !points || skillTreeLock())return;
      state.respec=id;state.switchPath=null;render();
      body.querySelector(".confirm-tree")?.focus({preventScroll:true});
    },foot,"tree-respec");
    reset.disabled=!points;
  }
}
function extensionEmblem(node){
  const text=node.description;
  if(/距離/.test(text))return "swordsman_dash";
  if(/冷卻/.test(text))return "mage_blink";
  if(/MP/.test(text))return /消耗/.test(text)?"mage_mana_drain":"mage_focus";
  if(/HP|回復/.test(text))return "healer_holy_light";
  if(/暈眩/.test(text))return "dwarf_quake_strike";
  if(/延長/.test(text))return "bard_battle_anthem";
  if(/降防|易傷|削弱/.test(text))return "swordsman_armor_rend";
  if(/防禦|格擋|減傷/.test(text))return "healer_divine_shield";
  if(/爆擊|命中/.test(text))return "archer_aim";
  if(/迴避|敏捷/.test(text))return "rogue_shadow_step";
  return /攻擊/.test(text)?"warrior_cleave":"gambler_loaded_dice";
}
