// Turn-based card durations are expressed in seconds in this standalone action game.
const cardNotes = [
  "命中時 50% 疊加 5 防禦，持續 2 秒，上限 15。",
  "命中時 50% 提高 5% 暴擊率，持續 3 秒。",
  "命中時 70% 降低對方碰撞命中率 15%，持續 1 秒。",
  "命中時 30% 將本擊 15% 傷害轉成生命。",
  "命中時 50% 提高 15% 暴擊傷害，持續 1 秒。",
  "受傷時 15% 反彈所受傷害的 30%。",
  "命中時 30% 流血 2 秒，每秒扣敵方最大 HP 的 0.5%。",
  "命中時 5% 暈眩敵人 1 秒。",
  "命中時 35% 削弱敵方碰撞傷害，持續 2 秒。",
  "命中時 50% 降低敵方傷害 15%，持續 2 秒。",
  "命中時 10% 將本擊 30% 傷害轉成生命。",
  "命中時 15% 降低敵方移速，持續 2 秒。",
  "命中時 20% 撕裂敵人 3 秒，每秒造成攻擊力 10% 的傷害，再次觸發升至 15%。",
  "命中時 15% 追加 110% 攻擊力的雷擊，冷卻 3 秒。",
  "命中時 10% 降低敵方攻擊 7%，持續 2 秒，最高 21%。",
  "命中時 10% 提高攻擊 7%，持續 2 秒，最高 21%。",
  "命中時 30% 提高 10% 閃避率，持續 2 秒。",
];
Object.assign(cardNotes, {
  26: "毒蠍追擊 · 對中毒中的敵人傷害提高 20%。",
  27: "毒霧侵蝕 · 命中時 10% 使敵中毒 3 秒，每秒造成攻擊力 10% 傷害，再次觸發升至 15%，每秒上限 50。",
  28: "高位狙擊 · HP 高於 50% 時，命中有 25% 機率使命中 +10，持續 1 秒。",
  29: "古城術式 · HP 高於 60% 時，命中有 25% 機率使攻擊 +10%，持續 1 秒。",
  30: "暗影先手 · HP 高於 80% 時，命中有 25% 機率使迴避 +5、攻擊 −5%，持續 1 秒。",
  31: "石像守勢 · HP 低於 50% 時，命中有 25% 機率使固定防禦 +20，持續 1 秒。",
  32: "衰弱詛咒 · 命中時 20% 使敵人攻防降低 10%，持續 2 秒。敵人已有負面狀態時提高至 15%。",
  33: "石化再生 · HP 低於 30% 時命中回復最大 HP 的 25%、20%、15%、12.5%，之後每次 10%。減傷 50% 持續 1 秒，冷卻 5 次出手，脫戰重置。",
  18: "命中時 15% 提高防禦 15%，持續 1 秒。同時裝備小史(小)卡與小史(中)卡時提高 50%。",
  19: "命中時 10% 降低敵方攻擊 5%，持續 2 秒，最高 10%。",
  20: "命中時 10% 提高 3 敏捷，持續 2 秒。",
  21: "命中時 10% 提高 10 防禦，持續 1 秒。",
  22: "命中時 10% 提高 15% 暴擊率，持續 1 秒。",
  23: "命中時 15% 提高 10% 閃避率，持續 2 秒。",
  24: "命中時 10% 提高攻擊 5%，持續 2 秒，最高 10%。",
  25: "命中時 10% 造成流血 3 秒，每秒造成攻擊力 2% 傷害，可疊至 8%，每秒上限 30。",
});
const cardOfMob = new Map();
for (const m of Object.values(catalog.monsters))
  for (const [id] of m.drops) {
    if (catalog.items[id]?.cardOf === m.sourceId) cardOfMob.set(id, m.id);
  }
