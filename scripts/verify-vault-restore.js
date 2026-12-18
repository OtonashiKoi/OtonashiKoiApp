'use strict';
const fs=require('node:fs'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {setTimeout:wait}=require('node:timers/promises');
const {MongoClient}=require('mongodb');
const {vault,local,drive,space,run,recovered,locked}=require('./lib/db-vault');
async function drill(dir,m,after){
  space(7);
  const server=net.createServer();
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const port=server.address().port;
  server.close();
  const work=fs.mkdtempSync(path.join(vault,'drill-'));
  const child=spawn('/usr/bin/nice',['-n','15','/opt/homebrew/bin/mongod','--dbpath',work,'--bind_ip','127.0.0.1','--port',String(port),'--nounixsocket','--wiredTigerCacheSizeGB','0.35','--setParameter','ttlMonitorEnabled=false','--logpath',path.join(work,'drill.log')],{stdio:'ignore'});
  const exited=once(child,'close');
  const client=new MongoClient('mongodb://127.0.0.1:'+port+'/?directConnection=true',{serverSelectionTimeoutMS:15000});
  try {
    await wait(800);
    const db=client.db(m.database), admin=db.admin();
    const {pid}=await admin.serverStatus(),opts=await admin.command({getCmdLineOpts:1});
    if(pid!==child.pid||opts.parsed.storage.dbPath!==work)throw Error('Restore target identity mismatch');
    await run('mongorestore',['--host=127.0.0.1','--port='+port,'--quiet','--stopOnError','--maintainInsertionOrder','--numParallelCollections=1','--numInsertionWorkersPerCollection=1','--dir='+dir]);
    const cols=await db.listCollections().toArray();
    if(cols.length!==m.collections)throw Error('Restore collection count mismatch');
    let documents=0,indexes=0;
    for(const [name,n] of Object.entries(m.counts)){
      const col=db.collection(name);
      if(await col.estimatedDocumentCount()!==n)throw Error('Restore count mismatch '+name);
      documents+=n;
      const meta=JSON.parse(fs.readFileSync(path.join(dir,m.database,encodeURIComponent(name)+'.metadata.json')));
      const names=(await col.indexes()).map(i=>i.name);
      if(!meta.indexes.every(i=>names.includes(i.name)))throw Error('Missing indexes '+name);
      indexes+=names.length;
    }
    let goldRows=0;
    if(m.counts.goldDailyHistory){
      const {unpack}=require('./lib/history-storage');
      for await(const batch of db.collection('goldDailyHistory').find())goldRows+=unpack(batch).length;
    }
    const result={collections:cols.length,documents,indexes,goldRows,completedAt:new Date().toISOString()};
    console.log(JSON.stringify({restore:result}));
    if(after)await after(db);
    return result;
  } finally {
    await client.close();
    if(child.exitCode===null)child.kill('SIGTERM');
    await exited;
    fs.rmSync(work,{recursive:true,force:true});
  }
}
if(require.main===module)locked(async()=>{
  const id=process.argv[2],repo=process.argv.includes('--drive')?drive():local;
  const result=await recovered(repo,id,drill);
  fs.writeFileSync(path.join(vault,'drill.json'),JSON.stringify({...result,id}));
}).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={drill};
