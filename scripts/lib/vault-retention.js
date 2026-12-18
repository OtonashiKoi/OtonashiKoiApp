'use strict';
const fs=require('node:fs'),path=require('node:path');
const mdls=require('node:util').promisify(require('node:child_process').execFile);
const {ROOT,protectedFixtures,RETENTION_MS}=require('./backup-retention');
const {vault,local,restic,snapshots}=require('./db-vault');
const day=86400000;
const gameDay=t=>new Date(t+4*3600000).toISOString().slice(0,10); // 04:00 Taipei
const policy=cloud=>['forget','--group-by','', '--keep-within',cloud?'7d':'48h',...(cloud?['--keep-weekly','4']:[])];
function legacyCandidates(now=Date.now(),root=ROOT,protectedPaths=protectedFixtures()){
  const result=[];
  for(const ent of fs.readdirSync(root,{withFileTypes:true})){
    if(!ent.isDirectory()||!/^auto-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/.test(ent.name))continue;
    const dir=path.join(root,ent.name),db=path.join(dir,'equipmentGame');
    if(protectedPaths.some(p=>p===dir||p.startsWith(dir+path.sep)||dir.startsWith(p+path.sep)))continue;
    try{
      const manifest=path.join(dir,'verified.json');
      if(!fs.lstatSync(manifest).isFile()||!fs.lstatSync(db).isDirectory())continue;
      const m=JSON.parse(fs.readFileSync(manifest));
      if(!m.ok||m.database!=='equipmentGame'||!m.files.length||!(Date.parse(m.completedAt)<now-RETENTION_MS))continue;
      const files=[];
      for(const f of m.files){
        if(!/^[^/]+\.(?:bson|metadata\.json)\.gz$/.test(f.name)&&f.name!=='prelude.json.gz')continue;
        const file=path.join(db,f.name),s=fs.lstatSync(file);
        if(s.isFile()&&f.bytes===s.size&&Math.max(s.mtimeMs,s.birthtimeMs)<now-RETENTION_MS)
          files.push({file,ino:s.ino,mtime:s.mtimeMs,bytes:s.size});
      }
      if(files.length===m.files.length)result.push(...files);
    }catch{/* Partial, manual and unrecognized backups stay untouched. */}
  }
  return result;
}
function expireLegacy(){
  const removed=[];
  for(const item of legacyCandidates()){
    const s=fs.lstatSync(item.file);
    if(!s.isFile()||s.ino!==item.ino||s.mtimeMs!==item.mtime||s.size!==item.bytes)continue;
    fs.unlinkSync(item.file);removed.push(item);
  }
  if(removed.length)fs.writeFileSync(path.join(vault,'last-legacy-cleanup.json'),JSON.stringify({time:new Date(),removed}));
  return removed.length;
}
function recentDrill(now=Date.now()){
  try{
    const d=JSON.parse(fs.readFileSync(path.join(vault,'drill.json')));
    const age=now-Date.parse(d.completedAt);
    return age>=0&&age<7*day&&d.collections>0&&d.documents>0&&d.indexes>0;
  }catch{return false;}
}
async function synced(repo,copies){
  // Snapshot names are content hashes. Require a prior upload, not just a successful local write.
  for(const point of copies.slice().sort((a,b)=>Date.parse(b.time)-Date.parse(a.time)).slice(0,4)){
    if(!(Math.abs(Date.now()-Date.parse(point.time))<day)||!/^[0-9a-f]{64}$/.test(point.id))continue;
    try{
      const file=path.join(repo,'snapshots',point.id);
      const {stdout}=await mdls('/usr/bin/mdls',['-raw','-name','kMDItemIsUploaded',file],{timeout:5000});
      if(stdout.trim()==='1')return true;
    }catch{/* Absent provider or unsupported status: keep all existing points. */}
  }
  return false;
}
async function pruneVerified(remote,id,daily){
  if(!recentDrill())throw Error('Restore drill required');
  const copies=await snapshots(remote);
  const points=await snapshots(local);
  const latest=points.find(s=>s.id===id);
  if(!latest||!(Math.abs(Date.now()-Date.parse(latest.time))<3600000)||
     !copies.some(s=>s.original===id)||points.some(s=>!copies.some(c=>c.original===s.id)))throw Error('Replica missing');
  if(points.length<2||copies.length<2)return;
  if(!await synced(remote,copies)){
    console.warn('Retention deferred: no confirmed recent Drive upload');
    return;
  }
  for(const repo of [local,remote]){
    const args=policy(repo===remote);
    const preview=JSON.parse(await restic(repo,[...args,'--dry-run','--json']));
    const remove=preview.flatMap(g=>g.remove||[]);
    const age=repo===local?RETENTION_MS:7*day;
    if(remove.some(p=>!(Date.parse(p.time)<Date.parse(latest.time)-age)))throw Error('Unexpected retention selection');
    if(remove.length)await restic(repo,args);
    if(daily)await restic(repo,['prune','--max-unused','5%']);
  }
  console.log(JSON.stringify({expiredLegacyFiles:expireLegacy()}));
}
module.exports={policy,gameDay,recentDrill,pruneVerified,legacyCandidates};
