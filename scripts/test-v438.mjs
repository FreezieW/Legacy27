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
function scenario(online,team=0,receiverX=32,ballX=10,second=30){
 const g=create(online),{i,dir}=setup(g,team,ballX,0),target=team*11+8,opp=1-team;
 for(const p of g.players){p.x=dir*(p.team===team?-20:second-10);p.z=(p.index-5)*4+12;p.vx=p.vz=0;}
 Object.assign(g.players[i],{x:dir*ballX,z:0});Object.assign(g.ball,{x:dir*ballX,z:0,y:.23,owner:i,from:i,lock:0});
 Object.assign(g.players[opp*11],{x:dir*55,z:0});Object.assign(g.players[opp*11+1],{x:dir*second,z:14});Object.assign(g.players[target],{x:dir*receiverX,z:0});
 g.pickPassTarget=()=>g.players[target];
 return {g,i,target,dir,team};
}
function pass(c,kind){const {g,i,target,team}=c;if(kind==='cross'||kind==='high')return fixed(.5,()=>g.v41Loft(kind==='high',.6,g.players[i],g.players[target]));return fixed(.5,()=>as(g,team,()=>g.kickPass(kind==='through',.6,'')));}
function whistle(c){const {g,target,team}=c,before=[...g.score],stats=g.playerMetrics[target].receives,x=g.players[target].x,z=g.players[target].z;
 g.receiveBall(target);assert(g.v438Replay);assert.equal(g.restart.type,'freekick');assert.equal(g.restart.indirect,true);assert.equal(g.restart.team,1-team);assert.equal(g.restart.x,x);assert.equal(g.restart.z,z);assert.equal(g.playerMetrics[target].receives,stats);assert.deepEqual(g.score,before);assert.equal(g.v438Replay.duration,2.5);
 const time=g.seconds;g.action('shoot',1,'left');for(let t=0;t<149;t++)g.tick(dt);assert(g.v438Replay);assert(Math.abs(g.seconds-time-149*dt)<1e-6);g.tick(dt);assert.equal(g.v438Replay,null);assert(g.restart.indirect);
}
for(const online of [false,true])for(const team of online?[0,1]:[0,1]){
 for(const kind of ['pass','through','high','cross']){
  const c=scenario(online,team);pass(c,kind);assert(c.g.v438Phase?.indices.includes(c.target));assert.equal(c.g.v438Phase.frame.players[c.target].x,c.dir*32);c.g.players[c.target].x=c.dir*25;whistle(c);
  const d=scenario(online,team,30);pass(d,kind);d.g.players[d.target].x=d.dir*42;d.g.receiveBall(d.target);assert.equal(d.g.ball.owner,d.target);assert.equal(d.g.restart,null);
 }
 for(const [x,b,second,expected] of [[30.04,10,30,false],[30.06,10,30,true],[-2,-10,-3,false],[30,31,20,false],[31,31,20,false],[31.1,31,20,true]]){
  const c=scenario(online,team,x,b,second);pass(c,'pass');assert.equal(!!c.g.v438Phase?.indices.includes(c.target),expected);c.g.receiveBall(c.target);assert.equal(!!c.g.v438Replay,expected);
 }
 // Passive player: a different onside teammate receives and resets the phase.
 {const c=scenario(online,team);pass(c,'pass');const other=team*11+7;c.g.receiveBall(other);assert.equal(c.g.v438Phase,null);assert.equal(c.g.ball.owner,other);}
 // Controlled defender touch cancels the old phase; a mere deflection does not.
 {const c=scenario(online,team);pass(c,'pass');const def=(1-team)*11+3;c.g.receiveBall(def);assert.equal(c.g.v438Phase,null);c.g.receiveBall(c.target);assert.equal(c.g.ball.owner,c.target);}
 {const c=scenario(online,team);pass(c,'pass');Object.assign(c.g.ball,{owner:null,vx:40,vy:2,y:1.4});c.g.clearBallForTackle(c.g.players[(1-team)*11+3],-c.dir,0);assert(c.g.v438Phase?.indices.includes(c.target));whistle(c);}
 // Shot + rebound (save/deflection does not itself overwrite the kick snapshot).
 {const c=scenario(online,team);fixed(.5,()=>as(c.g,team,()=>c.g.releaseShot(c.i,.65,'normal')));assert(c.g.v438Phase?.indices.includes(c.target));c.g.ball.vx*=-.4;c.g.ball.vz=3;c.g.lastTouchTeam=1-team;whistle(c);}
 for(const type of ['throwin','corner','goalkick']){
  const c=scenario(online,team);c.g.restart={type,team,index:c.i,x:c.g.ball.x,z:c.g.ball.z,elapsed:1};c.g.takeRestart(false,.6,false,'');assert.equal(c.g.v438Phase,null);c.g.receiveBall(c.target);assert.equal(c.g.ball.owner,c.target);
 }
 {const c=scenario(online,team);pass(c,'pass');whistle(c);const g=c.g;g.restart.elapsed=1;g.takeRestart(false,.6,true,'');assert(g.v438Indirect);const side=team===0?-1:1;Object.assign(g.ball,{x:side*61,z:0,y:.3,owner:null});g.checkGoalAndOut();assert.deepEqual(g.score,[0,0]);assert.equal(g.restart.type,'goalkick');}
 {const c=scenario(online,team);assert(c.g.v438SupportX(c.g.players[c.target],c.dir*40)*c.dir<30);c.g.continueHalf();assert.equal(c.g.v438Phase,null);assert.equal(c.g.v438Replay,null);}
}
const roster=Array.from({length:22},(_,i)=>({id:'v438-'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:85,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80},ovr:81,height:182,skills:4}));
const m=new AuthorityMatch(make,{home:roster.slice(0,11),away:roster.slice(11),formation:'4-3-3',awayFormation:'4-3-3',minutes:2,difficulty:3});
const c=scenario(true);m.game=c.g;pass(c,'pass');c.g.receiveBall(c.target);const s=m.snapshot();assert.equal(s.offside.lineX,30);assert.equal(s.players[c.target].x,32);assert(s.restart.indirect);const mirrored=globalThis.LegacyParity.project(s,1);assert.equal(mirrored.offside.lineX,-30);assert.equal(mirrored.offside.attackerX,-32);assert.equal(mirrored.offside.index,(c.target+11)%22);assert.equal(mirrored.restart.x,-s.restart.x);assert.deepEqual(mirrored.score,[0,0]);
console.log('V43.8 offside: exact release, legal runs, tolerance, both teams, four passes, deflection, shot rebound, exemption, indirect restart, invalid goal, AI limit, half reset and mirrored authority snapshot passed');

