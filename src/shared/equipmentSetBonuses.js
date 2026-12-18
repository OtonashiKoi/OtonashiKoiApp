"use strict";
const { activeEquipment } = require("./anchorFeature");
const { equipmentSetPieceWeight } = require("./equipmentSetPieceWeight");

/**
 * 具名套裝系統（named set bonuses）。
 * 每件裝備可帶 setKey/setName；穿同 setKey 越多件、達到門檻(3/5/7)給對應加成。
 *
 * 兩種加成型態（每個 tier 擇一或並用）：
 *   - numeric：直接併進 combatStats 的 tierSetBonuses 物件（finalDamagePct/bossDamagePct/dropPct…）
 *   - effects：effect-engine 效果物件（可帶 condition，如火焰只在特定 zone 減傷），注入戰鬥被動收集
 *
 * 新增一套：在 SET_DEFS 加一筆 + 幫裝備標 setKey 即可。
 */

const SET_SLOTS = [
  "weapon", "shield", "head_top", "head_mid", "head_low",
  "armor", "garment", "shoes", "accessory_l", "accessory_r",
];

const HELLFIRE_ZONES = ["hellfire", "hellfire_depths"];
const DRAGON_ZONES = ["dragon_realm", "dragon_king_lair"];

// effect-engine 被動效果小工具（可帶 condition 與額外 params）
function passiveEff(key, value, condition, extraParams) {
  const e = {
    key, target: "self", trigger: "passive", chance: 100, stacks: 1, stackMode: "replace",
    duration: { mode: "battle", value: 1 }, params: { value, ...(extraParams || {}) }, sourcePhase: "set_bonus",
  };
  if (condition) e.condition = condition;
  return e;
}

