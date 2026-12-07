// Actual shared engine and network-view regression/measurement; no production users/DB.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {onlineEngineSource,compileOnlineEngine,AuthorityMatch} from '../server/v40/authority.mjs';
import {snapshotPayload,CompetitiveGateway} from '../server/v40/gateway.mjs';
import '../server/v40/parity.js';
const candidate=process.argv.includes('--v4653'),engineVersion=candidate?'46.5.3':'46.5.1';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),html=gameplayV41Html(repairMatchStart(source),engineVersion);
const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
const canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?{}:null},dt=1/60;
function compile(code){const win={devicePixelRatio:1};new Function('window','document','GameData','performance','requestAnimationFrame','console',code)(win,{getElementById:()=>canvas},{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});return (opts,callbacks={})=>new win.LegacyMatch(canvas,opts,callbacks);}
function oldPace(code){
 const pairs=[
 ['Math.min(8.65,Math.max(3.70,(3.70+4.65*Math.pow(t,1.42))*(1+.15*(t-35/54))))','Math.min(8.95,Math.max(3.70,(3.70+4.65*Math.pow(t,1.42))*(1+.30*(t-35/54))))'],
 ["2.5+5.8*statUnit(p,'DRI')+3.1*statUnit(p,'PAC')-.9*35/54","2.5+5.8*statUnit(p,'DRI')+4.0*statUnit(p,'PAC')-1.8*35/54"],
 ["2.0+4.2*statUnit(p,'DRI')+2.4*statUnit(p,'PAC')-.7*35/54","2.0+4.2*statUnit(p,'DRI')+3.1*statUnit(p,'PAC')-1.4*35/54"]];
 for(const [a,b] of pairs){assert.equal(code.split(a).length,2,'pace baseline anchor '+a);code=code.replace(a,b);}return code;
}
const currentOffline=compile(html.slice(start,end)),currentOnline=compileOnlineEngine(source,engineVersion),previousOffline=candidate?compile(onlineEngineSource(source,'46.5.2')):compile(oldPace(html.slice(start,end))),previousOnline=candidate?compileOnlineEngine(source,'46.5.2'):compile(oldPace(onlineEngineSource(source,'46.5.1'))),P=globalThis.LegacyParity;
const opts=()=>{const roster=Array.from({length:22},(_,i)=>({id:'V4651'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:80,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80},ovr:81,height:182,skills:4}));return {home:roster.slice(0,11),away:roster.slice(11),formation:'4-3-3',awayFormation:'4-3-3',minutes:2,difficulty:3};};
function setup(g){g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.lastTouchPlayer=9;g.lastTouchTeam=0;
 for(let i=0;i<22;i++)Object.assign(g.players[i],{x:i<11?-48:48,z:26+i%11*.8,vx:0,vz:0});
 return g;
}
function setBall(g,props){Object.assign(g.ball,{x:0,y:.23,z:0,vx:0,vy:0,vz:0,spin:0,owner:null,from:9,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1,...props});}
function pace(make,withBall){return [60,70,80,90,99].map(pac=>{const g=setup(make(opts())),p=g.players[9];g.active=9;p.info.stats.PAC=pac;Object.assign(p,{x:0,z:0,vx:0,vz:0,stamina:1,face:Math.PI/2});g.stick={x:1,z:0};g.sprint=true;setBall(g,withBall?{owner:9,x:.61}:{x:-20,z:-20});let t=0,first5=null,touches=0,maxGap=0;
 for(let n=0;n<600&&p.x<20;n++){g.updateUser(dt);g.movePlayers(dt);if(withBall){g.moveBall(dt);g.checkPossession(dt);if(g.ball.owner===9)touches++;maxGap=Math.max(maxGap,Math.hypot(p.x-g.ball.x,p.z-g.ball.z));}t+=dt;if(first5===null&&p.x>=5)first5=t;}
 assert(t<10&&first5!==null);if(withBall)assert(touches>0&&maxGap<5,'genuine possession/free touches retained '+maxGap);
 return {pac,seconds:+t.toFixed(3),first5:+first5.toFixed(3),speed:+p.vx.toFixed(3),...(withBall?{maxBallGap:+maxGap.toFixed(3)}:{})};});}
