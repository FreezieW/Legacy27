import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decorateV40,decorateParity} from '../server/v40/presentation.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {compileOnlineEngine,AuthorityMatch} from '../server/v40/authority.mjs';
import {validateInput} from '../server/v40/match-registry.mjs';
import '../server/v40/parity.js';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),offline=gameplayV41Html(repairMatchStart(source)),online=gameplayV41Html(decorateParity(decorateV40(repairMatchStart(source))));
const P=globalThis.LegacyParity;
const originalCode=(start,end)=>{let i=offline.indexOf(start),j=offline.indexOf(end,i);assert(i>=0&&j>i);return offline.slice(i,j);};
for(const [start,end] of [
 ['function setDefenceButtons(','const joystick='],
 ['function updateJoy(','function resetJoy('],
 ['function beginCharge(','const actionGrid='],
 ["actionGrid.addEventListener('pointermove'",'window.addEventListener(\'pagehide\''],
 ["window.addEventListener('keydown',e=>{\n  if(packSequence","window.addEventListener('blur'"]
])assert(online.includes(originalCode(start,end)),'unchanged original input handler '+start);
const markup=originalCode('id="match-root"','</div>\n</div>\n\n\n\n<script>');
assert(online.includes(markup),'original HUD and controls markup byte-for-byte');
assert(!readFileSync(new URL('../server/v40/client.js',import.meta.url),'utf8').includes('function matchMarkup('));
assert(online.includes('/v40/parity.js')&&!offline.includes('/v40/parity.js'));
// Execute the actual original button-label and touch/swipe functions with minimal DOM fixtures.
const buttons=Array.from({length:4},()=>({dataset:{},innerHTML:''}));
new Function('byId',originalCode('function setDefenceButtons(','const joystick=')+'\nsetDefenceButtons(true);')(()=>({children:buttons}));
assert.deepEqual(buttons.map(b=>b.dataset.action),['switch','second','slide','tackle']);
assert.deepEqual(buttons.map(b=>b.innerHTML),['SWITCH','2ND<br>DEFENDER','GRÄTSCHE','SPRINT<br>& TACKLE']);
new Function('byId',originalCode('function setDefenceButtons(','const joystick=')+'\nsetDefenceButtons(false);')(()=>({children:buttons}));
assert.deepEqual(buttons.map(b=>b.dataset.action),['pass','through','shoot','sprint']);
const actions=[],g={paused:false,sprint:true,secondDefender:true,action:(...a)=>actions.push(a)};
const originalEnd=originalCode('function endAction(','\nfor(let type');
for(const [a,dx,dy,want] of [['shoot',-50,0,'left'],['shoot',0,-50,'up'],['shoot',0,50,'down'],['shoot',50,0,'right'],['pass',0,-50,'up'],['through',0,-50,'up'],['sprint',50,0,'right']]){
 const btn={classList:{remove(){}},dataset:{}},map=new Map([[1,{a,btn,x:0,y:0,t:0}]]);
 new Function('game','pointerActions','currentShoot','endCharge','performance','clamp','e',originalEnd+'\nendAction(e);')(g,map,null,()=>{},{now:()=>550},(x,a,b)=>Math.max(a,Math.min(b,x)),{pointerId:1,clientX:dx,clientY:dy,type:'pointerup'});
 assert.equal(actions.at(-1)[2],want);
}
const roster=Array.from({length:22},(_,i)=>({id:'parity-'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75},ovr:75,skills:4}));
const opts={home:roster.slice(0,11),away:roster.slice(11),formation:'4-3-3',awayFormation:'4-3-3',minutes:2,difficulty:3};
const m=new AuthorityMatch(compileOnlineEngine(source),opts),game=m.game;
const input=validateInput({type:'controls',x:1.55,z:0,keys:0,sprint:false,second:false,charge:.7});assert.equal(input.x,1.55);
m.input(0,input);assert.equal(game.controllers[0].stick.x,1.55);assert.equal(game.controllers[0].shotCharging,.7);
const move=P.controls({stick:{x:1.5,z:-.4},keys:{KeyA:true,KeyW:true},sprint:true,secondDefender:true,shotCharging:.6},1);
assert.deepEqual(move,{type:'controls',x:-1.5,z:.4,keys:10,sprint:true,second:true,charge:.6});
m.input(1,move);assert(game.controllers[1].keys.ArrowRight&&game.controllers[1].keys.ArrowDown&&game.controllers[1].secondDefender);
m.input(0,{type:'action',action:'pass',power:.5});assert(game.restart&&game.v440Intro);for(let n=0;n<156;n++)m.tick();assert(!game.v440Intro&&game.seconds===0);m.input(0,{type:'action',action:'pass',power:.5});assert(!game.restart);
m.input(0,{type:'action',action:'second',power:.5});assert(game.controllers[0].secondDefender);
const snap=m.snapshot(),v=P.project(snap,1);assert.equal(v.players[0].x,-snap.players[11].x);assert.equal(v.active,snap.active[1]-11);assert.deepEqual(v.score,[snap.score[1],snap.score[0]]);
assert.equal(v.ball.owner,snap.ball.owner===null?null:(snap.ball.owner+11)%22);
assert.equal(v.cameraX,-snap.cameraX);
const first=m.snapshot(),second=m.snapshot();assert.deepEqual(first.events,second.events);assert(first.seq<second.seq);
const block=offline.indexOf('/* LEGACY 27 — self-contained WebGL'),end=offline.indexOf('</script>',block);
const ctx={},doc={getElementById:()=>({getContext:()=>ctx})},canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?ctx:null},win={devicePixelRatio:1};
new Function('window','document','GameData','performance','requestAnimationFrame','console',offline.slice(block,end))(win,doc,{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});
const ref=new win.LegacyMatch(canvas,opts,{}),onlineGame=compileOnlineEngine(source)(opts,{});
const same=(a,b,label)=>assert.deepEqual(a,b,label);
for(const [x,z,sprint] of [[.25,.1,false],[1.5,.4,true],[-.8,.4,false]]){
 ref.stick={x,z};ref.sprint=sprint;onlineGame.controllers[0].stick={x,z};onlineGame.controllers[0].sprint=sprint;
 ref.updateUser(1/60);onlineGame.withTeam(0,()=>onlineGame.updateUser(1/60));
 same([onlineGame.players[9].vx,onlineGame.players[9].vz,onlineGame.players[9].stamina],[ref.players[9].vx,ref.players[9].vz,ref.players[9].stamina],'movement parity');
}
const withRandom=fn=>{const old=Math.random;Math.random=()=>.43;try{return fn();}finally{Math.random=old;}};
for(const [act,swipe] of [['pass',''],['pass','up'],['through',''],['through','up'],['shoot',''],['shoot','left'],['shoot','up'],['shoot','down'],['shoot','right'],['skill','right']]){
 const a=new win.LegacyMatch(canvas,opts,{}),b=compileOnlineEngine(source)(opts,{});
 for(const q of [a,b]){q.restart=null;q.ball.owner=9;q.ball.x=q.players[9].x;q.ball.z=q.players[9].z;q.active=9;q.stick={x:.8,z:.5};}
 withRandom(()=>a.action(act,.62,swipe));withRandom(()=>b.withTeam(0,()=>b.action(act,.62,swipe)));
 same([b.ball.owner,b.ball.vx,b.ball.vy,b.ball.vz,b.ball.spin,b.pendingShot?.variant,b.players[9].skill?.kind],[a.ball.owner,a.ball.vx,a.ball.vy,a.ball.vz,a.ball.spin,a.pendingShot?.variant,a.players[9].skill?.kind],act+' '+swipe);
}
console.log('V40.1 original HUD/handlers, swipe actions, movement and shot/pass/skill parity, controls, perspective and event sequence passed (headless)');

