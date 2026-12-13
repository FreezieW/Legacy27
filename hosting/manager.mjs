// Local supervisor and command line. The only administrative listener binds
// loopback, uses a high-entropy secret and rejects browser Origin headers.
import fs from 'node:fs/promises';
import {existsSync,appendFileSync,statSync,renameSync,unlinkSync,createReadStream} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import os from 'node:os';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {timingSafeEqual,randomBytes} from 'node:crypto';
import {home,cfgPath,secret,loadConfig,saveConfig,appDir,atomicJson,readJson,delay,waitFor,redact,diskInfo,isApproved,shaId} from './lib.mjs';
import {initPostgres,ensurePostgres,backup,verifyBackup,restoreInto,createDatabase,lastBackup,cleanupBackups,databaseHealth} from './database.mjs';
import {launchGame,awaitHealth,activate,stopGame,probeRelease,requestLocal} from './runtime.mjs';
import {releaseInfo,latestRelease,prepareUpdate,prepareCode,cmpVersion} from './releases.mjs';

const logDir=path.join(home,'logs'),logFile=path.join(logDir,'manager.log');
function logger(c){return message=>{
 const text=new Date().toISOString()+' '+redact(String(message),c).slice(0,24000).trimEnd()+'\n';
 try{
  if(existsSync(logFile)&&statSync(logFile).size>4*1024*1024){
   if(existsSync(logFile+'.4'))unlinkSync(logFile+'.4');
   for(let i=3;i>=1;i--)if(existsSync(logFile+'.'+i))renameSync(logFile+'.'+i,logFile+'.'+(i+1));
   renameSync(logFile,logFile+'.1');
  }
  appendFileSync(logFile,text,{mode:0o600});
 }catch{}
};}
async function initialize(source,pgBin){
 if(!source||!pgBin)throw Error('Installer source and PostgreSQL binary directory required');
 source=path.resolve(source);pgBin=path.resolve(pgBin);
 await fs.mkdir(home,{recursive:true});await fs.mkdir(logDir,{recursive:true});
 const meta=await releaseInfo(source);
 let c;
 if(existsSync(cfgPath)){
  c=await loadConfig();
  if(c.active!==meta.commit)throw Error('Existing installation: use Update instead of overwriting');
 }else{
  c={format:1,active:meta.commit,database:'legacy_setup',adminUser:'legacy_admin',appUser:'legacy_app',adminPassword:secret(),appPassword:secret(),controlToken:secret(),releaseSecret:secret(),pgBin,pgData:path.join(home,'postgres-data'),pgPort:55432,gamePort:3000,controlPort:49127,probePort:49128,origin:'http://127.0.0.1:3000',proxy:'none',dataStatus:'pending',desired:false,maintenance:false,retentionDays:30,externalBackup:null,previous:null,lastVerified:null};
  await saveConfig(c);
 }
 const log=logger(c),dir=appDir(c);
 await fs.mkdir(path.join(home,'versions'),{recursive:true});
 if(!existsSync(dir)){
  if(source===home||home.startsWith(source+path.sep))throw Error('Extract setup package outside the installation directory');
  await fs.cp(source,dir,{recursive:true,filter:p=>!['.git','node_modules','.env','config.json'].includes(path.basename(p))||p.includes(path.sep+'server'+path.sep)});
 }
 const info=await releaseInfo(dir);if(info.commit!==c.active)throw Error('Installed source mismatch');
 await prepareCode(c,dir,log);
 await initPostgres(c,log);
 await probeRelease(c,c.active,c.database,log);
 await atomicJson(path.join(home,'setup-result.json'),{at:new Date().toISOString(),commit:c.active,version:meta.version,privateOnly:true});
 log('Installation initialized; no public traffic, no data reset.');
 console.log('Private local setup passed. Data recovery approval is still required.');
}
function cpuSample(){let total=0,idle=0;for(const c of os.cpus()){idle+=c.times.idle;total+=Object.values(c.times).reduce((a,b)=>a+b,0);}return {total,idle};}
function equalToken(a,b){if(typeof a!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export class Supervisor{
 constructor(c){
  this.c=c;this.log=logger(c);this.game=null;this.proxy=null;this.operation=null;this.lastOperation=null;this.lastError=null;this.db=null;this.health=null;this.publicCheck=null;this.release=null;this.backupInfo=null;this.sys=null;this.running=false;this.restarts=[];this.restartAt=0;this.nextDb=0;this.nextBackup=Date.now()+60000;this.nextHealth=0;this.nextPublic=0;this.nextDuck=0;this.cpu=cpuSample();this.tickBusy=false;this.publicBusy=false;this.healthFailures=0;this.suppressed=false;this.nextProxy=0;this.proxyFailures=0;
 }
 async persist(){await saveConfig(this.c);}
 async status(){
  const m=this.game&&!this.game.exited?this.game.metrics:null,meta=await releaseInfo(appDir(this.c)).catch(()=>null);
  return {at:new Date().toISOString(),version:meta?.version||null,engine:meta?.engine||null,commit:this.c.active,channel:meta?.channel||null,origin:this.c.origin,proxy:this.c.proxy,dataStatus:this.c.dataStatus,desired:this.c.desired,maintenance:m?.maintenance??this.c.maintenance,game:m?{...m,db:undefined}:null,processRunning:!!this.game&&!this.game.exited,healthy:this.health,db:m?.db??this.db,system:this.sys,publicCheck:this.publicCheck,lastBackup:this.backupInfo,lastVerified:this.c.lastVerified,operation:this.operation,lastOperation:this.lastOperation,error:this.lastError,availableRelease:this.release,pendingRestore:this.c.pendingRestore?{database:this.c.pendingRestore.database,counts:this.c.pendingRestore.counts,sourceManifest:this.c.pendingRestore.sourceManifest}:null,previous:this.c.previous?{commit:this.c.previous.commit,database:this.c.previous.database}:null,retentionDays:this.c.retentionDays};
 }
 async launch(c=this.c,lockOnly=false){
  if(this.game&&!this.game.exited)throw Error('Game process already running');
  await ensurePostgres(c,this.log);
  const state=launchGame(c,{maintenance:true},this.log);
  this.game=state;this.health=null;this.healthFailures=0;
  try{
   this.health=await awaitHealth(state,c);
   if(!lockOnly)await activate(state,c.maintenance===true);
   this.log('Game server healthy: '+c.active.slice(0,8));
  }catch(e){await stopGame(state,{timeoutMs:15000,isolated:true}).catch(()=>{});throw e;}
 }
 async start(){
  this.c.desired=true;this.suppressed=false;this.restarts=[];this.proxyFailures=0;await this.persist();
  if(!this.game||this.game.exited)await this.launch();
  await this.startProxy();
 }
 async stop(){
  this.c.desired=false;await this.persist();await stopGame(this.game);this.game=null;this.health=null;
 }
 async setMaintenance(enabled){this.c.maintenance=enabled===true;await this.persist();if(this.game&&!this.game.exited&&this.game.child.connected)this.game.child.send({type:'maintenance',enabled:this.c.maintenance});}
 async startProxy(){
  if(this.c.proxy!=='caddy')return;
  if(this.proxy&&!this.proxy.killed&&this.proxy.exitCode===null)return;
  if(!this.c.caddyExe||!existsSync(this.c.caddyExe))throw Error('Caddy not installed; public test cannot start');
  const host=new URL(this.c.origin).hostname,folder=path.join(home,'proxy');await fs.mkdir(folder,{recursive:true});
  if(!/^[a-z0-9.-]+$/.test(host))throw Error('Unsafe public hostname');
  const file=path.join(folder,'Caddyfile');
  await fs.writeFile(file,'{\n admin off\n}\n'+host+' {\n reverse_proxy 127.0.0.1:'+this.c.gamePort+' {\n  header_up Host '+host+'\n  header_up X-Legacy-Client-IP {remote_host}\n }\n}\n');
  this.proxy=spawn(this.c.caddyExe,['run','--config',file,'--adapter','caddyfile'],{cwd:folder,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,XDG_DATA_HOME:path.join(folder,'data'),XDG_CONFIG_HOME:path.join(folder,'config')}});
  for(const s of [this.proxy.stdout,this.proxy.stderr])s.on('data',d=>this.log('Caddy: '+d));
  this.proxy.on('error',e=>{this.lastError='Caddy launch: '+(e.code||'unknown');this.log(this.lastError);});
  this.proxy.on('exit',code=>{this.log('Caddy exited: '+code);this.proxyFailures++;this.nextProxy=Date.now()+Math.min(60000,10000*2**this.proxyFailures);});
 }
 async setNetwork(args){
  if(this.game&&!this.game.exited)throw Error('Stop server before changing network mode');
  if(!isApproved(this.c)&&args.proxy!=='none')throw Error('Approve recovered data before any public exposure');
  if(args.proxy!=='none'&&args.confirm!=='OEFFENTLICH')throw Error('Explicit public network confirmation required');
  if(!['none','caddy','cloudflare'].includes(args.proxy))throw Error('Invalid public mode');
  const next={...this.c,proxy:args.proxy,origin:args.proxy==='none'?'http://127.0.0.1:'+this.c.gamePort:String(args.origin||'')};
  if(args.proxy==='caddy'){
   next.caddyExe=path.resolve(String(args.caddyExe||''));if(!existsSync(next.caddyExe)||path.basename(next.caddyExe).toLowerCase()!=='caddy.exe'&&process.platform==='win32')throw Error('Valid Caddy executable required');
   if(args.duckToken){
    const u=new URL(next.origin);if(!/^[a-z0-9-]+\.duckdns\.org$/.test(u.hostname)||!/^[a-f0-9-]{20,100}$/i.test(args.duckToken))throw Error('Invalid DuckDNS configuration');
    next.duckToken=args.duckToken;next.duckDomain=u.hostname.split('.')[0];
   }else{delete next.duckToken;delete next.duckDomain;}
  }else{delete next.duckToken;delete next.duckDomain;}
  await saveConfig(next);this.c=next;
  if(this.proxy&&this.proxy.exitCode===null)this.proxy.kill();this.proxy=null;this.publicCheck=null;this.proxyFailures=0;this.nextProxy=0;
  this.log('Network mode set to '+next.proxy+'; external reachability not yet confirmed');
 }
 async publicTest(){
  if(this.c.proxy==='none'){this.publicCheck={ok:null,at:new Date().toISOString(),note:'Private loopback only'};return;}
  try{
   const r=await fetch(this.c.origin+'/health',{redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'}),d=await r.json();
   this.publicCheck={ok:r.ok&&d.status==='ok'&&d.database===true,at:new Date().toISOString(),note:'HTTPS check from this PC only; independent cellular test required'};
  }catch{this.publicCheck={ok:false,at:new Date().toISOString(),note:'HTTPS check from this PC failed; external NAT/hairpin may differ'};}
 }
 async makeBackup(reason='manual',verify=false){
  await ensurePostgres(this.c,this.log);
  const b=await backup(this.c,reason,this.log);this.backupInfo=await lastBackup();
  if(verify){const result=await verifyBackup(this.c,b.file,b.manifest,this.log);this.c.lastVerified={at:new Date().toISOString(),file:path.basename(b.file),tables:result.tables};await this.persist();}
  await cleanupBackups(this.c,this.log);return b;
 }
 async stageRestore(args){
  if(typeof args.file!=='string'||!path.isAbsolute(args.file)||!args.file.toLowerCase().endsWith('.dump'))throw Error('Select a full custom-format .dump file');
  const file=path.resolve(args.file);
  let manifest=null;if(existsSync(file+'.json'))manifest=await readJson(file+'.json');
  await ensurePostgres(this.c,this.log);
  const name=await createDatabase(this.c,'legacy_import');
  const counts=await restoreInto(this.c,file,name,manifest,this.log);
  const required=['legacy_users','legacy_clubs','legacy_sessions','legacy_v40_profiles','legacy_v40_matches','legacy_v42_operations','legacy_v46_progress','legacy_v486_cosmetics'];
  const missing=required.filter(t=>!counts.some(r=>r.schema==='public'&&r.table===t));
  if(missing.length)throw Error('Incomplete source export; missing '+missing.join(', ')+'; staged DB retained for inspection');
  if(Number(counts.find(r=>r.schema==='public'&&r.table==='legacy_users').count)===0)throw Error('Export contains no user accounts; no automatic replacement');
  this.c.pendingRestore={database:name,counts,sourceManifest:!!manifest,sourceFile:file};
  await this.persist();this.log('Full archive restored to separate database; review counts before activation');
 }
 async useRestored(args){
  if(args.confirm!=='WIEDERHERSTELLEN'||!this.c.pendingRestore)throw Error('Explicit restore confirmation and staged import required');
  const old={...this.c},pending=old.pendingRestore;
  await this.stop();
  if(isApproved(old))await this.makeBackup('pre-restore',false);
  await probeRelease(old,old.active,pending.database,this.log);
  this.c={...old,database:pending.database,previous:{commit:old.active,database:old.database},pendingRestore:null,dataStatus:'imported',proxy:'none',origin:'http://127.0.0.1:'+old.gamePort,desired:false,maintenance:false};
  await this.persist();
  if(this.proxy&&this.proxy.exitCode===null)this.proxy.kill();this.proxy=null;
  this.log('Restored database selected privately; old database retained, review and approve before public hosting');
 }
 async switchRelease(sha){
  if(!shaId(sha)||sha===this.c.active)throw Error('No different installed release');
  const old={...this.c};const meta=await releaseInfo(appDir(old,sha));
  if(meta.commit!==sha)throw Error('Candidate commit mismatch');
  const shouldStart=old.desired,maintenance=old.maintenance;
  // Drain first. Snapshot only after all match settlements and HTTP connections finish.
  await this.stop();
  let next;
  // No public writes on the new process before an atomic local config switch.
  try{
   const b=await this.makeBackup('pre-update',false);
   const stage=await createDatabase(old,'legacy_stage');
   await restoreInto(old,b.file,stage,b.manifest,this.log);
   await probeRelease(old,sha,stage,this.log);
   next={...old,active:sha,database:stage,previous:{commit:old.active,database:old.database},desired:shouldStart,maintenance};
   if(shouldStart)await this.launch(next,true);
   await saveConfig(next);this.c=next;
  }catch(e){
   if(this.game&&!this.game.exited)await stopGame(this.game,{timeoutMs:15000,isolated:true}).catch(()=>{});
   this.c={...old,desired:shouldStart};await this.persist();
   if(shouldStart)await this.launch();throw e;
  }
  // From here onward the new database is authoritative. Never restore the old
  // backup automatically once activation can have accepted any player writes.
  if(shouldStart){await activate(this.game,maintenance);await this.startProxy();}
  this.release=null;this.log('Version selected: '+meta.version+'; previous database retained');
 }
 async checkUpdates(){const meta=await releaseInfo(appDir(this.c));this.release=await latestRelease(meta.version);}
 async update(){
  await this.checkUpdates();if(!this.release)throw Error('No newer qualified GitHub release');
  const r=this.release;await prepareUpdate(this.c,r,this.log);await this.switchRelease(r.commit);
 }
 async execute(action,args={}){
  if(action==='start')return this.start();
  if(action==='stop')return this.stop();
  if(action==='restart'){await this.stop();return this.start();}
  if(action==='maintenance')return this.setMaintenance(args.enabled);
  if(action==='backup')return this.makeBackup('manual',args.verify!==false);
  if(action==='verify-backup'){
   const f=this.backupInfo||await lastBackup();if(!f)throw Error('No backup available');
   const file=path.join(home,'backups',f.file),m=await readJson(file+'.json'),r=await verifyBackup(this.c,file,m,this.log);
   this.c.lastVerified={at:new Date().toISOString(),file:f.file,tables:r.tables};await this.persist();return;
  }
  if(action==='check-update')return this.checkUpdates();
  if(action==='update')return this.update();
  if(action==='rollback'){
   if(args.confirm!=='ROLLBACK'||!this.c.previous?.commit)throw Error('Explicit code rollback confirmation required');
   return this.switchRelease(this.c.previous.commit);
  }
  if(action==='import')return this.stageRestore(args);
  if(action==='use-restored')return this.useRestored(args);
  if(action==='approve-import'){
   if(this.c.dataStatus!=='imported'||args.confirm!=='DATEN GEPRUEFT')throw Error('Review restored player data first');
   this.c.dataStatus='approved';return this.persist();
  }
  if(action==='approve-empty'){
   if(this.c.dataStatus!=='pending'||args.confirm!=='NEUER LEERER BESTAND')throw Error('Explicit owner approval for empty new database required');
   this.c.dataStatus='empty-approved';this.log('Owner explicitly approved separate empty/test database; old Render database untouched');return this.persist();
  }
  if(action==='network')return this.setNetwork(args);
  if(action==='secret'){
   if(this.game&&!this.game.exited)throw Error('Stop server before changing release secret');
   if(typeof args.value!=='string'||args.value.length<24||args.value.length>512)throw Error('Invalid release secret');
   this.c.releaseSecret=args.value;return this.persist();
  }
  if(action==='backup-settings'){
   const days=Number(args.days);if(!Number.isInteger(days)||days<7||days>365)throw Error('Retention 7–365 days required');
   if(args.external&&!path.isAbsolute(args.external))throw Error('External backup path must be absolute');
   this.c.retentionDays=days;this.c.externalBackup=args.external||null;return this.persist();
  }
  if(action==='diagnostics'){await ensurePostgres(this.c,this.log);this.db=await databaseHealth(this.c);if(this.game&&!this.game.exited)this.health=(await requestLocal(this.c.gamePort,new URL(this.c.origin).host)).data;await this.publicTest();this.log('Diagnostics completed');return;}
  if(action==='public-test')return this.publicTest();
  throw Error('Unknown local command');
 }
 submit(action,args={}){
  if(this.operation)throw Error('Another operation is running');
  const id=randomBytes(8).toString('hex');this.operation={id,action,startedAt:new Date().toISOString()};this.lastError=null;
  this.log('Operation: '+action);
  void this.execute(action,args).then(()=>{this.lastOperation={id,action,ok:true,at:new Date().toISOString()};},e=>{this.lastError=redact(e.message,this.c);this.lastOperation={id,action,ok:false,error:this.lastError,at:new Date().toISOString()};this.log('Operation failed: '+this.lastError);}).finally(()=>{this.operation=null;});
  return id;
 }
 async monitor(){
  if(this.tickBusy)return;this.tickBusy=true;
  try{
   const now=Date.now(),next=cpuSample(),total=next.total-this.cpu.total,idle=next.idle-this.cpu.idle;this.cpu=next;
   this.sys={cpuPercent:total>0?100*(1-idle/total):null,ramUsedBytes:os.totalmem()-os.freemem(),ramTotalBytes:os.totalmem(),disk:await diskInfo(),logicalCores:os.cpus().length};
   if(now>=this.nextDb&&!this.operation){this.nextDb=now+30000;try{await ensurePostgres(this.c,this.log);}catch(e){this.log('Database availability: '+e.message);}this.db=await databaseHealth(this.c);}
   if(this.c.desired&&(!this.game||this.game.exited)&&!this.operation&&!this.suppressed&&now>=this.restartAt){
    this.restarts=this.restarts.filter(t=>now-t<15*60000);
    if(this.restarts.length>=3){this.suppressed=true;this.lastError='Crash loop stopped after three attempts. Review logs and start manually.';this.log(this.lastError);}
    else{this.restarts.push(now);this.restartAt=now+10000*2**(this.restarts.length-1);this.submit('recover-start');}
   }
   if(this.game&&!this.game.exited&&now>=this.nextHealth&&!this.operation){
    this.nextHealth=now+10000;
    try{const h=await requestLocal(this.c.gamePort,new URL(this.c.origin).host);this.health=h.data??{status:'not_ready'};this.healthFailures=0;}
    catch{this.health={status:'unreachable'};this.healthFailures++;if(this.healthFailures>=3){this.lastError='Game healthcheck repeatedly failed; inspect before restart to avoid interrupting matches';this.log(this.lastError);}}
   }
   if(this.c.proxy!=='none'&&now>=this.nextPublic&&!this.operation&&!this.publicBusy){this.nextPublic=now+60000;this.publicBusy=true;void this.publicTest().finally(()=>{this.publicBusy=false;});}
   if(this.c.proxy==='caddy'&&this.c.duckToken&&now>=this.nextDuck){this.nextDuck=now+300000;try{const u=new URL('https://www.duckdns.org/update');u.searchParams.set('domains',this.c.duckDomain);u.searchParams.set('token',this.c.duckToken);u.searchParams.set('ip','');const r=await fetch(u,{signal:AbortSignal.timeout(10000)});if(!r.ok||(await r.text()).trim()!=='OK')throw Error();}catch{this.log('DuckDNS update failed; token not logged');}}
   if(this.c.desired&&this.game&&!this.game.exited&&this.c.proxy==='caddy'&&(!this.proxy||this.proxy.exitCode!==null||this.proxy.killed)&&now>=this.nextProxy&&this.proxyFailures<3&&!this.operation){this.nextProxy=now+30000;try{await this.startProxy();}catch(e){this.proxyFailures++;this.log('Proxy: '+e.message);}}
   if(now>=this.nextBackup&&!this.operation){this.nextBackup=now+60000;this.backupInfo=await lastBackup();if(this.db?.ok&&(!this.backupInfo||now-Date.parse(this.backupInfo.createdAt)>=86400000)){this.submit('daily-backup');}}
  }catch(e){this.lastError=redact(e.message,this.c);this.log('Supervisor: '+this.lastError);}finally{this.tickBusy=false;}
 }
}
const execute=Supervisor.prototype.execute;
Supervisor.prototype.execute=async function(action,args){
 if(action==='recover-start'){await this.launch();return this.startProxy();}
 if(action==='daily-backup')return this.makeBackup('daily',!this.c.lastVerified||Date.now()-Date.parse(this.c.lastVerified.at)>=7*86400000);
 return execute.call(this,action,args);
};

async function daemon(){
 const c=await loadConfig();await fs.mkdir(logDir,{recursive:true});
 const ctl=new Supervisor(c);
 const server=http.createServer(async(req,res)=>{
  const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
  if(req.headers.host!=='127.0.0.1:'+c.controlPort||req.headers.origin||!equalToken(req.headers.authorization,'Bearer '+c.controlToken))return reply(403,{error:'Local control authorization required'});
  try{
   if(req.method==='GET'&&req.url==='/status')return reply(200,await ctl.status());
   if(req.method==='GET'&&req.url==='/logs'){let text='';if(existsSync(logFile)){const fd=await fs.open(logFile,'r');try{const size=(await fd.stat()).size,n=Math.min(size,30000),b=Buffer.alloc(n);await fd.read(b,0,n,size-n);text=b.toString();}finally{await fd.close();}}return reply(200,{text});}
   if(req.method==='POST'&&req.url==='/command'){
    let raw='';for await(const d of req){raw+=d;if(raw.length>16000)return reply(413,{error:'Command too large'});}
    const b=JSON.parse(raw);if(typeof b.action!=='string'||b.action==='recover-start'||b.action==='daily-backup')return reply(400,{error:'Invalid command'});
    return reply(202,{id:ctl.submit(b.action,b.args||{})});
   }
   return reply(404,{error:'Not found'});
  }catch(e){return reply(409,{error:redact(e.message,ctl.c)});}
 });
 server.requestTimeout=15000;server.headersTimeout=5000;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(c.controlPort,'127.0.0.1',resolve);});
 ctl.log('Local Control Center listening on loopback only');
 const timer=setInterval(()=>void ctl.monitor(),2000);void ctl.monitor();
 const shutdown=async()=>{clearInterval(timer);try{await stopGame(ctl.game);}catch(e){ctl.log(e.message);return;}if(ctl.proxy&&ctl.proxy.exitCode===null)ctl.proxy.kill();server.close(()=>process.exit(0));};
 process.on('SIGINT',()=>void shutdown());process.on('SIGTERM',()=>void shutdown());
}
async function control(c,route,body){
 const res=await fetch('http://127.0.0.1:'+c.controlPort+route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+c.controlToken,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(5000)});
 const d=await res.json();if(!res.ok)throw Error(d.error||'Control request failed');return d;
}
async function ensureDaemon(c){
 try{return await control(c,'/status');}catch{}
 const child=spawn(process.execPath,[path.join(home,'hosting','manager.mjs'),'daemon'],{cwd:home,env:{...process.env,LEGACY_HOME:home},detached:true,windowsHide:true,stdio:'ignore'});child.unref();
 return waitFor(()=>control(c,'/status'),30000,500);
}
async function main(){
 const [action,...args]=process.argv.slice(2);
 if(action==='initialize')return initialize(args[0],args[1]);
 if(action==='daemon')return daemon();
 const c=await loadConfig();await ensureDaemon(c);
 if(action==='ensure')return;
 if(action==='status'){console.log(JSON.stringify(await control(c,'/status'),null,2));return;}
 if(action==='logs'){console.log((await control(c,'/logs')).text);return;}
 if(!['start','stop','restart','update','check-update','backup','diagnostics','public-test','verify-backup'].includes(action))throw Error('Use Server Control Center for interactive commands');
 const {id}=await control(c,'/command',{action,args:{}});
 const r=await waitFor(async()=>{const s=await control(c,'/status');return s.lastOperation?.id===id?s.lastOperation:null;},90*60000,1000);
 if(!r.ok)throw Error(r.error);console.log(action+' completed');
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error('LEGACY 27: '+redact(e.message,{}));process.exitCode=1;});
