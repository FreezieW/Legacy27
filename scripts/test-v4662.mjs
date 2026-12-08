import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileOnlineEngine} from '../server/v40/authority.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {compileReplayEngine,verifyTrace} from '../server/v42/replay.mjs';
import {attachTraceRecorder,resetControls} from '../server/v42/trace.mjs';
const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),dt=1/60;
const versions=['46.5.3','46.6.2'];
function offline(v){const html=gameplayV41Html(repairMatchStart(original),v),start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);const canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?{}:null},win={devicePixelRatio:1};new Function('window','document','GameData','performance','requestAnimationFrame','console',html.slice(start,end))(win,{getElementById:()=>canvas},{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});return opts=>new win.LegacyMatch(canvas,opts,{});}
const makers=Object.fromEntries(versions.map(v=>[v,[offline(v),compileOnlineEngine(original,v)]]));
const opts=()=>{const r=Array.from({length:22},(_,i)=>({id:'V4653'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:80,SHO:88,PAS:82,DRI:88,DEF:79,PHY:83,REF:80,HAN:80},ovr:81,height:182,skills:4,weakFoot:4,foot:'right'}));return {home:r.slice(0,11),away:r.slice(11),formation:'4-3-3',awayFormation:'4-3-3',minutes:2,difficulty:3};};
function setup(v,on){const g=makers[v][+on](opts());g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.lastTouchPlayer=9;g.lastTouchTeam=0;for(let i=0;i<22;i++)Object.assign(g.players[i],{x:i<11?-48:48,z:30+i%11*.4,vx:0,vz:0});return g;}
function ball(g,props){Object.assign(g.ball,{x:0,y:.23,z:0,vx:0,vy:0,vz:0,spin:0,owner:null,from:9,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1,...props});}
function pace(v,on,poss,sprint,pac){const g=setup(v,on),p=g.players[9];g.active=9;p.info.stats.PAC=pac;Object.assign(p,{x:0,z:0,vx:0,vz:0,stamina:1,face:Math.PI/2});g.stick={x:1,z:0};g.sprint=sprint;ball(g,poss?{owner:9,x:.61}:{x:-20,z:-20});let max=0,time=null,maxGap=0;for(let i=0;i<280;i++){g.updateUser(dt);g.movePlayers(dt);if(poss){g.moveBall(dt);g.checkPossession(dt);maxGap=Math.max(maxGap,Math.hypot(g.ball.x-p.x,g.ball.z-p.z));}max=Math.max(max,Math.hypot(p.vx,p.vz));if(time===null&&p.x>=15)time=(i+1)*dt;}return {max,time,maxGap};}

