import {WebSocketServer} from 'ws';
import {readFileSync} from 'node:fs';
import {CompetitiveStore} from './store.mjs';
import {CompetitiveGateway} from './gateway.mjs';
import {compileOnlineEngine} from './authority.mjs';
import {originalCatalog} from './roster.mjs';

export function installCompetitive({server,pool,tx,ready,authenticate,sameOrigin,original,log,minutes=2,releaseAllowed=()=>true,customization=null,economyRewards=false}){
 const config=JSON.parse(readFileSync(new URL('./config.json',import.meta.url),'utf8'));
 const store=new CompetitiveStore({pool,tx,config,economyRewards}),catalog=originalCatalog(original),make=compileOnlineEngine(original);
 const gateway=new CompetitiveGateway({store,make,catalog,config,log,minutes,customization});
 const wss=new WebSocketServer({noServer:true,maxPayload:16384,perMessageDeflate:false,clientTracking:false});
 let initialized=false,init;
 async function initialize(){if(initialized)return true;if(!init)init=(async()=>{if(!await ready())return false;await store.abandonAfterRestart();initialized=true;log('v40_ready',{maxMatches:config.matchmaking.maxMatches});return true;})().finally(()=>{init=null;});return init;}
 const reject=(socket,status)=>{try{socket.end('HTTP/1.1 '+status+'\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');}catch{socket.destroy();}};
 server.on('upgrade',(req,socket,head)=>{
  socket.on('error',()=>socket.destroy());
  void (async()=>{
   if(new URL(req.url,'http://localhost').pathname!=='/v40/ws')return reject(socket,'404 Not Found');
   if(!releaseAllowed(req))return reject(socket,'423 Locked');
   if(!req.headers.origin)return reject(socket,'403 Forbidden');
   try{sameOrigin(req);}catch{return reject(socket,'403 Forbidden');}
   if(!await initialize())return reject(socket,'503 Service Unavailable');
   const user=await authenticate(req);if(!user)return reject(socket,'401 Unauthorized');
   if(socket.destroyed)return;
   wss.handleUpgrade(req,socket,head,ws=>gateway.connect(user,ws,async()=>!!await authenticate(req)));
  })().catch(()=>reject(socket,'503 Service Unavailable'));
 });
 let last=performance.now(),acc=0;
 const timer=setInterval(()=>{const now=performance.now();acc=Math.min(.1,acc+(now-last)/1000);last=now;let count=0;while(acc>=1/60&&count++<5){gateway.tick();acc-=1/60;}},16);
 const sweep=setInterval(()=>void gateway.sweep().catch(()=>log('v40_sweep_error')),1500);
 timer.unref();sweep.unref();
 return {gateway,initialize,close(){clearInterval(timer);clearInterval(sweep);gateway.close();wss.close();}};
}
