"use strict";
// Crea sólo configuración ficticia. Valida el Compose resuelto sin imprimir secretos.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
function childEnv() {
  const allow=/^(PATH|SYSTEMROOT|COMSPEC|PATHEXT|WINDIR|TEMP|TMP|USERPROFILE|HOME|APPDATA|LOCALAPPDATA|PROGRAMFILES|PROGRAMDATA)$/i;
  return Object.fromEntries(Object.entries(process.env).filter(([key])=>allow.test(key)));
}
function docker(args,input) {return execFileSync('docker',args,{cwd:root,env:childEnv(),encoding:'utf8',input,stdio:[input===undefined?'ignore':'pipe','pipe','pipe'],maxBuffer:8*1024*1024});}
function localDocker() {
  const endpoint=docker(['context','inspect','--format','{{.Endpoints.docker.Host}}']).trim();
  if(!/^(?:npipe|unix):\/\//.test(endpoint)) throw Error('LOCAL_DOCKER_REQUIRED');
}
function generate(filename,registration=false) {
  const dest=path.resolve(filename);
  const relative=path.relative(root,dest);
  if(relative!== '..' && !relative.startsWith('..'+path.sep) && !path.isAbsolute(relative)) {
    try{execFileSync('git',['check-ignore','--quiet','--',dest],{cwd:root,stdio:'ignore'});}catch{throw Error('CONFIGURATION_MUST_BE_OUTSIDE_GIT_OR_IGNORED');}
  }
  const keys=['POSTGRES_PASSWORD','RUNTIME_PASSWORD','MIGRATOR_PASSWORD','JWT_SECRET','OTP_SECRET'];
  const content=keys.map(key=>'STAGING_'+key+'='+crypto.randomBytes(32).toString('hex')).join('\n')+'\nSTAGING_REGISTRATION_ENABLED='+registration+'\n';
  fs.writeFileSync(dest,content,{flag:'wx',mode:0o600});
}
function validate(model) {
  const checks=[],add=(code,ok)=>checks.push({code,ok:!!ok});
  const services=model.services||{},expected=['db','bootstrap','migrate','backend','worker','web-admin','mailpit','caddy'];
  add('SERVICES_EXPECTED',Object.keys(services).sort().join()===expected.sort().join());
  add('PRIVATE_NETWORKS_AND_INGRESS',Object.keys(model.networks||{}).sort().join()==='data,edge,ingress,mail' && ['data','edge','mail'].every(k=>model.networks[k]?.internal===true&&!model.networks[k].external) && !model.networks.ingress.internal && !model.networks.ingress.external);
  add('VOLUMES_PRIVATE',Object.entries(model.volumes||{}).every(([name,v])=>!v.external&&v.name===model.name+'_'+name));
  add('NO_PRIVILEGED_OR_HOST_NETWORK',Object.values(services).every(s=>!s.privileged&&!s.network_mode&&!s.pid&&!s.cap_add));
  const ports=Object.entries(services).flatMap(([name,s])=>(s.ports||[]).map(p=>({name,...p})));
  const httpsPort=String(ports[0]?.published);
  add('PORTS_LOOPBACK_ONLY',ports.length===1&&ports.every(p=>p.host_ip==='127.0.0.1'&&p.name==='caddy'&&['8443','18443'].includes(httpsPort)&&p.target===8443));
  const members=(name)=>Object.keys(services[name]?.networks||{}).sort().join();
  add('NETWORK_SEGMENTATION',members('db')==='data'&&members('bootstrap')==='data'&&members('migrate')==='data'&&members('worker')==='data,mail'&&members('backend')==='data,edge,mail'&&members('web-admin')==='edge'&&members('caddy')==='edge,ingress,mail'&&members('mailpit')==='mail');
  const mounts=Object.entries(services).flatMap(([name,s])=>(s.volumes||[]).map(v=>({name,...v})));
  add('BIND_ALLOWLIST',mounts.filter(v=>v.type==='bind').every(v=>v.name==='caddy'&&v.target==='/etc/caddy/Caddyfile'&&v.read_only===true&&path.resolve(v.source)===path.join(root,'infra/Caddyfile.staging')));
  add('CV_NOT_MOUNTED_IN_FRONTENDS',mounts.filter(v=>v.source==='staging_cvs'||v.target==='/data/cvs').every(v=>['backend','worker'].includes(v.name)) && ['backend','worker'].every(name=>mounts.some(v=>v.name===name&&v.source==='staging_cvs'&&v.target==='/data/cvs')));
  const runtime=services.backend?.environment||{},worker=services.worker?.environment||{};
  add('STAGING_ORIGIN_MATCHES_BIND', [runtime,worker].every(env => (env.STAGING_HTTPS_PORT ?? '8443') === httpsPort && env.CORS_ORIGIN === `https://localhost:${httpsPort}` && env.FRONTEND_URL === env.CORS_ORIGIN));
  const {evaluatePilotConfiguration}=require('./pilot-preflight.cjs');
  // qpdf se acredita por separado en la imagen, no en este control estático.
  for(const [name,env] of [['API',runtime],['WORKER',worker]]) {
    const result=evaluatePilotConfiguration(env,{profile:'staging',pdfValidatorAvailable:true});
    add(name+'_CONFIGURATION',result.checks.filter(c=>c.code!=='PRIVACY_READY').every(c=>c.ok));
  }
  add('WORKER_MATCHES_API',['DATABASE_URL','JWT_SECRET','OTP_SECRET','PUSH_ENABLED','MAIL_MODE'].every(k=>runtime[k]===worker[k]));
  add('NO_DB_CREDENTIALS_IN_WEB',!Object.keys(services['web-admin']?.environment||{}).some(k=>/SECRET|PASSWORD|DATABASE|TOKEN|KEY/.test(k)));
  add('WEB_API_PRIVATE_ORIGIN',services['web-admin']?.build?.args?.NEXT_PUBLIC_API_URL===`https://localhost:${httpsPort}/api`);
  for(const mode of ['bootstrap','migrate']) {
    let guarded=false;try{require('./staging-database.cjs').target(services[mode]?.environment||{},mode);guarded=true;}catch{}
    add(mode.toUpperCase()+'_TARGET_GUARD',guarded);
  }
  add('DB_ROLES_SEPARATE',String(runtime.DATABASE_URL).startsWith('postgresql://uam_runtime:')&&String(services.migrate?.environment?.DATABASE_URL).startsWith('postgresql://uam_migrator:')&&String(services.bootstrap?.environment?.DATABASE_URL).startsWith('postgresql://postgres:'));
  let independent=false;try{const values=[new URL(services.bootstrap.environment.DATABASE_URL).password,new URL(services.migrate.environment.DATABASE_URL).password,new URL(runtime.DATABASE_URL).password,runtime.JWT_SECRET,runtime.OTP_SECRET];independent=values.every(v=>/^[a-f0-9]{64}$/.test(v||''))&&new Set(values).size===5;}catch{}
  add('ALL_STAGING_SECRETS_INDEPENDENT',independent);
  add('SINGLE_API_REPLICA',services.backend?.deploy?.replicas===1);
  add('MIGRATION_GATE',services.backend?.depends_on?.migrate?.condition==='service_completed_successfully'&&services.worker?.depends_on?.migrate?.condition==='service_completed_successfully');
  add('NO_WEB_FLUTTER_MOUNT',!mounts.some(v=>String(v.source).includes('app_movil')||String(v.target).includes('flutter')));
  return {scope:'LOCAL_SYNTHETIC_ONLY',configurationReady:checks.every(c=>c.ok),checks,registrationEnabled:runtime.PRIVACY_POLICY_APPROVED==='true',runtimeChecksRequired:['qpdf','TLS_CA','healthchecks','PostgreSQL grants','private CV','mail sink','authorization','backup/restore','Android physical']};
}
function model(envfile,project) {
  localDocker();if(!/^uam-staging(?:-[a-z0-9-]+)?$/.test(project)) throw Error('STAGING_PROJECT_REQUIRED');
  return JSON.parse(docker(['compose','--env-file',path.resolve(envfile),'-p',project,'-f','docker-compose.staging.yml','config','--format','json']));
}
if(require.main===module) {
  try {
    if(process.argv[2]==='init') {generate(process.argv[3],process.argv.includes('--synthetic-registration'));console.log('SYNTHETIC_CONFIGURATION_CREATED');}
    else if(process.argv[2]==='check') {const result=validate(model(process.argv[3],process.argv[4]||'uam-staging'));console.log(JSON.stringify(result,null,2));if(!result.configurationReady)process.exitCode=2;}
    else throw Error('USAGE');
  } catch {console.error('STAGING_CONFIG_FAILED: revisa argumentos, Docker local y archivo privado; no se imprimieron valores.');process.exitCode=1;}
}
module.exports={generate,validate,model,docker,childEnv};
