"use strict";
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadBson } = require('./verify-normal-progression');
const { MonsterService } = require('../src/services/monster/monsterService');
const { WORLD_BOSS_ZONES } = require('../src/services/worldBoss/worldBossService');
const { LIVE_ZONES } = require('../src/shared/encounterGroup');
const { createCompanion } = require('../src/shared/ownedCompanions');
const owned = require('../src/services/realtime/ownedCompanionCombat');
const parts = require('../src/services/realtime/hellfangLiveCombat');
const turns = require('../src/services/battle/turnBattlePotions');
const quiz = require('../src/services/realtime/hutaoLiveQuiz');
const rabbit = require('../src/shared/rabbitLiveEvent');
const { beginMonsterAction } = require('../src/services/realtime/monsterActionClock');
const progress = { displayName:'主人', attributes:{}, inventory:[], combatPotionPlan:{} };
const stats = { atk:1, maxHp:100000, str:10, agi:20, vit:30, int:10, dex:100, luk:1,
  level:50, hit:100, dodge:0, crit:0, combo:0, def:0, flatDef:0, dmgMin:1, dmgMax:1, weaponType:'sword' };
const fighter = createCompanion('egret','test-sword');
fighter.attributes.str = fighter.attributes.dex = 100000000;
fighter.level = 50;
const services = { companionService:{battleFormation:async()=>({companions:[structuredClone(fighter)]}),deployedForBattle:async()=>[structuredClone(fighter)]},
  worldBossServiceFor:()=>({ resolvePhase:()=>({phase:1,atkMultiplier:1,defMultiplier:1}) }) };

async function live(monster) {
  const {zone} = monster;
  const actor = {actorId:'owner',actorName:'主人',stats,options:{playerLevel:50,equipped:{}},hp:stats.maxHp,maxHp:stats.maxHp};
  const room = {zone,monster,members:new Map([[actor.actorId,actor]]),sc:services,hutaoEvent:{resolvedMarks:[]},epoch:0,enemyTick:1000};
  let state = {currentHp:monster.calc.maxHp,damageMap:{},participants:[],normalLive:{actors:{owner:{hp:actor.hp,maxHp:actor.maxHp,active:true,part:'head'}}}};
  if (parts.usesLiveBossRules(zone)) state = parts.ensureParts(state,monster.calc.maxHp,zone);
  const saved = state.normalLive.actors.owner;
  await owned.join(services,zone,actor,saved,0);
  Object.assign(saved.ownedSquad[1].stats,stats,{atk:20000000,hit:100});
  if (zone === parts.ZONE) saved.ownedSquad[1].equipment.weapon = { elements:{water:3} };
  assert.deepEqual(saved.ownedCompanionIds,[fighter.id]);
  assert.equal(owned.scene(room,state,0)[0].ownerId,'owner');
  const contacts = [];
  const pulse = at => owned.advance(room,state,{at,enemy:false,steps:[],contacts,health:[],clock:beginMonsterAction(room,state,at,false)});
  const before = structuredClone(state);
  assert.ok(pulse(1000));
  assert.ok(state.currentHp < before.currentHp,zone+' companion must inflict damage alone');
  assert.equal(state.damageMap.owner.damage,before.currentHp-state.currentHp);
  assert.deepEqual(state.participants,['owner']);
  assert.ok(contacts.some(c=>c.actorId==='owned:owner:'+fighter.id && c.damage>0));
  if (zone === parts.ZONE) {
    assert.ok(state.worldBossPartsHp.head < before.worldBossPartsHp.head);
    assert.equal(state.normalLive.hellfangStages.elementDamage.water, before.currentHp-state.currentHp, "only effective companion HP counts");
    assert.equal(state.worldBossPartsHp.body,before.worldBossPartsHp.body);
  }
  if (zone.endsWith('midnight') || zone===rabbit.ZONE || zone.includes('hutao')) {
    const floor = zone.includes('hutao') ? quiz.threshold(room,state).hp : Math.floor(monster.calc.maxHp*.7);
    assert.equal(state.currentHp,floor);
    pulse(20000);
    assert.equal(state.currentHp,floor);
  }
  if (zone==='metal_throne') assert.ok(state.normalLive.steelCrownSeal.phase>1);
}
async function turn(monster) {
  const options = {part:'body',zone:monster.zone,isWorldBoss:true,monsterIsBoss:true,monsterLevel:monster.level,playerLevel:50,equipped:{},forcePlayerHit:true};
  const fight = sc => turns.fight(sc,'owner',monster.zone,progress,stats,monster.calc,monster.name,1000,2,options);
  const solo = await fight({});
  const party = await fight(services);
  assert.ok(solo.totalDamage<1000);
  assert.equal(party.outcome,'win');
  assert.equal(party.totalDamage,1000);
  assert.deepEqual(party.ownedCompanionIds,[fighter.id]);
  assert.ok(party.roundLogs.some(text=>text.includes('艾妲')));
}
function lineup(ownerRow) {
  return { companionService: { battleFormation: async () => ({
    ownerRow, companions: ['healer', 'egret', 'brant'].map((key, index) =>
      Object.assign(createCompanion(key, key), { row: [2, 0, 1][index] })),
  }) } };
}

