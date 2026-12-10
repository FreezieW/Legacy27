// Real full match tick in the actual browser engine, plus rendering of
// authority snapshots through the existing remote interpolation layer.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {setupKeeperScene,stepKeeperScene,summarizeKeeperScene} from './v4881-scenes.mjs';
const source=repairMatchStart(readFileSync('public/index.html','utf8')),html=gameplayV41Html(source,'48.8.1'),start=html.indexOf('/* LEGACY 27 — self-contained WebGL');
const roster=Array.from({length:11},(_,i)=>({id:'V4881Full'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',height:182,stats:{PAC:75,SHO:88,PAS:75,DRI:75,DEF:79,PHY:80,REF:80,DIV:80,HAN:80},ovr:81}));
const opts={home:roster,away:roster,formation:'4-3-3',minutes:4,quality:'medium',mode:'squad'};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results=[];
mkdirSync('v4881-checks',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<style>body{margin:0}#pitch{width:960px;height:540px;display:block}#minimap{display:none}</style><canvas id="pitch"></canvas><canvas id="minimap"></canvas><div id="overlay"></div>');
 await page.addScriptTag({content:html.slice(start,html.indexOf('</script>',start))});
 await page.addScriptTag({content:[setupKeeperScene,stepKeeperScene,summarizeKeeperScene].map(f=>f.toString()).join('\n')});
 await page.addScriptTag({content:readFileSync('server/v40/parity.js','utf8')});
 await page.evaluate(()=>{
  window.drawFullKeeper=(g,k,i)=>{const s=k.team===0?1:-1,goal=-s*60,r=g.r;r.begin({x:goal+s*6,y:2.8,z:-s*4.8},{x:goal+s*2.7,y:1.15,z:0});g.renderPitch();g.renderPlayer(k,i);g.renderBall();r.flush?.();r.gl?.finish();if(r.gl&&r.gl.getError()!==r.gl.NO_ERROR)throw Error('GL error');};
 });
 for(const label of ['shot-high-left','shot-mid-right','lob','front','side']){
  await page.evaluate(({opts,label})=>{
   if(window.__scene){window.__scene.g.stop();window.__scene.g.v471DisposeRenderer?.();}
   let seed=4881;Math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
   window.__scene=setupKeeperScene(new LegacyMatch(document.querySelector('#pitch'),opts,{}),label);
  },{opts,label});
  for(const at of [0,6,14,24,36,48,66,80]){
   await page.evaluate(at=>{const s=window.__scene;while(s.tick<at)stepKeeperScene(s,true);drawFullKeeper(s.g,s.k,0);},at);
   await page.screenshot({path:'v4881-checks/full-squad-'+label+'-'+at+'.png'});
  }
  const r=await page.evaluate(()=>{const s=window.__scene;return {...summarizeKeeperScene(s),claim:s.k.v4881LastClaim||null};});results.push(r);console.log('V48.8.1 full browser tick '+JSON.stringify({...r,frames:undefined}));
 }
 assert(results.some(r=>r.label==='shot-high-left'&&r.travel>1&&r.maxY>.6&&r.launched),'full offline tick did not execute real flight');
 assert(results.find(r=>r.label==='front').claim?.previousOwner===20,'full offline direct claim');
 assert(results.find(r=>r.label==='side').claim?.previousOwner===20,'full offline side claim');
 const traces=JSON.parse(readFileSync('v4881-checks/wire-scenes.json','utf8')).filter(r=>r.version==='48.8.1'&&r.label==='shot-high-left');
 assert.equal(traces.length,1);
 for(const side of [0,1]){
  const snapshots=traces[0].samples.filter(s=>s.side===side);
  assert(snapshots.length>=3);
  const frames=await page.evaluate(({opts,snapshots,side})=>{
   const g=window.__scene.g;g.stop();g.v471DisposeRenderer?.();
   const newGame=window.__scene.g=new LegacyMatch(document.querySelector('#pitch'),opts,{});newGame.v440Intro=null;newGame.restart=null;newGame.goalFlow=null;
   const motion=LegacyParity.createMotion(newGame,{packetIntervalMs:50,jitterMs:0},null,true),out=[];
   for(let i=1;i<snapshots.length;i++){
    const a=snapshots[i-1].view,b=snapshots[i].view,now=snapshots[i].n*1000/60;
    motion.ingest(a,b,now);const visual=motion.sample(now+25);
    if(!visual)continue;
    out.push({view:b,visual});
   }
   return out;
  },{opts,snapshots,side});
  assert(frames.length>0);
  for(const j of [0,Math.floor(frames.length/2),frames.length-1]){
   const f=frames[j];await page.evaluate(({f,side})=>{
    const g=window.__scene.g;for(let i=0;i<22;i++)Object.assign(g.players[i],f.visual.players[i]);Object.assign(g.ball,f.visual.ball);
    g.active=f.view.active;g.v474Held=f.view.ball.held===true;g.keeperHold=g.v474Held?.1:0;g.restart=null;g.goalFlow=null;
    const i=side?11:0;drawFullKeeper(g,g.players[i],i);
   },{f,side});await page.screenshot({path:'v4881-checks/full-rivals-projected-'+side+'-'+j+'.png'});
  }
 }
 assert.deepEqual(errors,[]);writeFileSync('v4881-checks/full-browser-scenes.json',JSON.stringify(results,null,2));
}finally{await browser.close();}
