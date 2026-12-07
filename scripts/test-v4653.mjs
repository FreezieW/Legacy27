import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {competitiveMatchReward,matchReward} from '../server/v42/economy-config.mjs';
import {offlineQuoteV4653 as offlineQuote,quote,quicksellValue,quality} from '../server/v42/rules.mjs';
import {compileOnlineEngine} from '../server/v40/authority.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {originalCatalog} from '../server/v40/roster.mjs';
const config=JSON.parse(readFileSync(new URL('../server/v42/config.json',import.meta.url),'utf8'));
for(const [online,score,want] of [[false,[1,0],1700],[false,[3,1],1700],[false,[4,0],2000],[false,[5,0],2100],[false,[0,2],600],[false,[1,1],1000],[true,[1,0],1900],[true,[3,1],1900],[true,[4,2],2000],[true,[5,0],2300],[true,[0,2],750],[true,[1,1],1200],[true,[8,1],2100]])assert.equal(competitiveMatchReward(score,online).total,want);
assert.equal(competitiveMatchReward([0,0],true,0,[4,3]).total,1800);
assert.equal(matchReward([3,1],true).total,675);
const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),dt=1/60;
let discountCount=0,minMargin=Infinity;const brackets={};
for(const p of originalCatalog(original).DATA.byId.values()){
 const old=quote(p,config),now=offlineQuote(p,config),pct=quality(p)!=='gold'||p.ovr>=87?0:p.ovr<80?15:p.ovr<83?12:p.ovr<85?10:5;
 const resale=quicksellValue(p,config,{type:p.type||'common',tradeable:true});
 assert.equal(now,pct?Math.max(resale+1,Math.round(old*(100-pct)/100)):old);
 if(pct){assert(now>resale);discountCount++;minMargin=Math.min(minMargin,now-resale);const row=brackets[pct]??={n:0,min:Infinity,max:0};row.n++;row.min=Math.min(row.min,now);row.max=Math.max(row.max,now);}
}
assert(discountCount>0);console.log('V46.5.3 catalog price comparisons',JSON.stringify({discountCount,minMargin,brackets}));
const versions=['46.5.2','46.5.3'];
function offline(v){const html=gameplayV41Html(repairMatchStart(original),v),start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);const canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?{}:null},win={devicePixelRatio:1};new Function('window','document','GameData','performance','requestAnimationFrame','console',html.slice(start,end))(win,{getElementById:()=>canvas},{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});return opts=>new win.LegacyMatch(canvas,opts,{});}
const makers=Object.fromEntries(versions.map(v=>[v,[offline(v),compileOnlineEngine(original,v)]]));
const opts=()=>{const r=Array.from({length:22},(_,i)=>({id:'V4653'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:80,SHO:88,PAS:82,DRI:88,DEF:79,PHY:83,REF:80,HAN:80},ovr:81,height:182,skills:4,weakFoot:4,foot:'right'}));return {home:r.slice(0,11),away:r.slice(11),formation:'4-3-3',awayFormation:'4-3-3',minutes:2,difficulty:3};};
function setup(v,on){const g=makers[v][+on](opts());g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.lastTouchPlayer=9;g.lastTouchTeam=0;for(let i=0;i<22;i++)Object.assign(g.players[i],{x:i<11?-48:48,z:30+i%11*.4,vx:0,vz:0});return g;}
function ball(g,props){Object.assign(g.ball,{x:0,y:.23,z:0,vx:0,vy:0,vz:0,spin:0,owner:null,from:9,lock:0,shotPhysics:null,passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1,...props});}
function pace(v,on,poss,sprint,pac){const g=setup(v,on),p=g.players[9];g.active=9;p.info.stats.PAC=pac;Object.assign(p,{x:0,z:0,vx:0,vz:0,stamina:1,face:Math.PI/2});g.stick={x:1,z:0};g.sprint=sprint;ball(g,poss?{owner:9,x:.61}:{x:-20,z:-20});let max=0,time=null,maxGap=0;for(let i=0;i<280;i++){g.updateUser(dt);g.movePlayers(dt);if(poss){g.moveBall(dt);g.checkPossession(dt);maxGap=Math.max(maxGap,Math.hypot(g.ball.x-p.x,g.ball.z-p.z));}max=Math.max(max,Math.hypot(p.vx,p.vz));if(time===null&&p.x>=15)time=(i+1)*dt;}return {max,time,maxGap};}
for(const poss of [false,true])for(const sprint of [false,true]){
 const pairs=[45,60,80,99].map(pac=>{const a=pace(versions[0],false,poss,sprint,pac),b=pace(versions[1],false,poss,sprint,pac),c=pace(versions[1],true,poss,sprint,pac);assert.equal(b.max,c.max);assert.equal(b.time,c.time);assert(Math.abs(b.maxGap-c.maxGap)<.01,'ball control parity within one centimetre');assert(b.max>a.max*1.14&&b.max<a.max*1.22);assert(b.time!==null&&a.time!==null&&b.time<a.time);if(poss)assert(b.maxGap<=a.maxGap+.01,'ball must remain controllable');return {pac,a,b};});
 assert(pairs.at(-1).b.max-pairs[0].b.max<=.5);assert(Math.abs((pairs.at(-1).b.max-pairs[0].b.max)-(pairs.at(-1).a.max-pairs[0].a.max))<.001);
 console.log('V46.5.3 pace',JSON.stringify({poss,sprint,pairs}));
}
for(const on of [false,true]){const g=setup(versions[1],on),cb=g.players[2];ball(g,{x:25,z:2,owner:20});const high=g.defensiveShape(cb,g.ball);ball(g,{x:-20,z:0,owner:20});g.players[20].vx=-6;const retreat=g.defensiveShape(cb,g.ball);assert(high.x-retreat.x>10);const mid=g.defensiveShape(g.players[7],g.ball);assert(mid.x-retreat.x<18);}
let seed=1234567;const rng=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
function shots(v,on){const rows=[];for(const d of [10,16,20,25,30,35])for(const variant of ['normal','power','finesse','lowDriven','chip'])for(const ref of [60,90]){let saves=0,goals=0,other=0;for(let i=0;i<16;i++){
 seed=1234567+7919*i;const g=setup(v,on),p=g.players[9],k=g.players[11],z=i%2?0:5;g.active=9;Object.assign(p,{x:60-d,z,face:Math.atan2(d,-z),vx:0,vz:0});Object.assign(k,{x:57,z:0,vx:0,vz:0,face:-Math.PI/2,diveTimer:0});k.info.stats.REF=ref;k.info.stats.HAN=ref;ball(g,{owner:9,x:p.x+.61,z});g.shotAimZ=i%4<2?0:2.4;g.releaseShot(9,.66,variant);const b=g.ball;
 for(let j=0;j<240;j++){g.updateAI(dt);g.v4651IntegratePlayer(k,dt);g.moveBall(dt);g.resolveKeepers(dt);if(g.saves[1]){saves++;break;}if(b.x>60){if(Math.abs(b.z)<3.66&&b.y<2.44)goals++;else other++;break;}if(b.owner!==null||b.vx<.1||j===239){other++;break;}if(g.v439Shot)g.v439Shot.elapsed+=dt;}
 }rows.push({d,variant,ref,saves,goals,other});}return rows;}
