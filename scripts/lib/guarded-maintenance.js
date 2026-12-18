'use strict';
const {MongoClient}=require('mongodb');
const {maintain}=require('./history-storage');
const {space}=require('./db-vault');
async function health(){
  space(6);
  for(const route of ['/health','/api/maintenance']){
    const res=await fetch('http://127.0.0.1:5568'+route,{signal:AbortSignal.timeout(1500)});
    const j=await res.json();
    if(!res.ok||j.status!=='ok'||(route.includes('maintenance')&&
       (j.data?.active!==false||j.data?.strict!==false||j.data?.phase!=='open')))throw Error('Game unavailable or maintenance in progress');
  }
}
async function guarded(dir,m,options){
  const {storage}=require('../../src/config');
  if(m.database!=='equipmentGame'||storage.mongoDbName!==m.database||
     !(Date.now()-Date.parse(m.completedAt)<3600000))throw Error('Need a fresh game backup');
  const c=new MongoClient(storage.mongoUri,{maxPoolSize:2,serverSelectionTimeoutMS:5000});
  try {
    await health();
    const result=await maintain(c.db(m.database),dir,m,{...options,health});
    await health();
    return result;
  } finally {await c.close();}
}
module.exports={guarded,health};
