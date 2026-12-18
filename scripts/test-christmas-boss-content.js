"use strict";

const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const { resolve } = require("node:path");
const { monsters, items } = require("./configure-christmas-bosses");
const { RIBBON, MIDNIGHT, attackAt, zones, materialIds } = require("../src/shared/christmasBosses");
const { buildTimeline } = require("../src/shared/battlePresentationParser");
const sets = require("../src/shared/equipmentSetBonuses");

const [ribbon, midnight] = monsters;
const companions = require("../src/shared/bossCompanions");
const { companionView, createCompanion } = require("../src/shared/ownedCompanions");
assert.equal(companions.byMonster.has(ribbon.id), false);
const boss = companions.byMonster.get(midnight.id);
assert.deepEqual(boss.sources.map(source => source.monsterId), [midnight.id]);
assert.equal(companions.catalog.length, 8);
const unit = createCompanion(boss.key);
const recipe = () => companions.shardRecipes([], [unit]).find(r => r.key === unit.key);
assert.equal(recipe().portrait, midnight.imageUrl);
assert.equal(companionView(unit).avatarUrl, midnight.imageUrl);
assert.equal(companions.shardItem(boss).imageThumbnailUrl, midnight.imageThumbnailUrl);
for (let stage = 1; stage <= 6; stage++) {
  unit.advanceStage = stage;
  const expected = midnight.imageUrl;
  assert.equal(companionView(unit).avatarUrl, expected);
  assert.equal(recipe().portrait, expected);
}
for (const mon of monsters) assert(existsSync(resolve(__dirname, "../src/web/public", "." + new URL(mon.imageUrl, "https://otonashikoi.org").pathname)));
assert.equal(zones[0].minLevel, 30);
assert.deepEqual(monsters.map(m => [m.element, m.elementLevel]), [["sun", 3], ["sun", 4]]);
const { rollElementForEntry } = require("../src/shared/elementDropRoll");
const { getElementMultiplier } = require("../src/shared/elementSystem");
for (const mon of monsters) assert(getElementMultiplier("moon", mon.element, 3, mon.elementLevel) > 1);
const plainRing = { itemType: "equipment", equipSlot: "accessory_r" };
assert.equal(rollElementForEntry(plainRing, { element: "sun", maxLevel: 3, chancePct: 100 }).element, undefined);
assert.deepEqual(monsters.map(m => [m.level, m.maxHp]), [[30, 1600000], [60, 4500000]]);
assert.deepEqual(ribbon.drops.map(drop => drop.itemId), materialIds);
const gear = items.filter(it => it.setKey === "christmas_midnight");
assert.equal(gear.filter(it => it.tier === "S").length, 11);
assert.equal(gear.filter(it => it.tier === "A").length, 8);
assert.equal(new Set(gear.map(it => it.weaponType || it.equipSlot)).size, 19);
assert.equal(midnight.drops.length, gear.length + materialIds.length + 1);
for (const it of gear) {
  assert.equal(midnight.drops.find(drop => drop.itemId === it.id)?.chance, it.tier === "S" ? 5 : 4.25);
  const random = Math.random;
  try {
    for (const roll of [0, 0.99999]) {
      Math.random = () => roll;
      const entry = rollElementForEntry({ ...it }, { override: it.elementDrop });
      assert.equal(entry.element, "sun", it.id);
      assert.equal(entry.elementLevel, (it.tier === "S" ? 3 : 2) + Number(roll > 0), it.id);
    }
  } finally { Math.random = random; }
  assert(existsSync(resolve(__dirname, "../src/web/public", "." + it.imageUrl)), it.imageUrl);
}
const equipped = Object.fromEntries(gear.map(it => [it.equipSlot, { ...it, itemId: it.id }]));
delete equipped.head_top.setKey;
delete equipped.garment.setKey;
assert.equal(sets.getSetNumericBonuses(equipped).bossDamagePct, 10);
assert.deepEqual(sets.getSetEffects(equipped).map(e => e.key), ["max_hp_multiplier_up", "damage_reduction"]);

for (const [zone, phase, names] of [
  [RIBBON, 2, ["禮物飛遞", "緞帶雙剪", "驚喜拆封"]],
  [MIDNIGHT, 2, ["報時銀鈴", "交錯鐘擺", "午夜終鳴"]],
  [MIDNIGHT, 3, ["報時銀鈴", "交錯鐘擺", "十二點終鳴"]],
]) {
  for (let action = 1; action <= 6; action++) {
    const move = attackAt(zone, action, phase);
    assert.equal(move.name, names[(action - 1) % 3]);
    const line = `少女 施放【${move.name}】！${move.cue}`;
    const declaration = buildTimeline([line], "冒險者", "少女").find(event => event.text === line);
    assert.equal(declaration?.type, "info");
    assert.equal(declaration?.target, "enemy");
  }
}
assert.deepEqual(attackAt(MIDNIGHT,3,3,true).factors, []);
assert.equal(attackAt(MIDNIGHT,6,3,true).factors.length, 3);
assert.equal(attackAt(RIBBON,3,2,true).name,"驚喜拆封");
assert.equal(attackAt(MIDNIGHT, 3, 3).factors.length, 3);
assert.equal(attackAt("normal", 1, 1), null);
console.log("PASS: Christmas boss tiers, exclusive equipment, legacy set items and seven battle cues");

const rain = require("../src/services/worldBoss/christmasGiftRain");
const start = 10000, player = "isolated-gift-test";
const round = rain.begin(player, start);
assert.equal(round.endsAt - start, 15000);
assert.equal(rain.begin(player, start + 500).id, round.id);
assert.equal(rain.tap("other", round.id, round.pieces[0].id, start), null);
const rock = round.pieces.find(p => p.kind === "rock");
assert.equal(rain.tap(player, round.id, rock.id, start + rock.at).errors, 1);
assert.equal(rain.tap(player, round.id, rock.id, start + rock.at).errors, 1);
const gifts = round.pieces.filter(p => p.kind === "gift").slice(0, 15);
assert.equal(rain.tap(player, round.id, gifts.at(-1).id, start).gifts, 0);
for (const [i,piece] of gifts.entries()) {
  const state = rain.tap(player, round.id, piece.id, start + piece.at);
  assert.equal(state.gifts, i + 1);
  assert.equal(state.status, i === 14 ? "won" : "playing");
}
assert.equal(rain.result(player, round.id, start + 14000).passed, true);
rain.consume(player, round.id);
assert.equal(rain.result(player, round.id, start + 15000), null);
const timeout = rain.begin(player, start + 20000);
assert.equal(rain.result(player, timeout.id, timeout.endsAt - 1), null);
assert.equal(rain.tap(player, timeout.id, timeout.pieces.at(-1).id, timeout.endsAt).gifts, 0);
assert.equal(rain.result(player, timeout.id, timeout.endsAt).passed, false);
rain.consume(player, timeout.id);
