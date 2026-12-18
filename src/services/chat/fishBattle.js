"use strict";

const { randomUUID } = require("crypto");
const { NORMAL_LEVEL_BANDS } = require("../../shared/normalZoneExp");
const { getPublicZoneKeys, ZONE_BY_KEY, isEventZone } = require("../../shared/zones");
const { isWorldBossZone } = require("../worldBoss/worldBossService");
const { pickWeightedNextMonster } = require("../battle/zoneTransitions");
const { calcPlayerStats } = require("../../shared/combatStats");
const { runCombatLoop } = require("../../shared/combatLoop");
const { buildTimeline } = require("../../shared/battlePresentationParser");
const { monsterCardOptions, recordMonsterAction, applyMonsterHp } = require("../realtime/monsterActionClock");
const { calculateBattleTickMs } = require("../../shared/battleTiming");
const { collectEquipmentEffects } = require("../../shared/effectEngine");
const { scaleSupportPartyEffects } = require("../../shared/supportAuraScaling");
const { petCombatOptions } = require("../../shared/petFamilyBonuses");
const { bestiaryRequirement, bestiaryBonusPct } = require("../../shared/bestiary");

const { BASE_JOBS, T2_BRANCHES, resolveJobKey } = require("../../shared/jobAdvancement");
const { SUPPORT_JOB_KEYS } = require("../battle/zoneBattleState");
const rank = {tank:0,dps:1,novice:1,support:2};
const legacyJobs = new Map();
for (const [key,job] of Object.entries(BASE_JOBS)) {
  legacyJobs.set(job.name,job.badgeId);legacyJobs.set(key,job.badgeId);
  for (const branch of T2_BRANCHES[key] || []) {
    legacyJobs.set(branch.key,branch.id);legacyJobs.set(branch.name,branch.id);
  }
}
function fishRole(progress) {
  const equipped=progress?.equipment?.job_eq;
  const name=equipped?.itemName || equipped?.name || progress?.job;
  const itemId=equipped?.itemId || equipped?.id || legacyJobs.get(name) || name;
  const key=resolveJobKey({itemId,itemName:name});
  if (!key) return "novice";
  if (SUPPORT_JOB_KEYS.has(key)) return "support";
  if (key==="dwarf_warrior" || (key==="swordsman" && itemId!=="job_swordoni_t2_v1")) return "tank";
  return "dps";
}

function zonesFor(level) {
  const open = getPublicZoneKeys().filter(key => NORMAL_LEVEL_BANDS[key]);
  const distance = key => {
    const [lo, hi] = NORMAL_LEVEL_BANDS[key];
    return Math.max(0, lo-level, level-hi)*100 + hi-lo;
  };
  const best = Math.min(...open.map(distance));
  return open.filter(key => distance(key) === best);
}

