'use strict';
const { BASE_JOBS } = require('./jobAdvancement');
const { TOWER_ROLES } = require('./towerRoles');

function whenHit(key, target, value) {
  return [{ id: key, key, target, trigger: 'on_take_damage', chance: 100,
    duration: { mode: 'instant', value: 0 }, condition: { type: 'always', value: null },
    stackMode: 'highest', maxStacks: 1, params: { value } }];
}

const recruits = [
  { key: 'maren', name: '瑪蓮', stars: 3, job: BASE_JOBS.swordsman.name, role: TOWER_ROLES.tank.label,
    color: '#93b7c9', title: '渡口最後一班船', quote: '抓緊纜繩，我數到三。',
    bio: '河堤決口那夜，瑪蓮割斷了自己渡船的桅索，把兩岸連成一條救命繩。水退以後她重建渡口，卻總為失約的乘客留著最後一班船。',
    skill: { name: '渡索援護', kind: 'buff', scope: 'owner_squad', cooldownMs: 8000, iconUrl: '/rpg-icons/pixel-v1/shield.png',
      description: '主人受到非致命一擊時，代為承受該次失血的 40%，最多承受到自身剩 1 HP。冷卻 8 秒。',
      effects: whenHit('companion_intercept','owner',40) } },
  { key: 'brant', name: '布蘭特', stars: 3, job: BASE_JOBS.dwarf_warrior.name, role: TOWER_ROLES.tank.label,
    color: '#c79665', title: '井下的第三聲', quote: '還有人在敲。把燈給我。',
    bio: '布蘭特靠敲擊聲尋找受困的礦工。礦井封閉後，他帶著救援槌成了嚮導；即使隊伍已經走出隧道，他仍會停下來聽第三聲回應。',
    skill: { name: '回聲返槌', kind: 'attack', scope: 'enemy', cooldownMs: 6000, iconUrl: '/rpg-icons/pixel-v1/hammer.png',
      description: '自身實際受傷後蓄勢，下次冷卻就緒的攻擊以 180% 攻擊力反擊。蓄勢最多一次。冷卻 6 秒。',
      effects: whenHit('companion_riposte','enemy',1.8) } },
  { key: 'ilse', name: '伊蕾', stars: 3, job: BASE_JOBS.archer.name, role: TOWER_ROLES.dps.label,
    color: '#a8b781', title: '越嶺的青羽', quote: '封蠟還在。這封信，請親手拆。',
    bio: '伊蕾替山谷兩側的村子送信。她用染綠的箭羽在雪地標出安全落腳處，遇上攔路的狼才動用箭袋裡那支筆直的長箭。',
    skill: { name: '越嶺穿楊', kind: 'attack', scope: 'enemy', cooldownMs: 10000, multiplier: 2.1,
      iconUrl: '/rpg-icons/pixel-v1/bow.png', description: '每 10 秒對當前敵人射出一箭，以 210% 攻擊力結算。' } },
];
for (const c of recruits) {
  c.portrait = `/companions/portraits/${c.key}-fourstar-v1.png`;
  c.advancedPortrait = `/companions/portraits/${c.key}-advanced-${c.key === 'ilse' ? 'v3' : 'v1'}.png`;
}
module.exports = { recruits };
