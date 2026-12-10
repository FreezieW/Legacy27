// Headless verification with the exact archived V41 offline simulation, not an alternative gameplay engine.
import {createHash} from 'node:crypto';
import {repairMatchStart} from '../match-start-fix.mjs';
import {patchV41Engine} from '../v41/gameplay.mjs';
import {seededRandom,applyControls,resetControls,assertAction,MAX_TICKS,MAX_EVENTS} from './trace.mjs';
import {observeMatch} from '../v46/stats.mjs';
const BLOCK='/* LEGACY 27 — self-contained WebGL';
const HASH='bd8bef011952cdfc348526d386e64e4a931fefbc6ef48ade444f72706bfdcf4e';
export function compileReplayEngine(original,version='46.5.2'){
 if(createHash('sha256').update(original).digest('hex')!==HASH)throw Error('Original verification failed');
 const html=repairMatchStart(original),start=html.indexOf(BLOCK),end=html.indexOf('</script>',start);
 if(start<0||end<=start)throw Error('Missing original engine');
 let source=patchV41Engine(html.slice(start,end),version);
 if(version==='46.5'){
  // Exact V46.5 pace coefficients. V46.5.1 only factored unchanged
  // position integration and changed these three movement expressions.
  const pairs=[
   ['Math.min(8.65,Math.max(3.70,(3.70+4.65*Math.pow(t,1.42))*(1+.15*(t-35/54))))','Math.min(8.95,Math.max(3.70,(3.70+4.65*Math.pow(t,1.42))*(1+.30*(t-35/54))))'],
   ["2.5+5.8*statUnit(p,'DRI')+3.1*statUnit(p,'PAC')-.9*35/54","2.5+5.8*statUnit(p,'DRI')+4.0*statUnit(p,'PAC')-1.8*35/54"],
   ["2.0+4.2*statUnit(p,'DRI')+2.4*statUnit(p,'PAC')-.7*35/54","2.0+4.2*statUnit(p,'DRI')+3.1*statUnit(p,'PAC')-1.4*35/54"]];
  for(const [a,b] of pairs){if(source.split(a).length!==2)throw Error('Historical replay anchor mismatch');source=source.replace(a,b);}
 }else if(!['46.5.1','46.5.2','46.5.3','46.6.2','46.6.5','47.0','47.2','47.3','48.0','48.2','48.3','48.7','48.8','48.8.1'].includes(version))throw Error('Unsupported replay version');
 const program=new Function('window','document','GameData','performance','requestAnimationFrame','console','Math',source);
 return (opts,seed,callbacks={})=>{
  const ctx={},canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?ctx:null};
  const window={devicePixelRatio:1},document={getElementById:()=>({getContext:()=>ctx})},math=Object.create(Math,{random:{value:seededRandom(seed)}});
  program(window,document,{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}},math);
  return new window.LegacyMatch(canvas,structuredClone(opts),callbacks);
 };
}
export function createTraceVerifier(make,opts,seed,bench=new Map()){
 let count=0;
 let game,result=null,ticks=0,subs=0,halfExtra=0;const used=new Set(),scorers=[];
 game=make(opts,seed,{onFoul:()=>resetControls(game),onHalf:()=>resetControls(game),onEnd:r=>{resetControls(game);result=r;},onGoal:(team,score,scorer)=>{if(team===0&&scorer>=0&&scorer<11)scorers.push(game.players[scorer].info.id);}});
 const seasonObserver=observeMatch(game,opts);game.paused=false;
 function append(events,totalTicks,elapsedMs=Infinity){
  if(!Array.isArray(events)||count+events.length>MAX_EVENTS||!Number.isInteger(totalTicks)||totalTicks<ticks||totalTicks>MAX_TICKS||totalTicks*1000/60>elapsedMs+2000)throw Error('Invalid match trace length or elapsed time');
  for(const e of events){
  if(!Array.isArray(e)||game.ended)throw Error('Invalid post-match trace');
  if(e[0]==='t'){
   if(e.length!==3||!Number.isInteger(e[1])||e[1]<1||ticks+e[1]>totalTicks)throw Error('Invalid tick batch');
   for(let i=0;i<e[1];i++){
    if(game.ended||game.onHalf&&++halfExtra>4)throw Error('Unexpected paused or finished simulation');
    applyControls(game,e[2]);if(!game.onHalf)game.paused=false;game.tick(1/60);ticks++;
   }
  }else if(e[0]==='a'){
   if(e.length!==5||game.onHalf)throw Error('Invalid action phase');assertAction(e[1],e[2],e[3]);applyControls(game,e[4]);game.paused=false;game.action(e[1],e[2],e[3]);
  }else if(e[0]==='h'){
   if(e.length!==1||!game.onHalf||game.half!==1)throw Error('Invalid half transition');game.continueHalf();
  }else if(e[0]==='r'){
   if(e.length!==1||game.goalFlow?.phase!=='replay')throw Error('Invalid replay skip');game.skipGoalReplay();
  }else if(e[0]==='s'){
   const slot=e[1],id=e[2],p=bench.get(id);
   if(e.length!==3||!Number.isInteger(slot)||slot<0||slot>=11||!p||subs>=5||used.has(id)||game.players.slice(0,11).some(x=>x.info.id===id))throw Error('Invalid substitution');
   used.add(id);subs++;game.players[slot].info=structuredClone(p);game.players[slot].stamina=1;if(game.opts.home)game.opts.home[slot]=game.players[slot].info;
  }else throw Error('Unknown trace event');
 }
  if(ticks!==totalTicks)throw Error('Invalid match trace length or elapsed time');count+=events.length;
 }
 return {append,finish(){if(!game.ended||!result)throw Error('Match did not complete');return {result,scorers,ticks,seasonStats:seasonObserver.snapshot()};}};
}
export function verifyTrace(make,opts,seed,trace,bench=new Map(),elapsedMs=Infinity){
 if(!trace||!Array.isArray(trace.events)||trace.events.length>MAX_EVENTS||!Number.isInteger(trace.ticks)||trace.ticks<1||trace.ticks>MAX_TICKS||trace.ticks*1000/60>elapsedMs+2000)throw Error('Invalid match trace length or elapsed time');
 const verifier=createTraceVerifier(make,opts,seed,bench);verifier.append(trace.events,trace.ticks,elapsedMs);return verifier.finish();
}
