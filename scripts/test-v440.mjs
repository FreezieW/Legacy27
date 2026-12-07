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
import {defaults,validateConfig,makeSelection,selectionPacket} from '../server/v436/rules.mjs';
function scenario(online,team,minute,score=[0,0],half=2){
 const g=create(online),{i,dir}=setup(g,team,42,2);g.half=half;g.seconds=minute/45*g.halfSeconds;g.score=[...score];g.updateAI=()=>{};g.updateUser=()=>{};g.movePlayers=()=>{};
 g.v439ClockPacket();if(half<=2){g.v439Clock.lost=4*g.halfSeconds/45;g.v439Clock.added=4;}
 g.opts.visualUltras=[defaults().ultras,defaults().ultras];return {g,i,dir,team};
}
function goal(c){const {g,i,dir}=c;fixed(.5,()=>as(g,c.team,()=>g.releaseShot(i,.65,'normal')));Object.assign(g.ball,{x:dir*61,z:0,y:.3,owner:null});g.checkGoalAndOut();}
for(const online of [false,true])for(const team of [0,1]){
 for(const [minute,score,half,expected] of [[85,[0,0],2,false],[88.99,[0,0],2,false],[89,[0,0],2,true],[89.75,[1,1],2,true],[91,[3,3],2,true],[94.8,[0,0],2,true],[47,[0,0],1,false],[105,[0,0],3,false],[91,team===0?[0,1]:[1,0],2,false],[91,team===0?[3,0]:[0,3],2,false]]){
  const c=scenario(online,team,minute,score,half),g=c.g;let goals=0,ordinary=0;g.callbacks.onGoal=()=>goals++;g.callbacks.onGoalCelebration=()=>ordinary++;g.callbacks.onGoalReplay=()=>ordinary++;
  const before=g.playerMetrics[c.i].goals;goal(c);assert.equal(g.score[team],score[team]+1);assert.equal(g.playerMetrics[c.i].goals,before+1);assert.equal(goals,1);assert.equal(g.goalFlow.phase==='limbs',expected);
  if(expected){assert(!g.v439Drama);const time=g.seconds,ball=structuredClone(g.ball),positions=g.players.map(p=>[p.x,p.z]),loss=g.v439Clock.lost;g.action('shoot',1,'left');g.skipGoalReplay();
   for(let n=0;n<599;n++)g.tick(dt);assert.equal(g.goalFlow.phase,'limbs');assert.equal(g.seconds,time);assert.equal(g.v439Clock.lost,loss);assert.deepEqual(g.players.map(p=>[p.x,p.z]),positions);assert.deepEqual(g.ball,ball);assert.equal(ordinary,0);assert.equal(goals,1);
   g.tick(dt);assert.equal(g.goalFlow,null);assert.equal(g.seconds,time);assert.equal(g.restart.type,'kickoff');assert.equal(g.restart.team,1-team);assert.equal(g.v440Reaction,null);
  }
 }
 // Disallowed indirect free-kick goal cannot activate the confirmed-goal hook.
 {const c=scenario(online,team,91),g=c.g;g.v438Indirect={team,kicker:c.i};Object.assign(g.ball,{owner:null,x:c.dir*61,z:0,y:.3});g.checkGoalAndOut();assert.deepEqual(g.score,[0,0]);assert.equal(g.goalFlow,null);}
 // Intro lasts 156 ticks without clock, ball or team-state advancement.
 {const g=create(online),b=structuredClone(g.ball);for(let n=0;n<155;n++)g.tick(dt);assert(g.v440Intro);assert.equal(g.seconds,0);assert.deepEqual(g.ball,b);g.tick(dt);assert(!g.v440Intro);assert(g.v440IntroDone);}
 // Repeated later tied-to-leading goals and end-of-match completion.
 {const c=scenario(online,team,94),g=c.g;goal(c);const id=g.goalFlow.id;for(let n=0;n<600;n++)g.tick(dt);g.score=[1,1];setup(g,team,42,2);g.seconds=94.5/45*g.halfSeconds;goal(c);assert(g.goalFlow.id>id);g.seconds=95/45*g.halfSeconds;for(let n=0;n<600;n++)g.tick(dt);g.tick(dt);assert(g.ended);}
}
// Old persisted configuration is accepted and late-specific toggles inherit goal options.
const config=defaults();delete config.ultras.events.late.pyro;delete config.ultras.events.late.smoke;config.ultras.events.goal.pyro=false;
const upgraded=validateConfig(config);assert.equal(upgraded.ultras.events.late.pyro,false);assert.equal(upgraded.ultras.events.late.smoke,true);
assert.throws(()=>validateConfig({...upgraded,ultras:{...upgraded.ultras,events:{...upgraded.ultras.events,late:{...upgraded.ultras.events.late,pyro:'yes'}}}}));
const a=defaults(),b=defaults();a.ultras.primary='#fedcba';a.ultras.pyroColor='#ff3300';a.ultras.smokeColor='#123456';a.ultras.banner='TEST HOME';b.ultras.primary='#334455';b.ultras.banner='TEST AWAY';
const packet=selectionPacket(makeSelection([a,b],0),5000);assert.deepEqual(packet.ultras,[a.ultras,b.ultras]);
// Local geometry is bounded, all event switches/colours used, no simulation actors added.
for(const software of [true,false])for(const quality of ['low','high']){
 const c=scenario(false,0,91),g=c.g;g.software=software;g.opts.quality=quality;g.opts.visualUltras=structuredClone(packet.ultras);g.r={draw(){},layer:0};
 g.v440Crowd({x:-30,y:20,z:25});assert(g.v440Stats.blocks>0);assert(g.v440Stats.flags>0);assert.equal(g.v440Stats.fans,0);assert.equal(g.v440Stats.pyro,0);assert.equal(g.v440BannerPoints.length,0);assert(g.v440Stats.people>=60);
 const config=g.opts.visualUltras[0];g.v440Intro={elapsed:1,duration:2.6};g.v440Crowd({x:-30,y:20,z:25});assert(g.v440Stats.pyro>0&&g.v440Stats.smoke>0&&g.v440Stats.choreography>0);
 g.v440Intro=null;goal(c);g.goalFlow.elapsed=6;g.v440Crowd({x:0,y:10,z:15});assert(g.v440Stats.fans>0&&g.v440Stats.fans<=g.v440Budget().fans);assert(g.v440Stats.drawCalls<850);assert(g.v440Stats.people>g.v440Stats.fans);assert(g.v440Stats.particles<=160);assert.equal(g.players.length,22);
 config.events.late.pyro=false;config.events.late.smoke=false;config.flags='none';config.choreography='none';assert.equal(g.v440Mood(0).pyro,false);assert.equal(g.v440Mood(0).smoke,false);assert.equal(g.v440Mood(0).flags,false);assert.equal(g.v440Mood(0).choreo,false);
 g.finishGoalReplay();g.v440Crowd({x:0,y:10,z:15});assert.equal(g.v440Stats.fans,0);assert.equal(g.v464SmokeParticles.length,0);assert.equal(g.v440BannerPoints.length,0);
}
console.log('V44.0 confirmed late leader only, both teams/modes, fixed 10s ceremony, no clock/physics/stats mutation, intro, regular goals, invalid goals, repeated goals, config compatibility and bounded local crowd budgets passed');

