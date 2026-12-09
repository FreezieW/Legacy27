import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AuthorityMatch,compileOnlineEngine} from '../server/v40/authority.mjs';
import {snapshotPayload} from '../server/v40/gateway.mjs';
import {seededRandom} from '../server/v42/trace.mjs';
import '../server/v40/parity.js';

const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const version=process.argv.includes('--v483')?'48.3':process.argv.includes('--v482')?'48.2':process.argv.includes('--v48')?'48.0':'47.3';
const roster=Array.from({length:11},(_,i)=>({id:'wire'+i,first:'Test',last:'Player',pos:i?'ZM':'TW',stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75},ovr:75}));
Math.random=seededRandom(475);
const match=new AuthorityMatch(compileOnlineEngine(source,version),{home:roster,away:roster,formation:'4-3-3',minutes:2});
const sizes=[],costs=[],ticks=[];
for(let i=0;i<1800;i++){
 const start=performance.now();
 if(i%90===0)match.input(0,{type:'action',action:'pass',power:.6});
 match.tick(1000+i*1000/60);
 ticks.push(performance.now()-start);
 if(i%3)continue;
 const data=match.snapshot(),packet={type:'snapshot',data};
 const old=snapshotPayload(packet);
 const at=performance.now();
 const encoded=snapshotPayload(packet,true);
 costs.push(performance.now()-at);
 sizes.push(Buffer.byteLength(encoded));
 const received=JSON.parse(encoded).data;
 globalThis.LegacyParity.unpack?.(received);
 assert.deepEqual(received,JSON.parse(old).data);
}
function report(a){a.sort((x,y)=>x-y);return {mean:a.reduce((x,y)=>x+y)/a.length,p95:a[Math.floor(a.length*.95)],max:a.at(-1)};}
console.log(JSON.stringify({samples:sizes.length,bytes:report(sizes),serializeMs:report(costs),tickMs:report(ticks)}));

if(process.argv.includes('--load')){
 const make=compileOnlineEngine(source,version);
 for(const count of [1,2,3,4]){
  const rooms=Array.from({length:count},()=>new AuthorityMatch(make,{home:roster,away:roster,formation:'4-3-3',minutes:2}));
  const work=[],cpu=process.cpuUsage();
  for(let i=0;i<1800;i++){
   const start=performance.now();
   for(const room of rooms){
    if(i%90===0)room.input(0,{type:'action',action:'pass',power:.6});
    room.tick(i*1000/60);
    if(i%3===0)snapshotPayload({type:'snapshot',data:room.snapshot()},true);
   }
   work.push(performance.now()-start);
  }
  const elapsed=process.cpuUsage(cpu);
  console.log(JSON.stringify({rooms:count,simulatedSeconds:30,cpuMs:(elapsed.system+elapsed.user)/1000,workMs:report(work),ticksOverBudget:work.filter(t=>t>1000/60).length}));
 }
}
