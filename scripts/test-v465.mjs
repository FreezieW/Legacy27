import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {compileOnlineEngine,AuthorityMatch} from '../server/v40/authority.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),html=gameplayV41Html(repairMatchStart(source));
const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
const canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?{}:null},win={devicePixelRatio:1};
new Function('window','document','GameData','performance','requestAnimationFrame','console',html.slice(start,end))(win,{getElementById:()=>canvas},{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});
const make=compileOnlineEngine(source),dt=1/60;
function options(){const roster=Array.from({length:22},(_,i)=>({id:'V465'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:80,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80},ovr:81,height:182,skills:4}));return {home:roster.slice(0,11),away:roster.slice(11),formation:'4-3-3',awayFormation:'4-3-3',minutes:2,difficulty:3};}
function create(online){const g=online?make(options(),{}):new win.LegacyMatch(canvas,options(),{});g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.lastTouchPlayer=9;g.lastTouchTeam=0;
 for(let i=0;i<22;i++)Object.assign(g.players[i],{x:i<11?-48:48,z:30+i%11*.4,vx:0,vz:0});return g;}
function ball(g,props){Object.assign(g.ball,{x:0,y:.23,z:0,vx:0,vy:0,vz:0,spin:0,owner:null,from:9,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1,...props});}
function pace(online,withBall){return [60,70,80,90,99].map(pac=>{const q=create(online);q.active=9;const p=q.players[9];p.info.stats.PAC=pac;Object.assign(p,{x:0,z:0,vx:0,vz:0,stamina:1,face:Math.PI/2});q.stick={x:1,z:0};q.sprint=true;if(withBall)ball(q,{owner:9,x:.61});let t=0;for(let n=0;n<600&&p.x<20;n++){q.updateUser(dt);q.movePlayers(dt);if(withBall){q.moveBall(dt);q.checkPossession(dt);}t+=dt;}return {pac,seconds:+t.toFixed(3),speed:+p.vx.toFixed(3)};});}
let seed=12345678;function rng(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;}
function shotSample(online){const g=create(online);g.active=9;const out=[];for(const sho of [65,90])for(const d of [10,25,40,52]){seed=12345678;let on=0,wide=0,high=0,other=0;for(let n=0;n<180;n++){const p=g.players[9];p.info.stats.SHO=sho;Object.assign(p,{x:60-d,z:0,face:Math.PI/2,vx:0,vz:0});g.lastShotData=null;g.lastTouchPlayer=9;g.lastTouchTeam=0;g.goalFlow=null;g.restart=null;g.pendingShot=null;ball(g,{x:p.x+.61,owner:9});g.shotAimZ=0;g.releaseShot(9,.65,'normal');for(let j=0;j<600&&g.ball.x<60&&g.ball.vx>.3;j++)g.moveBall(dt);if(g.ball.x>=60){if(Math.abs(g.ball.z)>=3.66)wide++;else if(g.ball.y>=2.44)high++;else on++;}else other++;}out.push({sho,d,on,wide,high,other});}return out;}
for(const online of [false,true]){
 const g=create(online),p=g.players[9];g.active=9;Object.assign(p,{x:0,z:0,face:Math.PI/2});
 ball(g,{x:2.86,z:0});assert(!g.startSlide(p));assert(!p.slide);ball(g,{x:2.84,z:0});assert(g.startSlide(p));p.slide=null;p.slideCooldown=0;ball(g,{x:.5,owner:9});assert(!g.startSlide(p));ball(g,{x:2,owner:20});assert(g.startSlide(p));p.slide=null;p.slideCooldown=0;
 for(const i of online?[0,11]:[0]){const k=g.players[i];ball(g,{owner:i,x:k.x,z:k.z});g.keeperHold=0;for(let n=0;n<240;n++)g.keeperRelease(dt);assert.equal(g.ball.owner,i);assert.equal(online?g.controllers[k.team].active:g.active,i);k.v41Sprint=true;k.vx=7;k.vz=0;g.ball.lock=0;g.moveBall(dt);assert.equal(g.ball.owner,i,'human keeper cannot sprint-touch a held ball away');}
 if(!online){ball(g,{owner:11,x:g.players[11].x,z:g.players[11].z});g.keeperHold=0;for(let n=0;n<90;n++)g.keeperRelease(dt);assert.equal(g.ball.owner,null,'AI distribution remains');}
 for(const withBall of [false,true]){const m=pace(online,withBall);assert(m.every((p,i)=>i===0||p.seconds<m[i-1].seconds));console.log('V46.5 pace',JSON.stringify({online,withBall,measurements:m}));}
 const f=create(online);ball(f,{from:9,passFromTeam:0});f.receiveBall(8);assert.equal(f.playerMetrics[9].completedPasses,1);ball(f,{from:9,passFromTeam:0});f.receiveBall(20);assert.equal(f.v465MatchStats.interceptions[1],1);f.clearBallForTackle(f.players[9],1,0);assert.equal(f.v465MatchStats.tackles[0],1);f.beginRestart('corner',0,59,38);assert.equal(f.v465MatchStats.corners[0],1);
}
const originalRandom=Math.random;let samples;try{Math.random=rng;const a=shotSample(false),b=shotSample(true);assert.deepEqual(a,b);for(const sho of [65,90]){const v=a.filter(x=>x.sho===sho);assert(v[0].on>v.at(-1).on);assert(v[1].on>=v.at(-1).on);}assert(a.some(x=>x.wide>0));assert(a.some(x=>x.high>0));samples=a;}finally{Math.random=originalRandom;}
console.log('V46.5 open-play shot paths (no keeper, 180 per distance/rating)',JSON.stringify(samples));
for(const ready of [true,false]){
 const m=new AuthorityMatch(make,options()),g=m.game;g.onHalf=true;g.paused=true;const snapshot=()=>JSON.stringify({time:g.seconds,ball:g.ball,players:g.players.map(p=>[p.x,p.z])});
 const before=snapshot();m.tick(1000);assert.equal(m.snapshot().halfStatus.remainingMs,30000);assert.equal(m.input(0,{type:'move',x:1,z:0,sprint:true}),false);assert(m.readyHalf(0));m.tick(30999);assert.equal(snapshot(),before);assert(g.onHalf);if(ready){m.readyHalf(1);m.tick(30999);}else m.tick(31000);assert.equal(g.half,2);assert.equal(g.restart.team,1);assert(!g.onHalf);assert.equal(m.snapshot().halfStatus,null);
}
console.log('V46.5 shared slide/keeper/pace, observed facts, shot parity and ready/timeout pause passed');

