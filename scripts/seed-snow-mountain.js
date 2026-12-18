"use strict";

require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const { MongoClient } = require("mongodb");
const { isUnavailableEquipment } = require("../src/shared/equipmentAvailability");
const { spawnState, encounterCount } = require("../src/shared/encounterGroup");

const { scaleState } = require("./buff-lv40-map-monsters");
const { buildCards } = require("./lib/snow-mountain-cards");
const { buildGear } = require("./lib/snow-mountain-gear");
const { isDeepStrictEqual } = require("node:util");
const zone = "snow_mountain";
const baseUrl = "https://otonashikoi.org/uploads/monsters/snow-mountain";
// All item names below belong to the existing mithril equipment family.
const roster = [
  { key: "hare", name: "月角雪兔", level: 55, hp: 30000, str: 178, agi: 16, def: 38, exp: 10500, gold: 1150, loot: ["匕首", "單手劍", "戰靴", "法靴"] },
  { key: "owl", name: "霜翼月梟", level: 56, hp: 32000, str: 184, agi: 14, def: 39, exp: 11000, gold: 1200, loot: ["弓", "單手法杖", "護目", "法護目"] },
  { key: "boar", name: "冰牙山豬", level: 57, hp: 39500, str: 198, agi: 7, def: 52, exp: 12500, gold: 1350, loot: ["雙手槌", "單手斧", "鎧", "盾"] },
  { key: "fox", name: "銀尾月狐", level: 58, hp: 33500, str: 190, agi: 17, def: 40, exp: 12000, gold: 1280, loot: ["骰子", "雙手法杖", "法袍", "法披風"] },
  { key: "leopard", name: "踏霜雪豹", level: 58, hp: 35000, str: 203, agi: 16, def: 42, exp: 12400, gold: 1320, loot: ["匕首", "雙手劍", "披風", "護面"] },
  { key: "golem", name: "月晶石像", level: 59, hp: 45000, str: 210, agi: 6, def: 56, exp: 14000, gold: 1470, loot: ["單手槌", "雙手斧", "盔", "法護面"] },
  { key: "stag", name: "望月冠鹿", level: 60, hp: 42000, str: 208, agi: 13, def: 48, exp: 14500, gold: 1500, loot: ["弓", "雙手法杖", "法冠", "法典"] },
];

function buildOriginalMonsters(items) {
  return roster.map((m, index) => {
    const drops = m.loot.map((suffix, slot) => {
      const name = "秘銀" + suffix;
      const matches = items.filter(i => i.name === name && i.tier === "A" && i.itemType === "equipment");
      assert.equal(matches.length, 1, name);
      const [item] = matches;
      assert.ok(item.id && item.enabled !== false && !isUnavailableEquipment(item), name);
      assert.equal(item.equipSlot === "weapon", slot < 2, name);
      return { itemId: item.id, itemName: name, chance: 2 };
    });
    return {
      id: "snow-mountain-" + m.key, seq: index + 1, name: m.name, zone,
      level: m.level, element: "moon", elementLevel: 2, enabled: true, isBoss: false, spawnRate: 10,
      str: m.str, agi: m.agi, def: m.def, vit: 44, int: 18, dex: 24, luk: 8, flatDef: 0,
      maxHp: m.hp, expReward: m.exp, goldReward: m.gold, entryFee: 0,
      imageUrl: baseUrl + "/" + m.key + ".webp", imageThumbnailUrl: baseUrl + "/" + m.key + "-thumb.webp", drops,
    };
  });
}

function buildPreviousMonsters(items) {
  const { drops } = buildGear(items);
  const monsters = buildOriginalMonsters(items).map((monster, index) => {
    monster.drops = drops.get(roster[index].key);
    if (roster[index].key === "stag") Object.assign(monster, {
      name: "望月冠鹿(B)", maxHp: 240000, isBoss: true, spawnRate: 3,
      str: 220, def: 54, expReward: 56000, goldReward: 3600,
    });
    return monster;
  });
  const cards = buildCards(monsters);
  for (const [i, monster] of monsters.entries()) {
    // Historical dual-card drop tables, retained to identify earlier database versions.
    const own = cards[i], other = cards[(i + 1) % cards.length];
    monster.drops.push(
      { itemId: own.id, itemName: own.name, chance: 1, source: "monster_card" },
      { itemId: other.id, itemName: other.name, chance: 0.5, source: "monster_card" },
    );
  }
  return monsters;
}

