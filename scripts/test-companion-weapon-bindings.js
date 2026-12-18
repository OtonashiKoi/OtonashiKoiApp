'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { MongoClient } = require('mongodb');
const { CATALOG, statsFor } = require('../src/shared/ownedCompanions');
const { weaponBinding } = require('../src/shared/companionWeapons');
const { CompanionService } = require('../src/services/companion/companionService');
const { actor } = require('../src/services/companion/squadCombat');
const { createCompanionRepository } = require('../src/adapters/mongo/createCompanionRepository');

async function main() {
  const server = await MongoMemoryServer.create();
  const client = new MongoClient(server.getUri());
  try {
    const db = client.db('qa_companion_weapons');
    const items = db.collection('items');
    const players = db.collection('progress');
    const service = new CompanionService(createCompanionRepository(n => db.collection(n)), { itemRepository: {
      findById: id => items.findOne({ id }),
      findByIds: ids => items.find({ id: { $in: ids } }).toArray(),
    } });
    for (const { key } of CATALOG) {
      const spec = weaponBinding(key);
      const base = { tier: 'D', itemType: 'equipment', equipSlot: 'weapon' };
      await items.updateOne({ id: spec.starterId }, { $set: { ...base, weaponType: spec.type, name: spec.label } }, { upsert: true });
      const gear = (weaponType, equipSlot = 'weapon') => ({
        ...base, weaponType, equipSlot, itemId: randomUUID(), uuid: randomUUID(), enhanceLevel: 7, equipStats: { str: 100 },
      });
      const right = gear(spec.type);
      if (spec.itemIds) right.itemId = spec.itemIds[1];
      const wrong = gear('axe_2h');
      // Old inventory instances can have a missing or stale type. The client cannot override it.
      for (const item of [right, wrong]) await items.insertOne({ ...item, id: item.itemId });
      await players.insertOne({ playerId: key, inventory: [right, { ...wrong, weaponType: spec.type }] });
      const [c] = (await service.grant(key, key, randomUUID())).roster;
      const command = (action, data) => service.command(key, action, { companionId: c.id, operationId: randomUUID(), ...data });
      const wrongType = { code: 'COMPANION_WEAPON_TYPE' };
      assert.equal(c.weaponBinding.type, spec.type);
      assert.equal(c.equipment.weapon.weaponType, spec.type);
      await assert.rejects(command('give', { uuid: wrong.uuid, confirm: true, weaponType: spec.type }), wrongType);
      assert.equal((await service.view(key)).playerInventory.length, 2);
      await command('give', { uuid: right.uuid, confirm: true });
      await players.updateOne({ playerId: key }, { $unset: { 'ownedCompanions.roster.0.inventory.0.weaponType': '' } });
      const worn = (await command('equip', { uuid: right.uuid })).roster[0].equipment.weapon;
      assert.equal(worn.uuid, right.uuid);
      assert.equal(worn.enhanceLevel, 7);
      const old = { ...wrong, uuid: randomUUID() };
      const offhand = gear('offhand_dagger', 'shield');
      await players.updateOne({ playerId: key }, { $set: {
        'ownedCompanions.roster.0.equipment': { weapon: old, shield: offhand },
        'ownedCompanions.roster.0.bagCapacity': 1,
        'ownedCompanions.deployed': [c.id],
      } });
      const legacy = (await service.view(key)).roster[0];
      assert.equal(legacy.equipment.weapon.uuid, old.uuid);
      assert.deepEqual(legacy.stats, statsFor({ ...legacy, equipment: {} }));
      const unit = actor((await service.deployedForBattle(key))[0], key, 0);
      assert.equal(unit.equipment.weapon, null);
      assert.equal(unit.equipment.shield, null);
      assert.deepEqual(unit.stats, legacy.stats);
      // Release a bag slot, then remove the incompatible keepsake and check it cannot be re-equipped.
      await players.updateOne({ playerId: key }, { $set: { 'ownedCompanions.roster.0.bagCapacity': 6 } });
      const bag = (await command('unequip', { slot: 'weapon' })).roster[0].inventory;
      assert.equal(bag.find(i => i.uuid === old.uuid).enhanceLevel, 7);
      await assert.rejects(command('equip', { uuid: old.uuid }), wrongType);
      await command('unequip', { slot: 'shield' });
      await assert.rejects(command('equip', { uuid: offhand.uuid }), wrongType);
      for (const item of [gear(null, 'armor'), gear(null, 'shield'), ...(spec.offhandType ? [gear(spec.offhandType, 'shield')] : [])]) {
        await players.updateOne({ playerId: key }, { $push: { inventory: item } });
        await command('give', { uuid: item.uuid, confirm: true });
        assert.equal((await command('equip', { uuid: item.uuid })).roster[0].equipment[item.equipSlot].uuid, item.uuid);
      }
    }
    console.log('PASS ' + CATALOG.length + ' companion bindings, starter, transfer, library, equip, offhand, legacy ownership, stats and battle');
  } finally {
    await client.close();
    await server.stop();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
