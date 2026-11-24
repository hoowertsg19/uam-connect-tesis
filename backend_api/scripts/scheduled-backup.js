#!/usr/bin/env node
'use strict';
const fs=require('node:fs/promises');const path=require('node:path');const {spawn}=require('node:child_process');
async function run(){
 for(const key of ['BACKUP_ROOT','PILOT_COMPOSE_FILE','PILOT_ENV_FILE'])if(!process.env[key]||!path.isAbsolute(process.env[key]))throw Error('ABSOLUTE_BACKUP_CONFIGURATION_REQUIRED');
 const root=process.env.BACKUP_ROOT;await fs.mkdir(root,{recursive:true,mode:0o700});const directory=path.join(root,new Date().toISOString().replace(/[:.]/g,'-'));
 const args=[path.join(__dirname,'backup-restore.js'),'--mode','backup','--directory',directory,'--compose-file',process.env.PILOT_COMPOSE_FILE,'--env-file',process.env.PILOT_ENV_FILE,'--api-service',process.env.PILOT_API_SERVICE||'backend','--confirm-maintenance'];
 const output=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,args,{windowsHide:true,stdio:['ignore','pipe','inherit']});let result='';child.stdout.on('data',chunk=>result+=chunk);child.once('error',()=>reject(Error('BACKUP_LAUNCH_FAILED')));child.once('exit',code=>code===0?resolve(result):reject(Error('BACKUP_FAILED')));});
 const report={...JSON.parse(output.trim()),directory,completedAt:new Date().toISOString()};const target=path.join(root,'last-success.json');await fs.writeFile(target+'.tmp',JSON.stringify(report,null,2),{mode:0o600});await fs.rename(target+'.tmp',target);console.log('BACKUP_COMPLETED');
}
run().catch(error=>{console.error(error.message);process.exitCode=1;});
