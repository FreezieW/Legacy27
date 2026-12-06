import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {compileOnlineEngine,AuthorityMatch} from '../server/v40/authority.mjs';
import '../server/v40/parity.js';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),html=gameplayV41Html(repairMatchStart(source));
const block=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',block);
const ctx={},doc={getElementById:()=>({getContext:()=>ctx})},canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?ctx:null},win={devicePixelRatio:1};
new Function('window','document','GameData','performance','requestAnimationFrame','console',html.slice(block,end))(win,doc,{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});
const roster=Array.from({length:22},(_,i)=>({id:'v41-'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:85,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80},ovr:81,height:182,skills:4}));
const opts={home:roster.slice(0,11),away:roster.slice(11),formation:'4-3-3',awayFormation:'4-3-3',minutes:2,difficulty:3};
const make=compileOnlineEngine(source),offline=()=>new win.LegacyMatch(canvas,opts,{}),online=()=>make(opts,{});
const rng=(v,fn)=>{const prev=Math.random;Math.random=()=>v;try{return fn();}finally{Math.random=prev;}};
function setup(g,side=0){g.restart=null;const i=side*11+9,p=g.players[i],dir=side?-1:1;g.active=i;if(g.controllers)g.controllers[side].active=i;p.x=dir*25;p.z=23;p.face=dir*Math.PI/2;g.ball.owner=i;g.ball.x=p.x;g.ball.z=p.z;g.ball.y=.23;g.ball.lock=0;g.ball.vx=g.ball.vy=g.ball.vz=0;g.ball.v41Flight=null;g.ball.v41Loose=null;for(const q of g.players)if(q.team!==side)q.x=dir*47;g.players[side*11+8].x=dir*36;g.players[side*11+8].z=1;g.players[side*11+10].x=dir*33;g.players[side*11+10].z=-9;return p;}
const act=(g,side,...args)=>g.controllers?g.withTeam(side,()=>g.action(...args)):g.action(...args);
for(const [action,swipe] of [['pass',''],['through',''],['pass','up'],['through','up']]){
 const a=offline(),b=online();setup(a);setup(b);rng(.43,()=>act(a,0,action,.65,swipe));rng(.43,()=>act(b,0,action,.65,swipe));
 assert.deepEqual([a.ball.vx,a.ball.vy,a.ball.vz,a.ball.v41Flight],[b.ball.vx,b.ball.vy,b.ball.vz,b.ball.v41Flight]);
 if(swipe==='up'){assert(a.ball.vy>3&&a.ball.owner===null&&!a.ball.passTravel&&!a.ball.passAssist,'free aerial launch');assert.equal(a.ball.v41Flight.kind,action==='pass'?'cross':'through');let peak=0;for(let i=0;i<60;i++){a.moveBall(1/60);peak=Math.max(peak,a.ball.y);}assert(peak>1.3,'actual flight');assert(a.ball.v41Rotation!==0,'rotation');}else{assert(a.ball.passTravel&&a.ball.vy===0,'flat pass');}
}
for(const side of [0,1]){const g=online();setup(g,side);rng(.43,()=>act(g,side,'through',.8,'up'));assert.equal(g.ball.v41Flight.team,side);assert(g.ball.v41Flight.target>=side*11&&g.ball.v41Flight.target<(side+1)*11,'target belongs to team');assert(g.ball.v41Flight.x*(side?-1:1)>g.players[side*11+9].x*(side?-1:1),'lead runner');}
for(const [height,face,random,kind] of [[1.8,Math.PI/2,.5,'header'],[.95,Math.PI/2,.5,'volley'],[1.85,-Math.PI/2,.01,'bicycle']]){
 for(const makeGame of [offline,online]){const g=makeGame(),p=setup(g);p.x=45;p.z=1;p.face=face;Object.assign(g.ball,{owner:null,x:p.x,z:p.z,y:height,vy:-2,vx:7,vz:3,lock:0});rng(random,()=>act(g,0,'shoot',.6,''));assert.equal(p.v41Pose?.kind,kind);assert.equal(g.lastShotData.variant,kind);assert.equal(g.ball.owner,null);assert(Number.isFinite(g.ball.vy),'finite direct finish');}
}
const off=online(),pp=setup(off);const t=off.players[8];t.x=55;t.z=0;const marked=off.v41Offside(pp);assert(marked.includes(8),'offside at kick');off.v41Loft(true,.6,pp,t);off.receiveBall(8);assert.equal(off.restart?.type,'freekick');assert.equal(off.restart?.team,1);
const def=online(),dp=setup(def);Object.assign(def.ball,{owner:9,x:0,z:5});dp.x=0;dp.vx=0;const cb=def.players[13];const high=def.defensiveShape(cb,def.ball).x*-1;dp.vx=8;const counter=def.defensiveShape(cb,def.ball).x*-1;assert(counter<high,'counter retreats');assert(high>-32,'higher midfield line');
const keep=offline(),k=keep.players[0];k.x=-56;k.z=0;k.diveTimer=0;assert(keep.v41KeeperContact(k,{x:-56,y:1,z:.2,vx:0,vy:0,vz:0},1/60),'body contact');assert(!keep.v41KeeperContact(k,{x:-56,y:1,z:2,vx:0,vy:0,vz:0},1/60),'wide miss');assert(!keep.v41KeeperContact(k,{x:-54,y:1,z:0,vx:0,vy:0,vz:0},1/60),'depth miss');k.diveTimer=.45;k.diveTotal=.88;k.diveHeight='high';k.diveDirection=1;assert(keep.v41KeeperContact(k,{x:-56,y:.95,z:1,vx:0,vy:0,vz:0},1/60),'dive hand contact');assert(!keep.v41KeeperContact(k,{x:-56,y:.95,z:-1.6,vx:0,vy:0,vz:0},1/60),'wrong dive direction');
const sprint=offline(),p=setup(sprint);p.vx=10;p.vz=0;p.v41Sprint=false;sprint.moveBall(1/60);assert.equal(sprint.ball.owner,9);p.v41Sprint=true;sprint.moveBall(1/60);assert(sprint.ball.v41Loose&&sprint.ball.owner===null,'sprint touch is loose');for(let n=0;n<12;n++)sprint.moveBall(1/60);const opponent=sprint.players[15];opponent.x=sprint.ball.x;opponent.z=sprint.ball.z;sprint.checkPossession(1/60);assert.equal(sprint.ball.owner,15);
const m=new AuthorityMatch(make,opts);setup(m.game);m.input(0,{type:'action',action:'pass',power:.6,swipe:'up'});const snap=m.snapshot(),view=globalThis.LegacyParity.project(snap,1);assert.equal(view.ball.v41Flight.team,1);assert.equal(view.ball.v41Flight.x,-snap.ball.v41Flight.x);assert.equal(view.ball.v41Flight.target,(snap.ball.v41Flight.target+11)%22);
assert(html.includes('.act-pass[data-action="pass"]::after')&&html.includes('.act-through[data-action="through"]::after'),'arrow selectors');
const start=html.indexOf('function endAction('),finish=html.indexOf('\nfor(let type',start),handler=html.slice(start,finish);
for(const a of ['pass','through'])for(const [dx,dy,want] of [[0,0,''],[2,-8,''],[30,-8,''],[0,-50,'up'],[50,-50,'']]){const calls=[],btn={classList:{remove(){}},dataset:{}};new Function('game','pointerActions','currentShoot','endCharge','performance','clamp','e',handler+'\nendAction(e);')({paused:false,action:(...v)=>calls.push(v)},new Map([[1,{a,btn,x:0,y:0,t:0}]]),null,()=>{},{now:()=>80},(v,a,b)=>Math.max(a,Math.min(v,b)),{pointerId:1,clientX:dx,clientY:dy,type:'pointerup'});assert.equal(calls[0][2],want);}
console.log('V41 advanced mechanics passed: original-engine offline/online pass parity, two-sided loft, three direct finishes, offside touch, defensive shape, keeper contact, sprint turnover, snapshots and swipe fixtures');

