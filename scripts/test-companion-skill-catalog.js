'use strict';
const assert = require('node:assert/strict');
const { CATALOG, createCompanion } = require('../src/shared/ownedCompanions');
const { skillLoadoutView, equipSkills } = require('../src/shared/companionSkills');
const plans = require('../src/services/companion/skillPlans.json');
const combat = require('../src/services/companion/squadCombat');
const tactical = require('../src/services/companion/tacticalState');
const { squadView } = require('../src/services/realtime/ownedCompanionCombat');

function encounter(definition, id, isBoss, stage) {
  const member = createCompanion(definition.key, 'companion');
  Object.assign(member, {level:50, advanceStage:stage});
  const plan = plans[member.key];
  equipSkills(member, [id], plan);
  if (member.key === 'little-otonashi-christmas')
    member.equipment.weapon = {itemType:'equipment', equipSlot:'weapon', weaponType:'dice', tier:'D', equipStats:{atk:1}};
  Object.assign(member, skillLoadoutView(member, plan));
  const team = combat.squad({level:50, attributes:{}, equipment:{}, inventory:[]}, [member], 'owner', 0);
  const [owner, ally] = team;
  const [skill] = ally.skills;
  assert.equal(skill.id, id);
  const monster = {id:'target', name:isBoss ? '大史王' : '普通怪', isBoss, level:1,
    calc:{...ally.stats, atk:80, def:10, flatDef:10, hit:100, dodge:0, maxHp:1000000}};
  const events = [];
  const act = (at, enemy = false, actingOrder = [ally]) => combat.advanceSquad({
    actors:team, actingOrder, monster, monsterHp:monster.calc.maxHp, monsterMaxHp:monster.calc.maxHp, at, enemy,
    events, optionsForActor:() => ({forcePlayerHit:true, monsterIsBoss:isBoss, zone:isBoss?'elite':'normal'}),
  });
  const reason = at => squadView(team, 'owner', true, at, [], [], monster)[0].skills[0].waitingReason;
  if (skill.kind === 'debuff' && isBoss) {
    assert.equal(reason(500), '目標免疫');
    act(500);
    assert.equal(ally.lastSkillId, undefined);
    assert.equal(tactical.debuffs(team, ally, 500, monster).length, 0);
    return;
  }
  if (['heal','shield','self_heal','regen'].includes(skill.kind) || skill.condition?.endsWith('_hp_below')) {
    assert.equal(reason(500), '未達血量門檻');
    owner.hp = ally.hp = 2;
  }
  if (skill.personal === 'giftDice' || skill.personal === 'midnightDice') {
    const weapon = ally.equipment.weapon;
    ally.equipment.weapon = null;
    assert.equal(reason(300), '需裝備骰子');
    act(300);
    assert.equal(ally.lastSkillId, undefined);
    ally.equipment.weapon = weapon;
    ally.attackAt = 500;
  }
  if (skill.kind === 'cleanse') {
    assert.equal(reason(500), '等待可淨化效果');
    owner.statusEffects = [{key:'poison',remaining:{mode:'turns',value:3}}];
  }
  if (skill.kind === 'riposte') {
    assert.equal(reason(500), '等待受擊');
    act(400, true);
    assert.ok(ally.riposteArmed && ally.hp > 0);
  }
  if (skill.kind === 'intercept') {
    assert.equal(reason(500), '等待主人受傷');
    const old = ally.hp;
    act(500, true, [owner]);
    assert.ok(ally.hp < old, 'guard takes a share of the owner hit');
  } else {
    assert.equal(reason(500), undefined);
    const result = act(500);
    switch (skill.kind) {
      case 'attack': case 'riposte':
        assert.ok(result.monsterHp < monster.calc.maxHp && events.some(e => e.kind === 'skill' && e.text.includes(skill.name) && e.value > 0));
        break;
      case 'heal': case 'self_heal':
        assert.ok(ally.healing > 0 && (owner.hp > 2 || ally.hp > 2));
        break;
      case 'shield':
        assert.ok(team.some(t => t.bellShield?.remaining > 0));
        break;
      case 'regen':
        tactical.pulse(team, 500 + skill.intervalMs, events);
        assert.ok(ally.healing > 0);
        break;
      case 'buff':
        assert.ok(team.some(t => tactical.maximum(t, skill.effectKey || 'squad_damage', 500) >= skill.value));
        break;
      case 'cleanse':
        assert.deepEqual(owner.statusEffects, []);
        break;
      case 'debuff':
        assert.ok(tactical.debuffs(team, ally, 500, monster).some(e => e.key === skill.effectKey && e.value === skill.value));
        if (skill.effectKey === 'companion_exposed') {
          assert.equal(tactical.exposed(team, ally, 500, monster), skill.value);
        } else {
          const field = {hit_down:'hit', def_down:'def', atk_down:'atk'}[skill.effectKey];
          assert.ok(tactical.monsterStats(team, ally, 500, monster)[field] < monster.calc[field]);
        }
        assert.equal(tactical.debuffs(team, ally, 500 + skill.durationMs, monster).length, 0);
        break;
      default: assert.fail('unverified skill kind ' + skill.kind);
    }
  }
  assert.equal(ally.lastSkillId, id);
  assert.equal(ally.skillCooldowns[id], 500 + skill.cooldownMs);
}

const random = Math.random;
const failures = [];
let total = 0, skills = 0;
try {
  Math.random = () => 0.45;
  for (const definition of CATALOG) {
    const member = Object.assign(createCompanion(definition.key), {level:50});
    const catalog = skillLoadoutView(member, plans[member.key]).learnableSkills.filter(s => s.learned);
    skills += catalog.length;
    for (const skill of catalog) for (const stage of [0, 6]) for (const boss of [false, true]) {
      total++;
      try { encounter(definition, skill.id, boss, stage); }
      catch (e) { failures.push([definition.name, skill.name, stage, boss ? '世界王' : '普通怪', e.message.split('\n')[0]].join(' / ')); }
    }
  }
} finally { Math.random = random; }
console.log(CATALOG.length + ' companions, ' + skills + ' skills, ' + total + ' scenarios, ' + failures.length + ' failures');
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
