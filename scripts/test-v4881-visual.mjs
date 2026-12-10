import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {setupKeeperScene,stepKeeperScene,summarizeKeeperScene} from './v4881-scenes.mjs';
const source=repairMatchStart(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
const roster=Array.from({length:11},(_,i)=>({id:'V4881'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',height:182,stats:{PAC:75,SHO:88,PAS:75,DRI:75,DEF:79,PHY:80,REF:80,DIV:80,HAN:80},ovr:81}));
const labels=['shot-low-left','shot-low-right','shot-mid-left','shot-mid-right','shot-high-left','shot-high-right','shot-high-center','lob','cross','front','side','slow','sprint','overrun','past','stationary','shielded','loose'];
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
mkdirSync('v4881-checks',{recursive:true});
const results=[];
try{
 for(const version of ['48.8','48.8.1']){
  const html=gameplayV41Html(source,version),start=html.indexOf('/* LEGACY 27 — self-contained WebGL');
  const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<style>body{margin:0}#pitch{width:960px;height:540px;display:block}#minimap{display:none}</style><canvas id="pitch"></canvas><canvas id="minimap"></canvas><div id="overlay"></div>');
  await page.addScriptTag({content:html.slice(start,html.indexOf('</script>',start))});
  await page.addScriptTag({content:[setupKeeperScene,stepKeeperScene,summarizeKeeperScene].map(f=>f.toString()).join('\n')});
  for(const label of labels){
   await page.evaluate(({opts,label})=>{
    if(window.__scene){window.__scene.g.stop();window.__scene.g.v471DisposeRenderer?.();}
    let seed=4881;Math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
    const g=new LegacyMatch(document.querySelector('#pitch'),opts,{});
    window.__scene=setupKeeperScene(g,label);
   },{label,opts:{home:roster,away:roster,formation:'4-3-3',minutes:4,quality:'medium'}});
   for(const at of [0,4,10,18,26,34,44,58,80]){
    const state=await page.evaluate(at=>{
     const s=window.__scene,g=s.g,r=g.r;
     while(s.tick<at)stepKeeperScene(s);
     const before=JSON.stringify({p:g.players,b:g.ball});
     // Fixed camera for comparison. Actual 3D player rig and ball, not a mockup.
     r.begin({x:-51.5,y:3.1,z:-5.5},{x:-57.4,y:1.0,z:0});
     g.renderPitch();g.renderPlayer(s.k,0);if(!s.label.startsWith('shot')&&s.label!=='lob'&&s.label!=='cross')g.renderPlayer(s.a,20);g.renderBall();r.flush?.();r.gl?.finish();
     if(r.gl&&r.gl.getError()!==r.gl.NO_ERROR)throw Error('GL error');
     if(before!==JSON.stringify({p:g.players,b:g.ball}))throw Error('renderer mutated simulation');
     return {tick:s.tick,x:s.k.x,z:s.k.z,y:s.k.v465JumpY||0,dive:s.k.diveTimer,owner:s.b.owner,ball:[s.b.x,s.b.y,s.b.z],saves:g.saves[0]};
    },at);
    await page.screenshot({path:'v4881-checks/'+version+'-'+label+'-'+String(at).padStart(2,'0')+'.png'});
   }
   const result=await page.evaluate(()=>summarizeKeeperScene(window.__scene));
   results.push({version,...result});console.log('V48.8.1 actual WebGL sequence '+JSON.stringify({version,...result,frames:undefined}));
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 writeFileSync('v4881-checks/renderer-traces.json',JSON.stringify(results,null,2));
 const a=results.filter(r=>r.version==='48.8.1');
 assert(a.some(x=>x.launched&&x.travel>1&&x.maxSpeed>6),'no real explosive movement in browser');
 assert(a.some(x=>x.maxY>.6),'no real high jump in browser');
}finally{await browser.close();}
