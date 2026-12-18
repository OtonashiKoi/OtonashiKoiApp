"use strict";
const christmas = require("./christmasBosses");
const CLOSED_BOSS_KEYS = Object.freeze(["island_turtle"]);
function isBossClosed(bossKey, now = Date.now()) {
  return (christmas.zones.some(zone => zone.bossKey === bossKey) && !christmas.isOpen(now))
    || module.exports.CLOSED_BOSS_KEYS.includes(bossKey)
    || (bossKey === "northwind_hutao" && !require("./hutaoActivity").isOpen(now))
    || (bossKey === "mantou_rabbit" && !require("./rabbitActivity").isOpen(now));
}
module.exports = { CLOSED_BOSS_KEYS, isBossClosed, CLOSED_REASON: "此世界王目前暫停開放。" };
