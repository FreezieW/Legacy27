import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
const src=repairMatchStart(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
const roster=Array.from({length:11},(_,i)=>({id:'lab'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75},ovr:75}));
const opts={home:roster,away:roster,quality:'high',formation:'4-3-3',minutes:2};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const rows=[];mkdirSync('v481-checks',{recursive:true});
try{
 for(const version of ['48.0','48.1']){
  const html=gameplayV41Html(src,version),start=html.indexOf('/* LEGACY 27 — self-contained WebGL');
  const page=await browser.newPage({viewport:{width:640,height:360}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<style>body{margin:0}#pitch{width:640px;height:360px;display:block}#minimap{display:none}</style><canvas id="pitch"></canvas><canvas id="minimap"></canvas>');
  await page.addScriptTag({content:html.slice(start,html.indexOf('</script>',start))});
  const data=await page.evaluate(async opts=>{
   const g=new LegacyMatch(document.querySelector('#pitch'),opts,{});g.v440IntroDone=true;g.v440Intro=null;g.restart=null;g.paused=false;
   const methods=['tick','updateUser','movePlayers','moveBall','checkPossession','kickPass','checkGoalAndOut','takeRestart','v41KeeperContact','finishGoalReplay','v440ConfirmedGoal','v440View','resolveKeepers','updateAI'].map(k=>g[k]?.toString());
   const scenes=[['pitch',{x:0,y:8,z:0},{x:0,y:0,z:13}],['partial',{x:22,y:17,z:18},{x:48,y:3,z:-8}],['stand',{x:35,y:12,z:12},{x:69,y:5,z:0}],['cinematic',{x:-40,y:18,z:22},{x:-70,y:8,z:0}],['goal',{x:35,y:6,z:10},{x:50,y:2,z:5}],['corner',{x:49,y:6,z:31},{x:61,y:2,z:0}],['limbs',{x:0,y:20,z:38},{x:10,y:2,z:-10}]];
   const results=[];const q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.min(a.length-1,Math.floor(a.length*p))];
   for(const [scene,camera,target] of scenes){
    g.seconds=60;g.v440Reaction=scene==='goal'?{id:1,team:0,kind:'goal',elapsed:2,duration:9.5}:null;
    g.v440Intro=scene==='cinematic'?{elapsed:1,duration:2.6}:null;
    g.goalFlow=scene==='limbs'?{phase:'limbs',elapsed:5,duration:10,id:1,team:0,x:45,z:0,scorer:9}:null;
    const state=JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds});
    const frame=[],work=[],draws=[],calls=[],people=[],cull=[],flags=[],particles=[];
    let last;
    for(let i=0;i<26;i++){
     const ts=await new Promise(r=>requestAnimationFrame(r)),at=performance.now();
     g.r.begin(camera,target);g.renderPitch();g.v440Crowd(camera);g.r.flush?.();g.r.gl?.finish();
     if(i>5){frame.push(ts-last);work.push(performance.now()-at);const s=g.v440Stats;draws.push(s.draws);calls.push(s.drawCalls);people.push(s.people);cull.push(s.culledPeople||0);flags.push(s.flags);particles.push(s.particles);}
     last=ts;
    }
    if(state!==JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds}))throw Error('render mutated simulation');
    if(g.r.gl&&g.r.gl.getError()!==g.r.gl.NO_ERROR)throw Error('GL error');
    const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
    results.push({scene,backend:g.software?'canvas':'WebGL',fps:1000/avg(frame),frameMean:avg(frame),p95:q(frame,.95),p99:q(frame,.99),workMean:avg(work),workP95:q(work,.95),commands:avg(draws),drawCalls:avg(calls),people:avg(people),culledSlots:avg(cull),flags:avg(flags),particles:avg(particles)});
   }
   return {methods,results};
  },opts);
  assert.deepEqual(errors,[]);await page.screenshot({path:'v481-checks/'+version+'.png'});await page.close();
  rows.push(data);console.log('V48.1 stadium '+JSON.stringify({version,results:data.results}));
 }
 assert.deepEqual(rows[0].methods,rows[1].methods,'V48 simulation/ceremony methods changed');
 for(let i=0;i<rows[0].results.length;i++){const a=rows[0].results[i],b=rows[1].results[i];assert.equal(a.backend,b.backend);assert.equal(a.flags,b.flags,'flag count changed');assert(b.commands<=a.commands+10,'unexpected additional commands');}
 assert(rows[1].results.some(x=>x.culledSlots>0),'no actual frustum reduction');
}finally{await browser.close();}
