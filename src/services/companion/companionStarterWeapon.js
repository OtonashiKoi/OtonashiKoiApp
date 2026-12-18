'use strict';
const { randomUUID } = require('node:crypto');
const { createCompanion, fail } = require('../../shared/ownedCompanions');

const { weaponBinding } = require('../../shared/companionWeapons');

async function createStarterWeapon(companion, items) {
  const spec = weaponBinding(companion.key);
  const item = await items?.findById(spec.starterId);
  if (!item || item.id !== spec.starterId || item.enabled === false || item.itemType !== 'equipment'
      || item.equipSlot !== 'weapon' || item.tier !== 'D' || item.weaponType !== spec.type) {
    fail('道具庫缺少此夥伴可用的 D 階初始武器。', 'COMPANION_STARTER_WEAPON_UNAVAILABLE');
  }
  const { _id, id, name, effect, createdAt, updatedAt, ...gear } = item;
  return {
    ...gear, uuid: randomUUID(), itemId: id, itemName: name, itemEffect: effect ?? null,
    enhanceLevel: 0, ownerCompanionId: companion.id, source: 'companion_starter',
    obtainedAt: new Date().toISOString(),
  };
}

async function acquireCompanion(key, items, id) {
  const companion = createCompanion(key, id);
  companion.equipment.weapon = await createStarterWeapon(companion, items);
  return companion;
}

module.exports = { acquireCompanion, createStarterWeapon };
