'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {promisify}=require('node:util'), {execFile}=require('node:child_process');
const {createHash}=require('node:crypto');
const {ROOT}=require('./backup-retention');
const vault=path.join(os.homedir(),'.otonashikoi-runtime','db-vault');
const local=path.join(vault,'local'), key=path.join(vault,'key');
const from=['--from-repo',local,'--from-password-file',key];
function drive(){
  const dir=fs.readFileSync(path.join(vault,'destination'),'utf8').trim();
  if(!dir.startsWith(path.join(os.homedir(),'Library/CloudStorage/GoogleDrive-')) ||
     !dir.endsWith('/equipmentGame-backups/restic-v1') || !fs.existsSync(path.join(dir,'config'))) throw Error('Drive unavailable');
  return dir;
}
function space(gib){
  const s=fs.statfsSync(vault);
  if(s.bavail*s.bsize < gib*2**30) throw Error('Insufficient disk reserve');
}
async function run(binary,args,cwd=vault){
  try {
    return (await promisify(execFile)('/usr/bin/nice',['-n','15','/opt/homebrew/bin/'+binary,...args],{
      cwd,maxBuffer:16*1024*1024,env:{PATH:'/opt/homebrew/bin:/usr/bin:/bin',HOME:os.homedir(),GOMAXPROCS:'2',TZ:'Asia/Taipei'}
    })).stdout;
  } catch(e){throw Error(binary+' '+args[0].split('=')[0]+' failed ('+e.code+')');}
}
const restic=(repo,args,cwd)=>run('restic',[...args,'-r',repo,'--password-file',key],cwd);
const snapshots=async repo=>JSON.parse(await restic(repo,['snapshots','--json']));
async function locked(fn){
  process.umask(0o077);
  const lock=path.join(ROOT,'.backup.lock');
  fs.mkdirSync(ROOT,{recursive:true,mode:0o700});
  fs.writeFileSync(lock,JSON.stringify({pid:process.pid,startedAt:new Date()}),{flag:'wx'});
  try {return await fn();} finally {fs.unlinkSync(lock);}
}
async function hash(file){
  const h=createHash('sha256');
  for await(const chunk of fs.createReadStream(file))h.update(chunk);
  return h.digest('hex');
}
async function verify(dir){
  const m=JSON.parse(fs.readFileSync(path.join(dir,'verified.json')));
  if(!m.ok||m.database!=='equipmentGame'||!m.counts.wallets||!m.counts.transactions||
     !m.counts.normalLiveSettlements||!m.files.length)throw Error('Incomplete snapshot');
  const base=path.join(dir,m.database);
  const files=new Set(fs.readdirSync(base));
  for(const f of m.files){
    if(!files.delete(f.name)||await hash(path.join(base,f.name))!==f.sha256)throw Error('Backup hash mismatch');
  }
  if(files.size)throw Error('Files missing from manifest');
  for(const name of Object.keys(m.counts)){
    for(const ext of ['.bson','.metadata.json'])
      if(!m.files.some(f=>f.name===encodeURIComponent(name)+ext))throw Error('Unlisted collection');
  }
  return m;
}
async function recovered(repo,id,fn){
  space(12);
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Exact snapshot required');
  const dir=fs.mkdtempSync(path.join(vault,'restore-'));
  try {
    await restic(repo,['restore',id,'--target',dir,'--verify']);
    return await fn(dir,await verify(dir));
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
}
module.exports={vault,local,drive,space,restic,snapshots,locked,from,run,hash,verify,recovered};
