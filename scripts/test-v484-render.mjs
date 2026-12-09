import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
const source=repairMatchStart(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
const roster=Array.from({length:11},(_,i)=>({id:'lab'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',height:182,stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75,REF:75},ovr:75}));
const opts={home:roster,away:roster,quality:'high',formation:'4-3-3',minutes:2};
const scenes=[
 ['gameplay',{x:0,y:8,z:0},{x:0,y:0,z:13}],
 ['sideline',{x:0,y:16,z:-19},{x:0,y:5,z:50}],
 ['endstand',{x:35,y:12,z:12},{x:69,y:5,z:0}],
 ['corner',{x:49,y:6,z:31},{x:61,y:2,z:0}],
 ['freekick',{x:20,y:4,z:0},{x:60,y:2,z:0}],
 ['penalty',{x:43,y:3,z:0},{x:60,y:1,z:0}],
 ['goal',{x:35,y:6,z:10},{x:50,y:2,z:5}],
 ['cinematic',{x:-40,y:18,z:22},{x:-70,y:8,z:0}],
 ['close',{x:57,y:3,z:0},{x:77,y:3,z:0}],
 ['limbs',{x:0,y:20,z:38},{x:10,y:2,z:-10}]
];
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
mkdirSync('v484-checks',{recursive:true});
try{
 const results=[];
 for(const version of ['48.3','48.4']){
  const html=gameplayV41Html(source,version),start=html.indexOf('/* LEGACY 27 — self-contained WebGL');
  const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.text().includes('V48.4 sprite fallback'))errors.push(m.text());});
  await page.setContent('<style>body{margin:0}#pitch{width:960px;height:540px;display:block}#minimap{display:none}</style><canvas id="pitch"></canvas><canvas id="minimap"></canvas><div id="overlay"></div>');
  await page.addScriptTag({content:html.slice(start,html.indexOf('</script>',start))});
  await page.evaluate(({opts})=>{
   const g=window.__g=new LegacyMatch(document.querySelector('#pitch'),opts,{});g.v440IntroDone=true;g.v440Intro=null;g.restart=null;g.paused=false;
   const gl=g.r.gl;if(!gl)throw Error('WebGL unavailable');
   const ext=gl.getExtension('ANGLE_instanced_arrays');if(!ext)throw Error('instancing unavailable');
   const counts=window.__counts={calls:0,triangles:0,spriteInstances:0};
   const num=(mode,n)=>mode===gl.TRIANGLES?n/3:mode===gl.TRIANGLE_STRIP||mode===gl.TRIANGLE_FAN?Math.max(0,n-2):0;
   const de=gl.drawElements.bind(gl),da=gl.drawArrays.bind(gl),dei=ext.drawElementsInstancedANGLE.bind(ext),dai=ext.drawArraysInstancedANGLE.bind(ext);
   gl.drawElements=(mode,n,...args)=>{counts.calls++;counts.triangles+=num(mode,n);return de(mode,n,...args);};
   gl.drawArrays=(mode,first,n)=>{counts.calls++;counts.triangles+=num(mode,n);return da(mode,first,n);};
   ext.drawElementsInstancedANGLE=(mode,n,type,offset,instances)=>{counts.calls++;counts.triangles+=num(mode,n)*instances;return dei(mode,n,type,offset,instances);};
   ext.drawArraysInstancedANGLE=(mode,first,n,instances)=>{counts.calls++;counts.triangles+=num(mode,n)*instances;if(n===6)counts.spriteInstances+=instances;return dai(mode,first,n,instances);};
  },{opts});
  for(const [scene,camera,target] of scenes){
   const data=await page.evaluate(async({scene,camera,target})=>{
    const g=window.__g,gl=g.r.gl,counts=window.__counts;
    g.seconds=60;g.v440Reaction=scene==='goal'?{id:1,team:0,kind:'goal',elapsed:2,duration:9.5}:null;
    g.v440Intro=scene==='cinematic'?{elapsed:1,duration:2.6}:null;
    g.goalFlow=scene==='limbs'?{phase:'limbs',elapsed:5,duration:10,id:1,team:0,x:45,z:0,scorer:9}:null;
    const before=JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds});
    const rows=[];let last;
    for(let i=0;i<24;i++){
     if(g.v440Perf)g.v440Perf.reduced=false;
     const ts=await new Promise(r=>requestAnimationFrame(r)),at=performance.now();
     counts.calls=counts.triangles=counts.spriteInstances=0;
     g.r.begin(camera,target);g.renderPitch();g.v440Crowd(camera);
     for(let j=0;j<g.players.length;j++)g.renderPlayer(g.players[j],j);
     g.renderBall();g.r.flush?.();const submitted=performance.now();gl.finish();
     const s=g.v440Stats;if(i>5)rows.push({frame:ts-last,submission:submitted-at,sync:performance.now()-at,calls:counts.calls,triangles:counts.triangles,spriteInstances:counts.spriteInstances,people:s.people,spritePeople:s.spritePeople||0,spriteTriangles:s.spriteTriangles||0,fans:s.fans,flags:s.flags,particles:s.particles,atlas:s.spriteAtlasBytes||0,heap:performance.memory?.usedJSHeapSize||0});
     last=ts;
    }
    if(before!==JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds}))throw Error('simulation mutation');
    if(gl.getError()!==gl.NO_ERROR)throw Error('GL error in '+scene);
    const avg=k=>rows.reduce((n,r)=>n+r[k],0)/rows.length,q=(k,p)=>rows.map(r=>r[k]).sort((a,b)=>a-b)[Math.min(rows.length-1,Math.floor(rows.length*p))];
    return {scene,meanMs:avg('frame'),p95Ms:q('frame',.95),p99Ms:q('frame',.99),cpuSubmissionMeanMs:avg('submission'),cpuSubmissionP95Ms:q('submission',.95),syncMeanMs:avg('sync'),calls:avg('calls'),triangles:avg('triangles'),people:avg('people'),spritePeople:avg('spritePeople'),spriteTriangles:avg('spriteTriangles'),spriteInstances:avg('spriteInstances'),fans:avg('fans'),flags:avg('flags'),particles:avg('particles'),atlasBytes:avg('atlas'),heapBytes:avg('heap')};
   },{scene,camera,target});
   results.push({version,...data});console.log('V48.4 scene '+JSON.stringify({version,...data}));
   await page.screenshot({path:'v484-checks/'+version+'-'+scene+'.png'});
  }
  const disposed=await page.evaluate(()=>{const g=window.__g;g.stop();g.v471DisposeRenderer?.();return {mesh:Object.keys(g.r.meshes).length,sprite:!!g.r.v484Sprite,rows:!!g.v484SpriteState};});
  assert.equal(disposed.mesh,0);assert(!disposed.sprite&&!disposed.rows);assert.deepEqual(errors,[]);
  await page.close();
 }
 writeFileSync('v484-checks/metrics.json',JSON.stringify({backend:'Chromium SwiftShader software WebGL',gpuTiming:false,scenes:results},null,2));
 const b=results.filter(r=>r.version==='48.4'),a=results.filter(r=>r.version==='48.3');
 const stand=b.find(r=>r.scene==='endstand'),base=a.find(r=>r.scene==='endstand');
 assert(stand.spritePeople>0&&stand.spriteInstances===stand.spritePeople&&stand.spriteTriangles===2*stand.spritePeople,'instanced billboard geometry');
 assert(stand.triangles<base.triangles,'endstand whole-scene geometry must decrease');
 const close=b.find(r=>r.scene==='close');assert(close.people>0&&close.people>close.spritePeople,'close camera retains actual 3D spectators');
 assert(b.find(r=>r.scene==='limbs').fans>0,'pitch invasion must still render');
 assert.equal(b.find(r=>r.scene==='limbs').fans,a.find(r=>r.scene==='limbs').fans,'pitch invasion count retained');
 console.log('V48.4 candidate focused browser checks passed; physical-device GPU and actual camera-flow acceptance still required.');
}finally{await browser.close();}
