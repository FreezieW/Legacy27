// Full scripted 4-minute games with the actual authority simulation. No forced
// restarts, forced contact, fabricated scores or minimum corner count.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileOnlineEngine} from '../server/v40/authority.mjs';
import {seededRandom} from '../server/v42/trace.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),dt=1/60;
const versions=process.argv.includes('--v483')?['48.2','48.3']:process.argv.includes('--v482')?['48.0','48.2']:process.argv.includes('--v48')?['47.3','48.0']:['47.2','47.3'];
const makers=Object.fromEntries(versions.map(v=>[v,compileOnlineEngine(source,v)]));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),side=t=>t===0?1:-1;
function opts(seed){const p=Array.from({length:22},(_,i)=>({id:'V473MATCH'+i,first:'Bot',last:'Player'+i,pos:['TW','RV','IV','IV','LV','ZM','ZM','ZOM','LF','ST','RF'][i%11],stats:{PAC:75+i%11,SHO:74+i%11,PAS:82,DRI:80,DEF:79,PHY:73+i%11,REF:80,HAN:80},ovr:81,height:174+i%11*2,skills:4}));const formation=seed===1?'4-3-3':seed===2?'4-2-4':'4-4-2';return {home:p.slice(0,11),away:p.slice(11),quality:'medium',formation,awayFormation:formation,minutes:4,difficulty:3};}
function run(v,seed){
 Math.random=seededRandom(1700+seed);const corners=[0,0],g=makers[v](opts(seed),{onRestart(type,t){if(type==='corner')corners[t]++;}});
 g.v440Intro=null;g.v440IntroDone=true;g.paused=false;g.seconds=0;g.half=1;g.startKickoff(0);
 let ticks=0,flanks=0,shoots=0,actions=0;
 const last=[-100,-100],a=(t,name,power=.62,swipe='')=>{if(ticks-last[t]<17)return;last[t]=ticks;actions++;if(name==='shoot')shoots++;if(name==='pass'&&swipe==='up')flanks++;g.withTeam(t,()=>g.action(name,power,swipe));};
 const move=(c,x,z,sprint=true)=>{const d=Math.max(1,Math.hypot(x,z));c.stick={x:x/d,z:z/d};c.sprint=sprint;c.keys={};};
 const maxTicks=Math.ceil((g.halfSeconds*2+180)/dt);
 for(;ticks<maxTicks&&!g.ended;ticks++){
  if(g.onHalf){g.continueHalf();g.paused=false;g.v440Intro=null;g.v440IntroDone=true;}
  if(g.goalFlow){if(g.goalFlow.phase==='replay')g.skipGoalReplay();g.tick(dt);continue;}
  if(g.restart){const r=g.restart,c=g.controllers[r.team],s=side(r.team);c.stick={x:0,z:0};c.v47Stick={x:0,z:0,active:false};
   if(r.elapsed>.85){if(r.type==='corner'){c.v47Stick={x:seed%2?.45:-.45,z:.25,active:true};a(r.team,'shoot',.62);}else if(r.type==='penalty'||r.type==='freekick'&&r.x*s>31)a(r.team,'shoot',.62);else a(r.team,'pass',.6);}
   g.tick(dt);continue;}
  for(const t of [0,1]){
   const c=g.controllers[t],s=side(t),b=g.ball,own=b.owner!==null&&g.players[b.owner]?.team===t;
   if(own){const p=g.players[b.owner];c.active=b.owner;
    if(p.index===0){move(c,0,0,false);if(g.keeperHold>.35)a(t,'pass',.65);continue;}
    const depth=60-p.x*s,wide=Math.abs(p.z)>14,preferWing=seed!==1;
    const rival=g.players.filter(q=>q.team!==t&&q.index!==0).sort((a,b)=>dist(p,a)-dist(p,b))[0];
    const targetZ=preferWing&&depth>15?(p.z>=0?1:-1)*21:0;
    move(c,s*1.0,Math.max(-.9,Math.min(.9,(targetZ-p.z)*.10)));
    if(wide&&depth<29&&depth>4&&preferWing)a(t,'pass',.63,'up');
    else if(depth<23&&Math.abs(p.z)<17){c.shotAimZ=seed%2?.65:-.65;a(t,'shoot',.66);}
    else if(rival&&dist(p,rival)<2.1&&depth>19)a(t,'pass',.60,'');
   }else{
    const list=g.players.filter(q=>q.team===t&&q.index!==0).sort((a,b2)=>dist(a,b)-dist(b2,b)),p=list[0];c.active=g.players.indexOf(p);
    move(c,b.x-p.x,b.z-p.z,true);
    if(b.owner!==null&&dist(p,b)<1.9)a(t,'tackle',.55);
    else if(b.v41Flight?.team===t&&b.y>.72&&dist(p,b)<2.0)a(t,'shoot',.58);
   }
  }
  g.tick(dt);
 }
 assert(g.ended,'scripted full match did not finish: '+JSON.stringify({v,seed,ticks,seconds:g.seconds,halfSeconds:g.halfSeconds,half:g.half,restart:g.restart?.type,goal:g.goalFlow?.phase}));
 return {version:v,seed,ticks,score:g.score,corners,shots:g.shots,saves:g.saves,crossActions:flanks,shootActions:shoots,actions};
}
const original=Math.random;try{const results=[];for(const seed of [1,2,3])for(const v of versions){const r=run(v,seed);results.push(r);console.log('V473 scripted complete match',JSON.stringify(r));}console.log('V473 scripted corner comparison',JSON.stringify(results));}finally{Math.random=original;}
