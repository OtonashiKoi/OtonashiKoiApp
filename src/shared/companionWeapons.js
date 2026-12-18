'use strict';

const bossWeapons = require('./bossCompanionWeapons');
const sword = { type: 'sword_1h', label: '單手劍', offhandType: 'offhand_sword', starterId: 'a56bd609-cf0b-4924-b724-891f221fc0b9' };
const staff = { type: 'staff_1h', label: '單手法杖', starterId: 'e986b09f-aad4-4a1a-8db8-1219ad238fa3' };
const bindings = new Map([
  ['egret', sword], ['healer', staff], ['tactician', { type:'staff_2h', label:'雙手法杖', starterId:'e3794447-e19d-41a2-9b0a-c5050dcdd9ea' }], ['maren', sword],
  ['brant', { type: 'mace_1h', label: '單手槌', offhandType: 'offhand_mace', starterId: '6da9f4e6-aac1-4088-9000-7111fd4926b0' }],
  ['ilse', { type: 'bow', label: '弓', starterId: 'd95a76a8-79ab-4dc7-ab07-82a39dbb5912' }],
  ['little-otonashi-christmas', { type: 'dice', label: '骰子', starterId: '7cce6865-9993-4d74-a255-e108d2f38e08' }],
  ['otonashi-wisteria-healer', staff],
  ...bossWeapons.byOwner,
]);

function weaponBinding(key) {
  const binding = bindings.get(key);
  if (!binding) throw new Error('缺少夥伴武器設定：' + key);
  return binding;
}

function supportsWeapon(binding, slot, item) {
  if (slot === 'weapon') {
    if (binding.itemIds) return binding.itemIds.includes(item.itemId);
    return !bossWeapons.byItem.has(item.itemId) && item.weaponType === binding.type;
  }
  if (slot === 'shield' && item.weaponType) return item.weaponType === binding.offhandType;
  return true;
}

// Keep an incompatible legacy item in its saved slot so it can still be inspected or unequipped.
function combatEquipment(c) {
  const equipped = { ...c.equipment };
  const binding = weaponBinding(c.key);
  for (const slot of ['weapon', 'shield']) {
    if (equipped[slot] && !supportsWeapon(binding, slot, equipped[slot])) equipped[slot] = null;
  }
  return equipped;
}

module.exports = { weaponBinding, supportsWeapon, combatEquipment };
