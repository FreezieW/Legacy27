import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileOnlineEngine} from '../server/v40/authority.mjs';
import {compileReplayEngine} from '../server/v42/replay.mjs';
import {snapshotFor} from '../server/v40/gateway.mjs';
import {seededRandom} from '../server/v42/trace.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),dt=1/60;
const makeReplay=compileReplayEngine(source,'46.6.5'),makeOnline=compileOnlineEngine(source,'46.6.5'),previous=compileReplayEngine(source,'46.6.2');
assert(gameplayV41Html(repairMatchStart(source),'46.6.5').includes('v4665PlanRuns'));
const opts=()=>{const r=Array.from({length:22},(_,i)=>({id:'V4665'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ST',stats:{PAC:85,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80,HAN:80},ovr:81,height:182,skills:4}));return {home:r.slice(0,11),away:r.slice(11),quality:'medium',formation:'4-3-3',awayFormation:'4-3-3',minutes:2,difficulty:3};};
function setup(on=false,seed=10){if(on)Math.random=seededRandom(seed);const g=on?makeOnline(opts()):makeReplay(opts(),seed);g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.seconds=20;return g;}
function ball(g,props){Object.assign(g.ball,{x:0,y:.23,z:0,vx:0,vy:0,vz:0,spin:0,owner:null,from:9,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1,...props});}
function tackling(on){const g=setup(on),c=g.players[9],d=g.players[12];Object.assign(c,{x:0,z:0,face:Math.PI/2,vx:4,vz:0});ball(g,{owner:9,x:.65,z:0});Object.assign(d,{x:-.55,z:0,face:Math.PI/2,vx:4,vz:0});assert.equal(g.v4665TackleReach(d,c,g.ball),0);assert.equal(g.v4665TackleReach(d,c,g.ball,true),0);Object.assign(d,{x:.65,z:1,face:Math.PI,vx:0,vz:0});assert(g.v4665TackleReach(d,c,g.ball)>.5);Object.assign(d,{x:1.55,z:0,face:-Math.PI/2});assert(g.v4665TackleReach(d,c,g.ball)>.5);ball(g,{x:2.4,z:0});Object.assign(d,{x:1.55,z:0,face:Math.PI/2});assert(!g.v4665Shielded(d,c,g.ball));}
function runFixture(on,team){const g=setup(on),side=team===0?1:-1,offset=team*11,opp=(1-team)*11;for(const p of g.players)Object.assign(p,{x:p.team===team?10*side:35*side,z:28+p.index*.2,vx:0,vz:0,stamina:1,stumbleTimer:0});
 const carrier=g.players[offset+7],r=g.players[offset+9];Object.assign(carrier,{x:20*side,z:0,face:side*Math.PI/2,aiTimer:1000});Object.assign(r,{x:31*side,z:0,homeX:31*side,homeZ:0});
 for(const [i,z] of [[1,-13],[2,0],[3,13],[4,24]])Object.assign(g.players[opp+i],{x:35*side,z});Object.assign(g.players[opp],{x:58*side,z:0});
 if(on){g.controllers[team].active=offset+7;g.controllers[1-team].active=opp+8;}else g.active=team===0?offset+7:0;
 ball(g,{owner:offset+7,from:offset+7,x:20.61*side,z:0});
 g.v4665PlanRuns(g.ball,team);assert(r.v4665Run,'central striker needs a route');const first={...r.v4665Run};assert(Math.abs(first.z)>2,'must not run directly into defender');assert(first.endX>35);
 const targets=g.players.filter(p=>p.team===team&&p.v4665Run).map(p=>p.v4665Run.z);assert(targets.length<=2);if(targets.length===2)assert(Math.abs(targets[0]-targets[1])>=5.5);
 let crossed=false,returned=false,minGap=Infinity,maxX=r.x*side;
 for(let i=0;i<420;i++){g.seconds+=dt;g.updateAI(dt);g.v4651IntegratePlayer(r,dt);maxX=Math.max(maxX,r.x*side);minGap=Math.min(minGap,Math.hypot(r.x-35*side,r.z));if(r.x*side>35.12)crossed=true;if(crossed&&r.x*side<34){returned=true;break;}}
 console.log('V4665 actual route',JSON.stringify({on,team,first,maxX,minGap,crossed,returned,owner:g.ball.owner,final:r.v4665Run}));assert(crossed,'actual integration must cross defensive line');assert(returned,'must return without pass');assert(minGap>.8,'must not run through central defender');return {team,on,entry:first.z,maxX,minGap};
}
function kick(d,seed,i){const g=setup(false,seed);for(const p of g.players)if(p.index!==0){p.x=-35;p.z=25;}g.beginRestart('freekick',0,60-d,0);g.restart.elapsed=1;g.restart.aimZ=i%2?.75:-.75;g.restart.aimY=.2+(i%3)*.25;g.takeRestart(false,.55+(i%4)*.12,true,i%3===0?'down':'');const b=g.ball;assert.equal(b.shotPhysics.v4665Kind,'freekick');assert.equal(b.shotPhysics.assist,0);for(let t=0;t<420;t++){g.seconds+=dt;g.updateAI(dt);g.movePlayers(dt);g.moveBall(dt);g.resolveWallBlock(dt);g.resolveKeepers(dt);if(b.x>=60&&Math.abs(b.z)<3.66&&b.y<2.44)return 'goals';if(g.saves[1]||b.owner===11)return 'saves';if(g.restart||b.x>61||Math.abs(b.z)>40)break;}return 'other';}
function penalty(on,seed,choice,aim,power,height){const g=setup(on,seed);g.beginRestart('penalty',0,49,0);g.restart.elapsed=1;g.restart.aimZ=aim;g.restart.aimY=height;if(on)g.controllers[1].stick.z=choice;g.takeRestart(false,power,true,'');assert.equal(g.ball.shotPhysics.assist,0);assert.equal(g.ball.shotPhysics.v4665Kind,'penalty');if(on)assert.equal(g.v4665PenaltyDecision.choice,choice);return {target:g.ball.shotPhysics.targetZ,height:g.ball.shotPhysics.desiredY,choice:g.v4665PenaltyDecision.choice};}
function penaltyResults(){const out={correct:{goals:0,saves:0,other:0},wrong:{goals:0,saves:0,other:0}};for(let i=0;i<36;i++){const g=setup(false,i+1);for(const p of g.players)if(p.index!==0){p.x=-35;p.z=25;}g.beginRestart('penalty',0,49,0);g.restart.elapsed=1;g.restart.aimZ=.85;g.restart.aimY=.35;g.takeRestart(false,.64,true,'');const b=g.ball,side=g.v4665PenaltyDecision.choice===1?'correct':'wrong';let result='other';for(let t=0;t<180;t++){g.seconds+=dt;g.updateAI(dt);g.movePlayers(dt);g.moveBall(dt);g.resolveWallBlock(dt);g.resolveKeepers(dt);if(b.x>=60&&Math.abs(b.z)<3.66&&b.y<2.44){result='goals';break;}if(g.saves[1]||b.owner===11){result='saves';break;}if(g.restart||b.x>61||Math.abs(b.z)>40)break;}out[side][result]++;}assert(out.correct.saves>0,'keeper must have a physical save opportunity');assert(out.correct.goals>0,'correct direction cannot guarantee a save');assert(out.wrong.goals>0);assert(out.correct.saves>out.wrong.saves);return out;}
const random=Math.random;try{
 const before=previous(opts(),1),after=setup();for(const k of ['v4651IntegratePlayer','v4651PredictPlayer','movePlayers','v41KeeperContact','kickPass','v41Loft','continueHalf','checkGoalAndOut','v4662Plan'])assert.equal(after[k].toString(),before[k].toString(),k+' regression');
 for(const on of [false,true]){tackling(on);console.log('V4665 runs',JSON.stringify(runFixture(on,0)),JSON.stringify(runFixture(on,1)));}
 const outcomes={};for(const d of [18,22,28,35,45,60,70]){const n={goals:0,saves:0,other:0};for(let i=0;i<36;i++)n[kick(d,i+1,i)]++;outcomes[d]=n;}assert(outcomes[18].goals>0);assert(outcomes[22].goals>0);assert(outcomes[60].goals<=2);assert(outcomes[70].goals===0);console.log('V4665 freekicks',JSON.stringify(outcomes));
 for(const on of [false,true]){const low=penalty(on,12,1,.65,.62,-.6),high=penalty(on,12,1,.65,.62,.75);assert(high.height>low.height);assert(low.target>0);}
 const l=penalty(true,12,-1,.65,.62,.4),r=penalty(true,12,1,.65,.62,.4);assert.equal(l.target,r.target);assert.equal(l.height,r.height);assert.notEqual(l.choice,r.choice);
 const s={restart:{type:'penalty',team:0,aimZ:.7,aimY:.4,keeperChoice:-1}};assert.equal(snapshotFor(s,1).restart.aimZ,undefined);assert.equal(snapshotFor(s,1).restart.aimY,undefined);assert.equal(snapshotFor(s,0).restart.keeperChoice,undefined);assert.equal(s.restart.keeperChoice,-1);
 console.log('V4665 penalty outcomes',JSON.stringify(penaltyResults()));
 console.log('V4665 focused checks passed');
}finally{Math.random=random;}