const recovery=offline(),runner=setup(recovery);runner.vx=10;runner.v41Sprint=true;recovery.moveBall(1/60);
for(let n=0;n<12;n++)recovery.moveBall(1/60);runner.v41Sprint=false;runner.x=recovery.ball.x-.99;runner.z=recovery.ball.z;recovery.checkPossession(1/60);assert.equal(recovery.ball.owner,9);assert.equal(recovery.ball.v41Loose,null);recovery.moveBall(1/60);assert.equal(recovery.ball.owner,9);
const defense=online();setup(defense);const back=defense.players[13];defense.controllers[1].active=13;back.x=40;back.z=1;back.face=-Math.PI/2;Object.assign(defense.ball,{owner:null,x:40,z:1,y:1.75,vy:-2,lock:0,v41Flight:{kind:'cross',team:0,target:8,x:40,z:1,offside:[],elapsed:.5,duration:1}});rng(.5,()=>act(defense,1,'tackle',.5,''));assert.equal(back.v41Pose.kind,'header');assert(defense.ball.vx<0&&defense.ball.v41Flight===null);
const motion=online(),carrier=setup(motion);carrier.x=0;carrier.z=0;motion.ball.x=0;motion.ball.z=0;motion.controllers[1].active=20;motion.players[18].x=4;motion.players[18].z=0;motion.players[17].x=7;motion.players[17].z=5;motion.players[16].x=12;motion.players[16].z=-8;motion.updateAI(1/60);assert(motion.players[18].vx<0,'nearest midfielder presses');assert(motion.players.every(p=>Number.isFinite(p.vx)&&Number.isFinite(p.vz)));
console.log('V41 sprint recovery, manual defensive header and nearest midfielder pressure fixtures passed');
