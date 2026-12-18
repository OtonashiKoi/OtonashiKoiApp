"use strict";

// Clockwise, starting at the green pocket on a European single-zero wheel.
const pockets = "0 32 15 19 4 21 2 25 17 34 6 27 13 36 11 30 8 23 10 5 24 16 33 1 20 14 31 9 22 18 29 7 28 12 35 3 26".split(" ");
const numbers = Array.from({ length: 36 }, (_, i) => i + 1);
const reds = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const rules = new Map();

function add(id, group, label, parts) {
  const returns = new Map();
  let units = 0;
  for (const [covered, chips = 1] of parts) {
    units += chips;
    const multiple = 36 / covered.length;
    for (const number of covered.map(String)) {
      returns.set(number, (returns.get(number) || 0) + multiple * chips);
    }
  }
  rules.set(id, { id, group, label, units, numbers: [...returns.keys()], returns });
}

for (const pocket of pockets) add(pocket, "single", pocket, [[[pocket]]]);
for (const [id, label, predicate] of [
  ["red", "紅", n => reds.has(n)], ["black", "黑", n => !reds.has(n)],
  ["odd", "單", n => n % 2 === 1], ["even", "雙", n => n % 2 === 0],
  ["low", "小 1–18", n => n <= 18], ["high", "大 19–36", n => n > 18],
]) add(id, "outside", label, [[numbers.filter(predicate)]]);
for (let i = 0; i < 3; i++) {
  add("dozen-" + i, "dozen", (i * 12 + 1) + "–" + (i * 12 + 12), [[numbers.slice(i * 12, i * 12 + 12)]]);
  add("column-" + i, "column", "第" + (i + 1) + "列", [[numbers.filter(n => (n - 1) % 3 === i)]]);
}
function inside(group, covered) {
  add(group + "-" + covered.join("-"), group, covered.join("·"), [[covered]]);
}
for (const n of [1,2,3]) inside("split", [0,n]);
inside("street", [0,1,2]);
inside("street", [0,2,3]);
inside("corner", [0,1,2,3]);
for (const n of numbers) {
  if (n % 3 !== 0) inside("split", [n,n+1]);
  if (n <= 33) inside("split", [n,n+3]);
  if (n % 3 !== 0 && n <= 33) inside("corner", [n,n+1,n+3,n+4]);
  if (n % 3 === 1) {
    inside("street", [n,n+1,n+2]);
    if (n <= 31) inside("six", [n,n+1,n+2,n+3,n+4,n+5]);
  }
}
add("voisins", "sector", "零號大區", [[[0,2,3],2],[[25,26,28,29],2],[[4,7]],[[12,15]],[[18,21]],[[19,22]],[[32,35]]]);
add("tiers", "sector", "對側區", [[[5,8]],[[10,11]],[[13,16]],[[23,24]],[[27,30]],[[33,36]]]);
add("orphelins", "sector", "孤兒區", [[[1]],[[6,9]],[[14,17]],[[17,20]],[[31,34]]]);
add("zero-game", "sector", "零號小區", [[[0,3]],[[12,15]],[[32,35]],[[26]]]);
for (const [i, center] of pockets.entries()) {
  const around = [-2,-1,0,1,2].map(step => pockets[(i + step + pockets.length) % pockets.length]);
  add("near-" + center, "near", center + " 號鄰注", around.map(n => [[n]]));
}

const layout = [...rules.values()].map(({ returns, ...option }) => option);
function payoutFor(bets, winner) {
  let payout = 0;
  for (const [id, bet] of Object.entries(bets)) {
    const rule = rules.get(id);
    if (rule) payout += (bet.amount / rule.units) * (rule.returns.get(winner) || 0);
  }
  return payout;
}
module.exports = { pockets, rules, layout, payoutFor };
