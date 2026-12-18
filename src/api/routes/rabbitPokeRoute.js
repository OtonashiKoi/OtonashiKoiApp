"use strict";
function rabbitPokeRoute(serviceContext,{canPlayerAccessZone,checkZoneLevelRequirementWithBinding,fail,ok}) {
  return async (req,res,next) => {
    const receivedAt=Date.now();
    const rb=require("../../shared/rabbitWorldBoss");let release;
    try {
      const id=req.playerRecord.discordId;
      if(!canPlayerAccessZone(rb.ZONE,id))return res.status(404).json(fail("zone_not_found","找不到這個戰鬥區域"));
      const live=require("../../services/realtime/normalLiveCombat").normalLiveCombat;
      if(live.supports(rb.ZONE)) {
        const rules=require("../../shared/rabbitLiveEvent");
        // Register before any await: deadline processing must not overtake a
        // click already received by this runtime. The room queue owns writes.
        const result=await live.serial(rb.ZONE,async()=>{
          const room=live.zones.get(rb.ZONE),member=room?.members.get(String(id));
          if(!room||room.closed||!member||member.done||member.hp<=0)
            return {ok:false,reason:"只有本輪存活的參戰者能戳破蒸氣"};
          const [p,cs]=await Promise.all([serviceContext.progressRepository.findByPlayerId(id),
            serviceContext.worldBossServiceFor(rb.ZONE).getConfigWithStatus(id)]);
          const levelError=checkZoneLevelRequirementWithBinding(rb.ZONE,p?.level??1,null);
          if(!p||levelError)return {ok:false,reason:levelError||"找不到玩家進度"};
          if(!cs.status.canChallenge)return {ok:false,reason:"世界王目前不可挑戰"};
          const state=await serviceContext.monsterService.getState(rb.ZONE);
          if(!room||room.closed||!member||member.done||member.hp<=0||state.normalLive?.actors?.[id]?.id!==member.id)
            return {ok:false,reason:"只有本輪存活的參戰者能戳破蒸氣"};
          const next=structuredClone(state),poke=rules.pokeThrough(next,id,String(req.body?.castId||""),receivedAt,Number(req.body?.step),req.body?.steps);
          if(!poke.ok||poke.duplicate)return {...poke,event:rules.view(state,Date.now())};
          if(!await serviceContext.monsterService.saveStateIfActiveMonster(next,rb.ZONE,room.seq,state.currentHp))
            return {ok:false,reason:"蒸氣狀態正在更新，請重試"};
          live.updateScene(room,next,[],[]);
          return {...poke,event:rules.view(next,Date.now())};
        });
        return result.ok?res.json(ok(result)):res.status(409).json(fail("CAST_UNAVAILABLE",result.reason));
      }
      const p=await serviceContext.progressRepository.findByPlayerId(id);
      const levelError=checkZoneLevelRequirementWithBinding(rb.ZONE,p?.level??1,null);
      if(!p||levelError)return res.status(403).json(fail("LEVEL_REQUIRED",levelError||"找不到玩家進度"));
      release=await require("../../services/worldBoss/worldBossBattleLock").acquireWorldBossBattleLock(rb.ZONE);
      const cs=await serviceContext.worldBossServiceFor(rb.ZONE).getConfigWithStatus(id);
      if(!cs.status.canChallenge)return res.status(409).json(fail("BOSS_UNAVAILABLE","世界王目前不可挑戰"));
      const state=await serviceContext.monsterService.getState(rb.ZONE);
      if(!state?.damageMap?.[id])return res.status(403).json(fail("PARTICIPATION_REQUIRED","先參戰才能戳饅頭"));
      const mon=await serviceContext.monsterService.getMonsterById("event-mantou-rabbit");
      rb.advance(state,state.currentHp,mon.calc.maxHp,Object.keys(state.damageMap||{}).length);
      const result=rb.poke(state,id,String(req.body.castId||""));
      if(!result.ok)return res.status(409).json(fail("CAST_EXPIRED",result.reason));
      await serviceContext.monsterService.saveState(state,rb.ZONE);
      res.json(ok({...result,event:rb.view(state)}));
    }catch(e){next(e);}finally{release?.();}
  };
}
module.exports={rabbitPokeRoute};
