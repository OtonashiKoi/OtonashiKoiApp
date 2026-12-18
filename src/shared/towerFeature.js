"use strict";
// 長期封印；保留程式與紀錄，重新開放必須另行核准並驗收。
const TOWER_SEALED = true;
const TOWER_DISABLED_MESSAGE = "爬塔已封印，暫無開放時間。";
function rejectSealedTower(req, res, next) {
  if (!TOWER_SEALED) return next();
  return res.status(403).json(require("./response").fail("FEATURE_DISABLED", TOWER_DISABLED_MESSAGE));
}
module.exports = { TOWER_SEALED, TOWER_DISABLED_MESSAGE, rejectSealedTower };
