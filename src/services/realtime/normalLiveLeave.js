"use strict";
const steelSeal = require("./steelCrownSeal");

async function leave(engine, actorId, battleId, { persistentBoss, syncCompanions, calculateLiveBattleCooldownMs }) {
    actorId=String(actorId);
    const actor=engine.players.get(actorId);
    if(!actor||actor.joining||actor.id!==battleId)return {left:false,...engine.leaveStatus(actorId,battleId)};
    const zone=actor.initial.zone;
    return engine.serial(zone,async()=>{
      const a=engine.players.get(actorId),room=engine.zones.get(zone);
      if(!a||a.id!==battleId||a.done||!room||room.closed)return {left:false,...engine.leaveStatus(actorId,battleId)};
      if(persistentBoss(zone)&&a.hp<=0)throw Object.assign(new Error("已倒地，請等待隊友使用復活藥；全滅後可重新挑戰"),{status:409});
      for(let attempt=0;attempt<6;attempt++){
        const state=await room.sc.monsterService.getState(zone);
        if (zone === steelSeal.ZONE && steelSeal.targetsOf(steelSeal.currentCast(state, engine.now())).includes(actorId))
          throw Object.assign(new Error("封印中無法脫離戰鬥，請等待隊友解印"), { status: 409 });
        if(Number(state.activeMonsterSeq)!==room.seq||state.normalLive?.actors?.[actorId]?.id!==battleId||state.pendingLivePotion||state.activeTransition||state.activeEvent||Number(state.currentHp)<=0)throw Object.assign(new Error("戰鬥狀態更新中，請重試脫離戰鬥"),{status:409});
        const candidate=structuredClone(state);
        const leftAt=engine.now(),recoverAt=leftAt+calculateLiveBattleCooldownMs({endedAt:leftAt,now:leftAt,lost:true});
        candidate.normalLive.actors[actorId].active=false;
        candidate.normalLive.actors[actorId].leftAt=leftAt;
        candidate.normalLive.actors[actorId].recoverAt=recoverAt;
        syncCompanions(room,candidate,leftAt,new Map([...room.members].filter(([id])=>id!==actorId)));
        candidate.normalLiveDeath={...candidate.normalLiveDeath,[actorId]:{kind:"retreat",id:battleId,recoverAt,name:a.actorName,maxHp:a.maxHp,hp:a.hp}};
        const abandoned=persistentBoss(zone)&&[...room.members.values()].every(member=>member.actorId===actorId||member.done||member.hp<=0);
        const committed=abandoned?engine.wipeState(room,candidate,leftAt):candidate;
        if(!await room.sc.monsterService.saveStateIfActiveMonster(committed,zone,room.seq,state.currentHp))continue;
        a.retreated=true;a.lastAt=leftAt;a.recoverAt=recoverAt;
        require("../progress/battleLock").acquireWebBattle(actorId,"web",Math.max(0,recoverAt-engine.now()));
        engine.results.delete(actorId);
        engine.finishActor(room,a,candidate,"timeout");
        engine.updateScene(room,candidate,[],[]);
        if(abandoned){
          room.wiped=true;
          await room.sc.worldBossServiceFor?.(zone)?.markBossWiped?.().catch(error=>console.error('[HutaoWipe] battle timer reset pending',error));
          engine.finishRoom(room,candidate,"lose");
          engine.scene.ensure(zone,committed,room.monster,{force:true});
          engine.updateScene(room,committed,[],[]);
        }
        if(!room.companions.length&&[...room.members.values()].every(member=>member.done))engine.close(room);
        return {left:true,liveBattleId:battleId,...engine.leaveStatus(actorId,battleId)};
      }
      throw Object.assign(new Error("脫離戰鬥尚未成功，請重試"),{status:409});
    });
  }

module.exports = { leave };
