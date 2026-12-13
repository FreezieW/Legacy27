import fs from 'node:fs/promises';
import {createWriteStream,existsSync} from 'node:fs';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import path from 'node:path';
import {home,appDir,shaId,readJson,sha256,run,npm} from './lib.mjs';
const repository='FreezieW/Legacy27',api='https://api.github.com/repos/'+repository;
const versionPattern=/^\d+\.\d+\.\d+$/;
const headers={'User-Agent':'LEGACY27-Server-Control-Center','Accept':'application/vnd.github+json'};
async function get(url,timeout=20000){const r=await fetch(url,{headers,signal:AbortSignal.timeout(timeout)});if(!r.ok)throw Object.assign(Error('GitHub HTTP '+r.status),{status:r.status});return r;}
export function cmpVersion(a,b){if(!versionPattern.test(a)||!versionPattern.test(b))throw Error('Invalid release version');const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]-y[i];return 0;}
export async function releaseInfo(dir){const m=await readJson(path.join(dir,'build-info.json')),r=await readJson(path.join(dir,'hosting','release.json'));if(m.format!==1||r.format!==1||r.managerFormat!==1||!shaId(m.commit)||!versionPattern.test(m.version)||m.version!==r.version||m.engine!==r.engine||!['candidate','release'].includes(m.channel))throw Error('Invalid package metadata or incompatible manager format');return m;}
export async function latestRelease(current){
 let r;try{r=await(await get(api+'/releases/latest')).json();}catch(e){if(e.status===404)return null;throw e;}
 if(r.draft||r.prerelease||!/^v\d+\.\d+\.\d+$/.test(r.tag_name))return null;
 const version=r.tag_name.slice(1);if(cmpVersion(version,current)<=0)return null;
 const asset=r.assets?.find(a=>a.name==='legacy27-windows.zip'),checksum=r.assets?.find(a=>a.name==='legacy27-windows.zip.sha256');
 if(!asset||!checksum)throw Error('Released Windows package or checksum missing');
 const prefix='https://github.com/'+repository+'/releases/download/'+r.tag_name+'/';
 if(asset.browser_download_url!==prefix+'legacy27-windows.zip'||checksum.browser_download_url!==prefix+'legacy27-windows.zip.sha256')throw Error('Unexpected release asset URL');
 const check=(await(await get(checksum.browser_download_url)).text()).trim().match(/^([a-f0-9]{64})\s+\*?legacy27-windows\.zip$/i);
 if(!check)throw Error('Invalid release checksum file');
 if(asset.digest&&asset.digest.toLowerCase()!=='sha256:'+check[1].toLowerCase())throw Error('GitHub asset digest mismatch');
 let ref=(await(await get(api+'/git/ref/tags/'+r.tag_name)).json()).object;
 for(let i=0;ref.type==='tag'&&i<5;i++)ref=(await(await get(api+'/git/tags/'+ref.sha)).json()).object;
 if(ref.type!=='commit'||!shaId(ref.sha))throw Error('Release tag does not resolve to a commit');
 return {version,commit:ref.sha,tag:r.tag_name,sha256:check[1].toLowerCase(),url:asset.browser_download_url,notes:String(r.body||'').slice(0,12000),publishedAt:r.published_at};
}
async function inspectTree(dir){for(const e of await fs.readdir(dir,{withFileTypes:true})){if(e.isSymbolicLink())throw Error('Unexpected symbolic link in release');if(e.isDirectory())await inspectTree(path.join(dir,e.name));}}
export async function prepareUpdate(c,release,log=()=>{}){
 const dest=appDir(c,release.commit);if(existsSync(dest)){const info=await releaseInfo(dest);if(info.commit===release.commit&&info.channel==='release'&&info.version===release.version){await prepareCode(c,dest,log);return dest;}throw Error('Existing version folder does not match release');}
 const downloads=path.join(home,'downloads');await fs.mkdir(downloads,{recursive:true});
 const file=path.join(downloads,release.commit+'.zip'),tmp=file+'.partial';
 await fs.unlink(tmp).catch(()=>{});
 const r=await get(release.url,15*60000);let bytes=0;
 try{await pipeline(Readable.fromWeb(r.body),new Transform({transform(chunk,_,cb){bytes+=chunk.length;if(bytes>1024*1024*1024)cb(Error('Release archive exceeds 1 GiB'));else cb(null,chunk);}}),createWriteStream(tmp,{flags:'wx',mode:0o600}));
  if(await sha256(tmp)!==release.sha256)throw Error('Downloaded package SHA-256 mismatch');await fs.rename(tmp,file);
 }catch(e){await fs.unlink(tmp).catch(()=>{});throw e;}
 const tar=process.platform==='win32'?path.join(process.env.SystemRoot||'C:\\Windows','System32','tar.exe'):'tar';
 const list=await run(tar,['-tf',file],{timeout:60000});
 for(let name of list.stdout.split(/\r?\n/)){name=name.replace(/^\.\//,'');if(!name||name==='.')continue;if(name.startsWith('/')||name.includes('\\')||name.includes(':')||name.split('/').includes('..'))throw Error('Unsafe archive entry');}
 await fs.mkdir(dest,{recursive:false});await run(tar,['-xf',file,'-C',dest],{timeout:180000});
 await inspectTree(dest);const info=await releaseInfo(dest);
 if(info.commit!==release.commit||info.version!==release.version||info.channel!=='release')throw Error('Archive does not match the approved GitHub release tag');
 await prepareCode(c,dest,log);return dest;
}
export async function prepareCode(c,dir,log=()=>{}){
 const output=(k,s)=>log(k+': '+s);
 await npm(c,['ci','--omit=dev','--no-fund'],dir,output);
 await npm(c,['run','build'],dir,output);
 await npm(c,['test'],dir,output);
 log('Dependencies, original checksum build and existing regressions passed');
}
