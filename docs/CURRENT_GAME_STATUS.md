<!-- GENERATED: CURRENT_GAME_STATUS -->
# 遊戲現況快照 Current Game Status

生成時間：2026-12-11T03:03:49.332Z

> 本檔由程式碼與目前 MongoDB 自動產生，請勿手動修改。執行 `npm run status:update` 更新。功能說明與檔案位置請看 `docs/README.md`、`PROJECT_FEATURES.md`、`docs/SYSTEMS.md`。

## Code Feature Gates

| 項目 | 現況 | 來源 |
| --- | --- | --- |
| Runtime repository | MongoDB-only | src/repositories/createRepositories.js |
| 錨點 | 暫停取得、裝備與效果；永久收藏保留 | src/shared/anchorFeature.js |
| 爬塔 | 暫停 | src/bot/handlers/towerHandlers.js |
| 一轉 | 11 個 | src/shared/jobAdvancement.js |
| 二轉 | 13 條；鎖定 2 條 | src/shared/jobAdvancement.js |
| 區域定義 | 23 個 | src/shared/zones.js |

## Summary

| 項目 | 數量 |
| --- | --- |
| 玩家 | 522 |
| 進度資料 | 522 |
| 怪物 | 114 |
| 怪物狀態文件 | 23 |
| 道具 | 859 |
| 任務 | 116 |
| 職業徽章 | 24 |
| 職業任務 | 25 |
| 世界王設定 | 9 |
| 世界王狀態 | 6 |
| 故事章節 | 4 |
| 故事 NPC | 24 |
| 商店商品 | 35 |

## Zones

| Zone | 名稱 | 最低等級 | 最高等級 | 怪物 | 啟用 | Boss |
| --- | --- | --- | --- | --- | --- | --- |
| beginner | 新手村外的草叢 | 1 | 無上限 | 5 | 5 | 1 |
| normal | 起始的草原 | 1 | 無上限 | 8 | 8 | 2 |
| mid | 陽光草原 | 10 | 無上限 | 12 | 12 | 2 |
| ancient_city | 古城 | 20 | 無上限 | 8 | 8 | 1 |
| mistwood | 霧隱林地 | 30 | 無上限 | 7 | 7 | 1 |
| ancient_city_deep | 古城深處 | 40 | 無上限 | 12 | 12 | 2 |
| metal_mine | 鐵鳴礦城 | 40 | 無上限 | 7 | 7 | 1 |
| metal_throne | 鋼冕王座 | 40 | 無上限 | 1 | 1 | 1 |
| dragon_realm | 龍族之領 | 40 | 無上限 | 10 | 10 | 2 |
| dragon_king_lair | 龍王巢穴 | 40 | 無上限 | 1 | 1 | 1 |
| hellfire | 地獄火焰 | 40 | 無上限 | 11 | 11 | 1 |
| hellfire_depths | 焰獄深處 | 40 | 無上限 | 1 | 1 | 1 |
| snow_mountain | 月照雪山 | 50 | 無上限 | 7 | 7 | 1 |
| elite | 精英區 | 30 | 無上限 | 1 | 1 | 1 |
| nightmare | 噩夢區 | 30 | 無上限 | 0 | 0 | 0 |
| abyss | 深淵區 | 45 | 無上限 | 0 | 0 | 0 |
| mythic | 神話區 | 60 | 無上限 | 0 | 0 | 0 |
| event_1 | 限定活動關卡 | 1 | 無上限 | 7 | 0 | 0 |
| event_boss | 限定活動 世界王 | 40 | 無上限 | 1 | 1 | 1 |
| event_boss_hutao_preview | 北風雀神・胡桃 | 40 | 無上限 | 1 | 1 | 1 |
| event_boss_rabbit_preview | 爆走饅頭兔 | 40 | 無上限 | 1 | 1 | 1 |
| event_boss_christmas_ribbon | 初階・偷禮千金 | 30 | 無上限 | 1 | 1 | 1 |
| event_boss_christmas_midnight | 高階・午夜鈴姬 | 40 | 無上限 | 1 | 1 | 1 |
| 未分區 | 未定義 |  |  | 11 | 0 | 11 |

## World Bosses

| Boss Key | 狀態 | 前置區域 | Boss Zone | 戰鬥分鐘 | 重生分鐘 |
| --- | --- | --- | --- | --- | --- |
| default | 啟用 | ancient_city_deep | elite | 30 | 60 |
| dragon_king | 啟用 | dragon_realm | dragon_king_lair | 30 | 60 |
| hellfang_king | 啟用 | hellfire | hellfire_depths | 30 | 60 |
| island_turtle | 停用 | event_1 | event_boss | 120 | 60 |
| northwind_hutao | 啟用 | event_boss_hutao_preview | event_boss_hutao_preview | 120 | 30 |
| steel_crown | 啟用 | metal_mine | metal_throne | 30 | 60 |
| mantou_rabbit | 啟用 | event_boss_rabbit_preview | event_boss_rabbit_preview | 120 | 30 |
| christmas_ribbon | 啟用 | event_boss_christmas_ribbon | event_boss_christmas_ribbon | 60 | 15 |
| christmas_midnight | 啟用 | event_boss_christmas_midnight | event_boss_christmas_midnight | 60 | 30 |

## Monsters

| Zone | 序號 | 怪物 | 等級 | HP | EXP | 金幣 | 入場費 | Boss | 掉落數 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 未分區 |  | 壁（試煉） | 38 | 3025 | 0 | 0 | 0 | 是 | 0 |
| 未分區 |  | 影七（試煉） | 38 | 9230 | 0 | 0 | 0 | 是 | 0 |
| 未分區 |  | 斷弦（試煉） | 38 | 4800 | 0 | 0 | 0 | 是 | 0 |
| 未分區 |  | 枯棋（試煉） | 38 | 5538 | 0 | 0 | 0 | 是 | 0 |
| 未分區 |  | 灰燼夫人（試煉） | 38 | 6792 | 0 | 0 | 0 | 是 | 0 |
| 未分區 |  | 無傷（試煉） | 38 | 3496 | 0 | 0 | 0 | 是 | 0 |
| 未分區 |  | 白鷺（試煉） | 38 | 5714 | 0 | 0 | 0 | 是 | 0 |
| 未分區 |  | 石鬍子（試煉） | 38 | 4500 | 0 | 0 | 0 | 是 | 0 |
| 未分區 |  | 老千（試煉） | 38 | 4736 | 0 | 0 | 0 | 是 | 0 |
| 未分區 |  | 遠山（試煉） | 38 | 5454 | 0 | 0 | 0 | 是 | 0 |
| 未分區 |  | 鐵砧（試煉） | 38 | 10285 | 0 | 0 | 0 | 是 | 0 |
| ancient_city | 2 | 古城弓手 | 22 | 14440 | 1655 | 408 | 0 | 否 | 16 |
| ancient_city | 3 | 石像鬼 | 27 | 16380 | 2411 | 568 | 0 | 否 | 16 |
| ancient_city | 4 | 古城法師 | 23 | 14380 | 2270 | 411 | 0 | 否 | 17 |
| ancient_city | 5 | 廢墟蠍兵 | 20 | 14980 | 2793 | 426 | 0 | 否 | 14 |
| ancient_city | 7 | 詛咒祭司 | 29 | 7210 | 1329 | 259 | 0 | 否 | 13 |
| ancient_city | 9 | 古城刺客 | 26 | 12530 | 2483 | 382 | 0 | 否 | 17 |
| ancient_city | 10 | 毒霧蜘蛛 | 21 | 12280 | 2685 | 362 | 0 | 否 | 12 |
| ancient_city | 13 | 城堡魔像(B) | 30 | 80700 | 16501 | 7200 | 0 | 是 | 31 |
| ancient_city_deep | 1 | 城牆衛兵 | 42 | 33550 | 12025 | 1458 | 0 | 否 | 14 |
| ancient_city_deep | 6 | 冰封騎士 | 49 | 26520 | 10760 | 1413 | 0 | 否 | 17 |
| ancient_city_deep | 8 | 鐵甲衛將 | 47 | 26620 | 10788 | 1408 | 0 | 否 | 20 |
| ancient_city_deep | 11 | 古城狂戰士 | 45 | 20020 | 8128 | 1001 | 0 | 否 | 19 |
| ancient_city_deep | 12 | 黑焰巫師 | 40 | 30760 | 11585 | 1149 | 0 | 否 | 14 |
| ancient_city_deep | 14 | 古城將軍(B) | 50 | 80680 | 40158 | 8280 | 0 | 是 | 25 |
| ancient_city_deep | 15 | 廢都魔王(B) | 50 | 158380 | 78828 | 9360 | 0 | 是 | 28 |
| ancient_city_deep | 20 | 枯骨劍士 | 45 | 21600 | 8928 | 1048 | 0 | 否 | 19 |
| ancient_city_deep | 21 | 古城遊魂弓手 | 44 | 19750 | 8426 | 925 | 0 | 否 | 23 |
| ancient_city_deep | 22 | 魅影潛襲者 | 42 | 23270 | 9678 | 986 | 0 | 否 | 18 |
| ancient_city_deep | 23 | 鏽蝕巨斧兵 | 47 | 21530 | 8264 | 1082 | 0 | 否 | 13 |
| ancient_city_deep | 24 | 古城咒術師 | 40 | 30440 | 11761 | 1182 | 0 | 否 | 11 |
| beginner | 1 | 小史(小) | 1 | 240 | 51 | 46 | 0 | 否 | 15 |
| beginner | 2 | 野兔 | 1 | 320 | 76 | 59 | 0 | 否 | 12 |
| beginner | 3 | 蘑菇怪 | 2 | 400 | 100 | 97 | 0 | 否 | 12 |
| beginner | 4 | 小史(中) | 3 | 480 | 125 | 124 | 0 | 否 | 13 |
| beginner | 5 | 大野兔(B) | 3 | 676 | 252 | 360 | 0 | 是 | 2 |
| dragon_king_lair | 1 | 古龍王(B) | 60 | 2655000 | 30000 | 60000 | 10000 | 是 | 100 |
| dragon_realm | 1 | 飛龍幼崽 | 40 | 22860 | 9899 | 1122 | 0 | 否 | 18 |
| dragon_realm | 2 | 龍蜥武士 | 41 | 30130 | 12535 | 1397 | 0 | 否 | 17 |
| dragon_realm | 3 | 火翼龍人 | 42 | 21930 | 8954 | 1081 | 0 | 否 | 19 |
| dragon_realm | 4 | 冰鱗龍人 | 43 | 27330 | 10756 | 1280 | 0 | 否 | 20 |
| dragon_realm | 5 | 雷霆飛龍 | 45 | 16420 | 6966 | 925 | 0 | 否 | 23 |
| dragon_realm | 6 | 黑曜龍騎 | 46 | 22550 | 9383 | 1124 | 0 | 否 | 40 |
| dragon_realm | 7 | 黃金幼龍(稀) | 46 | 60000 | 8000 | 9000 | 0 | 是 | 19 |
| dragon_realm | 8 | 暗影龍將 | 48 | 15660 | 7186 | 879 | 0 | 否 | 17 |
| dragon_realm | 9 | 龍翼魔法師 | 49 | 14560 | 7378 | 831 | 0 | 否 | 13 |
| dragon_realm | 10 | 龍王(B) | 50 | 251750 | 123636 | 15000 | 0 | 是 | 44 |
| elite | 1 | 大史王 | 60 | 1770000 | 19500 | 40500 | 5000 | 是 | 73 |
| event_1 | 1 | 貝貝寄居蟹 | 41 | 23000 | 12520 | 351 | 0 | 否 | 9 |
| event_1 | 2 | 溜溜沙蟹 | 41 | 19900 | 12520 | 351 | 0 | 否 | 8 |
| event_1 | 3 | 蝦蝦劍士 | 43 | 24000 | 14460 | 405 | 0 | 否 | 9 |
| event_1 | 4 | 墨墨章魚 | 40 | 20000 | 11550 | 324 | 0 | 否 | 8 |
| event_1 | 5 | 椰椰大蟹 | 44 | 26000 | 15430 | 432 | 0 | 否 | 9 |
| event_1 | 6 | 鼓鼓河豚 | 42 | 21500 | 13490 | 378 | 0 | 否 | 7 |
| event_1 | 7 | 龜龜大將 | 45 | 27000 | 16400 | 459 | 0 | 否 | 9 |
| event_boss | 1 | 島島龜王 | 65 | 4000000 | 900 | 2600 | 3000 | 是 | 31 |
| event_boss_christmas_midnight | 1 | 午夜鈴姬・諾艾菈 | 60 | 4500000 | 2200 | 6500 | 1500 | 是 | 22 |
| event_boss_christmas_ribbon | 1 | 偷禮千金・諾艾菈 | 30 | 1600000 | 2200 | 6500 | 0 | 是 | 2 |
| event_boss_hutao_preview | 1 | 北風雀神・胡桃 | 65 | 4500000 | 3500 | 12000 | 50000 | 是 | 25 |
| event_boss_rabbit_preview | 1 | 爆走饅頭兔 | 60 | 4500000 | 3500 | 12000 | 5000 | 是 | 22 |
| hellfire | 1 | 焰爪幼狼 | 40 | 19910 | 7239 | 990 | 0 | 否 | 12 |
| hellfire | 2 | 灰燼豺 | 42 | 18340 | 6866 | 913 | 0 | 否 | 13 |
| hellfire | 3 | 熔岩犬 | 42 | 18200 | 6966 | 909 | 0 | 否 | 13 |
| hellfire | 4 | 硫火蝙蝠 | 42 | 22180 | 8644 | 1062 | 0 | 否 | 14 |
| hellfire | 5 | 焦炎蜥 | 44 | 18870 | 7338 | 976 | 0 | 否 | 13 |
| hellfire | 6 | 火髓魔蟲 | 45 | 18480 | 7700 | 988 | 0 | 否 | 11 |
| hellfire | 7 | 餘燼骷髏 | 45 | 16530 | 7129 | 893 | 0 | 否 | 8 |
| hellfire | 8 | 炙炎鴉 | 45 | 16490 | 7755 | 891 | 0 | 否 | 9 |
| hellfire | 9 | 岩漿巨蟲 | 47 | 20750 | 9175 | 1096 | 0 | 否 | 9 |
| hellfire | 10 | 烈焰狼 | 49 | 13450 | 7111 | 793 | 0 | 否 | 9 |
| hellfire | 11 | 煉獄烈焰狼王(B) | 50 | 116180 | 56926 | 2400 | 0 | 是 | 19 |
| hellfire_depths | 1 | 地獄狼牙王 | 65 | 4000000 | 30000 | 60000 | 15000 | 是 | 76 |
| metal_mine | 1 | 鐵屑鼠 | 40 | 31020 | 10575 | 1169 | 0 | 否 | 7 |
| metal_mine | 2 | 磁針浮游砲 | 42 | 26630 | 9079 | 1079 | 0 | 否 | 8 |
| metal_mine | 3 | 鎧甲穿山獸 | 44 | 20730 | 7068 | 1101 | 0 | 否 | 7 |
| metal_mine | 4 | 鏽刃斥候 | 46 | 15260 | 5203 | 770 | 0 | 否 | 8 |
| metal_mine | 5 | 齒輪維修工 | 48 | 25250 | 8608 | 1064 | 0 | 否 | 8 |
| metal_mine | 6 | 磁甲重兵 | 49 | 19400 | 6614 | 999 | 0 | 否 | 6 |
| metal_mine | 7 | 礦城監造者(B) | 50 | 120000 | 30000 | 1800 | 0 | 是 | 32 |
| metal_throne | 1 | 鎧冕王・赫鋼 | 65 | 6000000 | 30000 | 50000 | 100000 | 是 | 64 |
| mid | 1 | 甲蟹 | 16 | 6610 | 641 | 263 | 0 | 否 | 18 |
| mid | 2 | 牙牙狼 | 15 | 4030 | 433 | 171 | 0 | 否 | 13 |
| mid | 3 | 巨巨 | 19 | 5530 | 728 | 259 | 0 | 否 | 14 |
| mid | 4 | 黑暗弓手 | 19 | 4450 | 474 | 199 | 0 | 否 | 13 |
| mid | 5 | 米拉桑(B) | 20 | 31750 | 4448 | 3060 | 0 | 是 | 10 |
| mid | 106 | 林地妖靈(樹樹) | 12 | 5000 | 538 | 176 | 0 | 否 | 13 |
| mid | 107 | 森林古樹 | 13 | 6740 | 684 | 235 | 0 | 否 | 13 |
| mid | 108 | 暗夜獵豹 | 10 | 5210 | 579 | 179 | 0 | 否 | 13 |
| mid | 109 | 森林巫師 | 15 | 5110 | 616 | 185 | 0 | 否 | 12 |
| mid | 110 | 森林盜賊 | 13 | 6730 | 694 | 203 | 0 | 否 | 12 |
| mid | 111 | 森林之獸 | 18 | 3920 | 768 | 177 | 0 | 否 | 11 |
| mid | 500 | 中金(稀) | 18 | 35 | 2400 | 2700 | 0 | 是 | 4 |
| mistwood | 1 | 霧光妖靈 | 30 | 10140 | 4216 | 792 | 0 | 否 | 17 |
| mistwood | 2 | 迷霧古樹 | 32 | 12055 | 4813 | 917 | 0 | 否 | 17 |
| mistwood | 3 | 霧影獵豹 | 34 | 7335 | 3619 | 632 | 0 | 否 | 17 |
| mistwood | 4 | 霧林巫師 | 35 | 8845 | 4471 | 733 | 0 | 否 | 16 |
| mistwood | 5 | 迷途掠奪者 | 37 | 8025 | 4044 | 743 | 0 | 否 | 15 |
| mistwood | 6 | 霧林巨獸 | 39 | 8565 | 4814 | 798 | 0 | 否 | 16 |
| mistwood | 7 | 霧隱守護者(B) | 40 | 93850 | 24872 | 1200 | 0 | 是 | 17 |
| normal | 1 | 小史 | 4 | 330 | 52 | 56 | 0 | 否 | 11 |
| normal | 2 | 哥布 | 6 | 463 | 84 | 63 | 0 | 否 | 13 |
| normal | 3 | 小狼 | 6 | 395 | 74 | 59 | 0 | 否 | 12 |
| normal | 4 | 石頭 | 7 | 750 | 136 | 111 | 0 | 否 | 11 |
| normal | 5 | 大史(B) | 10 | 2730 | 628 | 648 | 0 | 是 | 3 |
| normal | 6 | 小金(稀) | 8 | 796 | 650 | 648 | 0 | 是 | 12 |
| normal | 100 | 青草地精 | 7 | 395 | 156 | 63 | 0 | 否 | 12 |
| normal | 101 | 綠野狼 | 9 | 520 | 189 | 80 | 0 | 否 | 11 |
| snow_mountain | 1 | 月角雪兔 | 55 | 60000 | 10500 | 1150 | 0 | 否 | 7 |
| snow_mountain | 2 | 霜翼月梟 | 56 | 64000 | 11000 | 1200 | 0 | 否 | 7 |
| snow_mountain | 3 | 冰牙山豬 | 57 | 79000 | 12500 | 1350 | 0 | 否 | 7 |
| snow_mountain | 4 | 銀尾月狐 | 58 | 67000 | 12000 | 1280 | 0 | 否 | 7 |
| snow_mountain | 5 | 踏霜雪豹 | 58 | 70000 | 12400 | 1320 | 0 | 否 | 7 |
| snow_mountain | 6 | 月晶石像 | 59 | 90000 | 14000 | 1470 | 0 | 否 | 7 |
| snow_mountain | 7 | 望月冠鹿(B) | 60 | 480000 | 56000 | 3600 | 0 | 是 | 7 |

## Items Summary

| 分類 | 數量 |
| --- | --- |
| collectible | 11 |
| consumable | 50 |
| equipment | 739 |
| job_badge | 24 |
| material | 20 |
| pet_egg | 15 |

| 階級 | 數量 |
| --- | --- |
| A | 319 |
| B | 89 |
| C | 84 |
| D | 71 |
| S | 177 |
| 無階級 | 119 |

| 槽位 | 數量 |
| --- | --- |
| accessory_l | 57 |
| accessory_r | 57 |
| anchor | 9 |
| armor | 37 |
| garment | 35 |
| head_low | 34 |
| head_mid | 35 |
| head_top | 37 |
| job_eq | 24 |
| shield | 34 |
| shoes | 37 |
| special | 110 |
| title_eq | 24 |
| weapon | 233 |
| 無槽位 | 96 |

## Items

