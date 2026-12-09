import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import '../server/v40/parity.js';

// Constant speed isolates packet-induced stutter from the shared football physics.
function sample(parity,delays){
 const metrics={jitterMs:0,packetIntervalMs:50};
 const view=t=>({tick:t*60/1000,active:0,half:1,players:Array.from({length:22},(_,i)=>({x:i*3+t*.004,z:0,vx:4,vz:0,face:0,anim:t*.012})),ball:{x:t*.004,y:0,z:0,vx:4,vy:0,vz:0,owner:null,from:3}});
 const game={players:view(0).players},motion=parity.createMotion(game,metrics);
 let previous,arrival,packet=0,lastX,lastStep=4/60,jerk=0,frames=0,frozen=0,maxError=0;
 const schedule=[];
 for(let t=0;t<=10000;t+=50)schedule.push(Math.max(schedule.at(-1)??0,t+delays[(t/50)%delays.length]));
 for(let i=0;i<600;i++){
  const now=i*1000/60;
  while(schedule[packet]<=now){
   const time=schedule[packet],v=view(packet*50);
   if(arrival!==undefined){const gap=time-arrival;metrics.jitterMs=.9*metrics.jitterMs+.1*Math.abs(gap-metrics.packetIntervalMs);metrics.packetIntervalMs=.9*metrics.packetIntervalMs+.1*gap;}
   motion.ingest(previous,v,time);previous=v;arrival=time;packet++;
  }
  if(!previous)continue;
  const visual=motion.sample(now)||previous,x=visual.players[5].x;
  if(i>60){const step=x-lastX;jerk+=Math.abs(step-lastStep);lastStep=step;if(Math.abs(step)<.00001)frozen++;
   maxError=Math.max(maxError,Math.abs(visual.ball.x-(x-15)));frames++;}
  lastX=x;
 }
 assert(maxError<.01);
 return {stepVariation:jerk/frames,frozen,frames};
}
for(const delays of [[25],[20,70,10,40,25,55],[20,20,20,110,15,20]]){
 const current=sample(globalThis.LegacyParity,delays);
 assert(current.stepVariation<.045);
 if(process.argv[2]){
  const context={};runInNewContext(readFileSync(process.argv[2],'utf8'),context);
  const old=sample(context.LegacyParity,delays);
  console.log(JSON.stringify({delays,old,current}));
 }else console.log(JSON.stringify({delays,current}));
}
