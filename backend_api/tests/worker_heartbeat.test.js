const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createNotificationWorker } = require('../src/workers/notificationWorker');
test('heartbeat refleja fallo y sólo recupera salud tras ciclo completo', async () => {
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'uam-worker-')); const target=path.join(dir,'worker.json');
 let fail=true; let now=10000;
 const worker=createNotificationWorker({now:()=>now,heartbeatPath:target,logger:{error(){}},periodicIntervalMs:0,outbox:{async flushPendingEmails(){if(fail)throw Error('secret');},async runPeriodicAlerts(){}},cleanup:async()=>{}});
 try {await worker.tick(); let row=JSON.parse(await fs.readFile(target)); assert.equal(row.healthy,false);assert.equal(row.components.outbox,'FAILED');assert.ok(!JSON.stringify(row).includes('secret'));fail=false;now=15000;await worker.tick();row=JSON.parse(await fs.readFile(target));assert.equal(row.healthy,true);assert.equal(row.lastSuccessAt,new Date(now).toISOString());} finally{await fs.rm(dir,{recursive:true,force:true});}
});
