import "./job-xp.js?v=31baba6f8c25";
import "./talent-paths.js?v=345a84152b63";
import "./talent-effects.js?v=b69c1e37347e";
import {rollVisitDrops,visitXP} from "./visit-roll.js?v=eb396a5dfb31";
import {expeditionAid,aidFrame} from "./expedition-aid.js?v=d8c133c57ecd";
// Shared by the leader's dedicated worker, team mirrors and the receipt verifier.
// No wall clock, browser APIs, account keys or loot tables here. One tick = 100 ms.
import {createField,huntLords,lordForRound,replayRegion,replayMonster} from "./expedition-field.generated.js?v=4c5dc865d90e";
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const check=ok=>{if(!ok)throw Error("invalid replay");};
const ranges={unarmed:49,dagger:57,sword_1h:72,sword_2h:90,axe_1h:70,axe_2h:90,mace_1h:70,mace_2h:90};
const special={dagger:[50,180,3],sword_1h:[40,65],sword_2h:[60,255],axe_1h:[40,95],axe_2h:[80,55,1],mace_1h:[50,170],mace_2h:[90,255],bow:[50,195],staff_1h:[120,40,5],staff_2h:[80,35,1],dice:[60,275,4]};
const shots={bow:340,dice:166,staff_1h:250,staff_2h:250};
const shares={dagger:[18,20,24,38],sword_1h:[27,30,43],axe_1h:[26,32,42],mace_1h:[30,25,45],sword_2h:[41,59],axe_2h:[46,54],mace_2h:[38,62]};
// Only derived combat values travel with an input row. Identity, inventory,
// resource balances, aid stock and cooldowns stay on the original character.
const buildStats=["level","attack","bash","crit","critDamage","min","agi","maxHp","def","magicDef","flatDef",
 "maxMp","hpRegen","mpRegen","combo","comboFactor"];