| ID | 名稱 | 類型 | 階級 | 槽位 | 武器類型 | 屬性 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 385b6181-dd7d-4333-8d1d-0facb0d314b0 | 【圖片】初雪聽鈴-收藏用 | collectible |  |  |  |  | none |
| 77ca1ef2-7c49-4fec-808d-2d17831d5d81 | 【圖片】夏日時光-收藏用 | collectible |  |  |  |  | none |
| e028cbad-4316-4961-9eaa-faa7771b444f | 【圖片】楓紅漸漸-收藏用 | collectible |  |  |  |  | none |
| 1aebca81-70f9-463d-85fa-215f2e62a1d3 | 【圖片】記憶錨點-收藏用 | collectible |  |  |  |  | none |
| b7f5ef58-79d3-41ef-b9d2-c726da22417b | 【圖片】音無 哭哭 錢錢飛走了 | collectible |  |  |  |  | none |
| 50110bc1-9403-4ac2-a69f-27d8162d1a9e | 【圖片】音無2025年11月11日 | collectible |  |  |  |  | none |
| c5db63c0-79f2-452a-a076-78f09093a65c | 【圖片】音無2025年1月新年會限圖 | collectible |  |  |  |  | none |
| 9d3c7998-6b65-4d5a-81d5-4c34a8dc744e | 【圖片】音無2025年情人節會限圖 | collectible |  |  |  |  | none |
| 9b8ef677-eda3-42bc-82d7-63c202b49cd2 | 【圖片】音無樂園限定CB圖 | collectible |  |  |  |  | none |
| a0b83358-572b-45c0-997b-3fa93dff7a32 | 【圖片】龍族紀元-收藏用 | collectible |  |  |  |  | none |
| christmas-midnight-postcard | 午夜的聖誕明信片 | collectible |  |  |  |  | none |
| chest-a-weapon-select | A階武器抽選箱 | consumable |  |  |  |  | open_random_weapon |
| 4a3b928f-c86a-4f3e-b1be-8ca2828072ae | 【鯉市長】的每月俸祿 | consumable |  |  |  |  | grant_diamond |
| 9d3f8e8a-3de6-40c4-a2a5-06793e83c7d5 | 【鯉民】的每月俸祿 | consumable |  |  |  |  | grant_diamond |
| 14ee61e8-e9f0-44e4-9a32-f8dd0060cbe2 | 【鯉長】的每月俸祿 | consumable |  |  |  |  | grant_diamond |
| chest-christmas-ribbon | 偷禮貢獻寶箱 | consumable |  |  |  |  | open_world_boss_chest |
| chest-northwind-hutao | 北風雀神寶箱 | consumable |  |  |  |  | open_world_boss_chest |
| chest-christmas-midnight | 午夜貢獻寶箱 | consumable |  |  |  |  | open_world_boss_chest |
| chest-dragon-king | 古龍王寶箱 | consumable |  |  |  |  | open_world_boss_chest |
| 97fbd546-e207-4130-b130-2fadd799703a | 回復藥水（中） | consumable |  |  |  |  | tower_heal_flat |
| 3eb1d302-3d04-40a5-8335-1f9ed844dc27 | 回復藥水（大） | consumable |  |  |  |  | tower_heal_pct |
| f56aefd0-faa8-45b5-8451-fbbae5810c74 | 回復藥水（小） | consumable |  |  |  |  | tower_heal_flat |
| element-stone-earth | 土屬性石 | consumable |  |  |  |  | none |
| chest-hellfang-king | 地獄狼牙王寶箱 | consumable |  |  |  |  | open_world_boss_chest |
| chest-daishi-king | 大史王寶箱 | consumable |  |  |  |  | open_world_boss_chest |
| 87b281be-b175-40a0-8044-0accc88a0ee0 | 屬性重製藥水 | consumable |  |  |  |  | reroll_attributes |
| chest-island-turtle | 島島寶箱 | consumable |  |  |  |  | open_world_boss_chest |
| c4794326-ced1-4efe-983d-17c14ee2f2f8 | 復活藥水（大） | consumable |  |  |  |  | tower_revive_pct |
| 12bfb110-6489-4784-8537-f3f496759f8f | 復活藥水（小） | consumable |  |  |  |  | tower_revive_pct |
| summon-ticket-gold-starter-ten | 新手卡包十連券 | consumable |  |  |  |  | none |
| summon-ticket-gold-starter-single | 新手卡包單抽券 | consumable |  |  |  |  | none |
| element-stone-sun | 日屬性石 | consumable |  |  |  |  | none |
| element-stone-moon | 月屬性石 | consumable |  |  |  |  | none |
| element-stone-wood | 木屬性石 | consumable |  |  |  |  | none |
| summon-ticket-diamond-companions-five | 樂園星願券・五抽 | consumable |  |  |  |  | none |
| summon-ticket-diamond-companions-ten | 樂園星願券・十抽 | consumable |  |  |  |  | none |
| element-stone-water | 水屬性石 | consumable |  |  |  |  | none |
| element-stone-fire | 火屬性石 | consumable |  |  |  |  | none |
| christmas-holy-night-cocoa | 聖夜熱可可 | consumable |  |  |  |  | christmas_cocoa |
| christmas-sealed-gift | 聖誕禮物箱 | consumable |  |  |  |  | open_christmas_gift |
| ticket-bag-expand | 背包擴充券（消耗品·本季+20格） | consumable |  |  |  |  | add_backpack_slots |
| chest-anchor-pack | 記憶錨定卡包 | consumable |  |  |  |  | open_anchor_pack |
| element-stone-metal | 金屬性石 | consumable |  |  |  |  | none |
| summon-ticket-gold-companions-ten | 金幣夥伴十連券 | consumable |  |  |  |  | none |
| summon-ticket-gold-companions-single | 金幣夥伴單抽券 | consumable |  |  |  |  | none |
| summon-ticket-gold-pets-ten | 金幣寵物十連券 | consumable |  |  |  |  | none |
| summon-ticket-gold-pets-single | 金幣寵物單抽券 | consumable |  |  |  |  | none |
| 71aaa3a2-abb9-4b01-b024-16e553b08840 | 金幣袋子(中) | consumable |  |  |  |  | grant_gold |
| 1854a2b1-a569-4604-802d-9171f480a9ae | 金幣袋子(大) | consumable |  |  |  |  | grant_gold |
| 63ca559b-ca12-4835-a48d-2150e366f60e | 金幣袋子(小) | consumable |  |  |  |  | grant_gold |
| chest-steel-crown | 鎧冕王寶箱 | consumable |  |  |  |  | open_world_boss_chest |
| enchant_reroll_potion | 附魔重骰藥水 | consumable |  |  |  |  | reroll_enchant |
| battle-banner | 陣旗 | consumable |  |  |  |  | none |
| chest-mantou-rabbit | 鬱兔蒸籠寶箱 | consumable |  |  |  |  | open_world_boss_chest |
| chest-party-tower-a-choice | A級武器自選箱 | consumable | A |  |  |  | open_weapon_choice |
| a6ae293d-52fc-4af5-8770-891ddf842e35 | A階寶石 | consumable | A |  |  |  | none |
| 8fdfa7d9-f0fa-4e6a-a291-703b1e354072 | B階寶石 | consumable | B |  |  |  | none |
| 556db9e1-b084-4b22-bab5-a66c2b586184 | C階寶石 | consumable | C |  |  |  | grant_gold |
| 72fde92d-e33f-42fb-8d86-2e811d03f84d | D階寶石 | consumable | D |  |  |  | grant_gold |
| chest-party-tower-s-choice | S級武器自選箱 | consumable | S |  |  |  | open_weapon_choice |
| gem-s-tier | S階寶石 | consumable | S |  |  |  | none |
| title-2026-pk-throne-first-seat | PK王座・第一席 | equipment |  | title_eq |  | STR+2 VIT+2 LUK+2 | none |
| title-2026-pk-throne-third-string | PK王座・第三弦 | equipment |  | title_eq |  | VIT+1 DEX+2 LUK+2 | none |
| title-2026-pk-throne-second-blade | PK王座・第二刃 | equipment |  | title_eq |  | STR+2 VIT+1 LUK+2 | none |
| title-2026-first-gen-climber | 初代攀登者 | equipment |  | title_eq |  | LUK+3 | none |
| title-autumn-202610-traveler | 初楓旅人 | equipment |  | title_eq |  |  | none |
| title-first-snow-stargazer | 初雪引星人 | equipment |  | title_eq |  |  | none |
| title-party-tower-together-v1 | 同心登塔 | equipment |  | title_eq |  |  | none |
| title-summer-four-kings | 夏季四天王 | equipment |  | title_eq |  |  | none |
| 0aa0f96b-2ada-482f-87b7-55ffedc0bc36 | 大史王的黏液球 | equipment |  | title_eq |  |  | none |
| title-autumn-202610-companions | 楓林常客 | equipment |  | title_eq |  |  | none |
| title-autumn-202610-maple | 楓紅漸漸 | equipment |  | title_eq |  |  | none |
| title-autumn-202610-veteran | 楓紅百戰 | equipment |  | title_eq |  |  | none |
| 65833876-d13e-4ca8-ac26-4eeb170726fc | 樂園CCB2勇者 | equipment |  | title_eq |  | LUK+3 | none |
| e290d286-bd45-4a32-b848-d52184fc88a0 | 樂園CCB勇者 | equipment |  | title_eq |  | LUK+3 | none |
| dc067571-4f8f-49af-b0c1-50f32c6941ab | 樂園最終CB勇者 | equipment |  | title_eq |  | LUK+3 | none |
| b4f8c3f3-39f2-4c5e-9c30-61812156a936 | 狼王的磨牙棒 | equipment |  | title_eq |  |  | none |
| title-autumn-202610-summit | 秋境歷練 | equipment |  | title_eq |  |  | none |
| title-autumn-202610-attendance | 秋日常在 | equipment |  | title_eq |  |  | none |
| title-autumn-202610-forge | 紅葉煉成 | equipment |  | title_eq |  |  | none |
| title-first-snow-holy-bells | 聖夜聽鈴人 | equipment |  | title_eq |  |  | none |
| title-memory-collector | 記憶收藏家 | equipment |  | title_eq |  | INT+5 LUK+3 | none |
| title-carddex-master | 記憶錨定・圖鑑大師 | equipment |  | title_eq |  | STR+3 AGI+3 VIT+3 INT+3 DEX+3 LUK+3 | none |
| title-pet-master | 馴獸大師 | equipment |  | title_eq |  | DEX+5 LUK+5 | none |
| f5d8903b-5d19-46d7-a1f5-3af1672ee833 | 龍王的零嘴們 | equipment |  | title_eq |  |  | none |
| christmas-accessory_l | 冬青花戒 | equipment | A | accessory_l |  | AGI+2 INT+2 DEX+2 LUK+1 | none |
| d03a42d6-a2cb-446b-be0c-135f28375136 | 吸血左之戒 | equipment | A | accessory_l |  | AGI+1 VIT+1 LUK+3 | none |
| 08f14a4f-c534-4289-8632-0313570f8a9a | 守護左之戒 | equipment | A | accessory_l |  | STR+1 VIT+3 DEX+1 | none |
| 4d45bc35-4ee0-497b-b030-21c83a4a3a3c | 戰意左之戒 | equipment | A | accessory_l |  | AGI+1 DEX+3 LUK+1 | none |
| 057bd3b6-ab04-4449-b4e8-717bc855b7a1 | 救護左之戒 | equipment | A | accessory_l |  | VIT+1 INT+3 DEX+1 | none |
| f579720d-08da-446b-b86b-48020a4ccdd2 | 智紋金戒指(左) | equipment | A | accessory_l |  | INT+5 LUK+2 | none |
| fire-a-arm-accessory_l | 焰紋戒指(左) | equipment | A | accessory_l |  | STR+3 LUK+2 | none |
| ea424726-9958-44dd-8a71-8fa8db571200 | 狂血左之戒 | equipment | A | accessory_l |  | AGI+1 VIT+1 LUK+3 | none |
| ca025e02-370d-4a8f-b56f-f230da30966b | 獵手左之戒 | equipment | A | accessory_l |  | AGI+1 VIT+1 LUK+3 | none |
| 8a5db376-20fa-495f-a075-109aea276490 | 疾風左之戒 | equipment | A | accessory_l |  | AGI+3 VIT+1 DEX+1 | none |
| metal-a-p-accessory_l | 磁鋼守戒(左) | equipment | A | accessory_l |  | AGI+3 VIT+3 LUK+3 | none |
| metal-a-m-accessory_l | 磁鋼核戒(左) | equipment | A | accessory_l |  | INT+5 LUK+2 | none |
| mithril-arm-accessory_l | 秘銀戒指(左) | equipment | A | accessory_l |  | STR+3 LUK+2 | none |
| ab7ae63e-f2c9-4d1d-9418-f332f80033ab | 迅紋金戒指(左) | equipment | A | accessory_l |  | DEX+5 LUK+2 | none |
| hutao-set-ring-left | 連莊・東南風戒 | equipment | A | accessory_l |  | AGI+2 INT+2 DEX+2 LUK+1 | none |
| e24a419d-dec7-4e9b-8438-8e9519f53c0e | 重擊左之戒 | equipment | A | accessory_l |  | STR+3 VIT+1 LUK+1 | none |
| 82c89915-2b11-49bf-8557-e7cd544a86fd | 金戒指(左) | equipment | A | accessory_l |  | AGI+3 VIT+3 LUK+3 | none |
| f1a34a79-223f-440e-b6ec-ca17aa49b224 | 鏡映左之戒 | equipment | A | accessory_l |  | VIT+1 INT+3 DEX+1 | none |
| 46514870-8bb0-4cf1-a3a4-b13fe158eb29 | 鬥紋金戒指(左) | equipment | A | accessory_l |  | STR+5 LUK+2 | none |
| rabbit-set-accessory_l | 鬱兔・月餅左戒 | equipment | A | accessory_l |  | AGI+2 INT+2 DEX+2 LUK+1 | none |
| dragonscale-arm-accessory_l | 龍紋戒指(左) | equipment | A | accessory_l |  | STR+3 LUK+2 | none |
| e95e37ac-96a5-41ea-9a85-0d63bd8bdcaf | 吸血右之戒 | equipment | A | accessory_r |  | AGI+1 VIT+1 LUK+3 | none |
| hutao-set-ring-right | 和了・西北風戒 | equipment | A | accessory_r |  | STR+2 AGI+2 DEX+1 LUK+2 | none |
| dd770ac0-6b4d-4654-9bad-86ee2d917199 | 守護右之戒 | equipment | A | accessory_r |  | STR+1 VIT+3 DEX+1 | none |
| 41271fb1-8160-43ee-8f8a-68c45e2b0e35 | 戰意右之戒 | equipment | A | accessory_r |  | AGI+1 DEX+3 LUK+1 | none |
| 9e2f286c-1ed6-42bb-bda8-c685c7e8970a | 救護右之戒 | equipment | A | accessory_r |  | VIT+1 INT+3 DEX+1 | none |
| 6979ee0e-f7c2-4b11-805e-0d2fd05fb40f | 智紋金戒指(右) | equipment | A | accessory_r |  | INT+5 LUK+2 | none |
| fire-a-arm-accessory_r | 焰紋戒指(右) | equipment | A | accessory_r |  | STR+3 VIT+2 | none |
| e4d353b5-33ca-4d26-bfdb-d7e5eeb85e57 | 狂血右之戒 | equipment | A | accessory_r |  | AGI+1 VIT+1 LUK+3 | none |
| cc468629-2d79-4077-8b1e-5615cfaaea77 | 獵手右之戒 | equipment | A | accessory_r |  | AGI+1 VIT+1 LUK+3 | none |
| 5b5414e3-6059-4080-b6b2-dcc8d20a2330 | 疾風右之戒 | equipment | A | accessory_r |  | AGI+3 VIT+1 DEX+1 | none |
| metal-a-m-accessory_r | 磁鋼磁戒(右) | equipment | A | accessory_r |  | INT+5 LUK+2 | none |
| metal-a-p-accessory_r | 磁鋼鋒戒(右) | equipment | A | accessory_r |  | AGI+3 VIT+3 LUK+3 | none |
| mithril-arm-accessory_r | 秘銀戒指(右) | equipment | A | accessory_r |  | STR+3 VIT+2 | none |
| c46e57fe-2636-436c-9e5b-ffca8ee9f9b3 | 迅紋金戒指(右) | equipment | A | accessory_r |  | STR+2 DEX+5 | none |
| 85946efa-f325-4fd4-b60f-1df267bc8967 | 重擊右之戒 | equipment | A | accessory_r |  | STR+3 VIT+1 LUK+1 | none |
| 6041efc9-f493-4e7d-9d78-df8aaa3763a9 | 金戒指(右) | equipment | A | accessory_r |  | AGI+3 VIT+3 LUK+3 | none |
| christmas-accessory_r | 銀鈴尾戒 | equipment | A | accessory_r |  | STR+2 AGI+2 DEX+1 LUK+2 | none |
| e843b12f-e9fb-47c4-b5a8-c3e1fc1d84cc | 鏡映右之戒 | equipment | A | accessory_r |  | VIT+1 INT+3 DEX+1 | none |
| 7be81010-a486-4c77-b912-7e811e94b9d7 | 鬥紋金戒指(右) | equipment | A | accessory_r |  | STR+5 LUK+2 | none |
| rabbit-set-accessory_r | 鬱兔・饅月右戒 | equipment | A | accessory_r |  | STR+2 AGI+2 DEX+1 LUK+2 | none |
| dragonscale-arm-accessory_r | 龍紋戒指(右) | equipment | A | accessory_r |  | STR+3 VIT+2 | none |
| hutao-set-armor | 北風・雀神羽衣 | equipment | A | armor |  | STR+3 AGI+3 VIT+5 INT+2 DEX+2 | none |
| snow-a-robe | 夜雪法袍 | equipment | A | armor |  | VIT+3 INT+12 | none |
| snow-a-plate | 層冰重鎧 | equipment | A | armor |  | STR+4 VIT+9 DEX+2 | none |
| 0d9d737a-15af-4a3f-a62b-2417c44b41b2 | 智紋鋼鐵袍 | equipment | A | armor |  | VIT+5 INT+9 DEX+1 | none |
| hellfire-mag-armor | 焰紋法袍 | equipment | A | armor |  | INT+11 LUK+4 | none |
| fire-a-arm-armor | 焰鱗甲 | equipment | A | armor |  | STR+4 VIT+9 DEX+2 | none |
| metal-a-m-armor | 磁鋼法袍 | equipment | A | armor |  | VIT+5 INT+9 DEX+1 | none |
| metal-a-p-armor | 磁鋼重甲 | equipment | A | armor |  | STR+4 VIT+9 DEX+2 | none |
| mithril-mag-armor | 秘銀法袍 | equipment | A | armor |  | VIT+3 INT+12 | none |
| mithril-arm-armor | 秘銀鎧 | equipment | A | armor |  | STR+4 VIT+9 DEX+2 | none |
| christmas-armor | 緋紅禮服 | equipment | A | armor |  | STR+3 AGI+3 VIT+5 INT+2 DEX+2 | none |
| 0cfdadac-6b8c-4f92-9621-cbc5b6e7281d | 迅紋鋼鐵甲 | equipment | A | armor |  | AGI+1 VIT+9 DEX+5 | none |
| steel-mag-armor | 鋼鐵法袍 | equipment | A | armor |  | VIT+5 INT+10 | none |
| a192dd6c-8de2-4421-a8b3-04e0d60c5041 | 鋼鐵甲 | equipment | A | armor |  | STR+4 VIT+9 DEX+2 | none |
| 121cbe5e-5adf-4600-93bb-cb5cf68bd5e7 | 鬥紋鋼鐵甲 | equipment | A | armor |  | STR+4 VIT+9 LUK+2 | none |
| rabbit-set-armor | 鬱兔・軟雲衣 | equipment | A | armor |  | STR+3 AGI+3 VIT+5 INT+2 DEX+2 | none |
| dragonscale-mag-armor | 龍紋法袍 | equipment | A | armor |  | AGI+3 INT+12 | none |
| dragonscale-arm-armor | 龍鱗鎧 | equipment | A | armor |  | STR+4 VIT+9 DEX+2 | none |
| beach-armor | 龜甲重鎧 | equipment | A | armor |  | STR+3 AGI+2 VIT+10 | none |
| christmas-clock-cape | 午夜鐘紋披風 | equipment | A | garment |  | AGI+4 VIT+3 INT+2 DEX+2 LUK+1 | none |
| hutao-set-garment | 四喜・巡風披帛 | equipment | A | garment |  | AGI+4 VIT+3 INT+2 DEX+2 LUK+1 | none |
| 40116efc-f44e-48cd-ab0f-56f63ff838c9 | 智紋鋼鐵披風 | equipment | A | garment |  | VIT+7 INT+5 | none |
| beach-garment | 海藻披風 | equipment | A | garment |  | AGI+2 VIT+8 DEX+2 | none |
| hellfire-mag-garment | 焰紋法披風 | equipment | A | garment |  | INT+8 LUK+4 | none |
| fire-a-arm-garment | 焰鱗披風 | equipment | A | garment |  | AGI+1 VIT+11 | none |
| metal-a-m-garment | 磁鋼法披 | equipment | A | garment |  | VIT+7 INT+5 | none |
| metal-a-p-garment | 磁鋼肩披 | equipment | A | garment |  | AGI+1 VIT+11 | none |
| mithril-arm-garment | 秘銀披風 | equipment | A | garment |  | AGI+1 VIT+11 | none |
| mithril-mag-garment | 秘銀法披風 | equipment | A | garment |  | AGI+4 INT+8 | none |
| 457fd983-b4f1-48c3-bca4-963bebe1fbb2 | 迅紋鋼鐵披肩 | equipment | A | garment |  | VIT+7 DEX+5 | none |
| 4359a991-d4ee-4783-b6f3-4aed0d9a1fc5 | 鋼鐵披風 | equipment | A | garment |  | AGI+1 VIT+11 | none |
| steel-mag-garment | 鋼鐵法披風 | equipment | A | garment |  | VIT+3 INT+9 | none |
| bd515bca-77d7-4c6b-a5bc-54fd66ab61d5 | 鬥紋鋼鐵披肩 | equipment | A | garment |  | STR+5 VIT+7 | none |
| rabbit-set-garment | 鬱兔・蒸氣披肩 | equipment | A | garment |  | AGI+4 VIT+3 INT+2 DEX+2 LUK+1 | none |
| dragonscale-mag-garment | 龍紋法披風 | equipment | A | garment |  | AGI+3 INT+9 | none |
| dragonscale-arm-garment | 龍翼披風 | equipment | A | garment |  | AGI+1 VIT+11 | none |
| c1345f1a-8b68-4ec5-9f14-1b7d4cb39837 | 智紋鋼鐵口飾 | equipment | A | head_low |  | VIT+7 INT+4 LUK+3 | none |
| hellfire-mag-head_low | 焰紋法護面 | equipment | A | head_low |  | INT+8 LUK+3 | none |
| fire-a-arm-head_low | 焰鱗口罩 | equipment | A | head_low |  | STR+2 VIT+9 | none |
| metal-a-m-head_low | 磁鋼口飾 | equipment | A | head_low |  | VIT+7 INT+4 LUK+3 | none |
| metal-a-p-head_low | 磁鋼面甲 | equipment | A | head_low |  | STR+2 VIT+9 | none |
| mithril-mag-head_low | 秘銀法護面 | equipment | A | head_low |  | VIT+5 INT+6 | none |
| mithril-arm-head_low | 秘銀護面 | equipment | A | head_low |  | STR+2 VIT+9 | none |
| hutao-set-head-low | 西風・白牌面紗 | equipment | A | head_low |  | AGI+3 VIT+2 DEX+3 LUK+3 | none |
| 9c7b7e3f-bd2e-4056-9b38-4c3dd235670b | 迅紋鋼鐵面罩 | equipment | A | head_low |  | VIT+7 DEX+4 LUK+3 | none |
| 5c72b89a-f20c-4df1-b1ce-f6fb7d011eaf | 鋼鐵口罩 | equipment | A | head_low |  | STR+2 VIT+9 | none |
| steel-mag-head_low | 鋼鐵法護面 | equipment | A | head_low |  | VIT+4 INT+7 | none |
| christmas-head_low | 雪絨領結 | equipment | A | head_low |  | AGI+3 VIT+2 DEX+3 LUK+3 | none |
| 6ef4eed9-d62f-4f3b-af22-9ca7488504e0 | 鬥紋鋼鐵面甲 | equipment | A | head_low |  | STR+4 VIT+7 LUK+3 | none |
| rabbit-set-head_low | 鬱兔・饅香面紗 | equipment | A | head_low |  | AGI+3 VIT+2 DEX+3 LUK+3 | none |
| dragonscale-mag-head_low | 龍紋法護面 | equipment | A | head_low |  | AGI+4 INT+7 | none |
| dragonscale-arm-head_low | 龍頷護面 | equipment | A | head_low |  | STR+2 VIT+9 | none |
| hutao-set-head-mid | 南風・鳳目翠鏡 | equipment | A | head_mid |  | AGI+4 VIT+2 DEX+5 LUK+1 | none |
| christmas-head_mid | 報時單片鏡 | equipment | A | head_mid |  | AGI+4 VIT+2 DEX+5 LUK+1 | none |
| 195d08bf-fd36-431f-88b7-4a3dbdceac0a | 智紋鋼鐵鏡片 | equipment | A | head_mid |  | VIT+5 INT+5 DEX+3 | none |
| hellfire-mag-head_mid | 焰紋法護目 | equipment | A | head_mid |  | INT+9 LUK+3 | none |
| fire-a-arm-head_mid | 焰鱗護目 | equipment | A | head_mid |  | STR+3 VIT+9 | none |
| metal-a-m-head_mid | 磁鋼晶鏡 | equipment | A | head_mid |  | VIT+5 INT+5 DEX+3 | none |
| metal-a-p-head_mid | 磁鋼護目 | equipment | A | head_mid |  | STR+3 VIT+10 | none |
| mithril-mag-head_mid | 秘銀法護目 | equipment | A | head_mid |  | INT+7 DEX+5 | none |
| mithril-arm-head_mid | 秘銀護目 | equipment | A | head_mid |  | STR+3 VIT+9 | none |
| 083da513-8b25-4b33-8932-7405ca9489fa | 迅紋鋼鐵護目 | equipment | A | head_mid |  | VIT+5 DEX+8 | none |
| steel-mag-head_mid | 鋼鐵法護目 | equipment | A | head_mid |  | VIT+4 INT+8 | none |
| cef73b6e-e86c-4c82-8df7-6831fc03cd11 | 鋼鐵護目鏡 | equipment | A | head_mid |  | STR+3 VIT+10 | none |
| snow-a-visor | 雪線晶鏡 | equipment | A | head_mid |  | STR+3 VIT+9 | none |
| 22e3c6e5-fdee-45b7-a9ac-a362d8b2b3ae | 鬥紋鋼鐵護目 | equipment | A | head_mid |  | STR+3 VIT+5 DEX+5 | none |
| rabbit-set-head_mid | 鬱兔・厚框閱讀鏡 | equipment | A | head_mid |  | AGI+4 VIT+2 DEX+5 LUK+1 | none |
| dragonscale-arm-head_mid | 龍瞳護目 | equipment | A | head_mid |  | STR+3 VIT+9 | none |
| dragonscale-mag-head_mid | 龍紋法護目 | equipment | A | head_mid |  | INT+8 DEX+4 | none |
| 0139abbe-ea30-4213-9b5a-781b6136ac79 | 智紋鋼鐵帽 | equipment | A | head_top |  | VIT+5 INT+8 | none |
| hutao-set-head-top | 東風・青羽雀冠 | equipment | A | head_top |  | AGI+5 VIT+2 DEX+4 LUK+2 | none |
| hellfire-mag-head_top | 焰紋法冠 | equipment | A | head_top |  | INT+10 LUK+3 | none |
| fire-a-arm-head_top | 焰鱗盔 | equipment | A | head_top |  | STR+3 VIT+8 DEX+2 | none |
| metal-a-p-head_top | 磁鋼戰盔 | equipment | A | head_top |  | STR+3 VIT+8 DEX+2 | none |
| metal-a-m-head_top | 磁鋼法冠 | equipment | A | head_top |  | VIT+5 INT+8 | none |
| mithril-mag-head_top | 秘銀法冠 | equipment | A | head_top |  | INT+9 DEX+4 | none |
| mithril-arm-head_top | 秘銀盔 | equipment | A | head_top |  | STR+3 VIT+8 DEX+2 | none |
| christmas-rose-crown | 薔薇小王冠 | equipment | A | head_top |  | AGI+5 VIT+2 DEX+4 LUK+2 | none |
| snow-a-hood | 藏雪兜帽 | equipment | A | head_top |  | STR+3 VIT+8 DEX+2 | none |
| af331293-1ade-4da8-a53b-dc0bcdbcf645 | 迅紋鋼鐵帽 | equipment | A | head_top |  | VIT+5 DEX+8 | none |
| snow-a-crown | 銀弧月冠 | equipment | A | head_top |  | INT+9 DEX+4 | none |
| 371b770c-e03a-4eaf-b028-d9a5989bc3e5 | 鋼鐵帽 | equipment | A | head_top |  | STR+3 VIT+8 DEX+2 | none |
| steel-mag-head_top | 鋼鐵法冠 | equipment | A | head_top |  | VIT+3 INT+10 | none |
| 9d3a61d5-4e98-4ab1-ac47-42f049b6d54a | 鬥紋鋼鐵盔 | equipment | A | head_top |  | STR+8 VIT+5 | none |
| rabbit-set-head_top | 鬱兔・兔耳饅頭冠 | equipment | A | head_top |  | AGI+5 VIT+2 DEX+4 LUK+2 | none |
| dragonscale-mag-head_top | 龍紋法冠 | equipment | A | head_top |  | AGI+3 INT+10 | none |
| dragonscale-arm-head_top | 龍首盔 | equipment | A | head_top |  | STR+3 VIT+8 DEX+2 | none |
| beach-shield | 潮鳴貝殼盾 | equipment | A | shield |  | AGI+2 VIT+10 LUK+2 | none |
| fire-a-offhand-dagger | 焰刃短匕(副手) | equipment | A | shield | offhand_dagger | AGI+9 LUK+3 | none |
| fire-mag-offhand | 焰紋法典 | equipment | A | shield |  | AGI+4 INT+3 LUK+6 | none |
| fire-a-arm-shield | 焰鱗盾 | equipment | A | shield |  | STR+4 VIT+8 DEX+2 | none |
| snow-a-shield | 白鹿紋盾 | equipment | A | shield |  | STR+4 VIT+8 DEX+2 | none |
| metal-a-offhand_dagger | 磁鋼副刃 | equipment | A | shield | offhand_dagger | AGI+9 LUK+3 | none |
| metal-a-shield | 磁鋼壁盾 | equipment | A | shield |  | STR+4 VIT+8 DEX+2 | none |
| metal-a-book | 磁鋼術典 | equipment | A | shield |  | INT+3 DEX+6 LUK+4 | none |
| mithril-mag-offhand | 秘銀法典 | equipment | A | shield |  | INT+3 DEX+6 LUK+4 | none |
| 585ad0b3-2c75-462a-ade6-882e5929831b | 秘銀盾 | equipment | A | shield |  | STR+4 VIT+8 DEX+2 | none |
| afa8d955-ad56-4d49-9ee8-0b845f489997 | 秘銀短匕(副手) | equipment | A | shield | offhand_dagger | AGI+9 LUK+3 | none |
| beach-offhand-dagger | 蝦劍・貝刃 | equipment | A | shield | offhand_dagger | AGI+7 DEX+2 LUK+3 | none |
| snow-a-book | 觀月星典 | equipment | A | shield |  | INT+3 DEX+6 LUK+4 | none |
| beach-offhand-sword | 貝刃・副手劍 | equipment | A | shield | offhand_sword | STR+6 AGI+3 VIT+3 | none |
| steel-mag-offhand | 鋼鐵法典 | equipment | A | shield |  | VIT+6 INT+3 DEX+4 | none |
| steel-arm-shield | 鋼鐵盾 | equipment | A | shield |  | STR+4 VIT+8 DEX+2 | none |
| steel-a-offhand-dagger | 鋼鐵短匕(副手) | equipment | A | shield | offhand_dagger | AGI+9 LUK+3 | none |
| dragonscale-mag-offhand | 龍鱗法典 | equipment | A | shield |  | INT+3 DEX+5 LUK+5 | none |
| dragonscale-arm-shield | 龍鱗盾牌 | equipment | A | shield |  | STR+4 VIT+8 DEX+2 | none |
| dragon-a-offhand-dagger | 龍鱗短匕(副手) | equipment | A | shield | offhand_dagger | AGI+9 LUK+3 | none |
| christmas-shoes | 冬青舞靴 | equipment | A | shoes |  | AGI+6 VIT+3 DEX+3 LUK+1 | none |
| hutao-set-shoes | 場風・踏雲履 | equipment | A | shoes |  | AGI+6 VIT+3 DEX+3 LUK+1 | none |
| 38f310e3-1959-4717-b031-bae1e390a8db | 智紋鋼鐵靴 | equipment | A | shoes |  | VIT+7 INT+6 | none |
| hellfire-mag-shoes | 焰紋法靴 | equipment | A | shoes |  | INT+9 LUK+4 | none |
| fire-a-arm-shoes | 焰鱗戰靴 | equipment | A | shoes |  | AGI+5 VIT+8 | none |
| metal-a-p-shoes | 磁鋼戰靴 | equipment | A | shoes |  | AGI+5 VIT+8 | none |
| metal-a-m-shoes | 磁鋼法靴 | equipment | A | shoes |  | VIT+7 INT+6 | none |
| mithril-arm-shoes | 秘銀戰靴 | equipment | A | shoes |  | AGI+5 VIT+8 | none |
| mithril-mag-shoes | 秘銀法靴 | equipment | A | shoes |  | AGI+5 INT+5 LUK+3 | none |
| beach-shoes | 踏浪涼鞋 | equipment | A | shoes |  | AGI+6 VIT+5 LUK+2 | none |
| snow-a-boots | 踏雪巡峰靴 | equipment | A | shoes |  | AGI+5 VIT+8 | none |
| dd86252c-57b8-49a2-91a3-158b179f59be | 迅紋鋼鐵靴 | equipment | A | shoes |  | VIT+7 DEX+6 | none |
| steel-mag-shoes | 鋼鐵法靴 | equipment | A | shoes |  | VIT+4 INT+9 | none |
| b4b5d9fa-6c55-466d-aa43-64b22837e8b3 | 鋼鐵靴 | equipment | A | shoes |  | AGI+5 VIT+8 | none |
| c20f00f1-e114-4975-a0f9-88347d6e5e81 | 鬥紋鋼鐵靴 | equipment | A | shoes |  | STR+6 VIT+7 | none |
| rabbit-set-shoes | 鬱兔・兔躍靴 | equipment | A | shoes |  | AGI+6 VIT+3 DEX+3 LUK+1 | none |
| dragonscale-arm-shoes | 龍爪戰靴 | equipment | A | shoes |  | AGI+5 VIT+8 | none |
| dragonscale-mag-shoes | 龍紋法靴 | equipment | A | shoes |  | AGI+6 INT+7 | none |
| monster-card-53fdc9ee-b719-4f8c-a93e-3ab5a0a3ce09 | 冰封騎士卡 | equipment | A | special |  |  | none |
| monster-card-snow-mountain-boar | 冰牙山豬卡 | equipment | A | special |  |  | none |
| monster-card-6650c823-8f3d-4032-a38b-a5ecc76fb3a9 | 冰鱗龍人卡 | equipment | A | special |  |  | none |
| monster-card-4a46dd14-b74c-4a5d-9cde-b7d0f270ce0f | 古城刺客卡 | equipment | A | special |  |  | none |
| monster-card-09f24f06-4d42-4536-b93c-4539d41bc0c8 | 古城咒術師卡 | equipment | A | special |  |  | none |
| monster-card-69459022-2457-48e3-9804-d6f9be346a25 | 古城將軍(B)卡 | equipment | A | special |  |  | none |
| monster-card-f24bfc8c-4eba-4c10-85a0-73e77e4f6448 | 古城弓手卡 | equipment | A | special |  |  | none |
| monster-card-2d0d3516-e7ef-4916-b966-b38145a18fd4 | 古城法師卡 | equipment | A | special |  |  | none |
| monster-card-32a783be-798c-4640-bd2d-00af3e330313 | 古城狂戰士卡 | equipment | A | special |  |  | none |
| monster-card-eed656d7-e16e-4639-bef3-cf2494efb69f | 古城遊魂弓手卡 | equipment | A | special |  |  | none |
| monster-card-dragon-king | 古龍王(B)卡 | equipment | A | special |  |  |  |
| monster-card-5c20d4ba-5f38-4d6b-a724-369eb632ff1d | 城堡魔像(B)卡 | equipment | A | special |  |  | none |
| monster-card-5152b379-9bdd-404a-acb4-b80935664aba | 城牆衛兵卡 | equipment | A | special |  |  | none |
| monster-card-f0462e67-9fe3-4dc2-9a42-d80eaf1901bf | 墨墨章魚卡 | equipment | A | special |  |  | none |
| monster-card-e5a4a7e58fb2e78e8be58da1 | 大史王卡 | equipment | A | special |  |  | none |
| monster-card-702f6cd9-28ed-4944-a605-fbb6d6a3c300 | 岩漿巨蟲卡 | equipment | A | special |  |  | none |
| monster-card-388a118f-b839-4287-ba02-0c7a12cd0c06 | 廢墟蠍兵卡 | equipment | A | special |  |  | none |
| monster-card-0496ea5d-786e-4b07-ba65-30949c1afe31 | 廢都魔王(B)卡 | equipment | A | special |  |  | none |
| monster-card-e1c17a26-dd0e-4869-9ce8-7c4b12b8e2c2 | 暗影龍將卡 | equipment | A | special |  |  | none |
| monster-card-snow-mountain-golem | 月晶石像卡 | equipment | A | special |  |  | none |
| monster-card-snow-mountain-hare | 月角雪兔卡 | equipment | A | special |  |  | none |
| monster-card-snow-mountain-stag | 望月冠鹿王卡 | equipment | A | special |  |  | none |
| monster-card-c2d4c2c8-824d-4880-b81a-7a3c6b97149b | 枯骨劍士卡 | equipment | A | special |  |  | none |
| monster-card-c95ef463-5c6e-41f5-ab1d-158827106037 | 椰椰大蟹卡 | equipment | A | special |  |  | none |
| monster-card-139df36b-f838-4875-b3f0-2d9003fc6f8f | 毒霧蜘蛛卡 | equipment | A | special |  |  | none |
| npc-card-npc-ch1-examiner | 測驗教官卡 | equipment | A | special |  | STR+5 DEX+4 | none |
| monster-card-8c68ab06-b7fc-462b-9598-28fc073e0ade | 溜溜沙蟹卡 | equipment | A | special |  |  | none |
| monster-card-29e2458c-8e7f-4c4f-a7bf-5f978a5067d4 | 火翼龍人卡 | equipment | A | special |  |  | none |
| monster-card-18681a29-c89d-45e2-ab65-60869a45ec20 | 火髓魔蟲卡 | equipment | A | special |  |  | none |
| monster-card-ddae3f15-ee44-4bd1-993e-16dd43904315 | 灰燼豺卡 | equipment | A | special |  |  | none |
| monster-card-edc29959-6809-4ce3-a349-fc800bb063aa | 炙炎鴉卡 | equipment | A | special |  |  | none |
| monster-card-77f6600a-87b3-4e38-b960-152c5b61c519 | 烈焰狼卡 | equipment | A | special |  |  | none |
| monster-card-15a8b4c8-9859-4fd9-8b48-28eadae73f10 | 焦炎蜥卡 | equipment | A | special |  |  | none |
| monster-card-150109cb-0e5f-4bdd-97a8-aab294296a6e | 焰爪幼狼卡 | equipment | A | special |  |  | none |
| monster-card-b6525c8f-304c-4cdb-ba0e-df0350d0b19d | 煉獄烈焰狼王卡 | equipment | A | special |  |  | none |
| monster-card-74742135-a75d-46cc-9732-5cf60eab48fb | 熔岩犬卡 | equipment | A | special |  |  | none |
| monster-card-hellfang-king | 狼牙王卡 | equipment | A | special |  |  |  |
| monster-card-814f097c-283e-4c35-98b5-7aaa8b08dd7c | 石像鬼卡 | equipment | A | special |  |  | none |
| monster-card-8ee733e7-667d-4222-b1e1-4e867e99092d | 硫火蝙蝠卡 | equipment | A | special |  |  | none |
| monster-card-metal-monster-6 | 磁甲重兵卡 | equipment | A | special |  |  | none |
| monster-card-metal-monster-2 | 磁針浮游砲卡 | equipment | A | special |  |  | none |
| monster-card-metal-monster-7 | 礦城監造者(B)卡 | equipment | A | special |  |  | none |
| monster-card-792eef9d-1bfb-4008-bac4-66c85c762d21 | 蝦蝦劍士卡 | equipment | A | special |  |  | none |
| monster-card-9a0ac6a5-4f2e-4186-a66a-73a6de9cb5e2 | 詛咒祭司卡 | equipment | A | special |  |  | none |
| monster-card-1667de96-3f09-46bc-902b-45d134da2737 | 貝貝寄居蟹卡 | equipment | A | special |  |  | none |
| monster-card-snow-mountain-leopard | 踏霜雪豹卡 | equipment | A | special |  |  | none |
| monster-card-snow-mountain-fox | 銀尾月狐卡 | equipment | A | special |  |  | none |
| monster-card-metal-steel-crown | 鎧冕王・赫鋼卡 | equipment | A | special |  |  | none |
| monster-card-metal-monster-3 | 鎧甲穿山獸卡 | equipment | A | special |  |  | none |
| monster-card-metal-monster-4 | 鏽刃斥候卡 | equipment | A | special |  |  | none |
| monster-card-e1fc9c60-119a-413e-a7e2-276fa05b693e | 鏽蝕巨斧兵卡 | equipment | A | special |  |  | none |
| monster-card-metal-monster-1 | 鐵屑鼠卡 | equipment | A | special |  |  | none |
| monster-card-8eea80b7-c836-413b-8912-7c3ce6a899a7 | 鐵甲衛將卡 | equipment | A | special |  |  | none |
| monster-card-895e616e-a218-4445-86d6-e52c74b68018 | 雷霆飛龍卡 | equipment | A | special |  |  | none |
| monster-card-snow-mountain-owl | 霜翼月梟卡 | equipment | A | special |  |  | none |
| monster-card-249a4c73-01fd-44a4-9a81-abfc26a2b93e | 飛龍幼崽卡 | equipment | A | special |  |  | none |
| monster-card-34743b1d-b2c5-4610-b068-7d8191e3b181 | 餘燼骷髏卡 | equipment | A | special |  |  | none |
| monster-card-31547b6b-641d-4b0c-b1ef-a8b729457dec | 魅影潛襲者卡 | equipment | A | special |  |  | none |
| monster-card-a68402d9-d9cf-4927-9293-691164bcf1f1 | 黃金幼龍(稀)卡 | equipment | A | special |  |  | none |
| monster-card-8e5ed991-335a-4b57-8c2d-29dcdb2d0429 | 黑曜龍騎卡 | equipment | A | special |  |  | none |
| monster-card-35ec8cc7-9f0c-4d61-8a40-343d8857be2f | 黑焰巫師卡 | equipment | A | special |  |  | none |
| monster-card-4403de28-e43d-4785-b4c4-028083c65ecd | 鼓鼓河豚卡 | equipment | A | special |  |  | none |
| monster-card-metal-monster-5 | 齒輪維修工卡 | equipment | A | special |  |  | none |
| monster-card-90df79f6-ce40-4f31-be32-f8d4d8f31c99 | 龍王(B)卡 | equipment | A | special |  |  | none |
| monster-card-aece2657-19aa-407c-acaa-0b23246c0dc7 | 龍翼魔法師卡 | equipment | A | special |  |  | none |
| monster-card-739cdb0a-5d59-4e52-bf77-cce0e33c2666 | 龍蜥武士卡 | equipment | A | special |  |  | none |
| monster-card-a9d4ae95-d9fb-49e0-a720-adf8296296b3 | 龜龜大將卡 | equipment | A | special |  |  | none |
| sanyuanpai-a-dagger | 三元牌 | equipment | A | weapon | dagger | STR+12 AGI+7 VIT+2 LUK+-2 | none |
| companion-weapon-rabbit-a | 五戳蒸籠 | equipment | A | weapon | boss_rabbit | AGI+17 |  |
| dragon-a-wpn-sword_2h | 亞龍巨劍 | equipment | A | weapon | sword_2h | STR+25 | none |
| dragon-a-wpn-axe_2h | 亞龍巨斧 | equipment | A | weapon | axe_2h | STR+20 LUK+5 | none |
| dragon-a-wpn-mace_1h | 亞龍戰錘 | equipment | A | weapon | mace_1h | STR+14 VIT+5 | none |
| dragon-a-wpn-axe_1h | 亞龍手斧 | equipment | A | weapon | axe_1h | STR+14 LUK+5 | none |
| dragon-a-wpn-staff_1h | 亞龍法杖 | equipment | A | weapon | staff_1h | INT+14 DEX+5 | none |
| dragon-a-wpn-sword_1h | 亞龍牙劍 | equipment | A | weapon | sword_1h | STR+19 | none |
| dragon-a-wpn-bow | 亞龍獵弓 | equipment | A | weapon | bow | AGI+4 DEX+19 | none |
| dragon-a-wpn-dagger | 亞龍短刃 | equipment | A | weapon | dagger | STR+4 AGI+15 | none |
| dragon-a-wpn-mace_2h | 亞龍碎槌 | equipment | A | weapon | mace_2h | STR+20 VIT+5 | none |
| dragon-a-wpn-staff_2h | 亞龍長杖 | equipment | A | weapon | staff_2h | INT+19 DEX+4 | none |
| dragon-a-wpn-dice | 亞龍骨骰 | equipment | A | weapon | dice | AGI+4 LUK+19 | none |
| companion-weapon-ribbon-a | 偷禮緞帶 | equipment | A | weapon | boss_ribbon | INT+17 |  |
| snow-a-dice | 冰紋雙骰 | equipment | A | weapon | dice | AGI+4 LUK+19 | none |
| snow-a-mace | 凝霜手槌 | equipment | A | weapon | mace_1h | STR+14 VIT+5 | none |
| companion-weapon-midnight-a | 午夜銀鈴 | equipment | A | weapon | boss_midnight | INT+17 |  |
| companion-weapon-hutao-a | 四風雀牌 | equipment | A | weapon | boss_hutao | LUK+17 |  |
| companion-weapon-turtle-a | 島背潮甲 | equipment | A | weapon | boss_turtle | VIT+17 |  |
| snow-a-maul | 崩雪重槌 | equipment | A | weapon | mace_2h | STR+20 VIT+5 | none |
| snow-a-saber | 弦月短劍 | equipment | A | weapon | sword_1h | STR+19 | none |
| beach-sword-1h | 斬浪貝刃劍 | equipment | A | weapon | sword_1h | STR+14 AGI+3 LUK+2 | none |
| snow-a-greatsword | 斷峰大劍 | equipment | A | weapon | sword_2h | STR+25 | none |
| beach-bow | 浪紋長弓 | equipment | A | weapon | bow | AGI+5 DEX+15 LUK+3 | none |
| beach-staff-2h | 深海燈籠杖 | equipment | A | weapon | staff_2h | VIT+4 INT+15 DEX+4 | none |
| beach-staff-1h | 潮鳴單手杖 | equipment | A | weapon | staff_1h | VIT+4 INT+11 DEX+4 | none |
| fire-a-wpn-axe_1h | 烈焰單手斧 | equipment | A | weapon | axe_1h | STR+14 LUK+5 | none |
| fire-a-wpn-axe_2h | 烈焰雙手斧 | equipment | A | weapon | axe_2h | STR+20 LUK+5 | none |
| companion-weapon-elder-a | 焚天逆鱗 | equipment | A | weapon | boss_elder | STR+17 |  |
| fire-a-wpn-dagger | 焰刃匕首 | equipment | A | weapon | dagger | STR+4 AGI+15 | none |
| fire-a-wpn-staff_1h | 焰心單手法杖 | equipment | A | weapon | staff_1h | INT+14 DEX+5 | none |
| fire-a-wpn-staff_2h | 焰心雙手法杖 | equipment | A | weapon | staff_2h | INT+19 DEX+4 | none |
| fire-a-wpn-sword_1h | 焰紋單手劍 | equipment | A | weapon | sword_1h | STR+19 | none |
| fire-a-wpn-sword_2h | 焰紋雙手劍 | equipment | A | weapon | sword_2h | STR+25 | none |
| fire-a-wpn-dice | 焰紋骰子 | equipment | A | weapon | dice | AGI+4 LUK+19 | none |
| fire-a-wpn-bow | 焰羽獵弓 | equipment | A | weapon | bow | AGI+4 DEX+19 | none |
| fire-a-wpn-mace_1h | 熔火單手槌 | equipment | A | weapon | mace_1h | STR+14 VIT+5 | none |
| fire-a-wpn-mace_2h | 熔火雙手槌 | equipment | A | weapon | mace_2h | STR+20 VIT+5 | none |
| companion-weapon-steel-a | 爐心鋼槌 | equipment | A | weapon | boss_steel | STR+17 |  |
| companion-weapon-fang-a | 獄焰牙套 | equipment | A | weapon | boss_fang | AGI+17 |  |
| beach-dice | 珊瑚骰 | equipment | A | weapon | dice | AGI+4 DEX+4 LUK+15 | none |
| snow-a-hatchet | 碎冰手斧 | equipment | A | weapon | axe_1h | STR+14 LUK+5 | none |
| beach-mace-2h | 碎島貝槌 | equipment | A | weapon | mace_2h | STR+17 AGI+3 VIT+5 | none |
| beach-sword-2h | 碎浪巨劍 | equipment | A | weapon | sword_2h | STR+18 AGI+3 VIT+4 | none |
| metal-a-weapon-sword_2h | 磁鋼巨劍 | equipment | A | weapon | sword_2h | STR+25 | none |
| metal-a-weapon-axe_2h | 磁鋼巨斧 | equipment | A | weapon | axe_2h | STR+20 LUK+5 | none |
| metal-a-weapon-axe_1h | 磁鋼戰斧 | equipment | A | weapon | axe_1h | STR+14 LUK+5 | none |
| metal-a-weapon-mace_1h | 磁鋼戰槌 | equipment | A | weapon | mace_1h | STR+14 VIT+5 | none |
| metal-a-weapon-bow | 磁鋼獵弓 | equipment | A | weapon | bow | AGI+4 DEX+19 | none |
| metal-a-weapon-dagger | 磁鋼短刃 | equipment | A | weapon | dagger | STR+4 AGI+15 | none |
| metal-a-weapon-staff_1h | 磁鋼短杖 | equipment | A | weapon | staff_1h | INT+14 DEX+5 | none |
| metal-a-weapon-mace_2h | 磁鋼重槌 | equipment | A | weapon | mace_2h | STR+20 VIT+5 | none |
| metal-a-weapon-sword_1h | 磁鋼長劍 | equipment | A | weapon | sword_1h | STR+19 | none |
| metal-a-weapon-staff_2h | 磁鋼長杖 | equipment | A | weapon | staff_2h | INT+19 DEX+4 | none |
| metal-a-weapon-dice | 磁鋼骰子 | equipment | A | weapon | dice | AGI+4 LUK+19 | none |
| 5da1f2b3-ad07-46b5-9d24-eb2d849d3381 | 秘銀匕首 | equipment | A | weapon | dagger | STR+4 AGI+15 | none |
| 99d23a47-89a6-4291-9b03-8f15e7356eec | 秘銀單手劍 | equipment | A | weapon | sword_1h | STR+19 | none |
| b24ee5cd-c74b-409e-9326-14bd056d9af8 | 秘銀單手斧 | equipment | A | weapon | axe_1h | STR+14 LUK+5 | none |
| 3787b328-db67-4513-950e-0cfb8e503457 | 秘銀單手槌 | equipment | A | weapon | mace_1h | STR+14 VIT+5 | none |
| 1cfe6151-f879-4e94-9fe0-611e15519a9f | 秘銀單手法杖 | equipment | A | weapon | staff_1h | INT+14 DEX+5 | none |
| bc3d565e-6d15-4080-b79f-b7f0b76e9042 | 秘銀弓 | equipment | A | weapon | bow | AGI+4 DEX+19 | none |
| acfebb62-91b8-4989-8aab-431256ffd202 | 秘銀雙手劍 | equipment | A | weapon | sword_2h | STR+25 | none |
| 8c1782df-9823-405c-ade8-423c854a467e | 秘銀雙手斧 | equipment | A | weapon | axe_2h | STR+20 LUK+5 | none |
| 0635861a-8bb0-4516-b16d-0351539ba5e7 | 秘銀雙手槌 | equipment | A | weapon | mace_2h | STR+20 VIT+5 | none |
| 5947532d-7960-420c-99e7-5bdd02635a0a | 秘銀雙手法杖 | equipment | A | weapon | staff_2h | INT+19 DEX+4 | none |
| c015029e-543f-43fc-9fa0-54d69a356ae3 | 秘銀骰子 | equipment | A | weapon | dice | AGI+4 LUK+19 | none |
| companion-weapon-slime-king-a | 蓄雷王冠 | equipment | A | weapon | boss_slime_king | INT+17 |  |
| beach-axe-1h | 蟹螯手斧 | equipment | A | weapon | axe_1h | STR+13 VIT+2 LUK+4 | none |
| beach-mace-1h | 蟹螯鉗錘 | equipment | A | weapon | mace_1h | STR+12 VIT+5 DEX+2 | none |
| snow-a-axe | 裂嶺巨斧 | equipment | A | weapon | axe_2h | STR+20 LUK+5 | none |
| beach-axe-2h | 裂殼巨斧 | equipment | A | weapon | axe_2h | STR+18 VIT+3 LUK+4 | none |
| snow-a-wand | 霜羽短杖 | equipment | A | weapon | staff_1h | INT+14 DEX+5 | none |
| beach-dagger | 魚骨匕首 | equipment | A | weapon | dagger | STR+4 AGI+11 LUK+4 | none |
| snow-a-staff | 鹿角望月杖 | equipment | A | weapon | staff_2h | INT+19 DEX+4 | none |
| eac8dea3-396b-4e9c-8ce3-8bfbd0989583 | 吸血左之戒 | equipment | B | accessory_l |  | AGI+1 LUK+2 | none |
| 05c2a16c-e504-44f3-839f-e72969a81a82 | 守護左之戒 | equipment | B | accessory_l |  | STR+1 VIT+2 | none |
| 27f2deaf-d1cc-45b6-bec7-66659ab10de6 | 戰意左之戒 | equipment | B | accessory_l |  | AGI+1 DEX+2 | none |
| f2ce3ad7-5861-4660-8adf-448d983325a8 | 救護左之戒 | equipment | B | accessory_l |  | INT+2 DEX+1 | none |
| 45c816d2-f3b3-49cd-83ab-2860cf69c785 | 智紋銀戒指(左) | equipment | B | accessory_l |  | INT+4 LUK+1 | none |
| a86dda07-004b-4f45-b7bd-126b1132dffb | 狂血左之戒 | equipment | B | accessory_l |  | AGI+1 LUK+2 | none |
| 7b612324-fa9c-402a-b9eb-034081fa2360 | 獵手左之戒 | equipment | B | accessory_l |  | AGI+1 LUK+2 | none |
| 58ee366d-9c5f-486e-af76-0081fabc9cf3 | 疾風左之戒 | equipment | B | accessory_l |  | AGI+2 DEX+1 | none |
| ad35c2cd-9436-4c3a-b154-3655804d17c6 | 迅紋銀戒指(左) | equipment | B | accessory_l |  | DEX+4 LUK+1 | none |
| 32991abe-42ef-433f-b90e-f1ed6c986467 | 重擊左之戒 | equipment | B | accessory_l |  | STR+2 VIT+1 | none |
| d6be2017-2f33-433c-8ac4-a32eab7960cc | 銀戒指(左) | equipment | B | accessory_l |  | AGI+2 VIT+2 LUK+2 | none |
| 57a0afe8-33e1-432d-9eaa-07cfd858d145 | 鏡映左之戒 | equipment | B | accessory_l |  | INT+2 DEX+1 | none |
| fd9a1b20-d4d9-43c1-b5a7-fdf61e6d07bc | 鬥紋銀戒指(左) | equipment | B | accessory_l |  | STR+3 LUK+1 | none |
| 8395ff54-a7f2-4a77-a4e8-fd08155aee98 | 吸血右之戒 | equipment | B | accessory_r |  | AGI+1 LUK+2 | none |
| 4711e143-8c53-42cf-9dc3-5edf5bc300ee | 守護右之戒 | equipment | B | accessory_r |  | STR+1 VIT+2 | none |
| f83e3831-18be-4c92-93ad-4c02db483124 | 戰意右之戒 | equipment | B | accessory_r |  | AGI+1 DEX+2 | none |
| 3f6609c7-39e6-4801-8dcb-949f1d09ce52 | 救護右之戒 | equipment | B | accessory_r |  | INT+2 DEX+1 | none |
| 2d6c95fa-f152-4848-aa4d-0ed0e14b12ed | 智紋銀戒指(右) | equipment | B | accessory_r |  | INT+4 LUK+1 | none |
| 3647e55c-28be-4541-b5e3-83cbc0205830 | 狂血右之戒 | equipment | B | accessory_r |  | AGI+1 LUK+2 | none |
| 4fdd8e82-aa72-4dea-91e5-ad7ead26169a | 獵手右之戒 | equipment | B | accessory_r |  | AGI+1 LUK+2 | none |
| 56312b04-b09f-4386-a18a-0c6bc9f3c37b | 疾風右之戒 | equipment | B | accessory_r |  | AGI+2 DEX+1 | none |
| e7abb3f2-935f-4d0a-b467-ee1992496e35 | 迅紋銀戒指(右) | equipment | B | accessory_r |  | DEX+4 LUK+1 | none |
| 9033ec44-b8d1-4312-ba96-34fd7171a7b7 | 重擊右之戒 | equipment | B | accessory_r |  | STR+2 VIT+1 | none |
| e7d6970b-e44c-4262-ac14-3acdaa28f48f | 銀戒指(右) | equipment | B | accessory_r |  | AGI+2 VIT+2 LUK+2 | none |
| fb9791b1-7165-47ab-9c34-dc7e919063b5 | 鏡映右之戒 | equipment | B | accessory_r |  | INT+2 DEX+1 | none |
| a8590411-05c3-4662-93b1-50205ac2aea7 | 鬥紋銀戒指(右) | equipment | B | accessory_r |  | STR+4 LUK+1 | none |
| cabab778-85cc-4889-9a5f-c72c5fdaf0a1 | 智紋鐵袍 | equipment | B | armor |  | VIT+5 INT+4 LUK+1 | none |
| e3c0f284-42ef-4a94-aef5-45b4bb5be8ce | 迅紋鐵甲 | equipment | B | armor |  | AGI+1 VIT+6 DEX+3 | none |
| 310cffe4-8337-478b-9cce-2571f2159747 | 鐵甲 | equipment | B | armor |  | STR+2 VIT+6 DEX+2 | none |
| 3846effb-38c8-44b0-9f26-c9296b8adad6 | 鬥紋鐵甲 | equipment | B | armor |  | STR+3 VIT+6 LUK+1 | none |
| cedc5e5d-90ed-464d-be86-c5f1de6f485a | 智紋鐵披風 | equipment | B | garment |  | VIT+3 INT+2 | none |
| 16f1c744-f800-499a-b6ed-4156fa58877d | 迅紋鐵披肩 | equipment | B | garment |  | AGI+2 VIT+3 | none |
| 8a6cc975-67fb-4cd9-9eb4-9511f7a12f8a | 鐵披風 | equipment | B | garment |  | AGI+1 VIT+4 | none |
| 809fa6d3-6828-4e02-a6d3-6782929ac19d | 鬥紋鐵披肩 | equipment | B | garment |  | STR+2 VIT+3 | none |
| 6cff4f87-354c-4fd7-9b2c-146ba6407f19 | 智紋鐵口飾 | equipment | B | head_low |  | VIT+4 INT+3 | none |
| 82ca0d8e-740d-48f9-8801-7f543c152a6b | 迅紋鐵面罩 | equipment | B | head_low |  | VIT+4 DEX+3 | none |
| e6e29ed7-ff4e-43b8-a6cd-5e168d6eea81 | 鐵口罩 | equipment | B | head_low |  | STR+2 VIT+4 DEX+1 | none |
| 080fa80a-5487-457e-b4c0-a4b6e93b0380 | 鬥紋鐵面甲 | equipment | B | head_low |  | STR+3 VIT+4 | none |
| 864131cc-f27a-454f-af5c-eb53ef2eb143 | 智紋鐵鏡片 | equipment | B | head_mid |  | VIT+3 INT+4 | none |
| 9b112914-416f-42fd-91d9-861900e4287f | 迅紋鐵護目 | equipment | B | head_mid |  | VIT+4 DEX+3 | none |
| f8db4676-21b0-4a49-bc87-e9914ab0ca47 | 鐵護目鏡 | equipment | B | head_mid |  | STR+2 VIT+4 DEX+1 | none |
| ba9ce57b-1b34-4f30-bd55-60ebfb639a32 | 鬥紋鐵護目 | equipment | B | head_mid |  | STR+3 VIT+4 | none |
| b1a9fa70-95b8-46e9-ae14-ec72ecdd47ff | 智紋鐵帽 | equipment | B | head_top |  | VIT+4 INT+3 | none |
| 7739f5c3-66b1-4be5-a726-81a41c93fa75 | 迅紋鐵帽 | equipment | B | head_top |  | VIT+4 DEX+3 | none |
| f0a86964-551a-4d93-90b5-6c4ca5a96587 | 鐵帽 | equipment | B | head_top |  | AGI+2 VIT+6 | none |
| 4c4e5a9e-97e7-4b74-9be2-b32b8f2320f8 | 鬥紋鐵盔 | equipment | B | head_top |  | STR+3 VIT+4 | none |
| 3824e2ac-5781-422e-a1d2-881e44ca7a28 | 鋼盾 | equipment | B | shield |  | STR+2 VIT+4 DEX+1 | none |
| c60d4d99-3eed-4ac9-811e-680b6d637648 | 鋼製短匕(副手) | equipment | B | shield | offhand_dagger | AGI+5 LUK+2 | none |
| 511f7ea7-6647-45e8-b5c4-050b6bcc9866 | 智紋鐵靴 | equipment | B | shoes |  | VIT+4 INT+3 | none |
| 184d4cc9-81cf-494d-809e-7704a1b73e59 | 迅紋鐵靴 | equipment | B | shoes |  | VIT+3 DEX+4 | none |
| d9e16875-14cb-45b1-91eb-da46b6972698 | 鐵靴 | equipment | B | shoes |  | AGI+3 VIT+4 | none |
| 8693f1d9-aa26-4c08-9d1f-9908a4b81281 | 鬥紋鐵靴 | equipment | B | shoes |  | STR+4 VIT+3 | none |
| npc-card-npc-ikea-koi | IK※A鯉鯉卡 | equipment | B | special |  | STR+3 DEX+2 LUK+1 | none |
| night-leopard-card | 暗夜獵豹卡 | equipment | B | special |  |  | none |
| forest-spirit-card | 林地妖靈卡 | equipment | B | special |  |  | none |
| forest-beast-card | 森林之獸卡 | equipment | B | special |  |  | none |
| forest-tree-card | 森林古樹卡 | equipment | B | special |  |  | none |
| forest-wizard-card | 森林巫師卡 | equipment | B | special |  |  | none |
| forest-rogue-card | 森林盜賊卡 | equipment | B | special |  |  | none |
| npc-card-npc-player-sister | 玩家妹妹卡 | equipment | B | special |  | VIT+3 INT+2 LUK+1 | none |
| monster-card-mistwood-monster-5 | 迷途掠奪者卡 | equipment | B | special |  |  | none |
| monster-card-mistwood-monster-2 | 迷霧古樹卡 | equipment | B | special |  |  | none |
| monster-card-mistwood-monster-1 | 霧光妖靈卡 | equipment | B | special |  |  | none |
| monster-card-mistwood-monster-3 | 霧影獵豹卡 | equipment | B | special |  |  | none |
| monster-card-mistwood-monster-6 | 霧林巨獸卡 | equipment | B | special |  |  | none |
| monster-card-mistwood-monster-4 | 霧林巫師卡 | equipment | B | special |  |  | none |
| monster-card-mistwood-monster-7 | 霧隱守護者卡 | equipment | B | special |  |  | none |
| companion-weapon-rabbit-b | 五戳蒸籠 | equipment | B | weapon | boss_rabbit | AGI+12 |  |
| companion-weapon-ribbon-b | 偷禮緞帶 | equipment | B | weapon | boss_ribbon | INT+12 |  |
| companion-weapon-midnight-b | 午夜銀鈴 | equipment | B | weapon | boss_midnight | INT+12 |  |
| companion-weapon-hutao-b | 四風雀牌 | equipment | B | weapon | boss_hutao | LUK+12 |  |
| companion-weapon-turtle-b | 島背潮甲 | equipment | B | weapon | boss_turtle | VIT+12 |  |
| companion-weapon-elder-b | 焚天逆鱗 | equipment | B | weapon | boss_elder | STR+12 |  |
| companion-weapon-steel-b | 爐心鋼槌 | equipment | B | weapon | boss_steel | STR+12 |  |
| companion-weapon-fang-b | 獄焰牙套 | equipment | B | weapon | boss_fang | AGI+12 |  |
| cfcbde64-96cb-4f8d-9aed-7011b9fe7e20 | 立直棒-跳滿手 | equipment | B | weapon | staff_1h | AGI+1 VIT+2 INT+15 DEX+3 LUK+-6 | none |
| companion-weapon-slime-king-b | 蓄雷王冠 | equipment | B | weapon | boss_slime_king | INT+12 |  |
| 46df8bac-c8c1-4e31-8689-7a602bafd7b5 | 鋼製匕首 | equipment | B | weapon | dagger | STR+4 AGI+7 | none |
| 9807c319-abbd-43ad-808c-dcfb9313d7ba | 鋼製單手劍 | equipment | B | weapon | sword_1h | STR+11 | none |
| d374cdb4-702d-4a3f-b5ba-34a3d3e5c8c3 | 鋼製單手斧 | equipment | B | weapon | axe_1h | STR+8 LUK+3 | none |
| dec0d571-15e7-405d-a2e6-03f06548f828 | 鋼製單手槌 | equipment | B | weapon | mace_1h | STR+8 VIT+3 | none |
| 3af17736-185f-4732-99e1-0513f4b48a56 | 鋼製單手法杖 | equipment | B | weapon | staff_1h | INT+8 DEX+3 | none |
| e0c56754-719a-4150-8942-e885c9af29d0 | 鋼製弓 | equipment | B | weapon | bow | AGI+3 DEX+12 | none |
| 0d162338-7c5b-4004-95ae-530e2ac0eec3 | 鋼製雙手劍 | equipment | B | weapon | sword_2h | STR+15 | none |
| 94ca2b06-b149-4527-ae09-0106904a7dff | 鋼製雙手斧 | equipment | B | weapon | axe_2h | STR+12 LUK+3 | none |
| 3b0d9f3f-dc9d-43d2-a3ec-c9a284ba1eb6 | 鋼製雙手槌 | equipment | B | weapon | mace_2h | STR+12 VIT+3 | none |
| dc12e5e5-ced0-4e7b-923e-9897ddc9b7ce | 鋼製雙手法杖 | equipment | B | weapon | staff_2h | INT+12 LUK+3 | none |
| 5e8f9908-df30-4b6b-916c-078df884d96d | 鋼製骰子 | equipment | B | weapon | dice | AGI+3 LUK+12 | none |
| 8e662d64-161b-4489-9b33-569b1d24cdd4 | 吸血左之戒 | equipment | C | accessory_l |  | AGI+1 LUK+1 | none |
| 175e57e1-d0fa-426f-adf6-f5b37cae7911 | 守護左之戒 | equipment | C | accessory_l |  | STR+1 VIT+1 | none |
| 2b1524d1-afef-4153-9752-28f743bffb8a | 戰意左之戒 | equipment | C | accessory_l |  | AGI+1 DEX+1 | none |
| 84440864-e009-46ea-9d4b-030bee5f4c7c | 救護左之戒 | equipment | C | accessory_l |  | INT+1 DEX+1 | none |
| 60af8c07-331e-4b4e-80b4-ff66eaf84210 | 智紋鐵戒指(左) | equipment | C | accessory_l |  | INT+2 DEX+1 | none |
| 14f732db-42e5-48c5-a7a5-67c7f28627bb | 狂血左之戒 | equipment | C | accessory_l |  | AGI+1 LUK+1 | none |
| 2e6bbc0b-30cb-41e9-9356-087ff3c6272c | 獵手左之戒 | equipment | C | accessory_l |  | AGI+1 LUK+1 | none |
| 200de7aa-5d17-4f5a-ae5b-93d7630a9a2c | 疾風左之戒 | equipment | C | accessory_l |  | AGI+1 DEX+1 | none |
| 158004d3-d23a-4d65-b3e3-275cbcda8142 | 迅紋鐵戒指(左) | equipment | C | accessory_l |  | AGI+1 DEX+2 | none |
| 7ca39776-1d7b-4641-aeb0-02d9566cbf6b | 重擊左之戒 | equipment | C | accessory_l |  | STR+1 VIT+1 | none |
| 26bab9f5-52fe-47b4-8eda-a94004da002a | 鏡映左之戒 | equipment | C | accessory_l |  | INT+1 DEX+1 | none |
| e1ba9e0c-3e3a-4ebe-97a0-6fa166651463 | 鐵戒指(左) | equipment | C | accessory_l |  | AGI+1 VIT+1 LUK+1 | none |
| 7ec80ac4-bd34-44ac-a161-189ef41d113a | 鬥紋鐵戒指(左) | equipment | C | accessory_l |  | STR+1 VIT+1 | none |
| 5920714a-87a7-4dba-9001-3baa45ea6035 | 吸血右之戒 | equipment | C | accessory_r |  | AGI+1 LUK+1 | none |
| 46ec9744-efbc-4118-a865-8ce677c70824 | 守護右之戒 | equipment | C | accessory_r |  | STR+1 VIT+1 | none |
| 99d8195b-2446-4867-9598-66ea47544b68 | 戰意右之戒 | equipment | C | accessory_r |  | AGI+1 DEX+1 | none |
| 0e24cfe0-2119-4f6d-ba00-170cd3037ad4 | 救護右之戒 | equipment | C | accessory_r |  | INT+1 DEX+1 | none |
| 0dbe1a4f-28a2-440e-b59b-fd02dbf7050f | 智紋鐵戒指(右) | equipment | C | accessory_r |  | INT+2 DEX+1 | none |
| 291a7ace-0e99-436d-9868-e2ce36d5152e | 狂血右之戒 | equipment | C | accessory_r |  | AGI+1 LUK+1 | none |
| 5f427f1b-3159-42c5-859f-e71505217e1c | 獵手右之戒 | equipment | C | accessory_r |  | AGI+1 LUK+1 | none |
| 2c611adf-2082-47c7-ab05-0b816338d112 | 疾風右之戒 | equipment | C | accessory_r |  | AGI+1 DEX+1 | none |
| 1a628982-694e-48ce-bcd6-fc0c16f39a17 | 迅紋鐵戒指(右) | equipment | C | accessory_r |  | AGI+1 DEX+2 | none |
| 73d828e6-9aed-4b35-8a72-645ddfc6abde | 重擊右之戒 | equipment | C | accessory_r |  | STR+1 VIT+1 | none |
| 4cbebe83-7149-4ee5-af30-f6e7ca2b0d88 | 鏡映右之戒 | equipment | C | accessory_r |  | INT+1 DEX+1 | none |
| 4a4e5575-c48c-4613-83df-7f0f30a906fe | 鐵戒指(右) | equipment | C | accessory_r |  | AGI+1 VIT+1 LUK+1 | none |
| baadc603-e28d-4721-9f4e-96a2a33c561c | 鬥紋鐵戒指(右) | equipment | C | accessory_r |  | STR+2 VIT+1 | none |
| a0932b81-a2f3-454a-81e2-e0b21807c5fd | 智紋皮袍 | equipment | C | armor |  | VIT+1 INT+2 DEX+1 | none |
| 73884cf9-67b5-47b4-af3c-b6d79a39ec57 | 皮甲 | equipment | C | armor |  | STR+1 VIT+2 DEX+1 | none |
| 770da6ff-a1d6-49a9-af30-3acbe3cd3cc3 | 迅紋皮甲 | equipment | C | armor |  | AGI+1 VIT+1 DEX+2 | none |
| 4d72c88d-e632-492e-bb6c-7f7b6f93e624 | 鬥紋皮甲 | equipment | C | armor |  | STR+2 AGI+1 VIT+1 | none |
| 04c5a488-68e2-491a-ba1a-3d7e3518a9c5 | 智紋皮披風 | equipment | C | garment |  | VIT+1 INT+3 | none |
| bb26be45-2910-4034-8db6-e02d9d473513 | 皮披風 | equipment | C | garment |  | AGI+1 VIT+3 | none |
| 1e584c2e-d9f1-40c9-8490-ee615fedbf9f | 迅紋皮披肩 | equipment | C | garment |  | VIT+1 DEX+3 | none |
| 159e76d1-467a-4235-b364-5b7d85d9d79d | 鬥紋皮披肩 | equipment | C | garment |  | STR+3 VIT+1 | none |
| 7c5ac61b-5024-4fa5-8402-d4ebed7ebc9a | 智紋皮口飾 | equipment | C | head_low |  | VIT+1 INT+3 | none |
| 099d5496-e0d4-49e5-af89-ac6580262d5a | 皮口罩 | equipment | C | head_low |  | STR+1 VIT+2 DEX+1 | none |
| 71f8cf22-9f9a-4f73-9eed-e4f23becd8a5 | 迅紋皮面罩 | equipment | C | head_low |  | VIT+1 DEX+3 | none |
| 2f1400c6-17a7-4911-9fc2-6b3ca820dccf | 鬥紋皮面甲 | equipment | C | head_low |  | STR+3 VIT+1 | none |
| 1ed26548-f724-45b2-8010-3355a89626f3 | 智紋皮鏡片 | equipment | C | head_mid |  | VIT+1 INT+3 | none |
| c48e3207-8f7f-4f6c-b4bd-d635f2d1e88b | 護目鏡 | equipment | C | head_mid |  | STR+1 VIT+3 | none |
| 4f6436a1-fb7d-4348-8f45-067e7f9004d0 | 迅紋皮護目 | equipment | C | head_mid |  | VIT+1 DEX+3 | none |
| 0dc3cae8-d18a-4b0f-a0ea-6f6c81eb6535 | 鬥紋皮護目 | equipment | C | head_mid |  | STR+3 VIT+1 | none |
| 72d9fd72-01e0-4162-b0f3-aa7c9b2b4e38 | 智紋皮帽 | equipment | C | head_top |  | VIT+2 INT+2 | none |
| 12cddc4e-58ef-433e-a50d-e8ca04b1041e | 皮帽 | equipment | C | head_top |  | AGI+2 VIT+2 | none |
| christmas-velvet-hat | 聖夜絨帽 | equipment | C | head_top |  | INT+3 LUK+2 | none |
| 23e96235-d1b0-42ab-92c9-5d0044acabcd | 迅紋皮帽 | equipment | C | head_top |  | VIT+2 DEX+2 | none |
| 121b7336-eac0-44ed-a5f6-783d0dd6b538 | 鬥紋皮盔 | equipment | C | head_top |  | STR+2 VIT+2 | none |
| dcb0ab95-aff6-4961-ae44-79bd49a2f0e8 | 鐵盾 | equipment | C | shield |  | STR+1 VIT+3 DEX+1 | none |
| 43615e5a-176a-4286-bedc-ed17d98a661b | 鐵製短匕(副手) | equipment | C | shield | offhand_sword | AGI+3 LUK+1 | none |
| 8ba1dc5c-41df-4a9b-abd4-fa2c949b2d90 | 智紋皮靴 | equipment | C | shoes |  | INT+2 DEX+2 | none |
| 34e4afa6-d9a9-44f1-8af6-8b3c1bd929a9 | 皮靴 | equipment | C | shoes |  | AGI+2 VIT+2 | none |
| christmas-snow-boots | 踏雪短靴 | equipment | C | shoes |  | AGI+3 DEX+2 | none |
| bf1dc51e-84f1-4314-b95e-3446aa3d0df0 | 迅紋皮靴 | equipment | C | shoes |  | VIT+2 DEX+2 | none |
| c8252c6f-0d78-447b-b082-ca0960dfb45d | 鬥紋皮靴 | equipment | C | shoes |  | STR+2 VIT+2 | none |
| monster-card-3065b7ca-8839-4be4-9d02-0821932cd408 | 中金(稀)卡 | equipment | C | special |  |  | none |
| npc-card-npc-ch1-registrar | 報到人員卡 | equipment | C | special |  | AGI+1 DEX+3 | none |
| monster-card-03c93103-eddb-4265-96ca-a8a76bb82a02 | 小金(稀)卡 | equipment | C | special |  |  | none |
| giant-card | 巨巨卡 | equipment | C | special |  |  | none |
| fang-wolf-card | 牙牙狼卡 | equipment | C | special |  |  | none |
| crab-card | 甲蟹卡 | equipment | C | special |  |  | none |
| mira-b-card | 米拉桑(B)卡 | equipment | C | special |  |  | none |
| dark-archer-card | 黑暗弓手卡 | equipment | C | special |  |  | none |
| companion-weapon-rabbit-c | 五戳蒸籠 | equipment | C | weapon | boss_rabbit | AGI+8 |  |
| companion-weapon-ribbon-c | 偷禮緞帶 | equipment | C | weapon | boss_ribbon | INT+8 |  |
| companion-weapon-midnight-c | 午夜銀鈴 | equipment | C | weapon | boss_midnight | INT+8 |  |
| companion-weapon-hutao-c | 四風雀牌 | equipment | C | weapon | boss_hutao | LUK+8 |  |
| companion-weapon-turtle-c | 島背潮甲 | equipment | C | weapon | boss_turtle | VIT+8 |  |
| companion-weapon-elder-c | 焚天逆鱗 | equipment | C | weapon | boss_elder | STR+8 |  |
| companion-weapon-steel-c | 爐心鋼槌 | equipment | C | weapon | boss_steel | STR+8 |  |
| companion-weapon-fang-c | 獄焰牙套 | equipment | C | weapon | boss_fang | AGI+8 |  |
| bb4a624b-c5df-4ace-ae50-d5ec16248e6d | 立直棒 | equipment | C | weapon | bow | AGI+1 VIT+2 INT+1 DEX+8 LUK+-3 | none |
| companion-weapon-slime-king-c | 蓄雷王冠 | equipment | C | weapon | boss_slime_king | INT+8 |  |
| a5bf4a8c-2f89-4b35-9f23-8cb519bb0292 | 鐵製匕首 | equipment | C | weapon | dagger | STR+2 AGI+4 | none |
| 9c809436-d8d5-4b21-bf15-e26e881cac9b | 鐵製單手劍 | equipment | C | weapon | sword_1h | STR+6 | none |
| fcdbb6c1-bb21-45e1-9637-3aa58a76c79e | 鐵製單手斧 | equipment | C | weapon | axe_1h | STR+5 LUK+1 | none |
| fbf8fdec-72a4-4d76-bcb5-117952352dec | 鐵製單手槌 | equipment | C | weapon | mace_1h | STR+5 VIT+1 | none |
| d803fe81-5812-414a-a0c9-f7e011e75f5d | 鐵製單手法杖 | equipment | C | weapon | staff_1h | INT+5 DEX+1 | none |
| efd48300-f4b6-40d6-a1c5-8c2014ae4b55 | 鐵製弓 | equipment | C | weapon | bow | AGI+2 DEX+5 LUK+2 | none |
| 24d71d06-5df8-446d-b2e5-f4cb49818e3f | 鐵製雙手劍 | equipment | C | weapon | sword_2h | STR+10 | none |
| ab533d4a-3d07-4d41-8a40-511a8e6a455d | 鐵製雙手斧 | equipment | C | weapon | axe_2h | STR+7 LUK+2 | none |
| 1f04c0db-e5cb-4b84-9a43-e7150799eecb | 鐵製雙手槌 | equipment | C | weapon | mace_2h | STR+7 VIT+2 | none |
| 7e983a31-a7ea-452b-882d-4d0fcd92253a | 鐵製雙手法杖 | equipment | C | weapon | staff_2h | INT+8 LUK+1 | none |
| 79eabe9f-e3c5-4b4a-b1a8-66770bf3549a | 鐵製骰子 | equipment | C | weapon | dice | AGI+2 LUK+5 | none |
| 0e2ede69-4bd1-4ce1-9ec8-fe4df6463dfa | 智紋銅戒指(左) | equipment | D | accessory_l |  | INT+1 | none |
| 5a29d084-2e5c-42d6-8613-3cef6bc294e9 | 迅紋銅戒指(左) | equipment | D | accessory_l |  | DEX+1 | none |
| 19e24aca-92f5-4f81-8ab9-cc4f8ba73a72 | 銅戒指(左) | equipment | D | accessory_l |  | AGI+1 | none |
| 871bc362-1ea4-40e1-8617-b5ff03dd7e9e | 鬥紋銅戒指(左) | equipment | D | accessory_l |  | STR+1 | none |
| 7ae92560-2004-4e54-a162-2bf5bb530b62 | 智紋銅戒指(右) | equipment | D | accessory_r |  | INT+1 | none |
| f7eb0824-d7f5-4f5d-9e92-4cf07ffacb4a | 迅紋銅戒指(右) | equipment | D | accessory_r |  | DEX+1 | none |
| be6f16fa-4e72-47ab-9a08-d580bd5490ef | 銅戒指(右) | equipment | D | accessory_r |  | LUK+1 | none |
| feee43ab-4b22-44d6-b86b-0655da4acf57 | 鬥紋銅戒指(右) | equipment | D | accessory_r |  | STR+1 | none |
| ee883bee-93c6-450d-b196-754d3e345d2a | 布衣 | equipment | D | armor |  | STR+1 VIT+1 | none |
| a2c70ed8-90c5-44ad-89fa-314ebba2af65 | 智紋布袍 | equipment | D | armor |  | VIT+1 INT+1 | none |
| 48180673-7800-48c6-93df-a30fa03a957b | 迅紋布甲 | equipment | D | armor |  | VIT+1 DEX+1 | none |
| 7c4446d5-7988-4d71-816e-a479545ba23a | 鬥紋布甲 | equipment | D | armor |  | STR+1 VIT+1 | none |
| 912125cb-6738-4694-9657-81e7f6a5c2da | 布披風 | equipment | D | garment |  | STR+1 VIT+1 | none |
| 9fc5e65a-269b-429c-9cd9-5fd9a00f977a | 智紋布披風 | equipment | D | garment |  | VIT+1 INT+1 | none |
| e785d724-1988-435e-a705-345da963d5c4 | 迅紋布披肩 | equipment | D | garment |  | VIT+1 DEX+1 | none |
| af191f1f-f4ed-4728-991f-60757f1eb041 | 鬥紋布披肩 | equipment | D | garment |  | STR+1 VIT+1 | none |
| a91fab15-a786-490a-ae7f-6ecd536febb1 | 布口罩 | equipment | D | head_low |  | STR+1 VIT+1 | none |
| ee223bf7-986d-44f3-be07-9cf7ea8b9cfa | 智紋布口飾 | equipment | D | head_low |  | VIT+1 INT+1 | none |
| 5608761a-e8cb-44bc-91d0-449efff03d1e | 迅紋布面罩 | equipment | D | head_low |  | VIT+1 DEX+1 | none |
| 292b581b-f464-4a12-b9a4-8a199c3a580e | 鬥紋布面甲 | equipment | D | head_low |  | STR+1 VIT+1 | none |
| 51f1e217-7668-4810-87af-1c523dbd8d14 | 新手護目鏡 | equipment | D | head_mid |  | STR+1 VIT+1 | none |
| cd5175ba-66bd-4719-a316-b1de5540a677 | 智紋布鏡片 | equipment | D | head_mid |  | INT+1 DEX+1 | none |
| 3f8e801b-7d07-461f-bd4b-c1860f136c4a | 迅紋布護目 | equipment | D | head_mid |  | INT+1 DEX+1 | none |
| b8e74b56-2662-4e9d-9bfa-8a74009b7e86 | 鬥紋布護目 | equipment | D | head_mid |  | STR+1 DEX+1 | none |
| 7bdf0277-dcd5-4173-b3ff-d93ccaa9e293 | 布帽 | equipment | D | head_top |  | AGI+1 VIT+1 | none |
| b78aed5f-8887-4a89-aa00-5d441ca6d63f | 智紋布帽 | equipment | D | head_top |  | VIT+1 INT+1 | none |
| 7a438607-fb9e-4f31-baf7-d3e0b0f2221c | 迅紋布帽 | equipment | D | head_top |  | AGI+1 DEX+1 | none |
| ca305d93-7609-4ed4-a00a-c748aedf8539 | 鬥紋布盔 | equipment | D | head_top |  | STR+1 VIT+1 | none |
| 4a7c2dd6-1d33-4613-a5aa-913924d12eed | 木盾 | equipment | D | shield |  | STR+1 VIT+1 | none |
| a318a9e7-6b68-47da-b3b6-24488eaa05b7 | 木製短匕(副手) | equipment | D | shield | offhand_dagger | AGI+1 | none |
| d8c97439-b3f6-488b-8e69-97b4dacf3e2a | 布鞋 | equipment | D | shoes |  | STR+1 VIT+1 | none |
| 912afa75-bfcc-4788-a42c-cf099dc209c3 | 智紋布靴 | equipment | D | shoes |  | VIT+1 INT+1 | none |
| f6ba24ae-c749-4daa-a6aa-bfed255f1807 | 迅紋布靴 | equipment | D | shoes |  | VIT+1 DEX+1 | none |
| 7cf9a5d3-9287-4da6-b944-a5d616b5bdd7 | 鬥紋布靴 | equipment | D | shoes |  | STR+1 VIT+1 | none |
| goblin-card | 哥布卡 | equipment | D | special |  |  | none |
| daishi-b-card | 大史(B)卡 | equipment | D | special |  |  | none |
| monster-card-19fecf53-1ee1-48bc-a097-42bccbe12227 | 大野兔(B)卡 | equipment | D | special |  |  | none |
| monster-card-92974d12-fd4d-4482-8ea7-171712ae894c | 小史(中)卡 | equipment | D | special |  |  | none |
| xiaoshi-small-card | 小史(小)卡 | equipment | D | special |  |  | none |
| monster-card-c39bdddd-a33d-4e34-8019-d17020a8083b | 小史卡 | equipment | D | special |  |  | none |
| xiaolang-card | 小狼卡 | equipment | D | special |  |  | none |
| npc-card-npc-ch1-staff | 工作人員卡 | equipment | D | special |  | VIT+2 | none |
| stone-card | 石頭卡 | equipment | D | special |  |  | none |
| green-wolf-card | 綠野狼卡 | equipment | D | special |  |  | none |
| monster-card-5606a251-bea4-4d4c-bd37-d985a7d7a6d3 | 蘑菇怪卡 | equipment | D | special |  |  | none |
| npc-card-npc-ch1-passerby-a | 路人A卡 | equipment | D | special |  | STR+2 | none |
| npc-card-npc-ch1-passerby-b | 路人B卡 | equipment | D | special |  | DEX+1 LUK+1 | none |
| npc-card-npc-ch1-student | 路人學員卡 | equipment | D | special |  | INT+1 LUK+1 | none |
| monster-card-ac87e4b7-2c1c-4d6c-8fa8-c873fc26039f | 野兔卡 | equipment | D | special |  |  | none |
| grass-goblin-card | 青草地精卡 | equipment | D | special |  |  | none |
| companion-weapon-rabbit-d | 五戳蒸籠 | equipment | D | weapon | boss_rabbit | AGI+5 |  |
| companion-weapon-ribbon-d | 偷禮緞帶 | equipment | D | weapon | boss_ribbon | INT+5 |  |
| companion-weapon-midnight-d | 午夜銀鈴 | equipment | D | weapon | boss_midnight | INT+5 |  |
| companion-weapon-hutao-d | 四風雀牌 | equipment | D | weapon | boss_hutao | LUK+5 |  |
| companion-weapon-turtle-d | 島背潮甲 | equipment | D | weapon | boss_turtle | VIT+5 |  |
| 421196aa-83e4-4f2e-82f6-dc05077b115a | 木製匕首 | equipment | D | weapon | dagger | STR+1 AGI+3 | none |
| a56bd609-cf0b-4924-b724-891f221fc0b9 | 木製單手劍 | equipment | D | weapon | sword_1h | STR+3 | none |
| 4885e098-3624-4c6c-9eb9-e4b27c2fb5ab | 木製單手斧 | equipment | D | weapon | axe_1h | STR+2 LUK+1 | none |
| 6da9f4e6-aac1-4088-9000-7111fd4926b0 | 木製單手槌 | equipment | D | weapon | mace_1h | STR+2 VIT+1 | none |
| e986b09f-aad4-4a1a-8db8-1219ad238fa3 | 木製單手法杖 | equipment | D | weapon | staff_1h | INT+2 DEX+1 | none |
| d95a76a8-79ab-4dc7-ab07-82a39dbb5912 | 木製弓 | equipment | D | weapon | bow | AGI+1 DEX+2 | none |
| ce6f0608-2750-47b4-aa26-14d9c1aa0f4c | 木製雙手劍 | equipment | D | weapon | sword_2h | STR+6 | none |
| 2271e23c-9648-430e-944b-cea2107ee8ec | 木製雙手斧 | equipment | D | weapon | axe_2h | STR+5 LUK+1 | none |
| 2fcf7576-4e74-4280-b1e6-0d7da7b58dda | 木製雙手槌 | equipment | D | weapon | mace_2h | STR+5 VIT+1 | none |
| e3794447-e19d-41a2-9b0a-c5050dcdd9ea | 木製雙手法杖 | equipment | D | weapon | staff_2h | INT+5 LUK+1 | none |
| 7cce6865-9993-4d74-a255-e108d2f38e08 | 木製骰子 | equipment | D | weapon | dice | AGI+1 LUK+2 | none |
| companion-weapon-elder-d | 焚天逆鱗 | equipment | D | weapon | boss_elder | STR+5 |  |
| companion-weapon-steel-d | 爐心鋼槌 | equipment | D | weapon | boss_steel | STR+5 |  |
| companion-weapon-fang-d | 獄焰牙套 | equipment | D | weapon | boss_fang | AGI+5 |  |
| companion-weapon-slime-king-d | 蓄雷王冠 | equipment | D | weapon | boss_slime_king | INT+5 |  |
| s-final-steel_p-accessory_l | 古龍真銀・金戒指(左) | equipment | S | accessory_l |  | AGI+4 VIT+4 LUK+4 | none |
| s-final-sage-accessory_l | 智紋古龍真銀・金戒指(左) | equipment | S | accessory_l |  | INT+7 LUK+3 | none |
| s-final-swift-accessory_l | 迅紋古龍真銀・金戒指(左) | equipment | S | accessory_l |  | DEX+7 LUK+3 | none |
| metal-s-p-accessory_l | 鋼冕守戒(左) | equipment | S | accessory_l |  | AGI+4 VIT+4 LUK+4 | none |
| metal-s-m-accessory_l | 鋼冕核戒(左) | equipment | S | accessory_l |  | INT+7 LUK+3 | none |
| s-final-might-accessory_l | 鬥紋古龍真銀・金戒指(左) | equipment | S | accessory_l |  | STR+7 LUK+3 | none |
| s-final-steel_p-accessory_r | 古龍真銀・金戒指(右) | equipment | S | accessory_r |  | AGI+4 VIT+4 LUK+4 | none |
| s-final-sage-accessory_r | 智紋古龍真銀・金戒指(右) | equipment | S | accessory_r |  | INT+7 LUK+3 | none |
| s-final-swift-accessory_r | 迅紋古龍真銀・金戒指(右) | equipment | S | accessory_r |  | STR+3 DEX+7 | none |
| metal-s-m-accessory_r | 鋼冕磁戒(右) | equipment | S | accessory_r |  | INT+7 LUK+3 | none |
| metal-s-p-accessory_r | 鋼冕鋒戒(右) | equipment | S | accessory_r |  | AGI+4 VIT+4 LUK+4 | none |
| s-final-might-accessory_r | 鬥紋古龍真銀・金戒指(右) | equipment | S | accessory_r |  | STR+7 LUK+3 | none |
| s-legend-thirst | 對鮮血的渴望 | equipment | S | anchor |  |  | none |
| s-legend-timelord | 時間管理大師 | equipment | S | anchor |  |  | none |
| s-legend-endure | 沒苦硬吃 | equipment | S | anchor |  |  | none |
| s-legend-linger | 滯・後勢之刃 | equipment | S | anchor |  |  | none |
| s-legend-resonance | 繫・初鳴之晶 | equipment | S | anchor |  |  | none |
| s-legend-bond | 繫絆・共鳴之鏈 | equipment | S | anchor |  |  | none |
| s-legend-saint | 聖人就是比拳頭大小 | equipment | S | anchor |  |  | none |
| s-legend-burst | 驟・先機之刃 | equipment | S | anchor |  |  | none |
| s-legend-dice | 骰・命運之輪 | equipment | S | anchor |  |  | none |
| s-final-steel_p-armor | 古龍真銀・鋼鐵甲 | equipment | S | armor |  | STR+6 VIT+13 DEX+3 | none |
| s-final-sage-armor | 智紋古龍真銀・鋼鐵袍 | equipment | S | armor |  | VIT+7 INT+13 DEX+1 | none |
| s-final-swift-armor | 迅紋古龍真銀・鋼鐵甲 | equipment | S | armor |  | AGI+1 VIT+13 DEX+7 | none |
| metal-s-m-armor | 鋼冕法袍 | equipment | S | armor |  | VIT+7 INT+13 DEX+1 | none |
| metal-s-p-armor | 鋼冕重甲 | equipment | S | armor |  | STR+6 VIT+13 DEX+3 | none |
| s-final-might-armor | 鬥紋古龍真銀・鋼鐵甲 | equipment | S | armor |  | STR+6 VIT+13 LUK+3 | none |
| s-final-steel_p-garment | 古龍真銀・鋼鐵披風 | equipment | S | garment |  | AGI+1 VIT+15 | none |
| s-final-sage-garment | 智紋古龍真銀・鋼鐵披風 | equipment | S | garment |  | VIT+10 INT+7 | none |
| s-final-swift-garment | 迅紋古龍真銀・鋼鐵披肩 | equipment | S | garment |  | VIT+10 DEX+7 | none |
| metal-s-m-garment | 鋼冕法披 | equipment | S | garment |  | VIT+10 INT+7 | none |
| metal-s-p-garment | 鋼冕肩披 | equipment | S | garment |  | AGI+1 VIT+15 | none |
| s-final-might-garment | 鬥紋古龍真銀・鋼鐵披肩 | equipment | S | garment |  | STR+7 VIT+10 | none |
| s-final-steel_p-head_low | 古龍真銀・鋼鐵口罩 | equipment | S | head_low |  | STR+3 VIT+13 | none |
| s-final-sage-head_low | 智紋古龍真銀・鋼鐵口飾 | equipment | S | head_low |  | VIT+10 INT+6 LUK+4 | none |
| s-final-swift-head_low | 迅紋古龍真銀・鋼鐵面罩 | equipment | S | head_low |  | VIT+10 DEX+6 LUK+4 | none |
| metal-s-m-head_low | 鋼冕口飾 | equipment | S | head_low |  | VIT+10 INT+6 LUK+4 | none |
| metal-s-p-head_low | 鋼冕面甲 | equipment | S | head_low |  | STR+3 VIT+13 | none |
| s-final-might-head_low | 鬥紋古龍真銀・鋼鐵面甲 | equipment | S | head_low |  | STR+6 VIT+10 LUK+4 | none |
| s-final-steel_p-head_mid | 古龍真銀・鋼鐵護目鏡 | equipment | S | head_mid |  | STR+4 VIT+14 | none |
| s-final-sage-head_mid | 智紋古龍真銀・鋼鐵鏡片 | equipment | S | head_mid |  | VIT+7 INT+7 DEX+4 | none |
| s-final-swift-head_mid | 迅紋古龍真銀・鋼鐵護目 | equipment | S | head_mid |  | VIT+7 DEX+11 | none |
| metal-s-m-head_mid | 鋼冕晶鏡 | equipment | S | head_mid |  | VIT+7 INT+7 DEX+4 | none |
| metal-s-p-head_mid | 鋼冕護目 | equipment | S | head_mid |  | STR+4 VIT+14 | none |
| s-final-might-head_mid | 鬥紋古龍真銀・鋼鐵護目 | equipment | S | head_mid |  | STR+4 VIT+7 DEX+7 | none |
| s-final-steel_p-head_top | 古龍真銀・鋼鐵帽 | equipment | S | head_top |  | STR+4 VIT+11 DEX+3 | none |
| s-final-sage-head_top | 智紋古龍真銀・鋼鐵帽 | equipment | S | head_top |  | VIT+7 INT+11 | none |
| s-final-swift-head_top | 迅紋古龍真銀・鋼鐵帽 | equipment | S | head_top |  | VIT+7 DEX+11 | none |
| metal-s-p-head_top | 鋼冕戰盔 | equipment | S | head_top |  | STR+4 VIT+11 DEX+3 | none |
| metal-s-m-head_top | 鋼冕法冠 | equipment | S | head_top |  | VIT+7 INT+11 | none |
| s-final-might-head_top | 鬥紋古龍真銀・鋼鐵盔 | equipment | S | head_top |  | STR+11 VIT+7 | none |
| hutao-wind-shield | 北風・四喜雀盾 | equipment | S | shield |  | STR+3 VIT+12 DEX+3 | none |
| s-final-book | 古龍真銀・秘銀法典 | equipment | S | shield |  | INT+4 DEX+8 LUK+6 | none |
| s-final-shield | 古龍真銀・秘銀盾 | equipment | S | shield |  | STR+6 VIT+11 DEX+3 | none |
| hutao-wind-offhand-sword | 對子・雙風脇差 | equipment | S | shield | offhand_sword | STR+6 AGI+3 VIT+3 | none |
| hutao-wind-offhand-dagger | 暗刻・羽切短刃 | equipment | S | shield | offhand_dagger | AGI+7 DEX+2 LUK+3 | none |
| metal-s-offhand_dagger | 鋼冕副刃 | equipment | S | shield | offhand_dagger | AGI+13 LUK+4 | none |
| metal-s-shield | 鋼冕壁盾 | equipment | S | shield |  | STR+6 VIT+11 DEX+3 | none |
| metal-s-book | 鋼冕術典 | equipment | S | shield |  | INT+4 DEX+8 LUK+6 | none |
| s-final-steel_p-shoes | 古龍真銀・鋼鐵靴 | equipment | S | shoes |  | AGI+7 VIT+11 | none |
| s-final-sage-shoes | 智紋古龍真銀・鋼鐵靴 | equipment | S | shoes |  | VIT+10 INT+8 | none |
| s-final-swift-shoes | 迅紋古龍真銀・鋼鐵靴 | equipment | S | shoes |  | VIT+10 DEX+8 | none |
| metal-s-p-shoes | 鋼冕戰靴 | equipment | S | shoes |  | AGI+7 VIT+11 | none |
| metal-s-m-shoes | 鋼冕法靴 | equipment | S | shoes |  | VIT+10 INT+8 | none |
| s-final-might-shoes | 鬥紋古龍真銀・鋼鐵靴 | equipment | S | shoes |  | STR+8 VIT+10 | none |
| monster-card-northwind-hutao | 北風雀神・胡桃卡 | equipment | S | special |  |  | none |
| monster-card-christmas-midnight | 午夜鈴姬卡 | equipment | S | special |  |  | none |
| monster-card-island-turtle | 島島龜王卡 | equipment | S | special |  | VIT+3 | none |
| monster-card-mantou-rabbit | 爆走饅頭兔卡 | equipment | S | special |  |  | none |
| hutao-wind-mace-1h | 一發・雀音戰錘 | equipment | S | weapon | mace_1h | STR+12 VIT+5 DEX+2 | none |
| companion-weapon-rabbit-s | 五戳蒸籠 | equipment | S | weapon | boss_rabbit | AGI+24 |  |
| companion-weapon-ribbon-s | 偷禮緞帶 | equipment | S | weapon | boss_ribbon | INT+24 |  |
| christmas-sword_1h | 冬青禮劍 | equipment | S | weapon | sword_1h | STR+14 AGI+3 LUK+2 | none |
| christmas-bow | 冬青結弓 | equipment | S | weapon | bow | AGI+5 DEX+15 LUK+3 | none |
| hutao-wind-staff-2h | 北場・雀神長杖 | equipment | S | weapon | staff_2h | VIT+4 INT+15 DEX+4 | none |
| christmas-staff_2h | 午夜星杖 | equipment | S | weapon | staff_2h | VIT+4 INT+15 DEX+4 | none |
| companion-weapon-midnight-s | 午夜銀鈴 | equipment | S | weapon | boss_midnight | INT+24 |  |
| hutao-wind-sword-2h | 四喜・北天巨劍 | equipment | S | weapon | sword_2h | STR+18 AGI+3 VIT+4 | none |
| companion-weapon-hutao-s | 四風雀牌 | equipment | S | weapon | boss_hutao | LUK+24 |  |
| christmas-mace_1h | 報時鈴槌 | equipment | S | weapon | mace_1h | STR+12 VIT+5 DEX+2 | none |
| s-dragon-axe_2h | 屠龍巨斧 | equipment | S | weapon | axe_2h | STR+20 LUK+5 | none |
| companion-weapon-turtle-s | 島背潮甲 | equipment | S | weapon | boss_turtle | VIT+24 |  |
| hutao-wind-axe-2h | 嶺上・裂空巨斧 | equipment | S | weapon | axe_2h | STR+18 VIT+3 LUK+4 | none |
| christmas-sword_2h | 平安夜巨劍 | equipment | S | weapon | sword_2h | STR+18 AGI+3 VIT+4 | none |
| s-dragon-sword_1h | 幼龍牙劍 | equipment | S | weapon | sword_1h | STR+19 | none |
| s-dragon-dice | 幼龍骨骰 | equipment | S | weapon | dice | AGI+4 LUK+19 | none |
| beach-s-sword | 怒濤斬浪劍 | equipment | S | weapon | sword_1h | STR+14 AGI+3 LUK+2 | none |
| christmas-axe_1h | 拆禮手斧 | equipment | S | weapon | axe_1h | STR+13 VIT+2 LUK+4 | none |
| hutao-wind-dagger | 搶槓・燕返匕首 | equipment | S | weapon | dagger | STR+4 AGI+11 LUK+4 | none |
| hutao-wind-axe-1h | 斷么・翠嵐手斧 | equipment | S | weapon | axe_1h | STR+13 VIT+2 LUK+4 | none |
| christmas-axe_2h | 星夜斷鐘斧 | equipment | S | weapon | axe_2h | STR+18 VIT+3 LUK+4 | none |
| hutao-wind-staff-1h | 東場・青龍法杖 | equipment | S | weapon | staff_1h | VIT+4 INT+11 DEX+4 | none |
| hutao-wind-sword-1h | 東風・青龍雀劍 | equipment | S | weapon | sword_1h | STR+14 AGI+3 LUK+2 | none |
| hutao-wind-mace-2h | 海底・北冥巨槌 | equipment | S | weapon | mace_2h | STR+17 AGI+3 VIT+5 | none |
| beach-s-dagger | 深潮魚骨匕首 | equipment | S | weapon | dagger | STR+4 AGI+11 LUK+4 | none |
| beach-s-staff-1h | 潮心珊瑚杖 | equipment | S | weapon | staff_1h | VIT+4 INT+11 DEX+4 | none |
| beach-s-mace-1h | 潮核碎甲錘 | equipment | S | weapon | mace_1h | STR+12 VIT+5 DEX+2 | none |
| companion-weapon-elder-s | 焚天逆鱗 | equipment | S | weapon | boss_elder | STR+24 |  |
| companion-weapon-steel-s | 爐心鋼槌 | equipment | S | weapon | boss_steel | STR+24 |  |
| fire-s-wpn-mace_2h | 獄焰・崩地槌 | equipment | S | weapon | mace_2h | STR+20 VIT+5 | none |
| fire-s-wpn-axe_1h | 獄焰・撕裂手斧 | equipment | S | weapon | axe_1h | STR+14 LUK+5 | none |
| fire-s-wpn-bow | 獄焰・炎狼獵弓 | equipment | S | weapon | bow | AGI+4 DEX+19 | none |
| fire-s-wpn-dice | 獄焰・炎狼骰 | equipment | S | weapon | dice | AGI+4 LUK+19 | none |
| fire-s-wpn-axe_2h | 獄焰・焚天巨斧 | equipment | S | weapon | axe_2h | STR+20 LUK+5 | none |
| fire-s-wpn-staff_2h | 獄焰・煉獄長杖 | equipment | S | weapon | staff_2h | INT+19 DEX+4 | none |
| fire-s-wpn-sword_1h | 獄焰・狼牙劍 | equipment | S | weapon | sword_1h | STR+19 | none |
| fire-s-wpn-dagger | 獄焰・狼牙短刃 | equipment | S | weapon | dagger | STR+4 AGI+15 | none |
| fire-s-wpn-mace_1h | 獄焰・碎顱槌 | equipment | S | weapon | mace_1h | STR+14 VIT+5 | none |
| fire-s-wpn-sword_2h | 獄焰・裂天巨劍 | equipment | S | weapon | sword_2h | STR+25 | none |
| fire-s-wpn-staff_1h | 獄焰・魂焚法杖 | equipment | S | weapon | staff_1h | INT+14 DEX+5 | none |
| companion-weapon-fang-s | 獄焰牙套 | equipment | S | weapon | boss_fang | AGI+24 |  |
| mithril-s-wpn-dagger | 真銀匕首 | equipment | S | weapon | dagger | STR+4 AGI+15 | none |
| mithril-s-wpn-sword_1h | 真銀單手劍 | equipment | S | weapon | sword_1h | STR+19 | none |
| mithril-s-wpn-axe_1h | 真銀單手斧 | equipment | S | weapon | axe_1h | STR+14 LUK+5 | none |
| mithril-s-wpn-mace_1h | 真銀單手槌 | equipment | S | weapon | mace_1h | STR+14 VIT+5 | none |
| mithril-s-wpn-staff_1h | 真銀單手法杖 | equipment | S | weapon | staff_1h | INT+14 DEX+5 | none |
| mithril-s-wpn-bow | 真銀弓 | equipment | S | weapon | bow | AGI+4 DEX+19 | none |
| mithril-s-wpn-sword_2h | 真銀雙手劍 | equipment | S | weapon | sword_2h | STR+25 | none |
| mithril-s-wpn-axe_2h | 真銀雙手斧 | equipment | S | weapon | axe_2h | STR+20 LUK+5 | none |
| mithril-s-wpn-mace_2h | 真銀雙手槌 | equipment | S | weapon | mace_2h | STR+20 VIT+5 | none |
| mithril-s-wpn-staff_2h | 真銀雙手法杖 | equipment | S | weapon | staff_2h | INT+19 DEX+4 | none |
| mithril-s-wpn-dice | 真銀骰子 | equipment | S | weapon | dice | AGI+4 LUK+19 | none |
| beach-s-mace | 碎島巨槌 | equipment | S | weapon | mace_2h | STR+17 AGI+3 VIT+5 | none |
| beach-s-axe-1h | 礁甲破浪斧 | equipment | S | weapon | axe_1h | STR+13 VIT+2 LUK+4 | none |
| beach-s-bow | 穿潮海天弓 | equipment | S | weapon | bow | AGI+5 DEX+15 LUK+3 | none |
| hutao-wind-bow | 立直・破風長弓 | equipment | S | weapon | bow | AGI+5 DEX+15 LUK+3 | none |
| christmas-staff_1h | 糖杖指揮棒 | equipment | S | weapon | staff_1h | VIT+4 INT+11 DEX+4 | none |
| christmas-dagger | 緞尾短刃 | equipment | S | weapon | dagger | STR+4 AGI+11 LUK+4 | none |
| christmas-dice | 聖夜驚喜骰 | equipment | S | weapon | dice | AGI+4 DEX+4 LUK+15 | none |
| hutao-wind-dice | 自摸・四風骰 | equipment | S | weapon | dice | AGI+4 DEX+4 LUK+15 | none |
| companion-weapon-slime-king-s | 蓄雷王冠 | equipment | S | weapon | boss_slime_king | INT+24 |  |
| s-dragon-axe_1h | 裂龍手斧 | equipment | S | weapon | axe_1h | STR+14 LUK+5 | none |
| metal-s-weapon-sword_2h | 鋼冕巨劍 | equipment | S | weapon | sword_2h | STR+25 | none |
| metal-s-weapon-axe_2h | 鋼冕巨斧 | equipment | S | weapon | axe_2h | STR+20 LUK+5 | none |
| metal-s-weapon-axe_1h | 鋼冕戰斧 | equipment | S | weapon | axe_1h | STR+14 LUK+5 | none |
| metal-s-weapon-mace_1h | 鋼冕戰槌 | equipment | S | weapon | mace_1h | STR+14 VIT+5 | none |
| metal-s-weapon-bow | 鋼冕獵弓 | equipment | S | weapon | bow | AGI+4 DEX+19 | none |
| metal-s-weapon-dagger | 鋼冕短刃 | equipment | S | weapon | dagger | STR+4 AGI+15 | none |
| metal-s-weapon-staff_1h | 鋼冕短杖 | equipment | S | weapon | staff_1h | INT+14 DEX+5 | none |
| metal-s-weapon-mace_2h | 鋼冕重槌 | equipment | S | weapon | mace_2h | STR+20 VIT+5 | none |
| metal-s-weapon-sword_1h | 鋼冕長劍 | equipment | S | weapon | sword_1h | STR+19 | none |
| metal-s-weapon-staff_2h | 鋼冕長杖 | equipment | S | weapon | staff_2h | INT+19 DEX+4 | none |
| metal-s-weapon-dice | 鋼冕骰子 | equipment | S | weapon | dice | AGI+4 LUK+19 | none |
| beach-s-sword-2h | 鎮潮斷海巨劍 | equipment | S | weapon | sword_2h | STR+18 AGI+3 VIT+4 | none |
| christmas-mace_2h | 鐘樓大槌 | equipment | S | weapon | mace_2h | STR+17 AGI+3 VIT+5 | none |
| beach-s-axe-2h | 開島裂海巨斧 | equipment | S | weapon | axe_2h | STR+18 VIT+3 LUK+4 | none |
| rabbit-dagger | 鬱兔・兔牙匕首 | equipment | S | weapon | dagger | STR+4 AGI+11 LUK+4 | none |
| rabbit-dice | 鬱兔・月兔骰 | equipment | S | weapon | dice | AGI+4 DEX+4 LUK+15 | none |
| rabbit-axe_1h | 鬱兔・月牙手斧 | equipment | S | weapon | axe_1h | STR+13 VIT+2 LUK+4 | none |
| rabbit-bow | 鬱兔・月耳長弓 | equipment | S | weapon | bow | AGI+5 DEX+15 LUK+3 | none |
| rabbit-axe_2h | 鬱兔・破籠巨斧 | equipment | S | weapon | axe_2h | STR+18 VIT+3 LUK+4 | none |
| rabbit-staff_2h | 鬱兔・紫霧長杖 | equipment | S | weapon | staff_2h | VIT+4 INT+15 DEX+4 | none |
| rabbit-mace_2h | 鬱兔・蒸氣巨槌 | equipment | S | weapon | mace_2h | STR+17 AGI+3 VIT+5 | none |
| rabbit-sword_2h | 鬱兔・蒸籠巨劍 | equipment | S | weapon | sword_2h | STR+18 AGI+3 VIT+4 | none |
| rabbit-staff_1h | 鬱兔・軟雲杖 | equipment | S | weapon | staff_1h | VIT+4 INT+11 DEX+4 | none |
| rabbit-sword_1h | 鬱兔・饅月劍 | equipment | S | weapon | sword_1h | STR+14 AGI+3 LUK+2 | none |
| rabbit-mace_1h | 鬱兔・饅頭錘 | equipment | S | weapon | mace_1h | STR+12 VIT+5 DEX+2 | none |
| s-dragon-bow | 龍筋獵弓 | equipment | S | weapon | bow | AGI+4 DEX+19 | none |
| s-dragon-staff_2h | 龍脈長杖 | equipment | S | weapon | staff_2h | INT+19 DEX+4 | none |
| s-dragon-sword_2h | 龍脊巨劍 | equipment | S | weapon | sword_2h | STR+25 | none |
| s-dragon-staff_1h | 龍語法杖 | equipment | S | weapon | staff_1h | INT+14 DEX+5 | none |
| s-dragon-mace_1h | 龍顎戰錘 | equipment | S | weapon | mace_1h | STR+14 VIT+5 | none |
| s-dragon-mace_2h | 龍骨碎天槌 | equipment | S | weapon | mace_2h | STR+20 VIT+5 | none |
| s-dragon-dagger | 龍鱗短刃 | equipment | S | weapon | dagger | STR+4 AGI+15 | none |
| beach-s-dice | 龜島命運骰 | equipment | S | weapon | dice | AGI+4 DEX+4 LUK+15 | none |
| beach-s-staff | 龜王燈籠杖 | equipment | S | weapon | staff_2h | VIT+4 INT+15 DEX+4 | none |
| job_elementalist_t2_v1 | 元素師徽章 | job_badge |  | job_eq |  | VIT+3 INT+7 DEX+2 | none |
| job_sage_t2_v1 | 兵聖徽章 | job_badge |  | job_eq |  | AGI+3 INT+5 DEX+4 | none |
| job_swordsman_v1 | 劍士徽章 | job_badge |  | job_eq |  | STR+2 VIT+3 DEX+2 | none |
| job_swordoni_t2_v1 | 劍鬼徽章 | job_badge |  | job_eq |  | STR+7 VIT+3 DEX+2 | none |
| job_minstrel_t2_v1 | 吟遊詩人徽章 | job_badge |  | job_eq |  | AGI+4 DEX+5 LUK+3 | none |
| job_archer_v1 | 弓箭手徽章 | job_badge |  | job_eq |  | AGI+1 DEX+5 LUK+2 | none |
| job_shadowdancer_t2_v1 | 影舞者徽章 | job_badge |  | job_eq |  | AGI+7 DEX+3 LUK+2 | none |
| job_warrior_v1 | 戰士徽章 | job_badge |  | job_eq |  | STR+4 VIT+1 LUK+2 | none |
| job_healer_v1 | 治療師徽章 | job_badge |  | job_eq |  | VIT+2 INT+4 DEX+2 | none |
| job_mage_v1 | 法師徽章 | job_badge |  | job_eq |  | VIT+1 INT+5 LUK+2 | none |
| job_berserker_t2_v1 | 狂戰士徽章 | job_badge |  | job_eq |  | STR+7 VIT+4 LUK+1 | none |
| job_rogue_v1 | 盜賊徽章 | job_badge |  | job_eq |  | AGI+4 DEX+2 LUK+2 | none |
| job_spiritthief_t2_v1 | 盜靈徽章 | job_badge |  | job_eq |  | AGI+6 DEX+3 LUK+3 | none |
| job_dwarf_warrior_v1 | 矮人戰士徽章 | job_badge |  | job_eq |  | STR+1 VIT+5 DEX+2 | none |
| job_dwarflord_t2_v1 | 矮人戰士長徽章 | job_badge |  | job_eq |  | STR+3 VIT+7 DEX+2 | none |
| job_sniper_t2_v1 | 神射手徽章 | job_badge |  | job_eq |  | STR+2 AGI+3 DEX+7 | none |
| job_barrier_mage_v1 | 結界師徽章 | job_badge |  | job_eq |  | VIT+3 INT+3 DEX+2 | none |
| job_holyblade_t2_v1 | 聖劍士徽章 | job_badge |  | job_eq |  | STR+5 VIT+5 DEX+2 | none |
| job_sanctum_t2_v1 | 聖域師徽章 | job_badge |  | job_eq |  | AGI+3 VIT+5 INT+4 | none |
| job_spiritmaster_t2_v1 | 聖靈師徽章 | job_badge |  | job_eq |  | VIT+5 INT+5 DEX+2 | none |
| job_bard_v1 | 詩人徽章 | job_badge |  | job_eq |  | AGI+2 DEX+4 LUK+2 | none |
| job_gambler_v1 | 賭徒徽章 | job_badge |  | job_eq |  | AGI+2 DEX+1 LUK+5 | none |
| job_dicegod_t2_v1 | 賭神徽章 | job_badge |  | job_eq |  | AGI+4 DEX+3 LUK+5 | none |
| job_tactician_v1 | 軍師徽章 | job_badge |  | job_eq |  | AGI+4 INT+2 DEX+2 | none |
| christmas-ribbon-spool | 冬青緞帶 | material |  |  |  |  | none |
| christmas-bell-shard | 銀鈴碎片 | material |  |  |  |  | none |
| boss-shard-general | 古城將軍碎片 | material | A |  |  |  |  |
| boss-shard-golem | 城堡魔像碎片 | material | A |  |  |  |  |
| boss-shard-slime | 大史碎片 | material | A |  |  |  |  |
| boss-shard-ruin | 廢都魔王碎片 | material | A |  |  |  |  |
| boss-shard-flame | 煉獄烈焰狼王碎片 | material | A |  |  |  |  |
| boss-shard-foreman | 礦城監造者碎片 | material | A |  |  |  |  |
| boss-shard-mira | 米拉桑碎片 | material | A |  |  |  |  |
| boss-shard-mist | 霧隱守護者碎片 | material | A |  |  |  |  |
| boss-shard-dragon | 龍王碎片 | material | A |  |  |  |  |
| boss-shard-hutao | 北風雀神・胡桃碎片 | material | S |  |  |  |  |
| boss-shard-midnight | 午夜鈴姬碎片 | material | S |  |  |  |  |
| boss-shard-elder | 古龍王碎片 | material | S |  |  |  |  |
| boss-shard-fang | 地獄狼牙王碎片 | material | S |  |  |  |  |
| boss-shard-slime-king | 大史王碎片 | material | S |  |  |  |  |
| boss-shard-turtle | 島島龜王碎片 | material | S |  |  |  |  |
| boss-shard-rabbit | 爆走饅頭兔碎片 | material | S |  |  |  |  |
| boss-shard-ribbon | 諾艾菈碎片 | material | S |  |  |  |  |
| boss-shard-steel | 鎧冕王・赫鋼碎片 | material | S |  |  |  |  |
| pet-egg-tree-spirit | 樹靈蛋 | pet_egg |  |  |  |  | none |
| pet-egg-ember-crow | 炙炎鴉蛋 | pet_egg |  |  |  |  | none |
| pet-egg-cinder-lizard | 焦炎蜥蛋 | pet_egg |  |  |  |  | none |
| pet-egg-panther | 獵豹蛋 | pet_egg |  |  |  |  | none |
| pet-egg-crab | 甲蟹蛋 | pet_egg |  |  |  |  | none |
| pet-egg-gargoyle | 石像鬼蛋 | pet_egg |  |  |  |  | none |
| pet-egg-sulfur-bat | 硫火蝠蛋 | pet_egg |  |  |  |  | none |
| 1fb1f325-7d73-43c7-a55f-3f51752870b0 | 神秘史萊姆蛋 | pet_egg |  |  |  |  | none |
| 27c8b251-42c7-42cf-98a3-ee40408503db | 神秘狼牙蛋 | pet_egg |  |  |  |  | none |
| 14205225-0e0f-4d83-8908-5d24f781bd69 | 神秘龍蛋 | pet_egg |  |  |  |  | none |
| pet-egg-pangolin | 穿山獸蛋 | pet_egg |  |  |  |  | none |
| pet-egg-mushroom | 蘑菇蛋 | pet_egg |  |  |  |  | none |
| pet-egg-hare | 野兔蛋 | pet_egg |  |  |  |  | none |
| pet-egg-scrap-mouse | 鐵屑鼠蛋 | pet_egg |  |  |  |  | none |
| pet-egg-mist-spider | 霧蛛蛋 | pet_egg |  |  |  |  | none |

