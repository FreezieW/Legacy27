import {parentPort,workerData} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
import {compileReplayEngine,verifyTrace,createTraceVerifier} from './replay.mjs';
import {MAX_EVENTS,MAX_TICKS} from './trace.mjs';
const original=readFileSync(new URL('../../public/index.html',import.meta.url),'utf8'),compiled=new Map(),sessions=new Map();
const make=v=>{if(!compiled.has(v))compiled.set(v,compileReplayEngine(original,v));return compiled.get(v);};
const bench=t=>new Map(t.bench.map(p=>[p.id,p]));
const fallback=new Set(['Unexpected paused or finished simulation','Invalid post-match trace','Invalid half transition','Invalid action phase','Invalid replay skip','Match did not complete']);
const cleanup=v=>{const {highlights,...result}=v.result;return {result,scorers:v.scorers,ticks:v.ticks,seasonStats:v.seasonStats};};
function validTrace(trace,elapsed){if(!trace||!Array.isArray(trace.events)||trace.events.length>MAX_EVENTS||!Number.isInteger(trace.ticks)||trace.ticks<1||trace.ticks>MAX_TICKS||trace.ticks*1000/60>elapsed+2000)throw Error('Invalid match trace length or elapsed time');}
function verify(t){
 const {options,seed,trace,elapsed,version,startedAt,key}=t;validTrace(trace,elapsed);
 const cached=sessions.get(key);sessions.delete(key);
 // The submitted complete trace is still authoritative. Cached progress is
 // usable only when every already-replayed event is an identical prefix.
 if(cached&&version===cached.version&&cached.events.length<=trace.events.length&&cached.events.every((e,i)=>e===JSON.stringify(trace.events[i]))){
  try{const start=performance.now();cached.verifier.append(trace.events.slice(cached.events.length),trace.ticks,elapsed);const result=cleanup(cached.verifier.finish());return {value:result,usedCheckpoint:true,tailMs:performance.now()-start};}catch{/* full verification preserves old rules */}
 }
 const versions=version?[version]:startedAt<Date.parse('2026-12-07T10:52:36Z')?['46.5','46.5.1']:['46.5.1','46.5'];let prior;
 for(const v of versions){try{return {value:cleanup(verifyTrace(make(v),options,seed,trace,bench(t),elapsed)),usedCheckpoint:false};}catch(e){prior=e;if(!fallback.has(e.message)||version)throw e;}}
 throw prior||Error('Match verification failed');
}
function checkpoint(t){
 if(!['46.5.3','46.6.2','46.6.5','47.0','47.2','47.3','48.0','48.2','48.3','48.7','48.8','48.8.1'].includes(t.version)||!Number.isInteger(t.offset)||t.offset<0||!Array.isArray(t.trace?.events)||t.trace.events.length<1||t.trace.events.length>MAX_EVENTS||!Number.isInteger(t.trace.ticks)||t.trace.ticks<1||t.trace.ticks>MAX_TICKS||t.trace.ticks*1000/60>t.elapsed+2000)return {accepted:false};
 const now=Date.now();for(const [k,s] of sessions)if(now-s.at>90000)sessions.delete(k);
 let s=sessions.get(t.key);
 if(t.offset===0){if(t.trace.ticks>900||!s&&sessions.size>=3)return {accepted:false};s={version:t.version,verifier:createTraceVerifier(make(t.version),t.options,t.seed,bench(t)),events:[],ticks:0,at:now};sessions.set(t.key,s);}
 if(!s||s.version!==t.version||s.events.length!==t.offset||t.trace.ticks-s.ticks>900||t.trace.events.length>4000)return {accepted:false};
 try{s.verifier.append(t.trace.events,t.trace.ticks,t.elapsed);s.events.push(...t.trace.events.map(e=>JSON.stringify(e)));s.ticks=t.trace.ticks;s.at=now;return {accepted:true,offset:s.events.length};}
 catch{sessions.delete(t.key);return {accepted:false};}
}
function run(t){try{if(t.kind==='checkpoint')return {ok:true,value:checkpoint(t)};return {ok:true,...verify(t)};}catch(e){return {ok:false,error:String(e.message||'Match verification failed').slice(0,160)};}}
if(workerData?.persistent)parentPort.on('message',m=>{const start=performance.now(),reply=run(m);parentPort.postMessage({...reply,job:m.job,ms:performance.now()-start});});
else parentPort.postMessage(run(workerData));
