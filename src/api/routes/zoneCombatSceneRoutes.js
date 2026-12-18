const { requireAuth } = require('./requireAuth');
const { ok, fail } = require('../../shared/response');
const { normalizeZone, canPlayerAccessZone } = require('../../shared/zones');
const { zoneCombatScene: scene } = require('../../services/realtime/zoneCombatScene');
function mountZoneCombatSceneRoutes(router, serviceContext) {
  router.get('/api/combat/starter-companions',requireAuth,async(req,res,next)=>{
    try{
      const zone=normalizeZone(req.query.zone);
      if(!canPlayerAccessZone(zone,req.playerRecord.discordId))return res.status(403).json(fail('ZONE_FORBIDDEN','尚未開放此區域'));
      if (!require('../../services/realtime/normalLiveCombat').normalLiveCombat.starterNpcs) return res.json(ok([]));
      const roster=await require('../../services/realtime/starterCompanions').loadCompanions(serviceContext,zone);
      res.json(ok(roster.map(n=>({key:n.key,name:n.actorName,level:n.level,jobName:n.jobName,role:n.role,tier:n.tier,avatarUrl:n.avatarUrl,attributes:n.attributes,stats:n.stats,tickMs:n.tick,skill:n.skill,revision:n.revision}))));
    }catch(error){next(error);}
  });
  router.post('/api/combat/stance',requireAuth,async(req,res,next)=>{
    try {
      const {liveBattleId,stance}=req.body || {};
      if(typeof liveBattleId!=='string'||!liveBattleId||liveBattleId.length>100||typeof stance!=='string'||!stance||stance.length>40)
        return res.status(400).json(fail('INVALID_LIVE_STANCE','缺少有效的戰鬥或招式'));
      const engine=require('../../services/realtime/normalLiveCombat').normalLiveCombat;
      await engine.ready(serviceContext);
      res.json(ok(await engine.setStance(req.playerRecord.discordId,liveBattleId,stance)));
    }catch(error){if(error.statusCode || error.status)return res.status(error.statusCode || error.status).json(fail('LIVE_STANCE_REJECTED',error.message));next(error);}
  });
  router.post('/api/combat/barrier-mage/cast',requireAuth,async(req,res,next)=>{
    try {
      const {liveBattleId,operationId}=req.body || {};
      if(typeof liveBattleId!=='string'||!liveBattleId||liveBattleId.length>100)
        return res.status(400).json(fail('INVALID_BATTLE_ID','缺少有效的戰鬥識別碼'));
      const engine=require('../../services/realtime/normalLiveCombat').normalLiveCombat;
      await engine.ready(serviceContext);
      res.json(ok(await require('../../services/realtime/liveBarrierMage').cast(engine,req.playerRecord.discordId,liveBattleId,operationId)));
    }catch(error){if(error.statusCode || error.status)return res.status(error.statusCode || error.status).json(fail('BARRIER_MAGE_REJECTED',error.message));next(error);}
  });
  router.post('/api/combat/sun-spirit/cast',requireAuth,async(req,res,next)=>{
    try {
      const {liveBattleId,operationId,action,targetId}=req.body || {};
      if(typeof liveBattleId!=='string'||!liveBattleId||liveBattleId.length>100)return res.status(400).json(fail('INVALID_BATTLE_ID','缺少有效的戰鬥識別碼'));
      const engine=require('../../services/realtime/normalLiveCombat').normalLiveCombat;
      await engine.ready(serviceContext);
      res.json(ok(await require('../../services/realtime/liveSunSpirit').cast(engine,req.playerRecord.discordId,liveBattleId,operationId,action,targetId)));
    }catch(error){if(error.statusCode || error.status)return res.status(error.statusCode || error.status).json(fail('SUN_SPIRIT_REJECTED',error.message));next(error);}
  });
  router.post('/api/combat/battle-banner/cast',requireAuth,async(req,res,next)=>{
    try {
      const {liveBattleId,operationId}=req.body || {};
      if(typeof liveBattleId!=='string'||!liveBattleId||liveBattleId.length>100)return res.status(400).json(fail('INVALID_BATTLE_ID','缺少有效的戰鬥識別碼'));
      const engine=require('../../services/realtime/normalLiveCombat').normalLiveCombat;
      await engine.ready(serviceContext);
      res.json(ok(await require('../../services/realtime/liveBattleBanner').cast(engine,req.playerRecord.discordId,liveBattleId,operationId)));
    }catch(error){if(error.statusCode || error.status)return res.status(error.statusCode || error.status).json(fail('BATTLE_BANNER_REJECTED',error.message));next(error);}
  });
  router.post('/api/combat/bard/switch',requireAuth,async(req,res,next)=>{
    try {
      const {liveBattleId,operationId,enabled}=req.body || {};
      if(typeof liveBattleId!=='string'||!liveBattleId||liveBattleId.length>100)return res.status(400).json(fail('INVALID_BATTLE_ID','缺少有效的戰鬥識別碼'));
      const engine=require('../../services/realtime/normalLiveCombat').normalLiveCombat;
      await engine.ready(serviceContext);
      res.json(ok(await require('../../services/realtime/liveBardSwitch').setEnabled(engine,req.playerRecord.discordId,liveBattleId,operationId,enabled)));
    }catch(error){if(error.statusCode || error.status)return res.status(error.statusCode || error.status).json(fail('BARD_SWITCH_REJECTED',error.message));next(error);}
  });
  router.post('/api/combat/leave',requireAuth,async(req,res,next)=>{
    try {
      const battleId=req.body?.liveBattleId;
      if(typeof battleId!=='string'||!battleId||battleId.length>100)return res.status(400).json(fail('INVALID_BATTLE_ID','缺少有效的戰鬥識別碼'));
      const engine=require('../../services/realtime/normalLiveCombat').normalLiveCombat;
      await engine.ready(serviceContext);
      res.json(ok(await engine.leave(req.playerRecord.discordId,battleId)));
    }catch(error){if(error.status===409)return res.status(409).json(fail('LIVE_LEAVE_BUSY',error.message));next(error);}
  });
  router.post(['/api/combat/hellfang/part','/api/combat/midnight/part'],requireAuth,async(req,res,next)=>{
    try {
      if (req.path.endsWith("/midnight/part")) return res.status(409).json(fail("SINGLE_BODY_BOSS","午夜鈴姬只有一個攻擊目標。"));
      const {liveBattleId,part}=req.body||{};
      if(typeof liveBattleId!=='string'||!liveBattleId||liveBattleId.length>100||typeof part!=='string')
        return res.status(400).json(fail('INVALID_HELLFANG_PART','缺少戰鬥或部位識別碼'));
      const engine=require('../../services/realtime/normalLiveCombat').normalLiveCombat;
      await engine.ready(serviceContext);
      res.json(ok(await require("../../services/realtime/hellfangLiveCombat").selectPart(engine,req.playerRecord.discordId,liveBattleId,part)));
    }catch(error){
      if(Number(error.status)>=400&&Number(error.status)<500)return res.status(error.status).json(fail(error.code||'HELLFANG_PART_REJECTED',error.message));
      next(error);
    }
  });
  router.get('/api/combat/live-session',requireAuth,async(req,res,next)=>{
    try {await require("../../services/realtime/normalLiveCombat").normalLiveCombat.ready(serviceContext);res.json(ok(require('../../services/realtime/normalLiveCombat').normalLiveCombat.status(req.playerRecord.discordId)));}catch(error){next(error);}
  });
  router.get('/api/combat/scene', requireAuth, async (req,res,next) => {
    try {
      const zone=normalizeZone(req.query.zone);
      if(!canPlayerAccessZone(zone,req.playerRecord.discordId)||!scene.supports(zone))return res.json(ok(null));
      await require("../../services/realtime/normalLiveCombat").normalLiveCombat.ready(serviceContext);
      scene.watch(req.playerRecord.discordId,zone);
      const [state,monsters]=await Promise.all([serviceContext.monsterService.getState(zone),serviceContext.monsterService.listMonsters({includeDisabled:false,zone})]);
      const monster=monsters.find(m=>Number(m.seq)===Number(state.activeMonsterSeq));
      const current=scene.ensure(zone,state,monster);
      if(current && require('../../services/realtime/liveControlGauges').supports(zone)) current.controlGauges=state.liveControlGauges || null;
      if(current && zone==='metal_throne') current.steelCrownSeal=require('../../services/realtime/steelCrownSeal').view(state,Date.now());
      if(current && zone === 'hellfire_depths') current.hellfangParts=require('../../services/realtime/hellfangLiveCombat').view(state,Date.now(),zone);
      if(current && zone===require('../../shared/christmasBosses').MIDNIGHT) current.midnightRain=require('../../services/realtime/midnightLiveCombat').view(state,Date.now());
      res.json(ok(scene.publicSnapshot(current)));
    } catch(error) {next(error);}
  });
}
module.exports={mountZoneCombatSceneRoutes};
