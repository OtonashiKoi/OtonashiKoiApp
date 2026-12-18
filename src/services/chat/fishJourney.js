"use strict";

const { randomUUID, randomInt } = require("node:crypto");
const STEP = 3000, RATE = 10;
const rewards = [
  {id:"current",name:"順流加速",detail:"魚群游速加倍，持續 3 分鐘"},
  {id:"firework",name:"留言煙火",detail:"每條魚說話時綻放煙火，持續 3 分鐘"},
  {id:"stars",name:"魚群星軌",detail:"全隊游動時拖出星光，持續 3 分鐘"}
];
function shuffled(values) {
  const copy = [...values];
  for (let i=copy.length-1;i>0;i--) {
    const j=randomInt(i+1);
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}
class FishJourney {
  constructor(repo) {
    this.repo = repo;
    this.writes = Promise.resolve();
    this.reset(Date.now());
  }
  reset(now) {
    this.state = {at:now,fishMs:0,until:[],keys:new Set(),localKey:"session:"+randomUUID(),restored:false,
      saved:-1,savedVersion:-1,version:0,nextSave:0,voyage:{next:STEP,chest:null,effects:{},result:null}};
  }
  addRaider(key, name, keys, now) {
    const s = this.state;
    const raiders = s.voyage.raiders ??= [];
    if (raiders.some(entry => entry.key === key)) return false;
    raiders.push({key, name});
    s.version++;
    this.checkpoint(keys, now, true);
    return true;
  }
  sample(now, until) {
    const s = this.state, v=s.voyage;
    now = Math.max(s.at, now);
    const boostEnd=v.effects.current || 0;
    const threshold=v.next*60000;
    if (!v.chest && s.fishMs < threshold) {
      for (const end of s.until) {
        const stop=Math.min(now,end);
        s.fishMs+=RATE*(Math.max(0,stop-s.at)+Math.max(0,Math.min(stop,boostEnd)-s.at));
      }
      s.fishMs=Math.min(threshold,s.fishMs);
    }
    s.at=now;
    s.until=v.chest || s.fishMs>=threshold ? [] : until;
    return {metres:s.fishMs/60000,speed:s.until.length*RATE*(boostEnd>now?2:1)};
  }
  chest() {
    const s=this.state, c=s.voyage.chest;
    return c && s.persistedChest===c.id ? c : null;
  }
  async visit(activities, now) {
    const s=this.state, v=s.voyage;
    if (!v.chest && s.fishMs<v.next*60000) return false;
    // Wait for the current stream's snapshot before generating or charging for a ballot.
    if (s.keys.size && !s.restored) return true;
    if (!v.chest) {
      v.chest={id:randomUUID(),mark:v.next,endsAt:now+30000,options:shuffled(rewards),tieBreak:shuffled([0,1,2])};
      s.version++;
      await this.checkpoint([],now,true);
      return true;
    }
    const c=v.chest;
    if (now<c.endsAt) return true;
    const votes=await activities.chestVotes(c.id);
    if (this.state!==s || v.chest!==c) return true;
    const max=Math.max(...votes);
    const winner=max>0 ? c.tieBreak.find(i=>votes[i]===max) : null;
    if (winner!==null) {
      const reward=c.options[winner];
      v.effects[reward.id]=c.endsAt+180000;
      v.result={chest:c.id,winner,name:reward.name,until:c.endsAt+4000};
    } else v.result=null;
    v.next+=STEP;
    v.chest=null;
    s.at=now;
    s.version++;
    await this.checkpoint([],now,true);
    return true;
  }
  checkpoint(keys, now, force=false) {
    const s=this.state;
    for (const key of keys) {
      if (!s.keys.has(key)) { s.keys.add(key); s.saved=-1; s.nextSave=0; }
    }
    if (!force && now<s.nextSave) return this.writes;
    s.nextSave=now+5000;
    // Services without an airing identifier can keep a wallet-backed ballot in this runtime.
    if (!s.keys.size && !s.version) return this.writes;
    this.writes=this.writes.then(async()=>{
      if (!s.restored && s.keys.size) {
        const row=await this.repo.loadJourney([...s.keys]);
        if (row) {
          s.fishMs+=row.fishMs;
          if (row.voyage) {
            // A live raid can arrive while the previous snapshot is still loading.
            const arrivals = s.voyage.raiders || [];
            s.voyage = row.voyage;
            const saved = s.voyage.raiders ??= [];
            const known = new Set(saved.map(entry => entry.key));
            saved.push(...arrivals.filter(entry => !known.has(entry.key)));
          }
          else s.voyage.next=(Math.floor(s.fishMs/60000/STEP)+1)*STEP;
        }
        s.restored=true;
      }
      const total=s.fishMs, version=s.version;
      if (s.saved===total && s.savedVersion===version) return;
      const aliases=s.keys.size ? [...s.keys] : [s.localKey];
      const snapshot=structuredClone(s.voyage);
      await this.repo.saveJourney(aliases,total,snapshot);
      s.persistedChest=snapshot.chest?.id;
      s.saved=s.keys.size===0 || s.keys.size===aliases.length ? total : -1;
      s.savedVersion=version;
    }).catch(err=>console.warn("[OBS fish] journey:",err.message));
    return this.writes;
  }
}
module.exports={FishJourney};