if(!candidate)for(const withBall of [false,true]){
 const seeded=(make)=>{const saved=Math.random;let seed=4651;try{Math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};return pace(make,withBall);}finally{Math.random=saved;}};
 const before=seeded(previousOffline),after=seeded(currentOffline),beforeOnline=seeded(previousOnline),afterOnline=seeded(currentOnline);
 const timing=rows=>rows.map(({maxBallGap,...r})=>r);
 assert.deepEqual(timing(before),timing(beforeOnline));assert.deepEqual(timing(after),timing(afterOnline));
 if(withBall)for(const [a,b] of [[before,beforeOnline],[after,afterOnline]])for(let i=0;i<a.length;i++)assert(Math.abs(a[i].maxBallGap-b[i].maxBallGap)<.02,'existing ball contact tolerance');
 assert(after.every((p,i)=>!i||p.seconds<after[i-1].seconds));
 assert(after[0].seconds<before[0].seconds&&after[4].seconds>before[4].seconds);
 assert(Math.abs(after[2].seconds-before[2].seconds)<=dt+.001,'80 PAC anchor');
 assert(after[0].seconds-after[4].seconds<before[0].seconds-before[4].seconds);
 console.log('V46.5.1 actual 20m pace before/after '+JSON.stringify({withBall,before,after,beforeOnline,afterOnline}));
}
// Confirm local prediction invokes exactly the same movement step, with no authority mutation.
for(const make of [currentOffline,currentOnline]){
 const g=setup(make(opts())),p=g.players[9];g.active=9;Object.assign(p,{x:0,z:0,vx:0,vz:0,stamina:1,face:Math.PI/2});g.stick={x:.75,z:.4};g.keys={ArrowUp:true};g.sprint=true;
 const before=JSON.stringify(p),pred=g.v4651PredictPlayer(p,{stick:g.stick,keys:g.keys,sprint:true},dt*6,g.teamChem);assert.equal(JSON.stringify(p),before);
 for(let i=0;i<6;i++){g.updateUser(dt);g.movePlayers(dt);}
 for(const key of ['x','z','vx','vz','face','anim','stamina'])assert(Math.abs(pred[key]-p[key])<1e-8,'shared prediction '+key);
 assert(Math.hypot(pred.x,pred.z)>0);
}
// Reproduce the live 20Hz snapshot/60Hz renderer path with actual two-controller
// server movement and deterministic delayed, jittered, lost and reordered packets.
const round=n=>+n.toFixed(4);
function motionRun(rtt,jitter,withBall,side,makeOnline=currentOnline,makeOffline=currentOffline){
 const m=new AuthorityMatch(makeOnline,opts()),g=setup(m.game),view=setup(makeOffline(opts())),idx=side?20:9;
 Object.assign(g.players[9],{x:-43,z:-9,face:Math.PI/2});Object.assign(g.players[20],{x:43,z:9,face:-Math.PI/2});
 g.controllers[0].active=9;g.controllers[1].active=20;g.players[9].info.stats.PAC=90;g.players[20].info.stats.PAC=90;view.players[9].info.stats.PAC=90;
 setBall(g,withBall?{owner:idx,from:idx,x:g.players[idx].x+(side?-.6:.6),z:g.players[idx].z}:{x:0,z:-25});
 const metrics={rttMs:rtt,packetIntervalMs:50,jitterMs:0,corrections:0,hardCorrections:0},motion=P.createMotion(view,metrics),incoming=[],inputs=[];
 let previous=null,sequence=0,arrival=null,oldVisual=null,newVisual=null,oldStep=null,newStep=null,oldCameraStep=null,newCameraStep=null;
 let count=0,oldJitter=0,newJitter=0,oldCameraJitter=0,newCameraJitter=0,oldZero=0,newZero=0,oldMax=0,newMax=0,oldBack=0,newBack=0,oldErr=0,newErr=0,oldGap=0,newGap=0,oldFirst=null,newFirst=null,stale=0,rawBytes=0,compactBytes=0,packets=0;
 const canonical=()=>JSON.stringify([view.players.map(p=>[p.x,p.z,p.vx,p.vz,p.anim,p.stamina]),view.ball,view.cameraX,view.cameraZ]);
 const input=(direction,sprint)=>({type:'controls',x:direction,z:0,keys:0,sprint,second:false,charge:0});
 const delay=n=>jitter?((n*19%7)-3)*jitter/3:0;
 for(let frame=0;frame<310;frame++){
  const now=frame*1000/60,localDirection=frame<25?0:frame<210?1:frame<255?-1:0,remoteDirection=frame<50?0:frame<180?-1:1;
  view.stick={x:localDirection,z:0};view.keys={};view.sprint=frame>=25&&frame<255;
  if(frame%2===0||[25,210,255].includes(frame)){inputs.push({at:now+rtt/2,side,packet:input(side?-localDirection:localDirection,view.sprint)});inputs.push({at:now+rtt/2,side:1-side,packet:input(side?-remoteDirection:remoteDirection,frame>=50&&frame<180)});}
  while(inputs.length&&inputs[0].at<=now+1e-6){const item=inputs.shift();m.input(item.side,item.packet);}
  g.withTeam(0,()=>g.updateUser(dt));g.withTeam(1,()=>g.updateUser(dt));g.movePlayers(dt);if(withBall){g.moveBall(dt);g.checkPossession(dt);}
  const cameraTarget=withBall?g.ball:g.players[idx];g.cameraX+=(cameraTarget.x-g.cameraX)*.12;g.cameraZ+=(cameraTarget.z-g.cameraZ)*.12;g.seconds+=dt;
  if(frame%3===0){const s=m.snapshot();s.waiting=false;const packet={type:'snapshot',data:s},raw=JSON.stringify(packet),compact=snapshotPayload(packet);rawBytes+=Buffer.byteLength(raw);compactBytes+=Buffer.byteLength(compact);packets++;
   if(!jitter||s.seq%17!==0)incoming.push({at:now+Math.max(0,rtt/2+delay(s.seq)),data:JSON.parse(compact).data});}
  incoming.sort((a,b)=>a.at-b.at);while(incoming.length&&incoming[0].at<=now+1e-6){const s=incoming.shift().data;if(s.seq<=sequence){stale++;continue;}const v=P.project(s,side);
   if(arrival!==null){const interval=now-arrival,prior=metrics.packetIntervalMs;metrics.jitterMs=.90*metrics.jitterMs+.10*Math.abs(interval-prior);metrics.packetIntervalMs=.9*prior+.1*interval;}
   arrival=now;sequence=s.seq;motion.ingest(previous,v,now);previous=v;for(let i=0;i<22;i++)Object.assign(view.players[i],v.players[i]);Object.assign(view.ball,v.ball);view.cameraX=v.cameraX;view.cameraZ=v.cameraZ;view.active=v.active;
  }
  if(!previous)continue;const before=canonical(),v=motion.sample(now)||previous;assert.equal(canonical(),before,'visual-only state');
  const ox=previous.players[previous.active].x,nx=v.players[previous.active].x,oc=previous.cameraX,nc=v.cameraX;
  assert([ox,nx,oc,nc,v.ball.x,v.ball.z].every(Number.isFinite));
  if(frame>=25&&oldVisual!==null){if(oldFirst===null&&Math.abs(ox-oldVisual.x)>.0005)oldFirst=now-25*1000/60;if(newFirst===null&&Math.abs(nx-newVisual.x)>.0005)newFirst=now-25*1000/60;}
  if(frame>=85&&frame<190&&oldVisual&&newVisual){
   const os=ox-oldVisual.x,ns=nx-newVisual.x,ocs=oc-oldVisual.camera,ncs=nc-newVisual.camera;
   if(oldStep!==null){oldJitter+=Math.abs(os-oldStep);newJitter+=Math.abs(ns-newStep);oldCameraJitter+=Math.abs(ocs-oldCameraStep);newCameraJitter+=Math.abs(ncs-newCameraStep);count++;}
   oldStep=os;newStep=ns;oldCameraStep=ocs;newCameraStep=ncs;if(Math.abs(os)<.0001)oldZero++;if(Math.abs(ns)<.0001)newZero++;if(os<-.005)oldBack++;if(ns<-.005)newBack++;oldMax=Math.max(oldMax,Math.abs(os));newMax=Math.max(newMax,Math.abs(ns));
   const truth=(side?-1:1)*g.players[idx].x;oldErr+=Math.abs(ox-truth);newErr+=Math.abs(nx-truth);
   if(withBall){oldGap=Math.max(oldGap,Math.hypot(previous.ball.x-ox,previous.ball.z-previous.players[previous.active].z));newGap=Math.max(newGap,Math.hypot(v.ball.x-nx,v.ball.z-v.players[previous.active].z));}
  }
  oldVisual={x:ox,camera:oc};newVisual={x:nx,camera:nc};
 }
 assert(count>80);assert(newJitter<oldJitter*.80,'sprint frame displacement jitter');assert(newZero<oldZero,'fewer frozen render frames');assert(newCameraJitter<oldCameraJitter,'camera continuity');
 assert(newFirst!==null&&oldFirst!==null&&newFirst<=oldFirst,'local response');assert(compactBytes<rawBytes,'wire bytes reduction');assert(newErr/count<3,'bounded authoritative error');
 const last=motion.sample(310*1000/60);assert(last);motion.ingest(previous,{...previous,onHalf:true},5200);assert.equal(motion.sample(5200),null);
 return {rtt,jitter,withBall,side,sampleFrames:count,stale,firstVisibleMs:{before:round(oldFirst),after:round(newFirst)},stepJitterMeters:{before:round(oldJitter/count),after:round(newJitter/count)},cameraJitterMeters:{before:round(oldCameraJitter/count),after:round(newCameraJitter/count)},zeroFrames:{before:oldZero,after:newZero},backwardFrames:{before:oldBack,after:newBack},maxFrameStep:{before:round(oldMax),after:round(newMax)},meanErrorMeters:{before:round(oldErr/count),after:round(newErr/count)},ballGap:{before:round(oldGap),after:round(newGap)},corrections:metrics.corrections,hardCorrections:metrics.hardCorrections,maxCorrection:round(metrics.maxCorrection||0),packets,rawBytes,compactBytes};
}
for(const rtt of [40,100,180])for(const withBall of [false,true])for(const side of [0,1]){
 const now=motionRun(rtt,rtt===40?0:25,withBall,side);
 if(candidate){
  const priorHtml=gameplayV41Html(repairMatchStart(source),'46.5.2'),a=priorHtml.indexOf('/* LEGACY 27 — self-contained WebGL'),b=priorHtml.indexOf('</script>',a);
  const old=motionRun(rtt,rtt===40?0:25,withBall,side,previousOnline,compile(priorHtml.slice(a,b)));
  assert(now.stepJitterMeters.after<=old.stepJitterMeters.after+.025,'no material added sprint jitter');
  assert(now.meanErrorMeters.after<=old.meanErrorMeters.after+.35,'bounded additional prediction error');
  assert(now.hardCorrections<=old.hardCorrections+1,'no material additional hard correction');
  console.log('V46.5.3 delayed motion '+JSON.stringify({old,now}));
 }else console.log('V46.5.1 delayed motion '+JSON.stringify(now));
}
// Packet precision and time/identity preservation, plus real multi-match engine workload.
const matches=Array.from({length:3},()=>new AuthorityMatch(currentOnline,opts()));
for(const m of matches){setup(m.game);m.game.controllers[0].active=9;m.game.controllers[1].active=20;m.input(0,{type:'move',x:1,z:0,sprint:true});m.input(1,{type:'move',x:-1,z:0,sprint:true});}
const packets=[];let tickMs=0,maxTickMs=0,over16=0;for(let n=0;n<180;n++){const started=performance.now();for(const m of matches){m.tick(n*1000/60);if(n%3===0)packets.push({type:'snapshot',data:m.snapshot()});}const cost=performance.now()-started;tickMs+=cost;maxTickMs=Math.max(maxTickMs,cost);if(cost>16.667)over16++;}
let rawBytes=0,compactBytes=0,rawMs=0,compactMs=0;for(let rep=0;rep<12;rep++){let t=performance.now();for(const p of packets)rawBytes+=Buffer.byteLength(JSON.stringify(p));rawMs+=performance.now()-t;t=performance.now();for(const p of packets)compactBytes+=Buffer.byteLength(snapshotPayload(p));compactMs+=performance.now()-t;}
const sample=packets.at(-1),decoded=JSON.parse(snapshotPayload(sample));assert.equal(decoded.data.seq,sample.data.seq);assert.deepEqual(decoded.data.score,sample.data.score);for(let i=0;i<22;i++)for(const k of ['x','z','vx','vz','anim'])assert(Math.abs(decoded.data.players[i][k]-sample.data.players[i][k])<=.00051);
console.log('V'+engineVersion+' transport and 3-room isolated load '+JSON.stringify({snapshots:packets.length,rounds:12,rawBytes,compactBytes,rawMs:round(rawMs),compactMs:round(compactMs),meanThreeRoomTickMs:round(tickMs/180),maxThreeRoomTickMs:round(maxTickMs),over16}));
console.log('V'+engineVersion+' shared speed, authority-safe prediction, delayed snapshot flow and bounded precision passed');