const oldV=versions[0],newV=versions[1];
for(const poss of [false,true])for(const sprint of [false,true])for(const pac of [45,60,80,99])for(const on of [false,true]){const a=pace(oldV,on,poss,sprint,pac),b=pace(newV,on,poss,sprint,pac);assert.equal(a.max,b.max);assert.equal(a.time,b.time);assert(Math.abs(a.maxGap-b.maxGap)<.0001,'ball gap within 0.1 mm');}
const baseline=setup(oldV,false),candidate=setup(newV,false);
for(const method of ['updateUser','v4651IntegratePlayer','v4651PredictPlayer','moveBall','movePlayers','v41KeeperContact','kickPass','v41Loft','startStandingTackle','startSlide','keeperRelease','checkPossession','takeRestart','updateSlides','updateStandingTackles','continueHalf','checkGoalAndOut'])assert.equal(candidate[method].toString(),baseline[method].toString(),method+' changed');
function scenario(v,on,kind,mirror=false){const g=setup(v,on),side=mirror?-1:1,team=mirror?1:0,offset=team*11,opp=(1-team)*11;
 for(const p of g.players){p.x=p.homeX;p.z=p.homeZ;p.vx=p.vz=0;p.stamina=1;}
 const coords=[[-29,-16],[-28,-5],[-31,5],[-29,17],[-12,-11],[-12,0],[-13,11],[-3,-14],[4,0],[-3,14]];
 for(let i=1;i<11;i++){const p=g.players[offset+i];p.x=coords[i-1][0]*side;p.z=coords[i-1][1]*side;}
 for(let i=1;i<11;i++){const p=g.players[opp+i];p.x=20*side;p.z=(22+i*.4)*side;}
 g.active=offset+10;if(on){g.controllers[0].active=10;g.controllers[1].active=21;}
 let x=-18,z=-4,vx=-1,owner=opp+9;
 if(kind==='wide'){x=-24;z=-21;}
 if(kind==='counter'){x=-10;z=1;vx=-6;}
 if(kind==='through'){x=-22;z=0;vx=-15;owner=null;Object.assign(g.players[opp+8],{x:-29*side,z:1*side,vx:-5*side});}
 if(kind==='turnover'){x=-6;z=0;vx=-4;}
 if(kind==='overload'){x=-22;z=0;Object.assign(g.players[opp+8],{x:-27*side,z:-7*side,vx:-3*side});Object.assign(g.players[opp+7],{x:-26*side,z:8*side,vx:-2*side});}
 if(kind==='backpass'){x=2;z=0;vx=3;owner=null;}
 if(kind==='switch'){x=-19;z=13;Object.assign(g.players[opp+8],{x:-29*side,z:-5*side,vx:-4*side});}
 if(kind==='step'){x=-24;z=-5;Object.assign(g.players[offset+2],{x:-26*side,z:-5*side});for(let i=5;i<11;i++)g.players[offset+i].x=0;}
 if(kind==='possession'){x=32;z=0;owner=offset+9;vx=0;}
 Object.assign(g.players[opp+9],{x:(x+.5)*side,z:z*side,vx:vx*side,face:-side*Math.PI/2});
 if(owner===offset+9)Object.assign(g.players[owner],{x:(x-.6)*side,z:z*side});
 ball(g,{x:x*side,z:z*side,owner,from:opp+9,vx:vx*side,passFromTeam:owner===null?1-team:null});
 const plans=v===newV?g.v4662Plan(team,g.ball):g.players.slice(offset,offset+11).map(p=>g.defensiveShape(p,g.ball));
 const manual=g.players[offset+10],before=[manual.vx,manual.vz];const savedRandom=Math.random;let fixtureSeed=0x4662;try{Math.random=()=>{fixtureSeed^=fixtureSeed<<13;fixtureSeed^=fixtureSeed>>>17;fixtureSeed^=fixtureSeed<<5;return (fixtureSeed>>>0)/4294967296;};g.updateAI(dt);}finally{Math.random=savedRandom;}assert.deepEqual([manual.vx,manual.vz],before,'manual excluded');
 const metrics=plans.slice(1).map((p,i)=>({i:i+1,x:+(p.x*side).toFixed(3),z:+(p.z*side).toFixed(3),a:p.assignment||p.role,c:!!p.chase,vx:+(g.players[offset+i+1].vx*side).toFixed(4),vz:+(g.players[offset+i+1].vz*side).toFixed(4)}));
 return {g,metrics,plans,side,offset};}
