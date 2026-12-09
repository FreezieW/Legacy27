import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {checkPlayerPoses} from './v474-pose-checks.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),html=gameplayV41Html(repairMatchStart(source),'48.2'),start=html.indexOf('/* LEGACY 27 — self-contained WebGL');
const roster=Array.from({length:11},(_,i)=>({id:'V482'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',height:182,stats:{PAC:75,SHO:88,PAS:75,DRI:75,DEF:75,PHY:75,REF:80,DIV:80,HAN:80},ovr:81}));
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
mkdirSync('v482-checks',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:844,height:390}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<style>body{margin:0}#pitch{width:844px;height:390px;display:block}#minimap{display:none}</style><canvas id="pitch"></canvas><canvas id="minimap"></canvas>');
 await page.addScriptTag({content:html.slice(start,html.indexOf('</script>',start))});
 const result=await page.evaluate(opts=>{
  const g=window.__testGraphics=new LegacyMatch(document.querySelector('#pitch'),opts,{});g.restart=null;g.goalFlow=null;g.v440Intro=null;g.v440IntroDone=true;
  const r=g.r,p=g.players[0],b=g.ball;Object.assign(p,{x:-57.7,z:0,face:Math.PI/2,vx:0,vz:0});
  const shapes=[];
  function renderPose(label){
   r.begin({x:p.x+.5,y:1.04,z:p.z-3.4},{x:p.x,y:.92,z:p.z});
   g.renderPlayer(p,0);r.flush?.();r.gl?.finish();
   const gl=r.gl;
   if(gl&&gl.getError()!==gl.NO_ERROR)throw Error('WebGL error '+label);
  }
  renderPose('initial');
  const batch=r.playerBatch,draw=batch||r,old=draw.draw;
  let transforms=[];
  draw.draw=function(name,x,y,z,w,h,d,...rest){if(![x,y,z,w,h,d].every(Number.isFinite))throw Error('Nonfinite pose');transforms.push([name,x,y,z,w,h,d]);return old.call(this,name,x,y,z,w,h,d,...rest);};
  function sample(label){
   transforms=[];renderPose(label);if(transforms.length<15)throw Error('missing pose '+label);
   return transforms;
  }
  const common={diveTimer:0,diveTotal:.56,diveDirection:1,diveHeight:'low',v465JumpY:0};
  Object.assign(p,common);Object.assign(b,{owner:null,from:20,saveBlockedBy:-1,lock:0,x:-55,y:.23,z:0,shotPhysics:null});
  const idle=sample('idle');
  for(const kind of ['low','mid','high','foot']){
   Object.assign(p,common,{diveHeight:kind,diveTimer:.28});const t=sample(kind);
   if(JSON.stringify(t)===JSON.stringify(idle))throw Error(kind+' invisible');
   shapes.push([kind,t]);
  }
  if(JSON.stringify(shapes[0][1])===JSON.stringify(shapes[3][1]))throw Error('foot pose not distinguished');
  Object.assign(p,common);Object.assign(b,{owner:null,from:20,saveBlockedBy:0,lock:.23,shotPhysics:null,x:p.x,y:.5,z:.3});const block=sample('actual parry cue');
  if(JSON.stringify(block)===JSON.stringify(idle))throw Error('parry cue invisible');
  // Real engine decision on a physically uncatchable shot: visible dive,
  // but no save event or fictitious collision.
  Object.assign(p,common);Object.assign(b,{owner:null,from:20,saveBlockedBy:-1,lock:0,x:p.x+2.7,y:.23,z:2.9,vx:-23,vz:0,vy:0,spin:0,shotPhysics:{variant:'lowDriven'},v41Flight:null});g.v439Shot={index:20,team:1,x:-51,z:2.9};
  const saves=g.saves[0];for(let i=0;i<5;i++){g.v48KeeperPlan(p,b,1/60);g.moveBall(1/60);g.resolveKeepers(1/60);}
  if(!(p.diveTimer>0)||g.saves[0]!==saves)throw Error('missed dive not rendered or invented save');
  const attempt=sample('real missed attempt');
  if(JSON.stringify(attempt)===JSON.stringify(idle))throw Error('real attempt invisible');
  draw.draw=old;
  return {backend:g.software?'canvas':'WebGL',selected:p.v482Read?.kind,geometry:shapes.map(([k,a])=>[k,a.length]),actualMissedAttempt:true};
 },{home:roster,away:roster,formation:'4-3-3',minutes:2,quality:'medium'});
 await page.screenshot({path:'v482-checks/actual-missed-dive.png'});
 const poses=await page.evaluate(checkPlayerPoses);
 assert.deepEqual(errors,[]);console.log('V48.2 browser poses '+JSON.stringify({result,regression:poses}));
}finally{await browser.close();}
