import {parentPort,workerData} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
import {compileReplayEngine,verifyTrace} from './replay.mjs';
try{
 const original=readFileSync(new URL('../../public/index.html',import.meta.url),'utf8');
 const {options,seed,trace,bench,elapsed,version,startedAt}=workerData;
 const versions=version?[version]:startedAt<Date.parse('2026-12-07T10:52:36Z')?['46.5','46.5.1']:['46.5.1','46.5'];
 // Only pre-existing unversioned tickets may use historical fallback. Every
 // attempt must fully replay from the same server-issued seed and squads.
 const fallback=new Set(['Unexpected paused or finished simulation','Invalid post-match trace','Invalid half transition','Invalid action phase','Invalid replay skip','Match did not complete']);
 let v,previous;
 for(const candidate of versions){
  try{v=verifyTrace(compileReplayEngine(original,candidate),options,seed,trace,new Map(bench.map(p=>[p.id,p])),elapsed);break;}
  catch(e){previous=e;if(!fallback.has(e.message)||version)throw e;}
 }
 if(!v)throw previous||Error('Match verification failed');
 // Highlight frames are presentation data, not needed by settlement. Avoid
 // copying potentially huge frame buffers between threads or into PostgreSQL.
 const {highlights,...result}=v.result;
 parentPort.postMessage({ok:true,value:{result,scorers:v.scorers,ticks:v.ticks,seasonStats:v.seasonStats}});
}catch(e){parentPort.postMessage({ok:false,error:String(e.message||'Match verification failed').slice(0,160)});}
