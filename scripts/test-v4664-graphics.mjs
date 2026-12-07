import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html,patchV41Engine} from '../server/v41/gameplay.mjs';
import {patchV4664Graphics} from '../server/v4664/graphics.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
const html=repairMatchStart(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start),base=patchV41Engine(html.slice(start,end),'46.6.2'),candidate=patchV4664Graphics(base);
assert(gameplayV41Html(html,'46.6.2').includes('v4664CreateTexture'));
assert(!gameplayV41Html(html,'46.5.3').includes('v4664CreateTexture'));
new Function(candidate);
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const roster=Array.from({length:22},(_,i)=>({id:'V4664'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:85,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80},ovr:81,height:182,skills:4}));
mkdirSync('graphics-checks',{recursive:true});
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
    const old=g.r.draw;let calls=0;g.r.draw=function(...a){calls++;return old.apply(this,a);};
    const times=[];for(let i=0;i<7;i++){calls=0;const t=performance.now();g.render();g.r.gl?.finish();if(i>1)times.push(performance.now()-t);}
    if(snapshot!==JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds}))throw Error('visual render mutated match state');
    if(software&&!g.software)throw Error('forced software fixture failed');
    let pixel;if(g.r.gl){const gl=g.r.gl,a=new Uint8Array(4);gl.readPixels(Math.floor(gl.drawingBufferWidth*.45),Math.floor(gl.drawingBufferHeight*.45),1,1,gl.RGBA,gl.UNSIGNED_BYTE,a);pixel=[...a];if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error after frame');}else pixel=[...g.r.ctx.getImageData(Math.floor(g.r.w*.45),Math.floor(g.r.h*.55),1,1).data];
    return {name,software:g.software,methods,meanMs:times.reduce((a,b)=>a+b,0)/times.length,calls,people:g.v440Stats?.people,particleCount:g.v440Stats?.particles,pixel,canvas:[g.canvas.width,g.canvas.height]};
   },{roster,name,software});
   assert(stats.pixel[3]>0&&stats.pixel.slice(0,3).some(x=>x>20),'visible render');
   await page.screenshot({path:'graphics-checks/'+size.width+'-'+(software?'canvas':'webgl')+'-'+name+'.png'});
   await page.evaluate(()=>{window.__testGraphics.stop();});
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
