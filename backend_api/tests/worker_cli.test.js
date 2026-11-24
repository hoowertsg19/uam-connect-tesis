const test=require('node:test');const assert=require('node:assert/strict');const path=require('node:path');const {spawnSync}=require('node:child_process');
test('CLI carga dotenv antes del primer ciclo sin depender de variables heredadas',()=>{
 const result=spawnSync(process.execPath,['--require',path.join(__dirname,'fixtures/workerCliBootstrap.cjs'),path.join(__dirname,'../src/workers/notificationWorker.js')],{env:{SystemRoot:process.env.SystemRoot,NODE_ENV:'test'},encoding:'utf8',timeout:5000});
 assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/ENV_LOADED/);assert.match(result.stdout,/CYCLE_CONFIGURED/);assert.doesNotMatch(result.stderr,/FAILED/);assert.ok(result.stdout.indexOf('ENV_LOADED')<result.stdout.indexOf('CYCLE_CONFIGURED'));
});
