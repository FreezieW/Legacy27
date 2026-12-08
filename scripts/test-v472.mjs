import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileOnlineEngine,AuthorityMatch} from '../server/v40/authority.mjs';
import {compileReplayEngine} from '../server/v42/replay.mjs';
import {snapshotFor} from '../server/v40/gateway.mjs';
import {seededRandom} from '../server/v42/trace.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {decorateV40,decorateParity} from '../server/v40/presentation.mjs';
import {decorateV42} from '../server/v42/presentation.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),dt=1/60;
const offline=compileReplayEngine(source,'47.2'),online=compileOnlineEngine(source,'47.2'),historical=compileReplayEngine(source,'47.0');
function opts(){const r=Array.from({length:22},(_,i)=>({id:'V472'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':i%11===8?'LF':i%11===10?'RF':'ST',stats:{PAC:85,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80,HAN:80},ovr:81,height:182,skills:4}));return {home:r.slice(0,11),away:r.slice(11),quality:'medium',formation:'4-3-3',awayFormation:'4-3-3',minutes:4,difficulty:3};}
function setup(on=false,seed=10,old=false){if(on)Math.random=seededRandom(seed);const g=on?online(opts()):(old?historical:offline)(opts(),seed);g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.seconds=20;return g;}
const side=t=>t===0?1:-1,ctrl=(g,t)=>g.controllers?g.controllers[t]:g;
const as=(g,t,f)=>g.controllers?g.withTeam(t,f):f();
function step(g,t,n=1){for(let i=0;i<n;i++){g.seconds+=dt;as(g,t,()=>g.tickRestart(dt));}}
function penalty(on,t,x,y){
 const g=setup(on),def=1-t,s=side(t);g.beginRestart('penalty',t,s*49,0);const r=g.restart,c=ctrl(g,def),q=g.players[def*11];r.elapsed=.8;
 c.stick={x:-s*.8,z:0};c.v47Stick={x:-x,z:-y,active:true};step(g,t,12);
 const z=q.z;assert(Math.abs(z)>.1,'position stays controllable');assert.equal(q.diveTimer,0);assert.equal(q.x,s*60);
 c.stick={x:0,z:0};c.v47Stick={x,z:y,active:true};step(g,t,12);assert.equal(q.z,z);assert.equal(q.diveTimer,0);
 if(x){assert.equal(r.v47Dive.dir,Math.sign(x)*side(def));assert.equal(r.v47Dive.height,y>.3?'high':y<-.3?'low':'mid');}else assert.equal(r.v47Dive,null);
 as(g,t,()=>g.takeRestart(false,.65,true));assert.equal(g.restart,null);assert.equal(g.ball.shotPhysics.v4665Kind,'penalty');
 assert.equal(q.diveTimer,x?.88:0,'dive starts at contact, not before');const chosen=g.v47KeeperFlight.dive?.dir;
 c.v47Stick={x:-x||.8,z:-y,active:true};for(let i=0;i<12;i++){g.seconds+=dt;g.updateAI(dt);g.movePlayers(dt);}
 assert.equal(g.v47KeeperFlight.dive?.dir,chosen,'no change after contact');
 if(x){assert((q.z-z)*chosen>.2,'actual lateral displacement');assert(Math.abs(q.x-s*60)<.15);}
 else assert(Math.abs(q.z-z)<.15,'neutral keeper stays central');
 return {x,y,z,displacement:q.z-z};
}
function fk(on,t,x,y,d,power){
 const g=setup(on),s=side(t);g.beginRestart('freekick',t,s*(60-d),0);const r=g.restart,q=g.players[r.index],c=ctrl(g,t);r.elapsed=.8;
 c.stick={x:s*.7,z:-s*.5};c.v47Stick={x,z:y,active:true};step(g,t,10);
 assert(r.aimZ*s>0&&r.aimY>0,'right/up aim on both sides');const aimZ=r.aimZ,aimY=r.aimY;c.stick={x:-s*.7,z:s*.5};step(g,t,20);assert(r.aimZ*s<0&&r.aimY<0,'left/down aim on both sides');c.stick={x:0,z:0};r.aimZ=aimZ;r.aimY=aimY;
 if(d<=40){const v=g.v47View({x:0,y:25,z:30},{x:0,y:0,z:0});assert((r.x-v.cam.x)*s>0);assert((v.target.x-r.x)*s>0);}
 const nominal=g.v4665Standard;g.v4665Standard=function(...args){const a=nominal.apply(this,args);if(a){a.spread=0;a.vertical=0;}return a;};
 const path=g.v472Preview(r,q,power);assert(path.length>=4);assert(path.every(p=>Number.isFinite(p.x+p.y+p.z)));
 // Isolate nominal airborne geometry: the real wall/player collision tests
 // run separately. No gameplay collision is disabled by the production patch.
 as(g,t,()=>g.takeRestart(false,power,true));g.wallContext=null;
 for(const p of g.players)if(p!==q){p.x=-s*40;p.z=30;}
 for(let n=1;n<=Math.min(240,(path.length-2)*5);n++){g.seconds+=dt;g.moveBall(dt);if(n%5===0){const p=path[n/5];assert(Math.hypot(g.ball.x-p.x,g.ball.y-p.y,g.ball.z-p.z)<.06,'nominal preview diverged '+JSON.stringify({on,t,x,y,d,power,n,actual:g.ball,expected:p}));}}
 assert.equal(g.ball.shotPhysics.assist,0);return {spin:g.ball.spin,launch:path[1],pathLength:path.length};
}
function last(on,t){
 const g=setup(on),s=side(t),idx=t*11+9,q=g.players[idx],d=g.players[(1-t)*11+2];g.half=2;g.halfSeconds=120;g.seconds=248;g.v439Clock=null;g.v439ClockPacket();const clock=g.v439Clock;clock.added=3;clock.lost=8;
 Object.assign(q,{x:32*s,z:5,vx:0,vz:0,face:s*Math.PI/2});Object.assign(g.ball,{x:q.x,z:q.z,owner:idx,shotPhysics:null,v41Flight:null});assert(g.v47LastAttack(clock),'dangerous possession at minimum time');
 Object.assign(d,{x:47*s,z:5,vx:0,vz:0});Object.assign(q,{x:46*s,z:5});g.ball.owner=(1-t)*11+2;g.ball.x=d.x;g.ball.z=d.z;g.seconds+=.1;assert(g.v47LastAttack(clock),'contested defensive touch');g.seconds+=.31;assert(!g.v47LastAttack(clock),'controlled defensive possession');
 g.ball.owner=(1-t)*11;assert(!g.v47LastAttack(clock),'safe keeper possession');
 const h=setup(on);h.half=2;h.v439Clock=null;h.v439ClockPacket();const sc=h.v439Clock;const a=h.players[idx];Object.assign(a,{x:12*s,z:0,vx:7*s,face:s*Math.PI/2});for(const p of h.players)if(p.team!==t&&p.index!==0){p.x=0;p.z=15;}Object.assign(h.ball,{owner:idx,x:a.x,z:a.z});assert(h.v47LastAttack(sc),'open counter outside final third');
}
function keeperSpeed(old){
 const g=setup(false,19,old),q=g.players[11],c=g.players[9];g.active=9;Object.assign(q,{x:57,z:-3,vx:0,vz:0});Object.assign(c,{x:43,z:12,vx:0,vz:0,aiTimer:1000});Object.assign(g.ball,{x:c.x,z:c.z,owner:9,shotPhysics:null,lock:0});
 let peak=0;for(let i=0;i<45;i++){g.seconds+=dt;g.updateAI(dt);peak=Math.max(peak,Math.hypot(q.vx,q.vz));g.v4651IntegratePlayer(q,dt);}return peak;
}
function shotSamples(d,old=false,pen=false){
 const counts={goals:0,saves:0,other:0};
 for(let seed=1;seed<=36;seed++){
  const g=setup(false,seed,old);for(const q of g.players)if(q.index!==0){q.x=-35;q.z=25;}
  g.beginRestart(pen?'penalty':'freekick',0,60-d,0);const r=g.restart;r.elapsed=.8;r.aimZ=seed%2?.75:-.75;r.aimY=pen?.35:.2+(seed%3)*.25;r.contactX=seed%4===0?0:.65;r.contactY=seed%4===0?.8:seed%4===1?-.4:0;
  g.takeRestart(false,.55+(seed%4)*.12,true,pen&&seed%5===0?'up':'');const b=g.ball;let result='other';
  for(let n=0;n<420;n++){g.seconds+=dt;g.updateAI(dt);g.movePlayers(dt);g.moveBall(dt);g.resolveWallBlock(dt);g.resolveKeepers(dt);if(b.x>=60&&Math.abs(b.z)<3.66&&b.y<2.44){result='goals';break;}if(g.saves[1]||b.owner===11){result='saves';break;}if(g.restart||b.x>61||Math.abs(b.z)>40)break;}
  counts[result]++;
 }return counts;
}
function openSamples({d,z,depth,variant},old){
 const counts={goals:0,saves:0,other:0},launch=[];
 for(let seed=1;seed<=24;seed++){
  const g=setup(false,seed,old),p=g.players[9],k=g.players[11];g.active=9;
  for(const q of g.players)Object.assign(q,{x:q.team===0?-48:48,z:30+q.index*.4,vx:0,vz:0});
  Object.assign(p,{x:60-d,z,face:Math.atan2(d,-z),vx:0,vz:0,aiTimer:1000});Object.assign(k,{x:60-depth,z:0,vx:0,vz:0,face:-Math.PI/2,diveTimer:0});
  Object.assign(g.ball,{x:p.x+.61,y:.23,z:p.z,owner:9,from:9,lock:0,shotPhysics:null,v41Flight:null});g.shotAimZ=z>0?-.75:.65;
  g.releaseShot(9,.66,variant);const b=g.ball;launch.push([b.vx,b.vy,b.vz,b.spin,b.shotPhysics.targetZ,b.shotPhysics.desiredY]);
  let result='other';for(let j=0;j<240;j++){g.seconds+=dt;g.updateAI(dt);g.v4651IntegratePlayer(k,dt);g.moveBall(dt);g.resolveKeepers(dt);if(g.saves[1]){result='saves';break;}if(b.x>60){if(Math.abs(b.z)<3.66&&b.y<2.44)result='goals';break;}if(b.owner!==null||b.vx<.1)break;}
  counts[result]++;
 }return {counts,launch};
}
function actualClock(on,half){const g=setup(on),idx=9,p=g.players[idx];g.half=half;g.halfSeconds=120;g.seconds=half*120+8;g.v439Clock=null;g.v439ClockPacket();g.v439Clock.added=3;g.v439Clock.lost=8;
 Object.assign(p,{x:32,z:5,vx:0,vz:0,face:Math.PI/2});if(on)g.controllers[0].active=idx;else g.active=idx;Object.assign(g.ball,{x:p.x,z:p.z,owner:idx,shotPhysics:null,v41Flight:null});
 g.updateUser=()=>{};g.updateAI=()=>{};g.movePlayers=()=>{};g.moveBall=()=>{};g.resolveKeepers=()=>{};g.checkPossession=()=>{};g.checkGoalAndOut=()=>{};
 g.tick(dt);assert(g.v439ClockPacket().lastAttack&&!g.ended&&!g.onHalf);g.ball.owner=11;g.tick(dt);assert(half===1?g.onHalf:g.ended);assert(!g.v439ClockPacket().lastAttack);
}
const originalRandom=Math.random;try{
 const before=setup(false,10,true),after=setup();for(const k of ['v41KeeperContact','v4662KeeperTarget','v4653LongFlight','keeperRelease','resolveKeepers','resolveWallBlock','v464FreeBall','kickPass','v41Loft','v4662Plan','v4665PlanRuns','v4665RunTarget','updateStandingTackles','updateSlides','checkGoalAndOut'])assert.equal(after[k].toString(),before[k].toString(),k+' regression');assert(!before.v472Enabled);
 for(const on of [false,true])for(const t of on?[0,1]:[1])for(const x of [-.8,0,.8])for(const y of x?[-.65,0,.65]:[0])console.log('V472 penalty',on,t,penalty(on,t,x,y));
 for(const on of [false,true])for(const t of on?[0,1]:[0])for(const [x,y] of [[-.8,0],[.8,0],[.8,-.4],[0,.8],[0,0]])for(const [d,power] of [[18,.48],[22,.65],[36,.82],[60,.70]])fk(on,t,x,y,d,power);
 for(const on of [false,true])for(const t of [0,1])last(on,t);
 const network=new AuthorityMatch(online,opts());network.game.beginRestart('penalty',1,-49,0);network.game.restart.elapsed=.8;network.game.controllers[0].v47Stick={x:.8,z:.5,active:true};network.game.withTeam(1,()=>network.game.tickRestart(dt));const snap=network.snapshot();assert(!('v47Dive' in snap.restart));assert(!('v47Dive' in snapshotFor(snap,1).restart));assert.equal(snap.players[0].diveTimer,0);
 for(const on of [false,true])for(const half of [1,2])actualClock(on,half);
 const oldShots=Object.fromEntries([18,22,50,60,70].map(d=>[d,shotSamples(d,true)])),newShots=Object.fromEntries([18,22,50,60,70].map(d=>[d,shotSamples(d)]));console.log('V472 free kick outcome sample',JSON.stringify({before:oldShots,after:newShots}));assert(newShots[18].goals+newShots[22].goals>0);assert(newShots[50].goals<=3&&newShots[60].goals<=2&&newShots[70].goals===0);
 const pk=shotSamples(11,false,true);console.log('V472 penalty outcome sample',JSON.stringify(pk));assert(pk.goals>0&&pk.saves>0&&pk.goals<36);
 const openCases=[{name:'near',d:10,z:0,depth:2,variant:'normal'},{name:'near-post',d:18,z:12,depth:2,variant:'normal'},{name:'long',d:28,z:0,depth:2,variant:'power'},{name:'one-on-one',d:12,z:0,depth:7,variant:'normal'},{name:'lob',d:17,z:0,depth:9,variant:'chip'}],openResults=[];
 for(const test of openCases){const a=openSamples(test,true),b=openSamples(test,false);assert.deepEqual(a.launch,b.launch,'ordinary shot launch unchanged '+test.name);if(a.counts.saves>=4)assert(b.counts.saves>=a.counts.saves-2,'preserve observed-shot save performance '+test.name+' '+JSON.stringify({before:a.counts,after:b.counts}));openResults.push({case:test.name,before:a.counts,after:b.counts});}
 console.log('V472 ordinary shot keeper outcomes',JSON.stringify(openResults));assert(openResults.some(x=>x.after.saves>0),'keeper still saves ordinary shots');
 const peaks={before:keeperSpeed(true),after:keeperSpeed(false)};console.log('V472 keeper normal AI peak velocity',peaks);assert(peaks.after<peaks.before&&peaks.after>0);
 for(const html of [gameplayV41Html(repairMatchStart(source),'47.2'),decorateV42(gameplayV41Html(decorateParity(decorateV40(repairMatchStart(source))),'47.2'))]){assert(html.includes('name="legacy-release" content="47.2"'));assert(html.includes('at:58500'));for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))if(m[1].trim())new Function(m[1]);}
 console.log('V472 focused setpiece, clock, keeper, shared HTML and historical regression passed');
}finally{Math.random=originalRandom;}
