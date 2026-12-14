// All credentials stay on this PC. Native PG tools receive PGPASSWORD via env.
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import {home,pgExe,pgEnv,appDir,safeId,sqlId,run,stamp,sha256,atomicJson,readJson,diskInfo} from './lib.mjs';
function pg(c){return createRequire(path.join(appDir(c),'package.json'))('pg');}
export async function connect(c,db=c.database,admin=false){
 if(!safeId(db))throw Error('Unsafe database name');
 const client=new (pg(c).Client)({host:'127.0.0.1',port:c.pgPort,database:db,user:admin?c.adminUser:c.appUser,password:admin?c.adminPassword:c.appPassword,ssl:false,connectionTimeoutMillis:5000,statement_timeout:300000});
 await client.connect();return client;
}
export async function ensurePostgres(c,log=()=>{}){
 if(!existsSync(path.join(c.pgData,'PG_VERSION')))throw Error('Local cluster is not initialized');
 const version=(await fs.readFile(path.join(c.pgData,'PG_VERSION'),'utf8')).trim();if(version!=='16')throw Error('PostgreSQL 16 cluster required');
 let stat=await run(pgExe(c,'pg_ctl'),['status','-D',c.pgData],{allowFailure:true,timeout:10000});
 if(stat.code!==0){
  log('Starting local PostgreSQL 16');
  await fs.mkdir(path.join(home,'logs'),{recursive:true});
  const startupLog=path.join(home,'logs','postgres-start.log');
  const controllerLog=path.join(home,'logs','pg-ctl-start.log');
  // pg_ctl starts a persistent child. Its inherited Windows handles must
  // be files, not anonymous Node pipes that wait for postgres to exit.
  // Keep the native wait/exit-code check, bounded timeout and SQL probe.
  try{
   await run(pgExe(c,'pg_ctl'),['start','-D',c.pgData,'-l',startupLog,'-w','-t','60'],{timeout:80000,outputFile:controllerLog});
   log('PostgreSQL start command completed');
  }
  catch(e){
   const files=[controllerLog,startupLog];try{for(const name of await fs.readdir(path.join(c.pgData,'log')))if(name.endsWith('.log'))files.push(path.join(c.pgData,'log',name));}catch{}
   for(const file of files){try{log((await fs.readFile(file,'utf8')).slice(-8000));}catch{}}
   throw e;
  }
 }
 const conn=await connect(c,'postgres',true);try{const r=(await conn.query("SELECT current_setting('server_version_num') AS v,current_setting('listen_addresses') AS listen,inet_server_port() AS port,current_setting('data_directory') AS data_dir")).rows[0];const normalize=p=>process.platform==='win32'?path.normalize(p).toLowerCase():path.normalize(p);if(!r.v.startsWith('16')||r.listen!=='127.0.0.1'||r.port!==c.pgPort||normalize(await fs.realpath(r.data_dir))!==normalize(await fs.realpath(c.pgData)))throw Error('Unexpected database instance or unsafe listen address');}finally{await conn.end();}
}
export async function initPostgres(c,log=()=>{}){
 await fs.mkdir(path.join(home,'logs'),{recursive:true});
 if(!existsSync(path.join(c.pgData,'PG_VERSION'))){
  if(existsSync(c.pgData)&&(await fs.readdir(c.pgData)).length)throw Error('Nonempty unfinished cluster; no automatic deletion');
  const pw=path.join(home,'init-password-'+randomBytes(8).toString('hex'));
  await fs.writeFile(pw,c.adminPassword+'\n',{mode:0o600,flag:'wx'});
  try{await run(pgExe(c,'initdb'),['-D',c.pgData,'-U',c.adminUser,'--pwfile='+pw,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'],{timeout:180000,onOutput:(k,s)=>log(s)});}
  finally{await fs.unlink(pw).catch(()=>{});}
  await fs.appendFile(path.join(c.pgData,'postgresql.conf'),"\n# LEGACY 27 dedicated local cluster\nlisten_addresses = '127.0.0.1'\nunix_socket_directories = ''\nport = "+c.pgPort+"\nmax_connections = 30\nshared_buffers = '256MB'\neffective_cache_size = '2GB'\nwork_mem = '4MB'\nmaintenance_work_mem = '64MB'\nmax_wal_size = '1GB'\nwal_compression = on\npassword_encryption = 'scram-sha-256'\nlogging_collector = on\nlog_directory = 'log'\nlog_filename = 'postgresql-%a.log'\nlog_rotation_age = 1440\nlog_rotation_size = 0\nlog_truncate_on_rotation = on\nlog_statement = 'none'\nlog_min_error_statement = panic\n");
  await fs.writeFile(path.join(c.pgData,'pg_hba.conf'),"# Private IPv4 loopback only; no external clients.\nhost all all 127.0.0.1/32 scram-sha-256\n");
 }
 await ensurePostgres(c,log);
 const admin=await connect(c,'postgres',true);
 try{
  if(!(await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[c.appUser])).rowCount)await admin.query('CREATE ROLE '+sqlId(c.appUser)+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '"+c.appPassword+"'");
  const exists=(await admin.query('SELECT 1 FROM pg_database WHERE datname=$1',[c.database])).rowCount;
  if(!exists)await admin.query('CREATE DATABASE '+sqlId(c.database)+' OWNER '+sqlId(c.appUser)+' TEMPLATE template0');
 }finally{await admin.end();}
 const client=await connect(c);try{await client.query('SELECT 1');}finally{await client.end();}
}
export async function createDatabase(c,prefix='legacy_stage'){
 if(!['legacy_stage','legacy_verify','legacy_import'].includes(prefix))throw Error('Unsafe database purpose');
 const name=prefix+'_'+Date.now().toString(36)+'_'+randomBytes(5).toString('hex');
 const admin=await connect(c,'postgres',true);try{await admin.query('CREATE DATABASE '+sqlId(name)+' OWNER '+sqlId(c.appUser)+' TEMPLATE template0');}finally{await admin.end();}
 return name;
}
export async function dropVerification(c,name){
 if(!/^legacy_verify_[a-z0-9]+_[a-f0-9]{10}$/.test(name)||name===c.database)throw Error('Only disposable verification DB may be dropped');
 const admin=await connect(c,'postgres',true);try{await admin.query('DROP DATABASE '+sqlId(name));}finally{await admin.end();}
}
export async function tableCounts(client){
 const {rows}=await client.query("SELECT n.nspname AS schema,c.relname AS table FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('information_schema') AND n.nspname NOT LIKE 'pg_%' ORDER BY 1,2");
 const counts=[];
 for(const r of rows){const result=await client.query('SELECT count(*)::text AS count FROM '+sqlId(r.schema)+'.'+sqlId(r.table));counts.push({...r,count:result.rows[0].count});}
 return counts;
}
const countKey=r=>r.schema+'.'+r.table;
export function assertCounts(expected,actual){const a=new Map(actual.map(r=>[countKey(r),r.count]));if(expected.length!==actual.length||expected.some(r=>a.get(countKey(r))!==r.count))throw Error('Restored database table counts differ from source snapshot');}
export async function backup(c,reason='manual',log=()=>{}){
 if(!/^[a-z-]+$/.test(reason))throw Error('Invalid backup reason');
 const folder=path.join(home,'backups');await fs.mkdir(folder,{recursive:true});
 const file=path.join(folder,stamp()+'-'+randomBytes(3).toString('hex')+'-'+reason+'.dump'),temp=file+'.partial';
 const conn=await connect(c);
 try{
  await conn.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const size=Number((await conn.query('SELECT pg_database_size(current_database())::text AS bytes')).rows[0].bytes),disk=await diskInfo();
  if(disk&&disk.freeBytes<Math.max(256*1024*1024,size*1.3))throw Error('Not enough disk space for safe backup');
  const snapshot=(await conn.query('SELECT pg_export_snapshot() AS id')).rows[0].id;
  const counts=await tableCounts(conn);
  await run(pgExe(c,'pg_dump'),['-Fc','-Z','6','--no-owner','--no-acl','--snapshot='+snapshot,'-f',temp,c.database],{env:pgEnv(c),timeout:60*60000,onOutput:(k,s)=>log(s)});
  await conn.query('COMMIT');
  const toc=await run(pgExe(c,'pg_restore'),['--list',temp],{timeout:60000});
  if(!toc.stdout.includes('TABLE'))throw Error('Backup archive has no tables');
  const manifest={format:1,createdAt:new Date().toISOString(),database:c.database,commit:c.active,reason,bytes:(await fs.stat(temp)).size,sha256:await sha256(temp),counts};
  await fs.rename(temp,file);await atomicJson(file+'.json',manifest);
  if(c.externalBackup){
   const dest=path.resolve(c.externalBackup);if(dest.startsWith(c.pgData+path.sep)||dest===c.pgData)throw Error('Unsafe external backup target');
   await fs.mkdir(dest,{recursive:true});const copy=path.join(dest,path.basename(file));await fs.copyFile(file,copy);if(await sha256(copy)!==manifest.sha256)throw Error('External copy checksum mismatch');await atomicJson(copy+'.json',manifest);
  }
  log('Backup saved and archive verified: '+path.basename(file));return {file,manifest};
 }catch(e){await conn.query('ROLLBACK').catch(()=>{});await fs.unlink(temp).catch(()=>{});throw e;}finally{await conn.end();}
}
export async function restoreInto(c,file,name,manifest=null,log=()=>{}){
 if(!safeId(name)||name===c.database||!/^legacy_(stage|verify|import)_/.test(name))throw Error('Refusing restore into active database');
 if(manifest&&await sha256(file)!==manifest.sha256)throw Error('Backup checksum mismatch');
 await run(pgExe(c,'pg_restore'),['--list',file],{timeout:60000});
 const conn=await connect(c,name);try{if((await tableCounts(conn)).length)throw Error('Restore target is not empty');}finally{await conn.end();}
 await run(pgExe(c,'pg_restore'),['--no-owner','--no-acl','--exit-on-error','--single-transaction','--dbname='+name,file],{env:pgEnv(c),timeout:60*60000,onOutput:(k,s)=>log(s)});
 const restored=await connect(c,name);try{
  const counts=await tableCounts(restored);
  if(manifest)assertCounts(manifest.counts,counts);
  return counts;
 }finally{await restored.end();}
}
export async function verifyBackup(c,file,manifest,log=()=>{}){
 if(!manifest)throw Error('Source manifest required for full local backup verification');
 const name=await createDatabase(c,'legacy_verify');
 try{const counts=await restoreInto(c,file,name,manifest,log);log('Full restore verified: '+counts.length+' tables and exact counts');return {database:name,tables:counts.length};}
 finally{await dropVerification(c,name);}
}
export async function lastBackup(){
 try{const folder=path.join(home,'backups'),files=(await fs.readdir(folder)).filter(f=>f.endsWith('.dump.json')).sort().reverse();if(!files.length)return null;const p=path.join(folder,files[0]);const m=await readJson(p);return {createdAt:m.createdAt,file:files[0].slice(0,-5),bytes:m.bytes,reason:m.reason};}catch{return null;}
}
export async function cleanupBackups(c,log=()=>{}){
 const days=Math.max(7,Math.min(365,Number(c.retentionDays)||30)),folder=path.join(home,'backups');
 const files=(await fs.readdir(folder)).filter(f=>f.endsWith('.dump.json')).sort().reverse();
 // Always keep at least seven backups; never delete imports or pre-update backups automatically.
 for(const f of files.slice(7)){const p=path.join(folder,f),m=await readJson(p);if(m.reason!=='daily'||Date.parse(m.createdAt)>=Date.now()-days*86400000)continue;await fs.unlink(p.slice(0,-5));await fs.unlink(p);log('Expired daily backup removed: '+f);}
}
export async function databaseHealth(c){try{const client=await connect(c);try{const r=(await client.query("SELECT pg_database_size(current_database())::text AS bytes,(SELECT count(*)::text FROM legacy_users) AS users")).rows[0];return {ok:true,bytes:Number(r.bytes),users:Number(r.users)};}finally{await client.end();}}catch{return {ok:false,bytes:null,users:null};}}
