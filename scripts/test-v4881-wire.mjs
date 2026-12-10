// Real canonical server tick, existing packed snapshots and both client projections.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {AuthorityMatch,compileOnlineEngine,visualPlayerKeys} from '../server/v40/authority.mjs';
import {snapshotPayload} from '../server/v40/gateway.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {setupKeeperScene,stepKeeperScene} from './v4881-scenes.mjs';
import '../server/v40/parity.js';
const source=readFileSync('public/index.html','utf8'),roster=Array.from({length:11},(_,i)=>({id:'V4881Wire'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',height:182,stats:{PAC:75,SHO:88,PAS:75,DRI:75,DEF:79,PHY:80,REF:80,DIV:80,HAN:80},ovr:81}));
const opts={home:roster,away:roster,formation:'4-3-3',awayFormation:'4-3-3',minutes:4,mode:'rivals'};
const make=compileOnlineEngine(source,'48.8.1'),old=compileOnlineEngine(source,'48.8');
const runs=[];
for(const [version,engine] of [['48.8',old],['48.8.1',make]])for(const label of ['shot-high-left','shot-mid-right','lob','front','side','sprint','shielded']){
 let seed=4881;const rng=Math.random;Math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
 try{
  const match=new AuthorityMatch(engine,opts),g=match.game,s=setupKeeperScene(g,label),k=s.k;
  const samples=[];let maxY=0,maxTravel=0,flightTicks=0,claim=null,cost=[],bytes=[];
  for(let n=0;n<100;n++){
   const at=performance.now();match.tick(1000+n*1000/60);cost.push(performance.now()-at);
   maxY=Math.max(maxY,k.v465JumpY||0);maxTravel=Math.max(maxTravel,Math.abs(k.z-s.z));flightTicks+=!!k.v4881Flight;claim=k.v4881LastClaim||claim;
   if(n%3!==0||g.goalFlow||g.v438Replay)continue;
   const data=match.snapshot(),packet={type:'snapshot',data};data.tick=n;
   const encoded=snapshotPayload(packet,true),decoded=JSON.parse(encoded).data;globalThis.LegacyParity.unpack(decoded);
   assert.deepEqual(decoded,JSON.parse(snapshotPayload(packet)).data);
   bytes.push(Buffer.byteLength(encoded));
   assert(Object.keys(decoded.players[0]).every(key=>visualPlayerKeys.includes(key)),'unplanned wire field');
   for(const side of [0,1]){
    const v=globalThis.LegacyParity.project(decoded,side),p=v.players[side?11:0],d=side?-1:1;
    const close=(actual,expected)=>assert(Math.abs(actual-expected)<=.000501,'existing 1mm packet quantization: '+actual+' vs '+expected);close(p.x,k.x*d);close(p.z,k.z*d);close(p.v465JumpY,k.v465JumpY||0);close(p.diveTimer,k.diveTimer);assert.equal(p.diveDirection,Number.isFinite(k.diveDirection)?k.diveDirection*d:k.diveDirection);
    if(k.v4881Flight)samples.push({n,side,view:v});
   }
  }
  cost.sort((a,b)=>a-b);runs.push({version,label,maxY,maxTravel,flightTicks,claim,meanBytes:bytes.reduce((a,b)=>a+b,0)/bytes.length,p95TickMs:cost[Math.floor(cost.length*.95)],samples});
  console.log('V48.8.1 full authority ticks '+JSON.stringify({...runs.at(-1),samples:undefined}));
 }finally{Math.random=rng;}
}
const v=runs.filter(r=>r.version==='48.8.1');
assert(v.some(r=>r.label==='shot-high-left'&&r.flightTicks>0&&r.maxY>.6&&r.maxTravel>1),'full authority tick did not execute physical dive');
for(const label of ['front','side'])assert(v.find(r=>r.label===label).claim?.previousOwner===20,'full authority controlled-ball claim '+label);
assert(!v.find(r=>r.label==='shielded').claim,'full authority shield guard');
mkdirSync('v4881-checks',{recursive:true});writeFileSync('v4881-checks/wire-scenes.json',JSON.stringify(runs));