// ── 套裝登錄表 ───────────────────────────────────────────────
// tiers：count 門檻由小到大；達到即累加（達 5 亦享 3 的加成）。
const SET_DEFS = {
  snow_moon: require("./snowMountainMastery").snowMoonSet(passiveEff),
  christmas_midnight: {
    name: "聖夜鐘樓", tiers: [
      { count: 3, desc: "最大生命 +8%", effects: () => [passiveEff("max_hp_multiplier_up", 8)] },
      { count: 5, desc: "受到傷害 -8%", effects: () => [passiveEff("damage_reduction", 8)] },
      { count: 7, desc: "對首領傷害 +10%", numeric: { bossDamagePct: 10 } },
    ],
  },
  mantou_rabbit: {
    name: "鬱兔套裝・爆走", tiers: [
      { count: 3, desc: "最大生命 +8%", effects: () => [passiveEff("max_hp_multiplier_up", 8)] },
      { count: 5, desc: "受到傷害 -8%", effects: () => [passiveEff("damage_reduction", 8)] },
      { count: 7, desc: "爆走輪轉：委屈3回合減傷12%；爆走3回合最終傷害+18%", effects: () => [passiveEff("rabbit_rage_cycle", 0, null, {phaseRounds:3,highTideDamageReductionPct:12,ebbFinalDamagePct:18})] },
    ],
  },
  magnetic_p: {
    name: "磁鋼套裝·物",
    tiers: [
      { count: 3, desc: "傷害 +13%", numeric: { damagePct: 13 } },
      { count: 5, desc: "磁力偏移：8% 機率使物理攻擊傷害歸零；主手或副手裝備赫鋼 S 武器提高至 15%（不疊加）", effects: (equipped, key) => [passiveEff("magnetic_deflection", getRegionalSetProcChance(equipped, key))] },
      { count: 7, desc: "鐵鳴礦城／鋼冕王座 受傷 -15%", effects: () => [
        passiveEff("physical_damage_reduction", 15, { zone: ["metal_mine", "metal_throne"] }),
        passiveEff("magic_damage_reduction", 15, { zone: ["metal_mine", "metal_throne"] }),
      ] },
    ],
  },
  magnetic_m: {
    name: "磁鋼套裝·法",
    tiers: [
      { count: 3, desc: "INT +10、最終傷害 +6%", numeric: { stats: { int: 10 }, finalDamagePct: 6 } },
      { count: 5, desc: "磁力偏移：8% 機率使物理攻擊傷害歸零；主手或副手裝備赫鋼 S 武器提高至 15%（不疊加）", effects: (equipped, key) => [passiveEff("magnetic_deflection", getRegionalSetProcChance(equipped, key))] },
      { count: 7, desc: "鐵鳴礦城／鋼冕王座 受傷 -15%", effects: () => [
        passiveEff("physical_damage_reduction", 15, { zone: ["metal_mine", "metal_throne"] }),
        passiveEff("magic_damage_reduction", 15, { zone: ["metal_mine", "metal_throne"] }),
      ] },
    ],
  },
  // ═══ 基礎階級套（各期主力，接替舊 D/C/B/A 階級套裝）═══
  basic_d: {
    name: "新手套裝",
    tiers: [
      { count: 3, desc: "STR/INT/DEX +2", numeric: { stats: { str: 2, int: 2, dex: 2 } } },
      { count: 5, desc: "金幣 +10%", numeric: { goldPct: 10 } },
      { count: 7, desc: "EXP +10%", numeric: { expPct: 10 } },
    ],
  },
  basic_c: {
    name: "皮鐵套裝",
    tiers: [
      { count: 3, desc: "迴避 +8%", numeric: { dodgePct: 8 } },
      { count: 5, desc: "傷害 +5%", numeric: { damagePct: 5 } },
      { count: 7, desc: "命中 +10%", numeric: { hitPct: 10 } },
    ],
  },
  basic_b: {
    name: "鋼製套裝",
    tiers: [
      { count: 3, desc: "傷害 +8%", numeric: { damagePct: 8 } },
      { count: 5, desc: "爆擊率 +5%", numeric: { critRatePct: 5 } },
      { count: 7, desc: "爆擊傷害 +10%", numeric: { critDamagePct: 10 } },
    ],
  },
  // 秘銀(A)拆「物/法」兩版：物理武器+物理防具→_p，法杖+INT法袍→_m。
  // 舊秘銀的「最終傷/對Boss/掉落」通用值已移去「A 階級套」(equipmentTierSetBonuses.js)，這裡只放法/物風味。
  mithril_p: {
    name: "秘銀套裝·物",
    note: "定位：A 階物理輸出",
    tiers: [
      { count: 3, desc: "STR +8、傷害 +8%", numeric: { stats: { str: 8 }, damagePct: 8 } },
      { count: 5, desc: "精準重擊：普攻主擊命中時 20% 機率使本次傷害提高 30%；主手裝備同系列 S 武器提高至 30%（不追加攻擊）", effects: (equipped, key) => [passiveEff("mithril_precision", 30, null, { procChance: getRegionalSetProcChance(equipped, key) })] },
      { count: 7, desc: "無視防禦 +12%、對 Boss 傷害 +8%", numeric: { bossDamagePct: 8 }, effects: () => [passiveEff("def_ignore", 12)] },
    ],
  },
  mithril_m: {
    name: "秘銀套裝·法",
    note: "定位：A 階法師輸出",
    tiers: [
      { count: 3, desc: "INT +8、最終傷害 +5%", numeric: { stats: { int: 8 }, finalDamagePct: 5 } },
      { count: 5, desc: "精準重擊：普攻主擊命中時 20% 機率使本次傷害提高 30%；主手裝備同系列 S 武器提高至 30%（不追加攻擊）", effects: (equipped, key) => [passiveEff("mithril_precision", 30, null, { procChance: getRegionalSetProcChance(equipped, key) })] },
      { count: 7, desc: "INT +12、對 Boss 傷害 +8%", numeric: { stats: { int: 12 }, bossDamagePct: 8 } },
    ],
  },
  // ── 鋼鐵(A)拆物/法：純 6 件防具套，故門檻 3/5/6 ──
  steel_p: {
    name: "鋼鐵套裝·物",
    note: "定位：A 階防禦肉盾（6 防具 + 鋼鐵盾）",
    tiers: [
      { count: 3, desc: "受到傷害 -6%", effects: () => [passiveEff("damage_reduction", 6)] },
      { count: 5, desc: "鋼鐵格擋：格擋率 +8%、最大生命 +10%", effects: () => [passiveEff("max_hp_multiplier_up", 10), passiveEff("block_chance_up", 8)] },
      { count: 7, desc: "受到傷害 -6%（疊加）", effects: () => [passiveEff("damage_reduction", 6)] },
    ],
  },
  steel_m: {
    name: "鋼鐵套裝·法",
    note: "定位：A 階法師肉盾（6 法袍 + 法典副手）",
    tiers: [
      { count: 3, desc: "INT +8、受到傷害 -5%", numeric: { stats: { int: 8 } }, effects: () => [passiveEff("damage_reduction", 5)] },
      { count: 5, desc: "鋼鐵格擋：格擋率 +8%、最大生命 +8%", effects: () => [passiveEff("max_hp_multiplier_up", 8), passiveEff("block_chance_up", 8)] },
      { count: 7, desc: "INT +10、受到傷害 -6%", numeric: { stats: { int: 10 } }, effects: () => [passiveEff("damage_reduction", 6)] },
    ],
  },
  // ── 焚獄(A)拆物/法：有法杖(焰心法杖)故法版 3/5/7 ──
  hellfire_p: {
    name: "焚獄套裝·物",
    note: "定位：物理傷害 + 火焰區防禦",
    tiers: [
      { count: 3, desc: "傷害 +13%", numeric: { damagePct: 13 } },
      { count: 5, desc: "焚獄餘燼：普攻主擊造成傷害時 20% 機率灼燒，接續 2 回合每回合造成自身 ATK 20% 傷害；主手裝備同系列 S 武器提高至 30%（僅刷新、不疊加）", effects: (equipped, key) => [passiveEff("hellfire_ember", 20, null, { procChance: getRegionalSetProcChance(equipped, key), turns: 2 })] },
      { count: 7, desc: "地獄火焰／焰獄深處 受傷 -15%", effects: () => [
        passiveEff("physical_damage_reduction", 15, { zone: HELLFIRE_ZONES }),
        passiveEff("magic_damage_reduction", 15, { zone: HELLFIRE_ZONES }),
      ] },
    ],
  },
  hellfire_m: {
    name: "焚獄套裝·法",
    note: "定位：法師傷害 + 火焰區防禦",
    tiers: [
      { count: 3, desc: "INT +10、最終傷害 +6%", numeric: { stats: { int: 10 }, finalDamagePct: 6 } },
      { count: 5, desc: "焚獄餘燼：普攻主擊造成傷害時 20% 機率灼燒，接續 2 回合每回合造成自身 ATK 20% 傷害；主手裝備同系列 S 武器提高至 30%（僅刷新、不疊加）", effects: (equipped, key) => [passiveEff("hellfire_ember", 20, null, { procChance: getRegionalSetProcChance(equipped, key), turns: 2 })] },
      { count: 7, desc: "地獄火焰／焰獄深處 受傷 -15%", effects: () => [
        passiveEff("physical_damage_reduction", 15, { zone: HELLFIRE_ZONES }),
        passiveEff("magic_damage_reduction", 15, { zone: HELLFIRE_ZONES }),
      ] },
    ],
  },
  // ── 龍鱗(A)拆物/法：物版有盾+戒可達7；法版僅6法袍故 3/5/6 ──
  dragonscale_p: {
    name: "龍鱗套裝·物",
    note: "定位：連擊 + 龍族區防禦",
    tiers: [
      { count: 3, desc: "連擊率 +8", effects: () => [passiveEff("combo_up", 8)] },
      { count: 5, desc: "龍鱗反傷：30% 機率反彈實際物理普攻承傷的 12%；主手裝備同系列 S 武器提高至 45%", effects: (equipped, key) => [passiveEff("dragon_reflection", 12, null, { procChance: getRegionalSetProcChance(equipped, key) })] },
      { count: 7, desc: "龍族之領／龍王巢穴 受傷 -15%", effects: () => [
        passiveEff("physical_damage_reduction", 15, { zone: DRAGON_ZONES }),
        passiveEff("magic_damage_reduction", 15, { zone: DRAGON_ZONES }),
      ] },
    ],
  },
  dragonscale_m: {
    name: "龍鱗套裝·法",
    note: "定位：法師 + 龍族區防禦（6 法袍 + 法典副手）",
    tiers: [
      { count: 3, desc: "INT +8、最終傷害 +5%", numeric: { stats: { int: 8 }, finalDamagePct: 5 } },
      { count: 5, desc: "龍鱗反傷：30% 機率反彈實際物理普攻承傷的 12%；主手裝備同系列 S 武器提高至 45%", effects: (equipped, key) => [passiveEff("dragon_reflection", 12, null, { procChance: getRegionalSetProcChance(equipped, key) })] },
      { count: 7, desc: "龍族之領／龍王巢穴 受傷 -15%", effects: () => [
        passiveEff("physical_damage_reduction", 15, { zone: DRAGON_ZONES }),
        passiveEff("magic_damage_reduction", 15, { zone: DRAGON_ZONES }),
      ] },
    ],
  },
  island_turtle: {
    name: "島島龜王套裝・潮生",
    note: "所有海灘系列裝備皆可計件；S 烏龜武器每把算 1 件，無指定武器要求",
    tiers: [
      { count: 2, desc: "最大生命 +8%", effects: () => [passiveEff("max_hp_multiplier_up", 8)] },
      { count: 3, desc: "每 3 回合回復 3% MaxHP", effects: () => [passiveEff("life_regen", 3, null, { interval: 3 })] },
      {
        count: 4,
        desc: "潮汐輪轉：漲潮 2 回合受到傷害 -8%；退潮 2 回合最終傷害 +8%",
        effects: () => [passiveEff("turtle_tide_cycle", 0, null, {
          phaseRounds: 2,
          highTideDamageReductionPct: 8,
          ebbFinalDamagePct: 8,
        })],
      },
    ],
  },
  northwind_hutao: {
    name: "北風套裝・大四喜",
    note: "胡桃 S 主副手與 A 防具共同計件；8 件會把風向改為每個場風維持 3 回合，每場由東風起手",
    tiers: [
      { count: 2, desc: "命中 +6%", numeric: { hitPct: 6 } },
      { count: 4, desc: "最終傷害 +4%", numeric: { finalDamagePct: 4 } },
      { count: 6, desc: "爆擊傷害 +10%", numeric: { critDamagePct: 10 } },
      {
        count: 8,
        desc: "場風輪轉：東南西北各維持 3 回合（東命中 +10／南最終傷害 +8%／西爆擊傷害 +20%／北爆擊率 +15%）",
        effects: () => [passiveEff("wind_direction_cycle", 0, null, {
          phaseRounds: 3,
          eastHit: 10,
          southFinalDamagePct: 8,
          westCritDamagePct: 20,
          northCritRatePct: 15,
        })],
      },
    ],
  },
  // ── 三元套：單件成套（三元牌一件即觸發；麻將三元 白發中）──
  sanyuan: {
    name: "三元套裝",
    note: "定位：三元牌單件即成套",
    tiers: [
      { count: 1, desc: "🀄 固定每回合攻擊 3 次，每擊為原本的 1/3（算連擊）", effects: () => [passiveEff("triple_strike", 3)] },
    ],
  },

  // ═══ 三紋流派套（跨階通算 D~A；戒指同時計入所屬階級基礎套）═══
  swift: {
    name: "迅紋套裝",
    tiers: [
      { count: 3, desc: "迴避 +5%", numeric: { dodgePct: 5 } },
      { count: 5, desc: "連擊率 +6", effects: () => [passiveEff("combo_up", 6)] },
      { count: 7, desc: "迴避 +8%、速度 +10（＝迴避 +30）", numeric: { dodgePct: 8 }, effects: () => [passiveEff("speed_up", 10)] },
    ],
  },
  might: {
    name: "鬥紋套裝",
    tiers: [
      { count: 3, desc: "傷害 +5%", numeric: { damagePct: 5 } },
      { count: 5, desc: "爆擊率 +5%", numeric: { critRatePct: 5 } },
      { count: 7, desc: "傷害 +8%", numeric: { damagePct: 8 } },
    ],
  },
  sage: {
    name: "智紋套裝",
    tiers: [
      { count: 3, desc: "最終傷害 +4%", numeric: { finalDamagePct: 4 } },
      { count: 5, desc: "命中 +10%", numeric: { hitPct: 10 } },
      { count: 7, desc: "最終傷害 +6%、無視防禦 +10%", numeric: { finalDamagePct: 6 }, effects: () => [passiveEff("def_ignore", 10)] },
    ],
  },

  // ═══ 特效戒指套（左+右 2 件成套；跨階通算；同時計入所屬階級基礎套）═══
  ring_gale:   { name: "疾風之誓", tiers: [{ count: 2, desc: "迴避 +6%、連擊率 +4", numeric: { dodgePct: 6 }, effects: () => [passiveEff("combo_up", 4)] }] },
  ring_hunter: { name: "獵手之誓", tiers: [{ count: 2, desc: "命中 +8%、爆擊率 +4%", numeric: { hitPct: 8, critRatePct: 4 } }] },
  ring_frenzy: { name: "狂血之誓", tiers: [{ count: 2, desc: "HP<30% 時傷害 +12%", effects: () => [passiveEff("bonus_when_hp_low", 12, null, { thresholdPct: 30 })] }] },
  ring_leech:  { name: "吸血之誓", tiers: [{ count: 2, desc: "吸血 +4%", effects: () => [passiveEff("lifesteal", 4)] }] },
  ring_mirror: { name: "鏡映之誓", tiers: [{ count: 2, desc: "反彈傷害 +8%", effects: () => [passiveEff("reflect_damage", 8)] }] },
  ring_mercy:  { name: "救護之誓", tiers: [{ count: 2, desc: "每回合回復 2% MaxHP", effects: () => [passiveEff("life_regen", 2)] }] },
  ring_smash:  { name: "重擊之誓", tiers: [{ count: 2, desc: "爆擊傷害 +10%", numeric: { critDamagePct: 10 } }] },
  ring_guard:  { name: "守護之誓", tiers: [{ count: 2, desc: "受到傷害 -5%", effects: () => [passiveEff("damage_reduction", 5)] }] },
  ring_valor:  { name: "戰意之誓", tiers: [{ count: 2, desc: "傷害 +5%", numeric: { damagePct: 5 } }] },
};

