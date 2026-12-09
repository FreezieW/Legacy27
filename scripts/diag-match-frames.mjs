import {readFileSync} from 'node:fs';
import {seededRandom} from '../server/v42/trace.mjs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {AuthorityMatch,compileOnlineEngine} from '../server/v40/authority.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const roster=Array.from({length:11},(_,i)=>({id:'perf'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75},ovr:75}));
const opts={home:roster,away:roster,quality:'medium',formation:'4-3-3',minutes:2};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--js-flags=--expose-gc']});
try{for(const version of ['48.3']){
const served=gameplayV41Html(repairMatchStart(source),version),start=served.indexOf('/* LEGACY 27 — self-contained WebGL');
Math.random=seededRandom(483);
const m=new AuthorityMatch(compileOnlineEngine(source,version),opts);
for(let i=0;i<180;i++)m.tick();
m.input(0,{type:'action',action:'pass',power:.6});
const snapshots=[];
let now=Date.now();
for(let i=0;i<26000&&!m.result;i++){
 now+=1000/60;
 if(m.game.onHalf){m.readyHalf(0);m.readyHalf(1);}
 if(m.game.goalFlow?.phase==='replay'){m.skipReplay(0);m.skipReplay(1);}
 if(m.game.restart&&i%60===0)m.input(m.game.restart.team,{type:'action',action:'shoot',power:.6});
 m.tick(now);
 if(i%30===0||m.result){const s=m.snapshot();s.tick=i;snapshots.push(s);}
}
if(!m.result)throw Error('Missing final whistle');

 for(const parityPath of process.argv.slice(2).length?process.argv.slice(2):['server/v40/parity.js']){
  const page=await browser.newPage({viewport:{width:640,height:360}});
  await page.setContent('<div id="match-root"><span class="hud-home"></span><span class="hud-away"></span></div>'+['match-home-v37','match-mode','match-overlay','match-time','match-score'].map(i=>'<div id="'+i+'"></div>').join('')+'<canvas id="pitch" style="width:640px;height:360px"></canvas><canvas id="minimap"></canvas>');
  await page.addScriptTag({content:served.slice(start,served.indexOf('</script>',start))});
  await page.addScriptTag({path:parityPath});
  const metrics=await page.evaluate(async({opts,snapshots,mode})=>{
   const g=new LegacyMatch(document.querySelector('#pitch'),opts,{});
   g.v440Intro=null;g.v440IntroDone=true;g.restart=null;g.paused=false;
   const ui=new Proxy({},{get:()=>()=>{}});
   const originalRender=g.render.bind(g);
   const replica=LegacyParity.createReplica(g,{id:'fixture',side:0,names:['Home','Away'],mode:'rivals'},()=>true,ui);
   const frames=[],work=[];let last;
   for(let i=0;i<snapshots.length;i++){
    const ts=await new Promise(r=>requestAnimationFrame(r)),at=performance.now();
    replica.apply(snapshots[i]);
    if(mode==='canonical')originalRender();else g.render();g.r.gl?.finish();
    if(i>20){frames.push(ts-last);work.push(performance.now()-at);}last=ts;
   }
   const heap=performance.memory?.usedJSHeapSize;g.stop();g.v471DisposeRenderer?.();
   const q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor(a.length*p)];
   return {quarters:Array.from({length:4},(_,j)=>{const a=frames.slice(Math.floor(j*frames.length/4),Math.floor((j+1)*frames.length/4));return {p95:q(a,.95),p99:q(a,.99)};}),crowd:g.v440Stats?.people,mode,heap,backend:g.software?'canvas':'WebGL',frames:frames.length,fps:1000*frames.length/frames.reduce((a,b)=>a+b),p95:q(frames,.95),p99:q(frames,.99),workP95:q(work,.95)};
  },{opts,snapshots,mode:'replica'});
  console.log('V48.3 view '+JSON.stringify({version,parityPath,...metrics}));await page.close();
 }
}}finally{await browser.close();}