// Execute the actual network view against an original MatchGame with tiny DOM fixtures.
// This checks the adapter interface and callback ordering, not real browser rendering.
const nodes=new Map();
class Element{
 constructor(){this.textContent='';this.title='';this.style={};this.children=[];this.classes=new Set();this.classList={add:(...a)=>a.forEach(x=>this.classes.add(x)),remove:(...a)=>a.forEach(x=>this.classes.delete(x)),toggle:(x,v)=>v?this.classes.add(x):this.classes.delete(x)};}
 appendChild(el){this.children.push(el);return el;}replaceChildren(){this.children=[];}remove(){this.removed=true;}
 querySelector(sel){return node(sel);}
}
const node=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
const priorDoc=globalThis.document;globalThis.document={getElementById:node,createElement:()=>new Element()};
try{
 const seen=[],sent=[],view=new win.LegacyMatch(canvas,opts,{onUpdate:d=>seen.push(['hud',d.possessing,d.score]),onGoal:(...args)=>seen.push(['goal',...args]),onKick:k=>seen.push(['kick',k]),onRestart:(...args)=>seen.push(['restart',...args]),onHalf:()=>seen.push(['half']),onReplayProgress:()=>{}});
 const ui={reset(){view.keys={};view.stick={x:0,z:0};view.secondDefender=false;view.sprint=false;},showGoalLowerThird:()=>seen.push(['lower']),showGoalCelebration:()=>seen.push(['celebrate']),showGoalReplay:()=>seen.push(['replay']),endGoalCelebration(){},endGoalReplay(){},stopLineupIntro(){},returnMenu(){}};
 const replica=P.createReplica(view,{side:1,names:['Home','Away'],mode:'rivals',waiting:false},p=>sent.push(p),ui);
 const a={...m.snapshot(),waiting:false};replica.apply(a);
 assert.equal(view.active,a.active[1]-11);assert.deepEqual(view.score,[a.score[1],a.score[0]]);
 assert.equal(view.players[0].x,-a.players[11].x);
 view.keys={KeyA:true};view.stick={x:1.5,z:.1};view.action('shoot',.8,'down');
 assert.deepEqual(sent.at(-1),{type:'action',action:'shoot',power:.8,swipe:'down'});assert.equal(sent.at(-2).type,'controls');assert.equal(sent.at(-2).keys,2);
 const gEvent={id:1000,kind:'goal',team:1,score:[0,1],scorer:20,metres:12};
 const goal={...a,seq:a.seq+1,score:[0,1],goalFlow:{phase:'free',team:1,scorer:20,metres:12,elapsed:0},events:[gEvent]};
 replica.apply(goal);replica.apply({...goal,seq:goal.seq+1});
 assert.equal(seen.filter(e=>e[0]==='goal').length,1);assert.deepEqual(view.score,[1,0]);
 replica.apply({...goal,seq:goal.seq+2,goalFlow:{...goal.goalFlow,phase:'celebrate'}});
 replica.apply({...goal,seq:goal.seq+3,goalFlow:{...goal.goalFlow,phase:'replay'},replay:{team:1,scorer:20,metres:12,duration:4,speedKmh:85,simChance:34,variant:'normal'}});
 assert.equal(seen.filter(e=>e[0]==='celebrate').length,1);assert.equal(seen.filter(e=>e[0]==='replay').length,1);
 view.skipGoalReplay();assert.equal(sent.at(-1).type,'skipReplay');
 replica.connection(false);assert(view.paused);replica.connection(true);replica.dispose();
 assert(!node('match-root').classes.has('match-menu-open'));
 const hud=[],local=new win.LegacyMatch(canvas,opts,{onUpdate:d=>hud.push(d.possessing)}),rendered=[];
 local.render=()=>rendered.push({active:local.active,charge:local.shotCharging,skill:local.players[local.active].skill?.kind,x:local.players[local.active].x,cameraX:local.cameraX,poseElapsed:local.players[local.active].v41Pose?.elapsed,slide:local.players[local.active].slide?.elapsed,tackle:local.players[local.active].standTackle?.elapsed,skillTime:local.players[local.active].skill?.time,dive:local.players[0].diveTimer});
 const actions=[];
 const predicted=P.createReplica(local,{id:'pose-test',side:0,names:['Home','Away'],mode:'rivals'},message=>{actions.push(message);return true;},ui);
 const snapshot={...m.snapshot(),waiting:false,restart:null,stadium:null,onHalf:false,paused:false,goalFlow:null,offside:null};
 snapshot.ball={...snapshot.ball,owner:snapshot.active[0]};
 predicted.apply(snapshot);
 const active=local.active;
 local.shotCharging=0;
 local.action('shoot',.8,'down');local.render();
 assert.equal(rendered.at(-1).charge,.8);assert.equal(local.shotCharging,0);
 local.action('switch');local.render();assert.notEqual(rendered.at(-1).active,active);assert.equal(local.active,active);
 local.players[active].skillCooldown=0;
 local.action('skill',.5,'left');local.render();
 assert(rendered.at(-1).skill);assert(!local.players[active].skill);
 const ack=actions.at(-1).inputSeq;
 predicted.apply({...snapshot,seq:snapshot.seq+1,inputAck:[ack,0]});
 local.render();assert(!rendered.at(-1).skill);
 assert.equal(actions.filter(m=>m.type==='action').length,3);
 // One delayed acknowledgement: observe the original rendered selection and canonical ownership independently.
 const activeBefore=local.active;
 const offline=new win.LegacyMatch(canvas,opts,{});
 offline.active=activeBefore;offline.paused=false;offline.restart=null;
 offline.players[activeBefore].vx=0;offline.stick={x:1,z:0};
 const offlineX=offline.players[activeBefore].x;
 offline.updateUser(1/60);offline.movePlayers(1/60);
 assert.notEqual(offline.players[activeBefore].x,offlineX);

 local.players.forEach((p,i)=>{p.x=i*2-25;p.z=0;p.vx=0;p.vz=0;});
 snapshot.players=local.players.map(p=>({...p}));
 snapshot.ball={...snapshot.ball,owner:11,x:-10,z:0};
 let time=10000;
 Object.defineProperty(performance,'now',{configurable:true,value:()=>time});
 try{
  predicted.apply({...snapshot,seq:snapshot.seq+2});
  assert.equal(hud.at(-1),false,'defensive HUD on the possession snapshot');
  local.render();local.stick={x:1,z:0};
  local.action('switch');const seq=actions.at(-1).inputSeq;
  const samples=[];
  for(const ms of [0,17,34,80,150,190]){
   time=10000+ms;local.render();samples.push({ms,visual:rendered.at(-1).active,canonical:local.active,x:rendered.at(-1).x});
  }
  const next=samples[0].visual,indices=[...snapshot.active];indices[0]=next;
  assert.notEqual(samples[1].x,samples[0].x,'rendered selected player must move on first frame');
  assert.equal(local.players[next].x,samples[0].x,'canonical position unchanged');
  time=10200;predicted.apply({...snapshot,active:indices,seq:snapshot.seq+3,inputAck:[seq,0]});local.render();
  time=10250;
  predicted.apply({...snapshot,active:indices,ball:{...snapshot.ball,owner:next},seq:snapshot.seq+4});
  assert.equal(hud.at(-1),true,'offensive HUD on the possession snapshot');
  const players=snapshot.players.map((p,i)=>i===next?{...p,x:p.x+5,v41Pose:{kind:'header',elapsed:.12,duration:.6}}:p);
  const correction={...snapshot,active:indices,players,cameraX:10,cameraZ:0,seq:snapshot.seq+5};
  time=10300;predicted.apply(correction);local.render();
  const firstPose=rendered.at(-1).poseElapsed;
  time=10350;predicted.apply({...correction,seq:correction.seq+1,players:players.map((p,i)=>i===next?{...p,v41Pose:{...p.v41Pose,elapsed:.17}}:p)});local.render();
  const cameraBeforeStale=rendered.at(-1).cameraX;
  predicted.apply(correction);local.render();
  assert.equal(firstPose,.12);assert.equal(rendered.at(-1).poseElapsed,.17);
  assert.equal(rendered.at(-1).cameraX,cameraBeforeStale);
  console.log('corrected player and animation',JSON.stringify({correctionMetres:5,cameraX:cameraBeforeStale,poseElapsed:[firstPose,rendered.at(-1).poseElapsed]}));
  time=10400;
  local.action('switch');const rejectedSequence=actions.at(-1).inputSeq;
  time=10460;
  predicted.apply({...correction,seq:correction.seq+2,inputAck:[rejectedSequence,0]});
  local.render();assert.equal(rendered.at(-1).active,next,'authoritative selection wins if prediction disagrees');
  const motion=globalThis.LegacyParity.createMotion(local,{},null,true);
  const projected=globalThis.LegacyParity.project({...correction,tick:0},0);
  const cases=[{player:2,ball:0},{player:-5,ball:0},{player:0,ball:1.5}];
  const camera=[];
  for(const entry of cases){
   motion.clear();
   const old={...projected,cameraX:0,cameraZ:0};
   const newPacket={...old,cameraX:entry.ball,tick:3,players:old.players.map((p,i)=>i===next?{...p,x:p.x+entry.player}:p)};
   motion.ingest(old,newPacket,0);
   const frames=[0,17,34,50,67].map(now=>motion.sample(now).cameraX);
   if(!entry.ball)assert(frames.every(x=>x===0),'player correction is independent of camera');
   else assert(frames.every((x,i)=>!i||x>=frames[i-1])&&frames.at(-1)===entry.ball,'camera follows confirmed target progressively');
   camera.push({entry,frames});
  }
  const actionStates=(progress,remaining)=>players.map((p,i)=>i===next?{...p,slide:{elapsed:progress},standTackle:{elapsed:progress},skill:{time:progress}}:i===0?{...p,diveTimer:remaining}:p);
  const animation={...correction,seq:correction.seq+3,players:actionStates(.1,.55)};
  time=10500;predicted.apply(animation);local.render();
  time=10550;predicted.apply({...animation,seq:animation.seq+1,players:actionStates(.15,.5)});local.render();
  time=10600;predicted.apply(animation);local.render();
  const phases=rendered.at(-1);
  assert.deepEqual([phases.slide,phases.tackle,phases.skillTime,phases.dive],[.15,.15,.15,.5]);
  console.log('camera and animation corrections',JSON.stringify({camera,phases}));
  console.log('switch trace',JSON.stringify({activeBefore,samples,confirmed:local.active}));
 }finally{delete performance.now;}
 predicted.dispose();
}finally{globalThis.document=priorDoc;}
console.log('V40.1 original MatchGame replica UI lifecycle, event deduplication and network action forwarding passed (DOM fixtures)');

const mainScript=[...online.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).find(x=>x.includes('function startMatch(mode,forcedClub=null,online=null)'));assert(mainScript);new Function(mainScript);console.log('V40.1 decorated original inline main script syntax passed');
