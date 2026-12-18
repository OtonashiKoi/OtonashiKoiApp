"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const { deserialize } = require("bson");
const { loadBson } = require("./verify-normal-progression");
const { candidate } = require("./lib/steel-crown-live-content");
const { MonsterService } = require("../src/services/monster/monsterService");
const { calcPlayerStats } = require("../src/shared/combatStats");
const { mergeEquippedFromLibrary, collectEquipmentEffects } = require("../src/shared/effectEngine");
const { scaleSupportPartyEffects } = require("../src/shared/supportAuraScaling");
const { calculateBattleTickMs } = require("../src/shared/battleTiming");
const { NormalLiveCombat } = require("../src/services/realtime/normalLiveCombat");
const { ZoneCombatScene } = require("../src/services/realtime/zoneCombatScene");

const arg = key => process.argv.find(x => x.startsWith(`--${key}=`))?.slice(key.length + 3);
const rulesFile = arg("rules");
if (rulesFile) Object.assign(require("../src/shared/steelCrownBoss"), require(path.resolve(rulesFile)));
const sourcePath = arg("source"), snapshotPath = arg("snapshot"), outputPath = arg("output");
const cooperate = process.argv.includes("--cooperate");
assert.ok(sourcePath && snapshotPath && outputPath, "--source, --snapshot and --output required");
const sourceBytes = fs.readFileSync(sourcePath), source = deserialize(sourceBytes);
assert.equal(source.rows.length, 10);
const monsterRow = loadBson(path.join(snapshotPath, "monsters.bson")).find(x => x.id === "metal-steel-crown");
const items = loadBson(path.join(snapshotPath, "items.bson"));
const byItem = new Map(items.map(item => [item.id, item]));
const selected = candidate(source.monster || monsterRow, source.config);
const bossStr = Number(arg("boss-str"));
if (arg("boss-str") !== undefined && (!Number.isInteger(bossStr) || bossStr < 1)) throw new Error("--boss-str must be a positive integer");
const selectedMonster = arg("boss-str") === undefined ? selected.monster : { ...selected.monster, str: bossStr };
const monster = { ...selectedMonster, calc: require("../src/services/monster/monsterService").effectiveCalc(selectedMonster) };
const zone = "metal_throne", maxHp = monster.calc.maxHp;
let now = 1000;
let state = { activeMonsterSeq: monster.seq, currentHp: maxHp, coopMaxHp: maxHp,
  coopHpMonsterSeq: monster.seq, worldBossPartsHp: { body: maxHp },
  normalLiveSpawnAt: now, damageMap: {}, participants: [], killCount: {} };
const progresses = new Map(), gold = new Map(), currencyReceipts = new Set();
const trace = [], contacts = [], contactIds = new Set(), errors = [];
const itemRepository = { findByIds: async ids => ids.map(id => byItem.get(id)).filter(Boolean) };
const sc = {
  itemRepository,
  progressRepository: {
    findByPlayerId: async id => structuredClone(progresses.get(id)),
    updateFields: async (id, fields) => Object.assign(progresses.get(id), structuredClone(fields)),
  },
  rewardService: { grantCurrency: async input => {
    if (currencyReceipts.has(input.sourceRef)) return input;
    const next = (gold.get(input.discordId) || 0) + input.amount;
    if (next < 0) throw Object.assign(new Error("insufficient simulation gold"), { code: "INSUFFICIENT_BALANCE" });
    gold.set(input.discordId, next); currencyReceipts.add(input.sourceRef); return input;
  } },
  monsterService: {
    getState: async () => structuredClone(state),
    listMonsters: async () => [monster],
    saveStateIfActiveMonster: async (next, z, seq, hp) => {
      if (z !== zone || seq !== state.activeMonsterSeq || hp !== state.currentHp) return false;
      state = structuredClone(next); return true;
    },
  },
  worldBossServiceFor: () => ({ markBossWiped: async () => {} }),
};
// A read-only test must never send a Discord boss-start announcement or write rewards.
require("../src/services/realtime/liveWorldBossAnnouncement").deliver = async () => {};
require("../src/services/battle/monsterKillSettlement").handleMonsterKill = async () => {
  const lines = ["隔離模擬：擊殺完成，正式獎勵未寫入"];
  lines._perPidRewards = {};
  return lines;
};
let seed = 937451;
Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const scene = new ZoneCombatScene({ now: () => now, emit: () => {} });
const engine = new NormalLiveCombat({ now: () => now, scene, emit: () => {}, auto: false, starterNpcs: false });

