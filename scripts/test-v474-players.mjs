import {playSeries} from './v474-series.mjs';
import {measureSquads} from './v474-frame-check.mjs';
import {checkPlayerPoses} from './v474-pose-checks.mjs';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html,patchV41Engine} from '../server/v41/gameplay.mjs';
import {patchV4664Graphics} from '../server/v4664/graphics.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
const html=repairMatchStart(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>', start);

const served=gameplayV41Html(html,'47.3');
const candidate=served.slice(served.indexOf('/* LEGACY 27 — self-contained WebGL'),served.indexOf('</script>',served.indexOf('/* LEGACY 27 — self-contained WebGL')));
const base=candidate.slice(0,candidate.indexOf('(function installFootballers()'))+candidate.slice(candidate.indexOf('// Shared V41 mechanics'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const roster=Array.from({length:22},(_,i)=>({id:'V4664'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:85,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80},ovr:81,height:182,skills:4}));
mkdirSync('player-checks',{recursive:true});
try{
 for(const size of [{width:820,height:590},{width:844,height:390},{width:1440,height:900}])for(const software of [false,true]){
  const page=await browser.newPage({viewport:size});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<style>body{margin:0}#pitch{width:100vw;height:100vh;display:block}#minimap{display:none}</style><canvas id="pitch"></canvas><canvas id="minimap" width="160" height="100"></canvas>');
  if(software)await page.evaluate(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k==='webgl'||k==='experimental-webgl'?null:original.call(this,k,...a);};});
  const result=[];
  for(const [name,engine] of [['baseline',base],['candidate',candidate]]){
   await page.evaluate(()=>{const old=document.getElementById('pitch'),canvas=old.cloneNode();old.replaceWith(canvas);});
   await page.addScriptTag({content:engine});
   const stats=await page.evaluate(({roster,name,software})=>{
    const g=new window.LegacyMatch(document.getElementById('pitch'),{home:roster.slice(0,11),away:roster.slice(11),quality:'medium',formation:'4-3-3',minutes:2},{});window.__testGraphics=g;g.v440IntroDone=true;g.v440Intro=null;g.restart=null;g.cameraX=30;g.cameraZ=0;g.seconds=60;
    const methods=['tick','updateUser','movePlayers','moveBall','checkPossession','kickPass','checkGoalAndOut','takeRestart','v41KeeperContact','finishGoalReplay','v440ConfirmedGoal','v440View'].map(k=>g[k]?.toString());
    const snapshot=JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds});
    const api=g.r.gl||g.r,key=g.r.gl?'drawElements':'draw',old=api[key];let calls=0;api[key]=function(...a){calls++;return old.apply(this,a);};
    const times=[];for(let i=0;i<28;i++){calls=0;const t=performance.now();g.render();g.r.gl?.finish();if(i>5)times.push(performance.now()-t);}
    if(snapshot!==JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds}))throw Error('visual render mutated match state');
    if(software&&!g.software)throw Error('forced software fixture failed');
    let pixel;if(g.r.gl){const gl=g.r.gl,a=new Uint8Array(4);gl.readPixels(Math.floor(gl.drawingBufferWidth*.45),Math.floor(gl.drawingBufferHeight*.45),1,1,gl.RGBA,gl.UNSIGNED_BYTE,a);pixel=[...a];if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error after frame');}else pixel=[...g.r.ctx.getImageData(Math.floor(g.r.w*.45),Math.floor(g.r.h*.55),1,1).data];
    return {name,software:g.software,methods,meanMs:times.reduce((a,b)=>a+b,0)/times.length,calls,people:g.v440Stats?.people,particleCount:g.v440Stats?.particles,pixel,canvas:[g.canvas.width,g.canvas.height]};
   },{roster,name,software});
   assert(stats.pixel[3]>0&&stats.pixel.slice(0,3).some(x=>x>20),'visible render');
   await page.screenshot({path:'player-checks/'+size.width+'-'+(software?'canvas':'webgl')+'-'+name+'.png'});
   await page.evaluate(()=>{
     const g=window.__testGraphics,p=g.players[9],r=g.r;
     r.begin({x:p.x+.52,y:1.04,z:p.z+2.85},{x:p.x,y:.92,z:p.z});
     p.face=.18;g.renderPlayer(p,9);r.flush?.();
   });
   await page.screenshot({path:'player-checks/'+size.width+'-'+(software?'canvas':'webgl')+'-'+name+'-close.png'});
   if(size.width===820){
     const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
     const metric=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(v=>[v.name,v.value]));
     const before=await metric(),sample=await page.evaluate(measureSquads),after=await metric();
     console.log('Squad',JSON.stringify({name,software,...sample,taskSeconds:after.TaskDuration-before.TaskDuration,heapBytes:after.JSHeapUsedSize-before.JSHeapUsedSize}));
     await cdp.detach();
   }
   if(name==='candidate'&&size.width===820)console.log('Pose fixtures',software,(await page.evaluate(checkPlayerPoses)).join(', '));
   await page.evaluate(()=>{window.__testGraphics.stop();});
   if(name==='candidate'&&size.width===820&&!software)console.log('Full match series',JSON.stringify(await page.evaluate(playSeries,roster)));
   result.push(stats);
  }
  assert.deepEqual(result[0].methods,result[1].methods,'simulation and ceremony methods must be byte-identical');
  assert.equal(result[0].software,result[1].software,'renderer fallback changed');
  assert.deepEqual(errors,[]);
  for(const r of result)delete r.methods;
  console.log(JSON.stringify({size,requestedSoftware:software,result}));
  await page.close();
 }
}finally{await browser.close();}
