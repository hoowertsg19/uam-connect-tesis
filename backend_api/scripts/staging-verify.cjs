"use strict";
// Verificador acotado al Compose local sintético. Sin login, tokens ni lectura de datos.
const https=require('node:https'),crypto=require('node:crypto');
const {model,validate,docker}=require('./staging-config.cjs');
let phase='CONFIGURATION';
function request(url,ca,{method='GET',headers={}}={}) {
  return new Promise((resolve,reject)=>{
    const req=https.request(url,{ca,family:4,method,headers,timeout:5000},res=>{let body='';res.on('data',c=>{body+=c;if(body.length>1048576)req.destroy(Error('RESPONSE_TOO_LARGE'));});res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));});
    req.on('timeout',()=>req.destroy(Error('TIMEOUT')));req.on('error',reject);req.end();
  });
}
function mailboxCapture(body,subject) {
  return {totalMailbox:body.total,matches:body.messages_count,listedMatches:Array.isArray(body.messages)?body.messages.filter(m=>m.Subject===subject).length:0};
}
async function main(envfile,project='uam-staging',mailSmoke=false) {
  const config=model(envfile,project),report=validate(config);if(!report.configurationReady)throw Error('CONFIGURATION_NOT_READY');
  const httpsPort=String(config.services.caddy.ports[0].published);
  const details={};
  const checks=[...report.checks],add=(code,ok)=>checks.push({code,ok:!!ok}),ids={};
  for(const service of ['db','bootstrap','migrate','backend','worker','web-admin','mailpit','caddy']) {
    phase='SERVICE_'+service;
    const list=docker(['ps','-a','-q','--filter','label=com.docker.compose.project='+project,'--filter','label=com.docker.compose.service='+service]).trim().split(/\s+/).filter(Boolean);
    if(list.length!==1)throw Error('SERVICE_COUNT_MISMATCH');
    const state=JSON.parse(docker(['inspect',list[0]]))[0];ids[service]=list[0];
    add(service.toUpperCase()+'_STATE',['bootstrap','migrate'].includes(service)?state.State.Status==='exited'&&state.State.ExitCode===0:state.State.Running&&state.State.Health?.Status==='healthy');
    add(service.toUpperCase()+'_LIVE_NETWORKS',Object.values(state.NetworkSettings.Networks).every(n=>{const x=JSON.parse(docker(['network','inspect',n.NetworkID]))[0];return x.Labels?.['com.docker.compose.project']===project&&(x.Internal===true||(service==='caddy'&&x.Labels?.['com.docker.compose.network']==='ingress'));}));
    if(service==='caddy')add('CADDY_LOOPBACK_BIND_PRESENT',state.NetworkSettings.Ports?.['8443/tcp']?.length===1&&state.NetworkSettings.Ports['8443/tcp'][0].HostIp==='127.0.0.1'&&state.NetworkSettings.Ports['8443/tcp'][0].HostPort===httpsPort);
    add(service.toUpperCase()+'_LIVE_VOLUMES',(state.Mounts||[]).filter(v=>v.Type==='volume').every(v=>{const row=JSON.parse(docker(['volume','inspect',v.Name]))[0];return row.Labels?.['com.docker.compose.project']===project;}));
    add(service.toUpperCase()+'_LIVE_PORTS',Object.entries(state.NetworkSettings.Ports||{}).every(([target,rows])=>!rows?.length||(service==='caddy'&&target==='8443/tcp'&&rows.length===1&&rows[0].HostIp==='127.0.0.1'&&rows[0].HostPort===httpsPort)));
  }
  const exec=(service,args)=>docker(['exec',ids[service],...args]);
  phase='QPDF';
  add('QPDF_AVAILABLE',/^qpdf version /.test(exec('backend',['qpdf','--version'])));
  phase='DATABASE_GRANTS';
  const grants=JSON.parse(exec('backend',['node','-e',String.raw`const {Client}=require('pg');const d=new Client({connectionString:process.env.DATABASE_URL});(async()=>{await d.connect();const r=await d.query("SELECT current_user AS name,rolsuper,rolcreatedb,rolcreaterole,rolbypassrls,rolreplication,has_schema_privilege(current_user,'public','CREATE') AS ddl,has_database_privilege(current_user,'uam_staging','CREATE') AS dbddl,has_table_privilege(current_user,'public._prisma_migrations','SELECT') AS migrations,has_table_privilege(current_user,'public.\"CvDocument\"','SELECT') AS cvread,pg_has_role(current_user,'uam_migrator','MEMBER') AS migrator FROM pg_roles WHERE rolname=current_user");console.log(JSON.stringify(r.rows[0]));await d.end();})().catch(()=>process.exit(1));`]));
  add('RUNTIME_MINIMAL_DB_ROLE',grants.name==='uam_runtime'&&grants.cvread&&['rolsuper','rolcreatedb','rolcreaterole','rolbypassrls','rolreplication','ddl','dbddl','migrations','migrator'].every(k=>grants[k]===false));
  phase='FILES_AND_WORKER';
  add('CV_DIRECTORY_PRIVATE',exec('backend',['node','-e',"const fs=require('fs');console.log((fs.statSync('/data/cvs').mode&511)===448)"]).trim()==='true');
  add('WORKER_HEARTBEAT',exec('worker',['node','scripts/check-worker-health.js']).trim()==='');
  // Sólo certificado público. La clave privada de la CA no sale del volumen de Caddy.
  phase='PUBLIC_CA';
  const ca=exec('caddy',['cat','/data/caddy/pki/authorities/local/root.crt']);
  phase='HTTPS_REQUESTS';
  const base=`https://localhost:${httpsPort}`;
  add('TLS_LOGIN',(await request(base+'/login',ca)).status===200);
  add('MAILPIT_PRIVATE_UI',(await request(base+'/__mail/',ca)).status===200);
  add('API_READY',(await request(base+'/api/ready',ca)).status===200);
  add('AUTH_REJECTS_ANONYMOUS',(await request(base+'/api/notifications',ca)).status===401);
  add('CV_REJECTS_ANONYMOUS',(await request(base+'/api/profile/student/cv/download',ca)).status===401);
  add('CV_NO_STATIC_PUBLIC_ROUTE',(await request(base+'/uploads/cvs/synthetic.pdf',ca)).status===404);
  add('FLUTTER_WEB_NOT_SERVED',(await request(base+'/app/',ca)).status===404);
  const allowed=await request(base+'/api/health',ca,{method:'OPTIONS',headers:{Origin:base,'Access-Control-Request-Method':'GET'}});
  const denied=await request(base+'/api/health',ca,{method:'OPTIONS',headers:{Origin:'https://other.example.invalid','Access-Control-Request-Method':'GET'}});
  add('CORS_ALLOWED',allowed.headers['access-control-allow-origin']===base);
  add('CORS_DENIED',!denied.headers['access-control-allow-origin']);
  if(mailSmoke) {
    phase='SYNTHETIC_MAIL_SMOKE';
    const key=crypto.randomUUID();
    const code=`if(process.env.STAGING_SYNTHETIC_ONLY!=='true'||process.env.MAIL_MODE!=='local'||process.env.SMTP_HOST!=='mailpit'||process.env.PUSH_ENABLED!=='false')throw Error('GUARD');const db=require('./src/config/prisma');(async()=>{const user=await db.user.create({data:{email:'fixture-${key}@example.invalid',passwordHash:'synthetic-not-a-login-password',role:'STUDENT'}});const result=await db.$transaction(tx=>require('./src/services/notificationOutboxService').enqueueNotification(tx,{eventKey:'STAGING:${key}',userId:user.id,type:'GENERIC',message:'Aviso ficticio de aceptación',sendEmail:true,emailSubject:'STAGING-${key}'}));for(let i=0;i<30;i++){const row=await db.notification.findUnique({where:{id:result.emailRecord.id}});if(row.deliveryStatus==='SENT')break;await new Promise(r=>setTimeout(r,500));}const rows=await db.notification.findMany({where:{userId:user.id},select:{channel:true,deliveryStatus:true}});console.log(JSON.stringify({inApp:rows.filter(r=>r.channel==='IN_APP'&&r.deliveryStatus==='SENT').length,email:rows.filter(r=>r.channel==='EMAIL'&&r.deliveryStatus==='SENT').length,push:await db.pushDelivery.count({where:{notification:{userId:user.id}}})}));await db.$disconnect();})().catch(()=>process.exit(1));`;
    const result=JSON.parse(docker(['exec','-i',ids.backend,'node'],code));
    add('SYNTHETIC_IN_APP_ONCE',result.inApp===1);
    add('WORKER_SMTP_ACCEPTED_ONCE',result.email===1);
    add('PUSH_NOT_ENQUEUED',result.push===0);
    let capture;
    for(let attempt=0;attempt<12;attempt++){const mailbox=await request(base+'/__mail/api/v1/search?query='+encodeURIComponent('subject:STAGING-'+key),ca);capture={status:mailbox.status,...(mailbox.status===200?mailboxCapture(JSON.parse(mailbox.body),'STAGING-'+key):{})};if(capture.matches>0)break;await new Promise(r=>setTimeout(r,250));}
    details.mailCapture=capture;
    add('MAILPIT_CAPTURED_ONCE',capture.status===200&&capture.matches===1&&capture.listedMatches===1);
  }
  return {scope:'LOCAL_SYNTHETIC_ONLY',mailSmoke,details,verifiedAt:new Date().toISOString(),passed:checks.every(c=>c.ok),checks,notCertified:['authorization across authenticated accounts on this stack','CV download on physical Android','mail delivery outside Mailpit','backup representative staging data','production','institutional privacy','iOS','push']};
}
if(require.main===module)main(process.argv[2],process.argv[3],process.argv.includes('--mail-smoke')).then(r=>{console.log(JSON.stringify(r,null,2));if(!r.passed)process.exitCode=2;}).catch(error=>{const code=/^[A-Z0-9_]{1,64}$/.test(error.code||'')?error.code:'CHECK_ERROR';console.error('STAGING_RUNTIME_CHECK_FAILED:'+phase+':'+code+'; no se imprimieron secretos.');process.exitCode=1;});
module.exports={request,mailboxCapture};
