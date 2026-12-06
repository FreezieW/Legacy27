import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {compileOnlineEngine,AuthorityMatch} from '../server/v40/authority.mjs';
import '../server/v40/parity.js';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),html=gameplayV41Html(repairMatchStart(source));
const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
const ctx={},canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?ctx:null},win={devicePixelRatio:1};
new Function('window','document','GameData','performance','requestAnimationFrame','console',html.slice(start,end))(win,{getElementById:()=>canvas},{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});
const make=compileOnlineEngine(source),dt=1/60;
function create(online,pac=85,dri=80,sho=84){
 const roster=Array.from({length:22},(_,i)=>({id:'v437-'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:pac,SHO:sho,PAS:82,DRI:dri,DEF:79,PHY:83,REF:80},ovr:81,height:182,skills:4}));
 const opts={home:roster.slice(0,11),away:roster.slice(11),formation:'4-3-3',awayFormation:'4-3-3',minutes:2,difficulty:3};
 return online?make(opts,{}):new win.LegacyMatch(canvas,opts,{});
}
function setup(g,side=0,x=-28,z=0){
 const i=side*11+9,p=g.players[i],dir=side?-1:1;
 g.restart=null;g.goalFlow=null;g.paused=false;if(g.controllers)g.controllers[side].active=i;else g.active=i;
 for(let j=0;j<22;j++){let q=g.players[j];q.x=j<11?-48:48;q.z=(j%11-5)*2+17;q.vx=q.vz=0;}
 Object.assign(p,{x:dir*x,z,face:dir*Math.PI/2,stamina:1,v41Touch:0,v41Sprint:false});
 Object.assign(g.ball,{owner:i,from:i,x:p.x,z:p.z,y:.23,lock:0,vx:0,vy:0,vz:0,spin:0,v41Loose:null,v41Flight:null,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null});g.lastTouchPlayer=i;g.lastTouchTeam=side;
 return {p,i,dir};
}
const as=(g,side,f)=>g.controllers?g.withTeam(side,f):f();
const fixed=(v,f)=>{const prev=Math.random;Math.random=()=>v;try{return f();}finally{Math.random=prev;}};
function controls(g,side,x,z,sprint){as(g,side,()=>{g.stick={x,z};g.sprint=sprint;g.updateUser(dt);});}
function step(g,side,x,z,sprint){controls(g,side,x,z,sprint);for(const q of g.players)q.v41Touch=Math.max(0,(q.v41Touch||0)-dt);g.movePlayers(dt);g.moveBall(dt);g.updateStandingTackles(dt);g.updateSlides(dt);g.checkPossession(dt);}
let trials=0,touches=0;
for(const online of [false,true])for(const side of online?[0,1]:[0])for(const pac of [45,70,95])for(const dri of [45,75,95])for(const variant of [0,1,2]){
 const g=create(online,pac,dri),{p,i,dir}=setup(g,side);let count=0,loose=false;
 for(let t=0;t<270;t++){
  let x=dir,z=0,sprint=true;
  if(variant===1){if(t>=75&&t<130){x=0;z=-1;}else if(t>=130&&t<205){x=-dir;z=0;}else if(t>=205){x=0;z=1;}}
  if(variant===2){if(t>=65&&t<80){x=0;sprint=false;}else if(t>=100&&t<145){sprint=false;}else if(t>=175&&t<230){x=-dir;}else if(t>=230){x=0;z=-1;}}
  step(g,side,x,z,sprint);
  const l=g.ball.v41Loose;
  assert(g.ball.owner===i||l?.index===i,'unforced loss '+JSON.stringify({online,side,pac,dri,variant,t,owner:g.ball.owner,d:Math.hypot(p.x-g.ball.x,p.z-g.ball.z),l}));
  assert(Math.hypot(p.x-g.ball.x,p.z-g.ball.z)<1.9,'bounded foot separation');
  if(l&&!loose)count++;loose=!!l;
 }
 assert(count>=3,'repeated genuine free touches');touches+=count;trials++;
}
for(const online of [false,true])for(const side of online?[0,1]:[0]){
 const g=create(online),{p,i,dir}=setup(g,side,10);
 // A real defender physically reaches the loose ball before the runner.
 for(let t=0;t<120&&!g.ball.v41Loose;t++)step(g,side,dir,0,true);
 assert(g.ball.v41Loose);
 const j=(1-side)*11+5,q=g.players[j];q.x=g.ball.x;q.z=g.ball.z;g.checkPossession(dt);assert.equal(g.ball.owner,j);assert.equal(g.ball.v41Loose,null);
 const h=create(online),a=setup(h,side,10);for(let t=0;t<120&&!h.ball.v41Loose;t++)step(h,side,a.dir,0,true);
 const defender=h.players[j];defender.x=h.ball.x;defender.z=h.ball.z+.5;
 assert(h.startStandingTackle(defender,a.p));fixed(0,()=>h.updateStandingTackles(.12));assert.equal(h.ball.owner,j);assert.equal(h.ball.v41Loose,null);
 // Pass/shot queued during actual sprint touch; take the next physical contact.
 for(const action of ['pass','shoot']){
  const k=create(online),v=setup(k,side,15);for(let t=0;t<120&&!k.ball.v41Loose;t++)step(k,side,v.dir,0,true);
  as(k,side,()=>k.action(action,.65,action==='shoot'?'right':''));
  if(as(k,side,()=>k.inputBuffer)){
   assert.equal(as(k,side,()=>k.inputBuffer).act,action);
   for(let t=0;t<40&&k.ball.owner!==v.i;t++)step(k,side,v.dir,0,true);
   assert.equal(k.ball.owner,v.i);as(k,side,()=>{const q=k.inputBuffer;k.inputBuffer=null;k.action(q.act,q.power,q.swipe);});
  }else assert.equal(k.ball.v41Loose,null,'immediate physical action');
  assert.equal(k.ball.owner,null);if(action==='shoot')assert.equal(k.lastShotData.variant,'lowDriven');else assert(k.ball.passTravel);
 }
}
for(const distance of [8,16,30,42])for(const power of [.22,.55,.95])for(const z of [0,8]){
 const a=create(false),b=create(true);setup(a,0,60-distance,z);setup(b,0,60-distance,z);
 fixed(.61,()=>a.action('shoot',power,'right'));fixed(.61,()=>b.withTeam(0,()=>b.action('shoot',power,'right')));
 assert.equal(a.lastShotData.variant,'lowDriven');assert.equal(a.players[9].v41Pose.kind,'lowDriven');
 assert.deepEqual([a.ball.vx,a.ball.vy,a.ball.vz,a.ball.shotPhysics],[b.ball.vx,b.ball.vy,b.ball.vz,b.ball.shotPhysics]);
 let peak=0;for(let t=0;t<120;t++){a.moveBall(dt);b.moveBall(dt);peak=Math.max(peak,a.ball.y);assert.deepEqual([a.ball.x,a.ball.y,a.ball.z],[b.ball.x,b.ball.y,b.ball.z]);}
 assert(peak<.30,'low drive remains flat');
}
const powerShot=(power)=>{const g=create(false);setup(g,0,42);fixed(.5,()=>g.action('shoot',power,'right'));return Math.hypot(g.ball.vx,g.ball.vz);};
assert(powerShot(.95)>powerShot(.22));
for(const [swipe,kind] of [['','normal'],['left','power'],['up','chip'],['down','finesse']]){const g=create(false);setup(g,0,42);g.action('shoot',.6,swipe);assert.equal(g.pendingShot?.variant||g.lastShotData.variant,kind);}
const keeper=create(false);setup(keeper,0,50);const k=keeper.players[11];k.x=55;k.z=0;k.diveTimer=0;Object.assign(keeper.ball,{owner:null,x:55,z:0,y:.24,vx:24,vy:0,vz:0,saveBlockedBy:-1,shotPhysics:{variant:'lowDriven'}});fixed(0,()=>keeper.resolveKeepers(dt));assert.equal(keeper.saves[1],1);
const miss=create(false);setup(miss,0,50);const m=miss.players[11];m.x=55;m.z=0;m.diveTimer=0;Object.assign(miss.ball,{owner:null,x:55,z:2,y:.24,vx:24,vy:0,vz:0,saveBlockedBy:-1,shotPhysics:{variant:'lowDriven'}});fixed(0,()=>miss.resolveKeepers(dt));assert.equal(miss.saves[1],0);
const from=html.indexOf('function endAction('),to=html.indexOf('\nfor(let type',from),handler=html.slice(from,to);
for(const [dx,dy,want] of [[40,0,'right'],[12,0,''],[-40,0,'left'],[0,-40,'up'],[0,40,'down'],[0,0,'']]){
 const calls=[],btn={classList:{remove(){}},dataset:{}};new Function('game','pointerActions','currentShoot','endCharge','performance','clamp','e',handler+'\nendAction(e);')({paused:false,action:(...v)=>calls.push(v)},new Map([[1,{a:'shoot',btn,x:0,y:0,t:0}]]),null,()=>{},{now:()=>420},(v,a,b)=>Math.max(a,Math.min(v,b)),{pointerId:1,clientX:dx,clientY:dy,type:'pointerup'});assert.equal(calls[0][2],want);
}
assert(html.includes('drag-right')&&html.includes('data-drag="lowDriven"'));
console.log('V43.7: '+trials+' multi-speed/direction sprint trials, '+touches+' repeat touches; both authority sides, interception, standing tackle, action buffer, shot power/distance/angle/height parity, keeper contact and gestures passed');

 // Full real engine tick with opponents isolated, over most of a pitch.
 for(const online of [false,true])for(const side of online?[0,1]:[0]){
  const g=create(online,95,85),{p,i,dir}=setup(g,side,-40,-10);g.updateAI=()=>{};
  for(const q of g.players)if(q!==p){q.x=0;q.z=26+(q.index%3)*2;}
  as(g,side,()=>{g.stick={x:dir,z:0};g.sprint=true;});
  let contacts=0,loose=false;for(let t=0;t<660;t++){
   g.tick(dt);assert(g.ball.owner===i||g.ball.v41Loose?.index===i,'long full-tick unforced loss at '+t);
   if(g.ball.v41Loose&&!loose)contacts++;loose=!!g.ball.v41Loose;
  }
  assert(contacts>=10);assert(Math.abs(p.x-dir*(-40))>50,'long sprint crosses >50m');
 }
 // First touch and controlled sprint, normal dribble under pressure.
 for(const online of [false,true]){
  const g=create(online),{p,i,dir}=setup(g,0,4);
  g.ball.owner=null;g.ball.x=p.x-.4;g.ball.z=p.z;g.ball.lock=0;g.receiveBall(i);
  for(let n=0;n<100;n++)step(g,0,dir,0,true);
  assert(g.ball.owner===i||g.ball.v41Loose?.index===i);
  for(let n=0;n<30;n++)step(g,0,dir,0,false);assert.equal(g.ball.owner,i);
  const q=g.players[15];q.x=p.x+.7;q.z=p.z+.5;q.vx=q.vz=0;
  step(g,0,dir,0,false);assert.equal(g.ball.owner,i);
  q.x=g.ball.x;q.z=g.ball.z+.4;assert(g.startStandingTackle(q,p));fixed(0,()=>g.updateStandingTackles(.12));assert.equal(g.ball.owner,15);
 }
 // Authoritative packet and mirrored client view carry the same physical ball.
 for(const side of [0,1]){
  const m=new AuthorityMatch(make,create(true).opts),g=m.game,{i,dir}=setup(g,side,-25);g.updateAI=()=>{};
  m.input(side,{type:'controls',x:dir,z:0,keys:0,sprint:true,second:false,charge:0});
  let loose;for(let t=0;t<120&&!loose;t++){m.tick();const s=m.snapshot();if(s.ball.v41Loose)loose=s;}
  assert(loose);const mirror=globalThis.LegacyParity.project(loose,1);
  assert.equal(loose.ball.owner,null);assert.equal(loose.ball.v41Loose.index,i);assert.equal(mirror.ball.v41Loose.index,(i+11)%22);
  assert.equal(mirror.ball.x,-loose.ball.x);assert.equal(mirror.ball.v41Loose.dx,-loose.ball.v41Loose.dx);
  let controlled;for(let t=0;t<60&&!controlled;t++){m.tick();const s=m.snapshot();if(s.ball.owner===i)controlled=s;}
  assert(controlled);assert.equal(globalThis.LegacyParity.project(controlled,1).ball.owner,(i+11)%22);
  m.input(side,{type:'action',action:'shoot',power:.65,swipe:'right'});
  const shot=m.snapshot();assert.equal(shot.ball.owner,null);assert.equal(shot.players[i].v41Pose.kind,'lowDriven');assert(shot.ball.y<.3);
 }
 // Fixed RNG exposes the effect of shooting quality, pressure and poor orientation.
 function qualityShot(sho,pressure,face,speed){
  const g=create(false,85,80,sho),{p}=setup(g,0,42);
  p.face=face;p.vx=speed;if(pressure){g.players[15].x=p.x+.5;g.players[15].z=p.z+.3;}
  fixed(.99,()=>g.action('shoot',.7,'right'));return {speed:Math.hypot(g.ball.vx,g.ball.vz),target:g.ball.shotPhysics.targetZ};
 }
 const good=qualityShot(95,false,Math.PI/2,0),poor=qualityShot(45,false,Math.PI/2,0),press=qualityShot(95,true,-Math.PI/2,-5);
 assert(good.speed>poor.speed);assert(press.speed<good.speed);assert(press.target>good.target);
 console.log('V43.7 long full-tick sprints, receive-to-sprint, pressure/tackle, canonical input and mirrored snapshots, shot attributes/pressure/facing passed');

 // Normal dribbling has alternating near-foot contacts, not a constant sliding offset.
 const gait=create(false),gp=setup(gait,0,-12);let min=Infinity,max=-Infinity;
 for(let t=0;t<150;t++){step(gait,0,1,0,false);assert.equal(gait.ball.owner,gp.i);assert(Math.hypot(gp.p.x-gait.ball.x,gp.p.z-gait.ball.z)<1.1);if(t>30){const dz=gait.ball.z-gp.p.z;min=Math.min(min,dz);max=Math.max(max,dz);}}
 assert(max-min>.08,'alternating foot contact');
 console.log('V43.7 alternating normal dribble contact and immediate physical actions passed');

 // Real localhost sockets with the production authority, validation and snapshot format.
 // The fixture controls initial positions; full authenticated gateway/network is separately
 // exercised by preflight-v40 and the isolated V42/V43.6 app integration.
 const {WebSocketServer,WebSocket}=await import('ws');
 const {once}=await import('node:events');
 const wsServer=new WebSocketServer({host:'127.0.0.1',port:0});
 await once(wsServer,'listening');
 const clients=[],peers=new Map(),network=new AuthorityMatch(make,create(true).opts),ng=network.game;
 const packet=(socket,match)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{socket.off('message',on);reject(Error('V43.7 socket fixture timeout'));},4000);
  function on(raw){const message=JSON.parse(String(raw));if(match(message)){clearTimeout(timer);socket.off('message',on);resolve(message);}}
  socket.on('message',on);
 });
 wsServer.on('connection',(peer,req)=>{
  const side=Number(new URL(req.url,'http://fixture').searchParams.get('side'));peers.set(side,peer);
  peer.on('message',raw=>{const message=JSON.parse(String(raw));network.input(side,message.input);peer.send(JSON.stringify({ack:message.id}));});
 });
 let requestId=0;
 const input=async(side,action)=>{const id=++requestId,ack=packet(clients[side],m=>m.ack===id);clients[side].send(JSON.stringify({id,input:action}));await ack;};
 const publish=async()=>{
  const snap=network.snapshot(),pending=clients.map(c=>packet(c,m=>m.seq===snap.seq)),wire=JSON.stringify(snap);
  for(const peer of peers.values())peer.send(wire);
  const [a,b]=await Promise.all(pending);assert.deepEqual(a,b);return a;
 };
 try{
  for(const side of [0,1]){const ws=new WebSocket('ws://127.0.0.1:'+wsServer.address().port+'/?side='+side);clients.push(ws);await once(ws,'open');}
  const runner=setup(ng,0,-24);ng.updateAI=()=>{};
  await input(0,{type:'controls',x:1,z:0,keys:0,sprint:true,second:false,charge:0});
  let loose;for(let t=0;t<150&&!loose;t++){network.tick();if(ng.ball.v41Loose)loose=await publish();}
  assert(loose?.ball.v41Loose?.index===runner.i&&loose.ball.owner===null);
  const prior={x:ng.ball.x,z:ng.ball.z};
  // Defender claims the same freely rolling ball; no coordinate jump at takeover.
  const defender=ng.players[15];defender.x=ng.ball.x;defender.z=ng.ball.z;network.tick();
  const taken=await publish();assert.equal(taken.ball.owner,15);assert.equal(taken.ball.v41Loose,null);assert(Math.hypot(taken.ball.x-prior.x,taken.ball.z-prior.z)<.6);
  setup(ng,1,25);await input(0,{type:'controls',x:0,z:0,keys:0,sprint:false,second:false,charge:0});
  await input(1,{type:'action',action:'shoot',power:.65,swipe:'right'});
  const shot=await publish();assert.equal(shot.ball.owner,null);assert.equal(shot.players[20].v41Pose.kind,'lowDriven');assert(shot.ball.y<.3);
 }finally{
  for(const ws of clients)ws.terminate();for(const peer of peers.values())peer.terminate();
  await new Promise(resolve=>wsServer.close(resolve));
 }
 console.log('V43.7 actual localhost WebSocket input, identical two-client self-touch/takeover/low-drive packets passed');
