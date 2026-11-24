#!/usr/bin/env node
'use strict';
// No carga .env. El operador proporciona las variables desde su almacén de secretos.
const fs=require('node:fs/promises');const fss=require('node:fs');const path=require('node:path');const {spawn}=require('node:child_process');const {Client}=require('pg');const store=require('./backup-storage');
function options(argv){const parsed={};for(let i=0;i<argv.length;i++){const flag=argv[i];if(['--confirm-maintenance','--offline-test'].includes(flag))parsed[flag.slice(2)]=true;else if(['--mode','--directory','--compose-file','--env-file','--api-service','--expected-manifest-sha256'].includes(flag)){if(!argv[i+1]||argv[i+1].startsWith('--'))throw Error('MISSING_ARGUMENT');parsed[flag.slice(2)]=argv[++i];}else throw Error('UNKNOWN_ARGUMENT');}return parsed;}
async function command(binary,args,{input,output,env=process.env,capture=false}={}){return new Promise((resolve,reject)=>{const child=spawn(binary,args,{env,windowsHide:true,stdio:[input??'ignore',output??(capture?'pipe':'ignore'),'pipe']});let data='';if(capture)child.stdout.on('data',value=>{data+=value.toString();});child.stderr.on('data',()=>{});child.once('error',()=>reject(Error('TOOL_UNAVAILABLE')));child.once('exit',code=>code===0?resolve(data):reject(Error(`TOOL_FAILED:${path.basename(binary)}:${code}`)));});}
function pgEnvironment(url){const parsed=new URL(url);if(!['postgres:','postgresql:'].includes(parsed.protocol))throw Error('INVALID_DATABASE_URL');const database=decodeURIComponent(parsed.pathname.slice(1));if(!database)throw Error('DATABASE_REQUIRED');return {parsed,database,env:{...process.env,PGHOST:parsed.hostname,PGPORT:parsed.port||'5432',PGDATABASE:database,PGUSER:decodeURIComponent(parsed.username),PGPASSWORD:decodeURIComponent(parsed.password),...(parsed.searchParams.get('sslmode')?{PGSSLMODE:parsed.searchParams.get('sslmode')}:{})}};}
async function pgTool(tool,configuration,{input,output}={}){
 const container=process.env.UAM_TEST_PG_CONTAINER;
 let args=tool==='pg_dump'?['--format=custom','--schema=public','--no-owner','--no-acl']:['--dbname',configuration.database,'--no-owner','--no-acl','--exit-on-error','--clean','--if-exists'];
 if(container){
  if(process.env.RUN_DATABASE_TESTS!=='1'||!/^uam_test_[A-Za-z0-9_]+$/.test(configuration.database)||!/^uam-test-[A-Za-z0-9_-]+$/.test(container))throw Error('TEST_DATABASE_GUARD');
  // El adaptador Docker se reserva a contenedores de pruebas expresamente nombrados.
  const list=JSON.parse(await command('docker',['inspect',container],{capture:true}));if(list[0]?.Config?.Env?.includes('POSTGRES_USER=uam_test')!==true)throw Error('TEST_CONTAINER_GUARD');
  const env={...configuration.env,PGHOST:'127.0.0.1',PGPORT:'5432'};
  await command('docker',['exec','-i','-e','PGHOST','-e','PGPORT','-e','PGDATABASE','-e','PGUSER','-e','PGPASSWORD',container,tool,...args],{input,output,env});
 }else await command(tool,args,{input,output,env:configuration.env});
}
const quoteIdentifier=value=>'"'+value.replace(/"/g,'""')+'"';
async function rowCounts(db){const result=await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");const counts={};for(const {tablename} of result.rows){counts[tablename]=Number((await db.query(`SELECT count(*) AS count FROM public.${quoteIdentifier(tablename)}`)).rows[0].count);}return counts;}
async function assertEmptyDatabase(db){const result=await db.query("SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' UNION ALL SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' UNION ALL SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' LIMIT 1");if(result.rowCount)throw Error('DATABASE_DESTINATION_NOT_EMPTY');}
// --clean sólo recrea el esquema public inicialmente vacío; la guarda rechaza tablas, vistas, secuencias, tipos y funciones existentes.
async function validateReferences(db){
 const missing=(await db.query('SELECT count(*) AS count FROM "Application" a LEFT JOIN "CvDocument" c ON c.id=a."cvDocumentId" LEFT JOIN "JobVersion" v ON v.id=a."jobVersionId" WHERE c.id IS NULL OR v.id IS NULL')).rows[0];
 if(Number(missing.count))throw Error('RESTORED_APPLICATION_REFERENCE_MISSING');
}
async function maintenance(opts,fn){
 if(opts['offline-test']){const db=pgEnvironment(process.env.DATABASE_URL);if(process.env.RUN_DATABASE_TESTS!=='1'||!/^uam_test_[A-Za-z0-9_]+$/.test(db.database))throw Error('TEST_DATABASE_GUARD');return fn();}
 if(!opts['confirm-maintenance']||!opts['compose-file'])throw Error('MAINTENANCE_AND_COMPOSE_REQUIRED');
 const composeFile=path.resolve(opts['compose-file']);const args=['compose','--file',composeFile];if(opts['env-file'])args.push('--env-file',path.resolve(opts['env-file']));
 const services=[opts['api-service']||'backend','worker'];if(!['backend','api'].includes(services[0]))throw Error('INVALID_API_SERVICE');
 const running=(await command('docker',[...args,'ps','--status','running','--services'],{capture:true})).trim().split(/\r?\n/).filter(value=>services.includes(value));
 // Sólo se reinician servicios que estaban activos al comenzar.
 await command('docker',[...args,'stop',...services]);
 let completed=false;try{const result=await fn();completed=true;return result;}finally{if(running.length&&(completed||opts.mode==='backup'))await command('docker',[...args,'start',...running]);}
}
async function backup(opts){
 const directory=path.resolve(opts.directory);await store.assertEmptyDirectory(directory);await fs.mkdir(directory,{recursive:true,mode:0o700});
 const configuration=pgEnvironment(process.env.DATABASE_URL);const db=new Client({connectionString:process.env.DATABASE_URL});await db.connect();
 try{
  const counts=await rowCounts(db);const dump=path.join(directory,'database.dump');const handle=await fs.open(dump,'wx',0o600);try{await pgTool('pg_dump',configuration,{output:handle.fd});}finally{await handle.close();}
  const rosters=await store.copyTree(requiredDirectory('INSTITUTIONAL_ROSTER_DIR'),path.join(directory,'rosters'));
  const driver=process.env.CV_STORAGE_DRIVER||'local';if(!['local','supabase'].includes(driver))throw Error('INVALID_STORAGE_DRIVER');
  const objects=driver==='supabase'?await store.backupObjects(process.env,path.join(directory,'objects')):await store.copyTree(requiredDirectory('CV_LOCAL_DIR'),path.join(directory,'objects'));
  const rosterRows=await db.query('SELECT id,sha256,"storageKey" FROM "InstitutionalRosterVersion"');
  for(const row of rosterRows.rows){const key=path.basename(row.storageKey);const file=rosters.find(item=>item.path===key);if(!file||file.sha256!==row.sha256)throw Error('SOURCE_ROSTER_INTEGRITY_FAILED');}
  const cvs=await db.query('SELECT "storageKey",sha256,"byteSize" FROM "CvDocument"');
  for(const cv of cvs.rows){const key=cv.storageKey.replace(/^(local_cv:|supabase_cv:)/,'');const file=objects.find(item=>item.path===key);if(!file||file.sha256!==cv.sha256||file.byteSize!==cv.byteSize)throw Error('SOURCE_CV_INTEGRITY_FAILED');}
  const bytes=await fs.readFile(dump);const manifest={schemaVersion:1,createdAt:new Date().toISOString(),driver,counts,rosterVersions:rosterRows.rowCount,cvDocuments:cvs.rowCount,database:{path:'database.dump',sha256:store.hash(bytes),byteSize:bytes.length},rosters,objects};
  // El manifiesto sólo se publica después de comprobar todos los componentes.
  await fs.writeFile(path.join(directory,'manifest.json'),JSON.stringify(manifest,null,2),{flag:'wx',mode:0o600});
  return {mode:'backup',tables:Object.keys(counts).length,rosterVersions:manifest.rosterVersions,cvDocuments:manifest.cvDocuments,manifestSha256:store.hash(Buffer.from(JSON.stringify(manifest,null,2))),verified:true};
 }finally{await db.end();}
}
function requiredDirectory(name){if(!process.env[name])throw Error(`${name}_REQUIRED`);return path.resolve(process.env[name]);}
async function restore(opts){
 const directory=path.resolve(opts.directory);const rawManifest=await fs.readFile(path.join(directory,'manifest.json'));if(opts['expected-manifest-sha256']&&store.hash(rawManifest)!==opts['expected-manifest-sha256'])throw Error('MANIFEST_HASH_MISMATCH');const manifest=JSON.parse(rawManifest);if(manifest.schemaVersion!==1||manifest.database?.path!=='database.dump')throw Error('MANIFEST_VERSION_UNSUPPORTED');
 await store.verifyFiles(directory,[manifest.database]);await store.verifyFiles(path.join(directory,'rosters'),manifest.rosters,{exact:true});await store.verifyFiles(path.join(directory,'objects'),manifest.objects,{exact:true});
 const configuration=pgEnvironment(process.env.DATABASE_URL);const db=new Client({connectionString:process.env.DATABASE_URL});await db.connect();
 try{
  await assertEmptyDatabase(db);const rosterTarget=requiredDirectory('INSTITUTIONAL_ROSTER_DIR');await store.assertEmptyDirectory(rosterTarget);
  const driver=process.env.CV_STORAGE_DRIVER||'local';if(driver!==manifest.driver)throw Error('STORAGE_DRIVER_MISMATCH');
  if(driver==='local')await store.assertEmptyDirectory(requiredDirectory('CV_LOCAL_DIR'));
  await store.copyTree(path.join(directory,'rosters'),rosterTarget);
  if(driver==='supabase')await store.restoreObjects(process.env,path.join(directory,'objects'),manifest.objects);else await store.copyTree(path.join(directory,'objects'),requiredDirectory('CV_LOCAL_DIR'));
  const handle=await fs.open(path.join(directory,'database.dump'),'r');try{await pgTool('pg_restore',configuration,{input:handle.fd});}finally{await handle.close();}
  const counts=await rowCounts(db);if(JSON.stringify(counts)!==JSON.stringify(manifest.counts))throw Error('RESTORED_ROW_COUNTS_MISMATCH');await validateReferences(db);
  await store.verifyFiles(rosterTarget,manifest.rosters);if(driver==='local')await store.verifyFiles(requiredDirectory('CV_LOCAL_DIR'),manifest.objects);
  const report={mode:'restore',completedAt:new Date().toISOString(),tables:Object.keys(counts).length,cvDocuments:manifest.cvDocuments,rosterVersions:manifest.rosterVersions,verified:true};
  await fs.writeFile(path.join(directory,`restore-${Date.now()}.json`),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});return report;
 }finally{await db.end();}
}
async function main(){const opts=options(process.argv.slice(2));if(!['backup','restore'].includes(opts.mode)||!opts.directory||!process.env.DATABASE_URL)throw Error('USAGE: --mode backup|restore --directory PATH --compose-file FILE --confirm-maintenance');if(opts.mode==='restore'&&!opts['offline-test']&&!/^[a-f0-9]{64}$/.test(opts['expected-manifest-sha256']||''))throw Error('TRUSTED_MANIFEST_SHA256_REQUIRED');const result=await maintenance(opts,()=>opts.mode==='backup'?backup(opts):restore(opts));console.log(JSON.stringify(result));}
if(require.main===module)main().catch(error=>{console.error(String(error.message||'OPERATION_FAILED').replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[REDACTED]'));process.exitCode=1;});
module.exports={backup,restore,rowCounts,pgEnvironment,options};
