"use strict";

const { BASE_JOBS } = require("../../shared/jobAdvancement");
const { FishJourney } = require("./fishJourney");
const { avatar } = require("./fishNotices");
const { FishHonors } = require("./fishHonors");
const { FishFloatRewards } = require("./fishFloatRewards");
const { FishBattle, fishRole } = require("./fishBattle");
const { fishIdentity } = require("../../adapters/mongo/obsFishCharacters");
const { createGameProgress } = require("../../domain/progress/createGameProgress");
const { winCoins, catalog } = require("./liveCoinCatalog");
const { fishBroadcast } = require("../stream/fishBroadcast");
const { mergeEquippedFromLibrary } = require("../../shared/effectEngine");
const { LIVE_FISH_SLOT } = require("../../shared/membershipEntitlements");
const { CHARACTER_PROGRESS_KEYS } = require("../character/characterService");
const { snapshotForSlot } = require("../../shared/characterLevelSummary");
const { setImmediate: yieldTurn } = require("timers/promises");

const IDLE = 20*60*1000;
const CHAT_WINDOW = 5*60*1000;
const nextVisit = () => Date.now() + (180 + Math.random()*180)*1000;

async function reconcileFishBinding(sc, key, owner) {
  const repo = sc.streamAccountBindingRepository;
  const rows = repo.listFishBindings ? await repo.listFishBindings(...key.split(":")) : await repo.listAll();
  const matches = rows.filter(b => fishIdentity(b.platform,b.platformUserId) === key);
  if (!matches.length || matches.some(b => b.discordId !== owner)) return false;
  return sc.obsFishRepository.link(key, owner, matches[0].displayName);
}

// Backfill existing bindings when the owner opens the selector before speaking again.
async function prepareFishSlot(sc, owner) {
  const progress = await sc.progressRepository.findByPlayerId(owner);
  if (!progress || snapshotForSlot(progress, LIVE_FISH_SLOT)) return;
  const bindings = await sc.streamAccountBindingRepository.listByDiscordId(owner);
  const keys = bindings.map(b => fishIdentity(b.platform,b.platformUserId)).filter(Boolean);
  const rows = await Promise.all(keys.map(key => sc.obsFishRepository.find(key)));
  const ordered = keys.filter((_,i)=>rows[i]?.state === "guest").concat(keys.filter((_,i)=>rows[i]?.state !== "guest"));
  for (const key of ordered) if (await reconcileFishBinding(sc,key,owner)) break;
}

function applyAppearance(f, look) {
  if (look.revision < (f.look?.revision || 0)) return;
  f.look = { style:look.style, skin:look.skin, head:look.head || null, title:look.title, revision:look.revision,
    titleName:catalog.find(item => item.category === "title" && item.id === look.title)?.name || "" };
}

