'use strict';
// Standalone worker only. A failed cloud sync is retried without taking another full dump.
const {execFile}=require('node:child_process');
const path=require('node:path');
const {state}=require('./run-vault-backup');
let running=false;
function tick(){
  if(running)return;
  try{
    const last=state();
    if(last.copied&&Date.now()-last.start<3600000)return;
    running=true;
    execFile(process.execPath,[path.join(__dirname,'run-vault-backup.js'),'--scheduled'],{
      cwd:path.resolve(__dirname,'..'),maxBuffer:4*1024*1024
    },(err,out,errors)=>{
      running=false;
      if(out)process.stdout.write(out);
      if(errors)process.stderr.write(errors);
      if(err)console.error(new Date().toISOString(),'Backup worker failed',err.code);
    });
  }catch(e){console.error('Backup status unavailable',e.code||e.name);}
}
console.log('Hourly encrypted snapshots, daily verification, weekly isolated restore');
tick();
setInterval(tick,60000);