for(const kind of ['central','wide','counter','through','turnover','overload','backpass','switch','step','possession']){
 const a=scenario(oldV,false,kind),b=scenario(newV,false,kind),c=scenario(newV,true,kind),m=scenario(newV,true,kind,true);
 assert.deepEqual(b.metrics,c.metrics,'offline/online decisions '+kind);
 // The mirrored formation has matching coordinates (including reflected home slots).
 assert.deepEqual(c.metrics.map(x=>[x.i,x.a,x.c]),m.metrics.map(x=>[x.i,x.a,x.c]),'mirrored tactical roles '+kind);
 assert(b.metrics.filter(x=>x.c).length<=1,'no swarming');
 if(kind==='step'){assert.equal(b.plans[2].assignment,'press');assert.equal(b.plans[3].assignment,'cover');assert(b.plans[3].x<b.plans[2].x-3);}
 if(kind==='possession')assert(b.plans[2].x>a.plans[2].x+3);
 if(kind==='central'||kind==='wide')assert(b.metrics.some(x=>x.a==='press'),'active presser '+kind);
 console.log('V4662 tactics '+JSON.stringify({kind,old:a.metrics,now:b.metrics}));
}
let seed=1234567;const rng=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
function shotMatrix(v,on){const rows=[];for(const [kind,d,z,depth,pressure,bad,rating] of [['free',10,0,2,0,0,88],['pressure',10,0,2,1,0,88],['bad-facing',10,0,2,0,1,88],['wide',18,12,2,0,0,88],['edge',18,5,2,0,0,88],['long',28,0,2,0,0,88],['keeper-out',17,0,9,0,0,88],['low-rating',18,5,2,0,0,60],['poor-touch',18,5,2,0,0,88]])for(const variant of ['normal','power','finesse','lowDriven','chip']){
 let goals=0,saves=0,other=0,err=0,speed=0,keeperHeight=0;for(let i=0;i<32;i++){
 seed=1234567+7919*i;const g=setup(v,on),p=g.players[9],k=g.players[11];g.active=9;Object.assign(p,{x:60-d,z,face:Math.atan2(d,-z)+(bad?Math.PI*.78:0),vx:bad?3:0,vz:0});p.info.stats.SHO=rating;Object.assign(k,{x:60-depth,z:0,vx:0,vz:0,face:-Math.PI/2,diveTimer:0});if(pressure)Object.assign(g.players[12],{x:p.x+.9,z:p.z+.3});ball(g,{owner:9,x:p.x+(kind==='poor-touch'?2.1:.61),z});g.shotAimZ=z>0?-.75:.65;g.releaseShot(9,.66,variant);
 const b=g.ball;assert(Number.isFinite(b.vx)&&Number.isFinite(b.vy));err+=Math.abs(b.shotPhysics.targetZ);speed+=Math.hypot(b.vx,b.vy,b.vz);let reached=false;
 for(let j=0;j<240;j++){g.updateAI(dt);g.v4651IntegratePlayer(k,dt);g.moveBall(dt);if(!reached&&b.x>=60-depth){reached=true;keeperHeight+=b.y;}g.resolveKeepers(dt);if(g.saves[1]){saves++;break;}if(b.x>60){if(Math.abs(b.z)<3.66&&b.y<2.44)goals++;else other++;break;}if(b.owner!==null||b.vx<.1||j===239){other++;break;}if(g.v439Shot)g.v439Shot.elapsed+=dt;}
 }rows.push({kind,variant,goals,saves,other,absTarget:+(err/32).toFixed(4),speed:+(speed/32).toFixed(4),keeperHeight:+(keeperHeight/32).toFixed(4)});
 }return rows;}
const random=Math.random;try{Math.random=rng;const old=shotMatrix(oldV,true),now=shotMatrix(newV,true),off=shotMatrix(newV,false);assert.deepEqual(now,off,'shared shot/keeper trajectory and outcome parity');const find=(k,v)=>now.find(r=>r.kind===k&&r.variant===v);assert(find('long','power').speed>find('long','normal').speed);assert(find('keeper-out','chip').keeperHeight>find('keeper-out','lowDriven').keeperHeight);assert(now.filter(r=>r.kind==='long').some(r=>r.goals>0));assert(now.filter(r=>r.kind==='free').some(r=>r.goals>0));console.log('V4662 shots '+JSON.stringify({old,now}));}finally{Math.random=random;}
for(const on of [false,true]){const g=setup(newV,on),k=g.players[11],p=g.players[9];Object.assign(p,{x:48,z:11,vx:3,vz:0});ball(g,{owner:9,x:48.6,z:11});const wide=g.v4662KeeperTarget(k,g.ball,{x:57,z:0},true,true);assert(wide.z>1&&wide.z<=3.1);Object.assign(p,{x:47,z:0,vx:4});ball(g,{owner:9,x:48.5,z:0});Object.assign(k,{x:57,z:0});const rush=g.v4662KeeperTarget(k,g.ball,{x:57,z:0},true,true);Object.assign(g.players[12],{x:51,z:0});const cover=g.v4662KeeperTarget(k,g.ball,{x:57,z:0},true,true);assert(rush.x<cover.x);console.log('V4662 keeper targets',JSON.stringify({on,wide,rush,cover}));}
for(const version of versions){const make=compileReplayEngine(original,version),roster=opts();let game,result;const seed=271828;game=make(roster,seed,{onFoul:()=>resetControls(game),onHalf:()=>resetControls(game),onEnd:r=>{resetControls(game);result=r;}});game.paused=false;const recorder=attachTraceRecorder(game);for(let i=0;i<60000&&!game.ended;i++){if(game.onHalf){game.continueHalf();continue;}if(game.restart?.team===0)game.action(game.restart.type==='penalty'?'shoot':'pass',.6);else if(i%100===0)game.action('through',.6,'up');game.stick={x:i%120<60?.6:-.3,z:.15};game.tick(dt);}assert(game.ended);const trace=recorder.finish();assert.deepEqual(verifyTrace(make,roster,seed,trace).result.score,result.score);console.log('V4662 replay',version,result.score,trace.ticks);}
console.log('V4662 shared tactical, physical geometry, shot, replay and pace regressions passed');