const random=Math.random;try{Math.random=rng;const old=shots(versions[0],true),now=shots(versions[1],true),off=shots(versions[1],false);const total=(rows,filter)=>rows.filter(filter).reduce((a,r)=>({saves:a.saves+r.saves,goals:a.goals+r.goals,other:a.other+r.other}),{saves:0,goals:0,other:0});const long=r=>r.d>=20&&r.variant!=='chip';console.log('V46.5.3 goalkeeper trials',JSON.stringify({old,now,off}));console.log('V46.5.3 long-range totals',total(old,long),total(now,long),total(off,long));assert(total(now,long).saves>total(old,long).saves,'long-range save count must increase');assert(total(now,long).goals<total(old,long).goals,'long-range goal count must decrease');assert(total(now,r=>long(r)&&r.ref===90).saves>total(now,r=>long(r)&&r.ref===60).saves,'better keepers must save more shots');assert(total(now,r=>r.d>=20&&(r.variant==='power'||r.variant==='finesse')).goals>0,'well-placed shots remain dangerous');assert.deepEqual(now.filter(r=>r.d<=16||r.variant==='chip'),old.filter(r=>r.d<=16||r.variant==='chip'),'near shots/chips unchanged under identical initial conditions');assert.deepEqual(now,off,'shared engine shot and keeper parity in the isolated fixture');}finally{Math.random=random;}
console.log('V46.5.3 economy, shared engine, pace, defence and keeper regression passed');
