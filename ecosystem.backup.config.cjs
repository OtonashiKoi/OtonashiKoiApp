const path=require('node:path');
const { resolveGameNodeRuntime } = require('./scripts/lib/game-node-runtime');
module.exports={apps:[{
  name:'equipmentDBBackup',script:'scripts/backup-scheduler.js',cwd:__dirname,
  interpreter:resolveGameNodeRuntime(),exec_mode:'fork',instances:1,autorestart:true,watch:false,
  env:{PATH:process.env.PATH},
  out_file:path.join(__dirname,'logs/db-backup-out.log'),
  error_file:path.join(__dirname,'logs/db-backup-error.log')
}]};
