// One ordered, retryable queue per character and visit. No movement history
// or per-hit input is sent to the settlement endpoint.
let currentSummary=null;
const summaryKey=t=>"story-progress:"+t.visit+":"+t.index;
function summaryBody(s){
  return {op:"huntSummary",visit:s.t.visit,seq:s.seq+1,request:crypto.randomUUID(),tick:s.tick,
    kills:s.kills,picks:s.picks,build:s.build,...s.resources};
}
function backupSummary(s){
  try{
    const key=summaryKey(s.t);
    if(!s.pending&&!s.dirty)localStorage.removeItem(key);
    else localStorage.setItem(key,JSON.stringify([s.pending,s.dirty?summaryBody(s):null]));
  }catch{}
}
// All picks retain their server key and their original pickup coordinates.
// A kill, build change or an expiring item can advance the first deadline.
// Later pickups must never extend it or delay the next server drop roll.
const pickupBatchMs=2000, pickupBatchSize=12;
function pickupDelay(item,count){
  if(count>=pickupBatchSize || item.expiresAt-cloudTime()<=pickupBatchMs+1000)return 0;
  const kind=lootNoticeKind(catalog.items[item.id]);
  if(kind==="lootCard")return 0;
  return kind?350:pickupBatchMs;
}
function queueSummary(s,delay=80){
  if(s!==currentSummary)return;
  s.dirty=true;
  scheduleSummary(s,delay);
}
function scheduleSummary(s,delay){
  if(s!==currentSummary||closingVisit||s.blocked)return;
  const due=performance.now()+delay;
  if(s.timer && s.deadline<=due)return;
  clearTimeout(s.timer);
  s.deadline=due;
  s.timer=setTimeout(()=>dispatchSummary(s),delay);
}
function dispatchSummary(s,leaving=false){
  clearTimeout(s.timer);s.timer=0;
  if(s!==currentSummary||closingVisit||s.blocked||s.sending||!s.ready)return;
  if(!s.pending&&!s.dirty)return;
  // Socket renewal runs attachSummary, which drains any unsent tail.
  if(!expeditionConnected(s.t))return;
  sendSummary(s,leaving).catch(e=>{
    if(s!==currentSummary||closingVisit)return;
    if([400,401,403,409].includes(e.status)){
      s.blocked=e;visitError=true;
      notice("狩獵同步暫停 · "+e.message);
    }else scheduleSummary(s,1200);
  });
}
async function sendSummary(s,leaving=false){
  if(s.sending)return s.sending;
  if(s.blocked)throw s.blocked;
  if(!s.pending&&!s.dirty)return;
  if(!expeditionConnected(s.t))throw Error("請等連線恢復");
  if(!s.pending){
    s.pending=summaryBody(s);
    s.kills=[];s.picks=[];s.build=undefined;s.dirty=false;
  }
  backupSummary(s);
  s.sending=(async()=>{
    const reply=await cloudRpc({...s.pending,rev:cloudRevision},leaving);
    if(s!==currentSummary)return;
    if(reply.seq!==s.pending.seq)throw Error("狩獵進度尚未確認");
    for(const p of s.pending.picks)s.claimed.delete(p.key);
    s.seq=reply.seq;s.pending=null;
    backupSummary(s);
    applyHuntQuests(s,reply.quests);
    summaryScatter(reply.items);
    for(const n of reply.notices||[])receiveLootNotice(n);
    // A timer may have fired while this request was still in flight.
    if(s.dirty&&!s.timer)scheduleSummary(s,0);
  })();
  try{await s.sending;}finally{s.sending=null;}
}
// Project only the quest values confirmed for this character. The entry
// save stays untouched and settlement replaces the preview with the receipt.
function applyHuntQuests(s,q){
  if(!q || s!==currentSummary)return;
  const prev=s.quests;
  if(prev && prev.kills===q.kills && prev.downs===q.downs &&
     Object.keys(q.actions||{}).every(k=>prev.actions?.[k]===q.actions[k]))return;
  s.quests=q;
  const totals={...q.actions,battle_count:q.kills,battle_win:q.kills,damage_total:q.damage,death_count:q.downs};
  const patch=(counts,base)=>{
    for(const [key,n] of Object.entries(totals))counts[key]=(base?.[key]||0)+n;
  };
  patch(hero.counters,s.entry.counters);
  for(const cadence of ["daily","weekly","season"]){
    const book=questBook(cadence),base=s.entry.activities?.[cadence];
    patch(book.counts,book.period===base?.period?base.counts:null);
  }
  Object.assign(hero.journey??={},q.journey);
  const trial=activeTrial();
  if(trial && q.trial?.id===trial.id){
    const before=trialReady(trial);
    hero.counters[trial.id]=q.trial.count;
    hero.trialStats[trial.id]=q.trial.stats;
    if(!before && trialReady(trial))notice(trial.title+"完成 · 回冒險者公會回報");
  }
  syncHUD();
}
function newSummary(t){
  const s=currentSummary={t,entry:hero,seq:0,tick:0,carry:t.roster[t.index].loot.carry??50,
    resources:{},kills:[],picks:[],dirty:false,ready:false,held:[],claimed:new Set(),last:performance.now()};
  hero=structuredClone(hero);
  return s;
}
async function resumeSummary(s){
  const t=s.t,query={op:"huntResume",visit:t.visit,rev:cloudRevision};
  let result=await cloudRpc(query),backup;
  try{backup=JSON.parse(localStorage.getItem(summaryKey(t))||"null");}catch{}
  // An acknowledged request can outlive its reply. Replay only the missing tail.
  if(Array.isArray(backup)){
    let seq=result.seq;
    for(const [i,b] of backup.entries()){
      if(!b||b.visit!==t.visit)continue;
      if(i===0&&b.seq<=seq)continue;
      if(i===1&&seq!==(backup[0]?.seq??b.seq-1))continue;
      const reply=await cloudRpc({...b,seq:seq+1,rev:cloudRevision});
      seq=reply.seq;
    }
    if(seq!==result.seq)result=await cloudRpc(query);
  }
  if(s!==currentSummary)return;
  const h=result.hero;
  for(const k of ["gear","bag","variants","attributes","allocatedAttrs","statusPoints","level","exp","hp","mp","badgeExp","jobXp","jobCarry","spiritReady"])
    if(h[k]!=null)hero[k]=h[k];
  for(const [id,v] of Object.entries(hero.variants))materialize(id,v);
  s.seq=result.seq;s.tick=result.tick;s.carry=result.carry;s.resources={spent:result.spent};
  applyHuntQuests(s,result.quests);
  summaryRestoreItems(result.items);
  s.ready=true;backupSummary(s);
  for(const delta of s.held)summaryFrame(delta);
  s.held=[];
  postSummaryBuild();syncHUD();
}
function attachSummary(t){
  if(currentSummary?.t.visit===t.visit){
    dispatchSummary(currentSummary);
    return;
  }
  const s=newSummary(t);
  s.loading=resumeSummary(s).catch(e=>{
    if(s!==currentSummary)return;
    s.blocked=e;
    onLocalHuntFailure(e.message);
  });
}
function postSummaryBuild(){
  if(localHunt&&!localHunt.stopped)localHunt.worker.postMessage({kind:"build",profile:summaryProfile()});
}
function summaryBuildChanged(){
  const s=currentSummary;
  if(!s?.ready||s.t.visit!==cloudExpedition?.visit||closingVisit)return;
  postSummaryBuild();
  s.build={gear:{...hero.gear},allocatedAttrs:{...hero.allocatedAttrs}};
  queueSummary(s,0);backupSummary(s);
}
function summaryPickup(item,x,y){
  const s=currentSummary;
  if(!s?.ready||s.blocked||s.claimed.has(item.key)||s.t.visit!==cloudExpedition?.visit||closingVisit)return false;
  // Leave excess items on the ground until the preceding batch goes out.
  if(s.picks.length>=128)return false;
  s.claimed.add(item.key);
  s.picks.push({key:item.key,x,y});
  queueSummary(s,pickupDelay(item,s.picks.length));backupSummary(s);
  return true;
}
function summaryFrame(delta){
  const s=currentSummary;
  if(!s||s.blocked||s.t.visit!==cloudExpedition?.visit)return;
  if(!s.ready){s.held.push(delta);return;}
  const {tick,kills,...resources}=delta;
  if(tick<=s.tick)return;
  const t=s.t,lootRule=t.roster[t.index].loot,old=hero.level;
  let gained=0,jobUp=false;
  for(const k of kills){
    if(k.at<=t.started+s.tick*100)continue;
    jobUp=grantJobExperience(hero.gear.job_eq,StoryJobs.share(k.typeId,k,k.slots.length,k.slots.indexOf(t.index)))||jobUp;
    const bonus=k.xp*(lootRule.xp?.until>k.at?lootRule.xp.pct:0)+s.carry;
    const gain=Math.round((k.xp+Math.floor(bonus/100))*(1+(k.weapon==="bow"?lootRule.song||0:0)/100));
    s.carry=bonus%100;
    gained+=gain;
    // The server also checks this against the profession at entry.
    s.kills.push({...k,jobBadge:hero.gear.job_eq??null});
  }
  if(gained){
    hero.exp+=gained;
    while(hero.level<characterCap&&hero.exp>=catalog.levels[hero.level-1]){
      hero.exp-=catalog.levels[hero.level-1];
      hero.level++;
      grantAttributeLevel(hero);
    }
    if(hero.level>=characterCap)hero.exp=0;
    if(hero.level!==old||jobUp)postSummaryBuild();
    summaryLevelFeedback(gained,old);
  }
  const changed=Object.entries(resources.actions||{}).some(([k,n])=>n!==(s.resources.actions?.[k]??0)) ||
    (resources.downs??0)!==(s.resources.downs??0) || (resources.hp===0)!==(s.resources.hp===0) ||
    resources.chest!==!!s.resources.chest||resources.cards.length!==(s.resources.cards?.length||0)||
    JSON.stringify(resources.spent)!==JSON.stringify(s.resources.spent||{});
  s.tick=tick;s.resources=resources;
  const now=performance.now();
  if(kills.length||changed||now-s.last>=180000){
    s.last=now;queueSummary(s);
    if(kills.length||changed)backupSummary(s);
  }
}
setInterval(()=>{if(currentSummary?.ready)backupSummary(currentSummary);},5000);
function flushHuntOnHide(){
  const s=currentSummary;
  if(!s?.ready || (!s.dirty&&!s.pending))return;
  backupSummary(s);
  dispatchSummary(s,true);
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)flushHuntOnHide();});
window.addEventListener("pagehide",flushHuntOnHide);
async function settleSummary(t){
  const s=currentSummary;
  if(s?.t.visit!==t.visit)throw Error("狩獵尚未連線");
  await s.loading;
  if(s.blocked)throw s.blocked;
  huntProgress(15);
  await snapshotLocalHunt(true,-1);
  await awaitExitLink(t);
  clearTimeout(s.timer);s.timer=0;
  s.dirty=true;
  while(s.pending||s.dirty)await sendSummary(s);
  huntProgress(90);
  return mutation({op:"settleExpedition",visit:t.visit,seq:s.seq});
}
function releaseSummary(t){
  if(currentSummary?.t.visit===t.visit){
    clearTimeout(currentSummary.timer);
    currentSummary=null;
  }
  try{localStorage.removeItem(summaryKey(t));}catch{}
}
// Same derived combat fields as battle-profile.in.js, taken from the live character.
function summaryProfile(){
 const equipment=equipmentEntries(),s=stats(undefined,equipment,true),playerMaxHp=s.hp;
 const weapon=equipment.weapon?.weaponType||"unarmed",badge=hero.gear.job_eq||null;
 const skills={},potions={};
 for(const [id,n] of Object.entries(hero.bag||{})){
  const effect=catalog.items[id]?.effect;
  const resource=potionResource(id);
  if(resource && n>0)potions[id]={resource,n,restore:effect.type==="tower_heal_pct"?Math.ceil(playerMaxHp*effect.value/100):effect.value};
 }
 if(badge && canUseJobWeapon(badge,weapon))for(const raw of skillBooks.get(badge)||[]){
  if(!skillPlans[raw.key]||raw.passive)continue;
  const rank=trainingRank(badge,raw.key);
  if(!rank)continue;
  const sk=activeAtRank(raw,rank,badge);
  skills[sk.key]={power:sk.power,mp:sk.mpCost,cooldown:sk.cooldownTurns,range:sk.range,primary:raw.role==="attack1",arrow:!!sk.arrow,effects:sk.procEffects};
 }
 const attack=clamp(s.atk*s.tierDamageMultiplier*s.tierFinalDamageMultiplier*s.finalDamageMultiplier,1,200000);
 const elemental={};
 for (const m of Object.values(catalog.monsters)){
  const att=rules.resolveWeaponElement(equipment,m.element,null);
  elemental[m.id]=[rules.getElementMultiplier(att.element,m.element,att.level,m.elementLevel),
    rules.getSameElementResist(equipment,m.element).mult,rules.calcHitChance({hit:m.hit,dodge:s.dodge})];
 }
 const bash=weapon.startsWith("staff")||weapon==="dice"
   ? Math.round(stats(undefined,{...equipment,weapon:{...equipment.weapon,weaponType:null}},true).atk*.70) : 0;
 return {name:String(hero.name||"冒險者").slice(0,24),bash,spiritReady:hero.spiritReady||0,
  revives:{small:hero.bag?.["12bfb110-6489-4784-8537-f3f496759f8f"]||0,large:hero.bag?.["c4794326-ced1-4efe-983d-17c14ee2f2f8"]||0},
  level:hero.level,weapon,badge,shield:!!equipment.shield,blockChance:s.blockChance,skills,potions,elemental,arrows:hero.bag?.[arrowId]||0,
  attack,crit:s.crit,critDamage:s.critDamage*s.tierCritDamageMultiplier,min:s.dmgMin,agi:s.agi,
  hp:clamp(hero.hp??s.hp,1,s.hp),maxHp:s.hp,def:s.def,magicDef:s.magicDef,flatDef:s.flatDef,
  mp:clamp(hero.mp??s.maxMp,0,s.maxMp),maxMp:s.maxMp,hpRegen:s.hpRegen,mpRegen:s.mpRegen,
  combo:s.combo,comboFactor:s.comboDamageMultiplier};
}
