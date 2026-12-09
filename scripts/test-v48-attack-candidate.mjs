// Focused attack and run candidate checks on the actual composed engine.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onlineEngineSource} from '../server/v40/authority.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {patchV48Attack} from '../server/v48/attack-candidate.mjs';
const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),dt=1/60;
const html=gameplayV41Html(repairMatchStart(original),'47.3');
const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
const base=[html.slice(start,end),onlineEngineSource(original,'47.3')];
function compile(source){
 const win={devicePixelRatio:1},ctx={},canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?ctx:null};
 new Function('window','document','GameData','performance','requestAnimationFrame','console',source)(win,{getElementById:()=>canvas},{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});
 return opts=>new win.LegacyMatch(canvas,opts,{});
}
const current=gameplayV41Html(repairMatchStart(original),'48.0');
const currentStart=current.indexOf('/* LEGACY 27 — self-contained WebGL');
const makers=[compile(current.slice(currentStart,current.indexOf('</script>',currentStart))),compile(onlineEngineSource(original,'48.0'))];
function setup(on,team){
 const pos=['TW','RV','IV','IV','LV','ZM','ZM','ZOM','LF','ST','RF'];
 const roster=Array.from({length:22},(_,i)=>({id:'V48A'+i,first:'Fixture',last:'Player'+i,pos:pos[i%11],stats:{PAC:80,SHO:82,PAS:82,DRI:80,DEF:79,PHY:80,REF:80,HAN:80},ovr:81,height:182,skills:4}));
 const g=makers[on]({home:roster.slice(0,11),away:roster.slice(11),quality:'medium',formation:'4-3-3',awayFormation:'4-3-3',minutes:4,difficulty:3});
 g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.v438Phase=null;g.seconds=20;
 const side=team===0?1:-1,offset=team*11,enemy=(1-team)*11;
 for(const p of g.players)Object.assign(p,{x:p.team===team?side*(-20):side*40,z:30+p.index*.35,vx:0,vz:0,aiTimer:1000,stamina:1,face:Math.atan2(side,0)});
 Object.assign(g.players[enemy],{x:side*57.5,z:0});
 for(let i=1;i<=4;i++)Object.assign(g.players[enemy+i],{x:side*43,z:(i-2.5)*7});
 const p=g.players[offset+7];Object.assign(p,{x:side*20,z:0});
 const q=g.players[offset+9];Object.assign(q,{x:side*34,z:0,vx:side*4});
 Object.assign(g.players[offset+8],{x:side*30,z:-21});
 Object.assign(g.players[offset+10],{x:side*30,z:21});
 if(on)g.controllers[team].active=offset+1;else g.active=1;
 Object.assign(g.ball,{x:p.x,y:.23,z:p.z,vx:0,vy:0,vz:0,spin:0,owner:offset+7,from:offset+7,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1});
 return {g,p,q,side,offset,enemy};
}
for(const on of [0,1])for(const team of [0,1]){
 const {g,p,q,side,offset,enemy}=setup(on,team);
 const a=g.v48AttackOptions(p,g.ball);
 assert(a.length>0&&a.every(x=>Number.isFinite(x.score)));
 assert(a.some(x=>x.target===offset+8)&&a.some(x=>x.target===offset+10),'both wings offered');
 // Put a defender exactly in the central ground passing lane.
 Object.assign(g.players[enemy+5],{x:side*27,z:0});
 const blocked=g.v48AttackOptions(p,g.ball);
 assert(!blocked.some(x=>x.target===offset+9&&['pass','cutback','switch','through'].includes(x.kind)),'blocked direct central pass not offered');
 q.v4665Run={phase:'depth',z:0,entryX:38,endX:51,until:g.seconds+3};
 g.v47Support={team,assigned:{[offset+9]:{x:side*40,z:9}}};
 assert.deepEqual(g.v4665RunTarget(q),{x:side*51,z:0},'committed run outranks dynamic wing support');
 g.v4665Attack={team,last:g.seconds,owner:offset+7};
 Object.assign(g.ball,{owner:null,passTarget:offset+9,passFromTeam:team,passTravel:{through:true}});
 g.v4665PlanRuns(g.ball,-1);
 assert.equal(q.v4665Run.phase,'depth','legal in-flight pass preserves active receiving run');
 Object.assign(g.ball,{owner:enemy+9,passTarget:null,passFromTeam:null,passTravel:null});
 g.v4665PlanRuns(g.ball,1-team);
 assert(!q.v4665Run,'possession loss clears attacking route');
 console.log('V48 options '+JSON.stringify({on,team,open:a.slice(0,5),blocked:blocked.slice(0,5)}));
}
for(const on of [0,1]){
 const {g,p,offset}=setup(on,1);
 if(on){
  const before=g.ball.owner;g.v48Carrier(p,g.ball,dt);assert.equal(g.ball.owner,before,'online no auto pass or shot for human');
 }else{
  const result=g.v48Carrier(p,g.ball,dt);assert(Number.isFinite(result.x+result.z));
  console.log('V48 autonomous action '+JSON.stringify({owner:g.ball.owner,passTarget:g.ball.passTarget,variant:g.ball.shotPhysics?.variant,plan:result}));
 }
}
