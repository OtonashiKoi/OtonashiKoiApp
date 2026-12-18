"use strict";
const PACK_ID = "chest-anchor-pack";
const NPC_CHANCES = Object.freeze({
  "npc-card-npc-ch1-examiner": 1,
  "npc-card-npc-player-sister": 4,
  "npc-card-npc-ikea-koi": 4,
  "npc-card-npc-ch1-registrar": 8,
  "npc-card-npc-ch1-student": 9,
  "npc-card-npc-ch1-passerby-a": 9,
  "npc-card-npc-ch1-passerby-b": 9,
  "npc-card-npc-ch1-staff": 9,
});
const GEAR_CHANCE = 100 - Object.values(NPC_CHANCES).reduce((sum, chance) => sum + chance, 0);

function drawStarterBucket(random) {
  let value = random(100);
  for (const [id, chance] of Object.entries(NPC_CHANCES)) {
    if (value < chance) return id;
    value -= chance;
  }
  return "starterGear";
}
module.exports = { PACK_ID, NPC_CHANCES, GEAR_CHANCE, drawStarterBucket };
