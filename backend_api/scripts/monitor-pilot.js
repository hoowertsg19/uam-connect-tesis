#!/usr/bin/env node
'use strict';
// Ejecutar desde un equipo de monitoreo independiente. Sin autenticación ni secretos.
const fs=require('node:fs/promises');const os=require('node:os');
const sleep=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));
function summarize(header,records,now=Date.now()){
 const elapsed=Math.max(0,Math.min(header.probes,Math.floor((now-Date.parse(header.startedAt))/60000)+1));let S=0,F=0,U=0,excluded=0;
 const byIndex=new Map(records.filter(x=>x.kind==='probe').map(x=>[x.index,x]));
 for(let index=0;index<elapsed;index++){const when=Date.parse(header.startedAt)+index*60000;if((header.maintenance||[]).some(window=>when>=Date.parse(window.start)&&when<Date.parse(window.end))){excluded++;continue;}const result=byIndex.get(index);if(result?.outcome==='S')S++;else if(result?.outcome==='F')F++;else U++;}
 const N=S+F+U;return {version:header.version,startedAt:header.startedAt,endedAt:new Date(now).toISOString(),sourceHost:header.sourceHost,expectedProbesElapsed:elapsed,excludedMaintenance:excluded,N,S,F,U,availabilityLowerBoundPercent:N?100*S/N:null,coveragePercent:N?100*(S+F)/N:null,fullWindowObserved:elapsed===header.probes&&now>=Date.parse(header.startedAt)+header.probes*60000,sevenDaysProtocol:header.probes>=10080&&elapsed===header.probes&&now>=Date.parse(header.startedAt)+header.probes*60000&&U===0,note:U?'Existen intervalos desconocidos: disponibilidad es límite inferior.':null};
}
async function main(){const args={};for(let i=2;i<process.argv.length;i+=2)args[process.argv[i]]=process.argv[i+1];if(args['--summarize']){const lines=(await fs.readFile(args['--summarize'],'utf8')).trim().split(/\r?\n/).map(JSON.parse);console.log(JSON.stringify(summarize(lines[0],lines.slice(1)),null,2));return;}
 const url=new URL(args['--url']);if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw Error('HTTPS_REQUIRED');
 if(!args['--output']||!args['--version'])throw Error('USAGE: --url URL --output NEW.jsonl --version REVISION [--minutes 10080] [--maintenance windows.json]');
 const probes=Number(args['--minutes']||10080);if(!Number.isInteger(probes)||probes<1)throw Error('INVALID_DURATION');const maintenance=args['--maintenance']?JSON.parse(await fs.readFile(args['--maintenance'],'utf8')):[];
 if(!Array.isArray(maintenance)||maintenance.some(window=>!Number.isFinite(Date.parse(window.start))||!Number.isFinite(Date.parse(window.end))||Date.parse(window.end)<=Date.parse(window.start)))throw Error('INVALID_MAINTENANCE_WINDOWS');
 const started=Date.now();const header={kind:'header',schemaVersion:1,url:url.href,version:args['--version'],sourceHost:os.hostname(),startedAt:new Date(started).toISOString(),probes,intervalSeconds:60,timeoutSeconds:10,maintenance};
 await fs.writeFile(args['--output'],JSON.stringify(header)+'\n',{flag:'wx',mode:0o600});let interrupted=false;process.once('SIGINT',()=>{interrupted=true;});process.once('SIGTERM',()=>{interrupted=true;});const records=[];
 for(let index=0;index<probes&&!interrupted;index++){const wait=started+index*60000-Date.now();if(wait>0)await sleep(Math.min(wait,60000));if(interrupted)break;const scheduled=started+index*60000;
  // Un retraso mayor que el timeout queda desconocido; no sustituye el sondeo perdido.
  if(Date.now()-scheduled>10000)continue;
  const begin=Date.now();let outcome='F',status=null;try{const response=await fetch(url,{signal:AbortSignal.timeout(10000)});status=response.status;const body=await response.json();if(response.ok&&body.success===true)outcome='S';}catch{}
  const record={kind:'probe',index,scheduledAt:new Date(scheduled).toISOString(),checkedAt:new Date(begin).toISOString(),elapsedMs:Date.now()-begin,status,outcome};records.push(record);await fs.appendFile(args['--output'],JSON.stringify(record)+'\n');
 }
 if(!interrupted){const remaining=started+probes*60000-Date.now();if(remaining>0)await sleep(Math.min(remaining,60000));}
 const report=summarize(header,records);await fs.writeFile(args['--output']+'.summary.json',JSON.stringify(report,null,2),{flag:'wx',mode:0o600});console.log(JSON.stringify(report));
}
if(require.main===module)main().catch(()=>{console.error('MONITOR_FAILED');process.exitCode=1;});module.exports={summarize};
