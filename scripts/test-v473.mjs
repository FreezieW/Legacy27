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
const makers=Object.fromEntries(['47.2','47.3'].map(v=>[v,[compileReplayEngine(source,v),compileOnlineEngine(source,v)]]));
const side=t=>t===0?1:-1,ctrl=(g,t)=>g.controllers?.[t]||(t===0?g:null),as=(g,t,f)=>g.controllers?g.withTeam(t,f):f();
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function opts(formation='4-3-3'){const pos=['TW','RV','IV','IV','LV','ZM','ZM','ZOM','LF','ST','RF'];const r=Array.from({length:22},(_,i)=>({id:'V473'+i,first:'Fixture',last:'Player'+i,pos:pos[i%11],stats:{PAC:75+i%11,SHO:72+i%11,PAS:82,DRI:80,DEF:79,PHY:73+i%11,REF:80,HAN:80},ovr:81,height:174+i%11*2,skills:4}));return {home:r.slice(0,11),away:r.slice(11),quality:'medium',formation,awayFormation:formation,minutes:4,difficulty:3};}
function setup(v='47.3',on=false,seed=10,formation){if(on)Math.random=seededRandom(seed);const g=on?makers[v][1](opts(formation)):makers[v][0](opts(formation),seed);g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.v438Phase=null;g.seconds=20;return g;}
function freezeOthers(g,except=[]){for(const p of g.players)if(!except.includes(p))Object.assign(p,{x:p.team===0?-38:38,z:30+p.index*.35,vx:0,vz:0,aiTimer:1000});}
function ball(g,props){Object.assign(g.ball,{x:0,y:.23,z:0,vx:0,vy:0,vz:0,spin:0,owner:null,from:9,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1,...props});}
function corner(g,t,w){g.beginRestart('corner',t,side(t)*59.7,w*38.7);g.restart.elapsed=.8;return g.restart;}
function step(g,t,n){for(let i=0;i<n;i++){g.seconds+=dt;as(g,t,()=>g.tickRestart(dt));}}
function framing(g,t,w,r){
 const v=g.v47View({x:0,y:25,z:30},{x:0,y:0,z:0}),q=g.players[r.index],b=g.ball;
 assert((v.cam.z-b.z)*w>0&&Math.abs(v.cam.x)>60-3&&v.cam.y<8);assert((v.target.z-b.z)*w<0);assert(dist(q,b)<2.1);
 assert(r.cornerRunners.length===6&&new Set(r.cornerRunners).size===6);assert(dist(g.players[r.cornerShort],b)<15);
 const a=g.players.filter(p=>p.team===t&&p.index!==0);assert(a.filter(q=>q.x*side(t)<34).length>=2,'counter cover remains');
 for(const p of g.players.filter(p=>p.team!==t&&p.index!==0))assert(dist(p,b)>=9.149,'legal defensive distance '+dist(p,b));
 for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)assert(dist(a[i],a[j])>.7,'attacking positions not stacked');
}
function cornerFlight(on,t,w,h,y,power){
 const g=setup('47.3',on,19),r=corner(g,t,w),c=ctrl(g,t);framing(g,t,w,r);
 const base=g.v473CornerTarget(r);
 c.stick={x:side(t)*.75,z:side(t)*-.60};c.v47Stick={x:h,z:y,active:true};step(g,t,20);assert(r.cornerAimH>0&&r.cornerAimV>0);
 const next=g.v473CornerTarget(r);assert((next.z-base.z)*w<1.0);const h1=r.cornerAimH,v1=r.cornerAimV;
 c.stick={x:side(t)*-.75,z:side(t)*.60};step(g,t,40);assert(r.cornerAimH<0&&r.cornerAimV<0);
 c.stick={x:0,z:0};r.cornerAimH=h1;r.cornerAimV=v1;assert.equal(r.contactX,h);assert.equal(r.contactY,y);
 const preview=g.v473CornerPreview(r,power);assert(preview.points.length>=7&&preview.points.every(p=>Number.isFinite(p.x+p.y+p.z)));
 as(g,t,()=>g.action('shoot',power,''));assert(!g.restart&&g.ball.v41Flight?.corner);assert.equal(g.ball.v41Flight.offside.length,0);assert.equal(g.lastTouchPlayer,r.index);
 assert.equal(g.ball.spin,preview.spec.spin);assert(Math.abs(g.ball.vx-preview.spec.vx)<1e-8);
 freezeOthers(g,[g.players[r.index]]);
 // Only nominal flight comparison isolates players; production retains all collisions.
 for(let i=1;i<=(preview.points.length-2)*4;i++){g.seconds+=dt;g.moveBall(dt);if(i%4===0){const p=preview.points[i/4];assert(Math.hypot(p.x-g.ball.x,p.y-g.ball.y,p.z-g.ball.z)<.045,'physical preview deviation '+JSON.stringify({on,t,w,h,y,power,i,p,b:g.ball}));}}
 return {spin:preview.spec.spin,landing:preview.landing,time:preview.spec.time};
}
function shortCorner(on,t,w){
 const g=setup('47.3',on,12),r=corner(g,t,w);as(g,t,()=>g.action('through',.6,''));assert(g.restart===r,'third action must not execute a corner');
 as(g,t,()=>g.action('pass',.6,''));assert(!g.restart);assert(!g.ball.v41Flight);assert.equal(g.ball.passTarget,r.cornerShort);assert.equal(g.ball.from,r.index);assert.equal(g.lastTouchTeam,t);assert.equal(g.v438Phase,null);
}
function laws(on,t){
 const g=setup('47.3',on),s=side(t);ball(g,{x:s*60.06,y:.35,z:9,from:t*11+9});g.lastTouchTeam=1-t;g.lastTouchPlayer=(1-t)*11+3;
 g.checkGoalAndOut();assert(!g.restart,'whole ball must cross line');g.ball.x=s*60.2;g.checkGoalAndOut();assert.equal(g.restart.type,'corner');assert.equal(g.restart.team,t);
 g.restart=null;g.v438Phase=null;ball(g,{x:s*60.2,y:.35,z:-10,from:(1-t)*11+4});g.lastTouchTeam=t;g.lastTouchPlayer=t*11+4;g.checkGoalAndOut();assert.equal(g.restart.type,'goalkick');assert.equal(g.restart.team,1-t);
}
function parries(v,t,high){
 const counts={saves:0,corner:0,goal:0,other:0};
 for(let seed=1;seed<=36;seed++){
  const g=setup(v,false,seed),s=side(t),q=g.players[(1-t)*11],z=high?0:2.35;freezeOthers(g,[q]);Object.assign(q,{x:s*57.8,z,face:-s*Math.PI/2,diveTimer:0,vx:0,vz:0});
  ball(g,{x:s*57.5,z,y:high?1.84:.7,vx:s*35,vz:high?0:3,vy:high?1:-1,from:t*11+9,shotPhysics:{variant:'normal',goalX:s*60.15,targetZ:z,desiredY:1.5,assist:0}});
  g.lastTouchTeam=t;g.lastTouchPlayer=t*11+9;g.resolveKeepers(dt);
  if(!g.saves[1-t])continue;counts.saves++;const at={x:g.ball.x,z:g.ball.z,y:g.ball.y};
  if(g.ball.owner!==null){counts.other++;continue;}
  if(v==='47.3')assert(dist(at,{x:s*57.5,z})<1e-9,'parry must not teleport ball');
  for(let i=0;i<180&&!g.restart&&!g.goalFlow;i++){g.seconds+=dt;g.moveBall(dt);g.checkGoalAndOut();if(Math.hypot(g.ball.vx,g.ball.vy,g.ball.vz)<.1)break;}
  if(g.restart?.type==='corner'){assert.equal(g.restart.team,t);counts.corner++;}
  else if(g.goalFlow)counts.goal++;else counts.other++;
 }return counts;
}
function deflections(v,t,cross){
 const counts={touch:0,corner:0,goalkick:0,other:0};
 for(const shift of [.30,.34,.38,.42,.46,.50,.53])for(const x of [57.9,58.1,58.3,58.5]){
  const g=setup(v,false,23),s=side(t),q=g.players[(1-t)*11+2];freezeOthers(g,[q]);Object.assign(q,{x:s*x,z:8+shift,vx:0,vz:0});
  ball(g,{x:s*57.45,z:8,y:.58,vx:s*16,vz:0,vy:0,from:t*11+9,shotPhysics:cross?null:{variant:'normal',goalX:s*60.15,targetZ:8,desiredY:.5,assist:0},v41Flight:cross?{kind:'cross',team:t,target:t*11+9,offside:[],elapsed:.5,duration:1.4,x:s*54,z:0}:null});
  g.lastTouchTeam=t;g.lastTouchPlayer=t*11+9;let touched=false;
  for(let i=0;i<80&&!g.restart&&!g.goalFlow;i++){g.seconds+=dt;g.moveBall(dt);if(g.lastTouchPlayer===(1-t)*11+2)touched=true;g.checkGoalAndOut();}
  if(touched)counts.touch++;if(g.restart?.type==='corner')counts.corner++;else if(g.restart?.type==='goalkick')counts.goalkick++;else counts.other++;
 }return counts;
}
function keeperSpeed(v,manual,sprint){
 const g=setup(v,false,19),q=g.players[manual?0:11],c=g.players[9];g.active=manual?0:9;Object.assign(q,{x:manual?-45:57,z:-3,vx:0,vz:0});
 if(manual){ball(g,{owner:0,x:q.x,z:q.z});g.stick={x:0,z:1};g.sprint=sprint;}else{Object.assign(c,{x:43,z:12,vx:0,vz:0,aiTimer:1000});ball(g,{x:c.x,z:c.z,owner:9});}
 let peak=0;for(let i=0;i<45;i++){g.seconds+=dt;if(manual)g.updateUser(dt);else g.updateAI(dt);g.v4651IntegratePlayer(q,dt);peak=Math.max(peak,Math.hypot(q.vx,q.vz));}
 return peak;
}
function claims(on,t){
 const g=setup('47.3',on),s=side(t),q=g.players[(1-t)*11];freezeOthers(g,[q]);Object.assign(q,{x:s*57.7,z:.6,vx:0,vz:0});
 const f={kind:'cross',team:t,target:t*11+9,x:s*57,z:0,offside:[],elapsed:.05,duration:1.2};
 ball(g,{x:s*55.8,y:2.8,z:2,vx:s*6,vz:-3,vy:-3,v41Flight:f});
 assert(!g.v473CrossKeeperTarget(q,g.ball).chase,'no pre-emptive cross sprint');f.elapsed=.45;
 assert(g.v473CrossKeeperTarget(q,g.ball).chase,'near descending reachable cross');
 Object.assign(g.ball,{x:s*47,z:16,y:3,vx:s*3,vz:-2,vy:-3});assert(!g.v473CrossKeeperTarget(q,g.ball).chase,'far cross unreachable');
 const counts={catch:0,punch:0,other:0};
 for(let seed=1;seed<=36;seed++){
  const a=setup('47.3',on,seed),k=a.players[(1-t)*11],rival=a.players[t*11+9];freezeOthers(a,[k,rival]);Object.assign(k,{x:s*57.7,z:.6,vx:0,vz:0});Object.assign(rival,{x:s*56.4,z:1.0});
  ball(a,{x:s*57.4,z:.6,y:seed%2?1.5:.9,vx:s*2,vz:-3,vy:-1,from:t*11+10,v41Flight:{kind:'cross',team:t,target:t*11+9,x:s*57,z:0,offside:[],elapsed:.8,duration:1.2}});a.lastTouchTeam=t;a.lastTouchPlayer=t*11+10;
  a.resolveKeepers(dt);
  if(a.ball.owner===(1-t)*11)counts.catch++;else if(a.lastTouchPlayer===(1-t)*11){assert(Math.abs(a.ball.x-s*57.4)<1e-9);counts.punch++;}else counts.other++;
 }assert(counts.catch>0&&counts.punch>0,'both catch and punch available '+JSON.stringify(counts));return counts;
}
function aerial(on,t,w,defense){
 const g=setup('47.3',on,37),r=corner(g,t,w),runner=g.players[r.cornerRunners[1]];as(g,t,()=>g.action('shoot',.6,''));
 const target=g.players[g.ball.v41Flight.target],before={x:target.x,z:target.z};if(on)g.controllers[t].active=t*11+1;else g.active=1;
 for(let i=0;i<15;i++){g.seconds+=dt;g.updateAI(dt);g.movePlayers(dt);g.moveBall(dt);}assert(dist(before,target)>.05,'aerial runner moves after kick');
 const q=defense?g.players[(1-t)*11+2]:runner;freezeOthers(g,[q]);Object.assign(q,{x:side(t)*50,z:0,vx:0,vz:0,face:side(q.team)*Math.PI/2,v41Pose:null});
 ball(g,{x:q.x+.2,z:q.z,y:1.75,vy:-1,from:r.index,passTarget:indexOf(g,runner),v41Flight:{kind:'cross',corner:true,team:t,target:indexOf(g,runner),x:q.x,z:0,offside:[],elapsed:.8,duration:1.3}});
 if(on){g.controllers[0].active=8;g.controllers[1].active=19;}else g.active=8;
 for(let i=0;i<120&&!q.v41Pose;i++)g.checkPossession(dt);
 assert(q.v41Pose&&['header','volley','bicycle'].includes(q.v41Pose.kind),'real physical aerial contact');
 assert.equal(g.lastTouchPlayer,indexOf(g,q));assert.equal(g.lastTouchTeam,q.team);
}
const indexOf=(g,q)=>g.players.indexOf(q);
function lastAttack(on,t,w){
 const g=setup('47.3',on),r=corner(g,t,w);g.half=2;g.halfSeconds=120;g.seconds=248;g.v439Clock=null;g.v439ClockPacket();const clock=g.v439Clock;clock.added=3;clock.lost=8;
 assert(g.v47LastAttack(clock));as(g,t,()=>g.action('shoot',.60,''));assert(g.v47LastAttack(clock));assert(clock.v47RestartUsed);const duration=g.ball.v41Flight.duration;g.seconds+=duration;g.ball.v41Flight.elapsed=duration;assert(g.v47LastAttack(clock),'admitted corner flight protected');
 g.beginRestart('corner',t,side(t)*59.7,w*38.7);assert(!g.v47LastAttack(clock),'no endless corner chain');
}
function penalty(on,t){
 const g=setup('47.3',on,15),def=1-t,q=g.players[def*11],c=ctrl(g,def);g.beginRestart('penalty',t,side(t)*49,0);g.restart.elapsed=.8;c.v47Stick={x:.8,z:.5,active:true};step(g,t,12);assert.equal(q.diveTimer,0);as(g,t,()=>g.takeRestart(false,.65,true));assert.equal(q.diveTimer,.88);const start=q.z;for(let i=0;i<12;i++){g.seconds+=dt;g.updateAI(dt);g.movePlayers(dt);}assert(Math.abs(q.z-start)>.2);
}
function shotLaunch(v,t,seed){
 const g=setup(v,false,seed),s=side(t),p=g.players[t*11+9],q=g.players[(1-t)*11];freezeOthers(g,[p,q]);Object.assign(p,{x:s*42,z:5,face:s*Math.PI/2,vx:0,vz:0});Object.assign(q,{x:s*58,z:0,vx:0,vz:0});g.active=t*11+9;
 ball(g,{owner:t*11+9,x:p.x+s*.61,z:p.z});g.shotAimZ=.65;g.releaseShot(t*11+9,.66,'normal');const b=g.ball;return [b.vx,b.vy,b.vz,b.spin,b.shotPhysics.targetZ,b.shotPhysics.desiredY];
}
const originalRandom=Math.random;try{
 const before=setup('47.2'),after=setup();assert(!before.v473Enabled&&after.v473Enabled);
 for(const k of ['v41KeeperContact','kickPass','v41Loft','v4665PlanRuns','v4665RunTarget','updateStandingTackles','updateSlides','v4653LongFlight','keeperRelease','v472FreeLaunch','v472Preview','v47KeeperStep'])assert.equal(after[k].toString(),before[k].toString(),k+' preserved');
 for(const w of [-1,1])for(const t of [0,1]){const g=setup('47.3',false,15);framing(g,t,w,corner(g,t,w));}
 for(const on of [false,true])for(const t of on?[0,1]:[0])for(const w of [-1,1]){
  const low=cornerFlight(on,t,w,-.65,-.65,.55),high=cornerFlight(on,t,w,.65,.65,.55);
  assert(low.spin*high.spin<0&&high.time>low.time,'opposite spin and height');
  cornerFlight(on,t,w,0,0,.26);cornerFlight(on,t,w,0,0,.90);
  shortCorner(on,t,w);aerial(on,t,w,false);aerial(on,t,w,true);lastAttack(on,t,w);
 }
 for(const on of [false,true])for(const t of [0,1]){laws(on,t);console.log('V473 claims',on,t,claims(on,t));}
 for(const on of [false,true])for(const t of on?[0,1]:[1])penalty(on,t);
 for(let seed=1;seed<=16;seed++)assert.deepEqual(shotLaunch('47.2',0,seed),shotLaunch('47.3',0,seed));
 const outcomes=[];
 for(const t of [0,1])for(const high of [false,true]){const a=parries('47.2',t,high),b=parries('47.3',t,high);assert.equal(b.saves,a.saves);assert(b.corner>a.corner,'actual reachable parry redirected out '+JSON.stringify({t,high,a,b}));outcomes.push({t,high,before:a,after:b});}
 console.log('V473 actual keeper parry and endline sample',JSON.stringify(outcomes));
 const blocks=[];for(const t of [0,1])for(const cross of [false,true]){const a=deflections('47.2',t,cross),b=deflections('47.3',t,cross);assert(b.touch>a.touch&&b.corner>a.corner,'actual swept defensive deflection '+JSON.stringify({t,cross,a,b}));blocks.push({t,cross,before:a,after:b});}
 console.log('V473 actual field player block and corner sample',JSON.stringify(blocks));
 const motion=[];for(const [manual,sprint] of [[false,false],[true,false],[true,true]]){const a=keeperSpeed('47.2',manual,sprint),b=keeperSpeed('47.3',manual,sprint);assert(b<a&&b>0&&b<=5.2);motion.push({manual,sprint,before:a,after:b});}console.log('V473 keeper actual speed',JSON.stringify(motion));
 const match=new AuthorityMatch(makers['47.3'][1],opts());match.game.beginRestart('corner',1,-59.7,-38.7);match.game.restart.elapsed=.8;match.input(1,{type:'controls',x:-.7,z:.5,keys:0,sprint:false,second:false,charge:.6,secondary:{x:.8,z:.4,active:true}});match.game.withTeam(1,()=>match.game.tickRestart(dt));const snap=match.snapshot();
 assert(snap.restart.cornerAimH>0&&snap.restart.contactX>.5);const other=snapshotFor(snap,0).restart;assert(!('cornerAimH' in other)&&!('contactX' in other));assert('cornerAimH' in snapshotFor(snap,1).restart);
 match.input(1,{type:'action',action:'shoot',power:.6,swipe:''});const released=match.snapshot();assert(!released.restart&&released.ball.v41Flight.corner&&released.ball.v41Flight.team===1);
 for(const html of [gameplayV41Html(repairMatchStart(source),'47.3'),decorateV42(gameplayV41Html(decorateParity(decorateV40(repairMatchStart(source))),'47.3'))]){assert(html.includes('name="legacy-release" content="47.3"'));assert(html.includes('at:58500'));for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))if(m[1].trim())new Function(m[1]);}
 console.log('V473 focused shared corner physics, keeper, decision, UI and authority tests passed');
}finally{Math.random=originalRandom;}
