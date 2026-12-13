import http from 'node:http';
import path from 'node:path';
import {fork} from 'node:child_process';
import {appDir,childEnv,waitFor,delay,redact} from './lib.mjs';
export function requestLocal(port,host,pathname='/health',timeout=4000){
 return new Promise((resolve,reject)=>{
  const req=http.request({hostname:'127.0.0.1',port,path:pathname,method:'GET',headers:{Host:host,Connection:'close'},timeout},res=>{
   let text='';res.on('data',d=>{text+=d;if(text.length>100000)req.destroy(Error('Response too large'));});
   res.on('end',()=>{let data=null;try{data=JSON.parse(text);}catch{}resolve({status:res.statusCode,data});});
  });req.on('error',reject);req.on('timeout',()=>req.destroy(Error('Local health timeout')));req.end();
 });
}
export function launchGame(c,options={},log=()=>{},metrics=()=>{}){
 const dir=appDir(c,options.sha||c.active),env=childEnv(c,options);
 const child=fork(path.join(dir,'server','index.mjs'),[],{cwd:dir,env,execArgv:[],stdio:['ignore','pipe','pipe','ipc'],windowsHide:true});
 const state={child,metrics:null,exited:false,code:null,drainTimeout:false};
 for(const [stream,label] of [[child.stdout,'game'],[child.stderr,'game-error']])stream.on('data',d=>log(label+': '+redact(d,c)));
 child.on('message',m=>{if(m?.type==='metrics'){state.metrics=m;metrics(m);}else if(m?.type==='drain-timeout')state.drainTimeout=true;});
 child.on('error',e=>log('Game process error: '+(e.code||e.message)));
 child.on('exit',(code,signal)=>{state.exited=true;state.code=code??signal;log('Game process exited: '+state.code);});
 return state;
}
export async function awaitHealth(state,c,options={},timeout=150000){
 const port=options.port||c.gamePort,host=new URL(options.origin||c.origin).host;
 const until=Date.now()+timeout;
 while(Date.now()<until){
  if(state.exited)throw Error('Game process exited during startup: '+state.code);
  if(state.metrics?.locked===true){
   try{const r=await requestLocal(port,host);if(r.status===200&&r.data?.status==='ok'&&r.data?.database===true)return r.data;}catch{}
  }
  await delay(500);
 }
 throw Error('Game startup healthcheck deadline');
}
export async function stopGame(state,{timeoutMs=10*60000,isolated=false}={}){
 if(!state||state.exited)return;
 state.drainTimeout=false;
 if(state.child.connected)state.child.send({type:'drain-stop',timeoutMs});
 const until=Date.now()+timeoutMs+15000;
 while(Date.now()<until){if(state.exited)return;if(state.drainTimeout)break;await delay(400);}
 if(isolated){state.child.kill();await waitFor(()=>state.exited,10000).catch(()=>{});return;}
 throw Error('Drain deadline reached; server remains in maintenance. No match forcibly terminated.');
}
export async function activate(state,maintenance=false){
 if(!state||state.exited||!state.child.connected)throw Error('Server process unavailable');
 state.child.send({type:'activate',maintenance});
 await waitFor(()=>state.metrics?.locked===false,12000,250);
}
export async function probeRelease(c,sha,db,log=()=>{}){
 const options={sha,db,port:c.probePort,origin:'http://127.0.0.1:'+c.probePort,proxy:'none',maintenance:true};
 const state=launchGame(c,options,log);
 try{
  const result=await awaitHealth(state,c,options);
  const locked=await requestLocal(c.probePort,new URL(options.origin).host,'/');
  if(locked.status!==503)throw Error('Staging startup lock failed');
  log('Isolated migration and health probe passed');return result;
 }finally{await stopGame(state,{timeoutMs:15000,isolated:true});}
}
