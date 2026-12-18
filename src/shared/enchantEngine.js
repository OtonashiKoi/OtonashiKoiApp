// 附魔引擎（純邏輯）
// 依裝備階級 + 設定，骰出附魔詞條。累積制：高階可骰自己 + 所有低階 band。
// 附魔存在背包/裝備條目的 enchantments: [{ key, label, value, unit, band }]

function randInt(min, max) {
  const lo = Math.ceil(Number(min) || 0);
  const hi = Math.floor(Number(max) || 0);
  if (hi <= lo) return lo;
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

// 附魔數值：連續小數（預設 1 位），例 min~max 之間骰出 3.4、5.9…（期望值與整數版相同，只是更細）
function randFloat(min, max, decimals = 1) {
  const lo = Number(min) || 0;
  const hi = Number(max) || 0;
  if (hi <= lo) return lo;
  const p = Math.pow(10, Math.max(0, decimals));
  return Math.round((lo + Math.random() * (hi - lo)) * p) / p;
}

// 附魔數值（偏低分布）：value = min + (max−min)×random^SKEW。
//   SKEW=2 時 [1,7] 平均＝3，高值越來越稀有（P(≥4)≈29%、P(≥6)≈9%）。
//   期望值公式：min + (max−min)/(SKEW+1)。想更稀有就把 SKEW 調大。
const ENCHANT_VALUE_SKEW = 2;
function randSkewed(min, max, skew = ENCHANT_VALUE_SKEW, decimals = 1) {
  const lo = Number(min) || 0;
  const hi = Number(max) || 0;
  if (hi <= lo) return lo;
  const r = Math.pow(Math.random(), Math.max(1, Number(skew) || 1));
  const p = Math.pow(10, Math.max(0, decimals));
  return Math.round((lo + r * (hi - lo)) * p) / p;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 取某裝備階級可骰的屬性池（攤平 band 內屬性，標上 band）。 */
function rollablePool(tier, config) {
  const bands = (config.rollableBandsByTier && config.rollableBandsByTier[tier]) || [tier];
  const pool = [];
  for (const bandKey of bands) {
    const band = config.bands && config.bands[bandKey];
    if (!band || !Array.isArray(band.attrs)) continue;
    for (const attr of band.attrs) pool.push({ ...attr, band: bandKey });
  }
  return pool;
}

/**
 * 骰出一組附魔。
 * @param {string} tier 裝備階級 D/C/B/A/S
 * @param {object} config enchantConfig.getConfig() 的結果
 * @returns {Array<{key,label,value,unit,band}>}
 */
function rollEnchantments(tier, config) {
  const t = String(tier || "").toUpperCase();
  if (!t || !["D", "C", "B", "A", "S"].includes(t)) return [];
  const lineCount = Math.max(0, Number(config.lineCountByTier?.[t]) || 0);
  if (lineCount <= 0) return [];

  const pool = rollablePool(t, config);
  if (pool.length === 0) return [];

  // 盡量不重複屬性；池不夠才允許重複
  const picks = [];
  const shuffled = shuffle(pool);
  for (let i = 0; i < lineCount; i++) {
    const attr = shuffled[i % shuffled.length];
    picks.push(rollAttribute(attr));
  }
  return picks;
}

function rollAttribute(attr) {
  return {
    key: attr.key, label: attr.label, unit: attr.unit || "",
    effectKey: attr.effectKey || null, band: attr.band,
    value: randSkewed(attr.min, attr.max, ENCHANT_VALUE_SKEW, 1),
  };
}

const DROP_LINES = { D: [0, 1], C: [1, 2], B: [1, 3], A: [2, 3], S: [2, 3] };
const BASE_ATTRIBUTES = new Set(["str", "agi", "vit", "int", "dex", "luk"]);
const DROP_WEIGHTS = new Map([["lifesteal", 1], ["critDmg", 1], ["dmgReduce", 2], ["multiHit", 2]]);

function rollDropEnchantments(tier, config) {
  const bounds = DROP_LINES[tier];
  if (!bounds) return [];
  const count = randInt(...bounds);
  const candidates = new Map();
  for (const attr of rollablePool(tier, config)) {
    if (!BASE_ATTRIBUTES.has(attr.key)) candidates.set(attr.key, attr);
  }
  const picks = [];
  while (picks.length < count && candidates.size) {
    let total = 0;
    for (const key of candidates.keys()) total += DROP_WEIGHTS.get(key) ?? 5;
    let ticket = Math.random() * total;
    for (const [key, attr] of candidates) {
      ticket -= DROP_WEIGHTS.get(key) ?? 5;
      if (ticket < 0) {
        picks.push(rollAttribute(attr));
        candidates.delete(key);
        break;
      }
    }
  }
  return picks;
}

/** 把附魔詞條加總成「stat key → 數值」的加成表（給戰鬥/顯示用）。 */
function sumEnchantStats(enchantments) {
  const out = {};
  if (!Array.isArray(enchantments)) return out;
  for (const e of enchantments) {
    if (!e || !e.key) continue;
    out[e.key] = (out[e.key] || 0) + (Number(e.value) || 0);
  }
  return out;
}

/**
 * 把「有 effectKey 的附魔詞條」轉成戰鬥效果實例（餵給效果引擎 applyEffectsToStats）。
 * 基礎屬性(無 effectKey)不在此列——它們另在 calcPlayerStats 直接加進屬性加成。
 * @param {Array} enchantments
 * @returns {Array<{key,params:{value},source}>}
 */
function toEffectInstances(enchantments) {
  const out = [];
  if (!Array.isArray(enchantments)) return out;
  for (const e of enchantments) {
    if (e && e.effectKey) out.push({ key: e.effectKey, params: { value: Number(e.value) || 0 }, source: "enchant" });
  }
  return out;
}

/**
 * 把「整套已裝備」的所有附魔詞條跨件加總成顯示用清單（同 key 合併，保留 label/unit/effectKey）。
 * 屬性類（無 effectKey：力/敏/體/智/技/幸）排前、效果類（有 effectKey：火焰終傷、爆擊…）排後。
 * @param {object} equipment 已 merge 的裝備物件（slot → item）
 * @returns {Array<{key,label,value,unit,isEffect}>}
 */
function summarizeEquippedEnchantments(equipment) {
  const map = new Map();
  const items = equipment && typeof equipment === "object" ? Object.values(equipment) : [];
  for (const item of items) {
    if (!item || !Array.isArray(item.enchantments)) continue;
    for (const e of item.enchantments) {
      if (!e || !e.key) continue;
      const k = String(e.key);
      const cur = map.get(k) || { key: k, label: e.label || k, unit: e.unit || "", effectKey: e.effectKey || null, value: 0 };
      cur.value += Number(e.value) || 0;
      if ((!cur.label || cur.label === k) && e.label) cur.label = e.label;
      if (!cur.unit && e.unit) cur.unit = e.unit;
      if (!cur.effectKey && e.effectKey) cur.effectKey = e.effectKey;
      map.set(k, cur);
    }
  }
  const list = [...map.values()].filter((x) => x.value !== 0);
  list.sort((a, b) => {
    const ae = a.effectKey ? 1 : 0, be = b.effectKey ? 1 : 0;
    if (ae !== be) return ae - be;              // 屬性類在前
    return Math.abs(b.value) - Math.abs(a.value); // 各區內數值大者在前
  });
  // 附魔值為 1 位小數，跨件加總會有浮點長尾(如 21.400000000000002)→ 統一四捨五入到小數點後 1 位
  return list.map((x) => ({ key: x.key, label: x.label, value: Math.round(x.value * 10) / 10, unit: x.unit || "", isEffect: Boolean(x.effectKey) }));
}

module.exports = { rollDropEnchantments, rollEnchantments, rollablePool, sumEnchantStats, toEffectInstances, summarizeEquippedEnchantments, randInt };
