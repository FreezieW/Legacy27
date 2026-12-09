import {readFileSync} from 'node:fs';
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
const m=new AuthorityMatch(compileOnlineEngine(source,version),opts);
for(let i=0;i<180;i++)m.tick();
m.input(0,{type:'action',action:'pass',power:.6});
const snapshots=[];
for(let i=0;i<360;i++){m.tick();if(i%3===0){const s=m.snapshot();s.tick=i;snapshots.push(s);}}

 for(const mode of ['canonical','replica','replica','canonical']){
  const page=await browser.newPage({viewport:{width:640,height:360}});
  await page.setContent('<div id="match-root"><span class="hud-home"></span><span class="hud-away"></span></div>'+['match-home-v37','match-mode','match-overlay','match-time','match-score'].map(i=>'<div id="'+i+'"></div>').join('')+'<canvas id="pitch" style="width:640px;height:360px"></canvas><canvas id="minimap"></canvas>');
  await page.addScriptTag({content:served.slice(start,served.indexOf('</script>',start))});
  await page.addScriptTag({path:'server/v40/parity.js'});
  const metrics=await page.evaluate(async({opts,snapshots,mode})=>{
   const g=new LegacyMatch(document.querySelector('#pitch'),opts,{});
   g.v440Intro=null;g.v440IntroDone=true;g.restart=null;g.paused=false;
   const ui=new Proxy({},{get:()=>()=>{}});
   const originalRender=g.render.bind(g);
   const replica=LegacyParity.createReplica(g,{id:'fixture',side:0,names:['Home','Away'],mode:'rivals'},()=>true,ui);
   const frames=[],work=[];let last;
   for(let i=0;i<180;i++){
    const ts=await new Promise(r=>requestAnimationFrame(r)),at=performance.now();
    if(i%3===0)replica.apply(snapshots[i/3]);
    if(mode==='canonical')originalRender();else g.render();g.r.gl?.finish();
    if(i>20){frames.push(ts-last);work.push(performance.now()-at);}last=ts;
   }
   const heap=performance.memory?.usedJSHeapSize;g.stop();g.v471DisposeRenderer?.();
   const q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor(a.length*p)];
   return {crowd:g.v440Stats?.people,mode,heap,backend:g.software?'canvas':'WebGL',frames:frames.length,fps:1000*frames.length/frames.reduce((a,b)=>a+b),p95:q(frames,.95),p99:q(frames,.99),workP95:q(work,.95)};
  },{opts,snapshots,mode});
  console.log('V48.3 view '+JSON.stringify({version,...metrics}));await page.close();
 }
}}finally{await browser.close();}
