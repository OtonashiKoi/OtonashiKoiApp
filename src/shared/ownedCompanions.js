"use strict";
const { AppError } = require('./errors');
const { combatStatDisplay, equipmentAttributeBonus } = require('./profileStatDisplay');
const { randomUUID, createHash } = require('crypto');
const { calcPlayerStats, getWeaponConfig } = require('./combatStats');
const { expToNextLevel, MAX_LEVEL } = require('./progression');
const { resolveMembershipTier, tierAtLeast } = require('./membershipEntitlements');
const { GEAR_SLOTS, assertEquipmentLevel } = require('./equipmentLevel');
const {BASE_JOBS}=require('./jobAdvancement');
const {TOWER_ROLES}=require('./towerRoles');
const { applyGrowth:bossGrowth, portraitFor } = require('./bossCompanions');
const { weaponBinding, supportsWeapon, combatEquipment } = require('./companionWeapons');
const ATTRS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];
// Local trial balance, not a published banner or final character roster.
const CATALOG = [
  { key: 'egret', name: '艾妲', stars: 3, job: BASE_JOBS.swordsman.name, role: TOWER_ROLES.dps.label, art: 'swordsman', color: '#daae68',
    skill: { name: '破曉斬', kind: 'attack', cooldownMs: 8000, multiplier: 1.8, scope: 'enemy', description: '每 8 秒以 180% 攻擊力施展一次破曉斬。' } },
  { key: 'healer', name: '盧卡', stars: 3, job: BASE_JOBS.healer.name, role: TOWER_ROLES.support.label, art: 'healer', color: '#8bc9ae',
    skill: { name: '歸息', kind: 'heal', cooldownMs: 6000, threshold: .7, scope: 'owner_squad', description: '己方有人低於 70% HP 時，治療血量比例最低者；冷卻 6 秒。' } },
  { key: 'tactician', name: '奧斯文', stars: 3, job: BASE_JOBS.tactician.name, role: TOWER_ROLES.support.label, art: 'tactician', color: '#b39cdd',
    skill: { name: '同心策', kind: 'buff', cooldownMs: 12000, durationMs: 8000, value: 15, scope: 'owner_squad', description: '主角與自己的出戰夥伴傷害提高 15%，持續 8 秒；冷卻 12 秒。' } },
  ...require('./companionRecruits').recruits,
  ...require('./fiveStarCompanions').catalog,
  ...require('./bossCompanions').catalog,
];
const DEFAULT_BAG_CAPACITY = 6;
function fail(message, code = 'COMPANION_INVALID', status = 409) { throw new AppError(code, message, status); }
function definition(key) { const d = CATALOG.find(d => d.key === key); if (!d) fail('找不到夥伴角色。'); return d; }
function createCompanion(key, id = randomUUID()) {
  const d = definition(key);
  return bossGrowth({ id, key, level: 1, exp: 0, statusPoints: 0, attributes: { ...(d.baseAttributes || Object.fromEntries(ATTRS.map(k => [k, 1]))) },
    equipment: {}, inventory: [], bagCapacity: DEFAULT_BAG_CAPACITY, obtainedAt: new Date().toISOString() });
}
function freshState() { return { version: 1, revision: 0, roster: [], deployed: [], transferred: [], receipts: [], battle: null }; }
function maxDeployed(progress, bindings = []) {
  const tier = resolveMembershipTier(progress, bindings);
  if (tierAtLeast(tier, 'A')) return 3;
  return tierAtLeast(tier, 'C') ? 2 : 1;
}
function gainExp(companion, amount, receipt) {
  if (!Number.isSafeInteger(amount) || amount < 0) fail('經驗值無效。');
  companion.exp += amount;
  while (companion.level < MAX_LEVEL && companion.exp >= expToNextLevel(companion.level)) {
    companion.exp -= expToNextLevel(companion.level); companion.level++;
    // Stable per award/level: CAS retries cannot reroll growth. Same 1 random + 1 free as player.
    const index = createHash('sha256').update(`${companion.id}:${receipt}:${companion.level}`).digest()[0] % ATTRS.length;
    companion.attributes[ATTRS[index]]++; companion.statusPoints++;
  }
  Object.assign(companion,bossGrowth(companion));
  if (companion.level >= MAX_LEVEL) companion.exp = 0;
}
// Rarity modifies the companion battle panel after equipment. Saved allocations stay reusable.
const rarityPower = { 3: 1, 4: 1.15, 5: 1.45 };
function statsFor(c, equipment = combatEquipment(c)) {
  const stats = calcPlayerStats(bossGrowth(c).attributes, equipment, [], c.inventory);
  const power = rarityPower[definition(c.key).stars];
  if (power === 1) return stats;
  return { ...stats, atk: stats.atk * power, maxHp: Math.round(stats.maxHp * power),
    int: Math.round(stats.int * power) };
}
function companionView(c) {
  const d = definition(c.key);
  const equipment = combatEquipment(c);
  const { type, label, offhandType, itemIds } = weaponBinding(c.key);
  const stats = statsFor(c, equipment);
  return { ...bossGrowth(c), weaponBinding: { type, label, offhandType, itemIds }, name: d.name, stars: d.stars, job: d.job, role: d.role, color: d.color, title: d.title, quote: d.quote, bio: d.bio, skill: d.skill,
    sets: [...require('./equipmentSetBonuses').getEquippedSetInfo(equipment), ...require('./equipmentTierSetBonuses').getTierSetInfo(equipment)],
    avatarUrl: portraitFor(d,c) || `/reception/starter-companions/${d.art}-v2.webp`, stats, combatStats: combatStatDisplay(stats), equipBonus: equipmentAttributeBonus(equipment), expToNext: expToNextLevel(c.level), maxLevel: MAX_LEVEL };
}
function requireCompanion(state, id) { const c = state.roster.find(c => c.id === id); if (!c) fail('這隻夥伴不屬於你。', 'COMPANION_NOT_FOUND', 404); return c; }
function assertGear(item, c) {
  if (!item || item.itemType !== 'equipment' || !GEAR_SLOTS.has(item.equipSlot)) fail('只能交付一般戰鬥裝備，職業徽章與特殊道具不適用。');
  const binding = weaponBinding(c.key);
  if (!supportsWeapon(binding, item.equipSlot, item)) fail(definition(c.key).name + '的綁定武器為' + binding.label + '，無法使用這件武器。', 'COMPANION_WEAPON_TYPE');
  if (item.locked) fail('請先解除裝備鎖定。');
}
function equip(c, uuid) {
  const index = c.inventory.findIndex(i => i.uuid === uuid); const item = c.inventory[index];
  assertGear(item, c); assertEquipmentLevel(item, c.level);
  const slot = item.equipSlot;
  const twoHanded = i => Boolean(i?.isTwoHanded || getWeaponConfig(i?.weaponType)?.isTwoHanded);
  if (slot === 'shield' && twoHanded(combatEquipment(c).weapon)) fail('請先卸下雙手武器。');
  const displaced = [c.equipment[slot], ...(slot === 'weapon' && twoHanded(item) ? [c.equipment.shield] : [])].filter(Boolean);
  if (c.inventory.length - 1 + displaced.length > c.bagCapacity) fail('換裝後背包空間不足，請先整理。');
  c.inventory.splice(index, 1); c.inventory.push(...displaced); c.equipment[slot] = item;
  if (slot === 'weapon' && twoHanded(item)) c.equipment.shield = null;
}
function unequip(c, slot) {
  if (!GEAR_SLOTS.has(slot) || !c.equipment[slot]) fail('該欄位沒有裝備。');
  if (c.inventory.length >= c.bagCapacity) fail('背包已滿，請先刪除備用裝備。');
  c.inventory.push(c.equipment[slot]); c.equipment[slot] = null;
}
module.exports = { ATTRS, CATALOG, DEFAULT_BAG_CAPACITY, definition, freshState, createCompanion, maxDeployed,
  gainExp, statsFor, companionView, requireCompanion, assertGear, equip, unequip, fail };
