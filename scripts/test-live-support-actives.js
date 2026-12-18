"use strict";
const assert = require("node:assert/strict");
const { cast: castSpirit } = require("../src/services/realtime/liveSunSpirit");
const { cast: castBanner, buffStats } = require("../src/services/realtime/liveBattleBanner");
const { setEnabled: setBardEnabled } = require("../src/services/realtime/liveBardSwitch");
const copy = value => structuredClone(value);

async function run() {
  let now = 100_000;
  const progress = {
    sage: { seasonKey: "s", activeCharacterSlot: 1, updatedAt: "v0", inventory: [{ itemId: "battle-banner", uuid: "flag-1", stackCount: 2 }] },
    spirit: { seasonKey: "s", activeCharacterSlot: 1, updatedAt: "v0", inventory: [] },
    bard: { seasonKey: "s", activeCharacterSlot: 1, updatedAt: "v0", inventory: [] },
  };
  let state = { activeMonsterSeq: 1, currentHp: 1000, normalLive: { actors: {
    sage: { id: "sage-battle", name: "兵聖", hp: 100, maxHp: 100, active: true, seasonKey: "s", slot: 1 },
    spirit: { id: "spirit-battle", name: "聖靈師", hp: 100, maxHp: 100, active: true, seasonKey: "s", slot: 1 },
    fallen: { id: "fallen-battle", name: "隊友", hp: 0, maxHp: 100, active: false },
    bard: { id: "bard-battle", name: "吟遊詩人", hp: 100, maxHp: 100, active: true, seasonKey: "s", slot: 1, bardEnabled: false },
  } }, normalLiveDeath: { fallen: { recoverAt: 130000 } } };
  const sc = { progressRepository: {
    findByPlayerId: async id => copy(progress[id]),
    saveIfUnchanged: async (next, version) => { if (progress[next.discordId || "sage"]?.updatedAt !== version) return false; progress.sage = copy(next); return true; },
  }, monsterService: {
    getState: async () => copy(state),
    saveStateIfActiveMonster: async candidate => { state = copy(candidate); return true; },
  } };
  const members = new Map([
    ["sage", { id: "sage-battle", actorId: "sage", actorName: "兵聖", hp: 100, maxHp: 100, done: false }],
    ["spirit", { id: "spirit-battle", actorId: "spirit", actorName: "聖靈師", hp: 100, maxHp: 100, done: false }],
    ["fallen", { id: "fallen-battle", actorId: "fallen", actorName: "隊友", hp: 0, maxHp: 100, done: false }],
    ["bard", { id: "bard-battle", actorId: "bard", actorName: "吟遊詩人", hp: 100, maxHp: 100, done: false }],
  ]);
  const room = { sc, zone: "normal", seq: 1, members, closed: false };
  const engine = { now: () => now, players: new Map([
    ["sage", { ...members.get("sage"), initial: { zone: "normal" }, options: { equipped: { job_eq: { itemId: "job_sage_t2_v1" } } }, stats: { atk: 100, agi: 100 } }],
    ["spirit", { ...members.get("spirit"), initial: { zone: "normal" }, options: { equipped: { job_eq: { itemId: "job_spiritmaster_t2_v1" } }, sunSpiritHpPct: 100 }, result: null }],
    ["bard", { ...members.get("bard"), initial: { zone: "normal" }, options: { equipped: { job_eq: { itemId: "job_minstrel_t2_v1" } }, partyEffects: [{ key: "party_agi_up", srcItem: "吟遊詩人徽章", sourceDiscordId: "bard", params: { value: 8 } }, { key: "party_atk_up", srcItem: "其他道具", sourceDiscordId: "bard", params: { value: 3 } }] } }],
  ]), zones: new Map([["normal", room]]), serial: async (_zone, task) => task(), updateScene: () => {} };
  const revived = await castSpirit(engine, "spirit", "spirit-battle", "revive-player-01", "revive_player", "fallen");
  assert.equal(revived.hp, 30); assert.equal(state.normalLive.actors.spirit.result.sunSpirit.hp, 0);
  assert.equal(state.normalLive.actors.fallen.hp, 30); assert.equal(members.get("fallen").hp, 30);
  assert.deepEqual(await castSpirit(engine, "spirit", "spirit-battle", "revive-player-01", "revive_player", "fallen"), revived);
  const summoned = await castSpirit(engine, "spirit", "spirit-battle", "revive-spirit-01", "revive_spirit");
  assert.equal(summoned.spiritHp, 50); assert.equal(summoned.cooldownUntil, now + 60000);
  state.normalLive.actors.spirit.result.sunSpirit.hp = 0;
  await assert.rejects(castSpirit(engine, "spirit", "spirit-battle", "revive-spirit-02", "revive_spirit"), /冷卻/);
  members.get("fallen").hp = 0; state.normalLive.actors.fallen.hp = 0;
  const banner = await castBanner(engine, "sage", "sage-battle", "battle-banner-01");
  assert.equal(banner.until, now + 30000); assert.equal(progress.sage.inventory[0].stackCount, 1);
  assert.equal(state.normalLive.actors.spirit.battleBannerUntil, banner.until);
  assert.equal(state.normalLive.actors.fallen.battleBannerUntil, banner.until, "a fallen member keeps the remaining formation after revival");
  assert.deepEqual(await castBanner(engine, "sage", "sage-battle", "battle-banner-01"), banner);
  assert.equal(progress.sage.inventory[0].stackCount, 1, "replay must not consume another flag");
  await assert.rejects(castBanner(engine, "sage", "sage-battle", "battle-banner-02"), /仍在生效/);
  assert.equal(progress.sage.inventory[0].stackCount, 1, "a new click during the active buff must not consume a flag");
  assert.deepEqual(buffStats({ atk: 100, agi: 50 }, banner.until, now), { atk: 120, agi: 60 });
  assert.deepEqual(buffStats({ atk: 100, agi: 50 }, banner.until, banner.until), { atk: 100, agi: 50 });
  now = banner.until;
  const renewed = await castBanner(engine, "sage", "sage-battle", "battle-banner-02");
  assert.equal(renewed.until, now + 30000);
  assert.equal(progress.sage.inventory.some(item => item.itemId === "battle-banner"), false, "a new cast after expiry consumes one flag");
  const enabled = await setBardEnabled(engine, "bard", "bard-battle", "bard-switch-01", true);
  assert.equal(enabled.damageMultiplier, 1); assert.equal(enabled.auraMultiplier, 1); assert.equal(state.normalLive.actors.bard.bardEnabled, true);
  const partyEffects = require("../src/services/realtime/normalLiveAction").partyEffects;
  for (const member of room.members.values()) member.options = engine.players.get(member.actorId)?.options || {};
  assert.equal(partyEffects(room, members.get("sage"), state).filter(e => e.sourceDiscordId === "bard").length, 2);
  assert.deepEqual(await setBardEnabled(engine, "bard", "bard-battle", "bard-switch-01", true), enabled);
  await assert.rejects(setBardEnabled(engine, "bard", "bard-battle", "bard-switch-01", false), /不能重複/);
  const disabled = await setBardEnabled(engine, "bard", "bard-battle", "bard-switch-02", false);
  assert.equal(disabled.damageMultiplier, 1); assert.equal(disabled.auraMultiplier, 0); assert.equal(state.normalLive.actors.bard.bardEnabled, false);
  assert.deepEqual(partyEffects(room, members.get("sage"), state).filter(e => e.sourceDiscordId === "bard").map(e => e.key), ["party_atk_up"]);
  const { runCombatLoop } = require("../src/shared/combatLoop");
  const player = { maxHp: 100, hp: 100, atk: 1, def: 0, mdef: 0, agi: 1, int: 1, dex: 1, luk: 1, vit: 1, str: 1, hit: 100, dodge: 0, crit: 0, combo: 0, block: 0 };
  const enemy = { maxHp: 10000, hp: 10000, atk: 1, def: 0, mdef: 0, agi: 1, hit: 100, dodge: 0, crit: 0, combo: 0, block: 0 };
  for (const hp of [0, 50]) {
    const options = { actionSession: {}, liveNormalCombat: true, equipped: { job_eq: { itemId: "job_spiritmaster_t2_v1" } }, partyEffects: [], startPlayerHp: 100, startMonsterHp: 10000, skipPlayerAttack: true, skipMonsterAttack: true, sunSpiritHpPct: 100, liveSunSpiritRevision: 1, liveSunSpiritHp: hp };
    assert.equal(runCombatLoop(player, enemy, "測試怪物", 10000, 15, options).sunSpirit.hp, hp, "combat core must apply the committed spirit HP");
  }
  console.log("support actives: revive, spirit cooldown, banner inventory and idempotency passed");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
