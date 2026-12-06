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
function fixture(online,team=0,half=2,minute=91){
 const g=create(online),{i,dir}=setup(g,team,28,2);
 g.half=half;g.halfSeconds=120;g.seconds=minute/45*g.halfSeconds;g.v439Clock=null;g.v439Shot=null;g.v439Drama=null;g.v439Rebound=null;
 g.updateAI=()=>{};g.updateUser=()=>{};g.movePlayers=()=>{};
 for(const p of g.players)if(p!==g.players[i]){p.x=p.team===team?-20*dir:45*dir;p.z=(p.index-5)*3+20;}
 g.players[(1-team)*11].x=dir*57;g.players[(1-team)*11].z=0;
 if(half<=2){g.v439ClockPacket();g.v439Clock.lost=4*g.halfSeconds/45;g.v439Clock.added=4;g.v439Clock.announced=minute>=half*45;}
 return {g,i,dir,team};
}
function launch(c,variant='normal'){fixed(.5,()=>as(c.g,c.team,()=>c.g.releaseShot(c.i,.65,variant)));}
function ticks(g,n){for(let i=0;i<n;i++)fixed(.5,()=>g.tick(dt));}
function stateBall(g){return ['x','y','z','vx','vy','vz','spin','owner','shotPhysics'].map(k=>g.ball[k]);}
for(const online of [false,true])for(const team of [0,1]){
 for(const [half,minute,expected] of [[2,89,false],[1,47,false],[2,91,true],[2,95,true],[3,100,false]]){
  const c=fixture(online,team,half,minute);launch(c);assert.equal(!!c.g.v439Drama,expected);assert.equal(c.g.v439Rate(),expected?.3:1);
 }
 for(const variant of ['normal','finesse','power','chip','lowDriven']){
  const a=fixture(online,team,2,91),b=fixture(online,team,2,89);launch(a,variant);launch(b,variant);
  assert(a.g.v439Drama);assert.equal(a.g.v439Drama.variant,variant);assert.deepEqual(stateBall(a.g),stateBall(b.g));
  for(let n=0;n<40;n++){fixed(.5,()=>a.g.tick(dt));fixed(.5,()=>b.g.tick(dt));assert.deepEqual(stateBall(a.g),stateBall(b.g));}
 }
 for(const kind of ['header','volley']){
  const c=fixture(online,team);Object.assign(c.g.ball,{owner:null,x:c.g.players[c.i].x,z:c.g.players[c.i].z,y:kind==='header'?1.8:1,vy:-.3,vx:3*c.dir,lock:0});
  fixed(.5,()=>as(c.g,team,()=>c.g.v41Direct(c.g.players[c.i],.65,'',kind)));assert.equal(c.g.v439Drama?.variant,kind);
 }
 {const c=fixture(online,team);launch(c);const g=c.g;Object.assign(g.ball,{x:c.dir*61,z:0,y:.3});g.checkGoalAndOut();assert.equal(g.score[team],1);assert.equal(g.v439Drama,null);assert(g.goalFlow);}
 {const c=fixture(online,team);launch(c);const g=c.g,id=g.v439Drama.id;g.ball.owner=(1-team)*11;g.ball.shotPhysics=null;g.tick(dt);assert.equal(g.v439Drama,null);Object.assign(g.ball,{owner:c.i,x:g.players[c.i].x,z:g.players[c.i].z});launch(c,'finesse');assert(g.v439Drama.id>id);}
 {const c=fixture(online,team);launch(c);const g=c.g;g.ball.shotPhysics=null;g.lastTouchTeam=1-team;g.ball.vx=-c.dir*8;g.tick(dt);assert.equal(g.v439Drama,null);}
 {const c=fixture(online,team);launch(c);const g=c.g;Object.assign(g.ball,{x:c.dir*61,z:10,y:.4});g.checkGoalAndOut();assert(g.restart);assert.equal(g.v439Drama,null);}
 {const c=fixture(online,team);launch(c,'chip');const g=c.g;g.moveBall=()=>{};g.resolveKeepers=()=>{};g.checkPossession=()=>{};g.checkGoalAndOut=()=>{};ticks(g,99);assert.equal(g.v439Drama,null);assert.equal(g.v439Rate(),1);}
}
for(const online of [false,true])for(const half of [1,2]){
 {const c=fixture(online,0,half,half*45-.01),g=c.g;g.v439Clock.lost=0;g.v439Clock.added=0;g.ball.owner=null;g.ball.shotPhysics=null;g.ball.vx=g.ball.vy=g.ball.vz=0;g.checkPossession=()=>{};g.moveBall=()=>{};g.checkGoalAndOut=()=>{};ticks(g,5);assert(half===1?g.onHalf:g.ended);assert.equal(g.v439Clock.added,0);}
 {const c=fixture(online,0,half,half*45-3),g=c.g;g.v439Clock.lost=0;g.v439Clock.added=0;g.restart={type:'freekick',team:0,index:c.i,x:20,z:0,elapsed:1};g.tickRestart=()=>{};ticks(g,160);assert(g.v439Clock.lossBy.foul>2.6);assert(g.v439Clock.lost>2.6);
  g.seconds=half*g.halfSeconds;g.tick(dt);assert(g.v439Clock.added>=1);assert(g.v439TimeLabel().startsWith(half===1?'45:00 +':'90:00 +'));
  g.v439Clock.lost=10000;g.tick(dt);assert.equal(g.v439Clock.added,5);}
 {const c=fixture(online,0,half,half*45+4-.01),g=c.g;launch(c);ticks(g,4);assert(!g.ended&&!g.onHalf);Object.assign(g.ball,{x:61,z:0,y:.3});g.checkGoalAndOut();assert.equal(g.score[0],1);assert(g.goalFlow);g.finishGoalReplay();ticks(g,4);assert(half===1?g.onHalf:g.ended);}
 {const c=fixture(online,0,half,half*45+4),g=c.g,p=g.players[c.i];Object.assign(p,{x:53,z:0,face:Math.PI/2,vx:3});Object.assign(g.ball,{x:53,z:0,owner:c.i});g.moveBall=()=>{};ticks(g,80);assert(half===1?g.onHalf:g.ended);}
}
{const c=fixture(true);launch(c);const g=c.g,start=g.seconds;g.moveBall=()=>{};g.resolveKeepers=()=>{};g.checkPossession=()=>{};g.checkGoalAndOut=()=>{};let count=0;for(let n=0;n<60;n++)if(g.v439WallStep())count++;assert.equal(count,18);assert(Math.abs(g.seconds-start-.3)<1e-7);}
console.log('V43.9 deterministic regulation clock, dynamic 0–5, deadline/final goal, shot variants, both sides, unchanged fixed-step physics, drama ends and 30% scheduler passed');

