// Each platform is [left, top, width]. Gate positions use a platform index or the ground.
const groundY = 258;
const actorScale = 0.76;
const heroScale = 0.68;
const heroBodyHeight = 51 * heroScale;
const heroBodyRadius = 13 * heroScale;
const attackHeight = 32 * heroScale;

// Body bounds sit inside the artwork, above the supporting platform.
function overlapsBody(x, y, halfWidth, halfHeight, actor, radius, height) {
  return Math.abs(actor.x - x) < radius + halfWidth &&
    y + halfHeight > actor.y - height && y - halfHeight < actor.y - 1;
}
const regions = {
  learnMove: {
    name:"冒險者訓練場 1", area:"冒險者訓練場", tutorial:true, theme:"grove", cap:0, tone:0, width:540,
    ledges:[[128,219,182],[207,133,278]], ropes:[[248,1]], gates:[["learnAttack",426,133]],
  },
  learnAttack: {
    name:"冒險者訓練場 2", area:"冒險者訓練場", tutorial:true, theme:"plain", cap:0, tone:1, width:540,
    ledges:[], gates:[["learnCombat",433]],
  },
  learnCombat: {
    name:"冒險者訓練場 3", area:"冒險者訓練場", tutorial:true, theme:"grove", cap:2, tone:0, width:580,
    ledges:[], gates:[["learnGuild",515]],
  },
  learnGuild: {
    name:"冒險者公會", area:"新手村", tutorial:true, facility:"quest", theme:"town", cap:0, tone:0,
    width:430, ledges:[], gates:[["town",37]],
  },
  // Field selection is only available from town. Cleared arenas return to town.
  // Ropes are [anchor x, upper ledge index]. The free end hangs above the next surface.
  brook: {
    name: "新手村外的草叢 1", area: "新手村外的草叢", theme: "grove", cap: 10, tone: 0, width: 864,
    route: "緩坡", spawnWeights: {"0":60,"2":25,"3":15},
    ledges: [[133,217,180], [337,176,156], [515,217,204], [526,133,124]],
    ropes: [[385,1], [606,3]],
    gates: [],
  },
  caps: {
    name: "新手村外的草叢 2", area: "新手村外的草叢", theme: "grove", cap: 11, tone: 1, width: 972,
    route: "階梯", spawnWeights: {"0":15,"2":60,"3":25},
    ledges: [[108,217,155], [287,176,124], [435,134,161], [622,93,174], [793,177,119], [476,217,285]],
    ropes: [[324,1], [516,2], [711,3], [859,4]],
    gates: [],
  },
  brookHidden: {
    name: "新手村外的草叢 3", area: "新手村外的草叢", theme: "grove", cap: 12, tone: 2, width: 798,
    route: "雙層迴路", spawnWeights: {"0":25,"2":15,"3":60},
    ledges: [[100,215,145], [271,173,201], [496,215,189], [143,131,107], [509,131,118], [284,90,193]],
    ropes: [[181,3], [356,1], [605,4], [434,5]],
    cacheLedge: [4,0.49],
    gates: [],
  },
  town: {
    name: "新手村",
    area: "新手村",
    theme: "town",
    cap: 0,
    tone: 0,
    district: true,
    width: 1110,
    ledges: [],
    stairs: [],
    gates: [
      ["foundry", 532],
      ["garden", 972],
    ],
  },
  foundry: {
    name: "新手村・工坊街",
    area: "新手村",
    theme: "town",
    district: true,
    cap: 0,
    tone: 0,
    width: 1020,
    ledges: [[572, 181, 244]],
    stairs: [
      [426, 572, groundY, 181],
      [816, 952, 181, groundY],
    ],
    gates: [
      ["town", 50],
      ["garden", 990],
    ],
  },
  garden: {
    name: "新手村・花園",
    area: "新手村",
    theme: "town",
    district: true,
    cap: 0,
    tone: 0,
    width: 1152,
    ledges: [[684, 184, 223]],
    stairs: [
      [534, 684, groundY, 184],
      [907, 1044, 184, groundY],
    ],
    gates: [
      ["town", 46],
      ["foundry", 1108],
    ],
  },
  meadow1: {
    name: "起始的草原 1", area: "起始的草原", theme: "grove", tone: 1, cap: 12, width: 960,
    route: "長平台", spawnWeights: {"18":38,"19":26,"20":10,"21":9,"23":3,"24":8,"25":6},
    ledges: [[125,216,290], [443,175,157], [624,216,229], [163,133,254], [626,133,197]],
    ropes: [[238,3], [526,1], [758,4]],
    gates: [],
  },
  meadow2: {
    name: "起始的草原 2", area: "起始的草原", theme: "plain", tone: 2, cap: 13, width: 1040,
    route: "雙峰", spawnWeights: {"18":9,"19":8,"20":37,"21":10,"23":3.5,"24":8.5,"25":24},
    ledges: [[95,217,133], [250,176,122], [397,217,213], [637,176,119], [780,217,138], [104,134,122], [245,93,128], [779,134,143], [617,93,131]],
    ropes: [[168,5], [319,6], [670,3], [688,8], [871,7]],
    gates: [],
  },
  meadowHidden: {
    name: "起始的草原 3", area: "起始的草原", theme: "plain", tone: 3, cap: 14, width: 850,
    route: "中央長橋", spawnWeights: {"18":7,"19":9,"20":8,"21":34,"23":4,"24":28,"25":10},
    ledges: [[111,216,151], [284,173,304], [609,216,146], [124,132,155], [611,132,144], [308,91,190], [517,91,85]],
    ropes: [[187,3], [313,1], [421,5], [669,4]],
    cacheLedge: [5,0.32],
    gates: [],
  },
  slimeArena: {
    name: "大史(B)", area: "起始的草原", theme: "grove", tone: 2, cap: 1, bossId: 22, width: 556,
    ledges: [[80, 220, 98], [184, 183, 112], [310, 206, 120], [440, 222, 77]],
    gates: [["town", 38]],
  },
  mirasaArena: {
    name: "米拉桑(B)", area: "陽光草原", theme: "plain", tone: 3, cap: 1, bossId: 9, width: 624,
    ledges: [[88, 215, 108], [207, 172, 109], [329, 147, 103],
      [425, 185, 101], [509, 222, 88]],
    gates: [["town", 40]],
  },
  reed: {
    name: "陽光草原 1", area: "陽光草原", theme: "plain", cap: 14, tone: 0, width: 1010,
    route: "斜坡梯田", spawnWeights: {"5":26,"6":21,"7":18,"8":5,"10":6,"11":7,"12":5,"13":4,"14":4,"15":3.2,"16":0.8},
    ledges: [[128,91,221], [375,132,132], [532,173,199], [755,215,153], [115,174,179], [320,215,151], [548,91,142]],
    ropes: [[196,0], [261,4], [424,1], [576,2], [659,6]],
    gates: [],
  },
  bank: {
    name: "陽光草原 2", area: "陽光草原", theme: "plain", cap: 16, tone: 1, width: 1050,
    route: "雙岸高台", spawnWeights: {"5":6,"6":5,"7":4,"8":6,"10":19,"11":27,"12":18,"13":6,"14":4,"15":4,"16":1},
    ledges: [[106,216,132], [263,173,135], [425,130,195], [646,173,121], [792,216,157], [101,130,133], [261,87,134], [790,130,151], [452,216,152]],
    ropes: [[161,5], [302,1], [365,6], [517,2], [692,3], [879,7]],
    gates: [],
  },
  sunnyHidden: {
    name: "陽光草原 3", area: "陽光草原", theme: "plain", cap: 16, tone: 2, width: 860,
    route: "交錯繩梯", spawnWeights: {"5":4,"6":5,"7":5,"8":20,"10":5,"11":6,"12":5,"13":22,"14":18,"15":8.8,"16":1.2},
    ledges: [[95,215,145], [262,172,154], [438,215,112], [577,172,185], [107,130,129], [441,130,111], [268,87,148], [598,87,142]],
    ropes: [[166,4], [309,1], [384,6], [497,5], [614,3], [719,7]],
    cacheLedge: [7,0.44],
    gates: [],
  },
  city1: {
    name: "古城 1", area: "古城", theme: "city", minLevel:20, tone:0, cap:15, width:1180,
    route: "城牆階梯", spawnWeights: {"26":33,"27":28,"28":12,"29":8,"30":7,"31":7,"32":5},
    ledges: [[116,216,183], [323,174,117], [466,132,148], [641,90,239], [908,132,155], [492,216,222], [747,174,129], [906,216,165]],
    ropes: [[373,1], [541,2], [672,3], [804,6], [852,3], [1015,4]],
    gates: [],
  },
  city2: {
    name: "古城 2", area: "古城", theme: "city", minLevel:20, tone:0, cap:16, width:1200,
    route: "雙塔", spawnWeights: {"26":7,"27":9,"28":30,"29":26,"30":13,"31":6,"32":9},
    ledges: [[102,216,159], [288,174,139], [450,216,286], [759,174,133], [916,216,176], [115,132,151], [281,90,137], [780,90,119], [920,132,162], [452,132,284]],
    ropes: [[164,5], [311,1], [383,6], [601,9], [813,7], [856,3], [1016,8]],
    gates: [],
  },
  cityHidden: {
    name: "古城 3", area: "古城", theme: "city", minLevel:20, tone:0, cap:15, width:952,
    route: "中央堡壘", spawnWeights: {"26":6,"27":7,"28":8,"29":5,"30":22,"31":28,"32":24},
    ledges: [[97,215,113], [237,173,153], [420,129,187], [632,173,115], [99,130,112], [241,87,146], [636,87,148], [417,215,189], [772,215,109]],
    ropes: [[163,4], [281,1], [353,5], [558,2], [664,3], [719,6]],
    cacheLedge: [2,0.34],
    gates: [],
  },
  golemArena: {
    name:"城堡魔像(B)", area:"古城", theme:"city", minLevel:20, tone:0, bossId:33, cap:1, width:728,
    ledges:[[99,216,113],[235,182,77],[416,182,77],[517,216,113]],
    gates:[["town",45]],
  },
};
const townNpcs = {
  shop: {
    name: "商店接待員",
    venue: "雜貨店",
    street: "town",
    door: 178,
    floor: groundY,
    scale: 0.89,
    npcX: 246,
    sign: [0, 51, 85],
  },
  quest: {
    name: "任務接待員",
    venue: "冒險者公會",
    street: "town",
    door: 848,
    floor: groundY,
    scale: 1.14,
    npcX: 290,
    sign: [0, 62, 99],
  },
  smith: {
    name: "鐵匠",
    venue: "鐵匠鋪",
    street: "town",
    door: 391,
    floor: groundY,
    scale: 1.05,
    npcX: 167,
    sign: [-19, 55, 74],
  },
  appraise: {
    name: "拍賣行鑑定師",
    venue: "鑑定所",
    street: "foundry",
    door: 700,
    floor: 181,
    scale: 0.91,
    npcX: 254,
    sign: [0, 50, 76],
  },
  pets: {
    name: "寵物照護員",
    venue: "寵物照護所",
    street: "garden",
    door: 243,
    floor: groundY,
    scale: 0.87,
    npcX: 185,
    sign: [0, 45, 86],
  },
  story: {
    name: "艾妲",
    venue: "圖書室",
    street: "garden",
    door: 800,
    floor: 184,
    scale: 1.02,
    npcX: 302,
    sign: [0, 57, 80],
  },
  alchemy: {
    name: "煉金師",
    venue: "鍊金工房",
    street: "foundry",
    door: 239,
    floor: groundY,
    scale: 0.86,
    npcX: 216,
    sign: [0, 45, 80],
  },
};
const indoorDoorX = 37;
for (const [id, n] of Object.entries(townNpcs)) {
  const key = "house-" + id;
  regions[key] = {
    name: n.venue,
    area: "新手村",
    theme: "town",
    facility: id,
    cap: 0,
    tone: 0,
    width: 430,
    ledges: [],
    gates: [[n.street, indoorDoorX]],
  };
  regions[n.street].gates.push([key, n.door, n.floor]);
}
const zoneByArea = { 新手村外的草叢: "beginner", 起始的草原: "normal", 陽光草原: "mid", 古城:"ancient_city" };
const encounterPools = {};
const arenaBosses = new Set(Object.values(regions).map(r => r.bossId).filter(id => id != null));
for (const monster of Object.values(catalog.monsters)) {
  if (arenaBosses.has(monster.id)) continue;
  (encounterPools[monster.zone] ??= []).push(monster);
}
// Feet rise about 54 units on a normal jump. Hands meet the knot 34 units into that jump.
const ropeClearance = 52;
const ropeGripHeight = Math.round(26 * heroScale);
for (const room of Object.values(regions)) {
  room.zone = zoneByArea[room.area] || null;
  // Derive the same chest position in the renderer, replay and receipt validator.
  if (room.cacheLedge) {
    const [index, fraction] = room.cacheLedge;
    const [left, top, width] = room.ledges[index];
    room.cache = [left + width * fraction, top];
  }
  room.ropes = (room.ropes || []).map(([x, ledge]) => {
    const top = room.ledges[ledge][1];
    const bottom = room.ledges.reduce((nearest, [left, y, width]) =>
      left <= x && x <= left + width && y > top ? Math.min(nearest, y) : nearest, groundY);
    return [x, top, bottom - ropeClearance];
  });
  room.portals = room.gates.map(([to, pos, floor]) => {
    if (floor !== undefined) return { to, x: pos, y: floor };
    if (pos >= room.ledges.length) return { to, x: pos, y: groundY };
    const [x, y, w] = room.ledges[pos];
    return { to, x: x + w / 2, y };
  });
}
const slots = {
  job_eq: "職業",
  title_eq: "稱號",
  weapon: "主手",
  shield: "盾牌",
  head_top: "頭上",
  head_mid: "頭中",
  head_low: "頭下",
  armor: "上衣",
  garment: "披風",
  shoes: "鞋子",
  accessory_l: "左飾品",
  accessory_r: "右飾品",
  card1: "卡片一",
  card2: "卡片二",
  card3: "卡片三",
};
const statNames = {
  str: "力量",
  agi: "敏捷",
  vit: "體質",
  int: "智力",
  dex: "靈巧",
  luk: "幸運",
};
const itemEntry = (name) =>
  Object.keys(catalog.items).find((id) => catalog.items[id].name === name);
