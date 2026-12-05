import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
function runRegression(original, repairMatchStart, assert) {
  const start = original.indexOf('/* LEGACY 27 — self-contained WebGL');
  const end = original.indexOf('</script>', start);
  assert(start >= 0 && end > start);
  const patched = repairMatchStart(original);
  const patchedStart = patched.indexOf('/* LEGACY 27 — self-contained WebGL');
  const engine = original.slice(start, end);
  const fixedEngine = patched.slice(patchedStart, patched.indexOf('</script>', patchedStart));
  let frames = [], draws = 0;
  const gradient = {addColorStop(){}};
  const ctx = new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,measureText:()=>({width:10})},{get:(o,k)=>k in o?o[k]:()=>{draws++}});
  const gl = new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,getAttribLocation:()=>0,getUniformLocation:()=>({}),drawElements:()=>{draws++},createShader:()=>({}),createProgram:()=>({}),createBuffer:()=>({})},{get:(o,k)=>k in o?o[k]:typeof k==='string'&&k===k.toUpperCase()?1:()=>{}});
  const roster = Array.from({length:22},(_,i)=>({id:'test'+i,last:'Test'+i,first:'Test',pos:i%11===0?'TW':'ZM',stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75},ovr:75,club:'Test',nation:'Test'}));
  const document = {getElementById:()=>({width:200,height:100,getContext:()=>ctx})};
  const opts = {home:roster.slice(0,11),away:roster.slice(11),formation:'4-3-3',minutes:0.03,zoom:2.05,difficulty:3};
  function make(code, webgl, callbacks={}) {
    const window = {devicePixelRatio:1};
    const canvas = {clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?ctx:webgl?gl:null};
    frames = [];
    new Function('window','document','GameData','performance','requestAnimationFrame','console',code)(window,document,{players:roster},{now:()=>0},f=>frames.push(f),{warn(){},log(){},error(){}});
    return new window.LegacyMatch(canvas,opts,callbacks);
  }
  const broken = make(engine,true);
  let failed=false;
  try { broken.start(); } catch(e) { failed=e instanceof TypeError && /reading '9'/.test(e.message); }
  assert(failed,'original match start must reproduce the known TypeError');
  broken.stop();
  for (const webgl of [true,false,true]) {
    let halves=0,ended=0;
    const game=make(fixedEngine,webgl,{onUpdate(){},onHalf(){halves++},onEnd(){ended++}});
    assert(game.players.length===22 && game.formSpots.length===11 && game.ball && typeof game.boundFrame==='function');
    assert([game.cameraX,game.cameraY,game.cameraZ].every(Number.isFinite));
    const beforeDraws=draws;
    game.start();
    frames.shift()(17);
    assert(draws>beforeDraws && frames.length===1,'first render and next frame');
    let moved=false;const initialX=game.players[game.active].x;
    for(let i=0;i<2400&&!game.ended;i++){
      if(game.onHalf)game.continueHalf();
      if(game.restart?.team===0)game.action('pass',.5);
      game.keys.KeyD=true;
      game.tick(1/60);
      if(Math.abs(game.players[game.active].x-initialX)>.01)moved=true;
    }
    game.render();
    assert(game.seconds>0 && halves===1 && ended===1 && game.ended && moved,'clock, input, halftime, full simulated match');
    assert(game.players.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)));
    game.stop();
  }
}

runRegression(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),repairMatchStart,assert);
console.log('V39 match-start regression passed (mock WebGL/Canvas, three simulated matches; not a browser test)');