## Quests

| 分類 | 排序 | 任務 | Metric | 目標 | 狀態 | 獎勵 | 說明 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| daily | 10 | 每日冒險 | battle_count | 30 | 停用 | 1000 金幣 | 本日累積30次出戰。 |
| daily | 10 | 每日出戰 5 次 | battle_count | 5 | 停用 | 250 金幣 + 120 EXP |  |
| daily | 10 | 雪徑巡行 | battle_count | 30 | 啟用 |  | 出戰 30 次。 |
| daily | 20 | 每日討伐 | battle_win | 20 | 停用 | 1000 金幣 | 本日累積20場勝利。 |
| daily | 20 | 每日贏得 3 場 | battle_win | 3 | 停用 | 300 金幣 + 140 EXP |  |
| daily | 20 | 雪線討伐 | battle_win | 20 | 啟用 |  | 擊敗 20 隻怪物。 |
| daily | 30 | 每日報到 | checkin_count | 1 | 停用 | 1000 金幣 | 本日累積1次報到。 |
| daily | 30 | 每日累計 3000 傷害 | damage_total | 3000 | 停用 | 320 金幣 + 160 EXP |  |
| daily | 30 | 破霜一擊 | damage_total | 3000 | 啟用 |  | 累積造成 3,000 點傷害。 |
| daily | 40 | 整裝出發 | equip_count | 1 | 啟用 |  | 穿戴裝備 1 次。 |
| daily | 40 | 每日全清獎勵 | daily_complete_count | 3 | 停用 |  | 完成全部每日任務，領取記憶錨定卡包 ×1。 |
| daily | 40 | 每日完成打卡 | checkin_count | 1 | 停用 | 180 金幣 + 100 EXP |  |
| daily | 50 | 每日出戰 15 場 | battle_count | 15 | 停用 | 500 金幣 + 200 EXP | 每日出戰 15 場戰鬥。 |
| daily | 50 | 連擊熱身 | combo_count | 3 | 啟用 |  | 觸發連擊 3 次。 |
| daily | 60 | 冬日鍛造 | enhance_count | 1 | 啟用 |  | 成功強化裝備 1 次。 |
| daily | 60 | 每日全清獎勵 | daily_complete_count | 1 | 停用 | 記憶錨定卡包 | 完成上面全部每日任務後，領取 1 包記憶錨定卡包。 |
| daily | 70 | 30 分補給 | daily_score | 30 | 啟用 | 1000 金幣 | 累積 30 分。 |
| daily | 80 | 50 分補給 | daily_score | 50 | 啟用 |  | 累積 50 分。 |
| daily | 90 | 80 分補給 | daily_score | 80 | 啟用 | 2000 金幣 | 累積 80 分。 |
| daily | 100 | 初雪補給 | daily_score | 100 | 啟用 |  | 累積 100 分。 |
| job | 10 | 劍士試煉 | battle_with_sword | 10 | 啟用 | 500 金幣 + 劍士徽章 | 出現條件：Lv.10，基礎 STR + DEX > 10。進度武器：單手劍或雙手劍；使用指定武器出戰 10 次才會累積。獎勵：500 金幣與劍士徽章。 |
| job | 20 | 戰士試煉 | battle_with_axe | 10 | 啟用 | 500 金幣 + 戰士徽章 | 出現條件：Lv.10，基礎 STR + VIT > 10。進度武器：單手斧或雙手斧；使用指定武器出戰 10 次才會累積。獎勵：500 金幣與戰士徽章。 |
| job | 30 | 矮人戰士試煉 | battle_with_mace | 10 | 啟用 | 500 金幣 + 矮人戰士徽章 | 出現條件：Lv.10，基礎 VIT + STR > 10。進度武器：單手槌或雙手槌；使用指定武器出戰 10 次才會累積。獎勵：500 金幣與矮人戰士徽章。 |
| job | 40 | 盜賊試煉 | battle_with_dagger | 10 | 啟用 | 500 金幣 + 盜賊徽章 | 出現條件：Lv.10，基礎 AGI + DEX > 10。進度武器：匕首；使用指定武器出戰 10 次才會累積。獎勵：500 金幣與盜賊徽章。 |
| job | 50 | 法師試煉 | battle_with_staff | 10 | 啟用 | 500 金幣 + 法師徽章 | 出現條件：Lv.10，基礎 INT + AGI > 10。進度武器：雙手法杖；使用指定武器出戰 10 次才會累積。獎勵：500 金幣與法師徽章。 |
| job | 60 | 治療師試煉 | battle_with_staff | 10 | 啟用 | 500 金幣 + 治療師徽章 | 出現條件：Lv.10，基礎 INT + VIT > 10。進度武器：單手法杖；使用指定武器出戰 10 次才會累積。獎勵：500 金幣與治療師徽章。 |
| job | 70 | 弓箭手試煉 | battle_with_bow | 10 | 啟用 | 500 金幣 + 弓箭手徽章 | 出現條件：Lv.10，基礎 DEX + AGI > 10。進度武器：弓；使用指定武器出戰 10 次才會累積。獎勵：500 金幣與弓箭手徽章。 |
| job | 80 | 軍師試煉 | battle_count | 10 | 啟用 | 500 金幣 + 軍師徽章 | 軍師不挑武器，也不挑屬性——他只需要看得夠多。出戰累積場次即可完成。獎勵：軍師徽章。 |
| job | 80 | 軍師試煉 | battle_with_sword | 10 | 停用 | 500 金幣 + 軍師徽章 | （已由不綁武器版本取代） |
| job | 90 | 詩人試煉 | battle_with_bow | 10 | 啟用 | 500 金幣 + 詩人徽章 | 出現條件：Lv.10，基礎 DEX + AGI + LUK > 10。進度武器：弓；使用指定武器出戰 10 次才會累積。獎勵：500 金幣與詩人徽章。 |
| job | 100 | 結界師試煉 | battle_with_staff | 10 | 啟用 | 500 金幣 + 結界師徽章 | 出現條件：Lv.10，基礎 INT + VIT + DEX > 10。進度武器：單手法杖或雙手法杖；使用指定武器出戰 10 次才會累積。獎勵：500 金幣與結界師徽章。 |
| job | 110 | 賭徒試煉 | battle_with_dice | 10 | 啟用 | 500 金幣 + 賭徒徽章 | 出現條件：Lv.10，基礎 LUK + AGI > 10。進度武器：骰子；使用指定武器出戰 10 次才會累積。獎勵：500 金幣與賭徒徽章。 |
| job | 210 | 聖劍士試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 聖劍士徽章 | Lv.35 且持有劍士徽章時出現。領取需要：劍士徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗劍士徽章，換得聖劍士徽章。 |
| job | 211 | 劍鬼試煉 | t2_transfer | 1 | 停用 | 3000 金幣 + 劍鬼徽章 | Lv.35 且持有劍士徽章時出現。領取需要：劍士徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗劍士徽章，換得劍鬼徽章。 |
| job | 212 | 狂戰士試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 狂戰士徽章 | Lv.35 且持有戰士徽章時出現。領取需要：戰士徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗戰士徽章，換得狂戰士徽章。 |
| job | 213 | 矮人戰士長試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 矮人戰士長徽章 | Lv.35 且持有矮人戰士徽章時出現。領取需要：矮人戰士徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗矮人戰士徽章，換得矮人戰士長徽章。 |
| job | 214 | 影舞者試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 影舞者徽章 | Lv.35 且持有盜賊徽章時出現。領取需要：盜賊徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗盜賊徽章，換得影舞者徽章。 |
| job | 215 | 元素師試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 元素師徽章 | Lv.35 且持有法師徽章時出現。領取需要：法師徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗法師徽章，換得元素師徽章。 |
| job | 216 | 聖靈師試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 聖靈師徽章 | Lv.35 且持有治療師徽章時出現。領取需要：治療師徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗治療師徽章，換得聖靈師徽章。 |
| job | 217 | 神射手試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 神射手徽章 | Lv.35 且持有弓箭手徽章時出現。領取需要：弓箭手徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗弓箭手徽章，換得神射手徽章。 |
| job | 218 | 兵聖試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 兵聖徽章 | Lv.35 且持有軍師徽章時出現。領取需要：軍師徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗軍師徽章，換得兵聖徽章。 |
| job | 219 | 吟遊詩人試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 吟遊詩人徽章 | Lv.35 且持有詩人徽章時出現。領取需要：詩人徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗詩人徽章，換得吟遊詩人徽章。 |
| job | 220 | 聖域師試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 聖域師徽章 | Lv.35 且持有結界師徽章時出現。領取需要：結界師徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗結界師徽章，換得聖域師徽章。 |
| job | 221 | 賭神試煉 | t2_transfer | 1 | 啟用 | 3000 金幣 + 賭神徽章 | Lv.35 且持有賭徒徽章時出現。領取需要：賭徒徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗賭徒徽章，換得賭神徽章。 |
| job | 250 | 盜靈試煉 | t2_transfer | 1 | 停用 | 盜靈徽章 | Lv.35 且持有盜賊徽章時出現。領取需要：盜賊徽章熟練度 Lv.20，以及變更登記費 250,000 金幣（持有第 2 個二轉為 1,000,000、第 3 個起 3,000,000）。領取後消耗盜賊徽章，換得盜靈徽章。 |
| onboarding | 1 | 裝備任一裝備 1 次 | equip_count | 1 | 啟用 | 200 金幣 + 90 EXP + 木製單手斧 | 任意裝備一件裝備即可完成。 |
| onboarding | 2 | 首次出戰 | battle_count | 1 | 啟用 | 120 金幣 + 60 EXP + 木製單手劍 | 在新手村外的草叢戰鬥一次即可。 |
| onboarding | 3 | 完成 1 次打卡 | checkin_count | 1 | 啟用 | 150 金幣 + 60 EXP | 到打卡功能完成 1 次打卡即可。 |
| onboarding | 3 | 首次勝利 | battle_win | 1 | 啟用 | 180 金幣 + 90 EXP + 木盾 | 用任一武器打贏 1 場戰鬥即可。 |
| onboarding | 4 | 完成 1 次強化 | enhance_count | 1 | 啟用 | 240 金幣 + 120 EXP + 布披風 | 對任一裝備進行 1 次強化即可。 |
| onboarding | 5 | 完成直播綁定 | stream_bind_count | 1 | 啟用 | 200 金幣 + 80 EXP + 布帽 | 先完成直播綁定，讓系統認得你的直播帳號。 |
| onboarding | 40 | 累計造成 500 傷害 | damage_total | 500 | 啟用 | 200 金幣 + 100 EXP + 布衣 | 持續出戰、累積輸出，總傷害達到 500 即可。 |
| onboarding | 80 | 出戰 10 次 | battle_count | 10 | 啟用 | 400 金幣 + 160 EXP + 木製雙手劍 | 重複出戰累積到 10 次即可。 |
| onboarding | 90 | 成功連擊3次 | combo_count | 3 | 啟用 | 220 金幣 + 100 EXP + 木製匕首 | 建議使用匕首，連擊率最高；搭配高 AGI 會更容易累積連擊。 |
| onboarding | 100 | 成功迴避3次 | dodge_count | 3 | 啟用 | 220 金幣 + 100 EXP + 木製弓 | 提升 AGI，或使用弓這類偏閃躲的配置來提高迴避機會。 |
| onboarding | 110 | 成功格擋3次 | block_count | 3 | 啟用 | 220 金幣 + 100 EXP + 木製單手槌 | 裝備盾牌即可格擋；若想兼顧格擋後反擊，建議單手劍 + 盾。 |
| onboarding | 120 | 成功擊暈3次 | stun_count | 3 | 啟用 | 260 金幣 + 120 EXP + 木製雙手槌 | 建議使用槌類武器，尤其是雙手槌，擊暈機率更高。 |
| onboarding | 130 | 角色死亡3次 | death_count | 3 | 啟用 | 260 金幣 + 120 EXP | 在戰鬥中累積死亡 3 次即可。 |
| onboarding | 140 | 達成 Lv.10 並獲得職業徽章 | level_10_job_badge | 1 | 啟用 | 300 金幣 + 150 EXP | 升到 Lv.10，並獲得任一職業徽章即可完成。 |
| onboarding | 150 | 成功連擊20次 | combo_count | 20 | 啟用 | 500 金幣 + 220 EXP | 同樣建議用匕首，配合高 AGI 與持續輸出，較容易把連擊堆高。 |
| onboarding | 160 | 完成全部新手任務 | onboarding_complete_count | 1 | 啟用 | 屬性重製藥水 | 完成前面所有新手任務後，再回來領取最終獎勵。 |
| season | 10 | 夏季四天王 | kill_slime_king | 20 | 停用 | 夏季四天王 | 擊敗四方之王：大史王、古龍王、地獄狼牙王、島島龜王，各 5 隻。 |
| season | 10 | 踏雪尋星 | battle_win | 100 | 啟用 | 1000 金幣 | 擊敗 100 隻怪物。 |
| season | 20 | 雪原足跡 | battle_count | 500 | 啟用 | 3000 金幣 | 出戰 500 次。 |
| season | 30 | 雪行整備 | equip_count | 20 | 啟用 | 5000 金幣 | 穿戴裝備 20 次。 |
| season | 40 | 星火鍛造 | enhance_count | 25 | 啟用 | 5000 金幣 | 成功強化裝備 25 次。 |
| season | 50 | 破霜之光 | damage_total | 500000 | 啟用 | 10000 金幣 | 累積造成 500,000 點傷害。 |
| season | 60 | 聖夜討伐 | christmas_boss_clear | 10 | 啟用 |  | 參與擊敗午夜鈴姬 10 場。領取永久稱號與樂園星願券・五抽。 |
| season | 70 | 初雪引星人 | battle_win | 3000 | 啟用 | 10000 金幣 | 擊敗 3,000 隻怪物，取得本季永久紀念稱號「初雪引星人」。 |
| season | 80 | 冬日製藥 | winter_potion_craft | 20 | 啟用 |  | 親手製作復活藥水 10 瓶（大小合計），以及回復藥水（大）10 瓶。 |
| season | 90 | 千場征途 | battle_count | 1001 | 啟用 |  | 本季出戰超過 1,000 場（達到 1,001 場）。 |
| season | 100 | 初楓旅人 | battle_win | 100 | 停用 | 1000 金幣 + 初楓旅人 | 本季累積擊敗怪物 100 次。 |
| season | 110 | 楓紅百戰 | battle_win | 3000 | 停用 | 10000 金幣 + 楓紅百戰 | 本季累積擊敗怪物 3,000 次。 |
| season | 120 | 秋日常在 | autumn_checkin_days | 15 | 停用 | 3000 金幣 + 秋日常在 | 本季於 15 個不同日期完成報到；不需連續，同日跨平台只計一次。 |
| season | 130 | 紅葉煉成 | autumn_unique_a5 | 3 | 停用 | 5000 金幣 + 紅葉煉成 | 本季親自成功將 3 件不同的 A 級裝備強化至 +5；交易取得或同件重複強化不計。 |
| season | 140 | 楓林常客 | autumn_checkin_days | 7 | 停用 | 10000 金幣 + 楓林常客 | 本季於 7 個不同日期完成報到；不需連續，同日跨平台只計一次。 |
| season | 150 | 秋境歷練 | battle_win | 1500 | 停用 | 10000 金幣 + 秋境歷練 | 本季累積擊敗怪物 1,500 次。 |
| season | 160 | 楓紅漸漸 | autumn_title_count | 4 | 停用 | 5000 金幣 + 楓紅漸漸 | 領取本季前六個稱號中的任意四個。裝備後經驗值 +3%、金幣 +2%。 |
| season | 230 | 本季首登・一般30樓 | party_tower_normal_clear | 1 | 停用 |  | 本季首次完整通關一般組隊爬塔30樓，在此領取A級武器自選箱×1。帳號本季限領一次，換人物與再次通關不重複領取。 |
| season | 240 | 本季首登・挑戰50樓 | party_tower_challenge_clear | 1 | 停用 |  | 本季首次完整通關挑戰組隊爬塔50樓，在此領取S級武器自選箱×1。帳號本季限領一次，換人物與再次通關不重複領取。 |
| season | 900 | 🔗 共鳴・輔助者的試煉 | battle_with_support_job | 1500 | 停用 | 繫絆・共鳴之鏈 | 【隱藏賽季任務】集齊全部輔助職業徽章（治療師／軍師／詩人／結界師）後現身。裝著任一輔助職徽章出戰累積 1,500 場，證明你與夥伴的羈絆。獎勵：傳說錨點【繫絆・共鳴之鏈】。 |
| season | 910 | 十五回合生還者 | wb_survive_full | 1 | 停用 | 3000 金幣 | 在世界王戰鬥中撐滿 15 回合而不倒下（任一世界王／單人王皆可）。獎勵：3,000 金幣。 |
| season | 910 | 🛡️ 沒苦硬吃・硬撐者的試煉 | damage_taken | 100000 | 停用 | 沒苦硬吃 | 【隱藏賽季任務】累積承受傷害達 5 萬後現身；解鎖後再硬吃 5 萬點傷害，證明你扛得住。獎勵：傳說錨點【沒苦硬吃】。 |
| season | 911 | 百戰不殆 | wb_survive_full | 30 | 停用 | 15000 金幣 | 累計 30 場世界王戰鬥撐滿 15 回合。獎勵：15,000 金幣＋背包擴充券。 |
| season | 911 | 🩸 對鮮血的渴望・嗜血者的試煉 | lifesteal_done | 100000 | 停用 | 對鮮血的渴望 | 【隱藏賽季任務】累積實際吸血 5 萬點後現身；解鎖後再實際吸血 5 萬點。滿血時的溢出吸血不列入。獎勵：傳說錨點【對鮮血的渴望】。 |
| season | 911 | 🩸 對鮮血的渴望・嗜血者的試煉 | damage_total | 1000000 | 停用 | 對鮮血的渴望 | 【隱藏賽季任務】累積造成傷害達 50 萬後現身；解鎖後再造成 50 萬傷害，浸透鮮血。獎勵：傳說錨點【對鮮血的渴望】。 |
| season | 912 | ✝️ 聖人的試煉 | heal_done | 50000 | 停用 | 聖人就是比拳頭大小 | 【賽季任務】累積實際非吸血治療 5 萬點。滿血溢補、治療轉傷害與吸血不列入。獎勵：傳說錨點【聖人就是比拳頭大小】。 |
| season | 912 | ✝️ 聖人的試煉 | heal_done | 50000 | 停用 | 聖人就是比拳頭大小 | 【隱藏賽季任務】本季斗內贊助過的人才會看見此試煉；累積回血量 5 萬點，以給予之心成聖。獎勵：傳說錨點【聖人就是比拳頭大小】。 |
| season | 913 | ⏳ 時間管理大師的試煉 | checkin_streak | 7 | 停用 | 時間管理大師 | 【隱藏賽季任務】連續簽到 3 天後現身；連續簽到滿 7 天，掌握時間者得之。獎勵：傳說錨點【時間管理大師】。 |
| season | 920 | 屬性入門 | wb_resist_ready | 1 | 停用 | 3000 金幣 | 防具鑲上對應屬性石、帶著 30% 以上抗性出戰世界王（抵銷無抗性懲罰）。獎勵：3,000 金幣。 |
| season | 921 | 滿抗證明 | wb_fullresist | 1 | 停用 | 8000 金幣 | 帶著 100% 滿抗（10 顆同屬性石）出戰世界王。獎勵：8,000 金幣＋附魔重骰藥水。 |
| season | 922 | 抗性常備軍 | wb_fullresist | 50 | 停用 | 20000 金幣 | 累計 50 場帶滿抗出戰世界王。獎勵：20,000 金幣＋屬性重製藥水＋背包擴充券。 |
| season | 930 | 初試鋒芒 | wb_damage_total | 1000000 | 停用 | 8000 金幣 | 對世界王累計造成 100 萬傷害（含持續傷害）。獎勵：8,000 金幣。 |
| season | 931 | 屠王輸出手 | wb_damage_total | 10000000 | 停用 | 30000 金幣 | 對世界王累計造成 1,000 萬傷害。獎勵：30,000 金幣＋背包擴充券＋附魔重骰藥水。 |
| season | 932 | 幕後功臣 | wb_assist_total | 500000 | 停用 | 8000 金幣 | 光環／治療／減傷讓隊友多打出累計 50 萬傷害當量（貢獻榜 A 值同源）。獎勵：8,000 金幣。 |
| season | 933 | 輔助大師 | wb_assist_total | 5000000 | 停用 | 30000 金幣 | 助攻傷害當量累計 500 萬。獎勵：30,000 金幣＋背包擴充券＋附魔重骰藥水。 |
| season | 940 | 第二個身分 | t2_transfer_done | 1 | 停用 | 15000 金幣 | 完成職業二轉（徽章 Lv.20＋轉職劇情＋遞交）。獎勵：15,000 金幣＋附魔重骰藥水。 |
| weekly | 10 | 每週出戰 30 次 | battle_count | 30 | 停用 | 1200 金幣 + 500 EXP |  |
| weekly | 10 | 雪原長巡 | battle_count | 500 | 啟用 | 6000 金幣 | 出戰 500 次。 |
| weekly | 20 | 每週贏得 20 場 | battle_win | 20 | 停用 | 1500 金幣 + 700 EXP |  |
| weekly | 20 | 雪夜討伐 | battle_win | 300 | 啟用 | 6000 金幣 | 擊敗 300 隻怪物。 |
| weekly | 30 | 整裝待雪 | equip_count | 5 | 啟用 | 4000 金幣 | 穿戴裝備 5 次。 |
| weekly | 30 | 每週累計 50000 傷害 | damage_total | 50000 | 停用 | 1800 金幣 + 900 EXP |  |
| weekly | 40 | 冬夜爐火 | enhance_count | 3 | 啟用 | 4000 金幣 | 成功強化裝備 3 次。 |
| weekly | 40 | 每週冒險 | battle_count | 500 | 停用 | 6000 金幣 | 本週累積500次出戰。 |
| weekly | 40 | 每週完成 5 次打卡 | checkin_count | 5 | 停用 | 1000 金幣 + 420 EXP |  |
| weekly | 50 | 每週裝備 10 次 | equip_count | 10 | 停用 | 1200 金幣 + 600 EXP |  |
| weekly | 50 | 每週討伐 | battle_win | 300 | 停用 | 6000 金幣 | 本週累積300場勝利。 |
| weekly | 50 | 穿越風雪 | damage_total | 50000 | 啟用 | 4000 金幣 | 累積造成 50,000 點傷害。 |
| weekly | 60 | 整理裝備 | equip_count | 5 | 停用 | 4000 金幣 | 本週累積5次穿戴裝備。 |
| weekly | 60 | 每週完成 3 次強化 | enhance_count | 3 | 停用 | 1400 金幣 + 700 EXP |  |
| weekly | 60 | 雪原週補給 | weekly_complete_count | 5 | 啟用 |  | 完成全部每週任務，領取樂園星願券・十抽 1 張。 |
| weekly | 70 | 完成全部每週任務 | weekly_complete_count | 1 | 停用 | 屬性重製藥水 | 完成當週其餘每週任務後可領取 |
| weekly | 70 | 強化養成 | enhance_count | 3 | 停用 | 4000 金幣 | 本週累積3次強化。 |
| weekly | 80 | 每週報到 | checkin_count | 5 | 停用 | 4000 金幣 | 本週累積5次報到。 |
| weekly | 90 | 組隊探索 | party_floor_clear | 20 | 停用 | 12000 金幣 | 本任務已隨爬塔封印停用。原條件為每週累積通關組隊副本 20 樓；原獎勵：12,000 金幣、B 階寶石 ×5、A 階寶石 ×2；帳號首次領取另獲永久稱號「同心登塔」。 |

