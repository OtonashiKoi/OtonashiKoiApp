"use strict";
const { isDisabledAnchor, assertAnchorAvailable } = require("./anchorFeature");
const { isDisabledSEquipment, S_DISABLED_MESSAGE } = require("./sEquipmentFeature");
const { retiredItemIds } = require("./bossCompanionWeapons");
function isRetired(item) {
  return retiredItemIds.has(typeof item === "string" ? item : item?.itemId || item?.id || item?.itemLibraryId);
}
function isUnavailableEquipment(item, slot = null) {
  return isRetired(item) || isDisabledAnchor(item) || Boolean(isDisabledSEquipment(item, slot));
}
function assertEquipmentAvailable(item, slot = null) {
  if (isRetired(item)) {
    const { AppError } = require("./errors");
    throw new AppError("FEATURE_DISABLED", "這件裝備已停止供應。", 403);
  }
  assertAnchorAvailable(item);
  if (isDisabledSEquipment(item, slot)) {
    const { AppError } = require("./errors");
    throw new AppError("FEATURE_DISABLED", S_DISABLED_MESSAGE, 403);
  }
}
module.exports = { isUnavailableEquipment, assertEquipmentAvailable };
