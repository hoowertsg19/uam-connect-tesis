"use strict";
// Sólo para el Compose sintético: nunca lee .env ni acepta otro host/base/rol.
const { Client } = require('pg');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
function target(env, mode) {
  const url = new URL(env.DATABASE_URL);
  const role = mode === 'bootstrap' ? 'postgres' : 'uam_migrator';
  if (!['bootstrap','migrate'].includes(mode) || env.STAGING_SYNTHETIC_ONLY !== 'true' ||
      url.protocol !== 'postgresql:' || url.hostname !== 'db' || url.port !== '5432' ||
      url.pathname !== '/uam_staging' || url.username !== role || url.search ||
      !/^[a-f0-9]{64}$/.test(url.password)) throw Error('STAGING_DATABASE_GUARD');
  if (mode === 'bootstrap' && (![env.STAGING_RUNTIME_PASSWORD,env.STAGING_MIGRATOR_PASSWORD].every(x=>/^[a-f0-9]{64}$/.test(x || '')) || new Set([url.password,env.STAGING_RUNTIME_PASSWORD,env.STAGING_MIGRATOR_PASSWORD]).size !== 3)) throw Error('STAGING_SECRET_GUARD');
  return url;
}
async function main(mode, env = process.env) {
  const url=target(env,mode);
  if (mode==='migrate') {
    const result=spawnSync(process.execPath,[path.resolve(__dirname,'../node_modules/prisma/build/index.js'),'migrate','deploy'],{env,stdio:'pipe'});
    if(result.error || result.status!==0) throw Error('STAGING_MIGRATIONS_FAILED');
  }
  const db=new Client({connectionString:url.href});await db.connect();
  try {
    if(mode==='bootstrap') {
      for(const [role,password] of [['uam_migrator',env.STAGING_MIGRATOR_PASSWORD],['uam_runtime',env.STAGING_RUNTIME_PASSWORD]]) {
        const exists=await db.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[role]);
        if(!exists.rowCount) await db.query(`CREATE ROLE ${role} LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
        // Las contraseñas se limitan a hex, los roles son constantes; nunca se registran SQL/valores.
        const candidate=new URL(url);candidate.username=role;candidate.password=password;
        const check=new Client({connectionString:candidate.href});try{await check.connect();}finally{await check.end();}
      }
      await db.query('REVOKE ALL ON DATABASE uam_staging FROM PUBLIC');
      await db.query('GRANT CONNECT ON DATABASE uam_staging TO uam_migrator, uam_runtime');
      await db.query('ALTER SCHEMA public OWNER TO uam_migrator');
      await db.query('REVOKE ALL ON SCHEMA public FROM PUBLIC');
      await db.query('GRANT USAGE ON SCHEMA public TO uam_runtime');
      await db.query('ALTER DEFAULT PRIVILEGES FOR ROLE uam_migrator IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO uam_runtime');
      await db.query('ALTER DEFAULT PRIVILEGES FOR ROLE uam_migrator IN SCHEMA public GRANT USAGE,SELECT ON SEQUENCES TO uam_runtime');
    } else {
      await db.query('REVOKE ALL ON TABLE public._prisma_migrations FROM uam_runtime');
    }
  } finally {await db.end();}
}
if(require.main===module)main(process.argv[2]).then(()=>console.log('STAGING_DATABASE_READY')).catch(()=>{console.error('STAGING_DATABASE_PREPARATION_FAILED');process.exitCode=1;});
module.exports={target};
