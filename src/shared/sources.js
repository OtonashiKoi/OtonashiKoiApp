// 定義遊戲內金幣、經驗等來源常數與驗證工具
// ------------------------------------------

// 金幣來源類型
const CURRENCY_SOURCES = {
  DISCORD_TEST_REWARD: "discord:test-reward",      // 測試用：Discord 測試獎勵
  ADMIN_MANUAL_GRANT: "admin:manual-grant",         // 管理員手動發放
  ADMIN_MANUAL_DEDUCT: "admin:manual-deduct",       // 管理員手動扣除
  SUMMON_PURCHASE: "summon:purchase",
  SHOP_PURCHASE: "shop:purchase",                   // 金幣商店購買
  ITEM_USE: "item:use",                             // 使用道具效果
  MONSTER_ENTRY_FEE: "monster:entry-fee",           // 放怪區：入場費扣除
  MONSTER_KILL_REWARD: "monster:kill-reward",       // 放怪區：擊殺金幣獎勵
  PK_BATTLE_REWARD: "pk:battle-reward",             // PK 戰鬥獎勵（金幣）
  PK_BET: "pk:bet",                                 // PK 下注扣款
  PK_BET_REFUND: "pk:bet-refund",                   // PK 下注退還
  PK_BET_WIN: "pk:bet-win",                         // PK 下注中獎
  PK_BET_DIVIDEND: "pk:bet-dividend",               // PK 下注熱度勝者分紅
  ITEM_SELL: "item:sell",                            // 玩家販售道具
  AUCTION_PURCHASE: "auction:purchase",              // 交易所購買（買家扣款）
  AUCTION_SALE: "auction:sale",                      // 交易所成交（賣家入帳）
  QUEST_REWARD: "quest:reward",                      // 任務獎勵（金幣）
  JOB_TRANSFER: "job_transfer",                      // 一轉→二轉：變更登記費扣款
  IDLE_REWARD: "idle:reward",                        // 放置掛機：結算金幣獎勵
  DONATION_REWARD: "donation:reward",                // 直播斗內：鑽石獎勵
  ENHANCE: "enhance:cost",                           // 裝備強化：金幣消耗
  TOWER_REWARD: "tower:reward",                      // 組隊爬塔：通關金幣獎勵
  CASINO_BET: "casino:bet",                          // 賭場：下注扣除
  CASINO_BET_REFUND: "casino:bet-refund",            // 賭場：下注退還（鎖盤前撤注）
  CASINO_PAYOUT: "casino:payout",                    // 賭場：結算中獎入帳
  PASS_UNLOCK: "pass:unlock",                        // 通行證：3 鑽開通付費軌
  PASS_REWARD: "pass:reward",                        // 通行證：領取獎勵（金幣/鑽石）
  MAX_LEVEL_EXP_OVERFLOW: "level:exp-overflow",      // 滿等溢出經驗轉金幣（除數見 normalEconomy）
  MERCH_PURCHASE: "merch:purchase"                   // 周邊（實體商品）：鑽石購買扣款
};

// 經驗值來源類型
const EXP_SOURCES = {
  DISCORD_TEST_EXP: "discord:test-exp",             // 測試用：Discord 測試經驗
  ADMIN_MANUAL_GRANT_EXP: "admin:manual-grant-exp", // 管理員手動發放經驗
  ITEM_USE_EXP: "item:use-exp",                     // 使用道具效果
  MONSTER_KILL: "monster:kill",                     // 放怪區：擊殺 EXP 獎勵
  PK_BATTLE_REWARD_EXP: "pk:battle-reward-exp",     // PK 戰鬥獎勵（EXP）
  QUEST_REWARD_EXP: "quest:reward-exp",            // 任務獎勵（經驗）
  IDLE_REWARD_EXP: "idle:reward-exp",               // 放置掛機：結算 EXP 獎勵
  TOWER_REWARD_EXP: "tower:reward-exp"              // 組隊爬塔：通關 EXP 獎勵
};

// 驗證金幣來源是否合法
function isValidCurrencySource(source) {
  return Object.values(CURRENCY_SOURCES).includes(source);
}

// 驗證經驗來源是否合法
function isValidExpSource(source) {
  return Object.values(EXP_SOURCES).includes(source);
}

// 匯出常數與驗證工具
module.exports = {
  CURRENCY_SOURCES,
  EXP_SOURCES,
  isValidCurrencySource,
  isValidExpSource
};
