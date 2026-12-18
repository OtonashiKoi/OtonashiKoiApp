"use strict";

const { isStackMergeable } = require("../../shared/inventoryStacking");

function rollDropQuantity(drop, item) {
  if (!isStackMergeable(item?.id)) return 1;
  const max = Number(drop?.maxQuantity);
  if (!Number.isSafeInteger(max) || max < 2) return 1;
  const bounded = Math.min(3, max);
  return 1 + Math.floor(Math.random() * bounded);
}

module.exports = { rollDropQuantity };
