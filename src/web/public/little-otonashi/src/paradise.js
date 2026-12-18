// The imported definitions describe public content. Character state stays in this game.
const rules = ParadiseRules;
const artUrl = (url) =>
  url?.startsWith("assets/") || url?.startsWith("./assets/") ? url : undefined;
for (const [id, meta] of Object.entries(townData.items)) {
  catalog.items[id] = {
    ...meta,
    ...catalog.items[id],
    icon: artUrl(catalog.items[id]?.icon || meta.icon),
  };
}
const monsterDefinitions = new Map(townData.enemies.map((m) => [m.id, m]));
for (const m of Object.values(catalog.monsters)) {
  const record = monsterDefinitions.get(m.sourceId);
  if (record) {
    m.def = record.def || 0;
    m.element = record.element;
    m.elementLevel = record.elementLevel || 1;
    m.hit = 85 + (record.dex || 0);
    m.dodge = (record.agi || 0) * 0.5 + (record.dodgeBonus || 0);
  }
}
function gearEntry(id) {
  const i = catalog.items[id];
  return (
    i && {
      ...i,
      itemId: i.baseId || id,
      itemName: i.name,
      itemType: i.type,
      equipStats: i.stats,
      weaponType: i.weapon,
      equipSlot: i.slot,
      jobExp: hero.badgeExp[id] || 0,
    }
  );
}
function equipmentEntries() {
  return Object.fromEntries(
    Object.entries(hero.gear)
      .filter(([, id]) => catalog.items[id])
      .map(([slot, id]) => [slot, gearEntry(id)]),
  );
}
function materialize(id, variant) {
  const base = catalog.items[variant.baseId];
  if (base) catalog.items[id] = { ...base, ...variant };
}
function variantOf(id, changes) {
  const original = catalog.items[id],
    key = crypto.randomUUID();
  const entry = {
    ...hero.variants[id],
    baseId: original.baseId || id,
    ...changes,
  };
  hero.variants[key] = entry;
  materialize(key, entry);
  return key;
}
function droppedItem(id, m) {
  const item = catalog.items[id];
  if (!item || item.type !== "equipment" || item.cardOf || !item.tier)
    return id;
  const ench = rules.rollEnchantments(item.tier, townData.enchant),
    extra = { enchantments: ench };
  if (
    m.element &&
    [
      "weapon",
      "shield",
      "head_top",
      "head_mid",
      "head_low",
      "armor",
      "garment",
      "shoes",
    ].includes(item.slot) &&
    Math.random() < Math.min(0.25, (1 + Math.floor(m.level / 10)) * 0.05)
  ) {
    extra.element = m.element;
    extra.elementLevel = 1;
  }
  return ench.length || extra.element ? variantOf(id, extra) : id;
}
function metric(key, n = 1) {
  if(typeof cloudExpedition!=="undefined" && cloudExpedition?.summaryMode===1 &&
    ["damage_total","battle_count","battle_win","combo_count","stun_count","dodge_count","death_count"].includes(key))return;
  tallyActivity(key,n);
  hero.counters[key] = (hero.counters[key] || 0) + n;
}
// The side-scroller has its own trials. Keep the original quest keys for saved progress.
const trialPlans = {
  swordsman: ["草原巡衛", [19,20], 9, "clean", 4],
  warrior: ["狼群突圍", [20,25], 8, "second", 12],
  dwarf_warrior: ["碎岩試煉", [21], 6, "variety", 5],
  rogue: ["無聲獵手", [19,24], 7, "clean", 5],
  mage: ["元素觀測", [18,21], 9, "variety", 6],
  healer: ["無傷歸途", [18,20], 8, "full", 12],
  archer: ["追獵狼蹤", [20,25], 8, "clean", 6],
  tactician: ["草原偵察", [19,24], 7, "variety", 6],
  bard: ["草原巡演", [18,24], 7, "tour", 8],
  barrier_mage: ["堅守防線", [19,21], 8, "full", 10],
  gambler: ["六面挑戰", [21,25], 6, "variety", 6],
};
const guildTrials=townData.jobs.filter(q=>!q.isT2Trial && trialPlans[q.rewardItemId.slice(4,-3)]);
function trialPlan(q){return trialPlans[q.rewardItemId.slice(4,-3)];}
function activeTrial(){return null;}
function trialLock(){
  if(hero.level<10)return "角色需達 Lv.10（目前 "+hero.level+"）";
  const id=hero.lastProfession || hero.firstProfession;
  if(id){
    const level=professionProgress(id).level;
    if(level<5)return firstBadges.get(id)+"需達 Lv.5（目前 "+level+"）";
  }
  return "";
}
function canAcceptTrial(q){
  return false;
}
function atGuildDesk(){return roomId==="house-quest" && !hero.downed;}
function acceptJob(q){
  if(!atGuildDesk() || !canAcceptTrial(q))return false;
  hero.activeTrial=q.id;
  return true;
}
function trialGoals(q){
  const [,ids,target,kind,need]=trialPlan(q), t=hero.trialStats[q.id]||{};
  const labels={clean:"連續無傷擊倒",full:"滿血時擊倒",second:"在草原 2 擊倒",variety:"擊倒不同種類"};
  const goals=[
    ["累計擊倒",hero.counters[q.id]||0,24],
    [ids.map(id=>catalog.monsters[id].name).join("／")+" 合計",t.hunt||0,target],
  ];
  if(kind==="tour"){
    goals.push(["草原 1 擊倒",t.first||0,need],["草原 2 擊倒",t.second||0,need]);
  }else goals.push([labels[kind],kind==="variety"?t.seen?.length||0:t[kind]||0,need]);
  return goals;
}
function trialReady(q){return trialGoals(q).every(([,v,max])=>v>=max);}
function breakTrialStreak(){
  const q=activeTrial(), t=q && hero.trialStats[q.id];
  if(t && trialPlan(q)[3]==="clean" && t.clean<trialPlan(q)[4])t.clean=0;
}
function recordEncounter() {
  metric("battle_count");
}
function grantJobExperience(id,amount){
  if(!StoryJobs.badges.has(id)||!amount||guildTrialActive())return false;
  const from=professionProgress(id).level;
  StoryJobs.add(hero,id,amount);
  const to=professionProgress(id).level;
  if(to===from)return false;
  notice(firstBadges.get(id)+" JOB Lv."+to+" · 技能點 +"+(to-from));
  return true;
}
function recordJobKill(weapon,type){
  const q=activeTrial();
  if(!q || !type || type.zone!=="normal" || room.area!=="起始的草原" || room.bossId!=null ||
      (q.unlockWeaponTypes.length && !q.unlockWeaponTypes.includes(weapon)) || trialReady(q))return;
  const [,ids,target,kind,need]=trialPlan(q), t=hero.trialStats[q.id]??={};
  const inc=(key,max)=>t[key]=Math.min(max,(t[key]||0)+1);
  hero.counters[q.id]=Math.min(24,(hero.counters[q.id]||0)+1);
  if(ids.includes(type.id))inc("hunt",target);
  if(kind==="clean")inc("clean",need);
  if(kind==="full" && hero.hp>=stats().hp)inc("full",need);
  if(kind==="variety"){
    t.seen??=[];
    if(t.seen.length<need && !t.seen.includes(type.id))t.seen.push(type.id);
  }
  if(kind==="tour" && roomId==="meadow1")inc("first",need);
  if((kind==="second" || kind==="tour") && roomId==="meadow2")inc("second",need);
  if(trialReady(q))notice(q.title+"完成 · 回冒險者公會回報");
}
function transferInfo(q){
  return {ready:!q.isT2Trial && activeTrial()===q && trialReady(q)};
}
function inheritTraining(parent, id) {
  hero.badgeExp[id] = Math.max(hero.badgeExp[id] || 0, hero.badgeExp[parent] || 0);
  const ranks = {...hero.skillTraining[parent]};
  if (id === "job_dwarflord_t2_v1" && ranks.dwarf_quake_strike) {
    ranks.dwarflord_quake_strike = ranks.dwarf_quake_strike;
    if(ranks.legacyBase)ranks.legacyBase=ranks.legacyBase.map(k=>k==="dwarf_quake_strike"?"dwarflord_quake_strike":k);
    delete ranks.dwarf_quake_strike;
  }
  hero.skillTraining[id] = ranks;
  if (!hero.legacySkillRespec.includes(id)) hero.legacySkillRespec.push(id);
}
function claimTask(q) {
  if(q.isT2Trial || townData.jobs.includes(q) || StoryJobs.badges.has(q.rewardItemId))return false;
  if (hero.claimed[q.id]) return false;
  const job = townData.jobs.includes(q),
    info = job && transferInfo(q);
  if (job ? !info.ready : (hero.counters[q.type] || 0) < q.target) return false;
  if (info?.parent) {
    if (hero.gear.job_eq === info.parent) delete hero.gear.job_eq;
    else put(info.parent, -1);
    hero.gold -= info.cost;
    inheritTraining(info.parent, q.rewardItemId);
    metric("t2_transfer_done");
  }
  if(job){
    hero.lastProfession=q.rewardItemId;
    hero.activeTrial=null;
  }
  hero.claimed[q.id] = true;
  hero.gold += q.rewardGold || 0;
  if (q.rewardItemId) {
    put(q.rewardItemId);
    if (job) wear(q.rewardItemId, "job_eq", false);
  }
  gainXP(q.rewardExp || 0);
  save();
  syncHUD();
  return true;
}
const jobTimers = new Map(),
  jobBuffs = new Map();