{
 const {WebSocketServer,WebSocket}=await import('ws'),{once}=await import('node:events');
 const wsServer=new WebSocketServer({host:'127.0.0.1',port:0});await once(wsServer,'listening');
 const clients=[],peers=new Map(),network=new AuthorityMatch(make,create(true).opts),c=scenario(true,1,91,[2,2]),g=network.game;
 g.restart=null;g.goalFlow=null;g.paused=false;g.half=2;g.seconds=c.g.seconds;g.score=[2,2];g.v439Clock=structuredClone(c.g.v439Clock);
 for(let i=0;i<22;i++)Object.assign(g.players[i],{x:c.g.players[i].x,z:c.g.players[i].z,vx:0,vz:0});
 Object.assign(g.ball,c.g.ball);g.lastTouchTeam=1;g.lastTouchPlayer=c.i;g.controllers[1].active=c.i;
 function message(socket,match){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{socket.off('message',on);reject(Error('V44 socket fixture timeout'));},4000);function on(raw){const m=JSON.parse(String(raw));if(match(m)){clearTimeout(timer);socket.off('message',on);resolve(m);}}socket.on('message',on);});}
 wsServer.on('connection',(peer,req)=>{const side=Number(new URL(req.url,'http://fixture').searchParams.get('side'));peers.set(side,peer);peer.on('message',raw=>{const m=JSON.parse(String(raw));network.input(side,m.input);peer.send(JSON.stringify({ack:m.id}));});});
 let id=0;async function input(side,action){const n=++id,p=message(clients[side],m=>m.ack===n);clients[side].send(JSON.stringify({id:n,input:action}));await p;}
 async function publish(){const s=network.snapshot(),pending=clients.map(c=>message(c,m=>m.seq===s.seq));for(const p of peers.values())p.send(JSON.stringify(s));const [a,b]=await Promise.all(pending);assert.deepEqual(a,b);return a;}
 try{
  for(const side of [0,1]){const socket=new WebSocket('ws://127.0.0.1:'+wsServer.address().port+'/?side='+side);clients.push(socket);await once(socket,'open');}
  await input(1,{type:'action',action:'shoot',power:.65,swipe:'right'});assert(g.v439Drama);
  const shot=await publish();assert.equal(shot.drama.team,1);
  Object.assign(g.ball,{x:-61,z:0,y:.3,owner:null});g.checkGoalAndOut();const start=await publish();assert.equal(start.drama,null);assert.equal(start.goalFlow.phase,'limbs');assert.deepEqual(start.score,[2,3]);assert.equal(start.goalFlow.duration,10);
  const mirror=globalThis.LegacyParity.project(start,1);assert.equal(mirror.goalFlow.team,0);assert.equal(mirror.goalFlow.scorer,(start.goalFlow.scorer+11)%22);assert.equal(mirror.goalFlow.x,-start.goalFlow.x);assert.deepEqual(mirror.score,[3,2]);assert.equal(mirror.stadium.reaction.team,0);
  await input(0,{type:'action',action:'shoot',power:1,swipe:'left'});assert.equal(network.skipReplay(0),false);
  for(let n=0;n<599;n++)network.tick();const last=await publish();assert.equal(last.time,start.time);assert.equal(last.goalFlow.phase,'limbs');assert(!last.events.some(e=>['celebration','replay'].includes(e.kind)));
  network.tick();const after=await publish();assert.equal(after.goalFlow,null);assert.equal(after.time,start.time);assert.equal(after.restart.type,'kickoff');assert.deepEqual(after.score,[2,3]);assert.equal(after.stadium.reaction,null);
 }finally{for(const socket of clients)socket.terminate();for(const peer of peers.values())peer.terminate();await new Promise(resolve=>wsServer.close(resolve));}
}
console.log('V44.0 actual two-socket synchronized last-minute shot, confirmed goal, mirrored scorer/score, unskippable 10s ceremony and regular kickoff passed');