for(const online of [false,true])for(const team of [0,1]){
 // Full engine kick/receive: a legal late runner and a marked early runner.
 for(const early of [false,true]){
  const c=scenario(online,team,early?32:29.5);pass(c,'pass');const g=c.g;
  g.players[c.target].x=c.dir*35;Object.assign(g.ball,{x:c.dir*35-.6*c.dir,z:0,y:.23,lock:0});
  g.moveBall(dt);assert.equal(!!g.v438Replay,early);if(!early)assert.equal(g.ball.owner,c.target);
 }
 // Passive position is not a violation, even when the pass or shot goes to someone else.
 {const c=scenario(online,team);pass(c,'pass');const g=c.g;Object.assign(g.ball,{x:c.dir*20,z:-20,y:.23,lock:0});g.players[c.target].z=28;assert.equal(g.v438Interference(),false);assert.equal(g.restart,null);}
 // Explicit challenge and a blocked opponent near a playable ball.
 {const c=scenario(online,team);pass(c,'pass');const g=c.g,p=g.players[c.target],q=g.players[(1-team)*11+3];Object.assign(p,{x:c.dir*32,z:0,vx:c.dir*2,vz:0});Object.assign(q,{x:c.dir*32.5,z:.7,vx:0,vz:0});Object.assign(g.ball,{x:c.dir*33,z:.2,y:.4,lock:0});assert(g.v438Interference());assert(g.restart.indirect);}
 // Deliberate defender tackle of a slow playable ball, not a save or a deflection.
 {const c=scenario(online,team);pass(c,'pass');const g=c.g,q=g.players[(1-team)*11+3];Object.assign(g.ball,{owner:null,x:c.dir*20,z:18,y:.23,vx:c.dir*5,vz:0,vy:0});g.clearBallForTackle(q,-c.dir,0);assert(!g.v438Phase?.indices.includes(c.target));g.receiveBall(c.target);assert.equal(g.ball.owner,c.target);}
 // Actual goalkeeper parry through the existing keeper algorithm, no mock save counter.
 {const c=scenario(online,team);const g=c.g,keeper=(1-team)*11,k=g.players[keeper];
  fixed(.5,()=>as(g,team,()=>g.releaseShot(c.i,.65,'normal')));Object.assign(k,{x:c.dir*55,z:0,diveTimer:0,face:-c.dir*Math.PI/2});g.players[c.target].z=18;
  Object.assign(g.ball,{owner:null,x:c.dir*54.7,z:.25,y:.75,vx:c.dir*32,vz:0,vy:0,saveBlockedBy:-1,lock:0});
  const saves=g.saves[1-team];fixed(0,()=>g.resolveKeepers(dt));assert.equal(g.saves[1-team],saves+1);assert.equal(g.ball.owner,null);assert(g.v438Phase?.indices.includes(c.target));whistle(c);}
 // Goalkeeper line-of-sight obstruction vs an unrelated passive attacker.
 for(const blocks of [false,true]){
  const c=scenario(online,team);const g=c.g,k=g.players[(1-team)*11];fixed(.5,()=>as(g,team,()=>g.releaseShot(c.i,.65,'normal')));
  Object.assign(k,{x:c.dir*58,z:0});Object.assign(g.players[c.target],{x:c.dir*55,z:blocks?0:8,vx:0,vz:0});
  Object.assign(g.ball,{owner:null,x:c.dir*46,z:0,y:.8,vx:c.dir*25,vz:0,vy:0});assert.equal(g.v438Interference(),blocks);
 }
 // AI position correction without teleportation or changes to general speed.
 {const c=scenario(online,team,38);const g=c.g,p=g.players[c.target];p.homeX=c.dir*32;p.x=c.dir*38;p.vx=p.vz=0;g.players[c.i].aiTimer=100;
  if(g.controllers)g.controllers[team].active=c.i;else g.active=c.i;
  fixed(.99,()=>g.updateAI(dt));assert(p.vx*c.dir<0);assert.equal(p.x,c.dir*38);}
 // A new deliberate teammate touch resets the snapshot before a later pass.
 {const c=scenario(online,team);pass(c,'pass');const g=c.g,other=team*11+7;g.receiveBall(other);g.players[c.target].x=c.dir*29;g.pickPassTarget=()=>g.players[c.target];fixed(.5,()=>as(g,team,()=>g.kickPass(false,.5,'')));g.players[c.target].x=c.dir*40;g.receiveBall(c.target);assert.equal(g.ball.owner,c.target);}
}
console.log('V43.8 actual receive path, passive/active challenge, goalkeeper sight, deliberate tackle, real keeper parry and offensive AI passed');
// Test the authoritative action and real socket transport of two identical freeze/restart packets.
{
 const {WebSocketServer,WebSocket}=await import('ws'),{once}=await import('node:events');
 const wsServer=new WebSocketServer({host:'127.0.0.1',port:0});await once(wsServer,'listening');
 const clients=[],peers=new Map(),network=new AuthorityMatch(make,create(true).opts),c=scenario(true),g=network.game;
 // Keep the actual authority callbacks attached; transplant only deterministic setup.
 g.restart=null;g.goalFlow=null;g.paused=false;
 for(let i=0;i<22;i++)Object.assign(g.players[i],{x:c.g.players[i].x,z:c.g.players[i].z,vx:0,vz:0});
 Object.assign(g.ball,c.g.ball);g.lastTouchTeam=0;g.lastTouchPlayer=c.i;g.controllers[0].active=c.i;g.pickPassTarget=()=>g.players[c.target];g.updateAI=()=>{};
 function packet(socket,match){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{socket.off('message',on);reject(Error('V43.8 socket fixture timeout'));},4000);function on(raw){const m=JSON.parse(String(raw));if(match(m)){clearTimeout(timer);socket.off('message',on);resolve(m);}}socket.on('message',on);});}
 wsServer.on('connection',(peer,req)=>{const side=Number(new URL(req.url,'http://fixture').searchParams.get('side'));peers.set(side,peer);peer.on('message',raw=>{const m=JSON.parse(String(raw));network.input(side,m.input);peer.send(JSON.stringify({ack:m.id}));});});
 let id=0;
 async function input(side,action){const n=++id,p=packet(clients[side],m=>m.ack===n);clients[side].send(JSON.stringify({id:n,input:action}));await p;}
 async function publish(){const s=network.snapshot(),pending=clients.map(c=>packet(c,m=>m.seq===s.seq));for(const p of peers.values())p.send(JSON.stringify(s));const [a,b]=await Promise.all(pending);assert.deepEqual(a,b);return a;}
 try{
  for(const side of [0,1]){const socket=new WebSocket('ws://127.0.0.1:'+wsServer.address().port+'/?side='+side);clients.push(socket);await once(socket,'open');}
  await input(0,{type:'action',action:'pass',power:.6,swipe:''});assert(g.v438Phase?.indices.includes(c.target));
  Object.assign(g.ball,{owner:null,x:31.5,z:0,y:.23,lock:0});g.moveBall(dt);assert(g.v438Replay);
  const a=await publish();assert(a.offside&&a.restart.indirect&&a.players[c.target].x===32);assert(a.events.some(e=>e.kind==='foul'&&e.data.type==='offside'));
  const time=a.time;await input(1,{type:'action',action:'shoot',power:1,swipe:''});for(let i=0;i<149;i++)network.tick();const b=await publish();assert(b.offside&&Math.abs(b.time-time-149*dt)<1e-6);
  network.tick();const after=await publish();assert(!after.offside&&after.restart.indirect&&Math.abs(after.time-time-150*dt)<1e-6);assert.deepEqual(after.score,[0,0]);assert.equal(after.restart.x,a.restart.x);
 }finally{for(const socket of clients)socket.terminate();for(const peer of peers.values())peer.terminate();await new Promise(resolve=>wsServer.close(resolve));}
}
console.log('V43.8 real localhost two-client authoritative offside, whistle, frozen kick positions, time and indirect restart passed');