function selfTechnique(sk) {
  if (!sk.move) {
    startCastSeal(sk,null);
    if(sk.role==="support")startSupportWave(sk.key,p.x,p.y);
  }
  const x=p.x, y=p.y;
  const tx=clamp(x+p.dir*(sk.move?.distance||0),18,room.width-18);
  p.skillCue={id:(p.skillCue?.id||0)+1,key:sk.key,target:0,x,y,tx,ty:y,until:time+.35};
  // Cover two pose ticks even if a second skill is released in the same frame.
  if(partyPulses[sk.key])p.partyCue={...p.skillCue,until:time+.14,room:roomId,badge:hero.gear.job_eq};
  if(sk.key==="rogue_shadow_step")
    jobBuffs.set("ambushReady",{value:1,until:time+2,skillKey:sk.key,skillName:"影步追擊"});
}
function startJobTravel(sk) {
  const {distance,seconds,lift,blink}=sk.move;
  p.jobTravel={key:sk.key,start:time,startX:p.x,delta:p.dir*distance,seconds,lift,blink};
  p.jobTravel.wake = startTravelWake(sk.key,p.x,p.y,Math.sign(p.dir*distance),seconds);
  if(cloudExpedition)sendLocalInput({type:"dash"});
  p.dashUntil=p.dodgeInvulnerableUntil=time+seconds;
  p.jumpQueued=p.wind=p.grace=p.vx=0;
  p.rope=null;
  if (lift) {
    p.ground=false;
    p.vy=-lift;
  }
  gameAudio.effect("jump-air.wav");
}
function allowPrimaryControl(sk,m){
  if(sk.role!=="attack1")return true;
  if(m.primaryControlUntil>time)return false;
  m.primaryControlUntil=time+5;
  return true;
}
function applyBadgeSkill(sk, m, weapon = equippedFamily(), first = true) {
  if (first && sk.restoreMp) restoreVital("mp",sk.restoreMp,playerMaxMp);
  const flags={};
  for (const e of sk.procEffects || []) {
    if (e.target === "enemy" ? !m : !first) continue;
    const val = e.params.value || 0,
      dur = e.params.duration?.value || 1;
    if (e.key === "heal_over_time") {
      heal((stats().hp * val) / 100);
      continue;
    }
    if (e.target === "enemy" && (e.key === "stun" || e.key === "freeze")) {
      if(!allowPrimaryControl(sk,m))continue;
      if(m.shared)flags[e.key]=dur;
      applyEnemyControl(m, e.key, dur);
      if (e.key === "stun") metric("stun_count");
      continue;
    }
    const table =
      e.target === "enemy" ? (m.jobEffects ??= new Map()) : jobBuffs;
    const prev = table.get(e.key),
      value =
        e.params.stackMode === "stack_value" && prev?.until > time
          ? Math.min(e.params.maxValue, prev.value + val)
          : val;
    table.set(e.key, { value, until: time + dur, skillKey: sk.key, skillName: sk.name });
  }
  if(m?.shared) {
    for(const e of sk.procEffects||[])if(e.target==="enemy"){
      if(e.key==="stun" || e.key==="freeze")continue;
      (flags.effects??={})[e.key]={value:m.jobEffects?.get(e.key)?.value||0,duration:e.params.duration?.value||1};
    }
    if(!sk.power && Object.keys(flags).length) sharedStrike(m,0,false,null,null,weapon,flags,rangedTechnique(sk,weapon)?"techniqueShot":"control",sk.key);
  }
  if (!first) return flags;
  if (!m) selfTechnique(sk);
  stamp(sk.name, p.x, p.y - 64, "#ffdc90");
  if (!sk.move) spark(p.x, p.y - 22, "#f7d794", 8);
  return flags;
}
function jobEffect(key, m) {
  const e = (m ? m.jobEffects : jobBuffs)?.get(key);
  let value=e?.until>time?e.value:0;
  if(!m && (key==="damage_reduction" || key==="final_damage_up" || key==="agi_up")){
    // Keep each timer independent, so a longer, weaker ward can resume.
    for(const pulse of partyEffectKeys[key]){
      const buff=jobBuffs.get(pulse);
      if(buff?.until>time)value=Math.max(value,buff.value);
    }
  }
  return value;
}
// Badge actions are read from the equipped badge at the moment of use.
function equippedSkills() {
  const id=hero.gear.job_eq;
  return firstBadges.has(id)?learnedJobSkills(id):[];
}
let preparedReroll = null;
// Single-die attacks share an ascending curve with a fair-roll mean of 100%.
const diceFacePct=[25,50,75,100,150,200];
function talentRoll(face){
  return typeof talentCombat==="undefined" || cloudExpedition ? face : talentCombat.roll(face);
}
function resolvePreparedRoll(face) {
  if (face !== 1 || !preparedReroll || preparedReroll !== hero.gear.job_eq ||
      equippedFamily() !== "dice") return face;
  const skill = equippedSkills().find(sk => sk?.trigger === "on_dice_one");
  if (!skill) return face;
  preparedReroll = null;
  applyBadgeSkill(skill, null);
  updateSkillCooldowns();
  return 1 + Math.floor(Math.random() * 6);
}
// Each spell uses one wind-up clock for the bar, weapon pose and release.
// Travel and support are instant. Repeated primaries include recovery in their interval.
const chantPlans={
  mage_mana_burst:      {seconds:1.60,reach:210,tint:"#ff994d"},
  mage_mana_drain:      {seconds:.60,reach:165,tint:"#ca96ff"},
  healer_holy_light:    {seconds:.45,reach:145,tint:"#92ffcb"},
  healer_judgment:      {seconds:.80,reach:210,tint:"#ffdf75"},
  barrier_mage_barrier: {seconds:.80,reach:28,tint:"#76eaff"},
  barrier_mage_reflect: {seconds:.90,reach:150,tint:"#aabaff"},
  bard_crescendo:       {seconds:.70,reach:205,tint:"#ffa9dc"},
  bard_silence_song:    {seconds:.70,reach:175,tint:"#d998ff"},
};
function chantReduction(dex){
  return .30*Math.min(1,Math.max(0,(dex-1)/39));
}
function chantTiming(sk,dex) {
  const plan=chantPlans[sk.key];
  if(!plan)return null;
  const primary=sk.role==="attack1";
  const ratio=primary?sk.cooldownTurns/skillPlans[sk.key][1]:1;
  // DEX controls only the wind-up. Only learned cooldown talents change recovery.
  const cast=+(plan.seconds*(1-chantReduction(dex))).toFixed(3);
  const recovery=+(.60*ratio).toFixed(3);
  return {cast,recovery,duration:+(cast+recovery).toFixed(3)};
}
function skillClockLabel(sk,cd) {
  const t=chantPlans[sk.key] && chantTiming(sk,stats().dex);
  if(!t)return cd?"冷卻 "+cd+" 秒":"";
  return "詠唱 "+t.cast+" 秒（DEX） · 收招 "+t.recovery+" 秒"+
    (sk.role==="attack1"?"":" · 冷卻 "+cd+" 秒");
}
function recoveringSpell(){
  return p.castRecoveryUntil>time+1e-9;
}
function castingSpell(){
  return p.at>0 && !p.shot && p.badgeAction?.chant?p.badgeAction:null;
}
function channelingMagic(){
  return !!castingSpell() || weaponCast?.family==="staff_2h";
}
function cancelChant(){
  if(weaponCast?.family==="staff_2h")endWeaponCast();
  p.at=0;
  p.badgeAction=null;
  bufferedAction=null;
}
function spellPowerFactor(key,index,firstTargetPct=100){
  if(key==="mage_mana_burst")return index===0 ? firstTargetPct/100 : .25;
  if(key==="mage_mana_drain")return index===0 ? 1 : .35;
  if(key==="bard_crescendo")return 1+.06*Math.min(4,index);
  return 1;
}

