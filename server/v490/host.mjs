// Self-host adapter. Legacy Render and disposable test behavior is unchanged.
import {isIP} from 'node:net';
import {performance} from 'node:perf_hooks';
export const INFRA_VERSION='49.0';
export function hostConfig(env=process.env){
 const local=env.LEGACY_SELF_HOST==='1'&&!env.V40_TEST_SCHEMA;
 if(!local)return {local:false,secure:env.NODE_ENV==='production',origin:'https://legacy27.onrender.com',bind:env.V40_TEST_SCHEMA?'127.0.0.1':'0.0.0.0'};
 const port=Number(env.PORT||3000);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local game port');
 const origin=env.LEGACY_PUBLIC_ORIGIN||'http://127.0.0.1:'+port,u=new URL(origin);
 const privateOrigin=u.origin==='http://127.0.0.1:'+port;
 if(u.origin!==origin||(!privateOrigin&&(u.protocol!=='https:'||u.port||!u.hostname.includes('.')||isIP(u.hostname))))throw Error('LEGACY_PUBLIC_ORIGIN must be exact HTTPS hostname or private loopback HTTP');
 const proxy=env.LEGACY_PROXY||'none';
 if(!['none','caddy','cloudflare'].includes(proxy)||(!privateOrigin&&proxy==='none')||(privateOrigin&&proxy!=='none'))throw Error('Public origin requires configured reverse proxy');
 if(env.NODE_ENV!=='production'||env.V40_ENABLED!=='1'||env.V42_ENABLED!=='1'||!env.DATABASE_URL||!env.LEGACY_RELEASE_SECRET||!process.send)throw Error('Launch local production via Server Control Center');
 const db=new URL(env.DATABASE_URL);
 if(db.hostname!=='127.0.0.1'||!['postgres:','postgresql:'].includes(db.protocol))throw Error('Local database must use 127.0.0.1');
 return {local:true,secure:!privateOrigin,origin,bind:'127.0.0.1',proxy,port,host:u.host};
}
export function localHostAllowed(req,cfg){return !cfg.local||req.headers.host===cfg.host;}
export function authAddress(req,cfg){
 if(!cfg.local)return String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',')[0].trim();
 const remote=req.socket.remoteAddress;
 if(remote==='127.0.0.1'||remote==='::ffff:127.0.0.1'){
  const ip=cfg.proxy==='caddy'?req.headers['x-legacy-client-ip']:cfg.proxy==='cloudflare'?req.headers['cf-connecting-ip']:null;
  if(typeof ip==='string'&&isIP(ip))return ip;
 }
 return remote||'unknown';
}
// Only parent/child IPC: no HTTP endpoint, no remotely callable administration.
export function attachLocalControl({cfg,server,pool,gateway,stop,log}){
 if(!cfg.local)return;
 let last=performance.now(),cpu=process.cpuUsage(),frames=gateway?.frame||0,ticks=0,tickMs=0,db=null,busy=false;
 const counters=gateway.localMetrics={ticks:0,tickMs:0,wsSentBytes:0,wsReceivedBytes:0};
 let dbAt=0,draining=false,locked=true,stopRequested=false,deadline=0;
 const send=m=>{if(process.connected)process.send(m,()=>{});};
 const setMaintenance=value=>{
  draining=value;gateway.draining=value;
  if(value)for(const id of [...gateway.registry.queue.keys()]){gateway.registry.cancel(id);gateway.send(gateway.clients.get(id),{type:'queue',active:false});}
 };
 process.on('message',m=>{
  if(!m||typeof m!=='object')return;
  if(m.type==='activate'&&!stopRequested){locked=false;setMaintenance(m.maintenance===true);}
  if(m.type==='maintenance'&&!stopRequested&&!locked)setMaintenance(m.enabled===true);
  if(m.type==='drain-stop'){setMaintenance(true);stopRequested=true;deadline=Date.now()+Math.min(15*60000,Math.max(10000,Number(m.timeoutMs)||10*60000));}
 });
 process.on('disconnect',()=>{setMaintenance(true);stopRequested=true;deadline=Date.now()+60000;});
 const interval=setInterval(async()=>{
  if(busy)return;busy=true;
  try{
   if(stopRequested&&gateway.rooms.size===0&&!gateway.pumping&&!(gateway.pendingStarts>0)){clearInterval(interval);await stop('local-drain');return;}
   if(stopRequested&&Date.now()>=deadline){stopRequested=false;log('local_drain_timeout',{matches:gateway.rooms.size});send({type:'drain-timeout'});}
   const now=performance.now(),elapsed=Math.max(1,now-last),used=process.cpuUsage(cpu);
   cpu=process.cpuUsage();last=now;
   const frame=gateway.frame,deltaTicks=counters.ticks-ticks,deltaMs=counters.tickMs-tickMs;
   const metrics={type:'metrics',at:new Date().toISOString(),version:INFRA_VERSION,engine:'48.8.1',maintenance:draining,locked,draining:stopRequested,uptimeSeconds:process.uptime(),cpuPercent:(used.user+used.system)/1000/elapsed*100,rssBytes:process.memoryUsage().rss,tickRate:(frame-frames)*1000/elapsed,processingMs:deltaTicks?deltaMs/deltaTicks:null,players:gateway.clients.size,matches:gateway.rooms.size,queue:gateway.registry.queue.size,maxMatches:gateway.config.matchmaking.maxMatches,wsSentBytes:counters.wsSentBytes,wsReceivedBytes:counters.wsReceivedBytes,db,pool:{total:pool.totalCount,idle:pool.idleCount,waiting:pool.waitingCount}};
   frames=frame;ticks=counters.ticks;tickMs=counters.tickMs;
   send(metrics);
   if(Date.now()-dbAt>=30000){
    dbAt=Date.now();
    try{const r=(await pool.query('SELECT pg_database_size(current_database())::text AS bytes,(SELECT count(*)::text FROM legacy_users) AS users')).rows[0];db={ok:true,bytes:Number(r.bytes),users:Number(r.users),at:new Date().toISOString()};}catch{db={ok:false,bytes:null,users:null,at:new Date().toISOString()};}
   }
  }finally{busy=false;}
 },2000);
 interval.unref();
 // Parent sends this before making a release reachable; default safe maintenance.
 setMaintenance(process.env.LEGACY_MAINTENANCE==='1');
 return {get maintenance(){return draining;},get locked(){return locked;}};
}