for(const online of [false,true])for(const team of [0,1]){
 // Teammate deflection is a new attacking touch, even when not deliberate.
 {const c=scenario(online,team);pass(c,'pass');const g=c.g,touch=team*11+7;g.players[c.target].x=c.dir*28;Object.assign(g.ball,{owner:null,x:c.dir*20,z:0,y:1.4,vx:c.dir*35,vz:0,vy:1});g.clearBallForTackle(g.players[touch],c.dir,0);assert(!g.v438Phase?.indices.includes(c.target));g.players[c.target].x=c.dir*40;g.receiveBall(c.target);assert.equal(g.ball.owner,c.target);}
 // A deliberate defensive heading action on a ball that would enter goal is a save.
 {const c=scenario(online,team);const g=c.g,def=(1-team)*11+3,p=g.players[def];pass(c,'cross');Object.assign(p,{x:c.dir*54,z:0});Object.assign(g.ball,{owner:null,x:c.dir*54,z:0,y:1.5,vx:c.dir*25,vz:0,vy:-.3,lock:0});
  fixed(.5,()=>g.v41Direct(p,.5,'','header',true));assert(g.v438Phase?.indices.includes(c.target));whistle(c);}
}
console.log('V43.8 teammate touch resets and deliberate defensive goal-line save preserves the attacking phase');
