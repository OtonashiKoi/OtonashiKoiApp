"use strict";
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {MongoClient,BSON}=require('mongodb');
const {ROOT,PROJECT}=require('./lib/backup-retention');
async function verifyBson(file) {
  const source=fs.createReadStream(file),stream=source.pipe(zlib.createGunzip());
  source.on('error',err=>stream.destroy(err));
  let pending=Buffer.alloc(0),documents=0;
  for await(const chunk of stream) {
    pending=Buffer.concat([pending,chunk]);let offset=0;
    while(pending.length-offset>=4) {
      const size=pending.readInt32LE(offset);
      if(size<5 || size>17*1024*1024) throw new Error('Invalid BSON document length');
      if(pending.length-offset<size) break;
      BSON.deserialize(pending.subarray(offset,offset+size));offset+=size;documents++;
    }
    pending=pending.subarray(offset);
  }
  if(pending.length) throw new Error('Truncated BSON backup');
  return documents;
}
async function hash(file) {
  const h=crypto.createHash('sha256');
  for await(const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}
async function main() {
  process.umask(0o077);
  require('dotenv').config({path:path.join(PROJECT,'.env'),quiet:true});
  const uri=process.env.MONGODB_URI,database=process.env.MONGODB_DB_NAME || 'equipment_game';
  if(!uri) throw new Error('MONGODB_URI missing');
  fs.mkdirSync(ROOT,{recursive:true,mode:0o700});
  const lock=path.join(ROOT,'.backup.lock'),fd=fs.openSync(lock,'wx',0o600);
  fs.writeFileSync(fd,JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()}));fs.closeSync(fd);
  let client;
  try {
    client=new MongoClient(uri,{serverSelectionTimeoutMS:15000});await client.connect();
    const collections=await client.db(database).listCollections().toArray();
    await client.close();client=null;
    if(!collections.length) throw new Error('Refusing empty database backup');
    const stamp=new Date().toISOString().replace(/[:.]/g,'-');
    const pending=path.join(ROOT,'.pending-'+stamp),complete=path.join(ROOT,'auto-'+stamp);
    fs.mkdirSync(pending,{mode:0o700});
    await new Promise((resolve,reject)=>{
      const child=spawn('/opt/homebrew/bin/mongodump',['--uri',uri,'--db',database,'--gzip','--numParallelCollections=1','--out',pending,'--quiet'],{stdio:'ignore'});
      child.on('error',()=>reject(new Error('Could not start mongodump')));
      child.on('exit',code=>code===0?resolve():reject(new Error('mongodump failed: '+code)));
    });
    const dbDir=path.join(pending,database),files=[],counts={};
    for(const col of collections) {
      const name=encodeURIComponent(col.name);
      const metadata=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dbDir,name+'.metadata.json.gz'))));
      if(!metadata || typeof metadata!=='object') throw new Error('Invalid metadata');
      if(col.type!=='view') counts[col.name]=await verifyBson(path.join(dbDir,name+'.bson.gz'));
    }
    for(const name of fs.readdirSync(dbDir)) {
      const file=path.join(dbDir,name);files.push({name,bytes:fs.statSync(file).size,sha256:await hash(file)});
    }
    const manifest={ok:true,database,completedAt:new Date().toISOString(),collections:collections.length,counts,files};
    fs.writeFileSync(path.join(pending,'verified.json'),JSON.stringify(manifest,null,2));fs.renameSync(pending,complete);
    console.log(JSON.stringify({backup:complete,collections:collections.length,bytes:files.reduce((n,f)=>n+f.bytes,0),verified:true}));
    // Legacy full exports never prune. Only the verified vault worker may age out automatic dumps.
  } finally {
    if(client) await client.close();
    fs.unlinkSync(lock);
  }
}
if(require.main===module) main().catch(err=>{console.error('Backup failed:',err.message.replace(/mongodb(?:\+srv)?:\/\/\S+/g,'[redacted]'));process.exitCode=1;});
module.exports={verifyBson};