const EMPTY_NUMERIC = Object.freeze({
  stats: Object.freeze({ str: 0, int: 0, dex: 0, vit: 0 }),
  hitPct: 0, dodgePct: 0, critRatePct: 0, critDamagePct: 0,
  damagePct: 0, finalDamagePct: 0, bossDamagePct: 0,
  goldPct: 0, expPct: 0, dropPct: 0,
});

/** 取得一件裝備所屬的所有套裝 key（支援複合歸屬：setKeys 陣列 > 單一 setKey）。 */
const HUTAO_S_SET_IDS = new Set([
  "hutao-wind-sword-1h", "hutao-wind-sword-2h", "hutao-wind-axe-1h", "hutao-wind-axe-2h",
  "hutao-wind-dagger", "hutao-wind-dice", "hutao-wind-mace-1h", "hutao-wind-mace-2h",
  "hutao-wind-staff-1h", "hutao-wind-staff-2h", "hutao-wind-bow",
  "hutao-wind-offhand-sword", "hutao-wind-offhand-dagger", "hutao-wind-shield",
]);
function setKeysOf(item) {
  if (!item) return [];
  if (Array.isArray(item.setKeys) && item.setKeys.length) return item.setKeys.map(String);
  if (item.setKey) return [String(item.setKey)];
  if (["christmas-rose-crown", "christmas-clock-cape"].includes(item.itemId || item.id)) return ["christmas_midnight"];
  // 已取得的 S 裝快照仍是舊版 setKey:null；不需寫動玩家進度即可生效。
  if (String(item.tier || "").toUpperCase() === "S" && HUTAO_S_SET_IDS.has(String(item.itemId || item.id || "")))
    return ["northwind_hutao"];
  return [];
}

