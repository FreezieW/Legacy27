import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {originalCatalog,rosterFromState} from '../server/v40/roster.mjs';
import {compileOnlineEngine,AuthorityMatch} from '../server/v40/authority.mjs';
const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const catalog=originalCatalog(original),state={cards:catalog.DATA.starter,squad:catalog.DATA.starter.slice(0,11).map(x=>x.id),formation:'4-3-3'};
const squad=rosterFromState(catalog,state);assert.equal(squad.players.length,11);assert.throws(()=>rosterFromState(catalog,{...state,squad:Array(11).fill(state.squad[0])}));
const m=new AuthorityMatch(compileOnlineEngine(original),{home:squad.players,away:squad.players,formation:squad.formation,awayFormation:squad.formation,minutes:.04,difficulty:3,decisive:true});
m.game.score=[0,0];m.game.endGame();assert.equal(m.phase,'extra-first');m.game.endGame();assert.equal(m.phase,'extra-second');m.game.endGame();assert.equal(m.phase,'shootout');
for(let i=0;i<2;i++){const side=m.shootout.turn;for(let n=0;n<40;n++)m.tick();m.input(side,{type:'action',action:'shoot',power:.8,swipe:''});assert.notEqual(m.game.restart?.type,'penalty');for(let n=0;n<300&&m.shootout.turn===side&&!m.result;n++)m.tick();assert(m.shootout.attempts[side]>0);}
let attempts=0;while(!m.result&&attempts++<12){m.shootout.scored=m.shootout.turn===0;m.finishPenalty();}assert(m.result&&m.result.shootout[0]!==m.result.shootout[1]);
console.log('V40 catalog/chemistry and extra-time/shootout tests passed (fixture outcomes for shootout decision)');