function buildMonsters(items, previous = buildPreviousMonsters(items)) {
  return previous.map(m => ({
    ...m, maxHp: m.maxHp * 2,
    drops: m.drops.filter(drop => drop.source !== "monster_card" || drop.itemId === "monster-card-" + m.id),
  }));
}

function updatedDescriptions(stored, item) {
  const updates = {};
  function accept(key, current, next, previous) {
    if (current === next) return;
    assert.equal(current, previous, "Conflicting description: " + item.id);
    updates[key] = next;
  }
  if (item.monsterCardOf) {
    const isBossCard = item.monsterCardSkill.key === "snow_card_stag";
    const allSkills = Object.values(require("../src/shared/snowMountainMastery").branches);
    const previous = isBossCard
      ? "目前二轉職業對應的招式效果 +10%。" + allSkills.map(([, job, skill]) => job + "的" + skill).join("、")
        + "。裝入特殊欄後生效。冠鹿王卡與專屬卡取較高值，同名卡只計一次。"
      : item.description.replace("同名卡只計一次。", "冠鹿王卡與專屬卡取較高值，同名卡只計一次。");
    const priorTexts = [previous, previous + "月痕六件可再加 10%。"];
    if (stored.description !== item.description) {
      assert.ok(priorTexts.includes(stored.description), "Conflicting card description: " + item.id);
      updates.description = item.description;
    }
    const old = stored.monsterCardSkill, next = item.monsterCardSkill;
    if (!isDeepStrictEqual(old, next)) {
      const expected = { ...next, description: old.description, name: isBossCard ? "月冠共鳴" : next.name,
        trigger: "passive", cooldownTurns: 0, procEffects: [] };
      assert.ok(priorTexts.includes(old.description) && isDeepStrictEqual(old, expected), "Conflicting card skill: " + item.id);
      updates.monsterCardSkill = next;
    }
  } else {
    accept("description", stored.description, item.description,
      item.description.replace("最大生命 +12%", "強化目前二轉職業對應招式的效果 10%"));
  }
  return updates;
}

