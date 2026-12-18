"use strict";
const assert = require("node:assert/strict");
const { rollForDrop, rollForEntry, rerollEntryEnchant } = require("../src/services/enchant/enchantService");
const { rollDropEnchantments } = require("../src/shared/enchantEngine");

const gear = tier => ({ itemType: "equipment", tier, equipStats: { str: 4 } });
const cases = { D: [0, 1], C: [1, 2], B: [1, 2, 3], A: [2, 3], S: [2, 3] };
const base = new Set(["str", "agi", "vit", "int", "dex", "luk"]);
const original = Math.random;
let seed = 20261209;
try {
  Math.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (const [tier, allowed] of Object.entries(cases)) {
    const counts = new Set(), frequencies = new Map();
    for (let i = 0; i < 10000; i++) {
      const item = rollForDrop(gear(tier));
      counts.add(item.enchantments.length);
      const keys = item.enchantments.map(line => line.key);
      assert(keys.every(key => !base.has(key)));
      assert.equal(keys.length, new Set(keys).size);
      assert.equal(item.equipStats.str, 4);
      for (const key of keys) frequencies.set(key, (frequencies.get(key) || 0) + 1);
    }
    assert.deepEqual([...counts].sort(), allowed);
    if (tier === "A" || tier === "S") {
      for (const rare of ["lifesteal", "critDmg"]) {
        assert(frequencies.get(rare) > 0);
        assert(frequencies.get(rare) < frequencies.get("multiHit"));
        assert(frequencies.get(rare) < frequencies.get("dmgReduce"));
      }
      assert(frequencies.get("multiHit") < frequencies.get("atk"));
      assert(frequencies.get("dmgReduce") < frequencies.get("atk"));
    }
  }
  const saved = [{key: "str", value: 4}];
  assert.equal(rollForDrop({...gear("S"), enchantments: saved}).enchantments, saved);
  assert.deepEqual(rollDropEnchantments("A", {bands: {A: {attrs: [{key:"str"}]}}}), []);
  Math.random = () => 0.999999;
  assert.equal(rollForEntry(gear("D")).enchantments[0].key, "str");
  assert.equal(rerollEntryEnchant(gear("D")).after[0].key, "str");
  console.log("PASS drop counts, weighted distinct effects, base stats and existing rolls");
} finally {
  Math.random = original;
}
