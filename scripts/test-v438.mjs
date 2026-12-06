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
 const time=g.seconds;g.action('shoot',1,'left');for(let t=0;t<149;t++)g.tick(dt);assert(g.v438Replay);assert.equal(g.seconds,time);g.tick(dt);assert.equal(g.v438Replay,null);assert(g.restart.indirect);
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
const c=scenario(true);m.game=c.g;pass(c,'pass');c.g.receiveBall(c.target);const s=m.snapshot();assert.equal(s.offside.lineX,30);assert.equal(s.players[c.target].x,32);assert(s.restart.indirect);const mirrored=globalThis.LegacyV40Parity.projectSnapshot(s,1);assert.equal(mirrored.offside.lineX,-30);assert.equal(mirrored.offside.attackerX,-32);assert.equal(mirrored.offside.index,(c.target+11)%22);assert.equal(mirrored.restart.x,-s.restart.x);assert.deepEqual(mirrored.score,[0,0]);
console.log('V43.8 offside: exact release, legal runs, tolerance, both teams, four passes, deflection, shot rebound, exemption, indirect restart, invalid goal, AI limit, half reset and mirrored authority snapshot passed');