async function liveHits({ action = 1, fraction = 1, ownerRow = 2, frontHp = 10000, atk = 30 } = {}) {
  const zone = 'metal_throne';
  const base = { ...stats, agi: 1, maxHp: 100000, level: 1 };
  const monster = { zone, name: '赫鋼', level: 1, isBoss: true, calc: { ...base, atk } };
  const owner = { actorId: 'hero', actorName: '主人', stats: base, monsterStats: monster.calc,
    options: { equipped: {}, zone, monsterIsBoss: true, playerLevel: 1 }, session: {}, hp: base.maxHp, attackAt: 99999 };
  const room = { zone, monster, members: new Map([['hero', owner]]), epoch: 0, enemyTick: 1000 };
  const saved = { hp: owner.hp, maxHp: owner.hp, active: true };
  const state = { currentHp: Math.round(base.maxHp * fraction), damageMap: {}, normalLive: { actors: { hero: saved } } };
  await owned.join(lineup(ownerRow), zone, owner, saved, 0);
  for (const ally of saved.ownedSquad.slice(1)) {
    ally.stats = { ...base };
    ally.hp = ally.maxHp = ally.id === 'egret' ? frontHp : base.maxHp;
  }
  const clock = beginMonsterAction(room, state, 1000, true);
  clock.steelCrownAction = action;
  const args = { at: 1000, enemy: true, clock, health: [], contacts: [], steps: [] };
  owned.advance(room, state, { ...args, beforeOwner: true });
  const result = require('../src/services/realtime/normalLiveAction').action(
    { now: () => 1000, partyEffects: () => [] }, room, owner, state, true, clock);
  saved.hp = result.finalPlayerHp;
  args.steps.push({ a: owner, result });
  owned.advance(room, state, args);
  return Object.fromEntries(saved.ownedSquad.map(a => [a.id, a.maxHp - (a.isOwner ? saved.hp : a.hp)]));
}

async function verifyFormation() {
  const ordinary = await liveHits();
  assert.ok(ordinary.egret > 0);
  assert.deepEqual([ordinary.hero, ordinary.healer, ordinary.brant], [0, 0, 0]);
  const ownerFirst = await liveHits({ ownerRow: 0 });
  assert.ok(ownerFirst.hero > 0);
  assert.equal(ownerFirst.egret, 0);
  const lethal = await liveHits({ frontHp: 1 });
  assert.equal(lethal.egret, 1);
  assert.equal(lethal.brant, 0, 'a lethal hit does not spill');
  const multi = await liveHits({ frontHp: 1, atk: 600 });
  assert.equal(multi.egret, 1);
  assert.ok(multi.brant > 0);
  assert.equal(multi.hero, 0);
  const special = await liveHits({ action: 3 });
  assert.ok(Object.values(special).every(loss => loss > 0), 'hammer reaches every original target');
  const mixed = await liveHits({ action: 3, fraction: 0.2 });
  assert.ok(mixed.egret > mixed.brant && mixed.brant > 0, 'front takes ordinary hit plus drones');
  assert.ok(mixed.hero > 0 && mixed.healer > 0, 'drones reach the rear');

  const base = { ...stats, agi: 1, level: 1 };
  const options = { zone: 'elite', isWorldBoss: true, monsterIsBoss: true, monsterLevel: 1, playerLevel: 1, equipped: {} };
  const monster = { ...base, atk: 8 };
  const fight = ownerRow => turns.fight(lineup(ownerRow), 'hero', options.zone, progress,
    base, monster, '大史王', base.maxHp, 1, options);
  const rear = await fight(2);
  assert.equal(rear.finalPlayerHp, base.maxHp);
  assert.ok(rear.roundLogs.some(l => /艾妲 受到 [1-9]/.test(l)));
  const front = await fight(0);
  assert.ok(front.finalPlayerHp < base.maxHp);
  assert.ok(!front.roundLogs.some(l => /艾妲 受到 [1-9]/.test(l)));
  const aoe = await turns.fight(lineup(2), 'hero', 'event_boss_christmas_ribbon', progress,
    base, monster, '諾艾菈', base.maxHp, 1, { ...options, zone: 'event_boss_christmas_ribbon' });
  assert.ok(aoe.finalPlayerHp < base.maxHp && aoe.roundLogs.some(l => /盧卡 受到 [1-9]/.test(l)));
  const steel = await turns.fight(lineup(2), 'hero', 'metal_throne', progress,
    base, monster, '赫鋼', base.maxHp, 3, { ...options, zone: 'metal_throne' });
  assert.ok(steel.finalPlayerHp < base.maxHp, 'hammer hits the owner behind the front');
  assert.ok(steel.roundLogs.some(l => /盧卡 受到 [1-9]/.test(l)), 'the rear companion receives the same third-action hammer');
  console.log('PASS world boss ordinary, same-row, lethal, multi-hit, mixed and special targeting in live and turn battles');
}
async function verify(monsters) {
  Math.random=()=>.5;
  await verifyFormation();
  for (const zone of Object.keys(WORLD_BOSS_ZONES)) {
    const monster=monsters.find(m=>m.zone===zone && m.isBoss);
    assert.ok(monster,zone);
    if (LIVE_ZONES.has(zone)) await live(monster);
    else await turn(monster);
    console.log('PASS',monster.name);
  }
}
async function run() {
  const snapshot=loadBson(path.join(process.argv[2],'monsters.bson'));
  await verify(await new MonsterService({findAll:async()=>snapshot}).listMonsters());
}
if (require.main === module) run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports = { verify };
