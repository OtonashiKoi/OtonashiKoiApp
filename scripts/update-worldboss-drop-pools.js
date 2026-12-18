"use strict";
// Reconcile each world boss with its own equipment and 1–3 stone rewards.
// Usage: node scripts/update-worldboss-drop-pools.js --output=/outside/repo [--apply]
require("dotenv").config({quiet:true});
const fs=require("fs"),path=require("path"),assert=require("node:assert/strict");
const {MongoClient}=require("mongodb"),{serialize,deserialize}=require("bson");
const {isStackMergeable}=require("../src/shared/inventoryStacking");
const output=process.argv.find(x=>x.startsWith("--output="))?.slice(9);
const apply=process.argv.includes("--apply");
const stoneByElement={water:"element-stone-water",moon:"element-stone-moon",fire:"element-stone-fire",metal:"element-stone-metal",wood:"element-stone-wood",earth:"element-stone-earth"};
function verifiedBackup(dir,name,records){
  const file=path.join(dir,`${name}.bson`),buf=Buffer.concat(records.map(serialize));fs.writeFileSync(file,buf);
  const read=fs.readFileSync(file),restored=[];
  for(let at=0;at<read.length;){const n=read.readInt32LE(at);assert.ok(n>0&&at+n<=read.length);restored.push(deserialize(read.subarray(at,at+n)));at+=n;}
  assert.deepEqual(restored,records);return file;
}
(async()=>{
  assert.ok(output,"--output is required");const dir=path.resolve(output);
  assert.ok(!dir.startsWith(path.resolve(__dirname,"..")+path.sep),"backup must be outside repository");fs.mkdirSync(dir,{recursive:true});
  const client=new MongoClient(process.env.MONGODB_URI);await client.connect();
  try{
    const db=client.db(process.env.MONGODB_DB_NAME||"equipment_game");
    const chests=await db.collection("items").find({"effect.type":"open_world_boss_chest"}).toArray();
    assert.equal(chests.length,7,"expected seven world boss chests");
    const bosses=await db.collection("monsters").find({id:{$in:chests.map(c=>c.effect.monsterId)}}).toArray();
    assert.equal(bosses.length,7);
    const allItems=await db.collection("items").find({}).toArray(),items=new Map(allItems.map(i=>[i.id,i]));
    const mine=await db.collection("monsters").findOne({id:"metal-monster-7"});
    const mineA=(mine?.drops||[]).filter(d=>d.itemId?.startsWith("metal-a-"));
    assert.equal(mineA.length,30,"mine A pool must contain all 30 pieces");
    const plans=[];
    for(const boss of bosses){
      const next=structuredClone(boss.drops||[]);
      if(boss.id==="metal-steel-crown")for(const row of mineA){
        if(!next.some(d=>d.itemId===row.itemId))next.push({...row,chance:1.2});
      }
      const desired=[...(boss.id==="metal-steel-crown"?[{id:"a6ae293d-52fc-4af5-8770-891ddf842e35",chance:15}]:[]),{id:"gem-s-tier",chance:15},{id:stoneByElement[boss.element],chance:10}];
      for(const {id,chance} of desired){
        assert.ok(id&&items.has(id)&&isStackMergeable(id),`invalid stone for ${boss.id}`);
        const index=next.findIndex(d=>d.itemId===id);
        if(index<0)next.push({itemId:id,itemName:items.get(id).name,chance,maxQuantity:3});
        else next[index]={...next[index],maxQuantity:3};
      }
      assert.equal(new Set(next.map(d=>d.itemId)).size,next.length,`duplicate reward ${boss.id}`);
      plans.push({boss,before:boss.drops||[],after:next,added:next.length-(boss.drops||[]).length,entryFee:boss.id==="metal-steel-crown"?100000:boss.entryFee});
    }
    const gear=allItems.filter(i=>i.id?.startsWith("metal-a-"));assert.equal(gear.length,30);
    const gearPlans=gear.map(item=>({item,description:String(item.description||"").replace("鐵鳴礦城掉落","鐵鳴礦城與鎧冕王・赫鋼掉落")}));
    verifiedBackup(dir,"worldboss-monsters",bosses);verifiedBackup(dir,"steel-a-items",gear);
    fs.writeFileSync(path.join(dir,"worldboss-plan.json"),JSON.stringify({at:new Date().toISOString(),applied:apply,bosses:plans.map(p=>({id:p.boss.id,name:p.boss.name,before:p.before.length,after:p.after.length,added:p.added,entryFee:p.entryFee})),gearDescriptionsChanged:gearPlans.filter(p=>p.description!==p.item.description).length},null,2));
    if(apply){
      for(const p of plans){
        const result=await db.collection("monsters").updateOne({_id:p.boss._id,drops:p.before,entryFee:p.boss.entryFee},{$set:{drops:p.after,entryFee:p.entryFee}});
        assert.equal(result.matchedCount,1,`concurrent change ${p.boss.id}`);
        const after=await db.collection("monsters").findOne({_id:p.boss._id});assert.deepEqual(after.drops,p.after);assert.equal(after.entryFee,p.entryFee);
      }
      for(const p of gearPlans)if(p.description!==p.item.description){
        const result=await db.collection("items").updateOne({_id:p.item._id,description:p.item.description},{$set:{description:p.description}});
        assert.equal(result.matchedCount,1,`concurrent change ${p.item.id}`);
      }
    }
    console.log(JSON.stringify({applied:apply,bosses:plans.map(p=>({id:p.boss.id,added:p.added,total:p.after.length,entryFee:p.entryFee})),gearDescriptionsChanged:gearPlans.filter(p=>p.description!==p.item.description).length},null,2));
  }finally{await client.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
