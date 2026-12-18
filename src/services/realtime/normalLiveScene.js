"use strict";
const { normalMaxHp } = require("../monster/normalCoopScaling");
const { companionSnapshot } = require("./starterCompanionCombat");
const controls = require("./liveControlGauges"), hutaoEntry = require("./hutaoLiveEntry"), rabbit = require("../../shared/rabbitLiveEvent"), steelSeal = require("./steelCrownSeal");
const persistentBoss = zone => zone === hutaoEntry.ZONE || zone === rabbit.ZONE || zone === steelSeal.ZONE || require("./hellfangLiveCombat").usesLiveBossRules(zone);
function updateScene(engine,room,state,contacts,health) {
    const s=engine.scene.ensure(room.zone,state,room.monster);if(!s)return;
    s.mode="live";s.liveHp=Number(state.currentHp);s.maxHp=normalMaxHp(state,room.monster);s.baseHp=s.liveHp;s.settledHp=s.liveHp;
    if (controls.supports(room.zone)) s.controlGauges = structuredClone(state.liveControlGauges);
    if (room.zone === hutaoEntry.ZONE) s.hutaoWind = require("../../shared/hutaoEvent").windAt(engine.now());
    if (room.zone === rabbit.ZONE) {
      s.rabbitEvent = rabbit.view(state,engine.now());
      room.rabbitCastWakeAt = state.pendingLivePotion ? 0 : s.rabbitEvent?.phase === "declaration" ? s.rabbitEvent.pokeAt : s.rabbitEvent?.phase === "casting" ? s.rabbitEvent.endsAt : 0;
    }
    if (room.zone === require("./midnightLiveCombat").ZONE) {
      s.midnightMove = state.normalLive?.midnight?.move || null;
      s.midnightRain = require("./midnightLiveCombat").view(state,engine.now());
      s.hellfangParts = null;
      room.midnightWakeAt = state.normalLive?.midnight?.rain?.endsAt || 0;
    }
    if (room.zone === steelSeal.ZONE) s.steelCrownSeal = steelSeal.view(state,engine.now());
    if (room.zone === "hellfire_depths") {
      s.hellfangParts = require("./hellfangLiveCombat").view(state,engine.now());
      s.hellfangStages = require("./hellfangStages").view(state,engine.now(),room.monster);
      s.monster = { ...s.monster, element:s.hellfangStages.element, elementLevel:s.hellfangStages.elementLevel };
      for (const actor of room.members.values()) {
        if (actor.initial) actor.initial.monsterElement = s.monster.element;
      }
    }
    const presentedAt=engine.now();
    contacts=contacts.map(c=>({...c,at:presentedAt}));
    health=health.map(e=>({...e,at:presentedAt}));
    const replaced=new Set(contacts.map(c=>c.id));
    s.events=[...s.events.filter(e=>!replaced.has(e.id)),...contacts].filter(e=>e.at>=engine.now()-1500).slice(-512);
    if(s.liveHp<=0&&!s.deathAt){s.deathAt=engine.now();s.advanceAt=s.deathAt+650;s.transitionPending=true;}
    for(const a of room.members.values()){
      if(a.done&&engine.vitals.get(a.actorId)?.id!==a.id)continue;
      engine.vitals.set(a.actorId,{id:a.id,zone:room.zone,at:engine.now(),actorId:a.actorId,name:a.actorName,part:state.normalLive?.actors?.[a.actorId]?.part||null,avatarUrl:require('./avatarCache').get(a.actorId)||null,maxHp:a.maxHp,baseHp:a.hp,barrierMageShield:Math.max(0,Number(state.normalLive?.actors?.[a.actorId]?.barrierMageShield)||0),barrierCooldownUntil:Number(state.normalLive?.actors?.[a.actorId]?.barrierCooldownUntil)||0,sunSpiritHp:state.normalLive?.actors?.[a.actorId]?.result?.sunSpirit?.hp,sunSpiritCooldownUntil:Number(state.normalLive?.actors?.[a.actorId]?.sunSpiritCooldownUntil)||0,battleBannerUntil:Number(state.normalLive?.actors?.[a.actorId]?.battleBannerUntil)||0,bardEnabled:state.normalLive?.actors?.[a.actorId]?.bardEnabled===true,selfHealBlockedUntil:room.zone===rabbit.ZONE?rabbit.selfHealBlockedUntil(state,a.actorId):0,revivable:!a.done&&a.hp<=0,events:[...(engine.vitals.get(a.actorId)?.id===a.id?engine.vitals.get(a.actorId).events:[]),...health.filter(e=>e.actorId===a.actorId)].filter(e=>presentedAt-e.at<1500).slice(-32).map(e=>({...e,hp:a.hp})),active:!a.done&&a.hp>0,recoverAt:!a.done?0:a.recoverAt||0,riichi:a.riichi,retreated:Boolean(a.retreated)});
    }
    room.npcScene=companionSnapshot(room,state,engine.now(),health);
    // Old persisted NPC timers must not wake a room after its roster has been retired.
    room.npcWakeAt=Math.min(...(room.companions || []).flatMap(({key})=>{
      const saved=state.normalLive?.npcs?.[key];
      if (saved?.selected && saved.hp>0) return [saved.attackAt];
      return saved?.hp<=0 && saved.recoverAt>engine.now() ? [saved.recoverAt] : [];
    }));
    room.ownedScene=require("./ownedCompanionCombat").scene(room,state,engine.now(),health);
    room.ownedWakeAt=require("./ownedCompanionCombat").wakeAt(state);
    s.liveActors=engine.actorSnapshot(room.zone);
    s.revision=++engine.scene.revision;engine.scene.publish(s);
}
module.exports={updateScene};
