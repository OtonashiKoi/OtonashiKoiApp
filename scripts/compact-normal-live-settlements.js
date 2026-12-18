"use strict";
require('dotenv').config({quiet:true});
const {getMongoDb,closeMongoClient}=require('../src/adapters/mongo/createMongoClient');

const BATCH_SIZE=500;
const SNAPSHOT_FIELDS=['state','rewardProgress','catalog'];
const snapshotFilter={status:'complete',$or:SNAPSHOT_FIELDS.map(field=>({[field]:{$exists:true}}))};

async function compactCompletedSettlements(collection,{batchSize=BATCH_SIZE,onProgress=()=>{}}={}){
  if(!Number.isInteger(batchSize)||batchSize<1)throw new TypeError('batchSize must be a positive integer');
  let updated=0;
  let lastId;
  for(;;){
    const filter={...snapshotFilter};
    if(lastId!==undefined)filter._id={$gt:lastId};
    const rows=await collection.find(filter,{projection:{_id:1}}).sort({_id:1}).limit(batchSize).toArray();
    if(!rows.length)break;
    lastId=rows[rows.length-1]._id;
    const result=await collection.bulkWrite(rows.map(({_id})=>({
      updateOne:{filter:{_id,status:'complete'},update:{$unset:Object.fromEntries(SNAPSHOT_FIELDS.map(field=>[field,'']))}}
    })),{ordered:false});
    updated+=result.modifiedCount;
    onProgress(updated);
    if(!result.modifiedCount)throw new Error('Completed settlement compaction made no progress');
  }
  return {updated};
}

async function main(){
  try{
    const db=await getMongoDb(),collection=db.collection('normalLiveSettlements');
    const completed=await collection.countDocuments({status:'complete'});
    const pending=await collection.countDocuments({status:'pending'});
    console.log(JSON.stringify({database:db.databaseName,completed,pending,fields:SNAPSHOT_FIELDS,mode:process.argv.includes('--apply')?'apply':'dry-run'}));
    if(!process.argv.includes('--apply'))return;
    let reported=0;
    const result=await compactCompletedSettlements(collection,{onProgress:updated=>{
      if(updated-reported>=10000){reported=updated;console.log(JSON.stringify({updated}));}
    }});
    console.log(JSON.stringify({database:db.databaseName,...result,pendingAfter:await collection.countDocuments({status:'pending'})}));
  }finally{
    await closeMongoClient();
  }
}

if(require.main===module)main().catch(error=>{console.error('Settlement compaction failed:',error.message);process.exitCode=1;});
module.exports={compactCompletedSettlements};
