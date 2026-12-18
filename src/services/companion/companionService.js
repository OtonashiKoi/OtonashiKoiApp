"use strict";
const { createHash } = require('crypto');
const bosses = require('../../shared/bossCompanions');
const rules = require('../../shared/ownedCompanions');
const { acquireCompanion } = require('./companionStarterWeapon');
const {skillLoadoutView,equipSkills}=require('../../shared/companionSkills');
const { advancement, advance } = require('../../shared/companionAdvancement');
const { buildItemEffectLines } = require("../../shared/itemEffectLines");
const { mergeEquippedFromLibrary } = require('../../shared/effectEngine');

// Read weapon types from the item library in one batch, including older snapshots.
async function resolveWeaponTypes(companions, items, includeBags) {
  if (!items) return;
  const hands = companions.flatMap(c => includeBags
    ? [...Object.values(c.equipment || {}), ...c.inventory]
    : [c.equipment?.weapon, c.equipment?.shield]).filter(Boolean);
  const resolved = await mergeEquippedFromLibrary(Object.fromEntries(hands.map((item, i) => [i, item])), items);
  hands.forEach((item, i) => {
    if (includeBags) item.effectLines = buildItemEffectLines(resolved[i]);
    if (resolved[i].weaponType !== undefined) item.weaponType = resolved[i].weaponType;
    if (resolved[i].isTwoHanded !== undefined) item.isTwoHanded = resolved[i].isTwoHanded;
  });
}

const { playerRow, companionRow } = require('../../shared/companionFormation');

