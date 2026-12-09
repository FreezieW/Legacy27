// Isolated comparison of the real, composed V47.5 gameplay engine and the V48 keeper candidate.
// No database, no network, no production account, no gameplay version change.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onlineEngineSource} from '../server/v40/authority.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {patchV483Engine} from '../server/v483/gameplay.mjs';
const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),dt=1/60;
const html=gameplayV41Html(repairMatchStart(original),'47.3');
const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
assert(start>=0&&end>start);
const base=[html.slice(start,end),onlineEngineSource(original,'47.3')];
function compile(source){
 const win={devicePixelRatio:1},ctx={},canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?ctx:null};
 new Function('window','document','GameData','performance','requestAnimationFrame','console',source)(win,{getElementById:()=>canvas},{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});
 return opts=>new win.LegacyMatch(canvas,opts,{});
}
const current=gameplayV41Html(repairMatchStart(original),'48.1');const a=current.indexOf('/* LEGACY 27 — self-contained WebGL');const modern=[current.slice(a,current.indexOf('</script>',a)),onlineEngineSource(original,'48.0')];
const latest=gameplayV41Html(repairMatchStart(original),'48.2'),j=latest.indexOf('/* LEGACY 27 — self-contained WebGL');
assert(latest.includes('name="legacy-release" content="48.2"')&&latest.includes('legacy-player-presentation" content="47.4"')&&latest.includes('v481Visible')&&latest.includes('saveFoot'));
const next=[latest.slice(j,latest.indexOf('</script>',j)),onlineEngineSource(original,'48.2')];
const shipped=gameplayV41Html(repairMatchStart(original),'48.3'),vstart=shipped.indexOf('/* LEGACY 27 — self-contained WebGL');
assert(shipped.includes('name="legacy-release" content="48.3"')&&shipped.includes('legacy-player-presentation" content="47.4"'));
const candidate=[shipped.slice(vstart,shipped.indexOf('</script>',vstart)),onlineEngineSource(original,'48.3')];assert.equal(candidate[1],patchV483Engine(next[1]));
const makers=base.map((s,i)=>[compile(modern[i]),compile(next[i]),compile(candidate[i])]);
// Verify the production dispatch composes both candidates and retains presentation.
const integrated=gameplayV41Html(repairMatchStart(original),'48.0');
assert(integrated.includes('name="legacy-release" content="48.0"'));
assert(integrated.includes('v48AttackOptions')&&integrated.includes('v48KeeperPlan'));
const integratedSource=onlineEngineSource(original,'48.0');
assert(integratedSource.includes('v48AttackOptions')&&integratedSource.includes('v48KeeperPlan'));
compile(integratedSource);
let seed=1;function random(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;}
function setup(on,version,s){
 seed=s;const pos=['TW','RV','IV','IV','LV','ZM','ZM','ZOM','LF','ST','RF'];
 const roster=Array.from({length:22},(_,i)=>({id:'V48'+i,first:'Fixture',last:'Player'+i,pos:pos[i%11],stats:{PAC:80,SHO:88,PAS:82,DRI:80,DEF:79,PHY:80,REF:80,HAN:80,POS:80,DIV:80},ovr:81,height:182,skills:4,weakFoot:4,foot:'right'}));
 const g=makers[on][version]({home:roster.slice(0,11),away:roster.slice(11),quality:'medium',formation:'4-3-3',awayFormation:'4-3-3',minutes:4,difficulty:3});
 g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.v438Phase=null;g.seconds=20;
 for(const p of g.players)Object.assign(p,{x:p.team===0?-38:38,z:30+p.index*.35,vx:0,vz:0,aiTimer:1000,diveTimer:0});
 return g;
}
function attempt(on,version,c,s){
 const g=setup(on,version,s),team=c.team??0,sign=team===0?1:-1,pi=team*11+9,ki=(1-team)*11,p=g.players[pi],k=g.players[ki],b=g.ball;
 if(on)g.controllers[team].active=pi;else g.active=pi;
 Object.assign(p,{x:sign*(60-c.distance),z:c.wide??0,face:Math.atan2(sign,0),vx:0,vz:0});
 p.info.stats.SHO=c.sho??88;
 Object.assign(k,{x:sign*(60-(c.depth??2.3)),z:c.keeperZ??0,vx:0,vz:c.keeperVZ??0,face:Math.atan2(-sign,0)});
 k.info.stats.REF=c.ref??80;k.info.stats.DIV=c.ref??80;k.info.stats.HAN=c.ref??80;
 if(c.screen)Object.assign(g.players[ki+2],{x:(p.x+k.x)*.5,z:(p.z+k.z)*.5});
 Object.assign(b,{x:p.x+sign*.61,y:.23,z:p.z,vx:0,vy:0,vz:0,spin:0,owner:pi,from:pi,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1});
 const ctl=g.controllers?.[team]||g;ctl.shotAimZ=c.aim??.72;
 const action=()=>g.releaseShot(pi,c.power??.66,c.variant??'normal');
 if(on)g.withTeam(team,action);else action();
 const launch=[b.vx,b.vy,b.vz,b.spin,b.shotPhysics.targetZ,b.shotPhysics.desiredY];
 let solves=0,forecastCalls=0;const free=g.v464FreeBall;g.v464FreeBall=function(dt){if(this!==g)solves++;return free.call(this,dt);};
 let peak=0,result='other',ticks=0,flight=0,physical=false,dive=false,jump=false,attempted=false,kind=null,contacts=0;
 const contact=g.v41KeeperContact;g.v41KeeperContact=function(q,ball,step){const hit=contact.call(this,q,ball,step);if(q===k&&hit){physical=true;contacts++;}return hit;};
 for(let j=0;j<240;j++){
  g.seconds+=dt;g.updateAI(dt);g.v4651IntegratePlayer(k,dt);g.moveBall(dt);
  const old=g.saves[k.team];physical=false;
  g.resolveKeepers(dt);ticks++;dive ||= k.diveTimer>0;jump ||= (k.v465JumpY||0)>0;kind ||= k.v482Read?.kind||(k.diveTimer>0?k.diveHeight:null)||(jump?'jump':null);attempted ||= dive||jump||physical;
  assert(Number.isFinite(k.x+k.z+k.vx+k.vz+b.x+b.y+b.z),'non-finite simulation state');
  peak=Math.max(peak,Math.hypot(k.vx,k.vz));
  if(g.saves[k.team]>old){if(version)assert(physical,'candidate save without actual contact');result='save';break;}
  if(b.x*sign>60.12){result=Math.abs(b.z)<3.66&&b.y<2.44?'goal':'other';break;}
  if(b.owner!==null||b.vx*sign<.1)break;
  if(g.v439Shot)g.v439Shot.elapsed+=dt;
  flight+=dt;
 }
 return {result,peak,launch,ticks,flight,dive,jump,attempted,kind,contacts,solves};
}
const refs=[
 {name:'A',distance:12,keeperZ:-2.7,aim:.85,variant:'lowDriven',power:.66},
 {name:'B',distance:12,keeperZ:0,aim:.08,variant:'normal',power:.66},
 {name:'C',distance:25,aim:.08,variant:'normal',power:.66},
 {name:'D',distance:25,aim:.85,variant:'power',power:.90},
 {name:'E',distance:12,keeperVZ:-3.5,aim:.85,variant:'normal'},
 {name:'F',distance:8,keeperZ:-2.4,aim:.85,variant:'lowDriven'},
 {name:'G',distance:10,keeperZ:-1.8,aim:.82,variant:'normal',power:.48},
 {name:'H',distance:17,depth:9,aim:.24,variant:'chip',power:.65}
];
const matrix=[...refs];
for(const distance of [5,8,12,16,20,25,30])for(const variant of ['normal','lowDriven','power','finesse','chip'])for(const aim of [.08,.8])matrix.push({name:'matrix',distance,variant,aim});
for(const screen of [false,true])for(const ref of [60,95])matrix.push({name:'visibility',distance:25,variant:'normal',aim:.8,screen,ref});
for(const distance of [5,8,12,16,20,25,30])for(const power of [.42,.92])for(const ref of [60,95])matrix.push({name:'variation',distance,power,ref,variant:'lowDriven',aim:.78,keeperZ:-.8,team:ref===60?0:1});
const originalRandom=Math.random;Math.random=random;
try{
 const environments=[],identicalHome=[];
 for(const on of [0,1]){
  const rows=[];const began=performance.now();let ticks=0;
  for(let n=0;n<matrix.length;n++){
   const test=matrix[n],sums=Array.from({length:3},()=>({goal:0,save:0,other:0,peak:0,attempts:0,dives:0,jumps:0,failedAttempts:0,unreactedGoals:0,contacts:0,solves:0,kinds:{}}));
   for(let i=0;i<24;i++){
    const seed=7777+7919*i+n*65537,all=[0,1,2].map(v=>attempt(on,v,test,seed));
    for(const result of all.slice(1))assert.deepEqual(result.launch,all[0].launch,'launch changed');
    all.forEach((v,j)=>{const a=sums[j];a[v.result]++;a.peak=Math.max(a.peak,v.peak);a.attempts+=+v.attempted;a.dives+=+v.dive;a.jumps+=+v.jump;a.failedAttempts+=+(v.attempted&&v.result!=='save');a.unreactedGoals+=+(v.result==='goal'&&!v.attempted);a.contacts+=v.contacts;a.solves+=v.solves;if(v.kind)a.kinds[v.kind]=(a.kinds[v.kind]||0)+1;ticks+=v.ticks;});
   }
   rows.push({case:test,versions:sums});
  }
  const total=filter=>[0,1,2].map(i=>rows.filter(filter).reduce((a,r)=>{for(const key of ['goal','save','other','attempts','dives','jumps','failedAttempts','unreactedGoals','contacts','solves'])a[key]=(a[key]||0)+r.versions[i][key];a.peak=Math.max(a.peak||0,r.versions[i].peak);return a;},{}));
  const summary={online:!!on,trials:matrix.length*24,ticks,elapsedMs:Math.round(performance.now()-began),all:total(()=>true),near:total(r=>r.case.distance<=16),far:total(r=>r.case.distance>=20),distance:[5,8,12,16,20,25,30].map(distance=>({distance,versions:total(r=>r.case.distance===distance)})),lowDrivenNear:total(r=>r.case.distance<=16&&r.case.variant==='lowDriven'),kinds:[0,1,2].map(i=>rows.reduce((a,r)=>{for(const [k,v] of Object.entries(r.versions[i].kinds))a[k]=(a[k]||0)+v;return a;},{}))};
  console.log('V48.3 keeper summary '+JSON.stringify(summary));
  console.log('V48.3 reference '+JSON.stringify(rows.slice(0,8)));
  environments.push(summary);
  identicalHome.push(rows.filter(r=>!r.case.team));
  assert(summary.near[2].dives>0,'active dive');
  assert(summary.near[2].save>summary.near[1].save,'near saves must improve');
  assert(summary.near[2].unreactedGoals<=summary.near[1].unreactedGoals+5,'silent goals');
  assert.deepEqual(['goal','save','other'].map(k=>summary.far[2][k]),['goal','save','other'].map(k=>summary.far[1][k]),'distance outcome regression');
  assert(summary.lowDrivenNear[2].save>=summary.lowDrivenNear[1].save,'low-driven save regression');
  assert(summary.near[2].solves<summary.near[1].solves,'near repeated flight solver reduction');
 }
 // Away human aim in online differs from offline AI aim by design (also in V47.5).
 // Compare identical home input rows exactly, then compare both keeper sides
 // on identical observed ball flights, independent of shooter/control mode.
 assert.deepEqual(identicalHome[0],identicalHome[1],'identical home inputs offline/online');
 for(const team of [0,1])for(const z of [-2.4,-.8,0,.8,2.4])for(const y of [.23,.7,1.35,2.25]){
  const games=[0,1].map(on=>setup(on,2,123)),out=[];
  for(const g of games){const k=g.players[team*11],s=team===0?1:-1,b=g.ball,from=(1-team)*11+9;
   Object.assign(k,{x:s*(-57.7),z:0,face:Math.atan2(s,0),vx:0,vz:0});
   Object.assign(b,{x:k.x+s*3.1,y,z:z*.4,vx:-s*22,vy:0,vz:z*.6/(3.1/22),spin:0,owner:null,from,shotPhysics:{variant:y<.5?'lowDriven':'normal'},v41Flight:null});
   g.v439Shot={index:from,team:1-team,x:k.x+s*8,z:0};const records=[];
   for(let j=0;j<7;j++){const dest=g.v48KeeperPlan(k,b,dt);records.push({dest,kind:k.v482Read?.kind,dive:k.diveTimer,direction:k.diveDirection,height:k.diveHeight});g.moveBall(dt);g.resolveKeepers(dt);if(b.owner!==null||!b.shotPhysics)break;}
   out.push({records,score:g.saves,ball:[b.x,b.y,b.z,b.vx,b.vy,b.vz,b.owner]});
  }
  assert.deepEqual(out[0],out[1],'same observed flight both keeper sides '+JSON.stringify({team,z,y}));
 }
 console.log('V48.3 exact identical-input home matrix and 40 both-side observed-flight parity fixtures passed');
 for(const on of [0,1])for(const team of on?[0,1]:[0]){
  const g=setup(on,2,123),s=team===0?1:-1,ctl=g.controllers?.[team]||g,b=g.ball,attacker=g.players[(1-team)*11+9];
  const set=(p,x,z,vx=0,vz=0)=>Object.assign(p,{x:x*s,z:z*s,vx:vx*s,vz:vz*s,face:Math.atan2(-s,0),card:null,stumbleTimer:0,slide:null,standTackle:null});
  const go=()=>{if(on)g.withTeam(team,()=>g.action('switch'));else g.action('switch');return ctl.active;};
  for(const [label,x,z,vx,vz] of [['central',-35,0,-8,0],['left',-35,-19,-7,1],['right',-35,19,-7,-1],['diagonal',-35,12,-7,-5],['box',-48,4,-7,0]]){
   for(let i=1;i<11;i++)set(g.players[team*11+i],5,28+i*.5);
   set(attacker,x,z,vx,vz);Object.assign(b,{owner:(1-team)*11+9,x:attacker.x,z:attacker.z,y:.23,shotPhysics:null,v41Flight:null,v41Loose:null});
   set(g.players[team*11+2],x+1,z);set(g.players[team*11+3],x-5,z+vz*.5);set(g.players[team*11+4],x-8,z+vz);
   ctl.active=team*11+9;ctl.v483SwitchHistory=null;
   assert.equal(go(),team*11+3,label+' chooses intercept rather than overrun nearest');
   for(let j=0;j<5;j++)assert([team*11+3,team*11+4].includes(go()),label+' repeat');
  }
  for(let i=1;i<11;i++)set(g.players[team*11+i],-20,25+i);
  set(attacker,-43,0,-8,0);set(g.players[team*11+2],-40,1);set(g.players[team*11+3],-38,1);
  Object.assign(b,{owner:(1-team)*11+9,x:attacker.x,z:0});ctl.active=team*11+9;assert.equal(go(),team*11+2,'fallback recovery');assert.notEqual(go()%11,0);
  // Free through-ball: prefer a defender ahead of the observed pass path.
  set(g.players[team*11+2],-36,0);set(g.players[team*11+3],-48,0);Object.assign(b,{owner:null,from:(1-team)*11+9,x:-38*s,z:0,y:.23,vx:-18*s,vz:0,vy:0,spin:0,passFromTeam:1-team,passTarget:null,v41Flight:null,v41Loose:null});
  ctl.active=team*11+9;ctl.v483SwitchHistory=null;assert.equal(go(),team*11+3,'through ball');
  // Own possession preserves the original exact manual switch ranking.
  Object.assign(b,{owner:team*11+2,x:g.players[team*11+2].x,z:g.players[team*11+2].z});ctl.active=team*11+9;
  const expected=g.players.slice(team*11+1,(team+1)*11).map(p=>({i:g.players.indexOf(p),d:Math.hypot(p.x-b.x,p.z-b.z)})).filter(r=>r.i!==ctl.active).sort((a,b)=>a.d-b.d)[0].i;
  assert.equal(go(),expected,'own possession unchanged');
  console.log('V48.3 switching scenarios passed',on,team);
 }
 for(const on of [0,1]){
  const a=setup(on,1,234),b=setup(on,2,234);
  for(const name of ['v41KeeperContact','kickPass','releaseShot','v41Loft','moveBall','v464FreeBall','v4651IntegratePlayer','updateUser','startSlide','keeperRelease','updateAI','v48AttackOptions','v4665PlanRuns','v48Save'])assert.equal(a[name].toString(),b[name].toString(),name+' changed');
 }
}finally{Math.random=originalRandom;}
