import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {onlineEngineSource} from '../server/v40/authority.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {setupKeeperScene,stepKeeperScene,summarizeKeeperScene} from './v4881-scenes.mjs';
const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const versions=['48.8','48.8.1'],labels=['shot-low-left','shot-low-right','shot-mid-left','shot-mid-right','shot-high-left','shot-high-right','shot-high-center','lob','cross','front','side','slow','sprint','overrun','past','stationary','shielded','loose','outside','backpass'];
const roster=Array.from({length:22},(_,i)=>({id:'Lab'+i,first:'Lab',last:'Player',pos:i%11===0?'TW':'ZM',height:182,stats:{PAC:80,SHO:88,PAS:75,DRI:75,DEF:79,PHY:80,REF:80,DIV:80,HAN:80},ovr:81}));
function make(v,on){const html=gameplayV41Html(repairMatchStart(original),v),a=html.indexOf('/* LEGACY 27 — self-contained WebGL'),source=on?onlineEngineSource(original,v):html.slice(a,html.indexOf('</script>',a)),win={devicePixelRatio:1},canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?{}:null};new Function('window','document','GameData','performance','requestAnimationFrame','console',source)(win,{getElementById:()=>canvas},{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});return new win.LegacyMatch(canvas,{home:roster.slice(0,11),away:roster.slice(11),quality:'medium',formation:'4-3-3',awayFormation:'4-3-3',minutes:4,difficulty:3},{});}
const results=[];
for(const on of [false,true])for(const version of versions)for(const label of labels){
 let seed=4881;const random=Math.random;Math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
 try{
  const g=make(version,on),s=setupKeeperScene(g,label);
  // Inspect actual methods after every historical overlay has been installed.
  if(!on&&version==='48.8'&&label==='shot-low-left'){console.log('V48.8 compiled resolveKeepers '+g.resolveKeepers.toString());console.log('V48.8 compiled integrate '+g.v4651IntegratePlayer.toString());}
  for(let i=0;i<100;i++)stepKeeperScene(s);
  const a=summarizeKeeperScene(s);
  results.push({on,version,...a,claim:s.k.v4881LastClaim||null});
  console.log('V48.8.1 actual scene '+JSON.stringify({...results.at(-1),frames:undefined}));
  if(version==='48.8.1'&&['shielded','outside','backpass'].includes(label))assert(!s.k.v4881LastClaim,'invalid new hand claim '+label);
  if(version==='48.8.1'&&['front','side','stationary','loose','overrun','slow','sprint','past'].includes(label))assert(s.k.v4881LastClaim,'new physical claim missing '+label);
  if(version==='48.8.1'&&['front','side','stationary','slow','sprint','past'].includes(label))assert.equal(s.k.v4881LastClaim.previousOwner,20,'claimed real controlled ball '+label);
  if(version==='48.8.1'&&s.k.v4881LastLaunch)assert(!s.k.v4881Flight,'flight failed to recover '+label);
 }finally{Math.random=random;}
}
mkdirSync('v4881-checks',{recursive:true});writeFileSync('v4881-checks/scenes.json',JSON.stringify(results,null,2));
const a=results.filter(r=>!r.on&&r.version==='48.8.1'),b=results.filter(r=>r.on&&r.version==='48.8.1');
for(let i=0;i<a.length;i++){assert.equal(a[i].launched,b[i].launched,a[i].label+' launch parity');assert.equal(!!a[i].claim,!!b[i].claim,a[i].label+' claim parity');}
assert(a.some(x=>x.launched&&x.travel>1&&x.maxSpeed>6),'explosive root motion missing');
assert(a.some(x=>x.maxY>.6),'jump missing');
