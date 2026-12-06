import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decorateV40,decorateParity} from '../server/v40/presentation.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {compileOnlineEngine,AuthorityMatch} from '../server/v40/authority.mjs';
import {validateInput} from '../server/v40/match-registry.mjs';
import '../server/v40/parity.js';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),offline=repairMatchStart(source),online=decorateParity(decorateV40(offline));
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
for(const [a,dx,dy,want] of [['shoot',-50,0,'left'],['shoot',0,-50,'up'],['shoot',0,50,'down'],['shoot',50,0,''],['pass',0,-50,'up'],['through',0,-50,'up'],['sprint',50,0,'right']]){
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
m.input(0,{type:'action',action:'pass',power:.5});assert(!game.restart);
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
for(const [act,swipe] of [['pass',''],['pass','up'],['through',''],['through','up'],['shoot',''],['shoot','left'],['shoot','up'],['shoot','down'],['skill','right']]){
 const a=new win.LegacyMatch(canvas,opts,{}),b=compileOnlineEngine(source)(opts,{});
 for(const q of [a,b]){q.restart=null;q.ball.owner=9;q.ball.x=q.players[9].x;q.ball.z=q.players[9].z;q.active=9;q.stick={x:.8,z:.5};}
 withRandom(()=>a.action(act,.62,swipe));withRandom(()=>b.withTeam(0,()=>b.action(act,.62,swipe)));
 same([b.ball.owner,b.ball.vx,b.ball.vy,b.ball.vz,b.ball.spin,b.pendingShot?.variant,b.players[9].skill?.kind],[a.ball.owner,a.ball.vx,a.ball.vy,a.ball.vz,a.ball.spin,a.pendingShot?.variant,a.players[9].skill?.kind],act+' '+swipe);
}
console.log('V40.1 original HUD/handlers, swipe actions, movement and shot/pass/skill parity, controls, perspective and event sequence passed (headless)');
