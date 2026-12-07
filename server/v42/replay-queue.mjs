import {Worker} from 'node:worker_threads';
// One CPU-bounded worker, one active task, bounded FIFO final queue.
// Checkpoints are opportunistic, never allowed to queue ahead of final awards.
export class ReplayQueue{
 constructor(url,log=()=>{}){this.url=url;this.log=log;this.queue=[];this.worker=null;this.active=null;this.serial=0;this.closed=false;}
 get busy(){return !!this.active||this.queue.length>0;}
 submit(data,optional=false){
  if(this.closed)return Promise.reject(Error('Match verifier closed; retry saved trace'));
  if(optional&&this.busy)return Promise.resolve({accepted:false,busy:true});
  if(this.queue.length>=16)return Promise.reject(Error('Match verification busy; retry the saved trace'));
  return new Promise((resolve,reject)=>{this.queue.push({data,resolve,reject,queued:performance.now(),job:++this.serial});this.pump();});
 }
 pump(){
  clearTimeout(this.idle);if(this.closed||this.active)return;
  if(!this.queue.length){if(this.worker){this.idle=setTimeout(()=>{if(!this.active&&!this.queue.length)this.dispose();},90000);this.idle.unref();}return;}
  if(!this.worker){
   const w=new Worker(this.url,{workerData:{persistent:true},resourceLimits:{maxOldGenerationSizeMb:128}});this.worker=w;
   w.on('message',m=>{if(this.worker!==w||!this.active||m.job!==this.active.job)return;const a=this.active;this.active=null;clearTimeout(a.timer);this.log('v4661_verify',{kind:a.data.kind||'final',queueMs:Math.round(a.started-a.queued),workerMs:Math.round(m.ms||0),checkpoint:!!m.usedCheckpoint,tailMs:Math.round(m.tailMs||0),ok:!!m.ok,rssMiB:Math.round(process.memoryUsage.rss()/1048576)});if(m.ok)a.resolve(m.value);else a.reject(Error(m.error||'Match verification failed'));this.pump();});
   w.on('error',()=>this.failed(w,'Match verifier failed; retry saved trace'));
   w.on('exit',()=>this.failed(w,'Match verifier exited; retry saved trace'));
  }
  const a=this.active=this.queue.shift();a.started=performance.now();a.timer=setTimeout(()=>this.failed(this.worker,'Match verification timed out; retry saved trace'),120000);
  try{this.worker.postMessage({...a.data,job:a.job});}catch{this.failed(this.worker,'Match verifier failed; retry saved trace');}
 }
 failed(w,reason){if(this.worker!==w)return;this.dispose();const a=this.active;this.active=null;if(a){clearTimeout(a.timer);a.reject(Error(reason));}this.pump();}
 dispose(){clearTimeout(this.idle);const w=this.worker;this.worker=null;if(w)void w.terminate().catch(()=>{});}
 close(){this.closed=true;this.dispose();if(this.active){clearTimeout(this.active.timer);this.active.reject(Error('Match verifier closed; retry saved trace'));this.active=null;}for(const a of this.queue.splice(0))a.reject(Error('Match verifier closed; retry saved trace'));}
}