// Existing administrators' edits outside these migration fields survive deployment.
const changedFields = ["name", "maxHp", "isBoss", "spawnRate", "str", "def", "expReward", "goldReward", "drops"];
const pickFields = (row, fields) => Object.fromEntries(fields.map(key => [key, row[key]]));
async function seed(db, apply) {
  const collection = db.collection("monsters"), library = db.collection("items");
  const items = await library.find({ tier: "A", name: /^秘銀/ }).toArray();
  const previous = buildPreviousMonsters(items);
  const monsters = buildMonsters(items, previous), originals = buildOriginalMonsters(items), { gear } = buildGear(items);
  const rewards = [...gear, ...buildCards(monsters)];
  const gearIds = rewards.map(i => i.id);
  const found = await library.find({ $or: [{id: {$in: gearIds}}, {name: {$in: rewards.map(i=>i.name)}}] }).toArray();
  const itemWrites = [];
  for (const row of found) {
    const target = rewards.find(item => item.id === row.id);
    assert.ok(target && target.name === row.name, "Conflicting item " + row.id);
    const updates = updatedDescriptions(row, target);
    if (Object.keys(updates).length) {
      const guard = { _id: row._id, description: row.description };
      if (target.monsterCardOf) guard.monsterCardSkill = row.monsterCardSkill;
      itemWrites.push({ updateOne: { filter: guard, update: { $set: updates } } });
    }
  }
  const missingGear = rewards.filter(i=>!found.some(old=>i.id===old.id));
  const filter = { $or: [{zone}, {id: {$in: monsters.map(m=>m.id)}}] };
  const existing = await collection.find(filter).toArray(), writes = [];
  for (const old of existing) assert.ok(monsters.some(m=>m.id===old.id && m.zone===old.zone && m.seq===old.seq), "Unexpected monster " + old.id);
  for (const [index, m] of monsters.entries()) {
    const old = existing.find(row=>row.id===m.id);
    if (!old) {
      writes.push({updateOne:{filter:{_id:m.id},update:{$setOnInsert:m},upsert:true}});
      continue;
    }
    const changes = changedFields.filter(k=>!isDeepStrictEqual(originals[index][k],m[k]));
    const live = pickFields(old, changes), next = pickFields(m, changes);
    if (isDeepStrictEqual(live,next)) continue;
    const priorDualCard = { ...m, drops: previous[index].drops };
    assert.ok([originals[index], previous[index], priorDualCard].some(version => isDeepStrictEqual(live, pickFields(version, changes))),
      "Conflicting monster changes " + m.id);
    const fieldsToUpdate = changes.filter(key => !isDeepStrictEqual(live[key], next[key]));
    writes.push({updateOne:{filter:{_id:old._id,...live},update:{$set:pickFields(next,fieldsToUpdate)}}});
  }
  const stores = [[collection, "monsterState:" + zone], [db.collection("monsterState"), zone]];
  const stateWrites = [];
  for (const [store, key] of stores) {
    const doc = await store.findOne({ _id: key });
    if (!doc?.value) continue;
    const state = doc.value;
    const index = monsters.findIndex(m => m.seq === state.activeMonsterSeq);
    if (index < 0) continue;
    const target = monsters[index], count = encounterCount(state, target);
    if (state.coopMaxHp === target.maxHp * count) continue;
    assert.ok(!state.activeTransition, "Retry after the current snow mountain transition");
    const old = existing.find(m => m.id === target.id);
    const prior = old && old.maxHp !== target.maxHp ? old : previous[index];
    assert.ok(state.coopMaxHp == null || [originals[index], previous[index]].some(m => m.maxHp * count === state.coopMaxHp),
      "Unexpected snow mountain encounter maximum HP");
    stateWrites.push({ store, key, state, next: scaleState(state, prior, target) });
  }
  if (apply) {
    const boss = monsters.find(m=>m.isBoss);
    const primary = await collection.findOne({_id:"monsterState:"+zone});
    const encounter = primary?.value || (await db.collection("monsterState").findOne({_id:zone}))?.value;
    if (writes.length && existing.some(m=>m.id===boss.id && !m.isBoss)) {
      assert.ok(![encounter?.activeMonsterSeq,encounter?.activeTransition?.nextMonsterSeq].includes(boss.seq),
        "Wait for the active crown stag encounter to finish before upgrading it");
    }
    for (const item of missingGear) await library.updateOne({_id:item.id},{$setOnInsert:item},{upsert:true});
    if (itemWrites.length) {
      const result = await library.bulkWrite(itemWrites);
      assert.equal(result.matchedCount, itemWrites.length, "Snow item changed during migration");
    }
    if (writes.length) {
      const result = await collection.bulkWrite(writes, {ordered:true});
      assert.equal(result.matchedCount+result.upsertedCount,writes.length,"Concurrent monster update; read back before retry");
    }
    for (const row of await collection.find(filter).toArray()) {
      const next = monsters.find(m=>m.id===row.id), original = originals.find(m=>m.id===row.id);
      const fields = changedFields.filter(k=>!isDeepStrictEqual(original[k],next[k]));
      assert.deepEqual(pickFields(row,fields),pickFields(next,fields));
    }
    for (const { store, key, state, next } of stateWrites) {
      const result = await store.updateOne({ _id: key, value: state }, { $set: {
        "value.coopMaxHp": next.coopMaxHp, "value.currentHp": next.currentHp, "value.coopHpMonsterSeq": next.coopHpMonsterSeq,
      } });
      assert.equal(result.matchedCount, 1, "Active snow encounter changed, retry migration");
    }
    // Preserve the active encounter on retries, including partial legacy-state writes.
    const primaryKey = "monsterState:" + zone;
    const legacy = db.collection("monsterState");
    const current = await collection.findOne({ _id: primaryKey }) || await legacy.findOne({ _id: zone });
    const [first] = monsters;
    const value = current?.value ?? spawnState({ activeMonsterSeq: first.seq, killCount: {}, damageMap: {}, participants: [] },
      { ...first, calc: { maxHp: first.maxHp } }, () => 0);
    for (const [store, key] of [[collection, primaryKey], [legacy, zone]]) {
      await store.updateOne({ _id: key }, { $setOnInsert: { value, updatedAt: new Date().toISOString() } }, { upsert: true });
    }
  }
  return { zone, species: monsters.length, gearAdded: apply ? missingGear.length : 0, monstersWritten: apply ? writes.length : 0, itemsUpdated: apply ? itemWrites.length : 0, encountersUpdated: apply ? stateWrites.length : 0, pending: apply ? 0 : writes.length + missingGear.length + itemWrites.length + stateWrites.length };
}

if (require.main === module) (async () => {
  const client = await MongoClient.connect(process.env.MONGODB_URI);
  try { console.log(await seed(client.db(process.env.MONGODB_DB_NAME), process.argv.includes("--apply"))); }
  finally { await client.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });

module.exports = { buildMonsters, seed };
