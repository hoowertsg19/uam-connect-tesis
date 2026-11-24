'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const hash=buffer=>crypto.createHash('sha256').update(buffer).digest('hex');
function safeRelative(value){
 if(typeof value!=='string'||!value||value.includes('\\')||value.includes('\0')||path.posix.isAbsolute(value)||value.split('/').some(x=>!x||x==='.'||x==='..')||/^[A-Za-z]:/.test(value)) throw Error('UNSAFE_PATH');
 return value;
}
async function assertEmptyDirectory(directory){
 try{const stat=await fs.lstat(directory);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('UNSAFE_DESTINATION');if((await fs.readdir(directory)).length)throw Error('DESTINATION_NOT_EMPTY');}
 catch(error){if(error.code!=='ENOENT')throw error;}
}
async function copyTree(source,target){
 const root=await fs.lstat(source);if(!root.isDirectory()||root.isSymbolicLink())throw Error('SYMLINK_FORBIDDEN');
 await assertEmptyDirectory(target);await fs.mkdir(target,{recursive:true,mode:0o700});const files=[];
 async function walk(relative=''){
  for(const name of (await fs.readdir(path.join(source,relative))).sort()){
   const key=safeRelative(relative?`${relative}/${name}`:name);const item=await fs.lstat(path.join(source,key));
   if(item.isSymbolicLink())throw Error('SYMLINK_FORBIDDEN');
   if(item.isDirectory()){await fs.mkdir(path.join(target,key),{mode:0o700});await walk(key);}
   else if(item.isFile()){const bytes=await fs.readFile(path.join(source,key));await fs.writeFile(path.join(target,key),bytes,{flag:'wx',mode:0o600});files.push({path:key,byteSize:bytes.length,sha256:hash(bytes)});}
   else throw Error('SPECIAL_FILE_FORBIDDEN');
  }
 }
 await walk();return files;
}
async function verifyFiles(directory,files,{exact=false}={}){
 if(!Array.isArray(files))throw Error('INVALID_FILE_INVENTORY');const seen=new Set();
 for(const file of files){const key=safeRelative(file.path);if(seen.has(key))throw Error('DUPLICATE_PATH');seen.add(key);const resolved=path.join(directory,key);let current=directory;for(const piece of key.split('/')){current=path.join(current,piece);if((await fs.lstat(current)).isSymbolicLink())throw Error('SYMLINK_FORBIDDEN');}const data=await fs.readFile(resolved);if(data.length!==file.byteSize||hash(data)!==file.sha256)throw Error(`HASH_MISMATCH:${key}`);}
 if(exact){const found=[];async function walk(relative=''){for(const name of await fs.readdir(path.join(directory,relative))){const key=safeRelative(relative?`${relative}/${name}`:name);const stat=await fs.lstat(path.join(directory,key));if(stat.isSymbolicLink())throw Error('SYMLINK_FORBIDDEN');if(stat.isDirectory())await walk(key);else if(stat.isFile())found.push(key);else throw Error('SPECIAL_FILE_FORBIDDEN');}}await walk();if(found.length!==seen.size||found.some(key=>!seen.has(key)))throw Error('UNLISTED_BACKUP_FILE');}
 return true;
}
async function requirePrivateBucket(env){
 if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)throw Error('SUPABASE_CONFIGURATION_REQUIRED');
 const url=new URL(env.SUPABASE_URL);if(url.protocol!=='https:')throw Error('SUPABASE_HTTPS_REQUIRED');
 const bucket=env.SUPABASE_CV_BUCKET||'private-cvs';
 const result=await fetch(`${url.origin}/storage/v1/bucket/${encodeURIComponent(bucket)}`,{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`},signal:AbortSignal.timeout(30000)});
 if(!result.ok)throw Error('BUCKET_LOOKUP_FAILED');const info=await result.json();if(info.public!==false)throw Error('PUBLIC_BUCKET_FORBIDDEN');return {base:url.origin,bucket,headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`}};
}
async function listObjects(config,prefix=''){
 const objects=[];let offset=0;
 for(;;){const response=await fetch(`${config.base}/storage/v1/object/list/${encodeURIComponent(config.bucket)}`,{method:'POST',headers:{...config.headers,'Content-Type':'application/json'},body:JSON.stringify({prefix,limit:100,offset,sortBy:{column:'name',order:'asc'}}),signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('OBJECT_LIST_FAILED');const page=await response.json();if(!Array.isArray(page))throw Error('INVALID_OBJECT_LIST');
  for(const item of page){const key=safeRelative(prefix?`${prefix}/${item.name}`:item.name);if(item.id===null)objects.push(...await listObjects(config,key));else objects.push(key);}
  if(page.length<100)break;offset+=100;
 }
 return objects;
}
const objectPath=key=>key.split('/').map(encodeURIComponent).join('/');
async function backupObjects(env,directory){
 const config=await requirePrivateBucket(env);const keys=await listObjects(config);await fs.mkdir(directory,{mode:0o700,recursive:true});const files=[];
 for(const key of keys){const response=await fetch(`${config.base}/storage/v1/object/${encodeURIComponent(config.bucket)}/${objectPath(key)}`,{headers:config.headers,signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('OBJECT_DOWNLOAD_FAILED');const bytes=Buffer.from(await response.arrayBuffer());await fs.mkdir(path.dirname(path.join(directory,key)),{recursive:true,mode:0o700});await fs.writeFile(path.join(directory,key),bytes,{flag:'wx',mode:0o600});files.push({path:key,sha256:hash(bytes),byteSize:bytes.length});}
 return files;
}
async function restoreObjects(env,directory,files){
 await verifyFiles(directory,files);const config=await requirePrivateBucket(env);if((await listObjects(config)).length)throw Error('BUCKET_DESTINATION_NOT_EMPTY');
 for(const item of files){const bytes=await fs.readFile(path.join(directory,safeRelative(item.path)));const response=await fetch(`${config.base}/storage/v1/object/${encodeURIComponent(config.bucket)}/${objectPath(item.path)}`,{method:'POST',headers:{...config.headers,'Content-Type':'application/octet-stream','x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('OBJECT_RESTORE_FAILED');}
 for(const item of files){const response=await fetch(`${config.base}/storage/v1/object/${encodeURIComponent(config.bucket)}/${objectPath(item.path)}`,{headers:config.headers,signal:AbortSignal.timeout(30000)});if(!response.ok||hash(Buffer.from(await response.arrayBuffer()))!==item.sha256)throw Error('RESTORED_OBJECT_HASH_MISMATCH');}
}
module.exports={hash,safeRelative,assertEmptyDirectory,copyTree,verifyFiles,backupObjects,restoreObjects};
