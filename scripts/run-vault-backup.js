'use strict';
const fs=require('node:fs'),path=require('node:path');
const {BSON,MongoClient}=require('mongodb');
const {local,drive,from,vault,space,restic,snapshots,recovered,locked,run,hash}=require('./lib/db-vault');
const {gameDay,recentDrill,pruneVerified}=require('./lib/vault-retention');
const {records}=require('./lib/history-storage');
const {drill}=require('./verify-vault-restore');
const {guarded}=require('./lib/guarded-maintenance');
const stateFile=path.join(vault,'success.json');
function write(file,data){
  fs.writeFileSync(file+'.next',JSON.stringify(data),{mode:0o600});
  fs.renameSync(file+'.next',file);
}
function state(){
  if(!fs.existsSync(stateFile))return {};
  return JSON.parse(fs.readFileSync(stateFile));
}
async function dump(work,dir){
  const {storage}=require('../src/config');
  const database=storage.mongoDbName;
  if(database!=='equipmentGame'||!storage.mongoUri)throw Error('Backup configuration missing');
  const client=new MongoClient(storage.mongoUri,{serverSelectionTimeoutMS:12000});
  let cols;
  try{cols=await client.db(database).listCollections().toArray();}finally{await client.close();}
  const config=path.join(work,'connection.yml');
  fs.writeFileSync(config,'uri: '+JSON.stringify(storage.mongoUri)+'\n',{mode:0o600,flag:'wx'});
  try{
    await run('mongodump',['--config='+config,'--db='+database,'--quiet','--numParallelCollections=1','--out='+dir]);
  }finally{fs.unlinkSync(config);}
  const base=path.join(dir,database),files=[],counts={};
  for(const col of cols){
    const name=encodeURIComponent(col.name);
    const meta=JSON.parse(fs.readFileSync(path.join(base,name+'.metadata.json')));
    if(!meta||typeof meta!=='object')throw Error('Missing metadata');
    if(col.type==='view')continue;
    let n=0;
    for await(const raw of records(path.join(base,name+'.bson'))){BSON.deserialize(raw);n++;}
    counts[col.name]=n;
  }
  if(!counts.wallets||!counts.transactions||!counts.normalLiveSettlements)throw Error('Missing game collections');
  for(const name of fs.readdirSync(base)){
    const file=path.join(base,name);
    files.push({name,bytes:fs.statSync(file).size,sha256:await hash(file)});
  }
  const m={ok:true,database,completedAt:new Date().toISOString(),collections:cols.length,counts,files};
  write(path.join(dir,'verified.json'),m);
  return m;
}
async function replicate(){
  const remote=drive(),points=await snapshots(local),copies=await snapshots(remote);
  const missing=points.filter(s=>!copies.some(c=>c.original===s.id)).map(s=>s.id);
  if(missing.length)await restic(remote,['copy',...from,...missing]);
  return remote;
}
async function backup({force=false,scheduled=false}={}){
  require('dotenv').config({quiet:true});
  const previous=state(),start=Date.now();
  if(!force&&start-previous.start<3600000){
    if(!previous.copied){
      const remote=await replicate();
      if(!(await snapshots(remote)).some(s=>s.original===previous.id))throw Error('Replication failed');
      write(stateFile,{...previous,copied:true});
    }
    return;
  }
  space(10);
  const daily=previous.daily!==gameDay(start);
  const work=fs.mkdtempSync(path.join(vault,'backup-')),dir=path.join(work,'dump');
  try{
    const manifest=await dump(work,dir);
    const output=await restic(local,['backup','--json','--tag',daily?'daily':'hourly',...(daily?['--force']:[]),'.'],dir);
    const stats=JSON.parse(output.trim().split('\n').at(-1)),id=stats.snapshot_id;
    if(!id||stats.total_files_processed!==manifest.files.length+1)throw Error('Snapshot incomplete');
    await restic(local,['check',...(daily?['--read-data']:[])]);
    const s={start,id,daily:daily?gameDay(start):previous.daily,copied:false};
    write(stateFile,s);
    console.log(JSON.stringify({id,daily,collections:manifest.collections,bytes:stats.total_bytes_processed,added:stats.data_added_packed}));
    const remote=await replicate();
    const copy=(await snapshots(remote)).find(p=>p.original===id);
    if(!copy)throw Error('Replica missing');
    await restic(remote,['check']);
    s.copied=true;
    write(stateFile,s);
    if(!recentDrill()){
      const result=await recovered(remote,copy.id,drill);
      write(path.join(vault,'drill.json'),{...result,id:copy.id});
    }
    await pruneVerified(remote,id,daily);
    if(daily&&scheduled){
      const result=await guarded(dir,manifest,{apply:true});
      write(path.join(vault,'last-history.json'),{time:new Date(),id,result});
    }
  }finally{fs.rmSync(work,{recursive:true,force:true});}
}
if(require.main===module)locked(()=>backup({force:process.argv.includes('--now'),scheduled:process.argv.includes('--scheduled')}))
  .catch(e=>{console.error('Backup failed',e.name,e.code||'',e.message.replace(/mongodb(?:\+srv)?:\/\/\S+/g,'[redacted]').slice(0,180));process.exitCode=1;});
module.exports={backup,state};
