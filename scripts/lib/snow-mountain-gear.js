"use strict";
const assert = require("node:assert/strict");
const { SET_DEFS } = require("../../src/shared/equipmentSetBonuses");

// Each pair of species shares one item. Null keys refer to existing mithril gear.
const pairs = [
  ["hare","owl",null,"弓"],
  ["hare","boar","saber","單手劍","弦月短劍"],
  ["hare","fox",null,"法靴"],
  ["hare","leopard",null,"匕首"],
  ["hare","golem","visor","護目","雪線晶鏡"],
  ["hare","stag","boots","戰靴","踏雪巡峰靴"],
  ["owl","boar","hatchet","單手斧","碎冰手斧"],
  ["owl","fox","wand","單手法杖","霜羽短杖"],
  ["owl","leopard","hood","盔","藏雪兜帽"],
  ["owl","golem","book","法典","觀月星典"],
  ["owl","stag","staff","雙手法杖","鹿角望月杖"],
  ["boar","fox","mace","單手槌","凝霜手槌"],
  ["boar","leopard","axe","雙手斧","裂嶺巨斧"],
  ["boar","golem","plate","鎧","層冰重鎧"],
  ["boar","stag","shield","盾","白鹿紋盾"],
  ["fox","leopard","dice","骰子","冰紋雙骰"],
  ["fox","golem","robe","法袍","夜雪法袍"],
  ["fox","stag","crown","法冠","銀弧月冠"],
  ["leopard","golem","greatsword","雙手劍","斷峰大劍"],
  ["leopard","stag",null,"披風"],
  ["golem","stag","maul","雙手槌","崩雪重槌"],
];

function buildGear(items) {
  const gear = [], drops = new Map();
  const set = SET_DEFS.snow_moon;
  for (const [a,b,key,suffix,name] of pairs) {
    const source = items.filter(i => i.name === "秘銀" + suffix && i.tier === "A" && i.itemType === "equipment");
    assert.equal(source.length, 1, suffix);
    const [base] = source;
    let item = base;
    if (key) {
      const url = "https://otonashikoi.org/uploads/snow-equipment/" + key;
      item = {
        id: "snow-a-" + key, name, tier: "A", itemType: "equipment", effect: { type: "none", value: 0 },
        equipSlot: base.equipSlot, weaponType: base.weaponType || null, isTwoHanded: !!base.isTwoHanded,
        atkStat: base.atkStat || null, equipStats: { ...base.equipStats },
        noPetGather: true, setKey: "snow_moon", setKeys: ["snow_moon"], setName: set.name,
        imageUrl: url + ".webp", imageThumbnailUrl: url + "-thumb.webp",
        description: "月照雪山出產的 A 級裝備。「" + set.name + "」" + set.tiers.map(t => t.count + " 件 " + t.desc).join("；") + "。",
      };
      gear.push(item);
    }
    for (const species of [a,b]) {
      if (!drops.has(species)) drops.set(species, []);
      drops.get(species).push({ itemId: item.id, itemName: item.name, chance: 2 });
    }
  }
  assert.equal(new Set(gear.map(i => i.id)).size, 17);
  assert.equal(drops.size, 7);
  for (const list of drops.values()) assert.equal(new Set(list.map(d => d.itemId)).size, 6);
  return { gear, drops };
}
module.exports = { buildGear };
