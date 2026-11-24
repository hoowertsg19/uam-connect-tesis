const Module=require('node:module');const assert=require('node:assert/strict');const original=Module._load;
Module._load=function(name,...args){
 if(name==='dotenv')return{config(){process.env.DATABASE_URL='fixture-only';console.log('ENV_LOADED');return{};}};
 const check=async()=>{assert.equal(process.env.DATABASE_URL,'fixture-only');};
 if(name==='../services/notificationOutboxService')return{flushPendingEmails:async()=>{await check();console.log('CYCLE_CONFIGURED');},runPeriodicAlerts:check};
 if(name==='../utils/cvStorage')return{reconcileUploadIntents:check};
 if(name==='../config/prisma')return{$disconnect:async()=>{}};
 if(name==='../utils/mailer')return{getMailer:()=>({close(){}})};
 return original.call(this,name,...args);
};
setTimeout(()=>process.emit('SIGTERM'),200);
