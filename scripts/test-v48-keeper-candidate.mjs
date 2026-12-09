// Isolated comparison of the real, composed V47.5 gameplay engine and the V48 keeper candidate.
// No database, no network, no production account, no gameplay version change.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onlineEngineSource} from '../server/v40/authority.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {patchV48Engine} from '../server/v48/keeper-candidate.mjs';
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
const makers=base.map(s=>[compile(s),compile(patchV48Engine(s))]);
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
 let peak=0,result='other',ticks=0,flight=0,physical=false;
 const contact=g.v41KeeperContact;g.v41KeeperContact=function(q,ball,step){const hit=contact.call(this,q,ball,step);if(q===k&&hit)physical=true;return hit;};
 for(let j=0;j<240;j++){
  g.seconds+=dt;g.updateAI(dt);g.v4651IntegratePlayer(k,dt);g.moveBall(dt);
  const old=g.saves[k.team];physical=false;
  g.resolveKeepers(dt);ticks++;
  assert(Number.isFinite(k.x+k.z+k.vx+k.vz+b.x+b.y+b.z),'non-finite simulation state');
  peak=Math.max(peak,Math.hypot(k.vx,k.vz));
  if(g.saves[k.team]>old){if(version)assert(physical,'candidate save without actual contact');result='save';break;}
  if(b.x*sign>60.12){result=Math.abs(b.z)<3.66&&b.y<2.44?'goal':'other';break;}
  if(b.owner!==null||b.vx*sign<.1)break;
  if(g.v439Shot)g.v439Shot.elapsed+=dt;
  flight+=dt;
 }
 return {result,peak,launch,ticks,flight};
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
const originalRandom=Math.random;Math.random=random;
try{
 for(const on of [0,1]){
  const rows=[];const began=performance.now();let ticks=0;
  for(let n=0;n<matrix.length;n++){
   const c=matrix[n],old={goal:0,save:0,other:0,peak:0},now={goal:0,save:0,other:0,peak:0};
   for(let i=0;i<24;i++){
    const s=7777+7919*i+n*65537,a=attempt(on,0,c,s),b=attempt(on,1,c,s);
    assert.deepEqual(b.launch,a.launch,'keeper-only candidate must not alter shot launch');
    old[a.result]++;now[b.result]++;old.peak=Math.max(old.peak,a.peak);now.peak=Math.max(now.peak,b.peak);ticks+=a.ticks+b.ticks;
   }
   rows.push({case:c,before:old,after:now});
  }
  console.log('V48 keeper matrix '+JSON.stringify({online:!!on,trials:matrix.length*24,ticks,elapsedMs:Math.round(performance.now()-began),rows}));
 }
 // Direct method source invariant: old collision geometry and pass/physics remain unchanged.
 for(const on of [0,1]){
  const a=setup(on,0,234),b=setup(on,1,234);
  for(const name of ['v41KeeperContact','kickPass','v41Loft','moveBall','v464FreeBall','v4651IntegratePlayer','updateUser','startSlide','keeperRelease'])assert.equal(a[name].toString(),b[name].toString(),name+' changed');
 }
}finally{Math.random=originalRandom;}
