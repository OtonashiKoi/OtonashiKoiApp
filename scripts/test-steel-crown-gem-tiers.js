"use strict";

const assert = require("node:assert/strict");
const { getParticipationGemTiers } = require("../src/services/battle/battleRewardRules");
const { ENHANCE_GEM_IDS, GEM_PARTICIPATION_RATE } = require("../src/services/battle/zoneBattleState");
const { ENHANCE_GEMS } = require("../src/shared/enhanceConfig");
const { rollDropQuantity } = require("../src/services/battle/dropQuantity");

const steel = { id: "metal-steel-crown", isBoss: true };
assert.deepEqual(getParticipationGemTiers("metal_throne", steel), ["A", "S"]);
assert.deepEqual(getParticipationGemTiers("metal_throne", { id: "other", isBoss: true }), ["A"]);
assert.deepEqual(getParticipationGemTiers("beginner", { isBoss: true }), ["D", "C"]);
for (const tier of ["A", "S"]) {
  assert.equal(ENHANCE_GEM_IDS[tier], ENHANCE_GEMS[tier]);
  assert.ok(GEM_PARTICIPATION_RATE[tier] > 0);
  const item = { id: ENHANCE_GEMS[tier] };
  const drop = { itemId: item.id, maxQuantity: 3 };
  const random = Math.random;
  try {
    Math.random = () => 0;
    assert.equal(rollDropQuantity(drop, item), 1);
    Math.random = () => 0.999999;
    assert.equal(rollDropQuantity(drop, item), 3);
  } finally { Math.random = random; }
}
console.log("PASS: Steel participation gems are A/S, unrelated zones keep their tier, direct stone stacks stay 1–3");
