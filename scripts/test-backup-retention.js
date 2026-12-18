'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),zlib=require('node:zlib');
const {BSON}=require('mongodb');
const {plan,prune,newestVerified}=require('./lib/backup-retention');
const {verifyBson}=require('./run-verified-db-backup');
(async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'backup-retention-'));
 try {
  const dumps=path.join(temp,'dumps'),verified=path.join(temp,'verified');fs.mkdirSync(dumps);fs.mkdirSync(verified);
  const old=path.join(dumps,'players.bson'),fixture=path.join(dumps,'items.bson');
  fs.writeFileSync(old,BSON.serialize({x:1}));fs.writeFileSync(fixture,BSON.serialize({x:2}));
  fs.writeFileSync(path.join(dumps,'source.js'),'keep');fs.mkdirSync(path.join(dumps,'archive'));fs.writeFileSync(path.join(dumps,'archive/old.bson'),'keep');
  const now=Date.now()+72*3600000;
  assert.equal(plan({roots:[dumps],now:Date.now(),protectedPaths:[]}).length,0,'recent data preserved');
  assert.deepEqual(plan({roots:[dumps],now,protectedPaths:[fixture]}).map(x=>x.path),[old]);
  assert.throws(()=>prune({roots:[dumps],verifiedRoot:verified,now,protectedPaths:[]}),/No verified backup/);
  const auto=path.join(verified,'auto-test');fs.mkdirSync(path.join(auto,'db'),{recursive:true});fs.writeFileSync(path.join(auto,'db/x.bson.gz'),'good');
  fs.writeFileSync(path.join(auto,'verified.json'),JSON.stringify({ok:true,database:'db',completedAt:new Date(now).toISOString(),files:[{name:'x.bson.gz',bytes:4}]}));
  assert.equal(newestVerified(verified),now);
  const result=prune({roots:[dumps],verifiedRoot:verified,now,protectedPaths:[fixture]});assert.equal(result.files,1);assert.ok(fs.existsSync(fixture));assert.ok(fs.existsSync(path.join(dumps,'source.js')));
  fs.writeFileSync(path.join(auto,'db/x.bson.gz'),'bad');assert.equal(newestVerified(verified),0);
  const good=path.join(temp,'good.gz'),bad=path.join(temp,'bad.gz');
  fs.writeFileSync(good,zlib.gzipSync(Buffer.concat([BSON.serialize({x:1}),BSON.serialize({x:2})])));assert.equal(await verifyBson(good),2);
  fs.writeFileSync(bad,zlib.gzipSync(BSON.serialize({x:1}).subarray(0,8)));await assert.rejects(verifyBson(bad),/Truncated/);
  console.log('PASS: retention cutoff, fresh verification gate, fixture/archive protection, missing/corrupt backup rejection, BSON parsing');
 } finally {fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