for(const online of [false,true]){
 const g=create(online);for(let n=0;n<36;n++){g.seconds=n*.05;g.ball.x=n*.1;g.captureReplayFrame(.05,true);}
 const shot={when:1,team:0,player:9,distance:23,speedKmh:86};
 for(const kind of ['save','post','bar','chance']){g.v465RecordHighlight(kind,0,9,shot);assert.equal(g.highlights.at(-1).kind,kind);assert(g.highlights.at(-1).frames.length>=3);}
 const count=g.highlights.length;g.v465RecordHighlight('chance',0,9,shot);assert.equal(g.highlights.length,count);
 const m=new AuthorityMatch(make,options());m.game.highlights=g.highlights;const p=m.matchPresentation();assert.equal(p.highlights.length,count);assert(p.highlights.every(h=>h.frames.length<=24&&h.frames.every(f=>f.p.length===22&&f.b.length===4)));assert(Buffer.byteLength(JSON.stringify(p))<600000);
 const prior=structuredClone(p);m.regulationPresentation=p;m.game.shots[0]+=9;assert.deepEqual(m.matchPresentation(),prior);
}
console.log('V46.5 actual recorded highlight events, bounded final replay transport and shootout separation passed');

for(const online of [false,true]){
 const g=create(online),k=g.players[11];Object.assign(k,{x:58,z:0,vx:0,vz:0,diveTimer:0,v465JumpY:0,v465JumpElapsed:null});
 ball(g,{x:54,y:1.75,z:0,vx:15,vy:2.2,shotPhysics:{variant:'chip'},from:9});
 g.resolveKeepers(dt);assert.equal(k.v465JumpElapsed,0,'reachable central chip triggers jump');for(let i=0;i<14;i++)g.resolveKeepers(dt);assert(k.v465JumpY>.3&&k.v465JumpY<=.48);
 const probe={x:k.x,y:2.15,z:k.z,vx:0,vy:0,vz:0};assert(g.v41KeeperContact(k,probe,dt),'translated body physically contacts reachable chip');k.v465JumpY=0;assert(!g.v41KeeperContact(k,probe,dt),'same standing body cannot make high contact');g.startKickoff(1);assert.equal(k.v465JumpY,0);assert.equal(k.v465JumpElapsed,null);
}
console.log('V46.5 body jump geometry translated, not enlarged; reachable chip and reset checks passed');

for(const online of [false,true]){
 const g=create(online);g.half=2;g.seconds=g.halfSeconds*89.8/45;g.score=[2,1];g.highlights=[{team:0,scorer:9,frames:[{},{},{}]}];g.v440ConfirmedGoal(0,9,15);
 assert.equal(g.goalFlow.phase,'limbs');assert.equal(g.highlights[0].limbs.phase,'limbs');assert.deepEqual(g.highlights[0].limbs.score,[2,1]);assert.equal(g.highlights[0].limbs.duration,10);
}
console.log('V46.5 actual late-goal Absolute Limbs metadata recorded');