for(const online of [false,true]){
 // Stoppage accounting uses actual elapsed intervals, including offside, goal replay, cards and long restarts.
 const c=fixture(online,0,1,25),g=c.g;g.v439Clock.lost=0;g.v439Clock.added=0;
 g.restart={type:'freekick',team:0,index:c.i,x:20,z:0,elapsed:1};g.tickRestart=()=>{};
 g.players[c.i].card='yellow';ticks(g,60);assert(Math.abs(g.v439Clock.lossBy.card-1)<1e-6);
 g.players[c.i].card='red';ticks(g,60);assert(Math.abs(g.v439Clock.lossBy.card-2)<1e-6);
 g.restart=null;g.goalFlow={phase:'replay',elapsed:0,team:0,scorer:c.i};g.replayData={frames:[],duration:3};g.applyReplayFrame=()=>{};ticks(g,60);assert(Math.abs(g.v439Clock.lossBy.goal-1)<1e-6);
 g.goalFlow=null;g.replayData=null;g.restart={type:'freekick',team:1,index:12,x:20,z:0,elapsed:1,indirect:true};g.v438Replay={elapsed:0,duration:2.5};ticks(g,60);assert(Math.abs(g.v439Clock.lossBy.offside-1)<1e-6);
 g.v438Replay=null;g.restart={type:'throwin',team:0,index:c.i,x:20,z:0,elapsed:1};ticks(g,60);assert(Math.abs(g.v439Clock.lossBy.restart-1)<1e-6);
 g.continueHalf();assert.equal(g.v439Clock.lost,0);assert.equal(g.seconds,g.halfSeconds);
}
// Real localhost sockets with the authoritative action, fixed-step clock and two identical snapshot streams.
{
 const {WebSocketServer,WebSocket}=await import('ws'),{once}=await import('node:events');
 const wsServer=new WebSocketServer({host:'127.0.0.1',port:0});await once(wsServer,'listening');
 const clients=[],peers=new Map(),network=new AuthorityMatch(make,create(true).opts),c=fixture(true,1),g=network.game;
 g.restart=null;g.goalFlow=null;g.paused=false;g.half=2;g.halfSeconds=120;g.seconds=c.g.seconds;g.v439Clock=structuredClone(c.g.v439Clock);g.updateAI=()=>{};g.updateUser=()=>{};g.movePlayers=()=>{};
 for(let i=0;i<22;i++)Object.assign(g.players[i],{x:c.g.players[i].x,z:c.g.players[i].z,vx:0,vz:0});
 Object.assign(g.ball,c.g.ball);g.lastTouchTeam=1;g.lastTouchPlayer=c.i;g.controllers[1].active=c.i;
 function packet(socket,match){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{socket.off('message',on);reject(Error('V43.9 socket timeout'));},4000);function on(raw){const m=JSON.parse(String(raw));if(match(m)){clearTimeout(timer);socket.off('message',on);resolve(m);}}socket.on('message',on);});}
 wsServer.on('connection',(peer,req)=>{const side=Number(new URL(req.url,'http://fixture').searchParams.get('side'));peers.set(side,peer);peer.on('message',raw=>{const m=JSON.parse(String(raw));network.input(side,m.input);peer.send(JSON.stringify({ack:m.id}));});});
 let id=0;
 async function input(side,action){const n=++id,p=packet(clients[side],m=>m.ack===n);clients[side].send(JSON.stringify({id:n,input:action}));await p;}
 async function publish(){const s=network.snapshot(),pending=clients.map(c=>packet(c,m=>m.seq===s.seq));for(const p of peers.values())p.send(JSON.stringify(s));const [a,b]=await Promise.all(pending);assert.deepEqual(a,b);return a;}
 try{
  for(const side of [0,1]){const socket=new WebSocket('ws://127.0.0.1:'+wsServer.address().port+'/?side='+side);clients.push(socket);await once(socket,'open');}
  await input(1,{type:'action',action:'shoot',power:.6,swipe:'right'});assert(g.v439Drama);
  const a=await publish();assert.equal(a.drama.team,1);assert.equal(a.drama.rate,.3);assert.equal(a.addedTime.added,4);
  const mirror=globalThis.LegacyParity.project(a,1);assert.equal(mirror.drama.team,0);assert.equal(mirror.drama.index,(a.drama.index+11)%22);assert.equal(mirror.drama.x,-a.drama.x);assert.deepEqual(mirror.addedTime,a.addedTime);
  g.moveBall=()=>{};g.resolveKeepers=()=>{};g.checkPossession=()=>{};g.checkGoalAndOut=()=>{};
  await input(0,{type:'controls',x:1,z:0,keys:0,sprint:false,second:false,charge:0});assert.equal(g.controllers[0].stick.x,1);
  for(let i=0;i<60;i++)network.tick();const b=await publish();assert(Math.abs(b.time-a.time-.3)<1e-7);assert(b.drama);
  g.checkGoalAndOut=Object.getPrototypeOf(g).checkGoalAndOut.bind(g);Object.assign(g.ball,{x:-61,z:0,y:.3,owner:null});g.checkGoalAndOut();const end=await publish();assert.equal(end.drama,null);assert.deepEqual(end.score,[0,1]);
 }finally{for(const socket of clients)socket.terminate();for(const peer of peers.values())peer.terminate();await new Promise(resolve=>wsServer.close(resolve));}
}
console.log('V43.9 actual interruption ledger and real two-client WebSocket action, mirror, clock, slowdown and goal passed');

