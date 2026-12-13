import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {AuthorityMatch,compileOnlineEngine} from '../server/v40/authority.mjs';
import {snapshotPayload} from '../server/v40/gateway.mjs';
import {seededRandom} from '../server/v42/trace.mjs';
const original=readFileSync('public/index.html','utf8'),make=compileOnlineEngine(original,'48.8.1');
const roster=Array.from({length:11},(_,i)=>({id:'V490Load'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',height:182,stats:{PAC:75,SHO:88,PAS:75,DRI:75,DEF:79,PHY:80,REF:80,DIV:80,HAN:80},ovr:81}));
function p95(a){a.sort((x,y)=>x-y);return a[Math.floor(a.length*.95)];}
const results=[];
for(const count of [1,2,3,4]){
 Math.random=seededRandom(490+count);
 const rooms=Array.from({length:count},()=>new AuthorityMatch(make,{home:roster,away:roster,formation:'4-3-3',awayFormation:'4-3-3',minutes:2}));
 const work=[],started=performance.now(),cpu=process.cpuUsage();let bytes=0,over=0;
 for(let i=0;i<1800;i++){
  const t=performance.now();
  for(const room of rooms){if(i%90===0)room.input(0,{type:'action',action:'pass',power:.6});room.tick(1000+i*1000/60);if(i%3===0)bytes+=Buffer.byteLength(snapshotPayload({type:'snapshot',data:room.snapshot()},true));}
  const elapsed=performance.now()-t;work.push(elapsed);if(elapsed>1000/60)over++;
 }
 const use=process.cpuUsage(cpu);
 const r={rooms:count,simulatedSeconds:30,elapsedMs:performance.now()-started,cpuMs:(use.user+use.system)/1000,p95TickMs:p95(work),ticksOver16ms:over,snapshotPayloadBytes:bytes,rssBytes:process.memoryUsage().rss,platform:process.platform,logicalCores:(await import('node:os')).cpus().length};
 assert(Number.isFinite(r.p95TickMs));results.push(r);console.log('V49.0 runner load '+JSON.stringify(r));
}
mkdirSync('v490-checks',{recursive:true});writeFileSync('v490-checks/load.json',JSON.stringify(results,null,2));
