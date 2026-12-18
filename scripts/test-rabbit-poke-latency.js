"use strict";
const assert=require('node:assert/strict');
const rules=require('../src/shared/rabbitLiveEvent');
const {rabbitPokeRoute}=require('../src/api/routes/rabbitPokeRoute');
const livePath=require.resolve('../src/services/realtime/normalLiveCombat');
const realNow=Date.now;
let now=100000,state,tail=Promise.resolve(),writes=0,reads=0;
const members=new Map(['p0','p1','p2'].map(id=>[id,{id:`battle-${id}`,hp:100,done:false}]));
const room={members,closed:false,seq:1};
const live={supports:()=>true,zones:new Map([[rules.ZONE,room]]),serial(zone,work){tail=tail.catch(()=>{}).then(work);return tail;},updateScene(){}};
require.cache[livePath]={id:livePath,filename:livePath,loaded:true,exports:{normalLiveCombat:live}};
const sc={progressRepository:{async findByPlayerId(){return {level:50};}},worldBossServiceFor(){return {async getConfigWithStatus(){return {status:{canChallenge:true}};}};},monsterService:{async getState(){reads++;return structuredClone(state);},async saveStateIfActiveMonster(next){writes++;state=structuredClone(next);return true;}}};
const route=rabbitPokeRoute(sc,{canPlayerAccessZone:()=>true,checkZoneLevelRequirementWithBinding:()=>null,ok:data=>({data}),fail:(code,message)=>({code,message})});
function reset(){state={currentHp:100,normalLive:{encounterKey:'route',actors:Object.fromEntries([...members].map(([id,m])=>[id,{id:m.id,hp:100,maxHp:100,active:true}]))}};return rules.startCast(state,70,100000);}
function request(id,castId,step,steps){const response={statusCode:200,status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};return route({playerRecord:{discordId:id},body:{castId,step,...(steps===undefined?{}:{steps})}},response,e=>{throw e;}).then(()=>response);}
(async()=>{Date.now=()=>now;
 let cast=reset();now=cast.pokeAt;
 assert.equal((await request('p0',cast.id,3)).statusCode,409,'legacy cannot skip');
 for(const steps of [[1,3],[1,1],[1,2,4],[],[1,2,3,4,5,6]])assert.equal((await request('p0',cast.id,steps.length,steps)).statusCode,409);
 assert.equal((await request('outsider',cast.id,5,[1,2,3,4,5])).statusCode,409);
 let release;tail=new Promise(resolve=>{release=resolve;});
 now=cast.endsAt-1;
 // All three participants reach runtime before deadline. Simulate a blocked
 // queue/DB until after deadline, and later packet arriving before earlier ones.
 const pending=[];
 for(const id of members.keys())for(const step of [5,3,1,4,2])pending.push(request(id,cast.id,step,Array.from({length:step},(_,i)=>i+1)));
 now=cast.endsAt+2200;
 const expiry=live.serial(rules.ZONE,()=>rules.expire(state,now));
 release();const responses=await Promise.all(pending);await expiry;
 assert.ok(responses.every(r=>r.statusCode===200));assert.equal(state.normalLive.rabbit.recoveryKind,'success');assert.equal(writes,3,'only changed participant prefixes persist');
 assert.equal((await request('p0',cast.id,5,[1,2,3,4,5])).body.data.hits,5,'completion retry remains safe');
 cast=reset();now=cast.endsAt;
 assert.equal((await request('p0',cast.id,5,[1,2,3,4,5])).statusCode,409,'late arrival still fails');
 now=cast.pokeAt-1;assert.equal((await request('p0',cast.id,1,[1])).statusCode,409,'early arrival fails');
 now=cast.pokeAt;assert.equal((await request('p0','wrong-cast',1,[1])).statusCode,409);
 members.get('p0').hp=0;const before=reads;assert.equal((await request('p0',cast.id,1,[1])).statusCode,409);assert.equal(reads,before,'downed player fails before DB');
 console.log('PASS actual route: three players, reversed/lost prefixes, receipt deadline, queued expiry, idempotent saves, early/late/wrong cast/nonmember/downed rejection');
})().finally(()=>{Date.now=realNow;delete require.cache[livePath];}).catch(e=>{console.error(e);process.exitCode=1;});
