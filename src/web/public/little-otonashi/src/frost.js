// The horizontal game keeps independent progression. Wall-clock deadlines also
// run while the map is closed; a boss arena has its own gauge.
const frostThreshold = 300;
const frostStance = rules.getT2Branch("job_elementalist_t2_v1").stances.frost;
const frostBadgeEquipped = () => hero.gear.job_eq === "job_elementalist_t2_v1";
const frostActive = () => hero.frostStance && frostBadgeEquipped();
const frostZone = () => room.bossId != null ? "boss-" + room.bossId : room.zone;
const frostGauge = () => hero.frostGauges[frostZone()];
const zoneFrozen = () => (frostGauge()?.frozenUntil || 0) > Date.now();
const enemyFrozen = m => m.freeze > time || (!m.shared && zoneFrozen());
const enemyDisabled = m => m.stun > time || enemyFrozen(m);
function interruptEnemy(m) {
  m.cast = m.melee = null;
  m.releaseUntil = 0;
}
function applyEnemyControl(m, key, duration) {
  m[key] = Math.max(m[key] || 0, time + duration);
  interruptEnemy(m);
}
function startFrostAttack() {
  return frostActive() && frostZone() ? {zone:frostZone(), counted:false} : null;
}
function countFrostHit(attack) {
  if (!attack || attack.counted || attack.zone !== frostZone() || !frostActive()) return;
  attack.counted = true;
  const now = Date.now();
  const gauge = hero.frostGauges[attack.zone] ??= {charge:0, frozenUntil:0, immuneUntil:0};
  if (now < gauge.immuneUntil) return;
  if (++gauge.charge >= frostThreshold) {
    gauge.charge = 0;
    gauge.frozenUntil = now + 20000;
    gauge.immuneUntil = gauge.frozenUntil + 120000;
    if(sharedWanted)fieldCommand("ice",{weapon:equippedFamily()});
    for (const m of mobs) interruptEnemy(m);
    notice("區域冰封");
  }
  // The hit resolution already persists the character and refreshes the HUD.
}
let nextFrostHudTick = Infinity;
function updateFrostHUD() {
  const el = document.getElementById("frostGauge");
  const gauge = frostGauge(), now = Date.now();
  const frozen = now < gauge?.frozenUntil, immune = now < gauge?.immuneUntil;
  el.hidden = !frostZone() || !(frostActive() || immune);
  nextFrostHudTick = Infinity;
  if (el.hidden) return;
  const until = frozen ? gauge.frozenUntil : immune ? gauge.immuneUntil : 0;
  const remaining = Math.ceil((until-now)/1000);
  el.textContent = until ? (frozen ? "❄ 冰封 " : "❄ 冰封免疫 ") + remaining + " 秒" :
    "❄ 冰凍值 " + (gauge?.charge || 0) + "／" + frostThreshold;
  if (until) nextFrostHudTick = time + Math.max(.05,(until-now)/1000 - remaining + 1);
}