class FishBattle {
  static async prepare(sc, profiles, now) {
    if (!profiles.length) return null;
    const mean = Math.floor(profiles.reduce((n, f) => n + f.progress.level, 0) / profiles.length);
    const zones = zonesFor(mean);
    while (zones.length) {
      const [zone] = zones.splice(Math.floor(Math.random()*zones.length), 1);
      const pool = await sc.monsterService.listMonsters({ zone, includeDisabled: false });
      const m = pickWeightedNextMonster(pool.filter(m => !isWorldBossZone(m.zone) && !isEventZone(m.zone) && m.calc?.maxHp > 0));
      if (!m) continue;
      const cards = m.equipment?.special_1?.monsterCardSkill?.key ? [m.equipment.special_1]
        : await sc.itemRepository.findByExactName(m.name + "卡");
      return new FishBattle(sc, zone, m, cards[0], now, mean);
    }
    return null;
  }
  constructor(sc, zone, monster, card, now, mean) {
    this.sc = sc;
    this.zone = zone;
    this.monster = monster;
    this.hp = this.maxHp = monster.calc.maxHp;
    this.equipment = card ? { special_1: card } : {};
    this.actors = new Map();
    this.participants = new Map();
    this.enemyTick = calculateBattleTickMs(monster.calc.agi);
    this.startClock(now);
    this.id = randomUUID();
    this.monsterClock = {turn:0, cooldowns:{}, readyTurns:{}, triggerCounts:{}};
    this.mean = mean;
  }
  startClock(now) {
    this.startedAt=now;this.enemyAt=now+2050;this.until=now+35000;
  }
  add(f, now, startHealth = f.health) {
    if (this.actors.has(f.key) || startHealth <= 0) return;
    if (!this.participants.has(f.owner || f.key)) this.participants.set(f.owner || f.key, f.key);
    const p = f.progress;
    const equipped = { ...p.equipment };
    const pet = this.sc.petService?.buildPetCombatEntry(p);
    if (pet) equipped.pet_companion = pet;
    const inventory = p.inventory || [];
    const stats = calcPlayerStats(p.attributes, equipped, p.activeEffects || [], inventory,
      { zone: this.zone, pkRating: p.pkRating, ...petCombatOptions(p) });
    const raw = collectEquipmentEffects(equipped, "passive", { equipped, inventory }).filter(e => e.target === "party");
    const auras = scaleSupportPartyEffects(raw, { providerStats: stats, equipped, inventory, zone: this.zone });
    const options = { windDirectionStep: require("../../shared/windDirection").read(p),
      zone: this.zone, playerName: f.name, playerLevel: p.level, equipped, inventory,
      monsterElement: this.monster.element, monsterElementLevel: this.monster.elementLevel || 1,
      monsterEquipped: this.equipment, monsterIsBoss: !!this.monster.isBoss,
      bestiaryBonusPct: bestiaryBonusPct(p.bestiary?.[this.monster.id] || 0, bestiaryRequirement(this.monster, false)) };
    this.actors.set(f.key, { fish: f, role:fishRole(p), stats, auras, options, session: {}, hp: Math.max(1, Math.round(startHealth*stats.maxHp)),
      maxHp: stats.maxHp, tick: calculateBattleTickMs(stats.agi), at: now+2350+Math.random()*300,
      attacks: 0, enemyTurns: 0, damage: 0 });
  }
  summary(now=this.startedAt) {
    return { id: this.id, introMs:Math.max(0,1600-Math.max(0,now-this.startedAt)),
      roles:Object.fromEntries([...this.actors].map(([key,a])=>[key,a.role])), name: this.monster.name, image: this.monster.imageThumbnailUrl || this.monster.imageUrl,
      zone: ZONE_BY_KEY[this.zone]?.label || this.zone, mean: this.mean, hp: this.hp, maxHp: this.maxHp };
  }
  end() {
    this.ended = true;
    this.wipedOut = this.hp > 0 && this.actors.size > 0 && [...this.actors.values()].every(a => a.hp <= 0);
  }
  advance(now) {
    const turns = [];
    const living = [...this.actors.values()].filter(a => a.hp > 0);
    if (now > this.until || !living.length || !this.hp) { this.end(); return turns; }
    const act = (a, enemy, clock) => {
      const partyEffects = living.filter(s => s.hp > 0).flatMap(s => s.auras.map(e => ({ ...e,
        sourceDiscordId: s.fish.key, isSelfAura: s === a })));
      const startHp = enemy ? clock.startHp : this.hp;
      const previous = a.lastResult;
      const cmd = { ...monsterCardOptions({...clock,enemy},previous), ...a.options, partyEffects, actionSession: a.session, partyActorId: a.fish.key, liveNormalCombat: true,
        startPlayerHp: a.hp, startMonsterHp: startHp, monsterActionRound: a.enemyTurns + 1,
        tickJobSkillCooldowns: !enemy, skipPlayerAttack: enemy, skipMonsterAttack: !enemy,
        monsterActiveEffects: previous?.monsterActiveEffects || [], stunRoundsLeft: previous?.stunRoundsLeft || 0,
        monsterStunImmuneUntil: previous?.monsterStunImmuneUntil || 0, monsterKnockbackPending: previous?.monsterKnockbackPending,
        sageMistPending: previous?.sageMistPending, forceMonsterCritFailPending: previous?.forceMonsterCritFailPending };
      const result = runCombatLoop(a.stats, this.monster.calc, this.monster.name, this.maxHp, 15, cmd);
      if (![result.finalPlayerHp,result.finalMonsterHp,result.playerMaxHp].every(Number.isFinite)) throw new Error("Invalid fish combat result");
      if (enemy) recordMonsterAction(clock,result,startHp);
      a.lastResult = result.cumulative;
      a.options.playerActiveEffects = result.playerActiveEffects;
      const before = a.hp;
      a.hp = Math.max(0, Math.min(result.playerMaxHp, result.finalPlayerHp));
      a.maxHp = result.playerMaxHp;
      a.fish.health = a.hp/a.maxHp;
      if (!enemy) this.hp = Math.max(0, Math.min(this.maxHp, result.finalMonsterHp));
      a.damage += Math.max(0, result.totalDamage);
      if (enemy) a.enemyTurns++;
      else { a.attacks++; a.at = now+a.tick; }
      a.done ||= result.actionComplete || a.attacks >= 15;
      const damage = Math.max(0, before - a.hp);
      const miss = enemy && !damage && buildTimeline(result.roundLogs, a.fish.name, this.monster.name, result.diceEvents)
        .some(event => event.type === "miss" && event.target === "player");
      turns.push({ key: a.fish.key, enemy, health: a.fish.health, hit: damage > 0, damage, miss, hp: this.hp });
    };
    if (now >= this.enemyAt) {
      const clock = this.monsterClock;
      clock.turn++;
      for (const [key,ready] of Object.entries(clock.readyTurns)) clock.cooldowns[key] = Math.max(0,ready-clock.turn);
      const pulse = { ...clock, enemy:true, startHp:this.hp, nextTriggerCounts:{...clock.triggerCounts}, damage:0, healed:0 };
      const front=Math.min(...living.map(a=>rank[a.role]));
      for (const actor of living.filter(a=>rank[a.role]===front)) act(actor, true, pulse);
      clock.triggerCounts = pulse.nextTriggerCounts;
      const state = { currentHp:this.hp };
      applyMonsterHp(state, this, pulse);
      this.hp = state.currentHp;
      for (const turn of turns) turn.hp = this.hp;
      this.enemyAt = now + this.enemyTick;
    }
    for (const a of living) if (this.hp && a.hp && !a.done && now >= a.at) act(a, false, this.monsterClock);
    if (!this.hp || living.every(a => a.done || !a.hp)) this.end();
    return turns;
  }
}
module.exports = { FishBattle, zonesFor, fishRole };
