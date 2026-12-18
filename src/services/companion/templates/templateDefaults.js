'use strict';
const { CATALOG } = require('../../../shared/ownedCompanions');
const { MAX_LEVEL } = require('../../../shared/progression');
const ATTRS = ['str','agi','vit','int','dex','luk'];
const STORIES = {
  egret: ['守至破曉','天亮之前，放心把背後交給我。','艾妲曾是守城劍士。在城門失守的那一夜，她留下斷後，直到最後一名居民走過吊橋，才收起已經崩口的長劍。\n\n戰後，同袍的下落散在各地的傳聞裡。她修好劍，踏上尋人的旅途；每到一處，便替同行者守完天亮前的最後一班夜。\n\n有人問她為何總望著東方。她只說，失散的人若也看見日出，就還有重逢的可能。'],
  healer: ['行路歸息','先坐下歇一會兒，路還長，我陪你走。','盧卡的藥箱上刻著一句祝願，是他救過的旅人留下的。\n\n他帶著舊藥箱走訪荒廢村落，換過的繃帶、採過的草藥，都記在一本沾著雨痕的手札上。每頁最後，寫的不是病症，而是病人的名字。\n\n盧卡知道，有些傷痕無法被治療抹去。他能做的，是讓眼前的人再多走一步，直到找到願意停留的地方。'],
  tactician: ['未落之子','這一局，所有人都要回來。','奧斯文曾以推算勝負聞名。他能算出城門何時失守、援軍何時抵達，卻在一次無懈可擊的布局裡，失去了最重要的同伴。\n\n自那之後，他隨身留著一枚裂棋。每次擬定計策，他都會把它放在棋盤邊緣，提醒自己：棋子之外，還有不能拿來交換的人。\n\n如今他不再追求毫無破綻的勝利。他想找到的，是一條能讓所有同行者平安回家的路。']
};
function blankTemplate() {
  return { schemaVersion:1,status:'draft',key:'',name:'新夥伴',title:'',job:'',role:'',stars:4,bagCapacity:6,maxLevel:MAX_LEVEL,
    baseAttributes:Object.fromEntries(ATTRS.map(k=>[k,1])),notes:'',powerBalance:{hpMultiplier:0.95,attackMultiplier:0.95,defenseMultiplier:0.95,reference:'same_level_attributes_equipment'},
    skill:{name:'',kind:'attack',scope:'enemy',description:'',cooldownMs:null,multiplier:null,threshold:null,durationMs:null,value:null,healingIntScale:null,healingLevelScale:null,minimumHeal:null},
    images:{base:'',advanced:'',portrait:'',skillIcon:'',hideAdvancedUntilUnlocked:true},story:{bio:'',quote:'',chapters:[]},
    acquire:{source:'',poolKey:'',duplicatePolicy:'independent'},retention:{body:true,level:'unset',advance:'unset',skill:'unset',equipment:'unset',bag:'unset'},
    future:{affinity:'coming_soon',gifts:'coming_soon',bonds:'coming_soon'},recipes:[] };
}
function recipe(kind) {
  return {id:require('crypto').randomUUID(),name:{enhance:'屬性強化',advance:'角色進階',skill:'技能強化',reset:'配點重置'}[kind],kind,
    fromStage:null,toStage:null,requiredLevel:null,limit:null,gold:null,diamond:null,materials:[],
    result:{exp:null,statusPoints:null,levelCap:null,skillLevel:null,attributes:Object.fromEntries(ATTRS.map(k=>[k,null])),unlockAdvancedArt:kind==='advance'},notes:''};
}
function initialTemplates(catalog = CATALOG.filter(c => !c.shardId)) {
  return catalog.map(c => {const t=blankTemplate();const [title,quote,bio]=STORIES[c.key] || [c.title,c.quote,c.bio];
    return {id:c.key,template:{...t,key:c.key,name:c.name,job:c.job,role:c.role,stars:c.stars,title,
      skill:{...t.skill,...c.skill,...(c.skill.kind==='heal'?{healingIntScale:2,healingLevelScale:3,minimumHeal:1}:{})},story:{bio,quote,chapters:[]},
      images:c.portrait ? {...t.images,base:c.portrait,portrait:c.portrait,advanced:c.advancedPortrait} : {...t.images,base:`/companions/portraits/${c.key}-fourstar-v7.png`,portrait:`/companions/portraits/${c.key}-fourstar-v7.png`,advanced:`/companions/portraits/${c.key}-redesign-v6.png`},
      recipes:[recipe('enhance'),recipe('advance')]}};
  });
}
// The original three went through successive authoring drafts before the new recruits were added.
function originalTemplates() { return initialTemplates(CATALOG.filter(c => Object.hasOwn(STORIES,c.key))); }
module.exports = { blankTemplate, recipe, initialTemplates, originalTemplates };