function frame(event = null) {
  const seal = state.normalLive?.steelCrownSeal;
  trace.push({ t: now - 1000, hp: state.currentHp, maxHp,
    alive: Object.values(state.normalLive?.actors || {}).filter(a => a.active && a.hp > 0).length,
    damage: Object.fromEntries(Object.entries(state.damageMap || {}).map(([id, row]) => [id, Math.round(row.damage || 0)])),
    actors: Object.fromEntries(Object.entries(state.normalLive?.actors || {}).map(([id, a]) => [id, { hp: a.hp, maxHp: a.maxHp, active: a.active }])),
    seal: seal ? { phase: seal.phase, casts: Object.fromEntries(Object.entries(seal.casts || {}).map(([phase, c]) => [phase,
      { status: c.status, targetId: c.targetId || null, clicks: c.clicks || 0, endsAt: c.endsAt ? c.endsAt - 1000 : 0 }])) } : null,
    event });
}
function captureContacts() {
  for (const contact of scene.scenes.get(zone)?.events || []) {
    if (contactIds.has(contact.id)) continue;
    contactIds.add(contact.id);
    contacts.push({ id: contact.id, t: contact.at - 1000, actorId: contact.actorId,
      weaponType: contact.weaponType || null,
      kind: contact.kind, damage: contact.damage, crit: contact.crit, fx: contact.fx });
  }
}

