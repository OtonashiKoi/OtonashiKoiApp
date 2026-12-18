"use strict";

const assert = require("node:assert/strict");
const { HOLY_BELLS_ID } = require("../src/shared/holyBellsTitle");
const { calcPlayerStats } = require("../src/shared/combatStats");
const { buildRewardModifiers } = require("../src/services/battle/battleRewardRules");
const { IdleService } = require("../src/services/idle/idleService");

async function main() {
  const title = { itemId: HOLY_BELLS_ID };
  const equipment = { title_eq: title };
  for (const [instant, active] of [
    ["2026-11-30T15:59:59.999Z", false], ["2026-11-30T16:00:00Z", true],
    ["2026-12-31T15:59:59.999Z", true], ["2026-12-31T16:00:00Z", false],
    ["2027-11-30T16:00:00Z", true],
  ]) {
    const now = Date.parse(instant);
    const base = calcPlayerStats({ luk: 10 });
    for (const gear of [equipment, {}, { weapon: title }, { title_eq: { itemId: "other" } }]) {
      const enabled = active && gear === equipment;
      const stats = calcPlayerStats({ luk: 10 }, gear, [], [], { now });
      assert.equal(stats.luk - base.luk, enabled ? 5 : 0);
      assert.equal(stats.crit - base.crit, enabled ? 2.5 : 0);
      const player = { equipment: gear, inventory: [title] };
      const bonus = buildRewardModifiers(player, [], now);
      const ordinary = buildRewardModifiers({}, [], now);
      assert.equal(bonus.expPct - ordinary.expPct, enabled ? 3 : 0);
      assert.equal(bonus.goldPct - ordinary.goldPct, enabled ? 3 : 0);
      assert.equal(bonus.dropPct - ordinary.dropPct, enabled ? 0.5 : 0);
    }
  }
  // Use the same five-minute idle settlement twice, once on each side of the month boundary.
  const Clock = Date;
  try {
    for (const [time, expected] of [["2026-12-31T15:59:59Z", 1030], ["2026-12-31T16:00:00Z", 1000]]) {
      const instant = Clock.parse(time);
      global.Date = class extends Clock {
        constructor(...args) { super(...(args.length ? args : [instant])); }
        static now() { return instant; }
      };
      const grants = [];
      const idle = new IdleService({
        playerService: { ensurePlayer: async () => ({ progress: { equipment } }) },
        progressRepository: { findByPlayerId: async () => ({ equipment }) },
        idleRepository: {
          findPlayerState: async () => ({ discordSession: { startedAt: new Clock(instant - 300000).toISOString(), avgExpPerTick: 1000, avgGoldPerTick: 1000 } }),
          savePlayerState: async () => {},
        },
        rewardService: { grantCurrency: async r => grants.push(r.amount) },
        progressService: { grantExp: async r => { grants.push(r.amount); } },
      });
      await idle.claimDiscordSession("test", "Test");
      assert.deepEqual(grants, [expected, expected]);
    }
  } finally { global.Date = Clock; }
  console.log("PASS: equipment, inventory, Taiwan month boundaries, recurrence, crit, drop rate, EXP and gold idle grants");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