function skillDescription(sk) {
  if(!sk.fixedRank) return activeText(sk)+" · "+sk.mpCost+" MP · "+skillClockLabel(sk,sk.role==="attack1"?meleeDelay(equippedFamily(),sk,stats().agi):sk.cooldownTurns);
  if (sk.trigger === "on_dice_one") return "備妥後，下次擲出 1 點時重骰並提高幸運。";
  return sk.description.replaceAll("回合", "秒").replaceAll("本秒", "這次");
}
function shortOnResources(sk,message){
  if(sk.role==="attack1"){
    for(const [code,action] of held)if(action==="attack")held.delete(code);
    buttons();
    message+=" · "+actionHint("skills")+" 可關閉主攻 Ⅰ";
  }
  notice(message);
}
function castBadgeSkill(slot) {
  if(slot===1 && (!usesPrimary() || time+1e-9<p.nextAttackAt))return;
  if (!ready || hero.hp <= 0 || p.dashUntil > time || p.stun > time || p.hitTime > 0) return;
  const sk = equippedSkills()[slot];
  if (!sk) return;
  if (!canUseJobWeapon(hero.gear.job_eq, equippedFamily())) return notice("需裝備"+jobWeaponLabel(hero.gear.job_eq));
  if (sk.key==="spirit_revive_player") {
    const grave=nearGrave();
    if (!grave) return notice("靠近倒地隊友的十字架");
    return useAid(grave,"spirit");
  }
  if (sk.key==="spirit_revive_self") return recallSpirit();
  const remaining = Math.ceil((jobTimers.get(sk.key) || 0) - time - 1e-9);
  if (remaining > 0) return notice(sk.name + " 冷卻 " + remaining + " 秒");
  if(sk.arrow && (equippedFamily()!=="bow" || !p.ground || p.jumpQueued>0 || p.wind>0))return notice(sk.name+"需要在地面持弓");
  if(sk.arrow && !guildTrialActive() && !(hero.bag[arrowId]>0))return shortOnResources(sk,"需要箭矢 ×1");
  const c = sk.condition || {};
  if (c.weaponType && equippedFamily() !== c.weaponType) return notice("需裝備骰子");
  if (c.ownerHpBelowPct && hero.hp * 100 >= playerMaxHp * c.ownerHpBelowPct)
    return notice("HP 需低於 " + c.ownerHpBelowPct + "%");
  const offhand = catalog.items[hero.gear.shield];
  if (c.stance === "defense" && (!offhand || offhand.weapon))
    return notice("防禦姿態需要盾牌");
  if (sk.range && recoveringSpell()) return;
  if (p.freeze>time || ((sk.range || sk.move) && p.at > 0 && (p.badgeAction || !p.shot) && !(sk.move && channelingMagic()))) return;
  if (sk.trigger === "on_dice_one" && preparedReroll === hero.gear.job_eq) return notice("已準備重骰");
  const action=skillSlotActions[slot];
  const link=comboSkills.has(sk.key) && meleePatterns[equippedFamily()];
  if (hero.mp < sk.mpCost && !(link && p.melee?.action===action && p.melee.paid))
    return shortOnResources(sk,"需要 "+sk.mpCost+" MP");
  if (sk.range) {
    if(link)return startMeleeBeat(equippedFamily(),action,sk);
    finishMelee();
    const weapon = equippedFamily();
    if(sk.normalBow){
      const interval=meleeDelay(weapon,sk,stats().agi);
      const pair=(guildTrialActive() || hero.bag[arrowId]>=2) && Math.random()*100<sk.doubleChance;
      startArcherMotion({sk,badge:hero.gear.job_eq,item:hero.gear.weapon,interval,readyAt:time+interval,pair});
      return;
    }
    const close = !rangedTechnique(sk,weapon);
    const take=sk.role==="attack1" || sk.key==="archer_pierce_arrow" ? 0 : sk.role==="attack2" ? 1 : null;
    const s=stats(),chant=chantTiming(sk,s.dex);
    const interval=slot===1?(chant?.duration??meleeDelay(weapon,sk,s.agi)):Infinity;
    startWeaponMotion(weapon,close,interval,take);
    if(chant){
      Object.assign(p.attackMotion,{duration:chant.duration,release:chant.cast/chant.duration});
      p.at=chant.duration;
      gameAudio.chime("chant");
    }else gameAudio.weaponAttack(contactFamily(weapon,close),sk.role);
    p.badgeAction = {sk, badge:hero.gear.job_eq,readyAt:time+interval,chant};
    if(close)captureMeleeBeat(sk);
    return;
  }
  if (!techniqueSucceeds(sk)) return;
  commitBadgeSkill(sk);
  if (sk.trigger === "on_dice_one") {
    selfTechnique(sk);
    preparedReroll = hero.gear.job_eq;
    notice(sk.name + " · 已準備重骰");
  } else {
    if (sk.move) {
      finishMelee();
      if(channelingMagic())cancelChant();
      p.at=0;
      startJobTravel(sk);
    }
    applyBadgeSkill(sk, null);
  }
  save();
  syncHUD();
}
function commitBadgeSkill(sk,series,readyAt) {
  if(cloudExpedition)sendLocalInput({type:"skill",skill:sk.key});
  if(sk.arrow && !guildTrialActive())put(arrowId,-1);
  hero.mp -= sk.mpCost;
  if(!cloudExpedition && typeof talentCombat!=="undefined"){
    talentCombat.cast(sk);talentCombat.spendMp(sk.mpCost);
  }
  if(series)series.paid=true;
  else if(sk.role==="attack1"){
    p.nextAttackAt=readyAt;
    jobTimers.set(sk.key,p.nextAttackAt);
    updateAttackCooldown();
  }else jobTimers.set(sk.key,time+sk.cooldownTurns);
  if (sk.condition?.stance) hero.stance = sk.condition.stance;
}
function techniqueSucceeds(sk) {
  if (sk.chance == null || Math.random()*100 < sk.chance) return true;
  notice(sk.name + " · 未生效");
  return false;
}
const projectileTechniques = new Set([
  "archer_blast_arrow","healer_holy_light","healer_judgment","bard_crescendo","gambler_ricochet",
  "archer_pierce_arrow","mage_mana_burst","mage_mana_drain","rogue_smoke_bomb",
  "tactician_analysis","bard_silence_song","barrier_mage_barrier","barrier_mage_reflect","gambler_loaded_dice",
]);
function rangedTechnique(sk, weapon = equippedFamily()) {
  return projectileTechniques.has(sk.key);
}
function techniqueReach(sk, weapon, reachScale = 1) {
  if(sk.normalBow || sk.key==="archer_pierce_arrow")return shotRanges.bow;
  if(chantPlans[sk.key])return chantPlans[sk.key].reach;
  return rangedTechnique(sk,weapon) && shotRanges[weapon] ? shotRanges[weapon] * reachScale : sk.range;
}
// Distances are world units. A burst is an ellipse around the first collision,
// a sweep follows the complete swing, and a piercing bolt keeps travelling.
const techniqueAreas = {
  swordsman_crescent:{sweep:true,limit:7}, warrior_cleave:{sweep:true,limit:6},
  warrior_death_will:{sweep:true,limit:5}, dwarf_anvil:{sweep:true,limit:4},
  healer_holy_light:{radius:36,limit:4}, healer_judgment:{pierce:true,limit:6},
  // Explosion radius is for playback of pre-update peer cues only.
  archer_blast_arrow:{radius:56,limit:6}, bard_crescendo:{pierce:true,limit:5},
  gambler_ricochet:{radius:40,limit:4},
  mage_mana_burst:{radius:32,limit:3}, mage_mana_drain:{radius:24,limit:2},
  rogue_smoke_bomb:{radius:44,limit:6}, tactician_analysis:{radius:48,limit:6},
  bard_silence_song:{radius:52,limit:6}, barrier_mage_barrier:{radius:50,limit:6},
  barrier_mage_reflect:{radius:42,limit:5}, gambler_loaded_dice:{radius:32,limit:4},
  tactician_formation_break:{radius:45,limit:6,sweep:true},
  archer_pierce_arrow:{pierce:true,limit:8},
  swordsman_armor_rend:{sweep:true,limit:5}, holyblade_pierce:{sweep:true,limit:6},
  dwarf_quake_strike:{sweep:true,limit:5}, dwarflord_quake_strike:{sweep:true,limit:6},
  dwarflord_mountain_breaker:{sweep:true,limit:6}, dwarflord_aftershock:{sweep:true,limit:6},
};
function techniqueAreaLabel(key) {
  const area = techniqueAreas[key];
  if (!area) return "";
  if(key==="archer_blast_arrow")return "每箭命中第一隻";
  const kind = area.pierce ? "貫穿" : !area.radius ? "橫掃" :
    (area.sweep ? "近戰橫掃／遠攻" : "")+"擴散 "+area.radius;
  return kind + " · 最多 " + area.limit + " 隻";
}
function techniqueSpecialtyLabel(id,key) {
  switch (rules.getT2Branch(id)?.key) {
    case "berserker":return "每損失 1% HP，傷害提高 1.2%，最多 60%";
    case "dwarflord":return "攻擊暈眩中的敵人時無視防禦";
    case "shadowdancer":return key==="rogue_backstab" ? "殘影追加 10% 傷害，觸發背刺加成時提高至 60%" : "";
    case "sniper":return key==="archer_pierce_arrow" ? "穿刺命中時暈眩 1 秒" : "";
    case "elementalist":return "凍霜每次施放命中累積 1 點，嵐暴對次要目標追加 45% 攻擊力";
    case "sage":return key==="tactician_formation_break" ? "破陣引燃 3 秒，每秒造成 30% 攻擊力傷害" : "";
    case "minstrel":return "戰歌期間，沉默之歌傷害提高 50%";
    case "spiritmaster":return "聖靈在場時，普通攻擊追加 33% 攻擊力";
    case "sanctum":return "受傷蓄能 10 秒，上限為最大 HP 的 25%，下次結界攻擊追加兩倍蓄能傷害";
    case "dicegod":return "每第 3 次擲骰命中必定連擊，飛骰追擊採 40% 連擊傷害";
    case "holyblade":return "防禦姿態持盾格擋時，反擊近身敵人，造成 60% 攻擊力傷害";
    default:return "";
  }
}
// Evaluate all contacts on this simulation step before applying knockback.
// This keeps overlapping enemies independent and sorts piercing hits by depth.
function techniqueContacts(cast,x,y,tx,ty,width) {
  const hits=[];
  for (const mob of mobs) {
    if (mob.hp <= 0 || cast.touched.has(mob) || !onAttackFloor(mob,cast.floorY)) continue;
    const point = edgeContact([x,y], [tx,ty], mob.x-mob.bodyRadius, mob.y-mob.h,
      mob.x+mob.bodyRadius, mob.y, width);
    if (point) hits.push({mob,point,distance:Math.hypot(point[0]-x,point[1]-y)});
  }
  return hits.sort((a,b)=>a.distance-b.distance);
}
function techniqueBurst(cast,first) {
  const {sk,dir,area:{radius,limit}}=cast, [x,y]=first.point;
  const vertical=Math.min(22,radius*.5);
  techniqueTrails.push({sk,x,y,radius,vertical,dir,start:time});
  const hits=[];
  for (const mob of mobs) {
    if (mob.hp <= 0 || mob===first.mob || !onAttackFloor(mob,cast.floorY)) continue;
    const cx=clamp(x,mob.x-mob.bodyRadius,mob.x+mob.bodyRadius), cy=clamp(y,mob.y-mob.h,mob.y);
    const distance=((cx-x)/radius)**2+((cy-y)/vertical)**2;
    if(distance<=1) hits.push({mob,point:[cx,cy],distance});
  }
  hits.sort((a,b)=>a.distance-b.distance);
  return first.mob?[first,...hits.slice(0,limit-1)]:hits.slice(0,limit);
}
const techniqueBolts = [];
function releaseBadgeAction(action, motion, weapon) {
  const {sk,badge,series,share} = action;
  if (badge !== hero.gear.job_eq || equippedFamily() !== weapon || !canUseJobWeapon(badge,weapon) ||
      hero.downed || p.stun > time || (sk.arrow && lostFiringStance(motion))) return;
  if(sk.normalBow){
    if(!canReleaseArcherShot(action,motion))return;
    if(action.second){
      if(!guildTrialActive())put(arrowId,-1);
    }else commitBadgeSkill(sk,null,action.readyAt);
    action.fired=true;
    fireBasicProjectile(motion,sk.arrowBonus,action.volley??={});
    save();
    syncHUD();
    return;
  }
  // A buff or equipment change during wind-up can consume the last MP or arrow.
  if(series && series!==p.melee)return;
  if(!series?.paid){
    if (hero.mp < sk.mpCost) return shortOnResources(sk,"需要 "+sk.mpCost+" MP");
    if (sk.arrow && !guildTrialActive() && !(hero.bag[arrowId]>0)) return shortOnResources(sk,"需要箭矢 ×1");
    if(action.chant){
      // Start the lock at the actual release tick, even after a long frame.
      p.castRecoveryUntil=time+action.chant.recovery;
      action.readyAt=p.castRecoveryUntil;
    }
    commitBadgeSkill(sk,series,action.readyAt);
  }
  if(action.chant)gameAudio.weaponAttack(contactFamily(weapon,false),sk.role);
  const placed=sk.key==="barrier_mage_barrier";
  const tip = weaponPoint(socketAt(motion,3),weaponShape[weapon][0]);
  const projectile = rangedTechnique(sk,weapon);
  const staffSpell = projectile && (weapon==="staff_1h" || weapon==="staff_2h");
  const x = placed?p.x:p.x+p.dir*tip[0];
  // Keep a common lane across the three rigs. Some raised grips are higher
  // than the smallest slime, and the angled tip of an axe can touch the floor.
  const lane = staffSpell ? -staffCastHeight : clamp(tip[1],-20,-11);
  const y = p.y+(placed ? -12 : projectile ? lane : tip[1]);
  const tx = (projectile ? x : p.x) + p.dir*techniqueReach(sk,weapon,motion.reach);
  const ty = projectile ? y : p.y-heroBodyHeight*.48;
  p.skillCue={id:(p.skillCue?.id||0)+1,key:sk.key,target:0,x,y,tx,ty,until:time+.35};
  launchTechnique(sk,weapon,x,y,tx,ty,p.dir,p.x,false,null,series,share,motion.locked);
  fireOrbit();
  save();
  syncHUD();
}
function launchTechnique(sk,weapon,x,y,tx,ty,dir,actorX,remote,peerKey,series,share,locked) {
  if (remote) {
    const def=jobActionsByKey.get(sk.key);
    if (def?.role==="move") {
      // Peer poses arrive after the cast, then interpolate to the new position.
      startTravelWake(sk.key,x,y,dir,def.move.seconds+.09,peerKey);
      return;
    }
    if (def?.role==="support") {
      startSupportWave(sk.key,tx,ty);
      activeCastSeals.push({key:sk.key,actor:{x:tx,y:ty,h:heroBodyHeight},dir,start:time});
      return;
    }
    if (def?.arrow) sk.arrow=true;
  }
  const area=techniqueAreas[sk.key] || {limit:1};
  const cast={sk,readyAt:remote?null:jobTimers.get(sk.key),weapon,dir,remote,area,series,share,floorY:remote?null:attackFloor(),originX:x,touched:new Set(),branch:remote?null:equippedCombatBranch(),
    frostAttack:remote?null:p.frostAttack, ranged:rangedTechnique(sk,weapon)};
  if (!remote && sk.roll) {
    cast.face=talentRoll(resolvePreparedRoll(1+Math.floor(Math.random()*6)));
    stamp(cast.face+" 點",p.x,p.y-heroBodyHeight-8,"#f1cbff");
  }
  if(sk.key==="barrier_mage_barrier"){
    // The formation has a fixed centre even when no monster is in front.
    landTechniques(cast,techniqueBurst(cast,{point:[tx,ty]}));
    return;
  }
  if (!cast.ranged) {
    const contacts=mergeMelee(locked,techniqueContacts(cast,actorX,ty,tx,ty,5),area.limit);
    const end=area.sweep ? [tx,ty] : contacts[0]?.point || [tx,ty];
    techniqueTrails.push({sk,x,y,tx:end[0],ty:end[1],dir,start:time});
    landTechniques(cast,contacts);
    return;
  }
  const angle=Math.atan2(ty-y,tx-x), speed=shotVelocity(weapon,sk.key==="archer_pierce_arrow"?"attack1":sk.role);
  techniqueBolts.push({...cast,x,y,vx:speed*Math.cos(angle),vy:speed*Math.sin(angle),
    left:Math.hypot(tx-x,ty-y),firstX:actorX});
}
function advanceTechniqueBolts(dt) {
  for (let i=techniqueBolts.length-1;i>=0;i--) {
    const b=techniqueBolts[i], speed=Math.hypot(b.vx,b.vy);
    const travel=Math.min(b.left,speed*dt), x=b.x+b.vx*travel/speed,y=b.y+b.vy*travel/speed;
    const hits=techniqueContacts(b,b.firstX ?? b.x,b.y,x,y,b.sk.key==="bard_crescendo"?7:2);
    b.firstX=null;
    b.x=x;b.y=y;b.left-=travel;
    if (hits.length) landTechniques(b,b.area.radius ? techniqueBurst(b,hits[0]) : hits);
    if (b.left<=0 || b.touched.size>=b.area.limit || (hits.length && !b.area.pierce)) techniqueBolts.splice(i,1);
  }
}
function landTechniques(cast,hits) {
  const {sk,weapon,dir,remote,branch,ranged}=cast;
  const needStun=sk.condition?.targetStunned || sk.trigger==="on_target_stunned";
  let changed=false;
  for(const {mob:target,point:[x,y],floorY=cast.floorY} of hits) {
    if(cast.touched.size>=cast.area.limit) break;
    if(target.finale){cast.touched.add(target);continue;}
    if(needStun && !(target.stun>time)) continue;
    const first=!cast.touched.size;
    cast.touched.add(target);
    // One roll, resource cost, frost charge and caster buff per activation.
    const activation=cast.series || cast;
    cast.success=activation.success ??= remote || !ranged || techniqueSucceeds(sk);
    if(!cast.success) continue;
    const scale=cast.area.pierce || hits.length===1 ? 1 : first ? .85 : .56;
    techniqueImpacts.push({sk,x,y,target,ox:target.x,oy:target.y,dir,start:time,scale});
    if(remote) continue;
    changed=true;
    target.alert=true;
    if(!target.engaged){target.engaged=true;recordEncounter();}
    spark(target.x,target.y-target.h/2,"#f7d794",5);
    if(first) countFrostHit(cast.frostAttack);
    // Combo conditions read the target before applying this hit. A skill
    // cannot trigger its own bonus by adding a debuff on the same contact.
    const stunned=target.stun>time;
    const ambush=sk.key==="rogue_backstab" && (activation.ambush ??= !!jobEffect("ambushReady"));
    if(ambush && !activation.applied)jobBuffs.delete("ambushReady");
    const comboReady=ambush || (sk.bonusIf==="stun" ? stunned : sk.bonusIf && jobEffect(sk.bonusIf,target));
    if (sk.desperation && first) cast.missingHealth=Math.max(0,100-100*hero.hp/playerMaxHp);
    // Split the original attack budget. Apply self effects once per sequence
    // and each enemy effect at most once to each target, even on a sweep.
    const applied=activation.applied??=new Set();
    const flags=applied.has(target)?{}:applyBadgeSkill(sk,target,weapon,applied.size===0);
    applied.add(target);
    if(!sk.power) continue;
    // Snapshot after self effects land. Stat gains from defeating one monster
    // must not make the same attack stronger against the next one.
    const s=cast.stats ??= stats(), armor=effectiveCombatArmor(target,branch);
    let power=sk.power;
    if (comboReady) power+=sk.bonus;
    if(cast.series)power*=cast.share/100;
    if (sk.desperation) power+=cast.missingHealth;
    if (cast.face) power*=diceFacePct[cast.face-1]/100;
    if(first && sk.key==="mage_mana_burst")
      jobBuffs.set("manaEcho",{value:1,until:time+3,skillKey:sk.key,skillName:"魔力迴響"});
    if(first && sk.key==="mage_mana_drain" && jobEffect("manaEcho")){
      jobBuffs.delete("manaEcho");
      restoreVital("mp",3,playerMaxMp);
    }
    if(sk.key==="archer_pierce_arrow" && Math.abs(x-cast.originX)>=160)power+=30;
    if(sk.key==="barrier_mage_reflect" && comboReady && !cast.refunded){
      cast.refunded=true;
      restoreVital("mp",2,playerMaxMp);
    }
    if(first && sk.key==="gambler_ricochet" && cast.face<=2){
      restoreVital("mp",2,playerMaxMp);
      const previous=jobTimers.get(sk.key);
      if(previous===cast.readyAt){
        jobTimers.set(sk.key,Math.max(time,previous-.10));
        if(p.nextAttackAt===previous)p.nextAttackAt=jobTimers.get(sk.key);
        updateAttackCooldown();
      }
    }
    if(branch?.key==="elementalist" && !first && !cast.frostAttack)
      power+=branch.stances.storm.stormVolley.pctPerHit;
    power*=spellPowerFactor(sk.key,cast.touched.size-1,sk.firstTargetPct);
    if(branch?.sniper && sk.key==="archer_pierce_arrow" && allowPrimaryControl(sk,target)) {
      applyEnemyControl(target,"stun",1);
      flags.stun=1;
      metric("stun_count");
    }
    if(branch?.sage && sk.key==="tactician_formation_break") {
      const {burnTurns:left,burnPct}=branch.sage.fire;
      const n=Math.max(1,Math.round(s.atk*burnPct/100));
      target.burn={weapon,n,left,next:target.burn?.left ? target.burn.next : time+1};
      flags.burn={n,left};
      spark(x,y,"#ff894a",8);
    }
    if(branch?.bardSong && sk.key==="bard_silence_song" && jobEffect("agi_up") &&
       jobBuffs.get("agi_up")?.skillKey==="bard_battle_anthem") power*=1.5;
    if(first && branch?.sanctum && sk.key==="barrier_mage_barrier") {
      cast.resonance=jobEffect("resonance")*branch.sanctum.detonateMult;
      jobBuffs.delete("resonance");
    }
    // Archer shots already use directHit. Other first-job primaries keep
    // their chant, dice roll, combo shares and target falloff before gear.
    const mods=sk.firstPrimary && !sk.normalBow ? rollAttackModifiers(s) : null;
    if(mods)power*=mods.power*mods.tier*mods.tierFinal*mods.final*mods.crit;
    const damage=Math.max(1,Math.round(s.atk*power/100*(100/(100+Math.max(0,armor)))*
      combatDamageFactor(target,branch,weapon,ranged,stunned)+(cast.resonance||0)));
    const strike={floorY,action:cast.series||cast,face:cast.face,launchX:cast.originX,frost:cast.frostAttack,beat:cast.series?.beat,point:[x,y],dir,angle:0,style:impactStyle(weapon,!ranged),target,
      weapon:contactFamily(weapon,!ranged),role:sk.role,projectile:ranged,motion:ranged?null:p.attackMotion,
      originX:target.x,originY:target.y};
    placeContactSpark(strike);
    const style=ranged?"techniqueShot":"control";
    const initial=harmMob(target,damage,mods?.critical ?? false,null,strike,weapon,flags,style,sk.key);
    if (first && cast.face && branch?.diceGod) {
      p.diceHits=((p.diceHits||0)+1)%3;
      cast.thirdDie=p.diceHits===0;
    }
    if (cast.thirdDie && initial && target.hp>0) {
      metric("combo_count");
      harmMob(target,Math.max(1,Math.round(damage*s.comboDamageMultiplier*.4)),false,initial,strike,weapon,null,style,sk.key);
    }
    if(branch?.shadowGauge && sk.key==="rogue_backstab" && initial && target.hp>0) {
      metric("combo_count");
      harmMob(target,Math.max(1,Math.round(damage*(comboReady ? .60 : .10))),false,initial,strike,weapon,null,style,sk.key);
      techniqueTrails.push({sk,x:x+dir*10,y:y-10,tx:x-dir*13,ty:y+8,dir:-dir,start:time});
    }
  }
  if(changed){save();syncHUD();}
}
