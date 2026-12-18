"use strict";

const HOLY_BELLS_ID = "title-first-snow-holy-bells";
const decemberBonus = Object.freeze({ luk: 5, expPct: 3, goldPct: 3 });
const noBonus = Object.freeze({ luk: 0, expPct: 0, goldPct: 0 });

function holyBellsBonus(equipment, now = Date.now()) {
  const title = equipment?.title_eq;
  if ((title?.itemId || title?.id) !== HOLY_BELLS_ID) return noBonus;
  const taipeiMonth = new Date(Number(now) + 8 * 3600_000).getUTCMonth();
  return taipeiMonth === 11 ? decemberBonus : noBonus;
}

module.exports = { HOLY_BELLS_ID, holyBellsBonus };
