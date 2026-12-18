'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { serialize, deserialize } = require('bson');
const { MongoClient } = require('mongodb');
const { byItem } = require('../src/shared/bossCompanionWeapons');
const { weaponBinding } = require('../src/shared/companionWeapons');
const { createStarterWeapon } = require('../src/services/companion/companionStarterWeapon');

async function backup(coll,filter,dir) {
  const rows = await coll.find(filter).sort({_id:1}).toArray();
  const file = path.join(dir,coll.collectionName+'.bson');
  fs.writeFileSync(file,Buffer.concat(rows.map(row=>serialize(row))),{mode:0o600,flag:'wx'});
  fs.writeFileSync(file+'.indexes.json',JSON.stringify(await coll.indexes()),{mode:0o600});
  const raw = fs.readFileSync(file), decoded = [];
  for (let offset=0;offset<raw.length;) {
    const len = raw.readInt32LE(offset);
    decoded.push(deserialize(raw.subarray(offset,offset+len))); offset+=len;
  }
  assert.deepEqual(decoded,rows);
  return rows;
}
async function register(db,dir,apply) {
  const items=db.collection('items'), progress=db.collection('progress');
  const desired=[...byItem.values()].map(s=>s.item);
  await backup(items,{id:{$in:desired.map(i=>i.id)}},dir);
  const players=await backup(progress,{'ownedCompanions.roster.0':{$exists:true}},dir);
  const library=new Map(desired.map(i=>[i.id,i]));
  const repo={findById:id=>library.get(id)||items.findOne({id})};
  let count=0;
  const plans=[];
  for(const player of players){
    const state=deserialize(serialize(player.ownedCompanions));
    let changed=false;
    for(const c of state.roster){
      if (!c.key.startsWith('boss-') && c.key!=='tactician') continue;
      const binding=weaponBinding(c.key);
      const old=c.equipment?.weapon;
      const handItems=[old,...c.inventory].filter(Boolean);
      if(handItems.some(i=>binding.itemIds?.includes(i.itemId)||i.itemId===binding.starterId)) continue;
      // Only previous unmodified default weapons may be reissued in place.
      const legacy=handItems.find(i=>i.source==='companion_starter' && i.tier==='D' && !i.enhanceLevel &&
        ['a56bd609-cf0b-4924-b724-891f221fc0b9','e986b09f-aad4-4a1a-8db8-1219ad238fa3'].includes(i.itemId));
      if (!legacy) continue;
      const fresh=await createStarterWeapon(c,repo);
      if (old===legacy && fresh.isTwoHanded && c.equipment.shield) {
        if(c.inventory.length>=c.bagCapacity) throw Error('換發雙手初武時背包已滿');
        c.inventory.push(c.equipment.shield); c.equipment.shield=null;
      }
      Object.assign(legacy,fresh,{uuid:legacy.uuid,obtainedAt:legacy.obtainedAt||fresh.obtainedAt});
      count++;changed=true;
    }
    if(changed){state.revision++;plans.push({player,state});}
  }
  if(apply){
    for(const item of desired) {
      await items.updateOne({id:item.id},{$set:item},{upsert:true});
      const saved=await items.findOne({id:item.id});
      for(const [key,value] of Object.entries(item)) assert.deepEqual(saved[key],value);
    }
    for(const {player,state} of plans){
      const write=await progress.updateOne({_id:player._id,ownedCompanions:player.ownedCompanions},
        {$set:{ownedCompanions:state,updatedAt:new Date().toISOString()}});
      assert.equal(write.matchedCount,1,'夥伴資料同時更新，請重新檢查及執行。');
      const after=await progress.findOne({_id:player._id},{projection:{ownedCompanions:1}});
      assert.deepEqual(after.ownedCompanions,state);
    }
  }
  return {apply,items:desired.length,updatedStarters:count,backup:dir};
}
if(require.main===module){
  require('dotenv').config({quiet:true});
  (async()=>{const dest=process.argv.find(a=>a.startsWith('--output='))?.slice(9);
    assert(dest && path.isAbsolute(dest) && !path.resolve(dest).startsWith(path.resolve(__dirname,'..')+path.sep));
    fs.mkdirSync(dest,{recursive:true,mode:0o700});
    const dir=fs.mkdtempSync(path.join(dest,'weapon-backup-'));
    const client=new MongoClient(process.env.MONGODB_URI);
    try {console.log(await register(client.db(process.env.MONGODB_DB_NAME),dir,process.argv.includes('--apply')));}
    finally {await client.close();}
  })().catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={register};
