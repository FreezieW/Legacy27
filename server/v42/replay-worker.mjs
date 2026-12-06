import {parentPort,workerData} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
import {compileReplayEngine,verifyTrace} from './replay.mjs';
try{
 const original=readFileSync(new URL('../../public/index.html',import.meta.url),'utf8'),make=compileReplayEngine(original);
 const {options,seed,trace,bench,elapsed}=workerData;
 const v=verifyTrace(make,options,seed,trace,new Map(bench.map(p=>[p.id,p])),elapsed);
 parentPort.postMessage({ok:true,value:{result:v.result,scorers:v.scorers,ticks:v.ticks,seasonStats:v.seasonStats}});
}catch(e){parentPort.postMessage({ok:false,error:String(e.message||'Match verification failed').slice(0,160)});}
