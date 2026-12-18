"use strict";
const icon = key => "/rpg-icons/pixel-v1/" + key + ".png";
const keyDice = "little-otonashi-christmas";
const keyBell = "otonashi-wisteria-healer";
function skill(id, name, image, cooldown, description, effect) {
  return { id, name, iconUrl: icon(image), cooldownMs: cooldown * 1000, description, ...effect };
}
function tactical(key, target, value, seconds, condition = "always", threshold = null, more = {}) {
  return { effects: [{ id: key, key, target, trigger: "on_cooldown_ready", chance: 100,
    duration: { mode: seconds ? "seconds" : "instant", value: seconds }, condition: { type: condition, value: threshold },
    stackMode: "highest", maxStacks: 1, params: { value, ...more } }] };
}
const attack = multiplier => ({ kind: "attack", multiplier });
const heal = (threshold, healingIntScale, healingLevelScale) => ({ kind: "heal", threshold, healingIntScale, healingLevelScale });
const dice = [
  [1, skill("signature","拆禮開骰","gift",10,"擲兩骰，總倍率為 150%＋點數總和×10%，對子另加 60%。",{ kind:"attack", personal:"giftDice" })],
  [2, skill("test-roll","試手一擲","dice",5,"造成 115% 攻擊力傷害。",attack(1.15))],
  [5, skill("read-hand","看穿底牌","card",20,"目標防禦降低 8%，持續 8 秒。",tactical("def_down","enemy",8,8))],
  [9,skill("step","藏骰換步","boots",20,"自身血量低於 55% 時減傷 16%，持續 6 秒。",tactical("damage_reduction","self",16,6,"self_hp_below",55))],
  [15,skill("raise","鈴聲加注","bell",20,"自身攻擊提高 15%，持續 7 秒。",tactical("atk_multiplier_up","self",15,7))],
  [22,skill("dividend","好運分紅","pouch",24,"小隊傷害提高 10%，持續 6 秒。",{kind:"buff",value:10,durationMs:6000})],
  [30,skill("chips","散落籌碼","chips",22,"目標命中降低 8 點，持續 6 秒。",tactical("hit_down","enemy",8,6))],
  [39,skill("showdown","攤牌時刻","mask",26,"小隊對當前目標傷害提高 12%，持續 6 秒。",tactical("companion_exposed","enemy",12,6))],
  [47,skill("midnight","午夜封盤","hourglass",28,"擲一骰，1～3 點打 260%，4～5 點打 330%，6 點打 480%。",{kind:"attack",personal:"midnightDice"})]
];
const bells = [
  [1, skill("signature","循鈴歸隊","bell",12,"為血量最低且低於 55% 的隊員加盾 5 秒。盾量為 INT×2＋等級×2；破盾後仍存活則回復等量生命。",{kind:"heal",personal:"bellShield"})],
  [3, skill("first-bell","一鈴報平安","heart",8,"回復血量低於 75% 的隊員 INT×1.3＋等級×2 點生命。",heal(.75,1.3,2))],
  [6, skill("strike","叩鈴","wand",6,"造成 110% 攻擊力傷害。",attack(1.1))],
  [12,skill("petals","藤花慢拍","music",14,"血量低於 80% 的隊員每 2 秒回復 INT×0.5＋等級，持續 6 秒。",tactical("companion_regen","lowest_hp_owner_squad",0,6,"target_hp_below",80,{interval:2,intScale:.5,levelScale:1}))],
  [19,skill("dust","拂袖清塵","dove",14,"解除一位隊員的一項可淨化負面狀態。",tactical("companion_cleanse","owner_squad",1,0,"target_has_debuff"))],
  [26,skill("arcade","回廊緩步","shield",20,"小隊減傷 10%，持續 4 秒。",tactical("party_damage_reduction","owner_squad",10,4))],
  [34,skill("warmth","掌心留溫","sun",22,"自身血量低於 35% 時回復最大生命的 15%。",tactical("companion_self_heal","self",15,0,"self_hp_below",35))],
  [43,skill("echo","聽聲尋人","sound",22,"回復血量低於 30% 的隊員 INT×2.5＋等級×3 點生命。",heal(.3,2.5,3))],
  [49,skill("garden","藤下長歌","cross",20,"血量低於 65% 的隊員每 2 秒回復 INT×0.8＋等級，持續 8 秒。",tactical("companion_regen","lowest_hp_owner_squad",0,8,"target_hp_below",65,{interval:2,intScale:.8,levelScale:1}))]
];
function plan(rows) { return { skill: rows[0][1], skillLibrary: rows.slice(1).map(([,s])=>s),
  learnset: rows.map(([level,s])=>({id:"learn-"+level,level,skillId:s.id})) }; }
const plans = { [keyDice]:plan(dice), [keyBell]:plan(bells) };
const catalog = [
  {key:keyDice,name:"小音無",title:"聖夜擲星",job:"賭徒",role:"輸出",color:"#ddaf74",portrait:"/companions/portraits/little-otonashi-christmas.webp",baseAttributes:{str:2,agi:4,vit:4,int:1,dex:3,luk:5}},
  {key:keyBell,name:"音無恋",title:"藤鈴引路人",job:"治療師",role:"支援",color:"#beabe3",portrait:"/companions/portraits/otonashi-wisteria-healer.png",baseAttributes:{str:1,agi:3,vit:4,int:6,dex:3,luk:2}}
].map(c=>({...c,stars:5,skill:plans[c.key].skill}));
module.exports={catalog,plans,keyDice,keyBell};