/** 統計身上各 setKey 件數（只算會被套裝計入的槽位；一件可同時計入多套）。 */
function countEquippedSets(equipped = {}) {
  equipped = activeEquipment(equipped);
  const counts = {};
  const pieces = {};
  if (!equipped || typeof equipped !== "object") return { counts, pieces };
  for (const slot of SET_SLOTS) {
    const it = equipped[slot];
    for (const key of setKeysOf(it)) {
      if (!SET_DEFS[key]) continue;
      const weight = equipmentSetPieceWeight(it, slot);
      counts[key] = (counts[key] || 0) + weight;
      const name = it.itemName || it.name || slot;
      (pieces[key] = pieces[key] || []).push(weight === 2 ? `${name}（計2件）` : name);
    }
  }
  return { counts, pieces };
}

/** Five same-kind pieces activate the trait; a matching S main-hand weapon upgrades it once. */
function getRegionalSetProcChance(equipped = {}, key) {
  const counts = countEquippedSets(equipped).counts;
  if ((counts[key] || 0) < 5) return 0;
  if (["magnetic_p", "magnetic_m"].includes(key)) {
    const steelSIds = new Set(["metal-s-shield", "metal-s-book", "metal-s-offhand_dagger"]);
    const isSteelSWeapon = (item, slot) => {
      const id = String(item?.itemId || item?.itemLibraryId || item?.id || "");
      if (String(item?.tier || "").toUpperCase() !== "S") return false;
      return slot === "weapon" ? id.startsWith("metal-s-weapon-") : steelSIds.has(id);
    };
    return isSteelSWeapon(equipped?.weapon, "weapon") || isSteelSWeapon(equipped?.shield, "shield") ? 15 : 8;
  }
  const weapon = equipped?.weapon;
  const upgraded = String(weapon?.tier || "").toUpperCase() === "S" && weapon?.equipSlot !== "shield" && setKeysOf(weapon).includes(key);
  if (["dragonscale_p", "dragonscale_m"].includes(key)) return upgraded ? 45 : 30;
  if (["hellfire_p", "hellfire_m", "mithril_p", "mithril_m"].includes(key)) return upgraded ? 30 : 20;
  return 0;
}

