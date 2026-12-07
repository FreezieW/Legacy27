import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as A from '../server/v40/authority.mjs';
function test(A,source,assert){
 const roster=Array.from({length:22},(_,i)=>({id:'v40-test-'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75},ovr:75,club:'Fixture',nation:'Fixture'}));
 const make=A.compileOnlineEngine(source),opts={home:roster.slice(0,11),away:roster.slice(11),formation:'4-3-3',awayFormation:'4-2-4',minutes:.04,difficulty:3,zoom:2.05,autoSwitch:true};
 const m=new A.AuthorityMatch(make,opts),g=m.game;
 assert(g.players.length===22&&g.controllers[0].active<11&&g.controllers[1].active>=11,'two independent controllers');
 m.input(1,{type:'action',action:'pass',power:.5});assert(g.restart?.team===0,'away cannot take home kickoff');
 m.input(0,{type:'action',action:'pass',power:.5});assert(!g.restart,'home kickoff');
 m.input(0,{type:'move',x:1,z:0,sprint:false});m.input(1,{type:'move',x:-1,z:0,sprint:false});
 const home=g.players[g.controllers[0].active],away=g.players[g.controllers[1].active];
 for(let i=0;i<12;i++)m.tick();
 assert(home.vx>0&&away.vx<0,'both teams human movement');
 assert(g.controllers[0].active<11&&g.controllers[1].active>=11,'team ownership');
 g.continueHalf();assert(g.restart?.team===1,'away kickoff');
 m.input(0,{type:'action',action:'pass',power:.5});assert(g.restart?.team===1,'home cannot take away kickoff');
 m.input(1,{type:'action',action:'pass',power:.5});assert(!g.restart,'away kickoff accepted');
 // Inject fixture possession to exercise away passing and shooting through the original engine.
 const holder=g.controllers[1].active;g.ball.owner=holder;g.ball.x=g.players[holder].x;g.ball.z=g.players[holder].z;
 m.input(0,{type:'action',action:'pass',power:.5});assert(g.ball.owner===holder,'opponent cannot use away pass');
 m.input(1,{type:'action',action:'pass',power:.5});assert(g.ball.owner===null&&g.ball.passFromTeam===1,'away passing original physics');
 const s=m.snapshot();assert(s.players.length===22&&s.active[1]>=11&&s.score.length===2,'shared snapshot');
 // Server-only fixture: place the ball just across the original goal line, never via network input.
 const goal=new A.AuthorityMatch(make,opts);goal.game.restart=null;Object.assign(goal.game.ball,{x:60.5,z:0,y:.23,owner:null,vx:0,vy:0,vz:0});goal.game.checkGoalAndOut();
 assert(goal.game.score[0]===1&&goal.snapshot().events.some(e=>e.kind==='goal'&&e.team===0),'original goal event and score');
 const another=new A.AuthorityMatch(make,opts);
 assert(another.game!==g&&another.game.players[0]!==g.players[0],'isolated concurrent matches');
 for(let i=0;i<3600&&!another.result;i++){
   const k=another.game.restart;
   if(k)another.input(k.team,{type:'action',action:k.type==='penalty'?'shoot':'pass',power:.6});
   if(another.game.onHalf){another.readyHalf(0);another.readyHalf(1);}
   another.tick();
 }
 assert(another.result&&another.game.seconds>=another.game.halfSeconds*2,'full shortened simulation and authoritative result');
 let rejected=false;try{m.input(0,{type:'result',score:[99,0]})}catch{rejected=true}assert(rejected,'reject forged result input');
}

test(A,readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),assert);
console.log('V40 headless two-controller V39 authority tests passed (no browser or network)');
