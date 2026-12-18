'use strict';
const assert = require('node:assert/strict');
const { CATALOG, createCompanion, statsFor, companionView } = require('../src/shared/ownedCompanions');
const { calcPlayerStats } = require('../src/shared/combatStats');
const { actor } = require('../src/services/companion/squadCombat');
const { drawBatch } = require('../src/services/summon/drawRules');
const { prepareRewards } = require('../src/services/summon/rewards');

async function main() {
  const special = ['little-otonashi-christmas', 'otonashi-wisteria-healer'];
  const normal = CATALOG.filter(c => !c.group && !special.includes(c.key));
  assert.equal(normal.length, 6);
  assert.deepEqual([3,4,5].map(n => CATALOG.filter(c => c.stars === n).length), [6,8,2]);
  assert.deepEqual(CATALOG.filter(c => c.stars === 5).map(c => c.key).sort(), special);
  for (const d of CATALOG) {
    const stars = special.includes(d.key) ? 5 : d.group && d.group !== 'region' ? 4 : 3;
    const power = { 3: 1, 4: 1.15, 5: 1.45 }[stars];
    for (const level of [1, 50]) {
      const c = createCompanion(d.key);
      c.level = level;
      c.advanceStage = 6;
      const saved = structuredClone(c);
      const view = companionView(c);
      const raw = calcPlayerStats(view.attributes, c.equipment, [], c.inventory);
      assert.equal(view.stars, stars);
      assert.equal(view.stats.atk, raw.atk * power);
      assert.equal(view.stats.maxHp, Math.round(raw.maxHp * power));
      assert.equal(view.stats.int, Math.round(raw.int * power));
      assert.deepEqual(actor(c, 'owner', 0).stats, statsFor(c));
      assert.deepEqual(c, saved);
    }
  }

  const fakeDb = { collection: () => ({find: () => ({toArray: async () => []})}) };
  const weapons = {
    'a56bd609-cf0b-4924-b724-891f221fc0b9':'sword_1h', 'e986b09f-aad4-4a1a-8db8-1219ad238fa3':'staff_1h',
    '7cce6865-9993-4d74-a255-e108d2f38e08':'dice', '6da9f4e6-aac1-4088-9000-7111fd4926b0':'mace_1h',
    'e3794447-e19d-41a2-9b0a-c5050dcdd9ea':'staff_2h',
    'd95a76a8-79ab-4dc7-ab07-82a39dbb5912':'bow'
  };
  const services = {itemRepository:{findById: async id => ({id, enabled:true, itemType:'equipment', equipSlot:'weapon', tier:'D', weaponType:weapons[id]})}};
  for (const currency of ['gold', 'diamond']) {
    const buckets = Array.from({length:100}, (_,roll) => drawBatch(
      {currency, pool:'companions', count:currency === 'gold' ? 1 : 5, misses:0}, () => roll
    ).buckets[0]);
    assert.equal(buckets.filter(b => b === 'fourStar').length, currency === 'gold' ? 6 : 11);
    assert.equal(buckets.filter(b => b === 'fiveStar').length, currency === 'gold' ? 0 : 1);
    for (const bucket of new Set(buckets.filter(b => ['fourStar','fiveStar'].includes(b)))) {
      const [reward] = await prepareRewards(fakeDb, services, [bucket], currency, 'companions');
      assert.equal(reward.display.stars, bucket === 'fourStar' ? 3 : 5);
      assert.ok((bucket === 'fourStar' ? normal.map(d => d.key) : special).includes(reward.key));
    }
  }
  console.log('PASS 16 companion rarities, panel and battle stats at two levels, gold and diamond draw odds and rewards');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