/** 顯示用：回傳已裝備到的套裝進度（含每 tier 文字與是否達成）。 */
function getEquippedSetInfo(equipped = {}) {
  const { counts, pieces } = countEquippedSets(equipped);
  const out = [];
  for (const [key, count] of Object.entries(counts)) {
    const def = SET_DEFS[key];
    if (!def) continue;
    out.push({
      setKey: key,
      name: def.name,
      note: def.note || null,
      count,
      pieces: pieces[key] || [],
      tiers: def.tiers.map((t) => ({ count: t.count, desc: t.desc, active: count >= t.count, ...(t.count === 5 && getRegionalSetProcChance(equipped, key) ? { procChance: getRegionalSetProcChance(equipped, key) } : {}) })),
    });
  }
  return out;
}

/** combatStats 用：把達成 tier 的 numeric 加成合併成一個 bonuses 物件。 */
function getSetNumericBonuses(equipped = {}) {
  const b = {
    stats: { str: 0, int: 0, dex: 0, vit: 0 },
    hitPct: 0, dodgePct: 0, critRatePct: 0, critDamagePct: 0,
    damagePct: 0, finalDamagePct: 0, bossDamagePct: 0,
    goldPct: 0, expPct: 0, dropPct: 0,
  };
  const { counts } = countEquippedSets(equipped);
  for (const [key, count] of Object.entries(counts)) {
    const def = SET_DEFS[key];
    if (!def) continue;
    for (const t of def.tiers) {
      if (count < t.count || !t.numeric) continue;
      for (const [k, v] of Object.entries(t.numeric)) {
        if (k === "stats") { for (const s of ["str", "int", "dex", "vit"]) b.stats[s] += (v[s] || 0); }
        else if (k in b) b[k] += (v || 0);
      }
    }
  }
  return b;
}

/** 戰鬥用：回傳達成 tier 的 effect-engine 效果（帶 condition，交給引擎判定 zone 等）。 */
function getSetEffects(equipped = {}) {
  const effects = [];
  const { counts } = countEquippedSets(equipped);
  for (const [key, count] of Object.entries(counts)) {
    const def = SET_DEFS[key];
    if (!def) continue;
    for (const t of def.tiers) {
      if (count < t.count || typeof t.effects !== "function") continue;
      effects.push(...t.effects(equipped, key));
    }
  }
  return effects;
}

module.exports = {
  SET_SLOTS, SET_DEFS, EMPTY_NUMERIC,
  getRegionalSetProcChance, countEquippedSets, getEquippedSetInfo, getSetNumericBonuses, getSetEffects,
};
