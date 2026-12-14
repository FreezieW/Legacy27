import fs from 'node:fs/promises';
import {createReadStream,existsSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
export const home=path.resolve(process.env.LEGACY_HOME||path.join(process.env.LOCALAPPDATA||os.homedir(),'LEGACY27'));
export const cfgPath=path.join(home,'config.json');
export const delay=ms=>new Promise(r=>setTimeout(r,ms));
export const secret=()=>randomBytes(32).toString('hex');
export const stamp=()=>new Date().toISOString().replace(/[-:.]/g,'').replace('T','-').replace('Z','Z');
export const safeId=s=>typeof s==='string'&&/^[a-z][a-z0-9_]{0,62}$/.test(s);
export const sqlId=s=>'"'+String(s).replaceAll('"','""')+'"';
export const shaId=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
export async function readJson(p){return JSON.parse(await fs.readFile(p,'utf8'));}
export async function atomicJson(p,data){const tmp=p+'.'+randomBytes(6).toString('hex')+'.tmp';await fs.writeFile(tmp,JSON.stringify(data,null,2)+'\n',{mode:0o600,flag:'wx'});try{await fs.rename(tmp,p);}catch(e){await fs.unlink(tmp).catch(()=>{});throw e;}}
export async function sha256(p){const h=createHash('sha256');for await(const chunk of createReadStream(p))h.update(chunk);return h.digest('hex');}
export function pgExe(c,name){return path.join(c.pgBin,name+(process.platform==='win32'?'.exe':''));}
export function appDir(c,sha=c.active){if(!shaId(sha))throw Error('Invalid release commit');return path.join(home,'versions',sha);}
export function pgEnv(c,admin=false){const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^PG/i.test(k)));return {...env,PGHOST:'127.0.0.1',PGPORT:String(c.pgPort),PGUSER:admin?c.adminUser:c.appUser,PGPASSWORD:admin?c.adminPassword:c.appPassword,PGDATABASE:'postgres',PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'5'};}
export function pgUrl(c,db=c.database){if(!safeId(db))throw Error('Invalid local database');return 'postgresql://'+encodeURIComponent(c.appUser)+':'+encodeURIComponent(c.appPassword)+'@127.0.0.1:'+c.pgPort+'/'+db+'?sslmode=disable';}
export function configCheck(c){
 if(c.format!==1||!shaId(c.active)||!safeId(c.database)||!safeId(c.adminUser)||!safeId(c.appUser)||c.adminUser===c.appUser)throw Error('Invalid installation config');
 for(const k of ['adminPassword','appPassword','controlToken'])if(!/^[a-f0-9]{64}$/.test(c[k]||''))throw Error('Invalid local credential');
 if(typeof c.releaseSecret!=='string'||c.releaseSecret.length<24)throw Error('Invalid release secret');
 for(const n of [c.pgPort,c.gamePort,c.controlPort,c.probePort])if(!Number.isInteger(n)||n<1024||n>65535)throw Error('Invalid local port');
 if(new Set([c.pgPort,c.gamePort,c.controlPort,c.probePort]).size!==4)throw Error('Ports must differ');
 if(c.pgData!==path.join(home,'postgres-data')||!path.isAbsolute(c.pgBin))throw Error('Invalid PostgreSQL path');
 if(!['none','caddy','cloudflare'].includes(c.proxy)||!['pending','imported','approved','empty-approved'].includes(c.dataStatus))throw Error('Invalid mode');
 const u=new URL(c.origin),priv='http://127.0.0.1:'+c.gamePort;
 if(c.origin!==u.origin||(c.proxy==='none'?c.origin!==priv:u.protocol!=='https:'||u.port||!u.hostname.includes('.')))throw Error('Invalid public origin');
 if(c.proxy!=='none'&&!['approved','empty-approved'].includes(c.dataStatus))throw Error('Data recovery must be approved before public hosting');
 return c;
}
export async function loadConfig(){return configCheck(await readJson(cfgPath));}
export async function saveConfig(c){configCheck(c);await atomicJson(cfgPath,c);}
export async function run(exe,args,{cwd=home,env=process.env,timeout=120000,input,allowFailure=false,onOutput,outputFile}={}){
 // A service launcher can exit while a long-lived descendant still holds its
 // standard handles (notably pg_ctl on Windows). Never give such a launcher
 // a parent-owned pipe: wait on the command with file-backed output instead.
 // Ordinary short-lived commands keep captured stdout/stderr and stdin.
 if(outputFile&&input!==undefined)throw Error('File-backed service commands do not accept stdin');
 const output=outputFile?await fs.open(outputFile,'a',0o600):null;
 try{return await new Promise((resolve,reject)=>{
  const child=spawn(exe,args,{cwd,env,windowsHide:true,stdio:output?['ignore',output.fd,output.fd]:['pipe','pipe','pipe']});
  let stdout='',stderr='',settled=false;
  const finish=(err,result)=>{if(settled)return;settled=true;clearTimeout(timer);if(err)reject(err);else resolve(result);};
  const timer=setTimeout(()=>{child.kill();finish(Error(path.basename(exe)+' timed out'));},timeout);
  const collect=(kind,data)=>{const s=data.toString();if(kind==='out')stdout=(stdout+s).slice(-2000000);else stderr=(stderr+s).slice(-20000);onOutput?.(kind,s);};
  child.stdout?.on('data',d=>collect('out',d));child.stderr?.on('data',d=>collect('err',d));
  child.on('error',e=>finish(Error(path.basename(exe)+' launch failed: '+(e.code||'unknown'))));
  child.on('close',(code,signal)=>{if(code!==0&&!allowFailure)return finish(Error(path.basename(exe)+' exit '+(code??signal)+' (details in local operation log)'));finish(null,{code,stdout,stderr});});
  child.stdin?.on('error',()=>{});child.stdin?.end(input);
 });}finally{await output?.close();}
}
export async function npm(c,args,cwd=appDir(c),onOutput){
 // No shell interpolation; run npm's JS entrypoint with the installed Node.
 const exe=process.execPath,dir=path.dirname(exe);
 const candidates=[path.join(dir,'node_modules','npm','bin','npm-cli.js'),path.join(dir,'..','lib','node_modules','npm','bin','npm-cli.js'),'/usr/share/nodejs/npm/bin/npm-cli.js'];
 const entry=candidates.find(p=>existsSync(p));if(!entry)throw Error('npm-cli.js missing; install Node.js 22');
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^(V\d+_|RENDER|LEGACY_|DATABASE_URL|PG|NODE_ENV|PORT)/i.test(k)));return run(exe,[entry,...args],{cwd,env,timeout:15*60000,onOutput});
}
export function childEnv(c,{db=c.database,port=c.gamePort,origin=c.origin,proxy=c.proxy,maintenance=true}={}){
 // Do not leak old Render configuration or test-only switches from parent shell.
 const env={...process.env};for(const k of Object.keys(env))if(/^(V\d+_|RENDER|LEGACY_|DATABASE_URL|PG|NODE_ENV|PORT)/i.test(k))delete env[k];
 return {...env,NODE_ENV:'production',PORT:String(port),V40_ENABLED:'1',V42_ENABLED:'1',LEGACY_SELF_HOST:'1',LEGACY_PUBLIC_ORIGIN:origin,LEGACY_PROXY:proxy,LEGACY_MAINTENANCE:maintenance?'1':'0',DATABASE_URL:pgUrl(c,db),LEGACY_RELEASE_SECRET:c.releaseSecret};
}
export function redact(s,c){let text=String(s);for(const v of [c?.adminPassword,c?.appPassword,c?.controlToken,c?.releaseSecret,c?.duckToken].filter(Boolean))text=text.replaceAll(v,'[REDACTED]').replaceAll(encodeURIComponent(v),'[REDACTED]');return text.replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi,'[REDACTED DATABASE URL]');}
export async function diskInfo(){try{const d=await fs.statfs(home,{bigint:true});return {freeBytes:Number(d.bavail*d.bsize),totalBytes:Number(d.blocks*d.bsize)};}catch{return null;}}
export async function waitFor(fn,timeout=60000,interval=500){const end=Date.now()+timeout;let last;while(Date.now()<end){try{const x=await fn();if(x)return x;}catch(e){last=e;}await delay(interval);}throw Error('Timeout'+(last?' ('+last.message+')':''));}
export function isApproved(c){return c.dataStatus==='approved'||c.dataStatus==='empty-approved';}