## Jobs

| 徽章ID | 職業徽章 | 階級 | 任務 | 任務狀態 | 解鎖等級 | 武器條件 | 基礎屬性條件 | 徽章屬性 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| job_elementalist_t2_v1 | 元素師徽章 |  | 元素師試煉 | 啟用 | 35 |  |  | VIT+3 INT+7 DEX+2 |
| job_sage_t2_v1 | 兵聖徽章 |  | 兵聖試煉 | 啟用 | 35 |  |  | AGI+3 INT+5 DEX+4 |
| job_swordsman_v1 | 劍士徽章 |  | 劍士試煉 | 啟用 | 10 | sword_1h, sword_2h | STR + DEX > 10 | STR+2 VIT+3 DEX+2 |
| job_swordoni_t2_v1 | 劍鬼徽章 |  | 劍鬼試煉 | 停用 | 35 |  |  | STR+7 VIT+3 DEX+2 |
| job_minstrel_t2_v1 | 吟遊詩人徽章 |  | 吟遊詩人試煉 | 啟用 | 35 |  |  | AGI+4 DEX+5 LUK+3 |
| job_archer_v1 | 弓箭手徽章 |  | 弓箭手試煉 | 啟用 | 10 | bow | DEX + AGI > 10 | AGI+1 DEX+5 LUK+2 |
| job_shadowdancer_t2_v1 | 影舞者徽章 |  | 影舞者試煉 | 啟用 | 35 |  |  | AGI+7 DEX+3 LUK+2 |
| job_warrior_v1 | 戰士徽章 |  | 戰士試煉 | 啟用 | 10 | axe_1h, axe_2h | STR + VIT > 10 | STR+4 VIT+1 LUK+2 |
| job_healer_v1 | 治療師徽章 |  | 治療師試煉 | 啟用 | 10 | staff_1h | INT + VIT > 10 | VIT+2 INT+4 DEX+2 |
| job_mage_v1 | 法師徽章 |  | 法師試煉 | 啟用 | 10 | staff_2h | INT + AGI > 10 | VIT+1 INT+5 LUK+2 |
| job_berserker_t2_v1 | 狂戰士徽章 |  | 狂戰士試煉 | 啟用 | 35 |  |  | STR+7 VIT+4 LUK+1 |
| job_rogue_v1 | 盜賊徽章 |  | 盜賊試煉 | 啟用 | 10 | dagger | AGI + DEX > 10 | AGI+4 DEX+2 LUK+2 |
| job_spiritthief_t2_v1 | 盜靈徽章 |  | 盜靈試煉 | 停用 | 35 |  |  | AGI+6 DEX+3 LUK+3 |
| job_dwarf_warrior_v1 | 矮人戰士徽章 |  | 矮人戰士試煉 | 啟用 | 10 | mace_1h, mace_2h | VIT + STR > 10 | STR+1 VIT+5 DEX+2 |
| job_dwarflord_t2_v1 | 矮人戰士長徽章 |  | 矮人戰士長試煉 | 啟用 | 35 |  |  | STR+3 VIT+7 DEX+2 |
| job_sniper_t2_v1 | 神射手徽章 |  | 神射手試煉 | 啟用 | 35 |  |  | STR+2 AGI+3 DEX+7 |
| job_barrier_mage_v1 | 結界師徽章 |  | 結界師試煉 | 啟用 | 10 | staff_1h, staff_2h | INT + VIT + DEX > 10 | VIT+3 INT+3 DEX+2 |
| job_holyblade_t2_v1 | 聖劍士徽章 |  | 聖劍士試煉 | 啟用 | 35 |  |  | STR+5 VIT+5 DEX+2 |
| job_sanctum_t2_v1 | 聖域師徽章 |  | 聖域師試煉 | 啟用 | 35 |  |  | AGI+3 VIT+5 INT+4 |
| job_spiritmaster_t2_v1 | 聖靈師徽章 |  | 聖靈師試煉 | 啟用 | 35 |  |  | VIT+5 INT+5 DEX+2 |
| job_bard_v1 | 詩人徽章 |  | 詩人試煉 | 啟用 | 10 | bow | DEX + AGI + LUK > 10 | AGI+2 DEX+4 LUK+2 |
| job_gambler_v1 | 賭徒徽章 |  | 賭徒試煉 | 啟用 | 10 | dice | LUK + AGI > 10 | AGI+2 DEX+1 LUK+5 |
| job_dicegod_t2_v1 | 賭神徽章 |  | 賭神試煉 | 啟用 | 35 |  |  | AGI+4 DEX+3 LUK+5 |
| job_tactician_v1 | 軍師徽章 |  | 軍師試煉 | 啟用 | 10 |  |  | AGI+4 INT+2 DEX+2 |

