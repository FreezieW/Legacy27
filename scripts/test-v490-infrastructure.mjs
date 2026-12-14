// Isolated real PostgreSQL 16 cluster and actual app process. Never use a
// production DATABASE_URL or an existing installation path.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const repo=fileURLToPath(new URL('../',import.meta.url));
if(process.env.V490_ISOLATED!=='1'||!process.env.V490_PGBIN)throw Error('Explicit isolated test mode and PG16 binaries required');
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'legacy v490 fixture-'));process.env.LEGACY_HOME=temp;
const lib=await import('../hosting/lib.mjs'),db=await import('../hosting/database.mjs'),runtime=await import('../hosting/runtime.mjs'),{Supervisor}=await import('../hosting/manager.mjs');
const a='a'.repeat(40),b='b'.repeat(40),bad='c'.repeat(40);
const c={format:1,active:a,database:'legacy_setup',adminUser:'legacy_admin',appUser:'legacy_app',adminPassword:lib.secret(),appPassword:lib.secret(),controlToken:lib.secret(),releaseSecret:lib.secret(),pgBin:process.env.V490_PGBIN,pgData:path.join(temp,'postgres-data'),pgPort:55432,gamePort:49300,controlPort:49301,probePort:49302,origin:'http://127.0.0.1:49300',proxy:'none',dataStatus:'pending',desired:false,maintenance:false,retentionDays:30,externalBackup:null,previous:null,lastVerified:null};
let ctl,daemon;
const log=s=>{const t=lib.redact(s,c);if(!t.startsWith('game: '))console.log(t.slice(0,350));};
async function fixture(sha,version,broken=false){
 const dir=lib.appDir(c,sha);await fs.mkdir(dir,{recursive:true});
 for(const name of ['server','public','hosting','package.json','package-lock.json'])await fs.cp(path.join(repo,name),path.join(dir,name),{recursive:true});
 await fs.symlink(path.join(repo,'node_modules'),path.join(dir,'node_modules'),process.platform==='win32'?'junction':'dir');
 await lib.atomicJson(path.join(dir,'hosting','release.json'),{format:1,version,engine:'48.8.1',schemaPolicy:'staged-copy',managerFormat:1});
 await lib.atomicJson(path.join(dir,'build-info.json'),{format:1,version,engine:'48.8.1',commit:sha,channel:'candidate'});
 if(broken)await fs.writeFile(path.join(dir,'server','index.mjs'),"throw Error('Intentional isolated candidate failure');\n");
}
const cookieOf=r=>(r.headers.get('set-cookie')||'').split(';')[0];
async function register(name){
 const r=await fetch(c.origin+'/register',{method:'POST',headers:{Origin:c.origin,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({name,password:'isolated-fixture-password-490'}),redirect:'manual'});
 assert.equal(r.status,303);assert.match(cookieOf(r),/^legacy27=/);return cookieOf(r);
}
async function users(config){const x=await db.connect(config);try{return (await x.query('SELECT name FROM legacy_users ORDER BY name')).rows.map(r=>r.name);}finally{await x.end();}}
async function control(config,route,body,token=config.controlToken){
 return fetch('http://127.0.0.1:'+config.controlPort+route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(5000)});
}
try{
 await fs.mkdir(path.join(temp,'logs'),{recursive:true});
 await fixture(a,'49.0.0');await fixture(b,'49.0.1');await fixture(bad,'49.0.2',true);
 // Native launchers must return while their service child is still alive.
 // A deterministic inherited-handle fixture reproduces the Windows failure
 // mode without relying on PostgreSQL's logging implementation.
 const launcherLog=path.join(temp,'logs','launcher-fixture.log');
 const marker=path.join(temp,'launcher-child-finished');
 const code="const {spawn}=require('node:child_process');const fs=require('node:fs');const child=spawn(process.execPath,['-e',"+JSON.stringify("setTimeout(()=>{require('node:fs').writeFileSync(process.argv[1],'done');console.log('child finished')},4000)")+",process.argv[1]],{stdio:'inherit',windowsHide:true});child.unref();console.log('launcher exited');";
 const started=Date.now();
 await lib.run(process.execPath,['-e',code,marker],{timeout:2500,outputFile:launcherLog});
 assert(Date.now()-started<3500,'service launcher waited for descendant handles');
 await assert.rejects(fs.access(marker),'service launcher should return before child completes');
 await lib.waitFor(async()=>{try{return (await fs.readFile(marker,'utf8'))==='done';}catch{return false;}},10000,100);
 assert.match(await fs.readFile(launcherLog,'utf8'),/launcher exited/);
 console.log('V49.0 inherited service output handles: launcher returned before descendant exited');
 await lib.saveConfig(c);await db.initPostgres(c,log);
 assert.match(await fs.readFile(path.join(temp,'logs','pg-ctl-start.log'),'utf8'),/server started/i);
 await db.ensurePostgres(c,log);
 console.log('V49.0 dedicated PostgreSQL 16 initdb, SCRAM, loopback and native service launcher verified');
 await runtime.probeRelease(c,a,c.database,log);
 ctl=new Supervisor(c);
 await ctl.start();
 assert.equal((await runtime.requestLocal(c.gamePort,'attacker.example','/health')).status,421);
 const cookie=await register('Fixture490A');
 const game=await fetch(c.origin+'/game',{headers:{Cookie:cookie},redirect:'manual'});assert.equal(game.status,200);
 const wrong=await fetch(c.origin+'/api/v42/economy',{method:'POST',headers:{Cookie:cookie,Origin:'https://evil.example','Content-Type':'application/json'},body:'{}'});assert.equal(wrong.status,403);
 assert.deepEqual(await users(ctl.c),['Fixture490A']);
 await assert.rejects(ctl.setNetwork({proxy:'caddy',origin:'https://example.test',confirm:'OEFFENTLICH'}));
 const initial=await ctl.makeBackup('manual',true);assert(initial.manifest.counts.some(r=>r.table==='legacy_users'&&r.count==='1'));
 assert(ctl.c.lastVerified?.tables>10);
 // A corrupted archive must be rejected before restore.
 const verify=await db.createDatabase(ctl.c,'legacy_verify'),corrupt=initial.file+'.corrupt';
 await fs.copyFile(initial.file,corrupt);await fs.appendFile(corrupt,'bad');
 try{await assert.rejects(db.restoreInto(ctl.c,corrupt,verify,initial.manifest,log),/checksum/);}finally{await db.dropVerification(ctl.c,verify);await fs.unlink(corrupt);}
 await ctl.setMaintenance(true);await lib.waitFor(()=>ctl.game.metrics?.maintenance===true,10000);
 assert.equal((await fetch(c.origin+'/')).status,503);
 await ctl.setMaintenance(false);await lib.waitFor(()=>ctl.game.metrics?.maintenance===false,10000);
 await ctl.switchRelease(b);
 assert.equal(ctl.c.active,b);assert.notEqual(ctl.c.database,c.database);
 assert.deepEqual(await users(ctl.c),['Fixture490A']);
 await register('Fixture490B');
 await ctl.switchRelease(a);
 assert.equal(ctl.c.active,a);assert.deepEqual(await users(ctl.c),['Fixture490A','Fixture490B']);
 const active=ctl.c.database;
 await assert.rejects(ctl.switchRelease(bad));
 assert.equal(ctl.c.active,a);assert.equal(ctl.c.database,active);assert.deepEqual(await users(ctl.c),['Fixture490A','Fixture490B']);
 assert.equal((await runtime.requestLocal(c.gamePort,new URL(c.origin).host)).status,200);
 console.log('V49.0 success update, code rollback preserving NEW accounts, failed candidate recovery and checksum rejection passed');
 const restartConfig=ctl.c;
 await ctl.stop();ctl=null;
 await lib.run(lib.pgExe(restartConfig,'pg_ctl'),['stop','-D',restartConfig.pgData,'-m','fast','-w','-t','30'],{timeout:45000});
 const stopped=await lib.run(lib.pgExe(restartConfig,'pg_ctl'),['status','-D',restartConfig.pgData],{allowFailure:true,timeout:10000});
 assert.notEqual(stopped.code,0,'PostgreSQL must actually stop');
 await db.ensurePostgres(restartConfig,log);
 assert.deepEqual(await users(restartConfig),['Fixture490A','Fixture490B']);
 console.log('V49.0 actual PostgreSQL stop/restart preserves both accounts');
 // Real supervisor process and authenticated local API.
 daemon=spawn(process.execPath,[path.join(repo,'hosting','manager.mjs'),'daemon'],{cwd:temp,env:{...process.env,LEGACY_HOME:temp},stdio:['ignore','pipe','pipe'],windowsHide:true});
 daemon.stderr.on('data',d=>console.log(lib.redact(d,c).slice(0,300)));
 const persisted=await lib.loadConfig();
 await lib.waitFor(async()=>{try{return (await control(persisted,'/status')).ok;}catch{return false;}},30000);
 assert.equal((await control(persisted,'/status',null,'bad')).status,403);
 const cross=await fetch('http://127.0.0.1:'+c.controlPort+'/status',{headers:{Origin:'https://evil.example',Authorization:'Bearer '+persisted.controlToken}});assert.equal(cross.status,403);
 const r=await control(persisted,'/command',{action:'start'});assert.equal(r.status,202);const id=(await r.json()).id;
 await lib.waitFor(async()=>{const s=await(await control(persisted,'/status')).json();return s.lastOperation?.id===id&&s.lastOperation.ok;},180000);
 const status=await(await control(persisted,'/status')).json();assert(status.game?.tickRate>=0);assert.equal(status.dataStatus,'pending');
 assert(!JSON.stringify(status).includes(c.appPassword));assert(!JSON.stringify(status).includes(c.controlToken));
 const stop=await control(persisted,'/command',{action:'stop'});const stopId=(await stop.json()).id;
 await lib.waitFor(async()=>{const s=await(await control(persisted,'/status')).json();return s.lastOperation?.id===stopId&&s.lastOperation.ok&&!s.processRunning;},60000);
 console.log('V49.0 real loopback control API, token/Origin rejection, measured status and graceful stop passed');
}finally{
 if(ctl)await ctl.stop().catch(()=>{});
 if(daemon){daemon.kill();await lib.delay(1200);}
 await lib.run(lib.pgExe(c,'pg_ctl'),['stop','-D',c.pgData,'-m','fast','-w','-t','30'],{allowFailure:true,timeout:45000}).catch(()=>{});
 await fs.rm(temp,{recursive:true,force:true,maxRetries:4,retryDelay:500}).catch(()=>{});
}
