import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {compileOnlineEngine} from '../server/v40/authority.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),html=gameplayV41Html(repairMatchStart(source));
const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
const canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?{}:null},win={devicePixelRatio:1};
new Function('window','document','GameData','performance','requestAnimationFrame','console',html.slice(start,end))(win,{getElementById:()=>canvas},{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});
const make=compileOnlineEngine(source),dt=1/60;
function create(online){const roster=Array.from({length:22},(_,i)=>({id:'V464'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:85,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80},ovr:81,height:182,skills:4})),opts={home:roster.slice(0,11),away:roster.slice(11),formation:'4-3-3',awayFormation:'4-3-3',minutes:2,difficulty:3};
 const g=online?make(opts,{}):new win.LegacyMatch(canvas,opts,{});g.restart=null;g.goalFlow=null;g.paused=false;g.lastTouchPlayer=9;g.lastTouchTeam=0;
 for(let i=0;i<22;i++)Object.assign(g.players[i],{x:i<11?-48:48,z:30+i%11*.4,vx:0,vz:0});
 return g;
}
function ball(g,props){Object.assign(g.ball,{x:0,y:.23,z:0,vx:0,vy:0,vz:0,spin:0,owner:null,from:9,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1,...props});}
const snap=g=>['x','y','z','vx','vy','vz','v41Rotation'].map(k=>g.ball[k]);
function pair(props){const a=create(false),b=create(true);ball(a,props);ball(b,props);return [a,b];}
for(const mode of [false,true]){
 const g=create(mode);ball(g,{y:4,vx:12,vy:-2});let peaks=[],previous=g.ball.vy;
 for(let i=0;i<600;i++){g.moveBall(dt);assert(g.ball.y>=.23-1e-8);if(previous>0&&g.ball.vy<=0&&g.ball.y>.24)peaks.push(g.ball.y);previous=g.ball.vy;}
 assert(peaks.length>=2&&peaks.every((y,i)=>i===0||y<peaks[i-1]));assert.equal(g.ball.y,.23);assert.equal(g.ball.vy,0);assert(Math.hypot(g.ball.vx,g.ball.vz)<.14);assert(g.ball.x>3);assert(g.ball.v41Rotation!==0);
 ball(g,{vx:9});let speed=9;for(let i=0;i<180;i++){g.moveBall(dt);assert(g.ball.vx<=speed&&g.ball.vx>=0);speed=g.ball.vx;assert.equal(g.ball.vy,0);}assert(speed<9&&speed>0);
 for(const side of [-1,1]){
  ball(g,{x:side*59.4,z:3.66,y:.65,vx:side*72});g.moveBall(dt);assert(g.ball.vx*side<0,'swept post rebound');assert(g.ball.x*side<60.15);
  ball(g,{x:side*59.4,z:0,y:2.55,vx:side*72});g.moveBall(dt);assert(g.ball.vx*side<0,'swept crossbar rebound');assert(g.ball.x*side<60.15);
  ball(g,{x:side*59.4,z:0,y:.4,vx:side*72});g.moveBall(dt);assert(g.ball.x*side>60,'unobstructed goal opening');
 }
 ball(g,{x:-.9,y:.8,z:0,vx:72});Object.assign(g.players[14],{x:0,z:0});g.moveBall(dt);assert(g.ball.vx<0,'fast body rebound');assert.equal(g.lastTouchPlayer,14);assert.equal(g.lastTouchTeam,1);
 ball(g,{x:0,y:1.2,vx:2,vy:-3});Object.assign(g.players[9],{x:.05,z:0});for(let i=0;i<20&&g.ball.y>.72;i++)g.moveBall(dt);g.checkPossession(dt);assert.equal(g.ball.owner,9,'controlled reception');
}
for(const launch of [{x:-12,y:.23,vx:24,vy:12},{x:55,y:1.7,z:3.66,vx:32,vy:1},{x:0,y:.23,vx:13},{x:-3,y:.23,vx:27,shotPhysics:{variant:'lowDriven',goalX:60,targetZ:0,assist:0}}]){
 const [a,b]=pair(launch);for(let n=0;n<240;n++){a.moveBall(dt);b.moveBall(dt);assert.deepEqual(snap(a),snap(b));}
}
console.log('V46.4 shared offline/online trajectories, diminishing bounces, rolling, high-speed posts/crossbar/body, reception and rotation passed');
