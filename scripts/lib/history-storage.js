'use strict';
// The verified, restorable BSON dump is the only source of candidate documents.
// Never infer that an ongoing transaction has finished from its age.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const {BSON}=require('mongodb'),{createHash}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const DAY=86400000, offset=8*3600000;
const daily='goldDailyHistory', tx='transactions', battles='normalLiveSettlements',ops='currencyOperations';
const allowed=new Set(['monster:kill-reward','monster:entry-fee','level:exp-overflow']);
const hex=b=>createHash('sha256').update(b).digest('hex');
const taipei=ms=>new Date(ms+offset).toISOString().slice(0,10);
function change(name,r,time){
  if(!(r.completedAt instanceof Date))return;
  if(name===battles){
    if(r.status!=='complete'||r.handoffComplete!==true||!(r.handoffAt instanceof Date)||
       r.completedAt.getTime()>=time-7*DAY||r.handoffAt.getTime()>=time-7*DAY||
       r.key!==r._id||r.state||r.rewardProgress||r.catalog||!r.monster?.name||!r.rewards||r.monsterSummaryVersion)return;
    const monster={};
    for(const k of ['_id','id','seq','name','level','zone','isBoss','element','elementLevel','maxHp','goldReward','expReward','updatedAt'])
      if(Object.hasOwn(r.monster,k))monster[k]=r.monster[k];
    if(BSON.calculateObjectSize(r.monster)-BSON.calculateObjectSize(monster)<100)return;
    return {$set:{monster,monsterSummaryVersion:1}};
  }
  const a=r.input,b=r.transaction;
  if(name!==ops||r.status!=='committed'||r.completedAt.getTime()>=time-30*DAY||r.error||!a||!b||
     !allowed.has(a.source)||a.currencyType!=='gold'||!a.sourceRef||b._id!==r._id||
     !['sourceRef','source','currencyType','playerId','operator','amount'].every(k=>a[k]===b[k]))return;
  // Retain every field read on replay by assertSameOperation and run(), and the full ledger response.
  return {$unset:{'input.source':'','input.sourceRef':'','input.operator':''}};
}
function ordinary(r){
  const legacy=r._id instanceof BSON.ObjectId, uuid=typeof r._id==='string'&&/^currency:[a-f0-9-]{36}$/.test(r._id);
  if(r.currencyType!=='gold'||r.sourceRef!==''||(!legacy&&!uuid)||!Number.isSafeInteger(r.amount)||
     typeof r.playerId!=='string'||!r.playerId||typeof r.createdAt!=='string'||!Number.isFinite(Date.parse(r.createdAt))||
     new Date(r.createdAt).toISOString()!==r.createdAt)return false;
  if(r.source==='level:exp-overflow')return r.operator==='system'&&r.direction==='credit'&&r.amount>0;
  if(!uuid||!/^monster_zone(?::[a-z_]+)?$/.test(r.operator))return false;
  return (r.source==='monster:kill-reward'&&r.direction==='credit'&&r.amount>0)||
    (r.source==='monster:entry-fee'&&r.direction==='debit'&&r.amount<0);
}
function eligible(r,time){
  return ordinary(r)&&!r.expireAt&&taipei(Date.parse(r.createdAt))<taipei(time-30*DAY);
}
// Only the two short-lived monster ledger sources get promoted. Never edit wallet gates or journal expiry.
async function retainGold(db,rows,apply){
  const col=db.collection(tx),ids=rows.map(b=>BSON.deserialize(b)._id);
  if(!ids.length)return 0;
  const blocked=await db.collection(ops).find({_id:{$in:ids},status:{$ne:'committed'}},{projection:{_id:1}}).toArray();
  const gates=await db.collection('wallets').find({'_currencySettlement.id':{$in:ids}},{projection:{'_currencySettlement.id':1}}).toArray();
  const skip=new Set([...blocked.map(v=>v._id),...gates.map(v=>v._currencySettlement.id)]);
  const live=await checked(col,rows.filter(b=>!skip.has(BSON.deserialize(b)._id)),true);
  if(apply&&live.length){
    const w=await col.bulkWrite(live.map(raw=>({updateOne:{filter:exact(BSON.deserialize(raw)),update:{$unset:{expireAt:''}}}})));
    if(w.modifiedCount!==live.length)throw Error('Expiry write conflict');
    if(await col.findOne({_id:{$in:live.map(b=>BSON.deserialize(b)._id)},expireAt:{$exists:true}}))throw Error('Expiry verification failed');
  }
  return live.length;
}
function split(raw){
  const rows=[];
  for(let p=0;p<raw.length;){
    const size=raw.readInt32LE(p);
    if(size<5||p+size>raw.length)throw Error('Invalid history BSON');
    rows.push(raw.subarray(p,p+size));p+=size;
  }
  return rows;
}
async function* records(file){
  let carry=Buffer.alloc(0);
  for await(const chunk of fs.createReadStream(file,{highWaterMark:512*1024})){
    const buf=carry.length?Buffer.concat([carry,chunk]):chunk;
    let p=0;
    while(p+4<=buf.length){
      const n=buf.readInt32LE(p);
      if(n<5||n>17*1024*1024)throw Error('Invalid BSON length');
      if(p+n>buf.length)break;
      yield buf.subarray(p,p+n);
      p+=n;
    }
    carry=buf.subarray(p);
  }
  if(carry.length)throw Error('Truncated BSON');
}
function bucket(rows){
  const raw=Buffer.concat(rows),first=BSON.deserialize(rows[0]);
  const amount=rows.reduce((n,b)=>n+BSON.deserialize(b).amount,0);
  if(!Number.isSafeInteger(amount))throw Error('Unsafe total');
  return {_id:hex(raw),day:taipei(Date.parse(first.createdAt)),playerId:first.playerId,source:first.source,
    count:rows.length,amount,zstdBson:new BSON.Binary(z.zstdCompressSync(raw)),pending:true};
}
function unpack(b){
  const raw=z.zstdDecompressSync(b.zstdBson.value(true),{maxOutputLength:8*1024*1024});
  const rows=split(raw);
  if(hex(raw)!==b._id||rows.length!==b.count||rows.reduce((n,r)=>n+BSON.deserialize(r).amount,0)!==b.amount)
    throw Error('Daily history integrity mismatch');
  return rows;
}
const idKey=id=>typeof id+':'+String(id);
async function checked(col,rows,allowMissing=false){
  const ids=rows.map(b=>BSON.deserialize(b)._id);
  const live=await col.find({_id:{$in:ids}},{raw:true}).toArray();
  const byId=new Map(live.map(b=>[idKey(BSON.deserialize(b)._id),b]));
  return rows.filter((b,i)=>{
    const current=byId.get(idKey(ids[i]));
    if(!current&&allowMissing)return false;
    if(!current?.equals(b))throw Error('Source changed since backup: '+col.collectionName);
    return true;
  });
}
function exact(r){return {_id:r._id,$expr:{$eq:['$$ROOT',{$literal:r}]}};}
async function maintain(db,dir,m,{apply=false,throttle=25,health=async()=>{},limit=Infinity}={}){
  const time=Date.parse(m.completedAt);
  if(db.databaseName!==m.database||!Number.isFinite(time)||time>Date.now())throw Error('Wrong backup');
  const result={apply},history=db.collection(daily,{writeConcern:{w:1,j:true}});
  const source=name=>records(path.join(dir,m.database,name+'.bson'));
  let last=0;
  async function pace(){
    if(Date.now()-last>5000){await health();last=Date.now();}
    if(apply&&throttle)await wait(throttle);
  }
  for(const name of [battles,ops]){
    const col=db.collection(name),stat=result[name]={rows:0,saved:0};
    let pending=[];
    async function flush(){
      if(!pending.length)return;
      await pace();
      await checked(col,pending);
      if(name===ops&&await db.collection('wallets').findOne({'_currencySettlement.id':{$in:pending.map(b=>BSON.deserialize(b)._id)}}))
        throw Error('Wallet still owns receipt');
      const updates=pending.map(b=>{
        const r=BSON.deserialize(b),update=change(name,r,time);
        stat.saved+=b.length;
        if(update.$set)Object.assign(r,update.$set);
        if(update.$unset)for(const key of Object.keys(update.$unset))delete r.input[key.split('.')[1]];
        stat.saved-=BSON.calculateObjectSize(r);
        return {updateOne:{filter:exact(BSON.deserialize(b)),update}};
      });
      if(apply){
        const w=await col.bulkWrite(updates,{ordered:true});
        if(w.modifiedCount!==pending.length)throw Error('History write conflict');
        const ids=updates.map(u=>u.updateOne.filter._id);
        const read=await col.find({_id:{$in:ids}}).toArray();
        if(read.length!==ids.length||read.some(r=>name===battles?r.monsterSummaryVersion!==1:r.input.sourceRef!==undefined))
          throw Error('History readback failed');
      }
      stat.rows+=pending.length;pending=[];
      if(stat.rows%25000===0)console.log(name,stat.rows);
    }
    for await(const b of source(name)){
      if(change(name,BSON.deserialize(b),time))pending.push(Buffer.from(b));
      if(pending.length===250)await flush();
      if(stat.rows>=limit)break;
    }
    await flush();
    console.log(name,stat);
  }
  const col=db.collection(tx),recent=new Map(),groups=new Map();
  const stat=result[tx]={rows:0,saved:0,amount:0,buckets:0,extended:0};
  async function protectedFrom(playerId){
    if(!recent.has(playerId)){
      const list=await col.find({playerId},{projection:{createdAt:1}}).sort({createdAt:-1}).limit(100).toArray();
      recent.set(playerId,list.length===100?Date.parse(list.at(-1).createdAt):0);
    }
    return recent.get(playerId);
  }
  async function move(b,resume=false){
    await pace();
    const rows=unpack(b);
    const guard=await protectedFrom(b.playerId);
    if(!rows.every(raw=>{
      const r=BSON.deserialize(raw);
      return eligible(r,time)&&r.playerId===b.playerId&&r.source===b.source&&taipei(Date.parse(r.createdAt))===b.day&&Date.parse(r.createdAt)<guard;
    }))throw Error('Protected transaction in daily history');
    if(apply){
      const uuids=rows.map(raw=>BSON.deserialize(raw)._id).filter(id=>typeof id==='string');
      if(uuids.length&&(await db.collection(ops).findOne({_id:{$in:uuids},status:{$ne:'committed'}})||
        await db.collection('wallets').findOne({'_currencySettlement.id':{$in:uuids}})))throw Error('Unfinished gold operation');
      const live=await checked(col,rows,resume);
      if(!resume)await history.insertOne(b);
      const saved=await history.findOne({_id:b._id,pending:true});
      if(!saved||!Buffer.concat(unpack(saved)).equals(Buffer.concat(rows)))throw Error('History not durable');
      if(live.length){
        const w=await col.bulkWrite(live.map(raw=>({deleteOne:{filter:exact(BSON.deserialize(raw))}})),{ordered:true});
        if(w.deletedCount!==live.length)throw Error('Ledger write conflict');
      }
      if(await col.findOne({_id:{$in:rows.map(raw=>BSON.deserialize(raw)._id)}}))throw Error('Ledger still present');
      const done=await history.updateOne({_id:b._id,pending:true},{$set:{pending:false}});
      if(done.modifiedCount!==1)throw Error('History checkpoint conflict');
    }else await checked(col,rows);
    stat.buckets++;stat.rows+=rows.length;stat.amount+=b.amount;
    stat.saved+=rows.reduce((n,row)=>n+row.length,0)-BSON.calculateObjectSize(b);
    if(stat.buckets%250===0)console.log(tx,stat.rows);
  }
  const resumed=new Set();
  for await(const b of history.find({pending:true})){
    for(const raw of unpack(b))resumed.add(idKey(BSON.deserialize(raw)._id));
    await move(b,true);
  }
  let expiring=[];
  async function extend(){
    if(!expiring.length)return;
    await pace();
    stat.extended+=await retainGold(db,expiring,apply);
    expiring=[];
  }
  for await(const raw of source(tx)){
    const r=BSON.deserialize(raw);
    if(r.expireAt instanceof Date&&ordinary(r)&&r.source.startsWith('monster:')&&Date.parse(r.createdAt)<time-60000){
      expiring.push(Buffer.from(raw));
      if(expiring.length>=250)await extend();
      continue;
    }
    if(!eligible(r,time)||resumed.has(idKey(r._id))||!(Date.parse(r.createdAt)<await protectedFrom(r.playerId)))continue;
    const k=JSON.stringify([r.playerId,r.source,taipei(Date.parse(r.createdAt))]);
    if(!groups.has(k))groups.set(k,[]);
    const group=groups.get(k);
    group.push(Buffer.from(raw));
    if(group.length===500){await move(bucket(group));groups.delete(k);}
    if(stat.rows>=limit)break;
  }
  await extend();
  for(const group of groups.values())if(group.length>=10&&stat.rows<limit)await move(bucket(group));
  console.log(tx,stat);
  return result;
}
module.exports={change,eligible,records,bucket,unpack,maintain};
