"use strict";
const { randomUUID } = require("crypto");
const { AppError } = require("../../shared/errors");
const { calculateBattleTickMs, calculateLiveBattleCooldownMs } = require("../../shared/battleTiming");
const { normalMaxHp, scaleNormalMonster } = require("../monster/normalCoopScaling");
const { buildTimeline } = require("../../shared/battlePresentationParser");
const { encounterCount, LIVE_ZONES } = require("../../shared/encounterGroup");
const riichi = require("./liveRiichi"), riichiRules = require("../../shared/hutaoRiichiCard");
const hutaoEntry = require("./hutaoLiveEntry"), livePotions = require("./liveBattlePotions");
const rabbitEntry = require("./rabbitLiveEntry"), rabbit = require("../../shared/rabbitLiveEvent");
const worldBossAnnouncement = require("./liveWorldBossAnnouncement");
const controls = require("./liveControlGauges"), jobGauges = require("./liveJobGauges");
const bossRiichi = require("./hutaoBossRiichi");
const hutaoQuiz = require("./hutaoLiveQuiz");
const steelSeal = require("./steelCrownSeal");
const steelEntry = require("./steelCrownEntry"), steelLive = require("./steelCrownLiveCombat");
const hellfangEntry = require("./hellfangLiveEntry"), hellfang = require("./hellfangLiveCombat"), hellfangStages = require("./hellfangStages");
const { zoneCombatScene } = require("./zoneCombatScene");
const { playerEventBus } = require("./playerEventBus");
const { beginMonsterAction, recordMonsterAction, saveMonsterClock, applyMonsterHp } = require("./monsterActionClock");
const {syncCompanions,advanceCompanions}=require('./starterCompanionCombat');
const {liveForEncounter,createLiveRoom,startRoomClock,startStarterRooms}=require('./starterCompanionRooms');
const owned = require("./ownedCompanionCombat");
const midnight = require("./midnightLiveCombat");
const persistentBoss = zone => zone === hutaoEntry.ZONE || zone === rabbit.ZONE || zone === steelSeal.ZONE || hellfang.usesLiveBossRules(zone);
// The only clock advances combat. Requests join a session; they never carry damage,
// HP, rewards, attack timestamps or a client-selected attack frequency.
class NormalLiveCombat {
  constructor({ now=Date.now, scene=zoneCombatScene, emit=(id,data)=>playerEventBus.emit(id,data), auto=true, starterNpcs=false }={}) {
    this.now=now;this.scene=scene;this.emit=emit;this.auto=auto;this.starterNpcs=starterNpcs;
    this.reports=new Map();this.rewardReports=new Map();this.zones=new Map();this.players=new Map();this.queues=new Map();this.results=new Map();this.vitals=new Map();this.scene.liveMode=true;this.scene.actorSnapshot=zone=>this.actorSnapshot(zone);
  }
  supports(zone) { return LIVE_ZONES.has(zone); }
  recoveryUntil(actorId) { return Number(this.vitals.get(String(actorId))?.recoverAt)||0; }
  leaveStatus(actorId,battleId) {
    const v=this.vitals.get(String(actorId));
    return v?.id===battleId&&v.retreated?{recoveryUntil:v.recoverAt,cooldownMs:Math.max(0,v.recoverAt-this.now())}:{};
  }
  async clickSteelSeal(actorId, castId, operationId) { return steelLive.click(this, actorId, castId, operationId); }
  async selectHellfangPart(actorId, battleId, part) { return hellfang.selectPart(this, actorId, battleId, part); }
  async leave(actorId, battleId) {
    return require("./normalLiveLeave").leave(this, actorId, battleId, { persistentBoss, syncCompanions, calculateLiveBattleCooldownMs });
  }
  async setStance(actorId, battleId, requested) {
    return require("./liveBattleStance").setStance(this, String(actorId), battleId, requested);
  }
  serial(zone,work) {
    const next=(this.queues.get(zone)||Promise.resolve()).catch(()=>{}).then(work);
    this.queues.set(zone,next);return next;
  }
  ready(sc){
    if(!this.recovery)this.recovery=require("./normalLiveRecovery").recoverNormalLive(sc,this).then(async()=>{
      if(this.auto&&!this.rewardRecoveryTimer){this.rewardRecoveryTimer=setInterval(()=>{for(const zone of LIVE_ZONES)this.serial(zone,async()=>{await require("./normalLiveSettlement").recover(sc,zone,this);await require("./normalLiveRecovery").recoverPendingLiveRewards(sc,zone,this);}).catch(e=>console.error("[LiveRewardRecovery]",zone,e.message));},10000);this.rewardRecoveryTimer.unref?.();}
      await startStarterRooms(this,sc);
    });return this.recovery;
  }
  async join({sc,zone,monster,state,actorId,actorName,stats,monsterStats,options,tickMs,onStart}) {
    actorId=String(actorId);
    let promise;
    await this.serial(zone,async()=>{
      if(this.players.has(actorId))throw Object.assign(new Error("你已在即時戰鬥中"),{code:"LIVE_BATTLE_ACTIVE"});
      this.players.set(actorId,{joining:true});
      let eventChoice;
      try {
      let fresh=await sc.monsterService.getState(zone);
      const expectedHp = fresh.currentHp;
      if (hellfang.usesLiveBossRules(zone)) fresh = await hellfang.prepareState(sc, actorId, fresh, monster, options.part, zone);
      if(Number(fresh.activeMonsterSeq)!==Number(monster.seq)||fresh.activeTransition||fresh.activeEvent||Number(fresh.currentHp)<=0)throw new AppError("scene_transition","怪物已換場，下一批準備中，請稍後重試。",409);
      let room=this.zones.get(zone);
      if(!room||room.seq!==Number(monster.seq)||room.closed) {
        room=await createLiveRoom(this,sc,zone,monster,fresh,monsterStats);
        this.zones.set(zone,room);
      }
      const previous=fresh.normalLiveDeath?.[actorId] || fresh.normalLive?.actors?.[actorId],v=this.vitals.get(actorId);
      if(persistentBoss(zone)&&fresh.normalLive?.actors?.[actorId]?.hp<=0
        &&Object.entries(fresh.normalLive.actors).some(([id,member])=>id!==actorId&&member.active&&member.hp>0))
        throw Object.assign(new Error("本輪已倒地，請等待隊友使用復活藥"),{code:"LIVE_AWAITING_REVIVE",status:409});
      if(Math.max(Number(previous?.recoverAt)||0,Number(v?.recoverAt)||0)>this.now())throw Object.assign(new Error(previous?.kind==="retreat"||v?.retreated?"脫離恢復中，請稍後再出戰":"死亡恢復中，請稍後再出戰"),{code:"LIVE_DEATH_COOLDOWN"});
      const id=randomUUID(),start=this.now()+300;
      const a={id,actorId,actorName,stats:structuredClone(stats),monsterStats:structuredClone(monsterStats),options:structuredClone(options),session:{},hp:stats.maxHp,maxHp:stats.maxHp,attackAt:start,tick:tickMs||calculateBattleTickMs(stats.agi||1),attacks:0,logs:[],logPackets:[],actionSeq:0,dice:[],result:null,done:false};
      if (hellfang.usesLiveBossRules(zone)) a.part = zone === midnight.ZONE ? "body" : options.part;
      promise=new Promise((resolve,reject)=>Object.assign(a,{resolve,reject}));
      const live=liveForEncounter(fresh,zone,room.seq);
      const candidate={...fresh,normalLiveSpawnAt:room.epoch,normalLive:{...live,actors:{...live.actors,[actorId]:{id,name:actorName,maxHp:a.maxHp,hp:a.hp,active:true,recovery:zone===hellfang.ZONE?{...options.liveRecovery,hellfangBook:require("./hellfangBestiary").target(monster)}:options.liveRecovery||{},startedAt:this.now()}}}};
      if (controls.supports(zone)) controls.ensure(candidate, this.now(), options.liveControlSeed);
      const progress = await sc.progressRepository?.findByPlayerId?.(actorId);
      a.riichi = { ...(progress?.hutaoRiichi || {}) };
      candidate.normalLive.actors[actorId].riichi = a.riichi;
      candidate.normalLive.actors[actorId].slot = Number(progress?.activeCharacterSlot || 1);
      candidate.normalLive.actors[actorId].seasonKey = progress?.seasonKey;candidate.normalLive.actors[actorId].barrierCooldownUntil = Number(v?.barrierCooldownUntil) || 0;candidate.normalLive.actors[actorId].sunSpiritCooldownUntil=Number(v?.sunSpiritCooldownUntil)||0;candidate.normalLive.actors[actorId].battleBannerUntil=v?.zone===zone&&Number(v?.battleBannerUntil)>this.now()?Number(v.battleBannerUntil):0;candidate.normalLive.actors[actorId].bardEnabled=false;
      if (hellfang.usesLiveBossRules(zone)) candidate.normalLive.actors[actorId].part = a.part;
      if (zone === midnight.ZONE) midnight.ensure(candidate);
      eventChoice = await require("../worldBoss/eventBossChoice").reserve(sc, actorId, zone, id);
      await owned.join(sc,zone,a,candidate.normalLive.actors[actorId],this.now());
      let entry;
      if (zone === hutaoEntry.ZONE) {
        bossRiichi.initialize(candidate, this.now());
        entry = await hutaoEntry.prepare(sc, actorId, actorName, id, this.now());
      } else if (zone === rabbit.ZONE) {
        rabbit.ensure(candidate);
        entry = await rabbitEntry.prepare(sc, actorId, actorName, id, this.now());
      }
      if (zone === steelEntry.ZONE) entry = await steelLive.prepareEntry(sc, actorId, actorName, id, candidate);
      if (hellfang.usesLiveBossRules(zone)) {
        entry = await hellfangEntry.prepare(sc, actorId, actorName, id,
          monster.entryFee ?? require("../../shared/zones").getZoneDefaultEntryFee(zone), zone);
      }
      if (entry) candidate.normalLive.actors[actorId].entry = entry;
      await require("./potionPreparation").equip(sc, actorId, id, progress, candidate.normalLive.actors[actorId]);
      syncCompanions(room,candidate,this.now(),new Map([...room.members,[actorId,a]]));
      const announcement = worldBossAnnouncement.claim(candidate, zone, monster, actorId, actorName, this.now());
      if(!await sc.monsterService.saveStateIfActiveMonster(candidate,zone,monster.seq,expectedHp)) {
        if (zone === rabbit.ZONE) await rabbitEntry.abort(sc, actorId, actorName, entry);
        if (zone === hutaoEntry.ZONE) await hutaoEntry.abort(sc, actorId, actorName, entry);
        if (zone === steelEntry.ZONE) await steelEntry.abort(sc, actorId, actorName, entry);
        if (hellfang.usesLiveBossRules(zone)) await hellfangEntry.abort(sc, actorId, actorName, entry);
        throw new AppError("scene_transition","共鬥狀態更新中，請稍後重試。",409);
      }
      if (eventChoice) {
        const admitted = eventChoice;
        eventChoice = null;
        await admitted.confirm();
      }
      if (zone === hutaoEntry.ZONE) await hutaoQuiz.initializeRun(sc,candidate);
      if (hellfang.usesLiveBossRules(zone)) await hellfang.startDeadline(sc,room);
      if (entry) await (zone === rabbit.ZONE ? rabbitEntry : zone === steelEntry.ZONE ? steelEntry : hellfang.usesLiveBossRules(zone) ? hellfangEntry : hutaoEntry).commit(sc, actorId, entry).catch(error => console.error("[LiveBossEntry] durable admission pending", error.message));
      room.members.set(actorId,a);this.players.set(actorId,a);
      const scene=this.scene.ensure(zone,candidate,monster);
      this.updateScene(room,candidate,[],[]);
      const initial={...jobGauges.view(a.options),liveBattleId:id,livePending:true,playerName:actorName,zone,outcome:"",logs:[],rewardLines:[],drops:[],playerMaxHp:a.maxHp,finalPlayerHp:a.hp,monsterName:monster.name,monsterImageUrl:monster.imageUrl||null,monsterElement:zone===hellfang.ZONE?hellfangStages.current(candidate,monster):monster.element||null,monsterElementLevel:monster.elementLevel||0,monsterStartHp:candidate.currentHp,monsterMaxHp:normalMaxHp(candidate,monster),encounterCount:encounterCount(candidate,monster),weaponType:stats.weaponType,tickMs:a.tick,sharedScene:this.scene.publicSnapshot(scene)};
      if (hellfang.usesLiveBossRules(zone)) { initial.part = a.part; if (zone === hellfang.ZONE) initial.parts = hellfang.view(candidate,this.now(),zone); }
      a.initial=initial;
      onStart?.(initial);this.emit(actorId,{type:"normal_live_start",data:{zone,...initial}});
      startRoomClock(this,room);
      if (announcement) worldBossAnnouncement.deliver(sc, announcement).catch(error => console.warn("[LiveWorldBossStart] Discord", error.message));
      } catch(error){if(this.players.get(actorId)?.joining)this.players.delete(actorId);await eventChoice?.cancel();throw error;}
    });
    return promise;
  }
  partyEffects(room, recipient, state) {
    return require("./normalLiveAction").partyEffects(room, recipient, state, this.now()); }
  action(room,a,state,enemy,clock=beginMonsterAction(room,state,this.now(),enemy),hitPotionHeal) { return require("./normalLiveAction").action(this,room,a,state,enemy,clock,hitPotionHeal); }  async advance(zone) {
    return this.serial(zone,async()=>{
      const room=this.zones.get(zone);if(!room||room.closed)return;
      if (room.midnightWakeAt && this.now() < Math.min(room.midnightWakeAt, room.battleDeadlineAt || Infinity)) return;
      if (room.rabbitCastWakeAt && this.now() < room.rabbitCastWakeAt) return;
      if(this.auto&&room.companions.length&&require('../access/maintenanceStore').isActive())return;
      const nextHumanAt=Math.min(...[...room.members.values()].filter(a=>!a.done&&a.hp>0)
        .map(a=>Math.min(a.announcedAt===a.attackAt?a.attackAt:a.attackAt-120, riichiRules.hasCard(a.options.equipped) ? Number(a.riichi?.nextAt || this.now()) : Infinity)));
      if(this.now()<Math.min(room.enemyAt,room.npcWakeAt||Infinity,room.ownedWakeAt||Infinity,nextHumanAt,room.steelSealDeadlineAt||Infinity,room.rabbitCastWakeAt||Infinity))return;
      let state=await room.sc.monsterService.getState(zone);
      if (hellfang.usesLiveBossRules(zone) && await hellfang.expireDeadline(this,room,state)) return;
      if (state.pendingLivePotion) state = await livePotions.recover(room, this, state);if(state.pendingBattleBanner)state=await require('./liveBattleBanner').recover(room,this,state);
      if(Number(state.activeMonsterSeq)!==room.seq||state.activeTransition||state.activeEvent||Number(state.currentHp)<=0) {
        this.failRoom(room,new Error("共鬥怪物已換場，本場停止；已提交傷害保留"));return;
      }
      state = await require("./autoBattlePotions").apply(this,room,state);
      if (await hutaoQuiz.beforeAdvance(this,room,state) || await hellfangStages.beforeAdvance(this,room,state)) return;
      if (zone === midnight.ZONE && await midnight.waitForRain(this,room,state)) return;
      if (zone === rabbit.ZONE) {
        if (rabbit.expire(state, this.now())) {
          if (!await room.sc.monsterService.saveStateIfActiveMonster(state,zone,room.seq,state.currentHp)) return;
          for (const a of room.members.values()) { const saved=state.normalLive.actors[a.actorId]; if (saved) a.hp=saved.hp; }
          this.updateScene(room,state,[],[]);
          return;
        }
        if (rabbit.ensure(state).cast) { this.updateScene(room,state,[],[]); return; }
      }
      const at=this.now(),enemy=at>=room.enemyAt||(zone===hellfang.ZONE&&hellfangStages.ultimateDue(state,at)),clock=beginMonsterAction(room,state,at,enemy);
      const companionsChanged=syncCompanions(room,state,at);
      for(const a of room.members.values())if(!a.done)require("../progress/battleLock").refreshWebBattle(a.actorId);
      const windups=[...room.members.values()].filter(a=>!a.done&&a.hp>0&&a.attackAt>at&&a.attackAt-at<=120&&a.announcedAt!==a.attackAt);
      if(windups.length){
        const s=this.scene.ensure(zone,state,room.monster);
        for(const a of windups){
          a.announcedAt=a.attackAt;a.windupId=randomUUID();
          s.events.push({id:a.windupId,at:a.attackAt,actorId:a.actorId,actorName:a.actorName,weaponType:a.stats.weaponType,kind:'hit',damage:0,crit:false,fx:'hit'});
        }
        // Publish the complete pulse once, rather than one growing snapshot
        // per actor to every watcher. Each cue retains its own contact clock.
        s.revision=++this.scene.revision;this.scene.publish(s);
      }
      // One enemy pulse targets every currently alive participant. A player's own
      // AGI can suppress that response, but cannot change other players' clock.
      const targets=[...room.members.values()].filter(a=>!a.done&&a.hp>0&&(enemy||a.attackAt<=at||riichi.due(a,at)));
      const npcDue=(room.companions||[]).some(n=>state.normalLive?.npcs?.[n.key]?.selected&&state.normalLive.npcs[n.key].hp>0&&(enemy||state.normalLive.npcs[n.key].attackAt<=at));
      const sealDue=zone===steelSeal.ZONE&&steelSeal.nextDeadline(state)<=at;
      if(!targets.length&&!npcDue&&!owned.due(room,state,at,enemy)&&!companionsChanged&&!sealDue) {if(enemy)room.enemyAt=room.epoch+(Math.floor((at-room.epoch)/room.enemyTick)+1)*room.enemyTick;return;}
      const contacts=[],health=[],steps=[];
      let candidate=structuredClone(state);
      const {mark:quizMark,hp:quizHp}=hutaoQuiz.threshold(room,state);
      const rabbitThreshold=zone === rabbit.ZONE ? rabbit.nextThreshold(state,normalMaxHp(state,room.monster)) : null;
      clock.liveHpLocked = Boolean(quizMark || rabbitThreshold);
      const sealState=zone===steelSeal.ZONE?steelLive.beforePulse(candidate,at,enemy,room,clock):{changed:false,deaths:[]};
      let sealChanged=sealState.changed; const sealDeaths=sealState.deaths;
      if (zone === hutaoEntry.ZONE) clock.hutaoBossRiichi = bossRiichi.claim(candidate, at, enemy, controls.active(candidate, at).active);
      room.riichiPulses = enemy ? new Map() : riichi.prepare(room, candidate, at);
      if (enemy) owned.advance(room,candidate,{at,enemy,clock,contacts,health,steps,beforeOwner:true});
      for(const a of targets.filter(member=>Number(candidate.normalLive.actors?.[member.actorId]?.hp)>0)) {
        if(candidate.currentHp<=0&&!enemy)break;
        const beforeHp=a.hp;
        const input=enemy?{...candidate,currentHp:state.currentHp}:candidate;
        const prospective=scaleNormalMonster(input,room.monster,{...input.damageMap,[a.actorId]:{...input.damageMap?.[a.actorId],damage:Math.max(1,Number(input.damageMap?.[a.actorId]?.damage)||0)}});
        const attack = heal => this.action(room,a,enemy?input:{...input,...prospective},enemy,clock,heal);
        const result = enemy ? await require("./hitPotion").resolve(this,room,candidate,a,attack) : attack();
        if (![result.finalMonsterHp,result.finalPlayerHp,result.totalDamage].every(Number.isFinite)) throw new Error("Invalid live combat result; damage was not committed");
        recordMonsterAction(clock,result,input.currentHp);
        const map={...candidate.damageMap},prior=map[a.actorId]||{};
        const dealt=Math.max(0,Math.round(Number(result.totalDamage)||0));
        const partHit = zone === midnight.ZONE ? midnight.applyDamage(candidate,a,result,at) : zone === hellfang.ZONE ? hellfang.applyDamage(candidate,a,result,at) : null;
        const actual=partHit?partHit.directDamage:Math.min(enemy?candidate.currentHp:prospective.currentHp,
          quizMark ? Math.max(0,candidate.currentHp-quizHp) : rabbitThreshold ? Math.max(0,candidate.currentHp-rabbitThreshold.hp) : dealt,dealt);
        const mirrorDamage=partHit?partHit.damage-actual:0;
        map[a.actorId]={...prior,name:a.actorName,level:a.options.playerLevel||1,damage:(Number(prior.damage)||0)+actual+mirrorDamage,taken:(Number(prior.taken)||0)+Math.max(0,Number(result.damageTaken)||0)};
        if (controls.supports(zone) && !enemy) controls.credit({ ...candidate, damageMap: map }, a.actorId, actual, at);
        if (zone === rabbit.ZONE && !enemy) rabbit.recordHit(candidate, actual, at);
        const assist=result.combatStats?.supportShotBySource||{};
        for(const[id,value]of Object.entries(result.assistLedger?.bySource||{})){const delta=Number(value)-(Number(a.result?.assistLedger?.bySource?.[id])||0);if(delta>0){const entry=map[id]||{};map[id]={...entry,assist:(Number(entry.assist)||0)+delta};}}
        for (const [id, value] of Object.entries(assist)) {
          if (id === a.actorId || !(value > 0)) continue;
          const available = map[a.actorId].damage - (Number(prior.damage) || 0);
          const credit = zone === midnight.ZONE ? Math.min(available, Number(value)) : Number(value);
          const entry = map[id] || {};
          map[id] = { ...entry, damage: (Number(entry.damage) || 0) + credit };
          map[a.actorId].damage -= Math.min(available, credit);
        }
        const hero = candidate.normalLive.actors[a.actorId].ownedSquad?.[0];
        if (hero) hero.damage += Math.max(0, map[a.actorId].damage - (Number(prior.damage) || 0));
        for (const id of Object.keys(assist)) {
          const provider = candidate.normalLive.actors[id]?.ownedSquad?.[0];
          if (provider && id !== a.actorId) provider.damage += Math.max(0, map[id].damage - (candidate.damageMap?.[id]?.damage || 0));
        }
        const scaled=scaleNormalMonster(candidate,room.monster,map);
        // Combat clamps lethal HP to zero while damage can include overkill.
        const hpWithoutHealing=Math.max(0,(enemy?input.currentHp:prospective.currentHp)-dealt);
        const monsterHealed=Math.max(0,result.finalMonsterHp-hpWithoutHealing);
        candidate={...candidate,...scaled,currentHp:hellfang.usesLiveBossRules(zone)?candidate.currentHp:Math.max(0,Math.min(normalMaxHp({...candidate,...scaled},room.monster),scaled.currentHp-actual+(enemy?0:monsterHealed))),damageMap:map,participants:[...new Set([...(candidate.participants||[]),a.actorId])],lastHitAt:new Date(at).toISOString()};
        if (zone === steelSeal.ZONE) steelSeal.crossThreshold(candidate, normalMaxHp(candidate, room.monster), at);
        const timeline=buildTimeline(result.roundLogs,a.actorName,room.monster.name,result.diceEvents);
        let budget=Math.min(scaled.currentHp,actual),segment=0;
        for(const e of timeline){
          if(e.target==='enemy'&&['hit','miss'].includes(e.type)){
            const damage=e.type==='hit'?Math.min(budget,Math.max(0,Number(e.value)||0)):0;budget-=damage;
            contacts.push({id:!enemy&&a.windupId&&!contacts.some(c=>c.actorId===a.actorId)?a.windupId:randomUUID(),at,actorId:a.actorId,actorName:a.actorName,weaponType:a.stats.weaponType,kind:e.type,damage,crit:!!e.crit,fx:e.fx||'hit'});
          }
          if(e.target==='player'&&['hit','miss','heal'].includes(e.type))health.push({actorId:a.actorId,id:randomUUID(),at,hp:Number.isFinite(e.hp)?e.hp:null,kind:e.type,damage:Math.max(0,Number(e.value)||0),segment:segment++});
        }
        if(budget>0)contacts.push({id:randomUUID(),at,actorId:a.actorId,actorName:a.actorName,weaponType:a.stats.weaponType,kind:'hit',damage:budget,crit:false,fx:'hit'});
        const total=result.cumulative;
        if (hellfang.usesLiveBossRules(zone)) total.totalDamage = (Number(a.result?.totalDamage) || 0) + actual + mirrorDamage;
        candidate.normalLive.actors[a.actorId]={...candidate.normalLive.actors[a.actorId],hp:result.finalPlayerHp,maxHp:result.playerMaxHp||a.maxHp,barrierMageShield:require("./liveBarrierMage").remaining(result.playerActiveEffects),lastAt:at,result:structuredClone(total),recoverAt:result.finalPlayerHp<=0?at+30000:0,active:result.finalPlayerHp>0&&candidate.currentHp>0};
        if (!enemy) require("../../shared/livingMonsterRewards").recordDefeatedUnits(candidate, room.monster, zone, scaled.currentHp, scaled.coopMaxHp);
        if(result.finalPlayerHp<=0)candidate.normalLiveDeath={...candidate.normalLiveDeath,[a.actorId]:{recoverAt:at+30000,name:a.actorName,maxHp:a.maxHp}};
        if (controls.supports(zone) && !enemy) {
          const triggered = controls.add(candidate, a, result, at, zone);
          for (const kind of triggered) result.roundLogs.push(kind === "stun" ? "⛰️ 巨神震擊！世界王暈眩20秒，正在共鬥的全體立即免傷。" : "🧊 區域冰封！世界王冰封20秒，正在共鬥的全體立即免傷。");
        }
        steps.push({a,result,beforeHp}); if (zone === midnight.ZONE && candidate.normalLive.midnight.rain) break; if (!enemy && zone===hellfang.ZONE && candidate.normalLive?.hellfangStages?.cast?.status === "charging") break;
        if (quizMark && candidate.currentHp <= quizHp) {
          hutaoQuiz.clamp(candidate,quizMark,quizHp);
          break;
        }
        if (!enemy && rabbitThreshold && candidate.currentHp <= rabbitThreshold.hp) {
          candidate.currentHp = rabbitThreshold.hp;
          rabbit.startCast(candidate,rabbitThreshold.mark,at);
          break;
        }
      }
      const ownedChanged=owned.advance(room,candidate,{at,enemy,clock,contacts,health,steps});
      if (zone === midnight.ZONE && enemy) midnight.recordMove(candidate,steps,at);
      if (!hellfang.usesLiveBossRules(zone)) applyMonsterHp(candidate, room, clock);
      else if (zone === hellfang.ZONE && enemy) {
        const change = hellfangStages.afterPulse(candidate, at, normalMaxHp(state, room.monster), hellfangStages.ultimateDue(state, at));
        if (change) for (const step of steps) step.result.roundLogs.push(change);
      }
      if (rabbitThreshold && candidate.currentHp <= rabbitThreshold.hp) {
        candidate.currentHp = rabbitThreshold.hp;
        rabbit.startCast(candidate,rabbitThreshold.mark,at);
      }
      if (zone === steelSeal.ZONE) sealChanged=steelLive.afterPulse(candidate,at,enemy,steps,clock,sealDeaths)||sealChanged;
      const npcChanged=candidate.normalLive?.hutaoQuizMark === quizMark
        ? false : advanceCompanions(room,candidate,{at,enemy,enemyHp:state.currentHp,contacts,health,clock});
      if(!steps.length&&!npcChanged&&!ownedChanged&&!companionsChanged&&!sealChanged){if(enemy)room.enemyAt=room.epoch+(Math.floor((at-room.epoch)/room.enemyTick)+1)*room.enemyTick;return;}
      if(!hellfang.usesLiveBossRules(zone))applyMonsterHp(candidate,room,clock);
      if (rabbitThreshold && candidate.currentHp < rabbitThreshold.hp) candidate.currentHp = rabbitThreshold.hp;
      hutaoQuiz.clamp(candidate,quizMark,quizHp);
      if (persistentBoss(zone) && !hellfang.usesLiveBossRules(zone)) candidate.worldBossPartsHp = { body: candidate.currentHp };
      for(const {a,result} of steps)candidate.normalLive.actors[a.actorId].active=result.finalPlayerHp>0&&candidate.currentHp>0;
      steelLive.deathContacts(health,sealDeaths,state,at);
      require("../../shared/livingMonsterRewards").recordDefeatedUnits(candidate,room.monster,zone,state.currentHp,normalMaxHp(candidate,room.monster));
      saveMonsterClock(candidate,clock);
      // HP, damage credit and the recovery snapshot commit in the same CAS. No
      // public packet, reward or second attack precedes this successful write.
      if (candidate.currentHp <= 0) {
        candidate.normalLive.playersAtDefeat = [...room.members.values()].filter(member =>
          !member.done && candidate.normalLive.actors[member.actorId]?.hp > 0
        ).length;
        for (const actor of Object.values(candidate.normalLive.actors)) actor.active = false;
      }
      const wiped=persistentBoss(zone)&&candidate.currentHp>0&&room.members.size>0
        &&[...room.members.values()].every(a=>a.done||Number(candidate.normalLive.actors[a.actorId]?.hp)<=0);
      const committed=wiped?this.wipeState(room,candidate,at):candidate;
      const saved=await room.sc.monsterService.saveStateIfActiveMonster(committed,zone,room.seq,state.currentHp);
      if(!saved){this.failRoom(room,new Error("共鬥狀態已被更新，本次未提交出手已停止"));return;}
      if(hellfang.usesLiveBossRules(zone))for(const a of room.members.values())a.part=committed.normalLive?.actors?.[a.actorId]?.part||a.part;
      if(zone===steelSeal.ZONE)room.steelSealDeadlineAt=steelSeal.nextDeadline(committed);
      await hutaoQuiz.afterCommit(room,candidate,at,quizMark);
      await riichi.flush(room.sc, candidate);
      if (zone !== hutaoEntry.ZONE) riichi.apply(room, candidate, at);
      if (zone === hutaoEntry.ZONE) {
        bossRiichi.applyTicks(room, candidate, at);
        if (clock.hutaoBossRiichi) contacts.push({ id: clock.hutaoBossRiichi.id, at, actorId: "hutao-boss", actorName: room.monster.name, kind: "hit", damage: 0, fx: "boss-riichi-" + clock.hutaoBossRiichi.outcome, crit: false });
      }
      if (zone === steelSeal.ZONE) steelLive.lockContact(contacts,clock,at,room.monster.name);
      for (const [id, pulse] of room.riichiPulses) if (pulse.tsumo) contacts.push({ id: randomUUID(), at, actorId: id, actorName: room.members.get(id).actorName, kind: "hit", damage: 0, fx: "tsumo", crit: false });
      for(const{a,result}of steps){a.lastAt=at;a.hp=result.finalPlayerHp;a.maxHp=result.playerMaxHp||a.maxHp;a.recoverAt=candidate.normalLive.actors[a.actorId].recoverAt;a.result=result.cumulative;a.logs.push(...result.roundLogs);a.dice.push(...result.diceEvents);if(!enemy&&a.attackAt<=at){a.attacks++;a.tick=calculateBattleTickMs(a.stats.agi*(Number(candidate.normalLive.actors[a.actorId].battleBannerUntil)>at?1.2:1));a.attackAt=at+a.tick;}const packet={...jobGauges.pulse(a.result),id:a.id,zone,actionSeq:++a.actionSeq,kind:enemy?'monster':'player',attackCount:a.attacks,logs:result.roundLogs,diceEvents:result.diceEvents,hp:a.hp,monsterHp:candidate.currentHp,at};a.logPackets=[...a.logPackets.slice(-299),packet];this.emit(a.actorId,{type:'normal_live_action',data:packet});}
      for(const a of room.members.values()) if(candidate.normalLive.actors[a.actorId]?.ownedSquad) a.hp=candidate.normalLive.actors[a.actorId].hp;
      steelLive.notifyDeaths(this,room,candidate,sealDeaths,at,zone);
      if(enemy){for(const {a}of steps)a.enemyTurns=(a.enemyTurns||0)+1;room.enemyTurn++;room.enemyAt=room.epoch+(Math.floor((at-room.epoch)/room.enemyTick)+1)*room.enemyTick;}
      this.updateScene(room,candidate,contacts,health);
      if(candidate.currentHp<=0){
        // The committed hit must be visible before any reward I/O. Slow awards
        // cannot hold HP above zero or move this contact to a later timestamp.
        room.deathAt=this.scene.scenes.get(zone)?.deathAt||this.now();
        await this.settleKill(room,candidate);return;
      }
      if (!persistentBoss(zone) && [...room.members.values()].every(a=>a.done||a.hp<=0)) for(const a of room.members.values())if(!a.done)this.finishActor(room,a,candidate,"lose");
      if(wiped){
        room.wiped=true;
        await room.sc.worldBossServiceFor?.(zone)?.markBossWiped?.().catch(error=>console.error('[HutaoWipe] battle timer reset pending',error));
        for(const a of room.members.values())a.recoverAt=0;
        this.finishRoom(room,candidate,"lose");
        const freshScene=this.scene.ensure(zone,committed,room.monster,{force:true});
        if(freshScene)this.updateScene(room,committed,[],[]);
      }
      if(!room.companions.length&&[...room.members.values()].every(a=>a.done))this.close(room);
    });
  }
  wipeState(room,state,at) { return require("./normalLiveWipe").wipeState(room,state,at); }
  updateScene(room,state,contacts,health) { return require("./normalLiveScene").updateScene(this,room,state,contacts,health); }
  finishActor(room,a,state,outcome) {
    if(a.done)return;a.done=true;this.players.delete(a.actorId);a.recoverAt=room.wiped?0:a.recoverAt||(a.hp<=0?this.now()+30000:0);const v=this.vitals.get(a.actorId);if(v){v.active=false;v.recoverAt=a.recoverAt;v.retreated=Boolean(a.retreated);}
    const result={...(a.result||{}),outcome,roundLogs:a.logs,diceEvents:a.dice,finalPlayerHp:a.hp,finalMonsterHp:Number(state.currentHp)||0,liveBattleId:a.id,liveRetreated:Boolean(a.retreated),liveWiped:Boolean(room.wiped),liveEndedAt:outcome==="win"?(room.deathAt||a.lastAt||this.now()):(a.lastAt||this.now()),liveInitial:a.initial,liveSettledState:state,liveRewards:a.rewards,liveLogPackets:a.logPackets,totalDamage:persistentBoss(room.zone)?owned.sortieDamage(a,state):Number(a.result?.totalDamage)||0};
    result.partyReport = require("../companion/battleReport").battleReport(state.normalLive?.actors?.[a.actorId]?.ownedSquad);
    a.resolve(result);
  }
  finishRoom(room,state,outcome) {for(const a of room.members.values())if(!a.done)this.finishActor(room,a,state,a.hp<=0?"lose":outcome);this.close(room);}
  close(room){room.closed=true;if(room.timer)clearInterval(room.timer);room.timer=null;}
  failRoom(room,error){for(const a of room.members.values())if(!a.done){a.done=true;this.players.delete(a.actorId);this.complete(a.actorId,{...a.initial,livePending:false,outcome:'interrupted',finalPlayerHp:a.hp,logs:a.logs,rewardLines:['戰鬥暫停；已提交的傷害保留，請重新出戰。']});a.reject(error);}this.close(room);}
  async settleKill(room,state){
    this.close(room);
    room.encounterId=this.scene.scenes.get(room.zone)?.encounterId;
    const detached=require('./normalLiveSettlement');
    const job=await detached.capture(room.sc,room,state);
    if(job){
      for(const a of room.members.values()){
        a.rewards=[`勝利｜${room.monster.name}`,"獎勵入帳中"];
        a.initial.liveRewardsPending=true;
      }
      // Resolve durable combat resources now; rewards neither own the zone queue
      // nor prevent the same player joining the successor after the handoff.
      this.finishRoom(room,state,"win");
      detached.settle(room.sc,job,rewards=>this.presentSettlementRewards(job,rewards)).catch(error=>console.error('[DetachedLiveRewards]',job.key,error.message));
      return;
    }
    const first=[...room.members.values()].find(a=>!a.done)||[...room.members.values()][0];
    const presentDrops=(rewards)=>{
      if(room.dropsPresented)return;room.dropsPresented=true;
      const scene=this.scene.scenes.get(room.zone);
      if(scene)scene.rewardsReadyAt=this.now();
      for(const a of room.members.values()) {
        const drops=rewards?.[a.actorId]?.dropEntries||[];
        a.initial.liveDrops={id:a.id,zone:room.zone,encounterId:this.scene.scenes.get(room.zone)?.encounterId,deathAt:room.deathAt,drops};
        this.emit(a.actorId,{type:'normal_live_drops',data:a.initial.liveDrops});
      }
    };
    const lines=await require('../battle/monsterKillSettlement').handleMonsterKill({serviceContext:room.sc,zoneKey:room.zone,monster:room.monster,state,discordId:first?.actorId||null,displayName:first?.actorName||null,session:{monsterName:room.monster.name},totalDamage:0,onRewardsReady:presentDrops});
    presentDrops(lines._perPidRewards);
    const scene=this.scene.scenes.get(room.zone);
    if(scene?.transitionPending&&!scene.next){
      scene.transitionPending=false;scene.advanceAt=scene.advanceAt||scene.deathAt+650;
      scene.revision=++this.scene.revision;this.scene.publish(scene);
    }
    for(const a of room.members.values()){
      const reward=lines._perPidRewards?.[a.actorId]||{gold:0,exp:0,drops:[]};
      const own=[`勝利｜${room.monster.name}`,`金幣 +${reward.gold||0}、EXP +${reward.exp||0}`];own._summary=reward;own._drops=reward.dropEntries||[];a.rewards=own;
    }
    this.finishRoom(room,state,"win");
  }
  presentSettlementRewards(job,rewards){
    const scene=this.scene.scenes.get(job.zone);
    if(scene?.encounterId===job.encounterId)scene.rewardsReadyAt=this.now();
    for(const [pid,a]of Object.entries(job.state.normalLive.actors||{})){
      const reward=rewards?.[pid]||{gold:0,exp:0,drops:[]};
      const rewardLines=[`勝利｜${job.monster.name}`,`金幣 +${reward.gold||0}、EXP +${reward.exp||0}`];
      const packet={rewardLines,rewardSummary:reward,drops:reward.dropEntries||[],liveRewardsPending:false};
      this.rewardReports.set(a.id,packet);
      if(this.rewardReports.size>200)this.rewardReports.delete(this.rewardReports.keys().next().value);
      const drop={id:a.id,zone:job.zone,encounterId:job.encounterId,deathAt:job.deathAt,drops:packet.drops};
      const latest=this.results.get(pid);
      if(latest?.payload.liveBattleId===a.id)latest.payload={...latest.payload,...packet,liveDrops:drop,liveReport:latest.payload.liveReport?{...latest.payload.liveReport,...packet}:latest.payload.liveReport};
      this.emit(pid,{type:'normal_live_drops',data:drop});
      // This updates only the old battle record; no cooldown or lifecycle replay.
      this.emit(pid,{type:'normal_live_result',data:{zone:job.zone,liveBattleId:a.id,reportOnly:true,outcome:a.hp<=0?'lose':'win',playerName:a.name,playerMaxHp:a.maxHp,finalPlayerHp:a.hp,monsterName:job.monster.name,monsterMaxHp:normalMaxHp(job.state,job.monster),finalMonsterHp:0,totalDamage:job.state.damageMap?.[pid]?.damage||0,partyReport:require("../companion/battleReport").battleReport(job.state.normalLive?.actors?.[pid]?.ownedSquad),...this.reports.get(a.id),...packet}});
    }
  }
  actorSnapshot(zone){const out=[];for(const[id,a]of this.vitals){if(this.now()-a.at>180000){this.vitals.delete(id);continue;}if(a.zone===zone)out.push({...a,baseHp:a.recoverAt&&a.recoverAt<=this.now()?a.maxHp:a.baseHp,events:a.events.filter(e=>this.now()-e.at<1500)});}const room=this.zones.get(zone);if(room)out.push(...(room.ownedScene||[]).map(a=>({...a,active:!room.closed&&a.active})),...(room.npcScene||[]).filter(a=>!room.closed||(!a.active&&a.recoverAt>this.now())).map(a=>({...a,events:a.events.filter(e=>this.now()-e.at<1500)})));return out;}
  status(actorId){const a=this.players.get(String(actorId));if(a?.joining)return null;if(a)return{...a.initial,...jobGauges.view(a.options,a.result),...jobGauges.pulse(a.result),actionSeq:a.actionSeq,logs:a.logs,liveLogPackets:a.logPackets,finalPlayerHp:a.hp,lastAt:a.lastAt||0,finalMonsterHp:this.scene.scenes.get(a.initial.zone)?.liveHp,sharedScene:this.scene.publicSnapshot(this.scene.scenes.get(a.initial.zone))};const result=this.results.get(String(actorId)),v=this.vitals.get(String(actorId));if(v?.retreated&&v.recoverAt>this.now())return{...(result?.payload||{}),zone:v.zone,liveBattleId:v.id,livePending:false,liveRetreated:true,...this.leaveStatus(actorId,v.id)};return result&&this.now()-result.at<120000?{...result.payload,...(result.payload.liveReportPending?{cooldownMs:Math.max(0,Number(result.payload.nextBattleAt||0)-this.now())}:{})}:null;}
  markReady(actorId,payload){
    const data={...payload,...this.rewardReports.get(payload.liveBattleId),livePending:false,liveReportPending:true};
    this.results.set(String(actorId),{at:this.now(),payload:data});
    this.emit(String(actorId),{type:'normal_live_ready',data});
  }
  complete(actorId,payload){payload={...payload,...this.rewardReports.get(payload.liveBattleId)};this.reports.set(payload.liveBattleId,payload);if(this.reports.size>200)this.reports.delete(this.reports.keys().next().value);if(payload.liveRetreated)payload={...payload,...this.leaveStatus(actorId,payload.liveBattleId)};const latest=this.results.get(String(actorId));
    // A report may finish after another battle starts. Never replace its reconnect state.
    const active=this.players.get(String(actorId));
    if((!active||active.id===payload.liveBattleId)&&(!latest||latest.payload.liveBattleId===payload.liveBattleId))this.results.set(String(actorId),{at:this.now(),payload:latest?.payload.liveReportPending?{...latest.payload,liveReport:payload}:payload});
    this.emit(String(actorId),{type:'normal_live_result',data:payload});}
}
const normalLiveCombat=new NormalLiveCombat();module.exports={NormalLiveCombat,normalLiveCombat};
