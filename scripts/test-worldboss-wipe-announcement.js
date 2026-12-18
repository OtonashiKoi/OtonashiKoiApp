"use strict";
const assert = require("node:assert/strict");
const { liveForEncounter } = require("../src/services/realtime/starterCompanionRooms");
const { wipeState } = require("../src/services/realtime/normalLiveWipe");
const { claim } = require("../src/services/realtime/liveWorldBossAnnouncement");
for (const zone of ["event_boss_rabbit_preview", "event_boss_hutao_preview", "metal_throne", "hellfire_depths"]) {
  const monster = { seq: 1, name: "boss", isBoss: true, calc: { maxHp: 4500000 } };
  let state = { activeMonsterSeq: 1, currentHp: 4500000, coopMaxHp: 4500000, coopHpMonsterSeq: 1,
    normalLiveAttempt: 4, killCount: { boss: 9 } };
  state.normalLive = liveForEncounter(state, zone, 1);
  assert.ok(claim(state, zone, monster, "A", "A", 1000));
  assert.equal(claim(state, zone, monster, "B", "B", 1001), null, "same attempt join cannot repeat alarm");
  for (let attempt = 0; attempt < 8; attempt++) {
    state = wipeState({ zone, monster }, state, 2000 + attempt);
    state.normalLive = liveForEncounter(state, zone, 1);
    const notice = claim(state, zone, monster, "B", "B", 3000 + attempt);
    if (zone === "hellfire_depths") {
      assert.ok(notice, "wolf retry must announce again");
      assert.equal(notice.encounterKey, state.normalLive.encounterKey);
      const restarted = structuredClone(state);
      restarted.normalLive = liveForEncounter(restarted, zone, 1);
      assert.equal(claim(restarted, zone, monster, "C", "C", 3100 + attempt), null, "restart preserves attempt receipt");
    } else assert.equal(notice, null, "other bosses keep one notice per spawn");
    assert.equal(claim(state, zone, monster, "C", "C", 3200 + attempt), null, "later joins never repeat");
  }
  state.killCount.boss++;
  state.normalLive = liveForEncounter(state, zone, 1);
  assert.ok(claim(state, zone, monster, "C", "C", 4000), "the next spawned boss must announce again");
}
// Old receipts without an attempt key refresh once, without changing HP or rewards.
const legacy = { normalLive: { encounterKey: "hellfire_depths:1:59:63", worldBossStartAnnouncement: { at: 1 } } };
assert.ok(claim(legacy, "hellfire_depths", { isBoss: true, name: "wolf" }, "A", "A", 4000));
assert.equal(claim(legacy, "hellfire_depths", { isBoss: true, name: "wolf" }, "B", "B", 4001), null);
console.log("PASS wolf retries announce once per attempt; duplicate joins/restarts do not; legacy receipt refreshes once; other bosses retain spawn receipt");
