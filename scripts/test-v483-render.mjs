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
 for(const version of ['47.3','48.2','48.3']){
  const html=gameplayV41Html(source,version),start=html.indexOf('/* LEGACY 27 — self-contained WebGL');
  const page=await browser.newPage({viewport:{width:640,height:360}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<style>body{margin:0}#pitch{width:640px;height:360px;display:block}#minimap{display:none}</style><canvas id="pitch"></canvas><canvas id="minimap"></canvas><div id="overlay"></div>');
  await page.addScriptTag({content:html.slice(start,html.indexOf('</script>',start))});
  const data=await page.evaluate(async({opts,version})=>{
   const g=window.__testGraphics=new LegacyMatch(document.querySelector('#pitch'),opts,{});g.v440IntroDone=true;g.v440Intro=null;g.restart=null;g.paused=false;
   const gl=g.r.gl;if(!gl)throw Error('WebGL unavailable');
   let calls=0,uploads=0;const originalDraw=gl.drawElements.bind(gl),originalBuffer=gl.bufferData.bind(gl);
   gl.drawElements=(...a)=>{calls++;return originalDraw(...a);};gl.bufferData=(...a)=>{uploads++;return originalBuffer(...a);};
   const ext=gl.getExtension('ANGLE_instanced_arrays'),oldInst=ext?.drawElementsInstancedANGLE?.bind(ext);
   if(ext&&oldInst)ext.drawElementsInstancedANGLE=(...a)=>{calls++;return oldInst(...a);};
   const scenes=[['pitch',{x:0,y:8,z:0},{x:0,y:0,z:13}],['stand',{x:35,y:12,z:12},{x:69,y:5,z:0}],['cinematic',{x:-40,y:18,z:22},{x:-70,y:8,z:0}],['corner',{x:49,y:6,z:31},{x:61,y:2,z:0}],['goal',{x:35,y:6,z:10},{x:50,y:2,z:5}],['limbs',{x:0,y:20,z:38},{x:10,y:2,z:-10}]];
   const results=[],q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.min(a.length-1,Math.floor(a.length*p))],avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
   for(const [scene,camera,target] of scenes){
    g.seconds=60;g.v440Reaction=scene==='goal'?{id:1,team:0,kind:'goal',elapsed:2,duration:9.5}:null;
    g.v440Intro=scene==='cinematic'?{elapsed:1,duration:2.6}:null;
    g.goalFlow=scene==='limbs'?{phase:'limbs',elapsed:5,duration:10,id:1,team:0,x:45,z:0,scorer:9}:null;
    // Keep quality identical; the production adaptive quality control is not modified.
    if(g.v440Perf)g.v440Perf.reduced=false;
    const state=JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds});
    const frame=[],work=[],draws=[],counts=[],people=[],cull=[],flags=[],particles=[],pools=[],buffers=[];
    let last;
    for(let i=0;i<32;i++){
     const ts=await new Promise(r=>requestAnimationFrame(r)),at=performance.now();calls=uploads=0;
     g.r.begin(camera,target);g.renderPitch();g.v440Crowd(camera);
     for(let j=0;j<g.players.length;j++)g.renderPlayer(g.players[j],j);
     g.renderBall();g.r.flush?.();gl.finish();
     if(i>7){frame.push(ts-last);work.push(performance.now()-at);const s=g.v440Stats;draws.push(s.draws);counts.push(calls);people.push(s.people);cull.push(s.culledPeople||0);flags.push(s.flags);particles.push(s.particles);pools.push(g.v483Rows?.length||0);buffers.push(uploads);}
     last=ts;
    }
    if(state!==JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds}))throw Error('renderer mutated simulation');
    if(gl.getError()!==gl.NO_ERROR)throw Error('GL error');
    results.push({scene,backend:'WebGL',fps:1000/avg(frame),frameMean:avg(frame),p95:q(frame,.95),p99:q(frame,.99),workMean:avg(work),workP95:q(work,.95),commands:avg(draws),drawCalls:avg(counts),people:avg(people),culledSlots:avg(cull),flags:avg(flags),particles:avg(particles),poolRows:Math.max(...pools),bufferUploads:avg(buffers),heap:performance.memory?.usedJSHeapSize});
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
   return {results,limited,geometry:gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS)};
  },{opts,version});
  const poses=await page.evaluate(checkPlayerPoses);assert(poses.length>=40);
  await page.screenshot({path:'v483-checks/'+version+'.png'});
  const disposed=await page.evaluate(()=>{const g=window.__testGraphics;g.stop();g.v471DisposeRenderer?.();return {mesh:Object.keys(g.r.meshes).length,batch:!!g.r.playerBatch,crowd:!!g.r.v440Instance,rows:!!g.v483Rows};});assert.equal(disposed.mesh,0);assert(!disposed.batch&&!disposed.crowd&&!disposed.rows);
  assert.deepEqual(errors,[]);await page.close();
  metrics.push({version,...data});console.log('V48.3 render '+JSON.stringify({version,...data,disposed,poses:poses.length}));
 }
 const a=metrics[1],b=metrics[2];assert(b.limited.hasBatch&&b.limited.drawCalls<a.limited.drawCalls,'mobile-class batching');
 for(let i=0;i<a.results.length;i++){
  const x=a.results[i],y=b.results[i];for(const k of ['commands','drawCalls','people','culledSlots','flags','particles'])assert.equal(y[k],x[k],k+' changed '+x.scene);
 }
 // Actual existing Squad Battles menu, monotonic deadline and navigation.
 const html=gameplayV41Html(source,'48.3'),mark=html.indexOf('window.LegacyV465UI={render,updateReady};');
 assert(mark>0);const script=html.lastIndexOf('<script>',mark)+8;
 const page=await browser.newPage();
 await page.setContent('<div id="overlay"></div>');const epoch=new Date('2026-01-01T00:00:00Z');await page.clock.install({time:epoch});await page.clock.pauseAt(new Date(epoch.getTime()+1000));
 await page.addScriptTag({content:html.slice(script,html.indexOf('</script>',mark))});
 const setup=async(mode,online=false)=>page.evaluate(({mode,online})=>{
  const overlay=document.querySelector('#overlay'),players=Array.from({length:22},(_,i)=>({team:i<11?0:1,index:i%11,info:{last:'Fixture '+i,ovr:75},homeX:-48+(i%11)*8,homeZ:(i%4-1.5)*15,x:0,z:0}));
  const game={players,score:[1,0],opts:{formation:'4-3-3',minutes:2,zoom:2.05},onHalf:true,ended:false,running:false,ball:{}};
  window.__half={count:0,game};
  const c={game,names:['OWN','OTHER'],kind:'halftime',mode,time:'45:00',data:{score:[1,0],shots:[1,0]},online,halfStatus:online?{remainingMs:10000,ready:[false,false]}:null,action:a=>{if(a==='continue'){window.__half.count++;game.onHalf=false;}}};
  window.LegacyV465UI.render(overlay,c);
 },{mode,online});
 const remaining=()=>page.locator('[data-v465-ready]').innerText();
 await setup('SQUAD BATTLES');assert((await remaining()).includes('10 s'));
 await page.clock.runFor(4000);await page.evaluate(()=>document.querySelector('[data-v465-action="facts"]').click());await page.clock.runFor(3000);assert((await remaining()).includes('3 s'),await remaining());
 await page.evaluate(()=>document.querySelector('[data-v465-action="overview"]').click());await page.clock.runFor(2999);assert.equal(await page.evaluate(()=>__half.count),0);await page.clock.runFor(1);assert.equal(await page.evaluate(()=>__half.count),1);await page.clock.runFor(2000);assert.equal(await page.evaluate(()=>__half.count),1);
 await setup('SQUAD BATTLES');await page.clock.runFor(2300);await page.evaluate(()=>document.querySelector('[data-v465-action="continue"]').click());assert.equal(await page.evaluate(()=>__half.count),1);await page.clock.runFor(12000);assert.equal(await page.evaluate(()=>__half.count),1);
 await setup('TRAININGSARENA');assert(await page.locator('[data-v465-ready]').isHidden());await page.clock.runFor(12000);assert.equal(await page.evaluate(()=>__half.count),0);
 await setup('RIVALS',true);assert((await remaining()).includes('10 s'));await page.clock.runFor(12000);assert.equal(await page.evaluate(()=>__half.count),0,'client may not independently continue rivals');
 console.log('V48.3 real DOM clock: Squad Battles 10s, submenu keeps deadline, manual continues once, arena unchanged, Rivals client cannot auto-continue');
 await page.close();
}finally{await browser.close();}
