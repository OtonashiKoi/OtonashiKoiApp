"use strict";

const FAMILIES = [
  { key: "hare", source: "野兔", egg: "野兔蛋", baseMinutes: 16, gemBias: 0.5, forms: ["草耳兔", "苜蓿兔", "疾風跳兔", "琥珀角兔", "月桂玉兔"] },
  { key: "crab", source: "甲蟹", egg: "甲蟹蛋", baseMinutes: 22, gemBias: 0.35, forms: ["沙甲蟹", "青潮蟹", "飛沫蟹", "黑礁鉗蟹", "珊瑚冠蟹"] },
  { key: "scrap-mouse", source: "鐵屑鼠", egg: "鐵屑鼠蛋", baseMinutes: 18, gemBias: 0.7, forms: ["灰鐵鼠", "銅鬚鼠", "走磁鼠", "銀鎧鼠", "星鋼鼠王"] },
  { key: "mushroom", source: "蘑菇怪", egg: "蘑菇蛋", baseMinutes: 18, gemBias: 0.45, forms: ["小傘菇", "蜜紋菇", "風鈴菇", "夜燈菇", "星環菇王"] },
  { key: "tree-spirit", source: "林地妖靈(樹樹)", egg: "樹靈蛋", baseMinutes: 20, gemBias: 0.7, forms: ["嫩芽樹靈", "露葉樹靈", "旋枝樹靈", "琥珀樹靈", "千歲樹靈"] },
  { key: "panther", source: "暗夜獵豹", egg: "獵豹蛋", baseMinutes: 16, gemBias: 0.35, forms: ["斑影幼豹", "青瞳豹", "疾影獵豹", "紫紋夜豹", "蝕月豹王"] },
  { key: "gargoyle", source: "石像鬼", egg: "石像鬼蛋", baseMinutes: 24, gemBias: 0.8, forms: ["灰瓦石像鬼", "青苔石像鬼", "風翼石像鬼", "玄武石像鬼", "聖堂石像鬼"] },
  { key: "mist-spider", source: "毒霧蜘蛛", egg: "霧蛛蛋", baseMinutes: 20, gemBias: 0.4, forms: ["灰網蛛", "青囊蛛", "疾絲蛛", "紫霧蛛", "琉璃蛛后"] },
  { key: "pangolin", source: "鎧甲穿山獸", egg: "穿山獸蛋", baseMinutes: 22, gemBias: 0.75, forms: ["砂鱗穿山獸", "銅背穿山獸", "迅爪穿山獸", "玄鐵穿山獸", "金冠穿山獸"] },
  { key: "sulfur-bat", source: "硫火蝙蝠", egg: "硫火蝠蛋", baseMinutes: 16, gemBias: 0.6, forms: ["暖灰蝠", "硫晶蝠", "疾焰蝠", "熔翼蝠", "赤曜蝠王"] },
  { key: "ember-crow", source: "炙炎鴉", egg: "炙炎鴉蛋", baseMinutes: 18, gemBias: 0.65, forms: ["炭羽鴉", "紅翎鴉", "疾火鴉", "琥焰鴉", "曜冠炎鴉"] },
  { key: "cinder-lizard", source: "焦炎蜥", egg: "焦炎蜥蛋", baseMinutes: 20, gemBias: 0.55, forms: ["灰燼蜥", "赤背蜥", "疾砂蜥", "熔岩脊蜥", "日輪炎蜥"] }
];

module.exports = { FAMILIES };