const buildEffects={heal_over_time:"self",invincible_short:"self",stun:"enemy"};
export function combatBuild(p){
 if(!p || !(Object.hasOwn(ranges,p.weapon)||Object.hasOwn(shots,p.weapon)) ||
    !(p.maxHp>=1&&p.maxMp>=0&&p.attack>0&&p.attack<=200000) ||
    (p.badge!=null && (typeof p.badge!=="string"||p.badge.length>96)))return null;
 const out={shield:p.shield===true,blockChance:Number.isFinite(p.blockChance)?clamp(p.blockChance,0,95):0,weapon:p.weapon,badge:p.badge??null,skills:{},elemental:{}};
 for(const key of buildStats){
   if(!Number.isFinite(p[key]))return null;
   out[key]=p[key];
 }
 for(const [id,v] of Object.entries(p.elemental??{})){
   if(!/^\d{1,4}$/.test(id)||!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))return null;
   out.elemental[id]=v;
 }
 for(const [key,sk] of Object.entries(p.skills??{})){
   if(!/^[a-z][a-z0-9_]{0,95}$/.test(key)||!sk||!Array.isArray(sk.effects??[]))return null;
   const effects=[];
   for(const e of sk.effects??[]){
     if(!e || !Object.hasOwn(buildEffects,e.key)||buildEffects[e.key]!==e.target)continue;
     const heal=e.key==="heal_over_time",value=heal?e.params?.value:e.params?.duration?.value;
     if(Number.isFinite(value))effects.push({key:e.key,target:e.target,params:heal?{value}:{duration:{value}}});
   }
   const {power=0,mp=0,cooldown=0,range=0}=sk;
   if(![power,mp,cooldown,range].every(Number.isFinite)||mp<0)return null;
   out.skills[key]={power,mp,cooldown,range,primary:!!sk.primary,arrow:!!sk.arrow,effects};
 }
 return out;
}
function equipBuild(u,profile){
 const next=combatBuild(profile);
 if(!next || u.left)return;
 if(next.weapon!==u.s.weapon || next.badge!==u.s.badge){
   // An old weapon's free follow-up must not become a cast with the new one.
   u.casts.clear();u.prepared=undefined;
 }
 u.s={...u.s,...next};
 u.sheet=next.weapon;u.badge=next.badge;
 u.hp=Math.min(u.hp,next.maxHp);
 u.mp=Math.min(u.mp,next.maxMp);
}
export function createReplay(ticket,{live=false,ownerOnly=false}={}){
 const summary=ticket.summaryMode===1;
 const firstClear=summary && ticket.firstClear===true;
 const {map,visit,roster}=ticket,region=replayRegion(map);
 let lordKey=map;
 check(region && huntLords[map] && roster.length>=1 && roster.length<=4);
 let seed=ticket.seed>>>0;
 const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296};
 const clock={random,visit,now:ticket.started};
 const field=createField(map,null,clock);
 let tick=0,events=[],phase="hunt",count=0,round=1,deadline=0,shiny=false,alert="",alertUntil=0;
 const people=roster.map((s,i)=>({s,i,character:String(i),x:72,y:258,dir:1,started:ticket.started,travel:110,hp:s.hp,mp:s.mp,sheet:s.weapon,badge:s.badge,
   safe:30,rest:0,lastPose:0,hit:0,next:new Map(),spent:{},kills:0,downs:0,actions:{combo_count:0,stun_count:0,dodge_count:0},deaths:[],cards:[],active:false,history:[],casts:new Map(),frost:0}));
 const alive=u=>u.active && !u.away && !u.left && u.hp>0;
 // A route is issued with the server ticket. Gear deltas can suspend it,
 // but cannot grant a new route, ranks or extra levels.
 if(summary && people.some(u=>u.s.talent||Object.keys(u.s.talentKits||{}).length)){
   for(const u of people){
     // Private copies keep the original ticket byte-identical for reconnect/replay.
     const kits=new Map(Object.entries(u.s.talentKits??(u.s.talent?{[u.s.badge]:u.s.talent}:{}))
       .map(([id,t])=>[id,{...t,route:StoryTalentPaths.get(t.job,t.key)}]));
     Object.defineProperty(u,"jobKill",{value:(enemy,size,index)=>{
       const grant=kits.get(u.s.badge);
       if(!grant||grant.level>=20||!Number.isFinite(grant.exp))return;
       grant.exp+=StoryJobs.share(enemy.typeId,enemy,size,index);
       while(grant.level<20&&grant.exp>=StoryJobs.threshold(grant.level+1))grant.level++;
     }});
     Object.defineProperty(u,"stun",{get:()=>u.stunUntil>tick?field.time+(u.stunUntil-tick)/10:0,
       set:v=>{if(!v)u.stunUntil=0}});
     const paths=globalThis.createTalentCombat({
       get time(){return field.time},get mobs(){return field.mobs},
       hero:u,p:u,get playerMaxHp(){return u.s.maxHp},get playerMaxMp(){return u.s.maxMp},
       activeTalentPath(){
         const grant=kits.get(u.s.badge);
         return StoryTalentPaths.matches(grant?.route,u.sheet,u.s.shield)?grant:null;
       },
       stats:()=>({attack:u.s.attack}),random,now:()=>clock.now,equippedFamily:()=>u.sheet,
       restoreVital(k,n,max){
         const old=u[k];u[k]=Math.min(max,old+n);
         if(k==="hp")paths.healed(u[k]-old);
       },
       harmMob:(m,n)=>field.talentDamage(m,n,u),
       team:()=>people.filter(v=>v!==u&&alive(v)).map(v=>({key:v.character,x:v.x,y:v.y,talent:v.paths.aura()})),
       cooldown(key,n){if(u.next.has(key))u.next.set(key,Math.max(tick,u.next.get(key)-Math.round(n*10)))}
     });
     Object.defineProperty(u,"paths",{value:paths});
   }
   clock.talentSlow=m=>people.reduce((v,u)=>alive(u)?Math.min(v,u.paths.slow(m)):v,1);
   clock.talentDecoy=m=>{for(const u of people)if(alive(u)){const a=u.paths.decoy(m);if(a)return a}};
 }
 function pathAction(u,fn){
   const status=u.stun||u.bleed?.left||u.slow;
   fn();
   if(status!== (u.stun||u.bleed?.left||u.slow))events.push({kind:"talentCleanse",to:u.character});
 }
 // The worker only draws its local owner's drops. The exit verifier follows
 // exactly the same trajectory, without consuming the combat PRNG or any UI state.
 const surfaces=[[0,258,region.width],...region.ledges];
 const lootStates=people.map(u=>{
  if(summary || !u.s.loot || ((live||ownerOnly) && u.i!==ticket.index))return null;
  if(!live)u.pickups=[];
  return {carry:u.s.loot.carry??50,xp:0,bag:{},variants:{},dirty:true,ground:[],picked:[]};
 });
 function scatter(u,d,state){
  const gain=visitXP(ticket,u.i,d,state.carry);
  state.carry=gain.carry;
  state.xp+=gain.xp;
  d.earnedXp=gain.xp;
  d.picked=[];
  const drops=rollVisitDrops(ticket,u.i,d);
  const spacing=Math.min(28,(region.width-16)/Math.max(1,drops.length-1));
  const span=(drops.length-1)*spacing;
  const start=clamp(d.x-span/2,8,region.width-8-span);
  for(let j=0;j<drops.length;j++){
   const targetX=start+j*spacing,startX=d.x+(targetX-d.x)*.25;
   const item={...drops[j],key:d.token+"/"+u.i+"/"+j};
   // Live sessions never retain previous death records after the frame.
   state.ground.push({item,at:d.at,picked:live?null:d.picked,startX,vy:-65-(j%3)*6,
    view:{...item,x:startX,y:d.y-16,land:null,age:0,targetX}});
  }
 }
 function moveDrop(drop){
  const v=drop.view;
  v.age=(clock.now-drop.at)/1000;
  if(v.land!==null || v.age===0)return;
  // Six fixed steps per tick, matching the 60 Hz field trajectory. Platforms
  // only catch descending items, including when they drift over an edge.
  for(let sub=5;sub>=0;sub--){
   const t=Math.min(1,(v.age-sub/60)/.52);
   v.x=drop.startX+(v.targetX-drop.startX)*(1-(1-t)**2);
   const prev=v.y+5;
   drop.vy+=268/60;
   v.y+=drop.vy/60;
   if(drop.vy<0)continue;
   let floor=Infinity;
   for(const [x,y,w] of surfaces){
    if(v.x>=x-1 && v.x<=x+w+1 && prev<=y+.1 && v.y+5>=y && y<floor)floor=y;
   }
   if(floor!==Infinity){
    v.land=v.y=floor-5;v.targetX=v.x;
    return;
   }
  }
 }
 function advanceDrops(u,state){
  state.picked.length=0;
  const canPick=alive(u);
  let kept=0;
  for(const drop of state.ground){
   if(clock.now-drop.at>=65000)continue;
   moveDrop(drop);
   const v=drop.view;
   if(!canPick || v.land===null || Math.abs(v.x-u.x)>=43 || Math.abs(v.y-(u.y-18))>=45){
    state.ground[kept++]=drop;
    continue;
   }
   state.picked.push({...v,pickedAt:clock.now});
   if(!live){
    const receipt={...drop.item,pickedAt:clock.now};
    drop.picked.push(receipt);
    u.pickups.push({...receipt,deathAt:drop.at});
   }
   state.bag[v.id]=(state.bag[v.id]||0)+v.count;
   if(v.variant)state.variants[v.id]=v.variant;
   state.dirty=true;
  }
  state.ground.length=kept;
 }
 function lootFrame(u,state,full){
  const packet={tick,ground:state.ground.map(d=>({...d.view})),picked:state.picked.slice(),xp:state.xp,kills:u.kills};
  if(full || state.dirty){
   packet.bag={...state.bag};packet.variants={...state.variants};
   state.dirty=false;
  }
  return packet;
 }
 function pose(u,v,shadow=false){
  if(!v || u.left || (summary && v.build && v.x===undefined))return;
  if(v.left===true){u.left=true;return;}
  if(typeof v.away==="boolean"){u.away=v.away;return;}
  if(u.hp<=0 || tick<u.stunUntil)return;
  check(Number.isFinite(v.x)&&Number.isFinite(v.y)&&(v.dir===1||v.dir===-1));
  const dt=clamp(tick-u.lastPose,1,5);
  // Ignore impossible position jumps. Keep the old legal position as the
  // origin of both enemy targeting and attack range checks.
  const budget=shadow?164+dt*26:Math.min(110+dt*26,u.travel+dt*26);
  if(Math.abs(v.x-u.x)>budget||Math.abs(v.y-u.y)>dt*53+85)return;
  u.travel=Math.min(110,budget-Math.abs(v.x-u.x));
  if(u.x!==v.x||u.y!==v.y)u.rest=tick;
  u.x=clamp(v.x,0,region.width);u.y=clamp(v.y,-80,258);u.dir=v.dir;u.active=true;u.lastPose=tick;
 }
 function spend(u,id,max){
  if(!(max>0)||(u.spent[id]||0)>=max)return false;
  u.spent[id]=(u.spent[id]||0)+1;return true;
 }
 function cast(u,key,cd,mp=0,arrow=false){
  if((u.next.get(key)||0)>tick || u.mp<mp || arrow&&!spend(u,"field-arrow",u.s.arrows))return false;
  u.mp-=mp;if(mp)u.paths?.spendMp(mp);u.next.set(key,tick+cd);u.casts.set(key,{at:tick,x:u.x,seen:new Set()});return true;
 }
 function command(u,b,input){
  if(!b || !alive(u) || tick<u.stunUntil)return;
  const s=u.s,w=s.weapon,sk=typeof b.skill==="string"&&Object.hasOwn(s.skills,b.skill)?s.skills[b.skill]:null;
  if(b.type==="prepare" && b.weapon===w){u.prepared=tick;return;}
  if(b.type==="special" && b.weapon===w && special[w]){
   const [cd,power,mp=0]=special[w];
   const prev=u.casts.get("special"),limit=w==="axe_2h"?5:w==="staff_2h"?6:1;
   if(prev && limit>1 && tick-prev.at<=24){
    if(prev.part+1>=limit || tick-prev.last<3 || u.mp<mp)return;
    u.mp-=mp;u.paths?.spendMp(mp);prev.last=tick;prev.part++;return;
   }
   if(!cast(u,"special",cd,mp,w==="bow"))return;
   const c=u.casts.get("special"),hold=tick-(u.prepared??tick);
   c.part=0;c.last=tick;c.power=w==="sword_2h"?155+195*clamp(hold/9,0,1):power;
   // Cover the teleport and return stab only after a paid, accepted cast.
   if(w==="dagger"){
     u.paths?.shift();
     u.safe=Math.max(u.safe,tick+3);
     // Only retry a rejected long movement on this exact paid input.
     if(u.lastPose!==tick)pose(u,input,true);
   }
   if(w==="bow")c.perfect=hold>=6 && hold<=8;
   if(w==="dice"){
    const die=()=>{const n=1+Math.floor(random()*6);return u.paths?.roll(n)??n};
    const a=die(),z=die(),sum=a+z;c.face=a;
    c.double=a===z && sum!==12;
    c.power=sum===12?777:(c.double?[135,225,315]:[165,275,385])[sum>=9?2:sum>=6?1:0];
    if(sum===12)u.next.set("special",tick);
   }
   return;
  }
  if(b.type==="aid")return expeditionAid(u,b,people,tick,events);
  if(b.type==="chest"){
   const loc=region.cache;
   if(loc&&Math.abs(loc[0]-u.x)<29&&Math.abs(loc[1]-u.y)<4){u.chest=true;if(summary)u.chestAt={x:u.x,y:u.y};}
  }else if(b.type==="potion"){
   if(typeof b.item!=="string"||!Object.hasOwn(s.potions,b.item))return;
   const pot=s.potions[b.item],k=pot.resource,cap=k==="hp"?s.maxHp:s.maxMp;
   if(u[k]<cap && spend(u,b.item,pot.n)){const old=u[k];u[k]=Math.min(cap,u[k]+pot.restore);if(k==="hp")u.paths?.healed(u.hp-old);}
  }else if(b.type==="skill"&&sk){
   const cd=sk.primary?Math.max(4,8-Math.floor(s.agi/10)):Math.max(1,Math.round(sk.cooldown*8));
   const haste=sk.primary?u.paths?.speed()??1:1;
   if(!cast(u,b.skill,Math.floor(cd/haste),sk.mp,sk.arrow))return;
   if(u.paths){
     pathAction(u,()=>u.paths.cast({key:b.skill,procEffects:sk.effects}));
     if(b.skill==="archer_blast_arrow")u.casts.set("shot",u.casts.get(b.skill));
     if(b.skill==="gambler_ricochet")u.casts.get(b.skill).face=u.paths.roll(1+Math.floor(random()*6));
   }
   for(const e of sk.effects||[])if(e.target==="self"){
    if(e.key==="heal_over_time"){const old=u.hp;u.hp=Math.min(s.maxHp,u.hp+Math.round(s.maxHp*e.params.value/100));u.paths?.healed(u.hp-old);}
    if(e.key==="invincible_short")u.safe=Math.max(u.safe,tick+Math.ceil(10*e.params.duration.value));
   }
  }else if(b.type==="resource"&&w===b.weapon&&shots[w])cast(u,"shot",3,{staff_1h:2,staff_2h:3,dice:1}[w],w==="bow");
  else if(b.type==="dash"&&!shots[w]&&cast(u,"dash",8))u.safe=Math.max(u.safe,tick+4);
  else if(b.type==="huntChoice"&&phase==="chest"&&b.round===String(round))choose(u,b.kind);
  else if(b.type==="ice"&&u.frost>=300&&s.badge==="job_elementalist_t2_v1"){field.freeze(visit,clock.now);u.frost=0;}
  else if(b.type==="hit"){
   const ok=attack(u,b,sk);
   if(!ok)events.push({kind:"rejected",seq:b.seq,to:u.character});
  }
 }
 function attack(u,b,sk){
  const s=u.s,w=s.weapon;
  if(b.weapon!==w||b.skill&&!sk||!Number.isSafeInteger(b.seq)||!Number.isSafeInteger(b.id)||b.combo)return false;
  if(b.beat!=null && (!Number.isInteger(b.beat)||!shares[w]?.[b.beat-1]))return false;
  const m=field.target(b.id);if(!m||m.hp<=0)return false;
  const basic=b.basic===true&&!sk,shot=b.style==="shot"||b.style==="techniqueShot";
  if(shot&&!shots[w]&&!sk)return false;
  const reach=sk?Math.max(sk.range||0,shot?shots[w]||160:82)+35:shot?shots[w]:basic?ranges[w]||55:115;
  const inReach=[u,...(shot?u.history:[])].some(p=>Math.abs(m.x-p.x)<=reach+m.bodyRadius && (shot||Math.abs(m.y-p.y)<100));
  const inLane=shot || Number.isFinite(b.floorY) && Math.abs(m.y-b.floorY)<=Math.max(26,m.h);
  if((!inReach || !inLane) && (shot || !field.previousMelee(b,u,m,reach)))return false;
  const key=sk?b.skill:basic?shot?"shot":"basic":"special";
  const skill=special[w];
  let use=u.casts.get(key),scale=1;
  if(sk){
   if(!use || tick-use.at>20 || !sk.power)return false;
   scale=sk.power/100;
   if(use.face)scale*=[.25,.5,.75,1,1.5,2][use.face-1];
   if(b.beat && shares[w])scale*=shares[w][b.beat-1]/100;
  }else if(basic && shot){
   if(!use||tick-use.at>16||use.seen.size)return false;
   if(w==="dice"){const n=1+Math.floor(random()*6);use.face=u.paths?.roll(n)??n;scale=[.25,.5,.75,1,1.5,2][use.face-1];}
  }else if(basic){
   if(!use||tick!==use.at){
    if(!cast(u,key,w==="dagger"?1:w.endsWith("_2h")?3:2))return false;
    use=u.casts.get(key);
   }
   if(s.bash)scale=s.bash/s.attack;
  }else{
   if(!skill||!use || (w==="dagger" && use.seen.size))return false;
   const length=w==="staff_1h"?85:shot?18:w==="axe_1h"?10:w==="sword_1h"?5:1;
   if(tick-use.last>length)return false;
   scale=(w==="sword_1h"&&b.gale===3?120:use.power+(w==="staff_2h"?use.part*5:0))/100;
  }
  let part=0;
  if(sk&&b.beat)part=b.beat;
  else if(!basic&&!sk){
   if(w==="sword_1h")part=[1,2,3].includes(b.gale)?b.gale:1;
   if(w==="axe_1h")part=b.axeLeg===2?2:1;
   if(w==="axe_2h"||w==="staff_2h")part=use.part;
   if(w==="staff_1h")part=Math.floor((tick-use.at)/3);
   if(w==="dice"&&use.double&&use.seen.has(b.id+"-0"))part=1;
  }
  const stamp=b.id+"-"+part;
  if(use.seen.has(stamp))return false;
  const profile=u.paths?.stats({attack:s.attack,crit:s.crit,def:s.def})||s;
  const critical=!!use.perfect || random()<profile.crit;
  const base=profile.attack*scale*(s.min+(1-s.min)*random())*(s.elemental[m.type.id]?.[0]||1);
  const amount=Math.max(1,Math.round(base*(critical?s.critDamage:1)*(100/(100+Math.max(0,m.type.def||0)*(1-(u.paths?.ignore(m)||0)/100)))));
  const flags={};
  if(sk)for(const e of sk.effects||[])if(e.target==="enemy"&&e.key==="stun")flags.stun=e.params.duration.value;
  if(!basic&&!sk&&w==="mace_2h")flags.stun=1;
  if(b.hammerLaunch && w==="mace_1h")flags.effects={def_down:{value:15,duration:4}};
  const hit={type:"hit",instance:visit,id:b.id,weapon:w,seq:b.seq,style:b.style,damageScale:2,
   basic,floorY:b.floorY,beat:b.beat,skill:sk?b.skill:undefined,gale:b.gale,axeLeg:b.axeLeg,hammerLaunch:b.hammerLaunch,
   amount,critical,flags};
  const stunBefore=m.stun||0;
  if(!field.hit(hit,u,u.history,u.character,u.paths?(target,h)=>{
    const strike={action:use,dir:u.dir,role:sk?(sk.primary?"attack1":"attack2"):basic?null:"weapon",
      projectile:shot,face:use.face,launchX:use.x};
    const result=u.paths.hit(target,h.amount,critical,strike,w,h.flags,b.skill);
    h.amount=result.damage;h.flags=result.flags;
  }:null))return false;
  if((m.stun||0)>stunBefore)u.actions.stun_count++;
  if(!basic&&!sk && w==="dagger" && !m.hp && !use.refunded){use.refunded=true;u.next.set(key,u.next.get(key)-20);}
  use.seen.add(stamp);u.rest=tick;u.frost++;
  if(basic && random()*100<s.combo &&
     field.hit({...hit,amount:Math.round(hit.amount*s.comboFactor),seq:null,combo:b.seq,critical:false},u,u.history,u.character))
    u.actions.combo_count++;
  return true;
 }
 function choose(u,kind){
  const card=u.offer?.find(c=>c.kind===kind);
  if(card&&!u.selected){if((summary||!live) && (!ownerOnly || u.i===ticket.index))u.cards.push(card);u.selected=kind;}
 }
 // A private expedition has a single party. Freeze the living roster at spawn.
 let lordTeam=new Set();
 function nextPhase(){
  if(phase==="warning"&&tick>=deadline){
   lordTeam=new Set(people.filter(alive));
   field.hunt("boss",lordTeam.size,shiny,lordKey);phase="boss";
  }else if(phase==="chest" && (tick>=deadline||(!firstClear&&people.every(u=>!u.offer||u.selected||u.left)))){
   for(const u of people){if(u.offer&&!u.selected)choose(u,u.offer.reduce((x,y)=>x.pct>=y.pct?x:y).kind);u.offer=u.selected=null;}
   // Give everyone the entire chest window to pick up their own drops.
   // The terminal phase survives reconnect and host migration.
   if(firstClear){phase="return";return;}
   field.hunt("reset");round++;phase="hunt";count=0;shiny=false;lordKey=map;
  }
 }
 function death(e){
  const players=people.filter(alive);
  if(!players.length)return;
  const slots=summary?players.map(u=>u.i):null;
  const xp=e.exp*(e.lord?15:1);
  const size=e.lord?players.filter(u=>lordTeam.has(u)).length:1;
  for(const [i,u] of players.entries()){
   const c=e.credits[u.character];
   u.kills++;u.jobKill?.(e,players.length,i);
   const state=lootStates[u.i];
   if(state || ((summary||!live) && (!ownerOnly || u.i===ticket.index))){
    const d={typeId:e.typeId,token:visit+"/"+e.id,weapon:u.s.weapon,damage:c?.damage||0,
    xp:Math.floor(xp/players.length)+(i<xp%players.length?1:0),countKill:true,at:clock.now,
    ...(e.lord?{lordRound:round,partySize:lordTeam.has(u)?size:1}:{}),
    lord:e.lord,shiny:e.shiny,elite:e.elite,golden:e.golden,full:u.hp===u.s.maxHp,hurt:!!u.hurt};
    if(state){d.x=e.x;d.y=e.y;scatter(u,d,state);}
    if(summary)Object.assign(d,{serial:e.id,slots,x:e.x,y:e.y});
    else if(!live)Object.assign(d,{jobSize:players.length,jobIndex:i});
    if(summary||!live)u.deaths.push(d);
   }
   u.hurt=false;
  }
  if(e.lord){
   field.hunt("chest");phase="chest";deadline=tick+300;
   for(const u of players)u.offer=["drop","gold","xp"].map(kind=>({kind,pct:3+Math.floor(random()*8)}));
  }else if(phase==="hunt"){
   count++;
   if([30,50,75,100,125].includes(count)){alert=field.hunt(count);alertUntil=tick+28;}
   if(count>=150){
     phase="warning";deadline=tick+35;
     if(ticket.fixedLord)shiny=random()<.03;
     else ({key:lordKey,shiny}=lordForRound(map,ticket.seed,round));
     field.hunt("warning");
   }
  }
 }
 function land(u){
   u.downs++;
   u.bleed=null;
   u.y=Math.min(258,...region.ledges.filter(([x,y,w])=>u.x>=x&&u.x<=x+w&&y>=u.y).map(v=>v[1]));
 }
 function advance(inputs){
  check(Array.isArray(inputs)&&inputs.length<=people.length);
  tick++;clock.now=ticket.started+tick*100;events=[];
  for(const u of people){
   if(summary){
    u.killStart=u.deaths.length;
    if(inputs[u.i]?.build)equipBuild(u,inputs[u.i].build);
   }
   pose(u,inputs[u.i]);
   if(!alive(u))continue;
   if(u.bleed && tick>=u.bleed.next){
    const loss=Math.min(u.hp,u.paths?.absorb(u.bleed.n,null,"bleed")??u.bleed.n);
    u.hp-=loss;u.rest=tick;
    events.push({kind:"bleed",loss,to:u.character});
    u.bleed.next+=10;
    if(!--u.bleed.left)u.bleed=null;
    if(!u.hp){land(u);continue;}
   }
   u.history.unshift({x:u.x,y:u.y,dir:u.dir,sheet:u.sheet,badge:u.badge});
   if(u.history.length>16)u.history.pop();
   if(tick%50===0)u.mp=Math.min(u.s.maxMp,u.mp+u.s.mpRegen);
   if(tick-u.rest>=50){u.hp=Math.min(u.s.maxHp,u.hp+u.s.hpRegen);u.rest=tick;}
  }
  nextPhase();
  const actors=people.filter(alive);
  for(const u of people)if(u.paths&&!u.away&&!u.left)pathAction(u,()=>u.paths.tick(.1));
  for(let k=0;k<3;k++)field.advance(1/30,actors);
  for(const u of actors){
   const list=inputs[u.i]?.hits||[];check(Array.isArray(list)&&list.length<=16);
   for(const b of list)command(u,b,inputs[u.i]);
  }
  for(const e of field.flush()){
   if(e.kind==="death"){death(e);continue;}
   if(e.kind==="contact"){
    const u=people[Number(e.to)],s=u.s,m=replayMonster(e.typeId);
    if(!alive(u)||tick<u.safe)continue;
    if(random()*100>=(s.elemental[e.typeId]?.[2]??95)){u.actions.dodge_count++;u.paths?.defend(field.target(e.id),"dodge");continue;}
    if(u.paths && (s.shield || s.blockChance>0) && random()*100<u.paths.stats({blockChance:s.blockChance??0,attack:s.attack,def:s.def}).blockChance){
      u.paths.defend(field.target(e.id),"block");u.safe=tick+6;
      events.push({kind:"talentGuard",to:u.character,label:"格擋"});continue;}
    const def=["spell","fan","eclipse"].includes(e.attack)?s.magicDef:s.def;
    e.loss=Math.max(1,Math.round(((12+4*m.level)*e.mult*(m.boss?1.4:1)-s.flatDef)*(1-def/100)*(s.elemental[e.typeId]?.[1]||1)));
    if(e.bossDamageScale>1)e.loss=Math.round(e.loss*Math.min(4,e.bossDamageScale));
    if(u.paths){
      e.loss=u.paths.absorb(e.loss,field.target(e.id),e.attack);
      if(!e.loss){u.safe=tick+6;events.push({kind:"talentGuard",label:"抵擋",to:u.character});continue;}
      e.steady=u.paths.steady();
    }
    u.hp=Math.max(0,u.hp-e.loss);u.safe=tick+20;u.rest=tick;u.hurt=true;
    if(e.attack==="shock")u.stunUntil=tick+10;
    if(e.attack==="arrow"||e.attack==="fan")u.bleed={n:Math.max(1,Math.round(e.loss*.1)),left:3,next:u.bleed?.next??tick+10};
    if(!u.hp)land(u);
   }
   events.push(e);
  }
  for(const u of people)if(lootStates[u.i])advanceDrops(u,lootStates[u.i]);
 }
 function frame(index,full=false){
  const u=people[index],snap=field.pack(false);
  const mine=events.filter(e=>e.to==null||e.to===u.character).map(e=>({...e,mine:e.from===u.character}));
  const lord=huntLords[lordKey];
  const hunt={phase,firstClear,count,round:String(round),name:lord.name,id:lord.id,shiny,buffs:{},remaining:(deadline-tick)*100};
  if(alertUntil>tick)hunt.event=alert;
  if(phase==="boss"){const m=snap.mobs.find(m=>m.lord);hunt.hp=m?.hp;hunt.maxHp=m?.maxHp;}
  if(phase==="chest"){hunt.waiting=people.filter(v=>v.offer&&!v.selected).length;hunt.selected=u.selected;hunt.choices=u.offer&&!u.selected?Object.fromEntries(u.offer.map(c=>[c.kind,c.pct])):null;}
  if(summary)snap.huntDelta={
   tick,downs:u.downs,actions:{...u.actions},kills:u.deaths.slice(full?0:u.killStart),spent:{...u.spent},
   spiritReady:u.spiritReady??u.s.spiritReady??0,chest:!!u.chest,chestAt:u.chestAt,cards:u.cards.slice(),hp:u.hp,mp:u.mp
  };
  if(lootStates[index])snap.visitLoot=lootFrame(u,lootStates[index],full);
  return {...snap,talent:u.paths?.snapshot(),aid:aidFrame(u,people,tick),type:"fieldState",room:map,events:mine,hunt,verifiedPose:{x:u.x,y:u.y,dir:u.dir,active:u.active,hp:u.hp,mp:u.mp,kills:u.kills}};
 }
 return {advance,frame,get tick(){return tick},result:index=>people[index]};
}
// Replay segments keep the same PRNG, cooldowns, combatants and world clock.
// A missing input row is an idle step. A missing segment is never an idle step.
export function verifySlice(replay,start,end,log){
 check(start===replay.tick && Number.isSafeInteger(end) && end>=start &&
   Array.isArray(log) && log.length<=end-start);
 let n=0;
 for(let i=start;i<end;i++){
  const row=log[n];
  if(n<log.length)check(Array.isArray(row)&&row.length===2&&Number.isSafeInteger(row[0])&&row[0]>=i);
  replay.advance(row?.[0]===i?log[n++][1]:[]);
 }
 check(n===log.length);
}
export function verifyRun(ticket,ticks,log){
 const replay=createReplay(ticket);
 verifySlice(replay,0,ticks,log);
 return replay.result(ticket.index);
}