## Tier 2 Branches

| 一轉 | 一轉徽章 | 全部分支 | 目前可用 | 本季鎖定 |
| --- | --- | --- | --- | --- |
| 劍士 | job_swordsman_v1 | 聖劍士、劍鬼 | 聖劍士 | 劍鬼 |
| 戰士 | job_warrior_v1 | 狂戰士 | 狂戰士 | 無 |
| 矮人戰士 | job_dwarf_warrior_v1 | 矮人戰士長 | 矮人戰士長 | 無 |
| 盜賊 | job_rogue_v1 | 影舞者、盜靈 | 影舞者 | 盜靈 |
| 法師 | job_mage_v1 | 元素師 | 元素師 | 無 |
| 治療師 | job_healer_v1 | 聖靈師 | 聖靈師 | 無 |
| 弓箭手 | job_archer_v1 | 神射手 | 神射手 | 無 |
| 軍師 | job_tactician_v1 | 兵聖 | 兵聖 | 無 |
| 詩人 | job_bard_v1 | 吟遊詩人 | 吟遊詩人 | 無 |
| 結界師 | job_barrier_mage_v1 | 聖域師 | 聖域師 | 無 |
| 賭徒 | job_gambler_v1 | 賭神 | 賭神 | 無 |

## Story Chapters

| 順序 | ID | 章節 | Zone | 狀態 | 節點 |
| --- | --- | --- | --- | --- | --- |
| 0 | chapter-prologue | 序章 |  | 啟用 | 75 |
| 1 | chapter-1 | 第一章 | beginner | 啟用 | 243 |
| 90 | 4443f787-a50a-41f5-8bb3-8fbf4f31456d | 夏日特別篇・海會記得 | event_1 | 停用 | 105 |
| 91 | event-village-egret | 村口的守夜人 | beginner | 啟用 | 7 |

## Live Event Configuration

> 這裡顯示 DB 實際開關；程式內 DEFAULTS 只在 DB 沒設定時使用。

| 模組 | 狀態 | 公告 | 門檻摘要（金幣/掉寶/經驗） |
| --- | --- | --- | --- |
| donationTiers | 啟用 | 公告 | NT$100:5/5/5% |
| scBar | 啟用 | 公告 | 5 個里程碑 |
| memberEvents | 啟用 | 公告 | 4 個里程碑 |
| viewerTiers | 啟用 | 公告 | 30人:5/5/5%、40人:8/8/8%、50人:10/10/10% |
