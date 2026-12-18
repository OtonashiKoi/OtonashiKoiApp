"use strict";

const RIBBON = "event_boss_christmas_ribbon";
const MIDNIGHT = "event_boss_christmas_midnight";
const activity = Object.freeze({
  startsAt: "2026-12-02T00:00:00+08:00",
  endsAt: "2027-01-01T00:00:00+08:00",
});
const zones = [
  { key: RIBBON, bossKey: "christmas_ribbon", label: "初階・偷禮千金", emoji: "🎁", minLevel: 30,
    defaultEntryFee: 0, color: 0xd54763, tagline: "諾艾菈藏起禮物時，小心她的下一次出手。" },
  { key: MIDNIGHT, bossKey: "christmas_midnight", label: "高階・午夜鈴姬", emoji: "🔔", minLevel: 40,
    defaultEntryFee: 1500, color: 0x914174, tagline: "鐘聲響起，諾艾菈以「午夜鈴姬」之姿迎戰。" },
].map(zone => ({ ...zone, featureKey: "monster_zone_" + zone.key, group: "event", worldBoss: true, maxLevel: null }));
const hints = {
  [RIBBON]: { title: "偷禮千金的惡作劇", lines: ["直接攻擊本體。剩餘 HP 低於一半後，下次交手時她會掀開禮盒，攻擊力提高 15%。", "輪流投出禮盒、甩動雙緞帶、彈開盒蓋。初階掉落冬青緞帶及銀鈴碎片。材料可在鍊金工房製成禮物箱。"] },
  [MIDNIGHT]: { title: "午夜鐘樓的攻略", lines: ["直接挑戰午夜鈴姬，全隊攻擊同一本體，HP 歸零即討伐成功。", "總 HP 低於 60% 後，攻擊力提高 15%；低於 25% 後攻擊力提高 35%、防禦倍率降至 0.85。", "總 HP 降到 70%、30% 時各鎖血一次，全隊有 15 秒共收 15 個禮物，成功可打斷下一次終鳴。石頭記為誤點。報時、鐘擺、終鳴輪替。低於 25% 時終鳴響三次。高階也會掉落冬青緞帶和銀鈴碎片，可在鍊金工房以 3 個緞帶和 2 個碎片合成聖誕禮物箱。高階及其貢獻寶箱可取得午夜鈴姬卡、11 種 S 武器及 8 件 A 防具飾品。裝備王卡後，出戰夥伴獲得「聖夜同心」光環。"] },
};
const materialIds = ["christmas-ribbon-spool", "christmas-bell-shard"];
const giftId = "christmas-sealed-gift";
const giftPattern = [
  { name: "禮物飛遞", cue: "她踮腳把禮盒拋向你。", factors: [0.95] },
  { name: "緞帶雙剪", cue: "兩道緞帶從左右交錯收緊。", factors: [0.6, 0.6] },
  { name: "驚喜拆封", cue: "她彈開盒蓋，金星向外迸射。", factors: [1.25] },
];
const clockPattern = [
  { name: "報時銀鈴", cue: "她提起銀鈴，第一圈鐘聲抵達。", factors: [1] },
  { name: "交錯鐘擺", cue: "銀鈴來回擺動，左右各掃一次。", factors: [0.7, 0.7] },
  { name: "午夜終鳴", cue: "兩根指針重合，鐘面正中亮起。", factors: [1.45] },
];
const lastChime = { name: "十二點終鳴", cue: "時針扣上十二點，三圈鐘波接連抵達。", factors: [0.65, 0.65, 0.8] };
const interrupted = { name: "鐘擺失拍", cue: "你收齊了十五件禮物，銀鈴落空，這次終鳴被打斷！", factors: [] };
function attackAt(zone, action, phase, interrupt = false) {
  const pattern = zone === RIBBON ? giftPattern : zone === MIDNIGHT ? clockPattern : null;
  if (!pattern || !Number.isInteger(action) || action < 1) return null;
  const index = (action - 1) % pattern.length;
  if (zone === MIDNIGHT && action === 3 && interrupt) return interrupted;
  return zone === MIDNIGHT && phase >= 3 && index === 2 ? lastChime : pattern[index];
}
function isOpen(now = Date.now()) {
  return now >= Date.parse(activity.startsAt) && now < Date.parse(activity.endsAt);
}
module.exports = { RIBBON, MIDNIGHT, zones, hints, attackAt, activity, isOpen, materialIds, giftId };