const potionId = itemEntry("回復藥水（小）"),
  starterId = itemEntry("木製單手劍");
const manaPotionId = "field-mana-potion";
catalog.items[manaPotionId] = {
  name: "魔力藥水（小）", type: "consumable", icon: catalog.items[potionId].icon + "#mana",
  effect: { type: "restore_mp", value: 20 },
};
catalog.shop[manaPotionId] = 50;
const mediumHealId = itemEntry("回復藥水（中）"), largeHealId = itemEntry("回復藥水（大）");
for(const [id,size,value,red] of [
  ["field-mana-medium","中",50,mediumHealId],
  ["field-mana-large","大",100,largeHealId],
]){
  catalog.items[id]={
    name:"魔力藥水（"+size+"）",type:"consumable",icon:catalog.items[red].icon+"#mana",
    effect:{type:"restore_mp",value},description:"於鍊金工房調製。",
  };
}
catalog.items[potionId].description="";
catalog.items[mediumHealId].description="";
catalog.items[largeHealId].description="回復最大 HP 的 50%。於鍊金工房調製。";
const potionDefaults = { potion: potionId, mana: manaPotionId };
function potionResource(id) {
  const type = catalog.items[id]?.effect?.type;
  if (type === "tower_heal_flat" || type === "tower_heal_pct") return "hp";
  if (type === "restore_mp") return "mp";
}
function potionAmount(id) {
  const effect = catalog.items[id].effect;
  return effect.type === "tower_heal_pct" ? Math.ceil(stats().hp * effect.value / 100) : effect.value;
}
const arrowId = "field-arrow";
const arrowBundle = 20;
catalog.items[arrowId] = {
  name: "箭矢", type: "consumable", description: "裝備弓時，每次射擊使用一支。",
};
catalog.shop[arrowId] = 10;
// Starter armor and the wooden die use the village wooden shield's base price.
for (const name of ["木製骰子","布帽","布衣","布鞋","布披風"]) {
  const id=itemEntry(name);
  if(id)catalog.shop[id]??=catalog.shop[itemEntry("木盾")];
}
const saveKey = "little-otonashi-adventure-v1";
function fresh() {
  return {
    name: entryCharacter.name, template: entryCharacter.template,
    downed: null,
    level: 1,
    variants: {},
    counters: {},
    activeTrial:null, lastProfession:null, trialStats:{},
    claimed: {},
    badgeExp: {},
    skillTraining: {}, talentTreeVersion:1, talentPaths:{},
    primaryAttackOff: {},
    legacySkillRespec: [],
    frostStance: false,
    frostGauges: {},
    pets: [],
    storyPages: {},
    storyFinished: {},
    attributes: Object.fromEntries(Object.keys(statNames).map((k) => [k, 1])),
    allocatedAttrs: {},
    statusPoints: 0,
    exp: 0,
    gold: 100,
    hp: 225,
    mp: null,
    potionSlots: { ...potionDefaults },
    combatResourcesVersion: 1,
    bag: { [potionId]: 3, [arrowId]: arrowBundle },
    gear: {weapon:starterId},
    starterSword:true,
    lesson: 0,
    room: "learnMove",
    visited: ["learnMove"],
    lastSpawnByZone: {},
  };
}
function loadHero() {
  try {
    const a = cloudInitial;
    const mergedRooms = {
      snow: "town",
      trail: "caps",
      wood: "reed",
      ridge: "reed",
      ruins: "bank",
      crest: "bank",
    };
    if (a && Object.hasOwn(mergedRooms, a.room)) a.room = mergedRooms[a.room];
    if (Array.isArray(a?.visited)) {
      a.visited = [
        ...new Set(
          a.visited
            .map((id) => mergedRooms[id] || id)
            .filter((id) => Object.hasOwn(regions, id)),
        ),
      ];
    }
    if (
      !a ||
      !regions[a.room] ||
      !Number.isInteger(a.level) ||
      a.level < 1 ||
      a.level > 50
    )
      return fresh();
    const loaded = { ...fresh(), ...StoryTalentPaths.migrate({...a}) };
    loaded.primaryAttackOff = Object.fromEntries(Object.entries(a.primaryAttackOff || {}).filter(([id,v])=>firstBadges.has(id) && v===true));
    for(const key of ["checkpoint","mapEntry","downed"]){
      const point=loaded[key];
      if(point?.room==="snow")loaded[key]={...point,room:"town",x:72,y:groundY};
    }
    // Older saves store claims in acquisition order, not by equipped badge.
    if(!firstBadges.has(loaded.lastProfession)){
      const latest=Object.keys(loaded.claimed).reverse().find(id=>loaded.claimed[id] && guildTrials.some(q=>q.id===id));
      loaded.lastProfession=guildTrials.find(q=>q.id===latest)?.rewardItemId || loaded.firstProfession || loaded.gear.job_eq || null;
    }
    loaded.activeTrial=null;
    if(!loaded.gear.job_eq && firstBadges.has(loaded.firstProfession))loaded.gear.job_eq=loaded.firstProfession;
    if(loaded.gear.job_eq && !loaded.firstProfession)loaded.firstProfession=baseBadgeId(loaded.gear.job_eq);
    loaded.trialStats??={};
    for(const q of guildTrials)if(!loaded.claimed[q.id] && loaded.counters[q.id]>24)loaded.counters[q.id]=24;
    // Legacy village saves can predate the current ramps and door positions.
    for (const key of ["checkpoint","mapEntry","downed"]) {
      const point=loaded[key], street=regions[point?.room];
      if (!street?.district) continue;
      const x=Math.min(street.width-18,Math.max(18,Number.isFinite(point.x)?point.x:72));
      const ramp=street.stairs.find(([left,right])=>x>=left && x<=right);
      const deck=street.ledges.find(([left,,width])=>x>=left && x<=left+width);
      const y=ramp ? ramp[2]+(ramp[3]-ramp[2])*(x-ramp[0])/(ramp[1]-ramp[0]) : deck?.[1]??groundY;
      loaded[key]={...point,x,y};
    }
    // Older characters already in the world are never routed back through enrolment.
    if(!regions[a.room].tutorial)loaded.lesson=7;
    // Supply the starter once to pre-update trainees who still have empty hands.
    if(regions[a.room].tutorial && !a.firstProfession && !a.starterSword && !loaded.gear.weapon && !loaded.bag[starterId]){
      loaded.gear.weapon=starterId;
    }
    if(a.room==="learnGuild" && !a.firstProfession && !combatLessonDone(loaded)){
      loaded.room="learnCombat";loaded.lesson=5;
    }
    if (!Array.isArray(a.legacySkillRespec)) {
      loaded.legacySkillRespec = Object.entries(a.skillTraining || {})
        .filter(([id,ranks]) => firstBadges.has(id) && ranks && Object.values(ranks).some(n=>Number(n)>0))
        .map(([id])=>id);
    }
    if (!potionResource(loaded.potionSlots?.potion) || !potionResource(loaded.potionSlots?.mana) ||
        loaded.potionSlots.potion === loaded.potionSlots.mana)
      loaded.potionSlots = { ...potionDefaults };
    if (!a.combatResourcesVersion) {
      loaded.bag = { ...a.bag, [arrowId]: (a.bag?.[arrowId] || 0) + arrowBundle };
      loaded.mp = null;
      loaded.combatResourcesVersion = 1;
    }
    // The previous level cap saved the original XP and left earned attributes intact.
    const prior = loaded.previousCapProgress;
    if (Number.isInteger(prior?.level) && prior.level > loaded.level && prior.level <= characterCap) {
      loaded.level = prior.level;
      loaded.exp = Number.isSafeInteger(prior.exp) && prior.exp >= 0 ? prior.exp : 0;
      delete loaded.previousCapProgress;
    }
    if(a.allocatedAttrs)StoryJobs.refundRolls(loaded);
    if (!a.attributes) {
      for (let level = 1; level < loaded.level; level++)
        grantAttributeLevel(loaded);
    }
    if (loaded.level > characterCap) {
      loaded.previousCapProgress ??= {level:loaded.level, exp:loaded.exp};
      loaded.level = characterCap;
    }
    if (loaded.level === characterCap) loaded.exp = 0;
    const equipped = loaded.gear.job_eq, branch = rules.getT2Branch(equipped);
    if (branch && !firstBadges.has(equipped)) {
      const parent = rules.BASE_JOBS[branch.baseKey].badgeId;
      loaded.bag[equipped] = (loaded.bag[equipped] || 0) + 1;
      if (loaded.bag[parent] > 0 && --loaded.bag[parent] === 0) delete loaded.bag[parent];
      loaded.gear.job_eq = parent;
      loaded.frostStance = false;
      loaded.frostGauges = {};
    }
    return loaded.gear.shield ? FieldLoot.restoreShieldSlot(loaded) : loaded;
  } catch {
    return fresh();
  }
}
// Only the actual character is ever submitted to the save queue.
let guildPractice=null;
function guildTrialActive(){return guildPractice!==null;}
function combatLessonDone(player){return player.level>=3 && player.trainingKills>=6;}
let hero = Object.assign(loadHero(),entryCharacter);
for (const [id, variant] of Object.entries(hero.variants))
  materialize(id, variant);
