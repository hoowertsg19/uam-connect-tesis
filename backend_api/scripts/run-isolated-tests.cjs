'use strict';
// Crea y destruye únicamente SU contenedor PostgreSQL con etiqueta y nombre únicos.
const {spawnSync}=require('node:child_process');const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');const suffix=crypto.randomBytes(5).toString('hex');const name=`uam-test-${suffix}`;const db=`uam_test_${suffix}`;
const env={...process.env,...require('./test-privacy-env.cjs'),NODE_ENV:'test',OTP_SECRET:require('node:crypto').randomBytes(32).toString('hex'),MAIL_MODE:'disabled',DOTENV_CONFIG_PATH:path.join(root,'.env.test-does-not-exist'),DOTENV_CONFIG_QUIET:'true',AI_EXTERNAL_ENABLED:'false',AI_MATCH_ENABLED:'false'};
function run(cmd,args,options={}){const r=spawnSync(cmd,args,{cwd:root,env,encoding:'utf8',...options});if(r.error||r.status!==0)throw new Error(r.error?.message||`${cmd} falló: ${r.stderr||r.stdout}`);return String(r.stdout||'').trim();}
let created=false;
try{
 run('docker',['run','--detach','--name',name,'--label','uam.purpose=isolated-tests','--publish','127.0.0.1::5432','--env','POSTGRES_USER=uam_test','--env','POSTGRES_PASSWORD=uam_test_only','--env',`POSTGRES_DB=${db}`,'postgres:16-alpine']);created=true;
 const port=run('docker',['port',name,'5432/tcp']).split(':').pop();
 let ready=false;for(let i=0;i<30;i++){const check=spawnSync('docker',['exec',name,'pg_isready','-U','uam_test','-d',db],{encoding:'utf8'});if(check.status===0){ready=true;break;}Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1000);}if(!ready)throw new Error('PostgreSQL no inició.');
 env.TEST_DATABASE_URL=`postgresql://uam_test:uam_test_only@127.0.0.1:${port}/${db}`;env.DATABASE_URL=env.TEST_DATABASE_URL;env.RUN_DATABASE_TESTS='1';
 env.UAM_TEST_PG_CONTAINER=name;
 console.log(`Base aislada: ${db}, contenedor ${name}.`);

 const available=fs.readdirSync(path.join(root,'tests')).filter(f=>f.endsWith('.test.js'));
 const requested=process.argv.slice(2);if(requested.some(file=>!available.includes(file)))throw Error('UNKNOWN_TEST_FILE');
 const tests=(requested.length?requested:available).map(f=>path.join('tests',f));
 let failures=0;
 for (let index=0; index<tests.length; index++) {
  const isolated=db+'_'+index;
  run('docker',['exec',name,'createdb','-U','uam_test',isolated]);
  try {
   env.TEST_DATABASE_URL=`postgresql://uam_test:uam_test_only@127.0.0.1:${port}/${isolated}`;env.DATABASE_URL=env.TEST_DATABASE_URL;
   run(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy']);
   const result=spawnSync(process.execPath,['--test','--test-concurrency=1',tests[index]],{cwd:root,env,stdio:'inherit'});
   if(result.status!==0) failures++;
  } finally { run('docker',['exec',name,'dropdb','--force','-U','uam_test',isolated]); }
 }
 console.log(`ISOLATED_FILES=${tests.length} FAILED_FILES=${failures}`);process.exitCode=failures?1:0;
} catch(e){console.error(e.message);process.exitCode=1;}
finally{if(created){const label=run('docker',['inspect','--format','{{ index .Config.Labels "uam.purpose" }}',name]);if(label!=='isolated-tests')throw new Error('Se conserva contenedor: etiqueta inesperada.');run('docker',['rm','--force','--volumes',name]);}}
