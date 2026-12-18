"use strict";
const assert = require("node:assert/strict");
const { T2_BRANCHES } = require("../src/shared/jobAdvancement");
const { branches, snowMastery } = require("../src/shared/snowMountainMastery");
const { calcPlayerStats } = require("../src/shared/combatStats");
const { collectEquipmentEffects } = require("../src/shared/effectEngine");

const card = species => ({ monsterCardSkill: { key: "snow_card_" + species } });
const pieces = Object.fromEntries(["weapon", "shield", "armor", "shoes", "head_top", "head_mid"]
  .map(slot => [slot, { equipSlot: slot, setKey: "snow_moon" }]));
const jobs = Object.values(T2_BRANCHES).flat();
assert.deepEqual(jobs.filter(job => !job.seasonLocked).map(job => job.key).sort(), Object.keys(branches).sort());
for (const { id, key, seasonLocked } of jobs) {
  const job = { job_eq: { itemId: id } };
  const crown = { special_1: card("stag") };
  if (seasonLocked) {
    assert.equal(snowMastery({ ...job, ...crown, ...pieces })(key), 1);
    continue;
  }
  const native = { special_2: card(branches[key][0]) };
  const value = equipment => snowMastery({ ...job, ...equipment })(key);
  assert.equal(value(crown), 1);
  assert.equal(value(native), 1.2);
  assert.equal(value({ ...crown, ...native }), 1.2);
  assert.equal(value({ ...native, special_3: native.special_2 }), 1.2);
  assert.equal(value(pieces), 1);
  assert.equal(value({ ...pieces, ...crown }), 1);
  assert.equal(value({ ...pieces, ...native, ...crown }), 1.2);
  assert.equal(value({ special_2: card(branches[key][0] === "fox" ? "owl" : "fox") }), 1);
}
assert.equal(snowMastery({ ...pieces, special_1: card("stag") })("sniper"), 1);
const stats = calcPlayerStats({}, pieces);
const { shoes, ...five } = pieces;
assert.equal(stats.maxHp, Math.round(calcPlayerStats({}, five).maxHp * 1.12));
assert.equal(stats.tierSetBonuses.stats.vit, 4);
assert.equal(stats.tierSetBonuses.stats.dex, 4);
for (const zone of ["normal", "snow_mountain"]) {
  const effects = collectEquipmentEffects(pieces, "passive", { equipped: pieces, zone });
  const reduction = effects.filter(e => ["physical_damage_reduction", "magic_damage_reduction"].includes(e.key));
  assert.equal(reduction.length, zone === "snow_mountain" ? 2 : 0);
  assert.ok(reduction.every(e => e.params.value === 12));
}
console.log("PASS snow mountain class cards, stacking, set bonuses and zone conditions");