function save() {
  if(guildTrialActive())return;
  const maxMp = stats().maxMp;
  hero.mp = Number.isFinite(hero.mp) ? clamp(hero.mp, 0, maxMp) : maxMp;
  try {
    const variants = Object.fromEntries(
      [...Object.keys(hero.bag), ...Object.values(hero.gear)]
        .filter((id) => hero.variants[id])
        .map((id) => [id, hero.variants[id]]),
    );
    cloudSave(JSON.stringify({ ...hero, variants, lootVersion:1 }));
  } catch {}
}
function grantAttributeLevel(player) {
  StoryJobs.grantBasePoints(player);
}
// Legacy replay tickets must keep the same build throughout the run.
function visitBuildLocked(){
  return typeof cloudExpedition!=="undefined" && !!cloudExpedition && cloudExpedition.summaryMode!==1;
}
function commitBuildChange(persist=true){
  if(persist)save();
  if(typeof cloudExpedition!=="undefined" && cloudExpedition?.summaryMode===1)summaryBuildChanged();
}
function allocatePoint(key) {
  if(visitBuildLocked()){notice("回城後可調整裝備和能力");return false;}
  if (!Object.hasOwn(statNames, key) || hero.statusPoints < 1) return false;
  hero.statusPoints--;
  hero.attributes[key]++;
  hero.allocatedAttrs[key] = (hero.allocatedAttrs[key] || 0) + 1;
  commitBuildChange();
  syncHUD();
  return true;
}
function actionAttackPower(level, attributes, s, equipment, bonusPct = 0) {
  const weapon=equipment.weapon, family=weapon?.weaponType, tier=weapon?.tier;
  const main=family ? s.weaponMainStat : "str";
  const points=attributes[main]||1, invested=Math.max(0,points-1), lv=level-1;
  const growth=9+1.65*lv+1.1*Math.min(invested,30)+.55*Math.max(0,invested-30);
  const coeff={sword_1h:1,sword_2h:1.13,mace_1h:.88,mace_2h:1,axe_1h:.88,axe_2h:1.11,
    dagger:.87,bow:1,staff_1h:.88,staff_2h:1,dice:.70};
  const upgrade={D:[0,1,2,4,6,9],C:[0,2,4,7,10,15],B:[0,3,6,10,15,22]};
  // Subtract the entire instance stat before pricing the base weapon and its upgrade.
  const other=(s[main]||0)-points-(family ? weapon.equipStats?.[main]||0 : 0);
  const gear=.65*Math.min(other,24)+.325*Math.max(0,other-24);
  let strength=0;
  if(family){
    const base=catalog.items[weapon.itemId]?.stats?.[main]??weapon.equipStats?.[main]??0;
    const rank=Math.max(0,Math.min(5,Math.trunc(weapon.enhance??weapon.enhanceLevel??0)));
    const full=({D:5,C:10,B:18}[tier]??18)+.65*base+(upgrade[tier]?.[rank]??0);
    const ratio=tier==="C" ? .5+.5*Math.min(1,lv/8) : tier==="B" ? .35+.65*Math.min(1,lv/16) : 1;
    strength=6.95+ratio*(full-6.95);
  }
  for(const item of Object.values(equipment)){
    for(const line of item?.enchantments||[])if(line.effectKey==="atk_multiplier_up")bonusPct+=Number(line.value)||0;
  }
  return Math.max(1,Math.round((growth+gear+strength)*(coeff[family]??1)*(1+bonusPct/100)));
}
function storySetDamage(equipment) {
  let all=0,mid=0,high=0;
  for(const [slot,item] of Object.entries(equipment)){
    if(item?.itemType!=="equipment"||item.cardOf||!item.tier)continue;
    const weight=rules.equipmentSetPieceWeight(item,slot);
    all+=weight;
    if(item.tier!=="D")mid+=weight;
    if(["B","A","S"].includes(item.tier))high+=weight;
  }
  return 1+(all>=4 ? .05 : 0)+(mid>=7||high>=3 ? .06 : 0);
}
function stats(previewAttribute, equipment = equipmentEntries(), raw=false) {
  const attributes = { ...hero.attributes };
  if (Object.hasOwn(attributes, previewAttribute))
    attributes[previewAttribute]++;
  attributes.agi += jobEffect("agi_up") + current("wolfAgi");
  attributes.luk += jobEffect("luk_up");
  const badge = equipment.job_eq;
  // Keep badge attributes. The side-scrolling tree resolves its combat traits once.
  const combatGear=badge && firstBadges.has(badge.itemId)?{...equipment,job_eq:{...badge,itemId:"field-training",itemName:"職業熟練",name:"職業熟練",passiveEffects:[],combatEffects:[]}}:equipment;
  attributes.agi+=Math.round(attributes.agi*teamTraining("party_agi_up",equipment)/100);
  const s = rules.calcPlayerStats(attributes, combatGear);
  const role=canUseJobWeapon(badge?.itemId,equipment.weapon?.weaponType)
    ? badgeProfile(badge.itemId) : badgeRoles.none;
  const maxHp=Math.max(1,Math.round(s.maxHp*role.hp/100));
  const defense=s.def*(1+current("slimeDef")+localTraining("def_up",equipment)/100);
  const reduction=pct=>Math.min(95,defense*pct/100);
  // One base attack for the HUD, equipment previews and validated combat.
  const lv = hero.level - 1;
  const profile = {
    ...s,
    equipment,
    hp:maxHp, maxHp,
    maxMp: 30 + lv * 2 + Math.max(0, s.int) * 3,
    mpRegen: 2 + Math.floor(Math.max(0, s.int) / 5),
    hpRegen: 1 + Math.floor(Math.max(0, s.vit) / 5),
    tierDamageMultiplier: storySetDamage(equipment),
    atk: actionAttackPower(hero.level, attributes, s, equipment, jobEffect("atk_up") + 100 * current("grassPower") + current("cityMagic") - current("cityShadow")),
    hit: s.hit + current("highAim") + jobEffect("hit_up"),
    dodge: s.dodge + current("cityShadow") + jobEffect("dodge_up")+localTraining("dodge_up",equipment),
    combo:Math.min(100,s.combo+localTraining("combo_up",equipment)),
    comboDamageMultiplier:s.comboDamageMultiplier*(1+localTraining("combo_damage_up",equipment)/100),
    blockChance: Math.min(95, s.blockChance + jobEffect("block_chance_up")+localTraining("block_chance_up",equipment)),
    def:reduction(role.physical), magicDef:reduction(role.magic),
    knockResist:role.resist,
    flatDef: s.flatDef + jobEffect("def_up") + current("stoneGuard") + current("gargoyle"),
    crit: (s.crit + jobEffect("crit_rate_up")+localTraining("crit_rate_up",equipment)) / 100,
  };
  // The field worker applies temporary bonuses separately from the saved build.
  return raw || typeof talentCombat==="undefined" || typeof ready==="undefined" || !ready ||
    hero.gear.job_eq!==badge?.itemId || equippedFamily()!==(equipment.weapon?.weaponType||"unarmed")
      ? profile : talentCombat.stats(profile);
}
function put(id, n = 1) {
  if (!catalog.items[id]) return;
  if (n>0 && hero.reviveEarned) {
    for (const [method, item] of Object.entries(rescueItems)) if (item===id) hero.reviveEarned[method]+=n;
  }
  const total = (hero.bag[id] || 0) + n;
  if (total > 0) hero.bag[id] = total;
  else delete hero.bag[id];
}
function gmJobSwap(){return typeof cloudIdentity!=="undefined" && cloudIdentity?.mayUseOtonashi===true;}
function fittingSlots(id) {
  const a = catalog.items[id];
  if (!a || (a.type==="job_badge" && !gmJobSwap()) || FieldLoot.retiredWeapon(id,a)) return [];
  if (a.type === "title" || a.slot === "title_eq") return ["title_eq"];
  if (!["equipment", "job_badge"].includes(a.type)) return [];
  return a.cardOf
    ? ["card1", "card2", "card3"]
    : Object.hasOwn(slots, a.slot)
      ? [a.slot]
      : [];
}
function wearBlock(id, slot, preview=false) {
  const a = catalog.items[id];
  if (FieldLoot.retiredWeapon(id,a)) return "副手武器已停用，只能裝備盾牌";
  if (!preview && !hero.bag[id]) return "物品已不在背包";
  if ((slot==="job_eq" || a.type==="job_badge") && !(gmJobSwap() && firstBadges.has(id))) return "職業已固定";
  if (!fittingSlots(id).includes(slot)) return "這個欄位不適用";
  if (
    a.type === "equipment" &&
    !a.cardOf &&
    ["A", "S"].includes(a.tier) &&
    hero.level < 30
  )
    return "需要 Lv.30";
  if (a.cardOf && Object.values(hero.gear).includes(id))
    return "已裝備相同卡片";
  if (slot === "shield" && catalog.items[hero.gear.weapon]?.hand2)
    return "雙手武器占用副手";
  return "";
}
function wear(id, target, persist = true) {
  if(visitBuildLocked()){notice("回城後可調整裝備和能力");return false;}
  const a = catalog.items[id],
    slot = target ?? fittingSlots(id)[0];
  if (wearBlock(id, slot)) return false;
  if (a.hand2 && hero.gear.shield) {
    put(hero.gear.shield);
    delete hero.gear.shield;
  }
  if (hero.gear[slot]) put(hero.gear[slot]);
  put(id, -1);
  hero.gear[slot] = id;
  if(slot==="job_eq"){hero.firstProfession??=baseBadgeId(id);hero.lastProfession=id;}
  metric("equip_count");
  hero.hp = Math.min(hero.hp, stats().hp);
  commitBuildChange(persist);
  return true;
}
function unwear(slot, persist = true) {
  if(slot==="job_eq"){notice("職業已固定");return false;}
  if(visitBuildLocked()){notice("回城後可調整裝備和能力");return false;}
  if (!hero.gear[slot]) return;
  put(hero.gear[slot]);
  delete hero.gear[slot];
  hero.hp = Math.min(hero.hp, stats().hp);
  commitBuildChange(persist);
  return true;
}
// On-body and inventory dismantles consume exactly one item from the selected source.
const stoneChances = {D: .25, C: .35, B: .50, A: .65, S: .85};
const gemChance = .5;
catalog.items[rules.ENHANCE_GEMS.S] ??= {name:"S階寶石", type:"gem", tier:"S"};
function dismantleYield(id) {
  const item = catalog.items[id];
  if (!item || item.type !== "equipment" || item.cardOf || item.locked ||
      !["weapon", ...autoEquipSlots].includes(item.slot) || rules.isBoundItemId(item.baseId || id)) return null;
  const gem = rules.ENHANCE_GEMS[item.tier];
  if (!catalog.items[gem]) return null;
  const stone = "element-stone-" + item.element;
  return {gem, stone: catalog.items[stone] ? stone : null, rate: stoneChances[item.tier],
    count: Math.max(1,Number(item.elementLevel)||1)};
}
function rollDismantleRewards(drops, totals) {
  if (Math.random() < gemChance)
    totals.set(drops.gem, (totals.get(drops.gem) || 0) + 1);
  if (drops.stone && Math.random() < drops.rate)
    totals.set(drops.stone, (totals.get(drops.stone) || 0) + drops.count);
}
function grantDismantleRewards(totals) {
  const rewards = [];
  for (const [id, count] of totals) {
    put(id, count);
    rewards.push(catalog.items[id].name + " ×" + count);
  }
  return rewards;
}
function dismantleBagSelection(selection) {
  if(typeof cloudExpedition!=="undefined" && cloudExpedition){notice("回城後可分解裝備");return false;}
  const totals = new Map();
  let consumed = 0, skipped = 0;
  for (const [id, requested] of selection) {
    if (!Number.isSafeInteger(requested) || requested < 1) continue;
    const drops = dismantleYield(id);
    const count = drops ? Math.min(requested, hero.bag[id] || 0) : 0;
    skipped += requested - count;
    if (!count) continue;
    put(id, -count);
    consumed += count;
    for (let i = 0; i < count; i++) rollDismantleRewards(drops, totals);
  }
  const rewards = grantDismantleRewards(totals);
  if (consumed) save();
  return {consumed, skipped, rewards};
}
function dismantleItem(id, slot) {
  if(typeof cloudExpedition!=="undefined" && cloudExpedition){notice("回城後可分解裝備");return false;}
  if (!slot) {
    const result = dismantleBagSelection(new Map([[id, 1]]));
    return result.consumed ? result.rewards : null;
  }
  const drops = dismantleYield(id);
  if (!drops || hero.gear[slot] !== id) return null;
  delete hero.gear[slot];
  const totals = new Map();
  rollDismantleRewards(drops, totals);
  const rewards = grantDismantleRewards(totals);
  hero.hp = Math.min(hero.hp, stats().hp);
  save();
  return rewards;
}
function gainXP(n) {
  hero.exp += n;
  let up = false;
  while (hero.level < characterCap && hero.exp >= catalog.levels[hero.level - 1]) {
    hero.exp -= catalog.levels[hero.level - 1];
    hero.level++;
    grantAttributeLevel(hero);
    up = true;
  }
  if (hero.level >= characterCap) hero.exp = 0;
  if (up) {
    const s = stats();
    restoreVital("hp", s.hp, s.hp);
    restoreVital("mp", s.maxMp, s.maxMp);
    if(typeof journeyLevelUp==="function")journeyLevelUp();
  }
  return up;
}
