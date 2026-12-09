import assert from 'node:assert/strict';
import '../server/v40/parity.js';

// One draw per incoming snapshot. Fixed velocity and fixed stick make every
// meter of discrepancy attributable to temporal reconciliation in this test.
const view = t => ({
 tick:t*60/1000, half:1, active:1,
 players:Array.from({length:22},(_,i)=>({x:i*3+t*.004,z:0,vx:4,vz:0,face:0,anim:t*.0128})),
 ball:{x:0,z:0,owner:null}
});
const game = {players:view(0).players.map(p=>({...p,info:{}})),
 v4651PredictPlayer:(p,input,dt)=>({...p,x:p.x+dt*4,anim:p.anim+dt*12.8})};
const metrics={packetIntervalMs:50,jitterMs:0,corrections:0};
const motion=LegacyParity.createMotion(game,metrics);
let previous, first, last, error=0, hard=0;
for(let t=0;t<=2000;t+=50){
 const s=view(t);
 motion.ingest(previous,s,t);
 const shown=motion.sample(t)?.players[1];
 if(shown&&t>=200){
  first??=shown.x;last=shown.x;error=Math.max(error,Math.abs(shown.x-s.players[1].x));
 }
 previous=s;
}
hard=metrics.hardCorrections||0;
console.log(JSON.stringify({travel:last-first,expected:7.2,maxError:error,hard}));
assert(Math.abs(last-first-7.2)<.02&&error<.02&&hard===0);
