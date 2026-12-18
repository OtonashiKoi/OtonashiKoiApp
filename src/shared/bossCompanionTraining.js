'use strict';

// The original level suffixes are persistent skill IDs used by saved loadouts.
const skillIdSuffixes = [5, 10, 20, 30, 40, 50];
const lessonLevels = {
  'slime-king': [2, 7, 14, 23, 33, 43],
  'elder': [5, 10, 19, 29, 39, 49],
  'fang': [3, 8, 15, 24, 34, 44],
  'turtle': [4, 9, 18, 27, 37, 47],
  'hutao': [3, 9, 17, 26, 36, 46],
  'steel': [5, 10, 20, 30, 40, 50],
  'rabbit': [2, 6, 13, 22, 32, 45],
  'ribbon': [4, 8, 16, 25, 35, 48],
};
const illustratedSkills = new Set([
  'slime-king-lv10', 'slime-king-lv40', 'slime-king-lv50',
  'elder-lv40', 'elder-lv50',
  'fang-lv30', 'fang-lv50',
  'turtle-lv5', 'turtle-lv40', 'turtle-lv50',
  'hutao-lv50',
  'steel-lv20', 'steel-lv40', 'steel-lv50',
  'rabbit-lv30', 'rabbit-lv50',
  'ribbon-lv20', 'ribbon-lv50',
]);
const timed = {
  armorBreak: ['def_down','enemy','敵方防禦降低','%','hammer'],
  disarm: ['atk_down','enemy','敵方攻擊降低','%','chain'],
  blind: ['hit_down','enemy','敵方命中降低',' 點','mask'],
  expose: ['companion_exposed','enemy','自家小隊對目標增傷','%','orb'],
  brace: ['damage_reduction','self','自身減傷','%','shield'],
  rallyGuard: ['party_damage_reduction','owner_squad','自家小隊減傷','%','shield'],
  focus: ['atk_multiplier_up','self','自身攻擊提高','%','swords'],
};
function effect(key,target,value,seconds,type='always',threshold=null,params={}) {
  return {effects:[{id:key,key,target,chance:100,trigger:'on_cooldown_ready',
    duration:{mode:seconds?'seconds':'instant',value:seconds},condition:{type,value:threshold},
    stackMode:'highest',maxStacks:1,params:{value,...params}}]};
}
function move(name,icon,cooldown,description,data) {
  return {name,iconUrl:'/rpg-icons/pixel-v1/'+icon+'.png',cooldownMs:cooldown*1000,description,...data};
}
function strike(name,pct,cd) {
  return move(name,'swords',cd,'以 '+pct+'% 攻擊力攻擊目標。',{kind:'attack',multiplier:pct/100});
}
function stance(kind,name,value,seconds,cd) {
  const [key,target,label,unit,icon]=timed[kind];
  return move(name,icon,cd,label+' '+value+unit+'，持續 '+seconds+' 秒。',effect(key,target,value,seconds));
}
function rally(name,value,seconds,cd) {
  return move(name,'bell',cd,'自家小隊增傷 '+value+'%，持續 '+seconds+' 秒。',{kind:'buff',value,durationMs:seconds*1000});
}
function heal(name,pct,intScale,levelScale,cd) {
  return move(name,'heart',cd,'治療生命低於 '+pct+'% 的自家隊員，回復 INT×'+intScale+'＋等級×'+levelScale+'。',
    {kind:'heal',threshold:pct/100,healingIntScale:intScale,healingLevelScale:levelScale});
}
function mend(name,pct,value,cd) {
  return move(name,'heart',cd,'自身生命低於 '+pct+'% 時，回復最大生命 '+value+'%。',
    effect('companion_self_heal','self',value,0,'self_hp_below',pct));
}
function regen(name,pct,intScale,levelScale,seconds,cd) {
  return move(name,'heart',cd,'自家傷員生命低於 '+pct+'% 時，每 2 秒回復 INT×'+intScale+'＋等級×'+levelScale+'，持續 '+seconds+' 秒。',
    effect('companion_regen','lowest_hp_owner_squad',0,seconds,'target_hp_below',pct,{intScale,levelScale,interval:2}));
}
function cleanse(name,cd) {
  return move(name,'dove',cd,'解除自家一名隊員的一項可淨化負面狀態。',effect('companion_cleanse','owner_squad',1,0,'target_has_debuff'));
}
function training(primary,secondary,moves) { return {primary,secondary,moves}; }
const trainingBySlug = {
  slime: training('luk','agi',[
    strike('彈球頭槌',115,5), stance('brace','果凍縮身',18,5,14), stance('blind','黏液蒙眼',9,6,16),
    strike('三層彈床',180,11), mend('軟泥重塑',45,18,17), stance('focus','高空蓄跳',32,7,21)]),
  mira: training('int','dex',[
    stance('disarm','惑心低語',13,6,13), strike('袖中短刃',135,7), heal('假面微笑',65,1.2,1.5,12),
    stance('blind','迷目舞步',14,7,18), stance('expose','誘敵破綻',16,6,17), rally('謝幕號令',22,7,23)]),
  golem: training('vit','str',[
    stance('brace','岩膚',22,6,13), strike('石拳',145,8), mend('補綴石心',50,17,15),
    stance('disarm','震地卸力',18,7,17), strike('城門重鎚',220,16), stance('rallyGuard','活體城牆',25,7,23)]),
  general: training('str','dex',[
    strike('先鋒斬',125,6), stance('armorBreak','拆盾令',14,6,13), rally('列陣擊鼓',12,6,16),
    stance('brace','固守中軍',24,6,17), stance('expose','包圍令',17,7,19), strike('破陣決勝斬',250,19)]),
  ruin: training('str','luk',[
    strike('暗刃試探',130,6), stance('disarm','殘城威壓',12,7,15), stance('focus','血契王冠',22,6,15),
    mend('吞噬殘魂',40,20,17), stance('expose','終焉烙印',17,6,18), strike('廢都處刑',265,22)]),
  'slime-king': training('vit','int',[
    strike('王冠撞擊',140,7), stance('rallyGuard','膠壁列陣',14,6,15), stance('blind','靜電迷霧',11,7,16),
    regen('凝膠療池',72,.5,.8,6,17), stance('focus','雷冠充能',28,6,17), strike('王冠雷槌',265,20)]),
  dragon: training('dex','str',[
    strike('雷爪',125,6), stance('armorBreak','裂鱗電弧',15,6,14), stance('blind','翼下電光',10,7,16),
    stance('focus','引雷入角',24,6,16), rally('龍族戰吼',15,6,19), strike('轟雷俯衝',245,18)]),
  elder: training('str','vit',[
    strike('龍尾橫掃',145,7), stance('brace','覆鱗',22,7,16), stance('armorBreak','灼甲吐息',18,7,17),
    mend('古鱗癒合',42,21,19), stance('focus','龍肺蓄焰',30,7,20), strike('天穹龍息',275,21)]),
  flame: training('int','agi',[
    strike('餘燼突襲',120,5), stance('disarm','灰燼咆哮',14,6,14), stance('focus','熾牙',21,6,15),
    strike('焦土飛撲',190,12), stance('expose','烙爪',16,6,17), rally('獵群焰歌',20,7,23)]),
  fang: training('agi','str',[
    strike('側襲撕咬',125,5), stance('armorBreak','碎骨咬',16,6,14), stance('blind','黑煙奔襲',12,6,15),
    stance('focus','追獵本能',26,6,17), rally('群狼呼應',16,6,18), strike('獄門終牙',260,18)]),
  turtle: training('vit','dex',[
    stance('brace','縮殼聽潮',24,6,14), strike('礁岸拍浪',145,8), regen('回流泉',70,.6,.8,6,16),
    stance('disarm','逆流卸勢',17,7,17), strike('暗礁衝頂',215,15), stance('rallyGuard','環島潮牆',26,7,24)]),
  hutao: training('luk','int',[
    strike('東風起手',120,6), stance('blind','西風障目',11,6,15), rally('南風連莊',15,6,17),
    cleanse('流局洗牌',16), stance('expose','讀牌聽張',18,6,19), strike('役滿直擊',270,21)]),
  mist: training('int','vit',[
    heal('霧滴',75,1.3,1.5,9), stance('blind','林間迷途',11,7,15), regen('晨露回春',72,.6,.9,6,15),
    strike('霧刃穿林',175,11), cleanse('散霧清心',13), stance('rallyGuard','霧隱結界',22,8,23)]),
  foreman: training('dex','vit',[
    strike('鉚釘射擊',125,6), stance('armorBreak','定位鑽孔',14,6,14), stance('brace','支架固定',20,7,16),
    rally('施工號子',14,6,17), stance('expose','測繪死角',18,6,18), strike('精準貫穿',250,18)]),
  steel: training('str','vit',[
    strike('肩砲校射',140,7), stance('brace','鎧板閉合',25,6,15), stance('armorBreak','穿甲彈',18,6,16),
    mend('緊急冷卻',42,20,18), stance('focus','加壓爐心',30,7,19), strike('王座主砲',280,22)]),
  rabbit: training('agi','luk',[
    strike('竹籠快戳',115,4), stance('blind','熱霧遮眼',11,6,14), mend('偷吃饅頭',48,16,15),
    stance('focus','加柴催火',24,6,15), rally('分籠開飯',15,7,19), strike('蒸氣飛踢',255,17)]),
  ribbon: training('int','luk',[
    heal('藏糖回禮',75,1.4,1.6,9), strike('緞帶甩擊',130,6), regen('暖心禮盒',78,.6,1,6,17),
    stance('blind','彩紙飛雪',12,6,16), rally('驚喜派對',18,7,21), heal('壓軸大禮',40,3.2,3.4,17)]),
  midnight: training('int','dex',[
    strike('銀鐘輕叩',130,6), stance('disarm','夜幕低鳴',15,7,15), stance('rallyGuard','披風護場',15,6,16),
    stance('armorBreak','裂甲震音',18,6,17), cleanse('報時清音',15), strike('十二點終鐘',275,21)]),
};
function skillPlan(boss) {
  const levels = lessonLevels[boss.slug];
  const skills = trainingBySlug[boss.slug].moves.map((move, index) => {
    const id = boss.slug + '-lv' + skillIdSuffixes[index];
    const iconUrl = illustratedSkills.has(id) ? '/uploads/companion-skills/v1/' + id + '.png' : move.iconUrl;
    return { ...move, id, iconUrl };
  });
  return {
    skill: boss.skill,
    skillLibrary: skills,
    learnset: [
      { id: 'learn-1', level: 1, skillId: 'signature' },
      ...skills.map((skill, index) => ({ id: 'learn-' + skillIdSuffixes[index], level: levels[index], skillId: skill.id })),
    ],
  };
}
module.exports = { lessonLevels, trainingBySlug, skillPlan };