class CompanionService {
  constructor(repo, { bindings = async () => [], itemRepository = null, forge = null, battleActive = () => false, skillPlans = async () => ({}) } = {}) {
    this.repo = repo; this.bindings = bindings; this.items = itemRepository; this.battleActive = battleActive;
    this.skillPlans=skillPlans; this.forge=forge;
  }
  async deployedForBattle(playerId) {
    return (await this.battleFormation(playerId)).companions;
  }
  async battleFormation(playerId) {
    const progress = await this.repo.formation(playerId);
    const state = progress?.ownedCompanions;
    if (!state?.deployed?.length) return { companions: [], ownerRow: state?.ownerRow };
    const [plans, bindings] = await Promise.all([this.skillPlans(), this.bindings(playerId)]);
    const roster = new Map(state.roster.map(c => [c.id, c]));
    const deployed = state.deployed.slice(0, rules.maxDeployed(progress, bindings)).map(id => roster.get(id))
      .filter(Boolean);
    await resolveWeaponTypes(deployed, this.items, false);
    const companions = deployed.map(c => ({ ...c, avatarUrl: plans[c.key]?.images?.portrait || bosses.portraitFor(rules.definition(c.key), c),
        ...skillLoadoutView(c, plans[c.key]) }));
    return { companions, ownerRow: state.ownerRow };
  }
  async view(playerId) {
    const progress = await this.repo.read(playerId);
    if (!progress) rules.fail('找不到玩家資料。', 'COMPANION_PLAYER_MISSING', 404);
    const state = progress.ownedCompanions || rules.freshState();
    const plans=await this.skillPlans();
    const limit = rules.maxDeployed(progress, await this.bindings(playerId));
    const rawInventory = progress.inventory || [];
    const [libraryInventory] = await Promise.all([
      mergeEquippedFromLibrary(Object.fromEntries(rawInventory.map((item, i) => [i, item])), this.items),
      resolveWeaponTypes(state.roster, this.items, true),
    ]);
    for (const c of state.roster) {
      for (const item of [...c.inventory,...Object.values(c.equipment)].filter(Boolean)) {
        if (this.forge) item.forge = require('./companionForge').quote(this.forge.engine,progress,item);
        const spec = require('../../shared/bossCompanionWeapons').byItem.get(item.itemId);
        if (spec) item.description = spec.item.description;
      }
    }
    const playerInventory = rawInventory.map((item, index) => {
      const resolved = libraryInventory?.[String(index)] || item;
      return { ...item, ...resolved, ...(resolved.itemType === 'equipment' ? { effectLines: buildItemEffectLines(resolved) } : {}) };
    });
    return { revision: state.revision, maxDeployed: limit, deployed: state.deployed.slice(0, limit),
      bossRecipes: bosses.shardRecipes(rawInventory,state.roster),
      roster: state.roster.map(c=>({...rules.companionView(c),row:companionRow(c.key, c.row),advancement:advancement(c),shards:bosses.byKey.has(c.key) ? bosses.shardCount(rawInventory,bosses.byKey.get(c.key)) : progress.companionShards?.[c.key] || 0,...(plans[c.key]?.images?.portrait||plans[c.key]?.images?.base?{avatarUrl:plans[c.key].images.portrait||plans[c.key].images.base}:{}),...skillLoadoutView(c,plans[c.key])})), playerInventory,
      player: { row: playerRow(progress.equipment, state.ownerRow), name: progress.displayName || '冒險者', level: progress.level, exp: progress.exp, attributes: progress.attributes },
      inBattle: this.battleActive(playerId), battle: state.battle, catalog: rules.CATALOG, bagCapacity: rules.DEFAULT_BAG_CAPACITY };
  }
  async command(playerId, action, input) {
    if (action === 'enhance') {
      const message = await require('./companionForge').enhance(this,playerId,input);
      return {...await this.view(playerId), message};
    }
    const { operationId, ...payload } = input;
    const fingerprint = createHash('sha256').update(JSON.stringify({ action, payload })).digest('hex');
    const bindings = await this.bindings(playerId);
    const plans=action==='skills'?await this.skillPlans():{};
    await this.repo.mutate(playerId, operationId, fingerprint, async (state, inventory, progress) => {
      if (this.battleActive(playerId) || state.battle?.status === 'active') rules.fail('請等戰鬥結束後再調整夥伴。若已脫離戰鬥，請稍候再試。');
      if (action === 'formation-row') {
        if (![0, 1, 2].includes(input.row)) rules.fail('請選擇前、中或後排。');
        if (input.id === 'owner') state.ownerRow = input.row;
        else {
          const member = rules.requireCompanion(state, input.id);
          if (!state.deployed.slice(0, rules.maxDeployed(progress, bindings)).includes(member.id)) rules.fail('請先讓夥伴出戰。');
          member.row = input.row;
        }
        return { action };
      }
      if (action === 'deploy') {
        if (!Array.isArray(input.ids) || input.ids.some(id => typeof id !== 'string') || new Set(input.ids).size !== input.ids.length) rules.fail('出戰名單無效。');
        if (input.ids.length > rules.maxDeployed(progress, bindings)) rules.fail('超過目前會員可出戰的夥伴數量。');
        input.ids.forEach(id => rules.requireCompanion(state, id)); state.deployed = input.ids; return { action };
      }
      if (action === 'synthesize') {
        const boss = bosses.byKey.get(input.key);
        if (!boss || input.confirm !== true) rules.fail('請確認合成的夥伴。');
        if (state.roster.some(c => c.key === boss.key)) rules.fail('已持有這位夥伴，請前往進階。');
        bosses.consume(inventory,boss,boss.cost);
        const companion = await acquireCompanion(boss.key, this.items);
        state.roster.push(companion);
        return { action, companionId:companion.id };
      }
      const c = rules.requireCompanion(state, input.companionId);
      if(action==='advance') advance(c,progress,input.stage,inventory);
      else if(action==='skills')equipSkills(c,input.ids,plans[c.key]);
      else if (action === 'allocate') {
        const batch = input.allocations;
        if (batch !== undefined && (!batch || typeof batch !== 'object' || Array.isArray(batch) || input.attribute !== undefined || input.amount !== undefined)) rules.fail('配點資料無效。');
        const entries = batch === undefined ? [[input.attribute, input.amount]] : Object.entries(batch);
        if (!entries.length || entries.some(([key, amount]) => !rules.ATTRS.includes(key) || !Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(c.attributes[key] + amount))) rules.fail('配點數量或屬性無效。');
        const total = entries.reduce((sum, [, amount]) => sum + amount, 0);
        if (!Number.isSafeInteger(total) || total > c.statusPoints) rules.fail('可用配點不足。');
        c.statusPoints -= total;
        for (const [key, amount] of entries) c.attributes[key] += amount;
      } else if (action === 'give') {
        if (input.confirm !== true) rules.fail('交付後無法取回，請先確認。');
        if (c.inventory.length >= c.bagCapacity) rules.fail('夥伴背包已滿，請先整理。');
        const index = inventory.findIndex(i => i.uuid === input.uuid); const entry = inventory[index];
        if (!entry) rules.fail('裝備已不在玩家背包。');
        const merged = await mergeEquippedFromLibrary({ gear: entry }, this.items);
        const item = { ...merged.gear, ownerCompanionId: c.id };
        rules.assertGear(item, c);
        const worn = [progress.equipment, ...Object.values(progress.characterSlots || {}).map(s => s?.equipment)]
          .some(eq => Object.values(eq || {}).some(i => i?.uuid === input.uuid));
        if (worn || state.transferred.includes(input.uuid)) rules.fail('裝備正被使用，或已經交付。');
        inventory.splice(index, 1); c.inventory.push(item); state.transferred.push(item.uuid);
      } else if (action === 'equip') {
        await resolveWeaponTypes([c], this.items, true);
        rules.equip(c, input.uuid);
      } else if (action === 'unequip') rules.unequip(c, input.slot);
      else if (action === 'discard') {
        if (input.confirm !== true) rules.fail('刪除後無法復原，請先確認。');
        const index = c.inventory.findIndex(i => i.uuid === input.uuid);
        if (index < 0) rules.fail('只能刪除這隻夥伴背包內的裝備。');
        if (c.inventory[index].locked) rules.fail('這件裝備已鎖定。');
        c.inventory.splice(index, 1);
      } else rules.fail('不支援的操作。');
      return { action, companionId: c.id };
    });
    return this.view(playerId);
  }
  async grant(playerId, key, operationId) {
    await this.repo.mutate(playerId, operationId, `grant:${key}`, async state => {
      const companion = await acquireCompanion(key, this.items);
      state.roster.push(companion);
      return { id: companion.id };
    });
    return this.view(playerId);
  }
  async awardExp(playerId, ids, amount, receipt) {
    await this.repo.mutate(playerId, receipt, `exp:${amount}:${ids.join(',')}`, state => {
      for (const id of new Set(ids)) rules.gainExp(rules.requireCompanion(state, id), amount, receipt);
      return { amount, ids };
    });
  }
}
module.exports = { CompanionService };