for(const online of [false,true])for(const team of [0,1]){
 // Real keeper contact: actual keeper code catches a slow accurate shot; fast parry also
 // terminates the first cinematic without changing the existing save mechanics.
 for(const fast of [false,true]){
  const c=fixture(online,team),g=c.g;launch(c);const k=g.players[(1-team)*11];
  Object.assign(k,{x:c.dir*55,z:0,diveTimer:0,face:-c.dir*Math.PI/2});Object.assign(g.ball,{owner:null,x:c.dir*54.7,z:.25,y:.75,vx:c.dir*(fast?32:20),vz:0,vy:0,saveBlockedBy:-1,lock:0});
  const saves=g.saves[1-team];fixed(0,()=>g.resolveKeepers(dt));assert.equal(g.saves[1-team],saves+1);assert.equal(g.ball.owner,fast?null:(1-team)*11);
  g.moveBall=()=>{};g.checkPossession=()=>{};g.resolveKeepers=()=>{};g.checkGoalAndOut=()=>{};g.tick(dt);assert.equal(g.v439Drama,null);
 }
 // The existing engine has goal-frame visuals but no distinct physical post collision.
 // A supplied rebound state is nevertheless handled without changing velocity or score.
 {const c=fixture(online,team),g=c.g;launch(c);g.ball.x=c.dir*59;g.ball.z=3.66;g.ball.vx=-c.dir*12;g.ball.vz=2;g.ball.vy=.5;const before=stateBall(g);g.moveBall=()=>{};g.resolveKeepers=()=>{};g.checkPossession=()=>{};g.checkGoalAndOut=()=>{};ticks(g,1);assert.deepEqual(stateBall(g),before);assert(g.v439Drama);}
}
console.log('V43.9 actual keeper catch/parry and supplied goal-frame rebound state passed (no new post collision physics)');
