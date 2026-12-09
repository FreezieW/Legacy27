import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {checkPlayerPoses} from './v474-pose-checks.mjs';
const source=repairMatchStart(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
const roster=Array.from({length:11},(_,i)=>({id:'lab'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',height:182,stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75,REF:75},ovr:75}));
const opts={home:roster,away:roster,quality:'high',formation:'4-3-3',minutes:2};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
mkdirSync('v483-checks',{recursive:true});
try{
 const metrics=[];
 // Deliberately test the same GPU work and exact visible geometry in each
 // release, plus a forced mobile-class 128-vector GL limit.
 for(const version of ['48.3']){
  const html=gameplayV41Html(source,version),start=html.indexOf('/* LEGACY 27 — self-contained WebGL');
  const page=await browser.newPage({viewport:{width:640,height:360}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<style>body{margin:0}#pitch{width:640px;height:360px;display:block}#minimap{display:none}</style><canvas id="pitch"></canvas><canvas id="minimap"></canvas><div id="overlay"></div>');
  await page.addScriptTag({content:html.slice(start,html.indexOf('</script>',start))});
  const data=await page.evaluate(async({opts,version})=>{
   const g=window.__testGraphics=new LegacyMatch(document.querySelector('#pitch'),opts,{});g.v440IntroDone=true;g.v440Intro=null;g.restart=null;g.paused=false;
   const gl=g.r.gl;if(!gl)throw Error('WebGL unavailable');
   const timer=gl.getExtension('EXT_disjoint_timer_query');
   let calls=0,uploads=0,triangles=0,instances=0;const originalDraw=gl.drawElements.bind(gl),originalBuffer=gl.bufferData.bind(gl);
   gl.drawElements=(...a)=>{calls++;if(a[0]===gl.TRIANGLES)triangles+=a[1]/3;return originalDraw(...a);};gl.bufferData=(...a)=>{uploads++;return originalBuffer(...a);};
   const ext=gl.getExtension('ANGLE_instanced_arrays'),oldInst=ext?.drawElementsInstancedANGLE?.bind(ext);
   if(ext&&oldInst)ext.drawElementsInstancedANGLE=(...a)=>{calls++;instances+=a[4];if(a[0]===gl.TRIANGLES)triangles+=a[1]*a[4]/3;return oldInst(...a);};
   const camera={x:35,y:12,z:12},target={x:69,y:5,z:0};
   const scenes=['visible','hidden','hidden','visible'].map(scene=>[scene,camera,target]);
   const results=[],q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.min(a.length-1,Math.floor(a.length*p))],avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
   for(const [scene,camera,target] of scenes){
    g.seconds=60;g.v440Reaction=scene==='goal'?{id:1,team:0,kind:'goal',elapsed:2,duration:9.5}:null;
    g.v440Intro=scene==='cinematic'?{elapsed:1,duration:2.6}:null;
    g.goalFlow=scene==='limbs'?{phase:'limbs',elapsed:5,duration:10,id:1,team:0,x:45,z:0,scorer:9}:null;
    // Keep quality identical; the production adaptive quality control is not modified.
    if(g.v440Perf)g.v440Perf.reduced=false;
    const state=JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds});
    const gpuQueries=[],frame=[],work=[],draws=[],counts=[],people=[],geometry=[],instanceCounts=[],cull=[],flags=[],particles=[],pools=[],buffers=[];
    let last;
    for(let i=0;i<32;i++){
     const ts=await new Promise(r=>requestAnimationFrame(r)),at=performance.now();calls=uploads=triangles=instances=0;
     const query=timer&&i>7?timer.createQueryEXT():null;
     if(query)timer.beginQueryEXT(timer.TIME_ELAPSED_EXT,query);
     g.r.begin(camera,target);g.renderPitch();if(scene==='visible')g.v440Crowd(camera);else g.v440Stats={people:0,draws:0,flags:0,particles:0};
     for(let j=0;j<g.players.length;j++)g.renderPlayer(g.players[j],j);
     g.renderBall();g.r.flush?.();
     if(query){timer.endQueryEXT(timer.TIME_ELAPSED_EXT);gpuQueries.push(query);}
     gl.finish();
     if(i>7){frame.push(ts-last);work.push(performance.now()-at);const s=g.v440Stats;draws.push(s.draws);counts.push(calls);people.push(s.people);geometry.push(triangles);instanceCounts.push(instances);cull.push(s.culledPeople||0);flags.push(s.flags);particles.push(s.particles);pools.push(g.v483Rows?.length||0);buffers.push(uploads);}
     last=ts;
    }
    if(state!==JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds}))throw Error('renderer mutated simulation');
    if(gl.getError()!==gl.NO_ERROR)throw Error('GL error');
    const gpuTimes=[];
    if(timer&&gpuQueries.length){
     await new Promise(resolve=>requestAnimationFrame(resolve));
     if(!gl.getParameter(timer.GPU_DISJOINT_EXT))for(const query of gpuQueries){
      if(timer.getQueryObjectEXT(query,timer.QUERY_RESULT_AVAILABLE_EXT))gpuTimes.push(timer.getQueryObjectEXT(query,timer.QUERY_RESULT_EXT)/1e6);
     }
     for(const query of gpuQueries)timer.deleteQueryEXT(query);
    }
    results.push({scene,completedGpuQueries:gpuTimes.length,gpuP95:gpuTimes.length?q(gpuTimes,.95):null,backend:'WebGL',fps:1000/avg(frame),frameMean:avg(frame),p95:q(frame,.95),p99:q(frame,.99),workMean:avg(work),workP95:q(work,.95),commands:avg(draws),drawCalls:avg(counts),people:avg(people),triangles:avg(geometry),instances:avg(instanceCounts),culledSlots:avg(cull),flags:avg(flags),particles:avg(particles),poolRows:Math.max(...pools),bufferUploads:avg(buffers),heap:performance.memory?.usedJSHeapSize});
   }
   // Existing rig pose checks (all ordinary animations/celebration/keeper).
   g.goalFlow=null;g.v440Intro=null;
   // Compare GL command count at same geometry after simulating the actual
   // mobile-class 128 vertex uniform vector limit.
   g.r.playerBatch?.dispose();g.r.playerBatch=undefined;
   const gp=gl.getParameter.bind(gl);gl.getParameter=(name)=>name===gl.MAX_VERTEX_UNIFORM_VECTORS?128:gp(name);
   const p=g.players[0];g.r.begin({x:p.x+.5,y:1.04,z:p.z-3.4},{x:p.x,y:.92,z:p.z});calls=0;
   g.renderPlayer(p,0);g.r.flush?.();gl.finish();
   const limited={drawCalls:calls,hasBatch:!!g.r.playerBatch,maxVectors:128};
   if(gl.getError()!==gl.NO_ERROR)throw Error('limited GL error');
   gl.getParameter=gp;g.r.playerBatch?.dispose();g.r.playerBatch=undefined;
   return {results,limited,gpuTimer:!!gl.getExtension('EXT_disjoint_timer_query'),geometry:gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS)};
  },{opts,version});
  const poses=await page.evaluate(checkPlayerPoses);assert(poses.length>=40);
  await page.screenshot({path:'v483-checks/'+version+'.png'});
  const disposed=await page.evaluate(()=>{const g=window.__testGraphics;g.stop();g.v471DisposeRenderer?.();return {mesh:Object.keys(g.r.meshes).length,batch:!!g.r.playerBatch,crowd:!!g.r.v440Instance,rows:!!g.v483Rows};});assert.equal(disposed.mesh,0);assert(!disposed.batch&&!disposed.crowd&&!disposed.rows);
  assert.deepEqual(errors,[]);await page.close();
  metrics.push({version,...data});console.log('V48.3 render '+JSON.stringify({version,...data,disposed,poses:poses.length}));
 }
}finally{await browser.close();}
