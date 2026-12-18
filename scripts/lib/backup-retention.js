"use strict";
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const PROJECT = path.resolve(__dirname, '../..');
const DOCUMENTS = path.join(os.homedir(), 'Documents');
const ROOT = path.join(DOCUMENTS, 'game-db-backups');
const RETENTION_MS = 48 * 3600000;
const ROOTS = [ROOT, ...['game-backups','codex-backups','koi-audit-backups','otonashiKoi_game_backups'].map(n=>path.join(DOCUMENTS,n)), ...['backups','db-backup','exports'].map(n=>path.join(PROJECT,n))];
function walk(root) {
  if (!fs.existsSync(root) || fs.lstatSync(root).isSymbolicLink()) return [];
  return fs.readdirSync(root,{withFileTypes:true}).flatMap(e=>{
    if(e.isSymbolicLink() || ['archive','.git','node_modules'].includes(e.name)) return [];
    const p=path.join(root,e.name); return e.isDirectory()?walk(p):[p];
  });
}
function protectedFixtures() {
  const refs=new Set();
  for(const p of walk(path.join(PROJECT,'scripts'))) {
    if(!/\/(test[^/]*|sim[^/]*)\.js$/.test(p)) continue;
    for(const m of fs.readFileSync(p,'utf8').matchAll(/["'`]([^"'`]*\/Documents\/[^"'`]+)["'`]/g))
      if(ROOTS.some(root=>m[1].startsWith(root+path.sep))) refs.add(m[1]);
  }
  return [...refs];
}
function plan({roots=ROOTS,now=Date.now(),protectedPaths=protectedFixtures()}={}) {
  return roots.flatMap(walk).filter(p=>/\.(bson(?:\.gz)?|metadata\.json(?:\.gz)?|archive(?:\.gz)?)$/.test(p))
    .filter(p=>!protectedPaths.some(ref=>p===ref || p.startsWith(ref+path.sep)))
    .map(p=>{const s=fs.lstatSync(p);return {path:p,bytes:s.size,mtimeMs:s.mtimeMs,birthtimeMs:s.birthtimeMs,ino:s.ino};})
    .filter(s=>Math.max(s.mtimeMs,s.birthtimeMs)<now-RETENTION_MS);
}
function newestVerified(root=ROOT) {
  if(!fs.existsSync(root)) return 0;
  let newest=0;
  for(const e of fs.readdirSync(root,{withFileTypes:true})) {
    if(!e.isDirectory() || !e.name.startsWith('auto-')) continue;
    try {
      const dir=path.join(root,e.name),m=JSON.parse(fs.readFileSync(path.join(dir,'verified.json'),'utf8'));
      if(m.ok && m.files.length && m.files.every(f=>fs.existsSync(path.join(dir,m.database,f.name)) && fs.statSync(path.join(dir,m.database,f.name)).size===f.bytes)) newest=Math.max(newest,Date.parse(m.completedAt));
    } catch (_) { /* Failed/partial dumps are never counted. */ }
  }
  return newest;
}
function prune({roots=ROOTS,verifiedRoot=ROOT,now=Date.now(),protectedPaths}={}) {
  const newest=newestVerified(verifiedRoot);
  if(!newest || now-newest>24*3600000) throw new Error('No verified backup within 24 hours; refusing deletion');
  const candidates=plan({roots,now,protectedPaths});
  const receipt={date:new Date(now).toISOString(),retentionHours:48,candidates,removed:[]};
  const out=path.join(verifiedRoot,'last-prune.json');
  fs.writeFileSync(out,JSON.stringify(receipt,null,2),{mode:0o600});
  for(const item of candidates) {
    const s=fs.lstatSync(item.path);
    if(s.isSymbolicLink() || s.ino!==item.ino || s.size!==item.bytes || s.mtimeMs!==item.mtimeMs) continue;
    fs.unlinkSync(item.path);receipt.removed.push(item);
  }
  fs.writeFileSync(out,JSON.stringify(receipt,null,2));
  return {files:receipt.removed.length,bytes:receipt.removed.reduce((n,f)=>n+f.bytes,0),receipt:out};
}
module.exports={ROOT,ROOTS,PROJECT,RETENTION_MS,walk,plan,newestVerified,prune,protectedFixtures};
