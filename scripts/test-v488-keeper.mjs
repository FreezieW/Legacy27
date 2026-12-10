import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {onlineEngineSource} from '../server/v40/authority.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),dt=1/60;
function compile(source){
 const win={devicePixelRatio:1},canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?{}:null};
 new Function('window','document','GameData','performance','requestAnimationFrame','console',source)(win,{getElementById:()=>canvas},{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});
 return opts=>new win.LegacyMatch(canvas,opts,{});
}
function browserSource(version){const html=gameplayV41Html(repairMatchStart(original),version),a=html.indexOf('/* LEGACY 27 — self-contained WebGL');return html.slice(a,html.indexOf('</script>',a));}
const makers=[[compile(browserSource('48.7')),compile(browserSource('48.8'))],[compile(onlineEngineSource(original,'48.7')),compile(onlineEngineSource(original,'48.8'))]];
let seed=1;function random(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;}
function setup(on,v,s,ref=80){
 seed=s;const pos=['TW','RV','IV','IV','LV','ZM','ZM','ZOM','LF','ST','RF'];
 const roster=Array.from({length:22},(_,i)=>({id:'V488'+i,first:'Lab',last:'Player'+i,pos:pos[i%11],stats:{PAC:80,SHO:88,PAS:82,DRI:80,DEF:79,PHY:80,REF:ref,HAN:ref,POS:ref,DIV:ref},ovr:81,height:182,skills:4,weakFoot:4,foot:'right'}));
 const g=makers[on][v]({home:roster.slice(0,11),away:roster.slice(11),quality:'medium',formation:'4-3-3',awayFormation:'4-3-3',minutes:4,difficulty:3});
 g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.v438Phase=null;g.seconds=20;
 for(const p of g.players)Object.assign(p,{x:p.team===0?-38:38,z:30+p.index*.35,vx:0,vz:0,aiTimer:1000,diveTimer:0});
 return g;
}
function attempt(on,v,c,seed){
 const g=setup(on,v,seed,c.ref??80),team=c.team??0,s=team===0?1:-1,pi=team*11+9,ki=(1-team)*11,p=g.players[pi],k=g.players[ki],b=g.ball;
 if(on)g.controllers[team].active=pi;else g.active=pi;
 Object.assign(p,{x:s*(60-c.distance),z:c.wide??0,face:Math.atan2(s,0),vx:0,vz:0});
 Object.assign(k,{x:s*(60-(c.depth??2.3)),z:c.keeperZ??0,vx:0,vz:0,face:Math.atan2(-s,0)});
 Object.assign(b,{x:p.x+s*.61,y:.23,z:p.z,vx:0,vy:0,vz:0,spin:0,owner:pi,from:pi,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1});
 const ctl=g.controllers?.[team]||g;ctl.shotAimZ=c.aim??0;
 if(c.mode==='free'){
  g.beginRestart('freekick',team,s*(60-c.distance),c.wide??0);
  const r=g.restart;r.elapsed=.8;r.aimZ=c.aim??0;r.aimY=c.height??.45;r.contactX=c.contactX??0;r.contactY=c.contactY??.65;
  const action=()=>g.takeRestart(false,c.power??.6,true,c.variant==='chip'?'up':'');
  if(on)g.withTeam(team,action);else action();
  // Wall remains in the normal test path; isolate the keeper by moving
  // outfield bodies in the separate wall-free variant, after actual release.
  if(c.isolate){g.wallContext=null;for(const q of g.players)if(q.index!==0){q.x=-s*38;q.z=30+q.index*.35;}}
  if(c.depth!=null)k.x=s*(60-c.depth);
 }else if(c.mode==='observed'){
  const speed=c.speed??15,dist=c.distance;
  Object.assign(b,{x:s*(60-dist),y:c.y??.5,z:c.wide??0,vx:s*speed,vy:c.vy??7,vz:((c.aim??0)-(c.wide??0))*speed/dist,spin:c.spin??0,owner:null,from:pi,shotPhysics:{variant:c.variant??'chip',...(c.free?{v4665Kind:'freekick'}:{})}});
  g.v439Shot={index:pi,team,x:b.x,z:b.z,elapsed:0};
 }else{
  const action=()=>g.releaseShot(pi,c.power??.66,c.variant??'normal');
  if(on)g.withTeam(team,action);else action();
 }
 assert(b.shotPhysics,'actual shot release '+JSON.stringify(c));
 const launch=[b.x,b.y,b.z,b.vx,b.vy,b.vz,b.spin,b.shotPhysics.targetZ,b.shotPhysics.desiredY];
 let physical=false,contacts=0,attempted=false,kind=null,reaction=null,peak=0,result='other',ticks=0,solves=0;
 const contact=g.v41KeeperContact;g.v41KeeperContact=function(q,ball,step){const hit=contact.call(this,q,ball,step);if(q===k&&hit){physical=true;contacts++;}return hit;};
 const solver=g.v464FreeBall;g.v464FreeBall=function(step){if(this!==g)solves++;return solver.call(this,step);};
 for(let j=0;j<420;j++){
  g.seconds+=dt;g.updateAI(dt);g.v4651IntegratePlayer(k,dt);g.moveBall(dt);if(c.mode==='free'&&!c.isolate)g.resolveWallBlock(dt);
  const old=g.saves[k.team];physical=false;g.resolveKeepers(dt);ticks++;
  if(k.diveTimer>0||k.v465JumpElapsed!=null||physical){attempted=true;if(reaction===null)reaction=ticks*dt;kind??=k.v488Read?.kind||k.v487Read?.kind||k.v482Read?.kind||(k.diveTimer>0?k.diveHeight:k.v465JumpElapsed!=null?'jump':'stand');}
  peak=Math.max(peak,Math.hypot(k.vx,k.vz));
  assert(Number.isFinite(k.x+k.z+k.vx+k.vz+b.x+b.y+b.z),'non-finite');
  if(g.saves[k.team]>old){if(v)assert(physical,'save without actual contact '+JSON.stringify(c));result='save';break;}
  if(b.x*s>60.12){result=Math.abs(b.z)<3.66&&b.y<2.44?'goal':'other';break;}
  if(b.owner!==null||b.vx*s<.1)break;
  if(g.v439Shot)g.v439Shot.elapsed+=dt;
 }
 return {launch,result,attempted,kind,reaction,contacts,ticks,peak,solves};
}
const cases=[];
for(const distance of [5,8,12,16,20,25,30])for(const variant of ['normal','power','finesse','chip','lowDriven'])for(const aim of [0,.82])cases.push({mode:'shot',distance,variant,aim,power:.64});
for(const distance of [12,16,20,25,30])for(const aim of [0,.8,-.8])for(const power of [.42,.62,.82])cases.push({mode:'free',distance,aim,power,height:.6,contactY:.7,isolate:true});
for(const distance of [16,20,25,30])for(const aim of [0,.8])cases.push({mode:'free',distance,aim,power:.6,height:.6,contactY:.7,isolate:false});
for(const distance of [8,12,16,20,25,30])for(const aim of [0,2.4,-2.4])for(const ref of [60,90]){const speed=distance/1.05;cases.push({mode:'observed',free:true,distance,aim,ref,speed,vy:9,y:.23,variant:'freekick',depth:3.3});}
for(const depth of [2.3,6.5])for(const aim of [0,2.9])cases.push({mode:'observed',distance:16,aim,speed:14,vy:9.1,y:.23,depth,variant:'chip'});
const previousRandom=Math.random,rows=[];
try{
 Math.random=random;
 for(const on of [0,1])for(const c of cases)for(const seed of [123,678,912]){
  const a=attempt(on,0,c,seed),b=attempt(on,1,c,seed);
  assert.deepEqual(b.launch,a.launch,'shot launch changed');
  rows.push({on,c,seed,a,b});
 }
 for(const on of [0,1]){
  const a=setup(on,0,123),b=setup(on,1,123);
  for(const name of ['kickPass','releaseShot','v41Loft','v464FreeBall','v4651IntegratePlayer','updateUser','startSlide','keeperRelease','updateAI','v48Save'])assert.equal(a[name].toString(),b[name].toString(),name+' changed');
  const summary={};
  for(const mode of ['shot','free','observed'])for(const version of ['a','b']){
   const subset=rows.filter(r=>r.on===on&&r.c.mode===mode),counts={n:subset.length,goal:0,save:0,other:0,attempt:0,contacts:0,solves:0,peak:0,kinds:{}};
   for(const r of subset){const x=r[version];counts[x.result]++;counts.attempt+=+x.attempted;counts.contacts+=x.contacts;counts.solves+=x.solves;counts.peak=Math.max(counts.peak,x.peak);if(x.kind)counts.kinds[x.kind]=(counts.kinds[x.kind]||0)+1;}
   summary[mode+version]=counts;
  }
  console.log('V48.8 matrix '+JSON.stringify({on,summary}));
 }
 assert.deepEqual(rows.filter(r=>!r.on).map(r=>r.b),rows.filter(r=>r.on).map(r=>r.b),'same home input offline/online');
 const tackles=[];
 for(const on of [0,1])for(const v of [0,1])for(const scenario of ['front','side','rear','distant','late-contact']){
  let won=0,attempts=0;
  for(let n=1;n<=300;n++){
   const g=setup(on,v,n*1234567),p=g.players[2],c=g.players[20],b=g.ball;
   Object.assign(c,{x:0,z:0,face:Math.PI/2,vx:0,vz:0});
   Object.assign(p,{x:scenario==='rear'?-1.1:scenario==='distant'?2.7:scenario==='late-contact'?2.5:scenario==='side'?.65:1.55,z:scenario==='side'?1.0:0,vx:0,vz:0,standCooldown:0,standTackle:null});
   Object.assign(b,{owner:20,x:.65,z:0,y:.23,lock:0});
   if(!g.startStandingTackle(p,c))continue;attempts++;
   for(let i=0;i<16;i++){if(scenario==='late-contact'&&i===7)p.x=1.55;g.updateStandingTackles(dt);if(b.owner!==20){won++;break;}}
  }
  tackles.push({on,v,scenario,attempts,won});
  if(scenario==='rear'||scenario==='distant')assert.equal(won,0,'unfair tackle succeeded');
 }
 console.log('V48.8 tackle matrix '+JSON.stringify(tackles));
 // Controlled real free-ball movement and possession transitions: compare
 // ordinary/fast passes, off-lane balls, and aerial balls. No forced grants.
 const passRows=[],plans=[];
 for(const on of [0,1])for(const v of [0,1]){
  for(const [label,speed,offset,height,facing] of [['short',12,.25,.23,-Math.PI/2],['long',24,.35,.23,-Math.PI/2],['through',32,.38,.23,-Math.PI/2],['far',24,2.4,.23,-Math.PI/2],['aerial',24,.35,3.8,-Math.PI/2]]){
   const g=setup(on,v,488),p=g.players[2],b=g.ball;
   Object.assign(p,{x:0,z:offset,face:facing,vx:0,vz:0});
   Object.assign(b,{x:-2,z:0,y:height,vx:speed,vy:0,vz:0,spin:0,owner:null,from:20,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:1,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1});
   let contact=false;
   for(let i=0;i<36;i++){g.moveBall(dt);g.checkPossession(dt);if(b.owner===2){contact=true;break;}if(b.owner!==null||b.x>3)break;}
   assert(Number.isFinite(b.x+b.y+b.z));
   if(label==='far'||label==='aerial')assert(!contact,'impossible interception '+label);
   passRows.push({on,v,label,contact,owner:b.owner});
  }
  for(const wide of [false,true])for(const turnover of [false,true]){
   const g=setup(on,v,488),b=g.ball;
   if(on){g.controllers[0].active=10;g.controllers[1].active=21;}else g.active=10;
   for(const p of g.players){p.x=p.homeX;p.z=p.homeZ;p.vx=0;p.vz=0;}
   Object.assign(g.players[20],{x:-25,z:wide?18:0,vx:-3,face:-Math.PI/2});
   Object.assign(b,{x:-25.6,z:wide?18:0,y:.23,owner:turnover?null:20,from:20,vx:-3,vz:0,passFromTeam:turnover?1:null,shotPhysics:null});
   const p=g.v4662Plan(0,b,turnover?-1:1);
   const summary=p.slice(1).map(x=>({assignment:x.assignment,chase:!!x.chase,x:+x.x.toFixed(5),z:+x.z.toFixed(5)}));
   assert(summary.every(x=>Number.isFinite(x.x+x.z)));
   assert(summary.filter(x=>x.chase).length<=1,'uncontrolled defensive swarm');
   plans.push({on,v,wide,turnover,summary});
  }
 }
 for(const v of [0,1]){
  assert.deepEqual(passRows.filter(x=>x.on===0&&x.v===v).map(({on,...r})=>r),passRows.filter(x=>x.on===1&&x.v===v).map(({on,...r})=>r));
  assert.deepEqual(plans.filter(x=>x.on===0&&x.v===v).map(({on,...r})=>r),plans.filter(x=>x.on===1&&x.v===v).map(({on,...r})=>r));
 }
 console.log('V48.8 real pass-sweep matrix '+JSON.stringify(passRows));
 console.log('V48.8 central, wing and turnover defensive-plan parity passed');

 mkdirSync('v488-checks',{recursive:true});writeFileSync('v488-checks/keeper-matrix.json',JSON.stringify(rows,null,2));
}finally{Math.random=previousRandom;}
