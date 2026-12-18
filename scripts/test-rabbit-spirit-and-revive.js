"use strict";
require("dotenv").config({ path: process.env.RABBIT_QA_ENV || "/Users/riuchen/Documents/otonashiKoi_game/.env", quiet: true });
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const { loadBson } = require("./verify-normal-progression");
const snapshot = process.argv.find(v => v.startsWith("--snapshot="))?.slice(11);
const output = process.argv.find(v => v.startsWith("--output="))?.slice(9);
assert.ok(snapshot && output, "--snapshot and --output are required");
process.env.MONGODB_DB_NAME = `qa_rabbit_live_${Date.now()}`;
process.env.JWT_SECRET = `rabbit-qa-${crypto.randomBytes(32).toString("hex")}`;
process.env.DISABLE_AUTO_ROTATE = "1";
const availability = require("../src/shared/worldBossAvailability");
availability.CLOSED_BOSS_KEYS = availability.CLOSED_BOSS_KEYS.filter(k => k !== "mantou_rabbit");
const { getMongoDb, closeMongoClient } = require("../src/adapters/mongo/createMongoClient");
const { ZONE_BY_KEY } = require("../src/shared/zones");
const { loadCharacters } = require("./test-event-worldboss-growth");
const rules = require("../src/shared/rabbitLiveEvent");
const zone = rules.ZONE;
let server, clock = Date.now();
const report = { db: process.env.MONGODB_DB_NAME, productionWrites: false, checks: [] };
async function check(name, run) {
  try { const evidence = await run(); report.checks.push({ name, passed: true, evidence }); console.log("PASS", name); }
  catch (error) { report.checks.push({ name, passed: false, error: error.stack }); throw error; }
}
(async () => {
  const db = await getMongoDb();
  assert.ok(db.databaseName.startsWith("qa_rabbit_live_"));
  for (const name of ["items", "monsters", "worldBossConfig", "weeklyQuests", "shopItems", "enchantConfig", "gameSeasonState"]) {
    const rows = loadBson(`${snapshot}/${name}.bson`);
    if (rows.length) await db.collection(name).insertMany(rows);
  }
  const monsterDoc = await db.collection("monsters").findOne({ id: "event-mantou-rabbit" });
  assert.ok(monsterDoc);
  await db.collection("monsters").updateOne({ _id: monsterDoc._id }, { $set: { maxHp: 4500000 } });
  await db.collection("worldBossConfig").updateOne({ _id: "mantou_rabbit" }, { $set: { "value.enabled": true, "value.respawnCooldownMinutes": 30, "value.phaseConfig": [] } });
  await db.collection("maintenanceState").insertOne({ _id: "default", enabled: false, strict: false, openAt: null, activateAt: null });
  await require("../src/services/access/seasonStateStore").refresh();
  const sc = require("../src/services/runtimeContext").serviceContext;
  const engine = require("../src/services/realtime/normalLiveCombat").normalLiveCombat;
  engine.auto = false; engine.starterNpcs = false; engine.now = () => clock; engine.scene.now = () => clock;
  require("../src/services/humanCheck/humanCheckService").guard = async () => ({ ok: true });
  const balance = process.argv.includes("--balance");
  const allChars = loadCharacters("/Users/riuchen/Documents/game-backups/growth-rerun-20261002-v2");
  const chars = [allChars.find(c=>c.equipment.job_eq.itemId==="job_spiritmaster_t2_v1"),allChars[0],allChars[1]];
  chars.forEach((c, i) => c.id = `qa_rabbit_${i}`);
  ZONE_BY_KEY[zone].previewPlayerIds = chars.map(c => c.id);
  const { createGameProgress } = require("../src/domain/progress/createGameProgress");
  const revive = "c4794326-ced1-4efe-983d-17c14ee2f2f8";
  const heal = "97fbd546-e207-4130-b130-2fadd799703a";
  for (const [i, c] of chars.entries()) {
    await sc.playerService.ensurePlayer(c.id, c.summary.route.t2Name);
    const p = createGameProgress(c.id);
    await sc.progressRepository.save({ ...p, level: 50, attributes: c.summary.attributes, equipment: c.equipment,
      inventory: [...c.options.inventory, { uuid: `qa-revive-${i}`, itemId: revive, stackCount: 3 },
        { uuid: `qa-heal-${i}`, itemId: heal, stackCount: 2 }], combatPotionSettings:{autoHeal:false}, combatPotionPlan: { [revive]: 3, [heal]: 2 } });
    await sc.rewardService.grantCurrency({ discordId: c.id, displayName: c.id, currencyType: "gold", amount: 50000,
      source: "admin:manual-grant", sourceRef: `qa-rabbit-fund-${i}`, operator: "QA" });
  }
  const monster = (await sc.monsterService.listMonsters({ zone })).find(m => m.id === "event-mantou-rabbit");
  await sc.monsterRepository.saveState({ activeMonsterSeq: monster.seq, currentHp: monster.calc.maxHp,
    worldBossPartsHp: { body: monster.calc.maxHp }, killCount: {}, damageMap: {}, participants: [], normalLiveSpawnAt: clock }, zone);
  const express = require("express"), app = express(); app.use(express.json());
  app.use(require("../src/api/routes/playerAppRoutes").createPlayerAppRoutes(sc, null));
  app.use((error, req, res, next) => res.status(error.statusCode || error.status || 500).json({ message: error.message, code: error.code }));
  server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const realNow = Date.now; Date.now = () => clock;
  const tokens = chars.map(c => jwt.sign({ discordId: c.id, displayName: c.id }, process.env.JWT_SECRET, { expiresIn: "2h" }));
  async function request(i, path, body) {
    const response = await fetch(base + path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${tokens[i]}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, body: await response.json() };
  }
  async function pokeAll(i, castId) {
    let result;
    for (let step = 1; step <= rules.POKES_PER_PLAYER; step++) {
      result = await request(i, "/api/worldboss/rabbit/poke", { castId, step });
      assert.equal(result.status, 200, JSON.stringify(result));
    }
    return result;
  }
  async function state() { return sc.monsterService.getState(zone); }
  async function setHp(hp) { const s = await state(); s.currentHp = hp; s.worldBossPartsHp = { body: hp }; assert.equal(await sc.monsterService.saveStateIfActiveMonster(s, zone, monster.seq, (await state()).currentHp), true); }
  if (balance) {
    await check("11 real growth characters enter continuous rabbit battle", async () => {
      for (let i = 0; i < chars.length; i++) {
        const result = await request(i, "/api/combat/quick-battle", { zone, liveStartOnly: true });
        assert.equal(result.status, 200, JSON.stringify(result));
      }
      return { jobs: chars.map(c => c.summary.route.t2Name), maxHp: monster.calc.maxHp };
    });
    await check("battle reaches a terminal result with two distinct ultimates", async () => {
      let seed = 2026101001, seen = new Set(), deaths = new Set(), steps = 0;
      const random = Math.random; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      try {
        for (; steps < 6000 && !engine.zones.get(zone).closed; steps++) {
          clock += 250; await engine.advance(zone);
          const s = await state(), cast = s.normalLive?.rabbit?.cast;
          for (const [id, actor] of Object.entries(s.normalLive?.actors || {})) if (actor.hp <= 0) deaths.add(id);
          if (cast && clock >= cast.pokeAt) {
            seen.add(cast.mark);
            const alive = chars.map((c, i) => ({ id: c.id, i })).filter(x => s.normalLive.actors[x.id]?.hp > 0);
            for (const x of alive.slice(0, cast.target)) {
              await pokeAll(x.i, cast.id);
            }
          }
        }
      } finally { Math.random = random; }
      const s = await state(), room = engine.zones.get(zone);
      const evidence = { seconds: steps / 4, hp: s.currentHp, kills: Number(s.killCount?.[monster.id]) || 0,
        wiped: !!room.wiped, deathCount: deaths.size, marks: [...seen], damage: s.damageMap };
      report.balance = evidence;
      assert.equal(room.closed, true, "battle exceeds 25 minutes");
      assert.deepEqual([...seen].sort(), [40, 70]);
      assert.equal(evidence.kills, 1, "encounter wiped before kill");
      return evidence;
    });
    await check("six contribution chests settle and one opens into persisted inventory", async () => {
      const chestId = require("../src/services/battle/worldBossChestRewards")._resolveWorldBossChestId(monster, zone);
      let winners = [];
      for (let tries = 0; tries < 200; tries++) {
        winners = [];
        for (let i = 0; i < chars.length; i++) {
          const p = await sc.progressRepository.findByPlayerId(chars[i].id);
          const chest = p.inventory.find(item => item.itemId === chestId);
          if (chest) winners.push({ i, chest });
        }
        if (winners.length === 6) break;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      assert.equal(winners.length, 6);
      const winner = winners[0], before = await sc.progressRepository.findByPlayerId(chars[winner.i].id);
      const countBefore = before.inventory.filter(item => item.itemId === chestId).reduce((n, item) => n + (item.stackCount || 1), 0);
      const opened = await request(winner.i, `/api/me/inventory/use/${winner.chest.uuid}`, {});
      assert.equal(opened.status, 200, JSON.stringify(opened));
      const after = await sc.progressRepository.findByPlayerId(chars[winner.i].id);
      const countAfter = after.inventory.filter(item => item.itemId === chestId).reduce((n, item) => n + (item.stackCount || 1), 0);
      assert.equal(countAfter, countBefore - 1);
      assert.ok(after.inventory.some(item => item.itemId === opened.body.data.chestReward.rewardItemId));
      return { winners: winners.map(w => chars[w.i].summary.route.t2Name), reward: opened.body.data.chestReward.rewardItemName };
    });
    fs.writeFileSync(output, JSON.stringify(report, null, 2)); Date.now = realNow; server.close(); await closeMongoClient(); process.exit(0);
  }
  await check("three real characters join, each charged 5000 once", async () => {
    for (let i = 0; i < chars.length; i++) {
      const before = (await sc.walletRepository.findByPlayerId(chars[i].id)).gold;
      const result = await request(i, "/api/combat/quick-battle", { zone, liveStartOnly: true });
      assert.equal(result.status, 200, JSON.stringify(result));
      assert.equal(result.body.data.livePending, true);
      assert.equal(before - (await sc.walletRepository.findByPlayerId(chars[i].id)).gold, 5000);
    }
    assert.equal((await request(0, "/api/combat/quick-battle", { zone, liveStartOnly: true })).status, 409);
    return { hp: (await state()).currentHp, actors: engine.zones.get(zone).members.size };
  });
  await check("real spiritmaster absorbs rabbit basic and rage hits before owner",async()=>{
    const room=engine.zones.get(zone),original=room.members.get(chars[0].id),baseState=await state(),evidence=[];
    for(const rage of [false,true]) {
      const actor={...original,options:structuredClone(original.options),session:{},result:null,hp:original.maxHp};
      const sandbox=structuredClone(baseState); sandbox.normalLive.rabbit={marks:[],cast:null,taunt:0,lastTauntAt:0,rageUntil:rage?clock+999999:0,recoveryUntil:0,selfHealBlockedUntil:{}};
      let hp=actor.hp,spirit=actor.maxHp,checked=0; let seed=937451;
      const realRandom=Math.random;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      try {for(let pulse=0;pulse<200;pulse++) {
        actor.session={};actor.result=null;hp=actor.maxHp;spirit=actor.maxHp;
        const saved=sandbox.normalLive.actors[actor.actorId];saved.result=null;saved.hp=hp;actor.hp=hp;
        const beforeHp=hp,beforeSpirit=spirit;
        const actionClock=require("../src/services/realtime/monsterActionClock").beginMonsterAction(room,sandbox,clock+pulse*1000,true);
        const result=engine.action(room,actor,sandbox,true,actionClock);
        hp=result.finalPlayerHp;spirit=result.sunSpirit?.hp??0;actor.result=result.cumulative;
        saved.result=result.cumulative;
        if(beforeSpirit>0&&spirit>0){assert.ok(hp>=beforeHp,JSON.stringify({rage,pulse,beforeHp,hp,beforeSpirit,spirit,logs:result.roundLogs}));checked++;}
      }}finally{Math.random=realRandom;}
      assert.ok(checked>0,"spirit must actually absorb attacks");evidence.push({rage,checked,finalHp:hp,finalSpirit:spirit});
    }
    return evidence;
  });
  await check("70 percent pauses combat, rejects early poke, three living players each land five comic hits", async () => {
    const mark = Math.floor(monster.calc.maxHp * .7);
    await setHp(mark + 1); clock += 1000; await engine.advance(zone);
    let s = await state(); assert.equal(s.currentHp, mark); assert.equal(s.normalLive.rabbit.cast.mark, 70);
    const castId = s.normalLive.rabbit.cast.id;
    assert.equal((await request(0, "/api/worldboss/rabbit/poke", { castId, step: 1 })).status, 409);
    const room=engine.zones.get(zone), originalGet=room.sc.monsterService.getState.bind(room.sc.monsterService);
    let reads=0;room.sc.monsterService.getState=async (...args)=>{reads++;return originalGet(...args);};
    assert.equal(engine.scene.publicSnapshot(engine.scene.scenes.get(zone)).rabbitEvent.phase,"declaration");
    for(let i=0;i<60;i++){clock+=40;await engine.advance(zone);}
    assert.equal(reads,0,"paused cast must not read DB every40ms");
    clock+=900;await engine.advance(zone);
    room.sc.monsterService.getState=originalGet;
    assert.equal(engine.scene.publicSnapshot(engine.scene.scenes.get(zone)).rabbitEvent.phase,"casting","casting publishes before first poke");
    assert.equal((await request(0, "/api/worldboss/rabbit/poke", { castId, step: 3 })).status, 409);
    await pokeAll(0, castId);
    const hp = (await state()).currentHp; await engine.advance(zone); assert.equal((await state()).currentHp, hp);
    await pokeAll(1, castId);
    assert.equal((await state()).normalLive.rabbit.cast !== null, true);
    await pokeAll(2, castId);
    s = await state(); assert.equal(s.normalLive.rabbit.recoveryKind, "success");
    assert.equal((await request(1, "/api/worldboss/rabbit/poke", { castId, step: 5 })).status, 200);
    return { mark, target: 3, hitsPerPlayer: rules.POKES_PER_PLAYER, recoveryUntil: s.normalLive.rabbit.recoveryUntil };
  });
  await check("real lethal monster strike then potion revives, charges once, persists and resumes combat", async () => {
    const s = await state(), room = engine.zones.get(zone), target = chars[1].id;
    s.normalLive.actors[target].hp = 1;
    assert.equal(await sc.monsterService.saveStateIfActiveMonster(s, zone, monster.seq, s.currentHp), true);
    room.members.get(target).hp = 1; room.enemyAt=clock;
    const originalAction=engine.action.bind(engine);
    engine.action=(r,a,state,enemy,actionClock)=>originalAction(a.actorId===target&&enemy ? {...r,monster:{...r.monster,calc:{...r.monster.calc,atk:1000000}}}:r,a,state,enemy,actionClock);
    try { await engine.advance(zone); } finally {engine.action=originalAction;}
    assert.equal(room.members.get(target).hp,0,"real monster strike kills target");
    assert.equal((await state()).normalLive.actors[target].hp,0);
    assert.ok([...room.members.values()].some(a=>a.hp>0));
    const pouch = await request(0, "/api/combat/potions"); assert.equal(pouch.status, 200);
    const operation = { battleId: pouch.body.data.battleId, operationId: "qa-rabbit-revive-one", itemId: revive, targetId: target };
    const used = await request(0, "/api/combat/potions/use", operation); assert.equal(used.status, 200, JSON.stringify(used));
    assert.equal((await request(0, "/api/combat/potions/use", operation)).status, 200);
    const p = await sc.progressRepository.findByPlayerId(chars[0].id), saved = await state();
    assert.equal(p.inventory.find(item => item.uuid === "qa-revive-0").stackCount, 2);
    assert.equal(p.livePotionReceipts.length, 1); assert.ok(saved.normalLive.actors[target].hp > 0);
    const beforeAttacks=room.members.get(target).attacks;
    for(let i=0;i<30;i++){clock+=40;await engine.advance(zone);}
    assert.ok(room.members.get(target).hp>0,"revived character remains alive after next real action");
    assert.ok(room.members.get(target).attacks>beforeAttacks,"revived character resumes attacks");
    assert.ok(engine.scene.publicSnapshot(engine.scene.scenes.get(zone)).actors.find(a=>a.actorId===target).baseHp>0,"revive is visible in scene");
    return { remaining: 2, revivedHp: saved.normalLive.actors[target].hp,continuedAttacks:true };
  });
  await check("40 percent failed cast persists 1 percent crush and resumes fight", async () => {
    clock += 31000; const mark = Math.floor(monster.calc.maxHp * .4);
    await setHp(mark + 1); await engine.advance(zone);
    let s = await state(); assert.equal(s.normalLive.rabbit.cast.mark, 40);
    clock += rules.DECLARE_MS + rules.POKE_MS + 1; await engine.advance(zone);
    s = await state(); assert.equal(s.normalLive.rabbit.recoveryKind, "failure"); assert.equal(s.currentHp, mark);
    for (const a of Object.values(s.normalLive.actors)) assert.ok(a.hp > 0 && a.hp <= Math.max(1, Math.floor(a.maxHp * .01)));
    for (const c of chars) assert.equal(rules.selfHealBlockedUntil(s, c.id), clock + 30000);
    assert.equal(rules.isQuiet(s, clock + 9999), true);
    assert.equal(rules.isQuiet(s, clock + 10000), false);
    assert.equal(s.normalLive.rabbit.cast, null);
    return { hp: s.currentHp, actorHp: Object.values(s.normalLive.actors).map(a => a.hp) };
  });
  await check("explosion rejects self healing without charge but accepts ally potion", async () => {
    const owner = chars[0].id, ally = chars[1].id;
    const pouch = await request(0, "/api/combat/potions"); assert.equal(pouch.status, 200);
    const before = await sc.progressRepository.findByPlayerId(owner);
    const self = await request(0, "/api/combat/potions/use", { battleId: pouch.body.data.battleId,
      operationId: "qa-rabbit-blocked-self-heal", itemId: heal, targetId: owner });
    assert.equal(self.status, 409, JSON.stringify(self));
    const unchanged = await sc.progressRepository.findByPlayerId(owner);
    assert.equal(unchanged.inventory.find(item => item.uuid === "qa-heal-0").stackCount,
      before.inventory.find(item => item.uuid === "qa-heal-0").stackCount);
    const used = await request(0, "/api/combat/potions/use", { battleId: pouch.body.data.battleId,
      operationId: "qa-rabbit-ally-heal", itemId: heal, targetId: ally });
    assert.equal(used.status, 200, JSON.stringify(used));
    assert.ok((await state()).normalLive.actors[ally].hp > 10);
    return { selfStatus: self.status, allyStatus: used.status };
  });
  await check("revive works during explosion debuff and self healing returns at 30 seconds", async () => {
    clock += 10000;
    const room = engine.zones.get(zone), s = await state(), target = chars[2].id;
    s.normalLive.actors[target].hp = 0; s.normalLive.actors[target].active = false;
    s.normalLiveDeath = { ...(s.normalLiveDeath || {}), [target]: { recoverAt: clock + 30000 } };
    assert.equal(await sc.monsterService.saveStateIfActiveMonster(s, zone, monster.seq, s.currentHp), true);
    room.members.get(target).hp = 0;
    const pouch = await request(0, "/api/combat/potions"); assert.equal(pouch.status, 200);
    const revived = await request(0, "/api/combat/potions/use", { battleId: pouch.body.data.battleId,
      operationId: "qa-rabbit-debuff-revive", itemId: revive, targetId: target });
    assert.equal(revived.status, 200, JSON.stringify(revived));
    assert.ok((await state()).normalLive.actors[target].hp > 0);
    assert.ok(rules.selfHealBlockedUntil(await state(), target) > clock);
    clock += 20000;
    const self = await request(0, "/api/combat/potions/use", { battleId: pouch.body.data.battleId,
      operationId: "qa-rabbit-after-debuff-self-heal", itemId: heal, targetId: chars[0].id });
    assert.equal(self.status, 200, JSON.stringify(self));
    return { reviveStatus: revived.status, afterThirtySecondsSelfHealStatus: self.status };
  });
  await check("retreating final survivor resets one body, damage credit and attempt", async () => {
    const room = engine.zones.get(zone), s = await state();
    for (let i = 1; i < chars.length; i++) { s.normalLive.actors[chars[i].id].hp = 0; s.normalLive.actors[chars[i].id].active = false; room.members.get(chars[i].id).hp = 0; }
    assert.equal(await sc.monsterService.saveStateIfActiveMonster(s, zone, monster.seq, s.currentHp), true);
    const first = room.members.get(chars[0].id); const left = await engine.leave(chars[0].id, first.id); assert.equal(left.left, true);
    const fresh = await state(); assert.equal(fresh.currentHp, monster.calc.maxHp); assert.deepEqual(fresh.damageMap, {});
    assert.equal(fresh.normalLive.rabbit, null); assert.equal(fresh.normalLiveAttempt, 1);
    return { fullHp: fresh.currentHp, attempt: fresh.normalLiveAttempt };
  });
  fs.writeFileSync(output, JSON.stringify(report, null, 2)); Date.now = realNow; server.close(); await closeMongoClient(); process.exit(0);
})().catch(async error => { console.error(error); fs.writeFileSync(output, JSON.stringify({ ...report, error: error.stack }, null, 2)); server?.close(); await closeMongoClient(); process.exit(1); });