class FishSchool {
  constructor(sc, emit, broadcast = fishBroadcast) {
    this.broadcast = broadcast;
    this.epoch = broadcast.epoch;
    this.sc = sc;
    this.emit = emit;
    this.fish = new Map();
    this.journey = new FishJourney(sc.obsFishRepository);
    this.nextJourneyEvent = 0;
    this.chestBallots=new Map();
    this.attendance = new Map();
    this.visitors = new Map();
    this.honors = new FishHonors(sc.obsFishRepository, () => this.emit("fish-roster",this.roster()));
    this.floatRewards = new FishFloatRewards();
    this.previewCache = new Map();
    this.next = nextVisit();
    this.checkDeferredAt = Date.now()+60000;
  }
  async profile(f) {
    const sc = this.sc;
    const bound = await sc.playerRepository.findByExternalId(f.platform, f.id);
    const linked = bound && await reconcileFishBinding(sc, f.key, bound.discordId);
    if (linked) {
      const progress = await sc.progressRepository.findByPlayerId(bound.discordId);
      const snapshot = progress && snapshotForSlot(progress, LIVE_FISH_SLOT);
      if (!snapshot) { f.progress = null; return; }
      f.guest = false;
      f.progress = { ...progress, ...Object.fromEntries(CHARACTER_PROGRESS_KEYS.map(k => [k,snapshot[k]])),
        activeCharacterSlot: LIVE_FISH_SLOT, equipment: await mergeEquippedFromLibrary(snapshot.equipment, sc.itemRepository) };
    } else {
      const guest = await sc.obsFishRepository.observe(f.key, f.name);
      if (guest.state !== "guest") { f.progress = null; return; }
      f.guest = true;
      f.progress = { ...guest.progress, equipment: await mergeEquippedFromLibrary(guest.progress.equipment, sc.itemRepository) };
    }
    f.owner = linked ? bound.discordId : null;
    applyAppearance(f, await sc.liveCoins.appearance(f.key));
    f.loaded = Date.now();
  }
  load(f) {
    if (!f.loading) f.loading = this.profile(f).finally(() => { f.loading = null; });
    return f.loading;
  }
  async comment(d) {
    if (!d || d._onecommeHistory || d.isTest === true || d.test === true || !(d.comment || d.body || d.images?.length)) return;
    if (["raid","redirect"].includes(d.event?.kind) || (d.meta?.type === "system" && /^tw\.raid-/.test(d.id))) return;
    const key = fishIdentity(d.service, d.userId);
    const name = String(d.displayName || d.name || "").trim().slice(0,120);
    if (!key || !name) return;
    const online = this.syncBroadcast();
    const room = d._onecommeServiceId;
    const inLiveChat = online && d._onecommeEventType === "comments" && this.broadcast.accepts(room);
    const words = String(d.comment || d.body || "").trim();
    const landing = words.match(/^[!！]降落\s+(.+)$/u);
    if (landing) {
      if (inLiveChat && d.isOwner === true) {
        const target = landing[1].replace(/^@/,"");
        const matches = [...this.fish.values()].filter(f => f.platform === d.service && f.entered === this.epoch &&
          Date.now()-f.liveSeen < IDLE && (f.name.replace(/^@/,"") === target || f.key === fishIdentity(d.service,target)));
        if (matches.length === 1) await this.raid({...matches[0],room});
      }
      return;
    }
    if (inLiveChat) {
      const now = Date.now();
      for (const [id,seen] of this.attendance) {
        if (now-seen < IDLE) break;
        this.attendance.delete(id);
      }
      this.attendance.delete(key);
      this.attendance.set(key,now);
    }
    const command = String(d.comment || d.body || "").trim().match(/^!直播金幣登入\s+([0-9a-f]{12})$/i);
    if (command) {
      if (d._onecommeEventType === "comments" && this.broadcast.accepts(room,false))
        await this.sc.liveCoins.confirm(command[1].toUpperCase(),key,name);
      return;
    }
    const swimmer = inLiveChat && !d.isBot && !d._onecommeReplay && d.meta?.type !== "system" &&
      !d.event && (!d.hasGift || d.giftType === "superchat") && (words || d.images?.length);
    const honor = swimmer && !d.isOwner ? this.honors.sync(Date.now(),key).catch(err => console.warn("[OBS fish] incense:",err.message)) : null;
    let f = this.fish.get(key);
    const changedName = f && name !== f.name;
    if (!f) {
      if (this.fish.size >= 70) this.remove(this.fish.keys().next().value);
      f = { key, platform: d.service, id: String(d.userId), name, health: 1 };
      if (!this.fish.size) this.next = nextVisit();
    }
    this.fish.delete(key);
    this.fish.set(key, f);
    f.avatar = avatar(d) || f.avatar;
    f.name = name; f.seen = Date.now();
    if (inLiveChat) {
      if (f.entered !== this.epoch) f.health = 1;
      f.entered = this.epoch;
      f.liveSeen = f.seen;
      if (swimmer) {
        if (f.swamEpoch !== this.epoch || f.seen - f.swamAt >= CHAT_WINDOW) {
          f.swimSince = f.seen;
          f.chats = [];
        }
        f.chats = f.chats.filter(at => f.seen - at < CHAT_WINDOW).slice(-4);
        f.chats.push(f.seen);
        f.swamAt = f.seen;
        f.swamEpoch = this.epoch;
      }
    }
    if (d.service === "youtube" && typeof d.isModerator === "boolean" && d._onecommeEventType === "comments" &&
        !d._onecommeReplay && !d.event && d.meta?.type !== "system" && this.broadcast.accepts(room,false)) {
      f.youtubeModerator = d.isModerator;
    }
    f.member = !!(d.isMember || d.isSubscriber);
    f.tier = d.membershipTier || d.membershipLevelName || d.membership?.levelName || null;
    if (!f.loaded || changedName || Date.now()-f.loaded > 60000) await this.load(f);
    if (honor) await honor;
    if (this.fish.get(key) !== f || !f.progress) return;
    if (this.syncBroadcast() && f.entered === this.epoch) {
      if (inLiveChat) this.floatRewards.touch(f, f.liveSeen, IDLE);
      if (this.battle && !this.battle.ended) this.battle.add(f, Date.now());
    }
    this.publishJourney();
    this.emit("fish-roster", this.roster());
  }
  recordRaider(platform, id, name) {
    const key = fishIdentity(platform, id);
    const label = String(name || "").trim().slice(0,120);
    if (!key || !label || !this.broadcast.online) return;
    const now = Date.now();
    if (this.journey.addRaider(key, label, this.broadcast.sessionKeys(now), now)) {
      this.nextJourneyEvent = 0;
      this.publishJourney();
    }
  }
  async raid(raid) {
    const {key,platform,id,name,room}=raid;
    if (!this.syncBroadcast() || !this.broadcast.accepts(room) || key !== fishIdentity(platform,id)) return;
    this.recordRaider(platform, id, name);
    const portrait=avatar({avatarUrl:raid.avatar}) || this.fish.get(key)?.avatar || this.visitors.get(key)?.avatar;
    this.notifyRaid?.({...raid,avatar:portrait});
    const now = Date.now();
    if (!this.visitors.has(key) && this.visitors.size >= 70) this.visitors.delete(this.visitors.keys().next().value);
    this.visitors.set(key,{key,platform,id,name,avatar:portrait,seen:now,level:1,health:1});
    await this.honors.sync(now,null,key);
    this.emit("fish-roster",this.roster());
  }
  present(key) {
    return this.syncBroadcast() && Date.now()-(this.attendance.get(key) || 0) < IDLE;
  }
  syncBroadcast() {
    const live = this.broadcast.check();
    if (this.epoch !== this.broadcast.epoch) {
      const now = Date.now();
      this.journey.sample(this.broadcast.lastEndedAt ?? now, []);
      this.journey.checkpoint([], now, true);
      this.journey.reset(now);
      this.ballotRound=null;this.chestBallots.clear();
      this.nextJourneyEvent = 0;
      this.epoch = this.broadcast.epoch;
      this.floatRewards.advance(this.broadcast.lastEndedAt ?? Date.now(), true);
      this.attendance.clear();
      this.visitors.clear();
      this.battle = null;
      this.previewCache.delete("live");
      this.next = nextVisit();
      this.emit("fish-end",this.snapshot());
    }
    return live;
  }
  updateStyle(key,look) {
    const f = this.fish.get(key);
    if (f) { applyAppearance(f,look); this.emit("fish-roster",this.roster()); }
  }
  remove(key, now = Date.now()) {
    this.floatRewards.leave(this.fish.get(key)?.floatOwner, key, now);
    this.battle?.actors.delete(key);
    this.fish.delete(key);
  }
  roster() {
    const now = Date.now();
    const rows = [...this.fish.values()].filter(f => f.progress).map(f => ({ ...this.honors.flags(f.key), key:f.key, platform:f.platform, id:f.id, name:f.name,
      ...(f.swamEpoch === this.epoch && f.chats ? {
        swimSince:f.swimSince, lastChat:f.swamAt, chatCount:f.chats.filter(at => now-at < CHAT_WINDOW).length
      } : {}),
      avatar:this.honors.flags(f.key).parachute ? this.visitors.get(f.key)?.avatar || f.avatar : undefined,
      level:f.progress.level, role:this.battle?.actors.get(f.key)?.role || fishRole(f.progress), health:f.health, seen:f.seen, tier:f.tier, member:f.member, youtubeModerator:f.youtubeModerator === true, ...f.look }));
    for (const visitor of this.visitors.values()) {
      if (!this.fish.get(visitor.key)?.progress && this.honors.flags(visitor.key).parachute)
        rows.push({...visitor,...this.honors.flags(visitor.key)});
    }
    return rows;
  }
  journeyState(now = Date.now()) {
    const live = this.broadcast.online;
    const until = new Map();
    if (live && !this.battle) {
      for (const f of this.fish.values()) {
        const end = f.swamAt + IDLE;
        if (f.swamEpoch !== this.epoch || !f.progress || !(f.health > 0) || end <= now) continue;
        const owner = f.owner || f.key;
        until.set(owner, Math.max(until.get(owner) || 0, end));
      }
    }
    const sample = this.journey.sample(now, [...until.values()]);
    if (live) this.journey.checkpoint(this.broadcast.sessionKeys(now), now);
    return {live, ...sample};
  }
  currentChest() {
    const chest=this.journey.chest();
    if (!this.broadcast.online || !chest) return null;
    const {id,mark,endsAt,options}=chest;
    return {id,mark,endsAt,options};
  }
  noteChestVote(round,key,choice) {
    if (this.currentChest()?.id!==round) return;
    if (this.ballotRound!==round) { this.chestBallots.clear(); this.ballotRound=round; }
    if (this.chestBallots.get(key)===choice)return;
    this.chestBallots.set(key,choice);
    this.nextJourneyEvent=0;this.publishJourney();
  }
  journeyDisplay() {
    const voyage=this.journey.state.voyage;
    const chest=this.currentChest();
    if(chest){
      chest.votes=[0,0,0];
      if(chest.id===this.ballotRound){
        for(const lane of this.chestBallots.values())if(Number.isInteger(lane) && lane>=0 && lane<3)chest.votes[lane]++;
      }
    }
    const raiders = (voyage.raiders || []).map(entry => entry.name);
    return {chest,effects:voyage.effects,result:voyage.result,raiders,now:Date.now()};
  }
  publishJourney() {
    if (!this.broadcast.online) return;
    const now = Date.now();
    const sample = this.journeyState(now);
    if (sample.speed !== this.lastSpeed || now >= this.nextJourneyEvent) {
      this.lastSpeed = sample.speed;
      this.nextJourneyEvent = now + 4000;
      this.emit("fish-journey", {...sample,...this.journeyDisplay()});
    }
  }
  snapshot() { return { roster:this.roster(), battle:this.battle?.summary(Date.now()) || null, journey:{...this.journeyState(),...this.journeyDisplay()} }; }
  async tick(now) {
    if (this.busy) return;
    this.busy = true;
    try {
      if (now >= this.checkDeferredAt) {
        this.checkDeferredAt = now + 60000;
        await this.sc.liveCoins.tickets?.recover();
        for (const row of await this.sc.obsFishRepository.deferred()) await reconcileFishBinding(this.sc,row._id,row.owner);
      }
      const live = this.syncBroadcast();
      for (const [key, visitor] of this.visitors) if (now-visitor.seen >= IDLE) this.visitors.delete(key);
      if (live) {
        this.publishJourney();
        this.floatRewards.advance(now);
        await this.honors.sync(now).catch(err => console.warn("[OBS fish] honors:",err.message));
      } else if (this.honors.state) this.honors.current(now);
      for (const f of this.fish.values()) if (now-f.seen > IDLE) this.remove(f.key, now);
      await this.floatRewards.flush(this.sc.liveCoins, now);
      if (!live || !this.syncBroadcast()) return;
      if (!this.battle && await this.journey.visit(this.sc.liveCoins.activities,Date.now())) {
        const mark=this.journey.state.voyage.chest?.id || null;
        if (mark!==this.lastChest) {
          if(mark){
            const rows=await this.sc.liveCoins.activities.chestBallots(mark);
            if(this.currentChest()?.id!==mark)return;
            if(this.ballotRound!==mark)this.chestBallots.clear();
            this.ballotRound=mark;
            for(const [key,choice] of rows)this.chestBallots.set(key,choice);
          }else{this.ballotRound=null;this.chestBallots.clear();}
          this.lastChest=mark; this.nextJourneyEvent=0; this.publishJourney();
        }
        return;
      }
      if (this.battle) {
        const b = this.battle;
        if (b.endAt) {
          if (now >= b.endAt) {
            this.battle = null; this.next = nextVisit();
            this.emit("fish-end", { ...this.snapshot(), finishedId:b.id, wipedOut:!!b.wipedOut });
          }
          return;
        }
        const turns = b.ended ? [] : b.advance(now);
        if (turns.length) this.emit("fish-turn", { id:b.id, turns });
        if (b.ended) {
          const party = [...b.actors.values()];
          if (!b.hp) {
            if (!b.winners) {
              // Snapshot at victory, including a just-arrived viewer still loading their fish.
              const present = [...this.fish.values()].filter(f => f.entered === this.epoch && now-f.liveSeen < IDLE);
              const participants = new Map(b.participants);
              if (present.some(f => f.loading)) await Promise.allSettled(present.map(f => f.loading));
              for (const f of present) {
                const owner = f.owner || f.key;
                if (!participants.has(owner)) participants.set(owner, f.key);
              }
              b.winners = [...participants.values()];
            }
            await this.sc.liveCoins.award(b.id, b.winners);
            if (!b.announced && this.battle === b && this.syncBroadcast()) {
              b.announced = true;
              this.emit("fish-reward",{id:b.id,amount:winCoins});
            }
          }
          for (const a of party.filter(a => a.fish.guest))
            await this.sc.obsFishRepository.record(a.fish.key,b.id);
          b.endAt = Date.now() + 1300;
        }
      } else if (now >= this.next && this.fish.size) {
        this.next = nextVisit();
        const epoch = this.epoch;
        const party = [...this.fish.values()].filter(f => f.entered === epoch && now-f.liveSeen < IDLE);
        for (const f of party) await this.load(f);
        const ready = party.filter(f => f.progress && this.fish.get(f.key) === f);
        const battle = await FishBattle.prepare(this.sc, ready, Date.now());
        if (!this.syncBroadcast() || this.epoch !== epoch || !battle) return;
        const start = Date.now();
        battle.startClock(start);
        for (const f of ready) {
          if (this.fish.get(f.key) === f && start-f.liveSeen < IDLE) battle.add(f,start,f.health > 0 ? f.health : 1);
        }
        if (!battle.actors.size) return;
        // Commit revivals only after a live encounter and its actors are ready.
        for (const {fish} of battle.actors.values()) if (fish.health <= 0) fish.health = 1;
        this.battle = battle;
        this.emit("fish-start", this.snapshot());
      }
    } finally { this.busy = false; }
  }
  practice(mode) {
    if (mode === "live" && !this.syncBroadcast()) return null;
    const old = this.previewCache.get(mode);
    if (old && Date.now()-old.time < 15000) return old.promise;
    const promise = this.buildPractice(mode);
    this.previewCache.set(mode, {time:Date.now(),promise});
    return promise;
  }
  async buildPractice(mode) {
    const count = ["1","10","50"].includes(mode) ? Number(mode) : 3;
    const school = mode === "live" ? [...this.fish.values()].filter(f => f.progress && f.health > 0 && f.entered === this.epoch).map(f => ({...f}))
      : Array.from({length:count}, (_,i) => ({key:"demo:"+i,name:"觀眾"+(i+1),health:1,progress:createGameProgress("demo")}));
    if (mode!=="live") school.forEach((f,i)=>{
      const {badgeId,name}=[BASE_JOBS.swordsman,BASE_JOBS.mage,BASE_JOBS.healer][i%3];
      f.progress.equipment.job_eq={itemId:badgeId,itemName:name};
    });
    const battle = await FishBattle.prepare(this.sc, school, 0);
    if (!battle) return null;
    for (const f of school) battle.add(f,0);
    const initial = battle.summary(), events = [];
    for (let ms = 200; !battle.ended && ms <= 36000; ms += 200) {
      const turns = battle.advance(ms);
      if (turns.length) events.push({ms, turns});
      if (turns.length) await yieldTurn();
    }
    return {battle:initial, events, wipedOut:!!battle.wipedOut};
  }
}
module.exports = { FishSchool, reconcileFishBinding, prepareFishSlot };
