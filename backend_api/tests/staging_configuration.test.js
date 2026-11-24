"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {generate,model,validate}=require('../scripts/staging-config.cjs');
const {target}=require('../scripts/staging-database.cjs');
const {evaluatePilotConfiguration}=require('../scripts/pilot-preflight.cjs');
test('generador sintetico exclusivo no sobreescribe y guarda secretos independientes sin publicarlos',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uam-staging-config-')),file=path.join(dir,'staging.env');
 try{generate(file);const rows=fs.readFileSync(file,'utf8').trim().split('\n'),values=rows.slice(0,5).map(v=>v.split('=')[1]);assert(values.every(v=>/^[a-f0-9]{64}$/.test(v)));assert.equal(new Set(values).size,5);assert(rows.includes('STAGING_REGISTRATION_ENABLED=false'));assert.throws(()=>generate(file));assert.throws(()=>generate(path.resolve(__dirname,'tracked-staging.env.txt')));}finally{fs.rmSync(file,{force:true});fs.rmdirSync(dir);}
});
test('guarda DB rechaza destinos externos, rol incorrecto y secretos compartidos antes de conectar',()=>{
 const env={STAGING_SYNTHETIC_ONLY:'true',DATABASE_URL:'postgresql://postgres:'+ 'a'.repeat(64)+'@db:5432/uam_staging',STAGING_RUNTIME_PASSWORD:'b'.repeat(64),STAGING_MIGRATOR_PASSWORD:'c'.repeat(64)};
 assert.doesNotThrow(()=>target(env,'bootstrap'));
 for(const patch of [{STAGING_SYNTHETIC_ONLY:'false'},{DATABASE_URL:env.DATABASE_URL.replace('@db:', '@external.invalid:')},{DATABASE_URL:env.DATABASE_URL.replace('/uam_staging','/other')},{STAGING_RUNTIME_PASSWORD:'a'.repeat(64)}])assert.throws(()=>target({...env,...patch},'bootstrap'));
 assert.throws(()=>target(env,'unknown'));assert.throws(()=>target(env,'migrate'));
});
test('preflight staging no relaja piloto y conserva rechazo qpdf, permisos externos y push',()=>{
 const env={...require('../scripts/test-privacy-env.cjs'),NODE_ENV:'production',STAGING_SYNTHETIC_ONLY:'true',JWT_SECRET:'a'.repeat(64),OTP_SECRET:'b'.repeat(64),DATABASE_URL:'postgresql://uam_runtime:synthetic@db:5432/uam_staging',CORS_ORIGIN:'https://localhost:8443',FRONTEND_URL:'https://localhost:8443',CV_STORAGE_DRIVER:'local',CV_LOCAL_DIR:'/data/cvs',INSTITUTIONAL_ROSTER_DIR:'/data/rosters',PDF_VALIDATION_MODE:'qpdf',MAIL_MODE:'local',SMTP_HOST:'mailpit',SMTP_PORT:'1025',MAIL_FROM:'staging@example.invalid',PUSH_ENABLED:'false',AI_MATCH_ENABLED:'false',AI_EXTERNAL_ENABLED:'false'};
 const options={profile:'staging',pdfValidatorAvailable:true};assert.equal(evaluatePilotConfiguration(env,options).configurationReady,true);assert.equal(evaluatePilotConfiguration(env,{pdfValidatorAvailable:true}).configurationReady,false);
 const candidate={...env,STAGING_HTTPS_PORT:'18443',CORS_ORIGIN:'https://localhost:18443',FRONTEND_URL:'https://localhost:18443'};
 assert.equal(evaluatePilotConfiguration(candidate,options).configurationReady,true);
 assert.equal(evaluatePilotConfiguration(candidate,{pdfValidatorAvailable:true}).configurationReady,false);
 assert.equal(evaluatePilotConfiguration({...candidate,STAGING_HTTPS_PORT:'8443'},options).configurationReady,false);
 for(const patch of [{CORS_ORIGIN:'https://public.example.edu.ni'},{DATABASE_URL:env.DATABASE_URL.replace('@db:', '@other:')},{PUSH_ENABLED:'true'},{SMTP_HOST:'smtp.example.invalid'},{CV_LOCAL_DIR:'/public'},{SUPABASE_SERVICE_ROLE_KEY:'synthetic-only-provider'},{PRIVACY_POLICY_APPROVED:'false'}])assert.equal(evaluatePilotConfiguration({...env,...patch},options).configurationReady,false);
 assert.equal(evaluatePilotConfiguration(env,{profile:'staging'}).configurationReady,false);
});
// Docker config sólo se ejecuta con opt-in; no crea contenedores/redes/volúmenes.
test('Compose staging resuelto rechaza puertos públicos, CV frontend, redes externas y canales no aprobados',{skip:process.env.RUN_STAGING_CONFIG_TESTS!=='1'},()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uam-staging-compose-')),file=path.join(dir,'synthetic.env');
 try{generate(file);const config=model(file,'uam-staging-config-test');assert.equal(validate(config).configurationReady,true);
 const mutations=[c=>c.services.caddy.ports[0].host_ip='0.0.0.0',c=>c.networks.data.internal=false,c=>c.volumes.staging_cvs.name='foreign-project-cvs',c=>c.services.backend.environment.PUSH_ENABLED='true',c=>c.services.worker.environment.JWT_SECRET='other-key',c=>c.services['web-admin'].volumes=[{type:'volume',source:'staging_cvs',target:'/data/cvs'}],c=>c.services.db.ports=[{host_ip:'127.0.0.1',published:'5433',target:5432}],c=>c.services.backend.deploy.replicas=2,c=>{c.services.backend.environment.JWT_SECRET=c.services.backend.environment.DATABASE_URL.split(':')[2].split('@')[0];},c=>c.services.backend.volumes.push({type:'bind',source:'/var/run/docker.sock',target:'/var/run/docker.sock'})];
 for(const mutate of mutations){const copy=structuredClone(config);mutate(copy);assert.equal(validate(copy).configurationReady,false);}
 fs.appendFileSync(file,'STAGING_HTTPS_PORT=18443\n');
 const candidate=model(file,'uam-staging-config-test');assert.equal(validate(candidate).configurationReady,true);
 candidate.services['web-admin'].build.args.NEXT_PUBLIC_API_URL='https://localhost:8443/api';
 assert.equal(validate(candidate).configurationReady,false);
 assert(!JSON.stringify(validate(config)).includes(config.services.backend.environment.JWT_SECRET));
 }finally{fs.rmSync(file,{force:true});fs.rmdirSync(dir);}
});

test('captura SMTP usa coincidencias de busqueda y no total global de Mailpit',()=>{
 const {mailboxCapture}=require('../scripts/staging-verify.cjs');
 assert.deepEqual(mailboxCapture({total:100,messages_count:1,messages:[{Subject:'STAGING-fixture'}]},'STAGING-fixture'),{totalMailbox:100,matches:1,listedMatches:1});
 assert.equal(mailboxCapture({total:1,messages_count:0,messages:[]},'STAGING-fixture').matches,0);
 assert.equal(mailboxCapture({total:2,messages_count:2,messages:[{Subject:'STAGING-fixture'},{Subject:'STAGING-fixture'}]},'STAGING-fixture').listedMatches,2);
});
