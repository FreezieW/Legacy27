// Read-only delayed spectator transport. Never calls AuthorityMatch input or settlement.
import {randomUUID} from 'node:crypto';
import {validateConfig,KITS,defaults} from '../v436/rules.mjs';
export const DELAY_MS=8000, SAMPLE_MS=100, MAX_MATCH=4, MAX_TOTAL=8;
const modes=new Set(['squad','draft']);
const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const score=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000);
const own=(o,k)=>Object.hasOwn(o||{},k);
const take=(o,keys)=>Object.fromEntries(keys.filter(k=>own(o,k)).map(k=>[k,o[k]]));
const playerKeys=['x','z','vx','vz','face','anim','stamina','card','diveTimer','diveDirection','diveTotal','diveHeight','slide','standTackle','stumbleTimer','skill','skillOffsetX','skillOffsetZ','wallJump','keeperThreat','v41Pose','v465JumpY','skillCooldown'];
const snapshotKeys=['seq','tick','time','maxTime','score','phase','shootout','half','onHalf','halfStatus','paused','stadium','addedTime','drama','offside','ball','players','restart','goalFlow','celebrationTimer','lastGoalScorer','lastGoalTeam','goalStyle','cameraX','cameraZ','replayTeam','replay','setpieceFlightCam','penaltyFlight','goalNetTarget','finesseTrail','events'];
// Explicit whitelist at snapshot root and restart, not the player-specific
// redaction path (which intentionally exposes one side's own aim).
export function spectatorSnapshot(s){
 const v=take(s,snapshotKeys);
 v.active=[9,20]; // fixed renderer marker; actual selected player is private
 if(v.restart)v.restart=take(v.restart,['type','team','index','x','z','elapsed','indirect']);
 if(v.setpieceFlightCam)v.setpieceFlightCam=take(v.setpieceFlightCam,['type','team','x','z','remaining']);
 if(v.halfStatus)v.halfStatus=take(v.halfStatus,['remainingMs']);
 if(v.halfStatus)v.halfStatus.ready=[false,false];
 v.players=s.players.map(p=>take(p,playerKeys));
 v.ball=take(s.ball,['x','y','z','vx','vy','vz','spin','owner','from','v41Flight','v41Loose','v41Rotation','technique','held','lock','saveBlockedBy']);
 return v;
}
const forbidden=new Set(['input','inputAck','controls','shotAimZ','aimZ','aimY','keeperChoice','contactX','contactY','cornerAimH','cornerAimV','v47TimingLocked','v47TimingRadius','password','token','cookie','__proto__','constructor','prototype']);
function bounded(v,depth=0){
 if(depth>6)return null;
 if(v===null||typeof v==='boolean')return v;
 if(typeof v==='number')return Number.isFinite(v)&&Math.abs(v)<1e9?v:null;
 if(typeof v==='string')return v.slice(0,120);
 if(Array.isArray(v))return v.slice(0,64).map(x=>bounded(x,depth+1));
 if(typeof v==='object'){const o={};for(const k of Object.keys(v).slice(0,48))if(!forbidden.has(k))o[k]=bounded(v[k],depth+1);return o;}
 return null;
}
export function offlineFrame(s){
 if(!s||!score(s.score)||!num(s.time,0,1800)||!num(s.maxTime,1,1800)||!Array.isArray(s.players)||s.players.length!==22||!s.ball||!s.players.every(p=>p&&num(p.x,-100,100)&&num(p.z,-100,100)&&num(p.face,-100,100))||!num(s.ball.x,-110,110)||!num(s.ball.z,-110,110)||!num(s.ball.y,-1,50))throw Error('Ungültiger Zuschauerzustand');
 const out=bounded(spectatorSnapshot(s));
 // Nested untrusted metadata is never interpreted as an action, HTML or reward.
 out.events=[];out.halfStatus=null;out.active=[9,20];
 return out;
}
function publicKit(k){
 if(!k)return null;
 if(!Array.isArray(k.selected)||k.selected.length!==2||!k.selected.every(id=>own(KITS,id))||!Array.isArray(k.celebrations)||k.celebrations.length!==2||!Array.isArray(k.ultras)||k.ultras.length!==2)throw Error('Ungültige Trikots');
 const base=defaults();
 const checked=k.ultras.map((ultras,i)=>validateConfig({...base,celebration:k.celebrations[i],ultras}));
 return {selected:[...k.selected],celebrations:checked.map(c=>c.celebration),ultras:checked.map(c=>c.ultras)};
}
const publicPlayerKeys=['id','first','last','pos','ovr','stats','skills','weakFoot','foot','height','weight','skin','hair','shirt','boot','model','nation','club','league','rarity','type','matchChemistry','matchChemistryFactor'];
const roster=s=>s.map(q=>take(q,publicPlayerKeys));
export class SpectatorHub{
 constructor(gateway,encode){this.g=gateway;this.encode=encode;this.streams=new Map();this.watching=new Map();this.metrics={frames:0,bytes:0,dropped:0,peakViewers:0};}
 allowed(ids){return ids.every(id=>this.g.clients.get(id)?.spectatorAllowed===true);}
 accepted(c,id){return c.friends.some(f=>f.id===id&&f.state==='accepted');}
 online(id){return this.g.rooms.get(this.g.registry.byAccount.get(id));}
 presence(id){const base=this.g.registry.status(id),room=this.online(id),client=this.g.clients.get(id);if(room&&room.started&&!room.finishing&&!room.kitSelection&&this.allowed(room.record.users))return {...base,watchable:true,names:room.names};if(modes.has(base.mode)&&client?.spectatorAllowed)return {...base,watchable:true};return base;}
 counts(stream){const count=stream.viewers.size;this.metrics.peakViewers=Math.max(this.metrics.peakViewers,this.watching.size);for(const id of stream.users)this.g.send(this.g.clients.get(id),{type:'spectator-count',count});for(const id of stream.viewers)this.g.send(this.g.clients.get(id),{type:'spectator-count',count});}
 leave(c,reason=null){const stream=this.watching.get(c.id);if(!stream)return;this.watching.delete(c.id);stream.viewers.delete(c.id);if(reason)this.g.send(c,{type:'spectator-closed',reason});this.counts(stream);if(!stream.viewers.size){stream.frames.length=0;this.streams.delete(stream.key);if(stream.offline)this.g.send(this.g.clients.get(stream.users[0]),{type:'spectator-demand',active:false});}}
 closeStream(stream,reason){for(const id of [...stream.viewers]){const c=this.g.clients.get(id);if(c)this.leave(c,reason);else{stream.viewers.delete(id);this.watching.delete(id);}}stream.frames.length=0;this.streams.delete(stream.key);}
 dispose(){for(const s of this.streams.values()){s.frames.length=0;s.viewers.clear();}this.streams.clear();this.watching.clear();}
 disconnect(c){this.leave(c);for(const stream of [...this.streams.values()])if(stream.users.includes(c.id))this.closeStream(stream,'Übertragung beendet.');}
 refresh(c){const stream=this.watching.get(c.id);if(stream&&!stream.users.some(id=>this.accepted(c,id)))this.leave(c,'Freundschaft nicht mehr verfügbar.');}
 preference(c,allowed){if(typeof allowed!=='boolean')throw Error('Ungültige Zuschauerberechtigung');c.spectatorAllowed=allowed;if(!allowed)for(const stream of [...this.streams.values()])if(stream.users.includes(c.id))this.closeStream(stream,'Zuschauen wurde deaktiviert.');this.g.send(c,{type:'spectator-preference',allowed});}
 async join(c,target){
  const g=this.g;
  if(typeof target!=='string'||target===c.id||g.registry.byAccount.has(c.id)||g.registry.activity.has(c.id)||g.registry.queue.has(c.id)||c.invites?.some(i=>i.sender===c.id))throw Error('Beende zuerst deine Spielaktivität.');
  // Fresh accepted friendship lookup only on join, never per snapshot.
  const friends=await g.store.friends(c.id);
  if(g.clients.get(c.id)!==c||g.registry.byAccount.has(c.id)||g.registry.activity.has(c.id)||g.registry.queue.has(c.id))throw Error('Nicht verfügbar.');
  c.friends=friends;
  if(!this.accepted(c,target))throw Error('Nur bestätigte Freunde können zuschauen.');
  const room=this.online(target),activity=g.registry.activity.get(target),offline=!room;
  if(room&&(!room.started||room.finishing||room.kitSelection)||offline&&(!activity||!modes.has(activity.mode)))throw Error('Kein laufendes Match verfügbar.');
  const users=room?room.record.users:[target];if(users.includes(c.id)||!this.allowed(users))throw Error('Zuschauen ist nicht erlaubt.');
  const key=room?room.record.id:'offline:'+target,old=this.watching.get(c.id);
  if(old?.key===key)return;
  const existing=this.streams.get(key);
  if((existing?.viewers.size||0)>=MAX_MATCH||this.watching.size-(old?1:0)>=MAX_TOTAL)throw Error('Zuschauerlimit erreicht. Versuche es später erneut.');
  if(old)this.leave(c);
  const stream=existing||{key,id:room?room.record.id:randomUUID(),users:[...users],mode:room?room.record.mode:activity.mode,viewers:new Set(),frames:[],next:0,offline,created:g.clock(),last:g.clock(),seq:0,meta:null,final:null};
  this.streams.set(key,stream);stream.viewers.add(c.id);this.watching.set(c.id,stream);
  if(room&&!stream.meta)stream.meta={id:stream.id,mode:stream.mode,side:0,names:room.names,squads:room.squads.map(s=>({formation:s.formation,players:roster(s.players)})),minutes:g.minutes,waiting:false,kit:publicKit(room.finalKit),spectator:true};
  if(stream.meta)g.send(c,{type:'spectator-start',room:stream.meta,delayMs:DELAY_MS,count:stream.viewers.size});
  else g.send(g.clients.get(target),{type:'spectator-demand',active:true,id:stream.id,mode:stream.mode});
  this.counts(stream);
 }
 capture(room,s){const stream=this.streams.get(room.record.id);if(!stream||stream.final)return;const now=this.g.clock();if(now<stream.next)return;stream.next=now+SAMPLE_MS;this.enqueue(stream,spectatorSnapshot(s),now);}
 enqueue(stream,s,now){
  // One encoded packet shared across every viewer, capped to eight seconds +
  // two seconds of slack. No queue if nobody watches.
  if(!stream.viewers.size||stream.final)return;
  const packet={type:'spectator-frame',id:stream.id,data:s},encoded=this.encode(packet,true);
  if(Buffer.byteLength(encoded)>24000)return;
  stream.frames.push({at:now+DELAY_MS,encoded,packet});if(stream.frames.length>100)stream.frames.shift();stream.last=now;this.metrics.frames++;this.metrics.bytes+=Buffer.byteLength(encoded);
 }
 offlineMeta(c,m){
  const s=this.streams.get('offline:'+c.id);if(!s||s.id!==m.id||!s.offline||!this.allowed(s.users)||s.meta)return;
  const meta=m.room;if(!meta||!Array.isArray(meta.squads)||meta.squads.length!==2||!Array.isArray(meta.names)||meta.names.length!==2||!num(meta.minutes,1,15))throw Error('Ungültige Matchdarstellung');
  const squads=meta.squads.map(q=>{if(!q||!Array.isArray(q.players)||q.players.length!==11||!own(this.g.catalog.DATA.formations,q.formation))throw Error('Ungültige Mannschaft');return {formation:q.formation,players:q.players.map(p=>{const card=this.g.catalog.DATA.byId.get(p.id);if(!card)throw Error('Unbekannter Spieler');return take(card,publicPlayerKeys);})};});
  const names=meta.names.map(n=>String(n||'TEAM').replace(/[\u0000-\u001f\u007f]/g,'').slice(0,32));
  const kit=publicKit(meta.kit);
  const publish=()=>{if(this.streams.get('offline:'+c.id)!==s||s.meta||!this.allowed(s.users))return;
   s.meta={id:s.id,mode:s.mode,side:0,names,squads,minutes:meta.minutes,waiting:false,kit,spectator:true};
   for(const id of s.viewers)this.g.send(this.g.clients.get(id),{type:'spectator-start',room:s.meta,delayMs:DELAY_MS,count:s.viewers.size});
  };
  // Only metadata at stream start; never query ownership per snapshot.
  if(kit&&(kit.selected.some(id=>KITS[id].cosmetic)||kit.celebrations.some(id=>id>=3))){
   if(!this.g.customization||KITS[kit.selected[1]].cosmetic||kit.celebrations[1]>=3)throw Error('Ungültige Kosmetikartikel');
   const required=[KITS[kit.selected[0]].cosmetic,['griddy','take-the-l','waka-waka'][kit.celebrations[0]-3]].filter(Boolean);
   return this.g.customization.read(c.id).then(({owned=[]})=>{if(required.some(id=>!owned.includes(id)))throw Error('Kosmetikartikel nicht im Besitz');publish();});
  }
  publish();
 }
 offlineState(c,m){const s=this.streams.get('offline:'+c.id),now=this.g.clock();if(!s||s.id!==m.id||!s.meta||!this.allowed(s.users)||now<s.next||s.final)return;s.next=now+SAMPLE_MS;const v=offlineFrame(m.data);v.seq=++s.seq;v.tick=Math.floor(now/1000*60);this.enqueue(s,v,now);}
 offlineEnd(c,m){const s=this.streams.get('offline:'+c.id);if(s?.id===m.id&&score(m.score))this.end(s,m.score);}
 end(stream,score,shootout=null){if(stream&&!stream.final)stream.final={at:this.g.clock()+DELAY_MS,data:{score:[...score],shootout:score&&Array.isArray(shootout)?[...shootout]:null}};}
 finish(room){this.end(this.streams.get(room.record.id),room.pending.score,room.pending.options.shootout);}
 flush(){
  if(!this.streams.size)return;
  const now=this.g.clock();
  for(const s of this.streams.values()){
   if(!this.allowed(s.users)){this.closeStream(s,'Zuschauen nicht mehr erlaubt.');continue;}
   if(s.offline&&!s.final&&now-s.last>12000){this.closeStream(s,'Offline-Übertragung getrennt.');continue;}
   // Active input/tick/snapshot work has already run. Bounded ephemeral sends;
   // slow spectator sockets never accumulate delayed snapshots.
   while(s.frames.length>3&&s.frames[3].at<=now){s.frames.shift();this.metrics.dropped++;}
   for(let delivered=0;delivered<3&&s.frames.length&&s.frames[0].at<=now;delivered++){
    const f=s.frames.shift();
    for(const id of s.viewers){
     const c=this.g.clients.get(id);if(!c||!this.watching.has(id))continue;
     if(c.socket.bufferedAmount>8192||!this.g.send(c,f.packet,true,f.encoded)){this.metrics.dropped++;continue;}
    }
   }
   if(s.final&&s.final.at<=now){for(const id of [...s.viewers]){const c=this.g.clients.get(id);if(c){this.g.send(c,{type:'spectator-end',id:s.id,data:s.final.data});this.leave(c);}}this.streams.delete(s.key);}
  }
 }
}
