"use strict";

const winCoins = 1;
const floatMinutes = 5;
// Keep the original item IDs so viewers retain purchased and equipped cosmetics.
const catalog = [
  { id:"pearl", category:"plate", name:"冬青緞帶", price:30, description:"偷禮千金的冬青緞帶，沿深紅絨布收成兩道金邊。" },
  { id:"coral", category:"plate", name:"聖夜鐘樓", price:50, description:"聖夜鐘樓的黑金鐘面，嵌在午夜藍的黃銅座上。" },
  { id:"aurora", category:"plate", name:"樂園星願券", price:80, description:"把五抽星願券的紫藤色票面，折成一張金邊姓名票。" },
  { id:"village-sign", category:"plate", name:"新手村路牌", price:0, description:"新手村外的草叢，刻在綠底木牌上。" },
  { id:"sailor", category:"skin", name:"港灣水手服", price:40, description:"海藍魚鱗配白領，紅色領巾繫在胸鰭旁。" },
  { id:"sakura", category:"skin", name:"花見小町", price:60, description:"櫻粉色的魚身，側鰭別著一朵五瓣花。" },
  { id:"matsuri", category:"skin", name:"宵祭金鈴", price:80, description:"琥珀色魚鱗，掛著紅白結繩和小金鈴。" },
  { id:"lunar", category:"skin", name:"月相夜航", price:100, description:"靛紫色的鱗片上，綴著彎月與雙星。" },
  { id:"spring-lily", category:"skin", name:"春・鈴蘭披肩", price:60, description:"嫩葉疊成短披肩，鰭邊垂著兩朵乳白色鈴蘭。" },
  { id:"summer-fan", category:"skin", name:"夏・西瓜團扇", price:60, description:"一柄西瓜小團扇斜繫在背鰭，紅扇面鑲著青綠瓜皮。" },
  { id:"autumn-maple", category:"skin", name:"秋・丹楓斗篷", price:60, description:"赭紅楓葉裁成短斗篷，金色葉脈在魚背上展開。" },
  { id:"winter-knit", category:"skin", name:"冬・初雪圍巾", price:60, description:"霜藍針織圍巾繞過胸鰭，流蘇旁別著白雪花。" },
  { id:"tide-reader", category:"title", name:"聖誕送禮人", price:20, description:"封印的聖誕禮物箱繫在牌角，墨綠緞面配細金線。" },
  { id:"bubble-captain", category:"title", name:"銀鈴報時員", price:40, description:"鐘樓手鈴垂在一側，銀邊刻著短短的報時刻度。" },
  { id:"reef-ranger", category:"title", name:"薔薇冠侍", price:60, description:"午夜鈴姬的薔薇小王冠，配上一道石榴紅琺瑯。" },
  { id:"star-pilot", category:"title", name:"古城巡禮者", price:90, description:"古城斷柱落在夕照裡，兩端的石刻收成拱門。" },
  { id:"meadow-traveler", category:"title", name:"草叢旅人", price:0, description:"新手村外透進草叢的晨光，縫進一枚旅行布章。" },
  { id:"cocoa-menu", category:"plate", name:"聖夜可可杯墊", price:30, description:"熱可可杯邊的一圈奶油金，襯著可可棕姓名牌。" },
  { id:"midnight-mail", category:"plate", name:"午夜郵戳", price:40, description:"聖誕明信片壓在墨綠信封的一角，兩邊印著紅白郵邊。" },
  { id:"first-frost", category:"plate", name:"初雪星窗", price:50, description:"星願初雪的星章嵌在霜藍窗框上。" },
  { id:"mine-brass", category:"plate", name:"礦脈銅牌", price:40, description:"金屬礦坑的斜切石面，鑲進黃銅鉚釘牌。" },
  { id:"cocoa-brewer", category:"title", name:"聖夜調飲師", price:30, description:"以聖夜熱可可招待冒險者，稱號繡在酒紅圍裙的金邊上。" },
  { id:"midnight-post", category:"title", name:"午夜送信人", price:40, description:"聖誕明信片隨身收好，硃紅封蠟蓋在墨綠信袋上。" },
  { id:"frost-lamplighter", category:"title", name:"初雪點燈人", price:50, description:"初雪夜提燈巡行，稱號旁亮著一顆金星。" },
  { id:"mine-prospector", category:"title", name:"礦坑拾光者", price:40, description:"在金屬礦坑找礦，銅色稱號牌兩端留著鑿痕。" },
  { id:"holly-cap", category:"head", name:"冬青聖誕帽", price:40, description:"莓紅軟帽垂著雪白毛球，帽沿別一對冬青葉。" },
  { id:"reindeer-band", category:"head", name:"馴鹿角髮箍", price:50, description:"栗色雙角立在頭頂，髮箍旁綁一枚紅結。" },
  { id:"gift-bow", category:"head", name:"聖誕禮盒結", price:30, description:"兩圈紅緞帶折成大蝴蝶結，中間束上金環。" },
  { id:"frost-beret", category:"head", name:"初雪貝雷帽", price:50, description:"霜藍斜帽壓住帽沿，旁邊綴一片白雪花。" },
  { id:"maple-pin", category:"head", name:"丹楓髮簪", price:40, description:"朱紅楓葉別在金色髮簪上，末端垂著琥珀珠。" },
  { id:"miner-lamp", category:"head", name:"礦工探照帽", price:60, description:"黃銅帽沿架起一盞暖黃礦燈。" },
  { id:"star-hat", category:"head", name:"星願巫師帽", price:60, description:"靛紫尖帽以金帶束起，帽尖點著金星。" },
];
const fields = new Map([["plate","style"],["skin","skin"],["title","title"],["head","head"]]);
module.exports = { winCoins, floatMinutes, catalog, fields };