(async () => {
  const promises = [];
  const participants = [];
  for (const row of source.rows) {
    const id = `rank-${String(row.rank).padStart(2, "0")}`;
    const p = structuredClone(row.character);
    p.playerId = id; p.activeCharacterSlot = row.levels.highestSlot;
    p.seasonKey = row.progress.seasonKey || "simulation";
    p.combatPotionPlan = {}; // Baseline: current build, no manual potion use.
    progresses.set(id, p); gold.set(id, 1000000);
    const equipped = await mergeEquippedFromLibrary(p.equipment || {}, itemRepository);
    const stats = calcPlayerStats(p.attributes || {}, equipped, p.activeEffects || [], p.inventory || [],
      { zone, pkRating: p.pkRating, petStat: require("../src/shared/petDex").statBonusOf(p.petDex) });
    const rawParty = collectEquipmentEffects(equipped, "passive", { equipped, inventory: p.inventory || [] })
      .filter(effect => effect.target === "party")
      .map(effect => ({ ...effect, sourceDiscordId: id }));
    const partyEffects = scaleSupportPartyEffects(rawParty,
      { providerStats: stats, equipped, inventory: p.inventory || [], zone });
    const options = { playerName: `第${row.rank}名`, playerLevel: p.level || row.levels.highestLevel,
      equipped, inventory: p.inventory || [], partyEffects, monsterEquipped: monster.equipment || {},
      monsterIsBoss: true, isWorldBoss: false, zone, monsterElement: monster.element,
      monsterElementLevel: monster.elementLevel || 0, playerActiveEffects: [],
      shadowGaugeGrids: require("../src/shared/shadowGauge").read(p, zone),
      oniGaugeGrids: require("../src/shared/oniGauge").read(p, zone),
      sniperGaugeGrids: require("../src/shared/sniperGauge").read(p, zone),
      sageGaugeGrids: require("../src/shared/sageGauge").read(p, zone),
      diceGaugeGrids: require("../src/shared/diceGauge").read(p, zone),
      diceLuckStacks: require("../src/shared/diceGauge").readLuck(p),
    };
    participants.push({ rank: row.rank, id, level: p.level || row.levels.highestLevel,
      job: p.equipment?.job_eq?.itemName || p.equipment?.job_eq?.name || p.job || "未轉職",
      maxHp: stats.maxHp, atk: stats.atk, agi: stats.agi, crit: stats.crit, combo: stats.combo,
      weaponType: stats.weaponType || null,
      weaponName: equipped.weapon?.name || equipped.weapon?.itemName || null,
      offhandName: equipped.shield?.name || equipped.shield?.itemName || null,
      tickMs: calculateBattleTickMs(stats.agi || 1),
      equipmentCount: Object.values(equipped).filter(Boolean).length });
    const promise = engine.join({ sc, zone, monster, state, actorId: id, actorName: `第${row.rank}名`,
      stats, monsterStats: monster.calc, options, tickMs: calculateBattleTickMs(stats.agi || 1) });
    promise.catch(() => {}); promises.push(promise);
    await engine.queues.get(zone);
  }
  frame("10名角色同時入場");
  let nextFrame = 100, lastSeal = "", clickSeq = 0;
  for (let i = 0; i < 2400; i++) {
    now += 100;
    try { await engine.advance(zone); }
    catch (error) { errors.push({ t: now - 1000, message: error.message }); break; }
    captureContacts();
    if (cooperate) {
      const cast = require("../src/services/realtime/steelCrownSeal").currentCast(state, now);
      if (cast && clickSeq % 10 === 0) {
        const helpers = participants.map(p => p.id).filter(id => id !== cast.targetId &&
          state.normalLive?.actors?.[id]?.active && state.normalLive.actors[id].hp > 0);
        if (helpers.length) {
          const helper = helpers[clickSeq % helpers.length];
          try { await engine.clickSteelSeal(helper, cast.id, `simclick_${String(clickSeq).padStart(5, "0")}`); }
          catch (error) { errors.push({ t: now - 1000, message: error.message }); break; }
        }
      }
      clickSeq++;
    }
    const currentSeal = JSON.stringify(state.normalLive?.steelCrownSeal?.casts || {});
    if (currentSeal !== lastSeal) { lastSeal = currentSeal; if (state.normalLive?.steelCrownSeal?.phase > 1) frame("鋼冕狙鎖狀態更新"); }
    if (now - 1000 >= nextFrame) { frame(); nextFrame += 100; }
    if (state.currentHp <= 0 || engine.zones.get(zone)?.closed) break;
  }
  const results = await Promise.allSettled(promises);
  const finalState = state;
  const damage = participants.map(p => ({ rank: p.rank, level: p.level, job: p.job,
    damage: Math.round(finalState.damageMap?.[p.id]?.damage || 0),
    hp: Math.round(finalState.normalLive?.actors?.[p.id]?.hp || 0), maxHp: p.maxHp }));
  const report = { capturedAt: source.capturedAt, ranAt: new Date().toISOString(),
    sourceHash: crypto.createHash("sha256").update(sourceBytes).digest("hex"),
    rulesHash: crypto.createHash("sha256").update(fs.readFileSync(rulesFile || path.join(__dirname, "../src/shared/steelCrownBoss.js"))).digest("hex"),
    mode: `isolated NormalLiveCombat with current top-10 selected combat character builds; fixed seed; no manual potions; ${cooperate ? "living teammates click seal every 1s" : "no seal clicks"}; simulated entry gold; no real rewards`,
    candidate: { hp: maxHp, level: monster.level, str: monster.str, agi: monster.agi, def: monster.def, flatDef: monster.flatDef },
    durationMs: now - 1000, outcome: finalState.currentHp <= 0 ? "kill" : engine.zones.get(zone)?.wiped ? "wipe" : "incomplete",
    finalHp: finalState.currentHp, damage, participants, errors,
    settledPromises: results.map(x => x.status) };
  fs.mkdirSync(outputPath, { recursive: true });
  fs.writeFileSync(path.join(outputPath, "report.json"), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(outputPath, "trace.json"), JSON.stringify({ report: {
    sourceHash: report.sourceHash, capturedAt: report.capturedAt, candidate: report.candidate,
    outcome: report.outcome, durationMs: report.durationMs }, participants, frames: trace, contacts }, null, 2));
  console.log(JSON.stringify({ outcome: report.outcome, durationMs: report.durationMs,
    finalHp: report.finalHp, damage, errors, traceFrames: trace.length, contacts: contacts.length }));
  if (errors.length) process.exitCode = 1;
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
