// Authenticated WebSocket transport-independent coordinator.
// Only AuthorityMatch generates snapshots and final scores. User messages cannot supply results.
import {SpectatorHub} from '../v481/spectator.mjs';
import {MatchRegistry} from './match-registry.mjs';
import {AuthorityMatch,visualPlayerKeys} from './authority.mjs';
import {rosterFromState} from './roster.mjs';
import * as R from './competitive.mjs';
import {makeSelection,choose,selectionPacket} from '../v436/rules.mjs';
// Round only transport floats, never the canonical simulation, rules or result.
export function snapshotFor(s,side){const r=s.restart;if(!r||r.indirect||!['penalty','freekick','corner'].includes(r.type))return s;const restart={...r};if(side!==r.team){delete restart.aimZ;delete restart.aimY;delete restart.contactX;delete restart.contactY;delete restart.cornerAimH;delete restart.cornerAimV;delete restart.v47TimingLocked;delete restart.v47TimingRadius;}else delete restart.keeperChoice;return {...s,restart};}
// Each column is complete within this snapshot. No dependency on an earlier packet.
function columns(players){
 const columns={};
 for(const key of visualPlayerKeys){
  const values=[];let mask=0,constant=true;
  for(let i=0;i<players.length;i++){
   const value=players[i][key];if(value===undefined)continue;
   if(values.length&&values[0]!==value)constant=false;
   values.push(value);mask|=1<<i;
  }
  if(values.length)columns[key]=[mask,constant?[values[0]]:values];
 }
 return columns;
}
export function snapshotPayload(packet,compact=false){
 const data=packet.data;
 if(compact&&data?.players)packet={...packet,data:{...data,players:undefined,playerColumns:columns(data.players)}};
 return JSON.stringify(packet,(_key,value)=>typeof value==='number'&&Number.isFinite(value)&&!Number.isInteger(value)?Math.round(value*1000)/1000:value);
}
const freshMetrics=()=>({snapshots:0,bytes:0,sentBytes:0,dropped:0,serializedMs:0,ticks:0,tickMs:0,maxTickMs:0,ticksOver16ms:0,inputs:0,schedulerMaxGapMs:0,burstTicks:0,discardedWallMs:0});
const MODES=new Set(['rivals','playoffs','finals']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class CompetitiveGateway{
 constructor({store,make,catalog,config,clock=()=>Date.now(),log=()=>{},minutes=2,customization=null}){
  this.customization=customization;this.store=store;this.make=make;this.catalog=catalog;this.config=config;this.clock=clock;this.log=log;this.minutes=minutes;
  this.registry=new MatchRegistry(config.matchmaking,clock);this.clients=new Map();this.rooms=new Map();this.pumping=false;this.sweepBusy=false;this.frame=0;this.snapshotSlot=0;this.closed=false;this.transportMetrics=freshMetrics();this.draining=false;this.pendingStarts=0;this.spectators=new SpectatorHub(this,snapshotPayload);
 }
 send(client,data,ephemeral=false,encoded=null){
  if(!client||client.socket.readyState!==1)return false;
  const queued=client.socket.bufferedAmount||0;if(queued>1024*1024){if(!ephemeral)client.socket.close(1013,'Backpressure');else this.transportMetrics.dropped++;return false;}
  const payload=encoded??(data.type==='snapshot'?snapshotPayload(data):JSON.stringify(data));if(ephemeral&&data.type==='snapshot'&&queued>Math.max(8192,2*Buffer.byteLength(payload))){this.transportMetrics.dropped++;return false;}
  try{client.socket.send(payload);if(this.localMetrics)this.localMetrics.wsSentBytes+=Buffer.byteLength(payload);if(data.type==='snapshot')this.transportMetrics.sentBytes+=Buffer.byteLength(payload);return true;}catch{return false;}
 }
 broadcast(room,data,ephemeral=false){const start=performance.now(),payload=data.type==='snapshot'?snapshotPayload(data):JSON.stringify(data);if(data.type==='snapshot'){this.transportMetrics.snapshots++;this.transportMetrics.bytes+=Buffer.byteLength(payload);this.transportMetrics.serializedMs+=performance.now()-start;}for(const id of room.record.users)this.send(this.clients.get(id),data,ephemeral,payload);}
 fail(c,error){this.send(c,{type:'error',message:String(error?.message||error).slice(0,160)});}
 connect(user,socket,verify=async()=>true){
  if(this.closed||!uuid.test(user.id)||this.clients.size>=100&&!this.clients.has(user.id)){socket.close(1013,'Unavailable');return null;}
  const old=this.clients.get(user.id),now=this.clock();
  const c={id:user.id,name:user.name,socket,verify,last:now,verified:now,busy:false,parity:false,token:0,rateAt:now,rate:0,actionAt:now,actions:0,friends:[],invites:[]};
  if(old)this.spectators.disconnect(old);this.clients.set(c.id,c);if(old)old.socket.close(1000,'New connection');
  const matchId=this.registry.reconnect(c.id);
  socket.on('message',raw=>{if(this.localMetrics)this.localMetrics.wsReceivedBytes+=raw.length;return this.receive(c,raw);});
  socket.on('close',()=>{if(this.clients.get(c.id)===c){this.spectators.disconnect(c);this.clients.delete(c.id);this.registry.disconnect(c.id);const r=this.rooms.get(this.registry.byAccount.get(c.id));if(r){const side=r.record.users.indexOf(c.id);r.authority.input(side,{type:'move',x:0,z:0,sprint:false});}}});
  socket.on('error',()=>{try{socket.close()}catch{}});
  this.send(c,{type:'hello',id:c.id,name:c.name,resume:matchId||null,config:{rivals:this.config.rivals,champions:this.config.champions}});
  if(matchId){const room=this.rooms.get(matchId);if(room){this.startPacket(c,room);if(room.lastSnapshot)this.send(c,{type:'snapshot',data:snapshotFor(room.lastSnapshot,room.record.users.indexOf(c.id))});}}
  void this.social(c).catch(()=>this.fail(c,Error('Friend data unavailable')));
  return c;
 }
 async social(c){
  if(this.clients.get(c.id)!==c)return;
  const [friends,invites,recent]=await Promise.all([this.store.friends(c.id),this.store.invites(c.id),this.store.recent(c.id)]);
  if(this.clients.get(c.id)!==c)return;c.friends=friends;c.invites=invites;this.spectators.refresh(c);
  this.send(c,{type:'social',friends:friends.map(f=>({...f,live:f.state==='accepted'?this.spectators.presence(f.id):undefined})),invites,recent});
 }
 async dashboard(c){const data=await this.store.dashboard(c.id);this.send(c,{type:'dashboard',data,serverNow:this.clock()});return data;}
 receive(c,raw){
  if(this.clients.get(c.id)!==c||this.closed)return;
  let m;try{const s=typeof raw==='string'?raw:String(raw);if(s.length>16384)throw Error('Message too large');m=JSON.parse(s);if(!m||typeof m!=='object'||Array.isArray(m)||typeof m.type!=='string')throw Error('Invalid message');}catch(e){this.fail(c,e);return;}
  const now=this.clock();if(now-c.rateAt>=1000){c.rateAt=now;c.rate=0;}if(++c.rate>80){c.socket.close(1008,'Rate limit');return;}
  c.last=now;this.registry.heartbeat(c.id);
  if(m.type==='ping'){this.send(c,{type:'pong',...(Number.isFinite(m.stamp)?{stamp:m.stamp}:{})});return;}
  if(m.type==='parity'){c.parity=true;c.netVersion=m.netVersion===1?1:0;return;}
  if(m.type==='spectator-preference'){try{this.spectators.preference(c,m.allowed);}catch(e){this.fail(c,e);}return;}
  if(m.type==='spectator-leave'){this.spectators.leave(c);return;}
  if(m.type==='spectator-meta'||m.type==='spectator-state'||m.type==='spectator-end'){try{if(m.type==='spectator-meta')Promise.resolve(this.spectators.offlineMeta(c,m)).catch(e=>this.fail(c,e));else if(m.type==='spectator-state')this.spectators.offlineState(c,m);else this.spectators.offlineEnd(c,m);}catch(e){this.fail(c,e);}return;}
  if(this.spectators.watching.has(c.id)&&!['spectator-join','social','dashboard'].includes(m.type))return;
  if(m.type==='kit'){const r=this.rooms.get(this.registry.byAccount.get(c.id));if(r?.kitSelection&&!r.finishing&&r.record.id===m.matchId&&choose(r.kitSelection,r.record.users.indexOf(c.id),m.id,now))this.broadcast(r,{type:'kit-update',matchId:r.record.id,kit:selectionPacket(r.kitSelection,now)});return;}
  if(m.type==='ready'){const r=this.rooms.get(this.registry.byAccount.get(c.id));if(r&&!r.finishing)r.ready.add(c.id);return;}
  if(m.type==='half-ready'){const r=this.rooms.get(this.registry.byAccount.get(c.id));if(r&&!r.finishing&&r.started&&r.authority.readyHalf(r.record.users.indexOf(c.id)))this.snapshot(r);return;}
  if(m.type==='skipReplay'){const r=this.rooms.get(this.registry.byAccount.get(c.id));if(r&&!r.finishing)r.authority.skipReplay(r.record.users.indexOf(c.id));return;}
  if(m.type==='activity'){try{this.registry.setActivity(c.id,m.activity);if(m.activity===null){const s=this.spectators.streams.get('offline:'+c.id);if(s&&!s.final)this.spectators.closeStream(s,'Match beendet.');}}catch(e){this.fail(c,e);}return;}
  if(m.type==='cancel'){c.token++;this.registry.cancel(c.id);this.send(c,{type:'queue',active:false});return;}
  if(m.type==='move'||m.type==='controls'||m.type==='action'){
   const r=this.rooms.get(this.registry.byAccount.get(c.id));if(!r||r.finishing||!r.started)return;
   const side=r.record.users.indexOf(c.id);
   if(m.inputSeq!==undefined){
    if(m.matchId!==r.record.id||!Number.isSafeInteger(m.inputSeq)||m.inputSeq<=0)return;
    if(c.inputRoom!==r.record.id){c.inputRoom=r.record.id;c.lastInput=0;}
    if(m.inputSeq<=c.lastInput)return;
   }
   if(m.type==='action'){if(now-c.actionAt>=1000){c.actionAt=now;c.actions=0;}if(++c.actions>14)return;}
   try{this.transportMetrics.inputs++;if(r.authority.input(side,m)&&m.inputSeq!==undefined)c.lastInput=m.inputSeq;}catch(e){this.fail(c,e);}return;
  }
  if(m.type==='forfeit'){
   const r=this.rooms.get(this.registry.byAccount.get(c.id));if(r&&!r.finishing)this.finish(r,{forfeit:c.id});return;
  }
  if(c.busy){if(m.type==='queue'&&!this.registry.queue.has(c.id))this.send(c,{type:'queue',active:false});this.fail(c,Error('Previous request still processing'));return;}
  c.busy=true;void this.command(c,m).catch(e=>{this.log('v40_command_error',{type:m.type,code:e.code||e.reason||'rejected'});if(m.type==='queue'&&!this.registry.queue.has(c.id))this.send(c,{type:'queue',active:false});this.fail(c,e.code?Error('Operation failed'):e);}).finally(()=>{c.busy=false;});
 }
 async command(c,m){
  switch(m.type){
   case 'spectator-join':return this.spectators.join(c,m.target);
   case 'dashboard':return this.dashboard(c);
   case 'social':return this.social(c);
   case 'search':return this.send(c,{type:'search',results:await this.store.search(c.id,m.name)});
   case 'friend':{
    await this.store.friend(c.id,m.target,m.action);await this.social(c);const other=this.clients.get(m.target);if(other)await this.social(other);return;
   }
   case 'invite':{
    if(!this.clients.has(m.target)||this.registry.status(m.target).status!=='online'||this.registry.status(c.id).status!=='online')throw Error('Friend not available');
    await this.store.prepareLineup?.(c.id,m.revision);await this.store.invite(c.id,m.target);await this.social(c);const other=this.clients.get(m.target);if(other)await this.social(other);return;
   }
   case 'inviteResponse':{
    if(this.draining&&m.action==='accept')throw Error('Server in Wartung');
    if(m.action==='accept'&&this.rooms.size>=this.config.matchmaking.maxMatches)throw Error('Server match capacity reached');
    const invitation=c.invites.find(i=>i.id===m.id);if(!invitation)throw Error('Refresh invitations');
    if(m.action==='accept'&&(!this.clients.has(invitation.sender)||this.registry.status(invitation.sender).status!=='online'||this.registry.status(c.id).status!=='online'))throw Error('Friend unavailable');
    this.pendingStarts++;try{
    if(m.action==='accept')await this.store.prepareLineup?.(c.id,m.revision);
    if(this.draining&&m.action==='accept')throw Error('Server in Wartung');
    const record=await this.store.respondInvite(c.id,m.id,m.action);
    if(record)await this.launch(record);
    }finally{this.pendingStarts--;}
    await this.social(c);const other=this.clients.get(invitation.sender===c.id?invitation.recipient:invitation.sender);if(other)await this.social(other);return;
   }
   case 'enter':await this.store.enter(c.id);return this.dashboard(c);
   case 'finishPlayoffs':await this.store.finishPlayoffs(c.id);return this.dashboard(c);
   case 'claim':{
    const result=await this.store.claim(c.id,m.kind,m.period,m.revision);this.send(c,{type:'claimed',result});return;
   }
   case 'queue':{
    if(this.draining)throw Error('Server in Wartung');
    if(!MODES.has(m.mode)||this.registry.byAccount.has(c.id))throw Error('Invalid queue mode');
    const token=++c.token;await this.store.prepareLineup?.(c.id,m.revision);const d=await this.store.dashboard(c.id);
    if(!R.canPlay(m.mode,d.entry,d.period,this.config))throw Error('Mode unavailable');
    if(this.clients.get(c.id)!==c||token!==c.token)return;
    if(this.draining)throw Error('Server in Wartung');this.registry.enqueue(c.id,m.mode,d.profile.division);this.send(c,{type:'queue',active:true,mode:m.mode});void this.pump();return;
   }
   default:throw Error('Unsupported request');
  }
 }
 async pump(){
  if(this.pumping||this.closed||this.draining)return;this.pumping=true;
  try{
   let pair;while(!this.draining&&(pair=this.registry.nextPair())){
    const cs=pair.users.map(id=>this.clients.get(id));if(cs.some(x=>!x)){for(const id of pair.users)this.registry.cancel(id);continue;}
    const tokens=cs.map(x=>x.token);for(const id of pair.users)this.registry.cancel(id);
    try{
     const record=await this.store.begin(pair.users,pair.mode);
     if(cs.some((c,i)=>this.clients.get(c.id)!==c||c.token!==tokens[i])){await this.store.settle(record.id,[0,0],{abandon:true});for(const c of cs)this.send(c,{type:'queue',active:false});continue;}
     await this.launch(record);
    }catch(e){for(const c of cs){this.send(c,{type:'queue',active:false});this.fail(c,e.account&&e.account!==c.id?Error('Die Startelf deines Gegners konnte nicht bestätigt werden. Bitte suche erneut.'):e.code?Error('Match creation failed'):e);}}
   }
  }finally{this.pumping=false;}
 }
 startPacket(c,r){const side=r.record.users.indexOf(c.id);this.send(c,{type:'match',room:{id:r.record.id,mode:r.record.mode,side,names:r.names,squads:r.squads,minutes:this.minutes,waiting:!r.started,kit:r.kitSelection?selectionPacket(r.kitSelection,this.clock()):r.finalKit||null,kitPending:!!r.kitSelection}});}
 async launch(record){
  try{
   if(this.closed||record.users.some(id=>!this.clients.has(id)||this.registry.activity.has(id)||this.spectators.watching.has(id)))throw Error('Opponent disconnected');
   const squads=record.clubs.map(c=>rosterFromState(this.catalog,c.state));
   const kits=this.customization?await this.customization.pair(record.users):null;
   if(this.closed||record.users.some(id=>!this.clients.has(id)))throw Error('Opponent disconnected');
   const authority=new AuthorityMatch(this.make,{mode:record.mode,home:squads[0].players,away:squads[1].players,formation:squads[0].formation,awayFormation:squads[1].formation,minutes:this.minutes,difficulty:3,zoom:2.05,autoSwitch:true,onlineAutoSwitch:squads.map(s=>s.autoSwitch),decisive:record.mode==='playoffs'||record.mode==='finals'});
   this.registry.begin(record.id,record.users,record.mode);
   // Do not retain complete save state or credentials in active match memory.
   const room={snapshotSlot:this.snapshotSlot++%3,record:{id:record.id,mode:record.mode,users:record.users},names:record.clubs.map(x=>x.name),squads,authority,created:this.clock(),ready:new Set(record.users.filter(id=>!this.clients.get(id)?.parity)),started:false,finishing:false,pending:null,retryAt:0,lastSnapshot:null};
   if(kits)room.kitSelection=makeSelection(kits,this.clock());
   room.started=!room.kitSelection&&room.ready.size===2;this.rooms.set(record.id,room);
   for(const id of record.users){const c=this.clients.get(id);c.token++;this.send(c,{type:'queue',active:false});this.startPacket(c,room);}
   this.snapshot(room);
  }catch(e){await this.store.settle(record.id,[0,0],{abandon:true});this.registry.finish(record.id);throw e;}
 }
 snapshot(room){
  const s=room.authority.snapshot();s.waiting=!room.started;s.tick=this.frame;
  s.inputAck=room.record.users.map(id=>{const c=this.clients.get(id);return c?.inputRoom===room.record.id?c.lastInput:0;});room.lastSnapshot=s;room.lastSnapshotFrame=this.frame;
  const cadence=s.onHalf?12:3,slot=room.snapshotSlot??0;
  room.nextSnapshotFrame=this.frame+1+(slot-(this.frame+1)%cadence+cadence)%cadence;
  this.registry.update(room.record.id,s.score,Math.min(120,s.time/s.maxTime*90));
  const start=performance.now(),cache=new Map();
  this.transportMetrics.snapshots++;
  for(let side=0;side<2;side++){
   const client=this.clients.get(room.record.users[side]);if(!client)continue;
   const data=snapshotFor(s,side),compact=client.netVersion===1;
   const key=(data===s?'shared':side)+':'+compact,packet={type:'snapshot',data};
   let payload=cache.get(key);
   if(!payload){payload=snapshotPayload(packet,compact);cache.set(key,payload);this.transportMetrics.bytes+=Buffer.byteLength(payload);}
   // Movement is replaceable. Queue a snapshot reliably when match events or
   // possession change so subsequent movement cannot overtake the transition.
   const last=client.lastTransition;
   const event=s.events?.at(-1)?.id??0;
   const transition=!last||last.room!==room.record.id||last.event!==event||last.owner!==s.ball.owner||last.half!==s.onHalf;
   if(this.send(client,packet,!transition,payload)&&transition)client.lastTransition={room:room.record.id,event,owner:s.ball.owner,half:s.onHalf};
  }
  this.transportMetrics.serializedMs+=performance.now()-start;this.spectators.capture(room,s);
 }
 finish(room,options={}){
  if(room.finishing)return;room.finishing=true;
  const result=room.authority.result;
  room.pending={score:result?.score??[...room.authority.game.score],options:{...options,shootout:result?.shootout??null,seasonStats:result?room.authority.seasonObserver?.snapshot():null,seasonStartedAt:room.created}};
  this.spectators.finish(room);void this.persistResult(room);
 }
 async persistResult(room){
  if(!room.pending||room.saving)return;room.saving=true;
  try{
   const r=await this.store.settle(room.record.id,room.pending.score,room.pending.options);
   this.broadcast(room,{type:'result',data:r.duplicate&&!r.rewards?{duplicate:true}:{...r,presentation:room.authority.matchPresentation()}});
   this.rooms.delete(room.record.id);this.registry.finish(room.record.id);
   for(const id of room.record.users){const c=this.clients.get(id);if(c){void this.dashboard(c).catch(()=>{});void this.social(c).catch(()=>{});}}
  }catch(e){room.retryAt=this.clock()+3000;this.log('v40_settlement_retry',{code:e.code||'unknown'});}
  finally{room.saving=false;}
 }
 noteScheduler(gapMs,steps,discardedMs){if(!this.rooms.size)return;const m=this.transportMetrics;m.schedulerMaxGapMs=Math.max(m.schedulerMaxGapMs,gapMs);m.burstTicks+=Math.max(0,steps-1);m.discardedWallMs+=discardedMs;}
 tick(emit=true){
  if(this.closed)return;
  this.frame++;if(!this.rooms.size){if(emit)this.spectators.flush();return;}const started=performance.now();
  const now=this.clock();
  for(const room of this.rooms.values()){
   if(room.finishing){if(!room.saving&&now>=room.retryAt)void this.persistResult(room);continue;}
   // Bounded session lifetime; no reward if server cannot complete a match.
   if(now-room.created>30*60000){this.finish(room,{abandon:true});continue;}
   if(room.kitSelection){if(now<room.kitSelection.deadline)continue;room.finalKit=selectionPacket(room.kitSelection,now);room.kitSelection=null;room.started=true;this.broadcast(room,{type:'kit-final',matchId:room.record.id,kit:room.finalKit});this.snapshot(room);}
   if(this.registry.matches.get(room.record.id)?.disconnected.size)continue;
   if(!room.started){if(room.ready.size===2||now-room.created>=15000){room.started=true;this.snapshot(room);}else{if(this.frame%6===0)this.snapshot(room);continue;}}
   try{
    const wasHalf=room.authority.game.onHalf;room.authority.tick(now);
    if(room.authority.result||wasHalf!==room.authority.game.onHalf||(emit&&this.frame>=(room.nextSnapshotFrame??0)))this.snapshot(room);
    if(room.authority.result)this.finish(room);
   }catch(e){this.log('v40_engine_error',{code:e.name||'error'});this.finish(room,{abandon:true});}
  }
  const elapsed=performance.now()-started,m=this.transportMetrics;if(this.localMetrics){this.localMetrics.ticks++;this.localMetrics.tickMs+=elapsed;}m.ticks++;m.tickMs+=elapsed;m.maxTickMs=Math.max(m.maxTickMs,elapsed);if(elapsed>16.667)m.ticksOver16ms++;if(this.frame%3600===0&&m.snapshots){this.log('v4651_transport',{...m,rooms:this.rooms.size,meanSnapshotBytes:Math.round(m.bytes/m.snapshots),meanTickMs:m.tickMs/m.ticks});this.transportMetrics=freshMetrics();}if(emit)this.spectators.flush();
 }
 async sweep(){
  if(this.sweepBusy||this.closed)return;this.sweepBusy=true;
  try{
   for(const c of this.clients.values()){
    const now=this.clock();
    if(now-c.last>this.config.matchmaking.presenceTimeoutMs){c.socket.close(1001,'Heartbeat timeout');continue;}
    if(now-c.verified>60000){c.verified=now;try{if(!await c.verify())c.socket.close(1008,'Session expired');}catch{c.socket.close(1013,'Authentication unavailable');}}
    this.send(c,{type:'presence',friends:c.friends.filter(f=>f.state==='accepted').map(f=>({id:f.id,live:this.spectators.presence(f.id)}))},true);
   }
   const before=[...this.registry.queue.keys()];this.registry.sweep();
   for(const id of before)if(!this.registry.queue.has(id))this.send(this.clients.get(id),{type:'queue',active:false,timeout:true});
   for(const e of this.registry.expired()){const room=this.rooms.get(e.id);if(room&&!room.finishing)this.finish(room,e.forfeit?{forfeit:e.forfeit}:{abandon:true});}
   await this.pump();
  }finally{this.sweepBusy=false;}
 }
 close(){this.closed=true;this.spectators.dispose();for(const c of this.clients.values())c.socket.close(1001,'Server restart');this.clients.clear();}
}
