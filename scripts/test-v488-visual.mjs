import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {checkPlayerPoses} from './v474-pose-checks.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),html=gameplayV41Html(repairMatchStart(source),'48.8'),start=html.indexOf('/* LEGACY 27 — self-contained WebGL');
const roster=Array.from({length:11},(_,i)=>({id:'V488'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',height:182,stats:{PAC:75,SHO:88,PAS:75,DRI:75,DEF:75,PHY:75,REF:80,DIV:80,HAN:80},ovr:81}));
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
mkdirSync('v488-checks',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<style>body{margin:0}#pitch{width:960px;height:540px;display:block}#minimap{display:none}</style><canvas id="pitch"></canvas><canvas id="minimap"></canvas>');
 await page.addScriptTag({content:html.slice(start,html.indexOf('</script>',start))});
 await page.evaluate(opts=>{
  const g=window.__testGraphics=new LegacyMatch(document.querySelector('#pitch'),opts,{});g.restart=null;g.goalFlow=null;g.v440Intro=null;g.v440IntroDone=true;
  const p=g.players[0];Object.assign(p,{x:-57.7,z:0,face:Math.PI/2,vx:0,vz:0});g.active=-1;
 },{home:roster,away:roster,formation:'4-3-3',minutes:2,quality:'medium'});
 for(const kind of ['low','mid','high','jump','foot']){
  const phases=[];
  for(const phase of [.05,.25,.5,.75,.98]){
   const pose=await page.evaluate(({kind,phase})=>{
    const g=window.__testGraphics,r=g.r,p=g.players[0],b=g.ball;
    Object.assign(p,{diveHeight:kind,diveTimer:kind==='jump'?0:.72*(1-phase),diveTotal:.72,diveDirection:1,v465JumpY:kind==='high'||kind==='jump'?.48*Math.sin(Math.PI*phase):0});
    Object.assign(b,{owner:null,from:20,saveBlockedBy:-1,lock:0,x:p.x+.18,y:kind==='low'?.4:kind==='mid'?1:1.9,z:kind==='jump'?0:1,shotPhysics:{variant:'normal'}});
    r.begin({x:p.x+4,y:2.05,z:p.z-3.1},{x:p.x,y:1,z:p.z});g.renderPitch();g.renderPlayer(p,0);g.renderBall();r.flush?.();r.gl?.finish();
    const batch=r.playerBatch,draw=batch||r,old=draw.draw,transforms=[];
    draw.draw=function(name,x,y,z,w,h,d,...rest){if(![x,y,z,w,h,d].every(Number.isFinite))throw Error('Nonfinite pose');transforms.push([name,x,y,z,w,h,d]);return old.call(this,name,x,y,z,w,h,d,...rest);};
    const before=JSON.stringify({p,b});
    try{r.begin({x:p.x+4,y:2.05,z:p.z-3.1},{x:p.x,y:1,z:p.z});g.renderPitch();g.renderPlayer(p,0);g.renderBall();r.flush?.();r.gl?.finish();}finally{draw.draw=old;}
    if(before!==JSON.stringify({p,b}))throw Error('renderer mutated simulation');
    if(r.gl&&r.gl.getError()!==r.gl.NO_ERROR)throw Error('GL error');
    return transforms;
   },{kind,phase});
   phases.push(JSON.stringify(pose));if(phase===.5)await page.screenshot({path:'v488-checks/'+kind+'-dive.png'});
  }
  assert(new Set(phases).size>=4,kind+' poses distinct');
 }
 const labels=await page.evaluate(checkPlayerPoses);assert.deepEqual(errors,[]);console.log('V48.8 real renderer five keeper poses and historical pose regressions '+JSON.stringify(labels));
}finally{await browser.close();}
