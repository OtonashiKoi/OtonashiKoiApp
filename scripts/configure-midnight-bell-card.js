'use strict';
const { habitatCardImages } = require("./lib/monster-card-images");

const assert = require('node:assert/strict');
const { cardId, skillKey, description } = require('../src/services/companion/midnightAura');
const monsterId = 'christmas-midnight-maiden';

function cardFor(monster) {
  return { id: cardId, name: '午夜鈴姬卡', itemType: 'equipment', tier: 'S', equipSlot: 'special',
    equipStats: {}, effect: { type: 'none', value: 0 }, monsterCardOf: monsterId, eventBossKey: 'christmas_midnight',
    limitedEvent: true, noPetGather: true, ...habitatCardImages(cardId),
    description, monsterCardSkill: { key: skillKey, name: '聖夜同心', description,
      chance: 100, trigger: 'battle_event', cooldownTurns: 0, procEffects: [] } };
}

// Publish the library entry before linking it to rewards. Retrying after either write is safe.
async function configure(db, apply) {
  const monsters = db.collection('monsters'), items = db.collection('items');
  const boss = await monsters.findOne({ id: monsterId });
  assert(boss?.isBoss && boss.imageUrl, 'Missing midnight boss');
  const card = cardFor(boss);
  const previous = await items.findOne({ id: card.id });
  if (previous) for (const key of Object.keys(card)) assert.deepEqual(previous[key], card[key], key);
  const slot = boss.equipment?.special_1;
  if (slot) assert.equal(slot.id || slot.itemId, card.id, 'Card slot in use');
  const drop = { itemId: card.id, itemName: card.name, chance: 1 };
  const current = boss.drops.filter(row => row.itemId === card.id);
  if (current.length) assert.deepEqual(current, [drop]);
  if (apply) {
    if (!previous) await items.updateOne({ id: card.id }, { $setOnInsert: card }, { upsert: true });
    const update = { $set: { 'equipment.special_1': card } };
    if (!current.length) update.$push = { drops: drop };
    const result = await monsters.updateOne({ _id: boss._id, drops: boss.drops,
      'equipment.special_1': slot ?? null }, update);
    assert.equal(result.matchedCount, 1, 'Boss changed during update');
    const saved = await monsters.findOne({ id: monsterId });
    assert.deepEqual(saved.equipment.special_1, card);
    assert.deepEqual(saved.drops.filter(row => row.itemId === card.id), [drop]);
    const savedItem = await items.findOne({ id: card.id });
    for (const key of Object.keys(card)) assert.deepEqual(savedItem[key],card[key],key);
  }
  return { card: card.name, boss: boss.name, applied: apply };
}
module.exports = { configure, cardFor };
if (require.main === module) (async () => {
  require('dotenv').config({ quiet: true });
  const { MongoClient } = require('mongodb');
  const client = await MongoClient.connect(process.env.MONGODB_URI);
  try { console.log(await configure(client.db(process.env.MONGODB_DB_NAME || 'equipment_game'),process.argv.includes('--apply'))); }
  finally { await client.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