const procChances = [
  50, 50, 70, 30, 50, 15, 30, 5, 35, 50, 10, 15, 20, 15, 10, 10, 30,
];
Object.assign(procChances, {18: 15, 19: 10, 20: 10, 21: 10, 22: 10, 23: 15, 24: 10, 25: 10,26:100,27:10,28:25,29:25,30:25,31:25,32:20,33:100});
let stoneRegen={uses:0,ready:0,swings:0};
function stoneRegenHit(){
  if(hero.hp>=playerMaxHp*.3 || stoneRegen.swings<stoneRegen.ready)return;
  const pct=[.25,.20,.15,.125][stoneRegen.uses++]??.10;
  stoneRegen.ready=stoneRegen.swings+5;
  heal(playerMaxHp*pct);
  buff("petrify",.5,1);
}
let buffs = {};
function cards() {
  return ["card1", "card2", "card3"]
    .map((slot) => cardOfMob.get(hero.gear[slot]))
    .filter((x) => x !== undefined);
}
function current(key) {
  return (buffs[key]?.until || 0) > time ? buffs[key].amount : 0;
}
function buff(key, amount, duration, max = amount) {
  buffs[key] = {
    amount: Math.min(max, current(key) + amount),
    until: time + duration,
  };
}
function restoreVital(resource, amount, max) {
  if (hero.downed) return;
  const before = hero[resource];
  hero[resource] = Math.min(max, before + Math.max(1, Math.floor(amount)));
  if (hero[resource] > before) {
    if (resource === "hp") {
      p.healUntil = time + 0.75;
      if(typeof talentCombat!=="undefined" && !cloudExpedition)talentCombat.healed(hero.hp-before);
    }
    else p.manaUntil = time + 0.75;
    showVitalGain(resource,hero[resource]-before);
  }
}
function showVitalGain(resource,amount) {
  // Fold simultaneous life steal from a sweep into the actual amount gained.
  let label=floaters.find(f=>f.vital===resource && f.ttl>.85);
  if(!label){
    label=stamp("",p.x,p.y-heroBodyHeight-14);
    Object.assign(label,{vital:resource,gain:0,target:p,originX:p.x,originY:p.y});
  }
  label.gain+=Math.round(amount);
  label.text="+"+label.gain;
}
function heal(n) {
  restoreVital("hp", n, stats().hp);
}
const recoveryInterval = 5;
let restingTime = 0, manaTime = 0;
function updateRecovery(dt, moving) {
  // MP ticks independently through combat, attacks, debuffs and map changes.
  if(hero.hp<=0 || hero.downed){restingTime=manaTime=0;return;}
  if(stoneRegen.uses && !mobs.some(m=>m.hp>0 && m.alert) && !hostileShots.length)stoneRegen={uses:0,ready:0,swings:0};
  manaTime=hero.mp<playerMaxMp ? manaTime+dt : 0;
  const resting=hero.hp<playerMaxHp && !moving && p.ground && Math.abs(p.vx)<=.01 &&
    !p.wind && !(p.at>0) && !p.hitTime && !p.bleed?.left && !(p.stun>time) && !(p.slow>time) &&
    !dice.length && !weaponBolts.length && !techniqueBolts.length && !hostileShots.length &&
    !groundFlashes.length && !mobs.some(m=>m.hp>0 && m.alert);
  restingTime=resting ? restingTime+dt : 0;
  if(Math.max(restingTime,manaTime)+1e-8<recoveryInterval)return;
  const s=stats();
  if(restingTime+1e-8>=recoveryInterval){
    restingTime=0;restoreVital("hp",s.hpRegen,s.hp);
  }
  if(manaTime+1e-8>=recoveryInterval){
    manaTime=0;restoreVital("mp",s.mpRegen,s.maxMp);
  }
  save();syncHUD();
}
function stamp(text, x, y, color = "#ffec95") {
  // EXP is a HUD receipt. Merge a burst, then expire it with the scene's labels.
  if(text.experience){
    let receipt=floaters.find(f=>f.experience);
    if(!receipt){
      receipt={experience:0,y:0,ttl:0};
      floaters.push(receipt);
    }
    receipt.experience=(receipt.ttl>.75 ? receipt.experience : 0)+text.experience;
    receipt.ttl=1.4;
    return receipt;
  }
  const label = { text, x, y, color, ttl: 1 };
  if(/^−\d+$/.test(text))label.loss=true;
  floaters.push(label);
  return label;
}
// Horizontal travel from the release point, in world coordinates.
const staffCastHeight = 14;
const shotRanges = { bow: 300, staff_1h: 210, staff_2h: 210, dice: 120 };
const mpCosts = { staff_1h: 2, staff_2h: 3, dice: 1 };
function canPayAttackCost(weapon) {
  if(guildTrialActive() || practiceBow() && weapon==="bow")return true;
  if (mpCosts[weapon] && hero.mp < mpCosts[weapon]) {
    notice("MP 不足，需要 " + mpCosts[weapon] + " MP");
    return false;
  }
  if (weapon === "bow" && !hero.bag[arrowId]) {
    notice("箭矢用完了，可到雜貨店補充");
    return false;
  }
  return true;
}
function payAttackCost(weapon,special=false) {
  if(guildTrialActive() || practiceBow() && weapon==="bow")return true;
  if (!canPayAttackCost(weapon)) return false;
  if(cloudExpedition)sendLocalInput({type:special?"special":"resource",weapon});
  if (weapon === "bow") put(arrowId, -1);
  else {hero.mp -= mpCosts[weapon];if(!cloudExpedition)talentCombat.spendMp(mpCosts[weapon]);}
  save();
  syncHUD();
  return true;
}
function ringBell(b) {
  b.ring = 0.65;
  if(roomId==="learnAttack")advanceLesson(b===lessonBells[0]?4:5);
  hitCount++;
  spark(b.x, b.y, "#ffe99a", 12);
}
// A branch only contributes while its badge and a compatible weapon are equipped.
function equippedCombatBranch() {
  const id=hero.gear.job_eq;
  if (!id || !canUseJobWeapon(id,equippedFamily())) return null;
  return rules.getT2Branch(id);
}
function effectiveCombatArmor(m,branch) {
  const mastery=m.stun>time ? branch?.stunMastery?.defIgnoreVsStunned || 0 : 0;
  const ignore=Math.min(100,mastery+(typeof talentCombat==="undefined"?0:talentCombat.ignore(m))+jobEffect("def_ignore")+localTraining("def_ignore")+teamTraining("party_monster_def_down"));
  return Math.max(0,(m.type.def||0)*(m.curseUntil>time?1-m.curse:1)-jobEffect("def_down",m))*(1-ignore/100);
}
const meleeFamilies=new Set(["sword_1h","sword_2h","axe_1h","axe_2h","mace_1h","mace_2h","dagger"]);
function swordsmanGuard() {
  if(hero.gear.job_eq!=="job_swordsman_v1" || !canUseJobWeapon(hero.gear.job_eq,equippedFamily()))return;
  jobBuffs.set("riposte",{skillKey:"swordsman_shield_bash",skillName:"格擋反攻",value:20,until:time+3});
  syncHUD();
}
function berserkDefense() {
  return hero.gear.job_eq==="job_warrior_v1" && hero.hp*100<playerMaxHp*40 &&
    jobBuffs.get("atk_up")?.skillKey==="warrior_berserk" && jobEffect("atk_up") ? .8 : 1;
}
function combatDamageFactor(m,branch,weapon,projectile=false,stunned=m.stun>time) {
  const bonus=jobEffect("final_damage_up")+localTraining("final_damage_up")+teamTraining("party_damage_up")+
    (m.type.boss?teamTraining("party_boss_damage_up"):0);
  const rage=branch?.bloodRage;
  const blood=rage?Math.min(rage.capPct,Math.max(0,1-hero.hp/playerMaxHp)*100*rage.perMissPct):0;
  let factor=(1+bonus/100)*(1+jobEffect("damage_taken_up",m)/100)*(1+blood/100);
  const id=hero.gear.job_eq;
  const outgoing=badgeProfile(id).outgoing;
  if(outgoing && canUseJobWeapon(id,weapon))factor*=outgoing/100;
  if(projectile || !meleeFamilies.has(weapon))return factor;
  // Distance to the hurtbox edge, including large bosses and vertical separation.
  const gapX=Math.max(0,Math.abs(m.x-p.x)-m.bodyRadius);
  const gapY=Math.max(0,m.y-m.h-p.y,p.y-heroBodyHeight-m.y);
  if(gapX*gapX+gapY*gapY<=32*32)factor*=m.type.boss?1.18:1.12;
  if(id==="job_swordsman_v1" && canUseJobWeapon(id,weapon))factor*=1+jobEffect("riposte")/100;
  if(id==="job_dwarf_warrior_v1" && stunned && canUseJobWeapon(id,weapon))factor*=1.15;
  return factor;
}
// Roll per contact, including individual melee beats and pierced targets.
// Accuracy, spread, elemental effects and on-hit procs remain attack-specific.
function rollAttackModifiers(s) {
  const critical = Math.random() < s.crit + current("crit");
  const power = 1 + current("power");
  const tier = s.tierDamageMultiplier;
  const tierFinal = s.tierFinalDamageMultiplier;
  const final = s.finalDamageMultiplier;
  const crit = critical
    ? s.critDamage * s.tierCritDamageMultiplier *
      (1 + (jobEffect("crit_damage_up") + localTraining("crit_damage_up")) / 100) + current("impact")
    : 1;
  return {critical,power,tier,tierFinal,final,crit};
}
const improvisedAttackRate = 0.70;
function directHit(m, weapon = equippedFamily(), closeAttack = false, itemId = hero.gear.weapon, contact = null, frostAttack = null) {
  if(m.finale)return false;
  if (!m.engaged) {
    m.engaged = true;
    recordEncounter();
  }
  const beforeEffects=m.shared ? monsterEffects(m) : null;
  const isDice = weapon === "dice" && !closeAttack;
  const face = isDice ? talentRoll(resolvePreparedRoll(1 + Math.floor(Math.random() * 6))) : 0;
  if (isDice) stamp(face+" 點",p.x,p.y-heroBodyHeight-8,"#f1cbff");
  const equipment = equipmentEntries();
  if (itemId !== hero.gear.weapon) equipment.weapon = gearEntry(itemId);
  const improvised = closeAttack && Object.hasOwn(mpCosts, weapon);
  // The item still grants its equipped attributes. A bash uses the shared
  // bare-hand STR curve, without the casting weapon's main-stat or tier ATK.
  if (improvised) equipment.weapon = { ...equipment.weapon, weaponType: null };
  const s = stats(undefined, equipment);
  if (improvised) s.atk = Math.max(1, Math.round(s.atk * improvisedAttackRate));
  const branch=equippedCombatBranch(), armor=effectiveCombatArmor(m,branch);
  // Each contact has already been deduplicated for this swing. Roll per
  // monster before procs, contact effects or shared damage submission.
  if (!m.practiceBell &&
    Math.random() * 100 >=
    rules.calcHitChance({
      hit: s.hit,
      dodge: Math.max(
        0,
        m.type.dodge -
          jobEffect("dodge_down", m) -
          jobEffect("agi_down", m) * 0.5,
      ),
    })
  ) {
    const miss=stamp("MISS",m.x,m.y-m.h-5,"#dce9f8");
    Object.assign(miss,{target:m,originX:m.x,originY:m.y,ttl:.72});
    save();
    return;
  }
  const ice = frostAttack && frostActive() ? frostStance.stanceElement : null;
  const att = rules.resolveWeaponElement(s.equipment, m.type.element, ice ? {[ice.element]:ice.level} : null);
  const elem = rules.getElementMultiplier(
    att.element,
    m.type.element,
    att.level,
    m.type.elementLevel,
  );
  const mods = rollAttackModifiers(s);
  const critical = mods.critical;
  let dmg = Math.round(
    s.atk *
      mods.power * (1+(contact?.arrowBonus ?? 0)/100) *
      (s.dmgMin + Math.random() * (1 - s.dmgMin)) *
      elem *
      mods.tier * mods.tierFinal * mods.final *
      combatDamageFactor(m,branch,weapon) *
      (100/(100+Math.max(0,armor))) *
      (isDice ? diceFacePct[face - 1] / 100 : 1) *
      mods.crit,
  );
  if (branch?.sunSpirit && !hero.spiritReady) {
    dmg+=Math.round(s.atk*branch.sunSpirit.atkRatio/100);
    spark(m.x,m.y-m.h*.6,"#ffdd74",4);
  }
  let thirdDie=false;
  if (isDice && branch?.diceGod) {
    p.diceHits=((p.diceHits||0)+1)%3;
    thirdDie=p.diceHits===0;
    if(thirdDie) spark(m.x,m.y-m.h*.5,"#c98dff",8);
  }
  for (const k of cards()) {
    if (k === 5 || Math.random() * 100 >= procChances[k]) continue;
    switch (k) {
      case 26:
        if(m.poison?.left)dmg=Math.round(dmg*1.2);
        break;
      case 27:
        m.poison={weapon,n:Math.min(50,Math.max(1,Math.round(s.atk*(m.poison?.left ? .15 : .10)))),
          next:m.poison?.left ? m.poison.next : time+1,left:3};
        break;
      case 28: if(hero.hp>playerMaxHp*.5)buff("highAim",10,1);break;
      case 29: if(hero.hp>playerMaxHp*.6)buff("cityMagic",10,1);break;
      case 30: if(hero.hp>playerMaxHp*.8)buff("cityShadow",5,1);break;
      case 31: if(hero.hp<playerMaxHp*.5)buff("gargoyle",20,1);break;
      case 32:
        m.curse=activeAilments(m).some(k=>k!=="stagger") ? .15 : .10;
        m.curseUntil=time+2;
        break;
      case 33: stoneRegenHit();break;
      case 0:
        buff("guard", 5, 2, 15);
        break;
      case 1:
        buff("crit", 0.05, 3);
        break;
      case 2:
        m.blind = time + 1;
        break;
      case 3:
        heal(Math.min(m.hp, dmg) * 0.15);
        break;
      case 4:
        buff("impact", 0.15, 1);
        break;
      case 6:
        m.bleed = {
          weapon,
          n: Math.max(1, Math.round(m.type.hp * 0.005)),
          next: time + 1,
          left: 2,
        };
        break;
      case 7:
        metric("stun_count");
        applyEnemyControl(m, "stun", 1);
        break;
      case 8:
        m.weak = time + 2;
        break;
      case 9:
        m.charm = time + 2;
        break;
      case 10:
        heal(Math.min(m.hp, dmg) * 0.3);
        break;
      case 11:
        m.slow = time + 2;
        break;
      case 12:
        m.tear = {
          weapon,
          n: Math.round(s.atk * (m.tear && m.tear.left > 0 ? 0.15 : 0.1)),
          next: time + 1,
          left: 3,
        };
        break;
      case 13:
        if (!current("thunder")) {
          dmg += Math.round(s.atk * 1.1);
          buff("thunder", 1, 3);
          impact(m.x, m.y - m.h * .5, "thunder", 1);
        }
        break;
      case 14:
        m.ambush = Math.min(0.21, (m.ambushUntil > time ? m.ambush : 0) + 0.07);
        m.ambushUntil = time + 2;
        break;
      case 15:
        buff("power", 0.07, 2, 0.21);
        break;
      case 18:
        buff("slimeDef", cards().includes(0) && cards().includes(3) ? .50 : .15, 1);
        break;
      case 19:
        m.goblinWeak = Math.min(.10, (m.goblinUntil > time ? m.goblinWeak : 0) + .05);
        m.goblinUntil = time + 2;
        break;
      case 20:
        buff("wolfAgi", 3, 2);
        break;
      case 21:
        buff("stoneGuard", 10, 1);
        break;
      case 22:
        buff("crit", .15, 1);
        break;
      case 24:
        buff("grassPower", .05, 2, .10);
        break;
      case 25: {
        const pct = Math.min(.08, (m.bleed?.left ? m.bleed.pct || 0 : 0) + .02);
        m.bleed = {weapon, pct, n: Math.min(30, Math.max(1, Math.round(s.atk * pct))),
          next: m.bleed?.left ? m.bleed.next : time + 1, left: 3};
        break;
      }
      case 23:
      case 16:
        buff("dodge", 0.1, 2);
        break;
    }
  }
  const stunChance=localTraining("stun_chance_up");
  if(stunChance && Math.random()*100<stunChance){applyEnemyControl(m,"stun",1);metric("stun_count");}
  const strike = contact && { ...contact, face, action:contact.action||p.attackMotion, basic:true, style: impactStyle(weapon, closeAttack),
    weapon:contactFamily(weapon,closeAttack),projectile:!!shotRanges[weapon] && !closeAttack,motion:p.attackMotion,
    target: m, originX: m.x, originY: m.y };
  if (strike) placeContactSpark(strike);
  countFrostHit(frostAttack);
  const style=shotRanges[weapon] && !closeAttack ? "shot" : "melee";
  const firstHit = harmMob(m, dmg, critical, null, strike, weapon, beforeEffects && changedEffects(m,beforeEffects),style);
  if (m.hp > 0 && (thirdDie || Math.random() * 100 < s.combo)) {
    metric("combo_count");
    const followup = Math.max(1, Math.round(dmg * s.comboDamageMultiplier));
    harmMob(m, followup, false, firstHit, strike, weapon,null,style);
  }
  save();
  syncHUD();
  return !!firstHit;
}
const comboRevealDelay = 0.18;
function harmMob(m, dmg, crit = false, firstHit = null, strike = null, weapon = equippedFamily(),flags=null,style="melee",skill) {
  if (m.hp <= 0 || m.finale) return;
  if(strike && !firstHit && m.hammerMark>time)breakHammerMark(m,strike);
  if(m.hp<=0 || m.finale)return;
  if(strike && skill)strike.skillKey=skill;
  if(m.practiceBell){
    ringBell(m.practiceBell);
    return showMobDamage(m,dmg,crit,firstHit,strike);
  }
  const magic=spellImpact(weapon,style,skill);
  if(strike)strike.magic=magic;
  if(!firstHit && strike?.weapon && typeof talentCombat!=="undefined" && !cloudExpedition)
    ({damage:dmg,flags}=talentCombat.hit(m,dmg,crit,strike,weapon,flags,skill));
  if(m.shared)return sharedStrike(m,dmg,crit,firstHit,strike,weapon,flags,style,skill);
  const dealt = resolveMonsterDamage(m,dmg);
  metric("damage_total", dealt);
  if (!m.alert) {
    m.alert = true;
    m.nextCast = time + 0.65;
  }
  m.hurt = 0.3;
  if(!magic && (strike?.basic || strike?.beat) && !firstHit && dealt>0 && groundChainTarget(m)){
    strike.chain=meleeReaction(weapon,strike.beat)||groundChainStep(m.localChain);
    m.localChain={step:strike.chain,at:time};
  }
  if(!(firstHit && strike?.chain))
    applyMonsterBD(m,dmg,Math.sign(m.x-p.x)||p.dir,weapon,strike?.chain,style==="melee"?p.x:null,strike?.gale,magic);
  if(strike?.hammerLaunch && dealt>0)startHammerFlight(m,Math.sign(m.x-p.x)||strike.dir,dmg,null);
  if(strike?.axeLeg && dealt>0)applyAxeLeg(m,p.x,attackFloor(),strike.axeLeg);
  if(!m.hp && dealt>0)refundShadowKill(strike);
  const label=showMobDamage(m,dmg,crit,firstHit,strike);
  if (!m.hp) { markMonsterFall(m,dmg,Math.sign(m.x-p.x)||p.dir,0,weapon,strike?.chain,strike?.gale,magic); defeat(m,weapon); }
  return label;
}
let lastMonsterImpactSound = -Infinity;
function showMobDamage(m,dmg,crit,firstHit,strike) {
  if (strike?.weapon && !firstHit) {
    const hold=registerWeaponContact(m,strike,crit);
    beginContactFeedback(m,strike,crit,dmg,hold);
  }
  if (strike && !firstHit && time-lastMonsterImpactSound>=.035) {
    lastMonsterImpactSound=time;
    if (strike.weapon) gameAudio.weaponHit(strike.weapon,strike.role,crit,!m.practiceBell && !strike.magic && (strike.chain===3 || (!strike.chain && dmg>=monsterBDThreshold(m.type,strike.weapon))));
    else gameAudio.effect("hit/monster", .46);
  }
  impact(
    strike?.point[0] ?? m.x,
    strike?.point[1] ?? (m.y - m.h * 0.55),
    crit ? "critical" : "monster",
    strike?.dir ?? (Math.sign(m.x - p.x) || p.dir),
    0,
    strike,
  );
  let label = firstHit;
  if (firstHit) {
    firstHit.comboTotal = firstHit.damage + dmg;
    firstHit.revealAt = time + comboRevealDelay;
  } else {
    label = stamp((crit ? "✦ " : "") + dmg, m.x, m.y - m.h - 5,
      crit ? "#ffe272" : "#fff7db");
    label.target = m;
    label.originX = m.x;
    label.originY = m.y;
    label.damage = dmg;
    label.critical = crit;
    if(strike && !strike.basic){
      label.skillKey=strike.skillKey;
      label.skillWeapon=strike.weapon;
      label.frost=strike.frost;
    }
    if(strike?.cutLabels){
      label.cutLabels=strike.cutLabels;
      label.cutLabels.push(label);
      label.cutStage=strike.gale || (strike.axeLeg===2?3:1);
      if(strike.axeLeg===2){
        label.axeReturn=strike.axeVolley;
        label.row=strike.axeRow;
      }
      label.start=time;
    }
  }
  return label;
}
function defeat(m,weapon,xp=m.type.exp,countKill=true,serverDrops=null,serverGold=null,serverJob=null) {
  if(roomId==="learnCombat")return lessonDefeat(m);
  if(serverJob)grantJobExperience(serverJob.jobBadge,serverJob.jobXp);
  else if(xp>0)grantJobExperience(hero.gear.job_eq,StoryJobs.share(m.type.id,m));
  if(countKill){recordJobKill(weapon,m.type);recordJourneyKill(m.type);metric("battle_win");}
  xp=Math.round(xp*(1+teamTraining("party_exp_gain_up")/100));
  const up = gainXP(xp);
  if (up) {
    notice("升到 Lv." + hero.level + "！");
    spark(p.x, p.y - 28, "#ffdc71", 24);
  }
  if(xp>0)stamp({experience:xp});
  const gold = Math.round((serverGold ?? 0) * (1 + localTraining("gold_gain_up") / 100));
  if (gold > 0) {
    hero.gold += gold;
    fieldChat.recordLoot([[null, gold]]);
  }
  const rewards = [];
  if (serverDrops) rewards.push(...serverDrops);
  else FieldLoot.roll(m.type.id,m.type,catalog.items,rules.ENHANCE_GEMS,
    (id,n=1)=>rewards.push([droppedItem(id,m.type),n]),{
      quantity:(m.golden?5:1)*(1+localTraining("gold_gain_up")/100),
      elite:m.elite,golden:m.golden,lord:m.lord,rare:m.shiny,rareBonus:1+localTraining("rare_drop_rate_up")/100
    });
  if (rewards.length) {
    scatterDrops(rewards, m);
    gameAudio.effect("drop");
  }
  save();
  syncHUD();
}
function applyEnemyAilment(kind, damage) {
  if (kind === "shock") {
    p.stun = time + 1;
    p.vx = 0;
    p.recoil = 0;
    p.vy = Math.max(0, p.vy);
  } else if (kind === "spell") {
    p.slow = time + 2;
  } else if (kind === "arrow" || kind === "fan") {
    // Refresh the duration without postponing the next tick or stacking damage.
    p.bleed = { n: Math.max(1, Math.round(damage * 0.1)), left: 3,
      next: p.bleed?.left ? p.bleed.next : time + 1 };
  }
}
function tickPlayerBleed() {
  const bleed = p.bleed;
  if (!bleed?.left || time < bleed.next) return;
  bleed.left--;
  bleed.next++;
  if(cloudExpedition)return;
  if(p.mapProtectionUntil>time)return;
  const damage = Math.min(hero.hp, talentCombat.absorb(bleed.n,null,"bleed"));
  if(damage>0)breakTrialStreak();
  hero.hp -= damage;
  restingTime = 0;
  stamp("−" + damage, p.x, p.y - 43, "#ff726b");
  if (!hero.hp) fallPlayer();
  save();
  syncHUD();
}
function contact(
  m,
  multiplier = 1,
  direction = Math.sign(p.x - m.x) || -p.dir,
  kind = null,
) {
  if (hero.downed || p.mapProtectionUntil > time || p.dodgeInvulnerableUntil > time || p.safe > 0 || (!m.finale && enemyDisabled(m))) return;
  restingTime = 0;
  p.safe = 1.05;
  p.hurtProtection = false;
  if (jobEffect("invincible_short")) return;
  if (jobEffect("force_crit_fail", m)) {
    m.jobEffects.delete("force_crit_fail");
    harmMob(m, Math.max(1, Math.round(12 + 4 * m.type.level)));
    return;
  }
  const s = stats();
  if (
    Math.random() * 100 >=
    rules.calcHitChance({
      hit: m.type.hit - jobEffect("hit_down", m),
      dodge: s.dodge,
      bonus: -100 * current("dodge") - (m.blind > time ? 15 : 0),
    })
  ) {
    impact(p.x, p.y - 22, "evade", -direction);
    const counter=localTraining("counter_on_dodge");
    if(counter)harmMob(m,Math.max(1,Math.round(s.atk*counter/100)),false,null,null,equippedFamily(),null,"shot");
    talentCombat.defend(m,"dodge");
    metric("dodge_count");
    save();
    stamp("閃避", p.x, p.y - 58);
    return;
  }
  const branch=equippedCombatBranch();
  if (Math.random() * 100 < s.blockChance) {
    impact(p.x, p.y - 22, "guard", -direction);
    metric("block_count");
    talentCombat.defend(m,"block");
    if(activeTalentPath()?.key!=="swordsman_a")swordsmanGuard();
    stamp("格擋", p.x, p.y - 58);
    const shield=catalog.items[hero.gear.shield];
    if (branch?.key==="holyblade" && hero.stance==="defense" && shield && !shield.weapon &&
        Math.abs(m.x-p.x)<=m.bodyRadius+42 && Math.abs(m.y-p.y)<=32) {
      const bash=Math.max(1,Math.round(s.atk*branch.stances.defense.shieldBashPct/100));
      const point=[m.x,m.y-m.h*.5];
      harmMob(m,bash,false,null,{point,dir:-direction,angle:0,style:"crush",target:m,originX:m.x,originY:m.y});
    }
    save();
    return;
  }
  let damage = Math.max(
    1,
    Math.round(
      (12 + 4 * m.type.level) *
        multiplier *
        (m.type.boss ? 1.4 : 1) *
        (m.curseUntil>time?1-m.curse:1) * (m.weak > time ? 0.8 : 1) *
        (m.goblinUntil > time ? 1 - m.goblinWeak : 1) *
        (m.charm > time ? 0.85 : 1) *
        (m.ambushUntil > time ? 1 - m.ambush : 1) -
        current("guard") * 0.42,
    ),
  );
  const magic=kind==="spell" || kind==="fan" || kind==="eclipse";
  const defense=magic ? s.magicDef : s.def;
  damage = Math.max(
    1,
    Math.round(
      (damage - s.flatDef) *
        (1 - defense / 100) *
        berserkDefense() * (1-current("petrify")) * (1 - jobEffect("damage_reduction") / 100) *
      (1-teamTraining("party_damage_reduction")/100)*(1-(multiplier>1?teamTraining("party_crit_damage_reduction"):0)/100)*
        (1 - jobEffect("atk_down", m) / 100) *
        (1 - jobEffect("final_damage_down", m) / 100) *
        rules.getSameElementResist(s.equipment, m.type.element).mult,
    ),
  );
  // Apply party difficulty after fixed defence, once per hit.
  if((m.lord || m.arenaHp) && m.bossDamageScale>1)damage=Math.round(damage*Math.min(4,m.bossDamageScale));
  breakTrialStreak();
  damage=talentCombat.absorb(damage,m,kind);
  if(!damage){p.safe=Math.max(p.safe,.25);stamp("抵擋",p.x,p.y-48,"#abfcff");return;}
  hero.hp = Math.max(0, hero.hp - damage);
  if (branch?.sanctum && hero.hp>0) {
    const cap=Math.round(playerMaxHp*branch.sanctum.barrierBasePct/100);
    const value=Math.min(cap,jobEffect("resonance")+damage);
    jobBuffs.set("resonance",{value,until:time+10,skillKey:"barrier_mage_reflect",skillName:"結界蓄能 "+value});
  }
  if (kind && enemyTechniqueKey(kind,m.type.id)) {
    activeCastSeals.push({key:enemyTechniqueKey(kind,m.type.id),actor:p,dir:direction,start:time});
  }
  gameAudio.effect("hit/monster", 0.7);
  const planted=talentCombat.steady();
  p.recoil = planted?0:direction * 128 * (1-s.knockResist/100);
  // A light hit only moves the caster. Use actual post-mitigation damage.
  const interrupted=channelingMagic() && (kind==="shock" || damage*10>=playerMaxHp);
  if(interrupted && hero.hp)stamp("中斷",p.x,p.y-64,"#ffb393");
  if(p.ground)p.floorY=p.y;
  if (!hero.hp || kind==="shock" || interrupted) {
    finishMelee();
    endWeaponCast();
    p.at=0;
    p.badgeAction=null;
    bufferedAction=null;
  } else if (p.at>0 && p.ground && !p.wind && !p.jumpQueued) {
    (weaponCast || p.attackMotion).liftedByHit=true;
  }
  p.hitTime = 0.23;
  p.safe = 2;
  p.hurtProtection = true;
  if(!kind)impact(...bodyContactPoint(m,direction),"body",direction);
  else impact(p.x, p.y - 25, "player", direction);
  if(!planted){p.vy = -90;p.ground = false;}
  p.wind = 0;
  p.grace = 0;
  p.jumpQueued = 0;
  stamp("−" + damage, p.x, p.y - 48, "#ffb0ae");
  if (cards().includes(5) && Math.random() < 0.15)
    harmMob(m, Math.max(1, Math.round(damage * 0.3)));
  if(hero.hp===0 && roomId==="learnCombat"){
    hero.hp=stats().hp;
    enter(roomId);
    notice("回到起點 · 已保留擊倒進度");
  }else if (hero.hp === 0) fallPlayer();
  else applyEnemyAilment(kind, damage);
  save();
  syncHUD();
}
function drink(id = potionId) {
  if (hero.downed) return false;
  const resource = potionResource(id);
  if (!resource) return false;
  const item = catalog.items[id];
  if (!hero.bag[id]) {
    notice(item.name + "已用完");
    return false;
  }
  const max = resource === "hp" ? stats().hp : stats().maxMp;
  if (hero[resource] >= max) {
    notice(resource === "hp" ? "生命已滿" : "魔力已滿");
    return false;
  }
  if(cloudExpedition)sendLocalInput({type:"potion",item:id});
  put(id, -1);
  restoreVital(resource, potionAmount(id), max);
  gameAudio.drink();
  save();
  syncHUD();
  return true;
}
