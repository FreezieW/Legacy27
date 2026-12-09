import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AuthorityMatch,compileOnlineEngine} from '../server/v40/authority.mjs';
const src=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),make=compileOnlineEngine(src,'48.3');
const roster=Array.from({length:11},(_,i)=>({id:'lab'+i,first:'Lab',last:'Player',pos:i?'ZM':'TW',height:182,stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75,REF:75},ovr:75}));
for(const mode of ['rivals','friendly','playoffs','finals',undefined])for(const ready of ['none','one','both']){
 const m=new AuthorityMatch(make,{home:roster,away:roster,formation:'4-3-3',minutes:2,mode}),g=m.game,duration=mode==='rivals'?10000:30000;
 g.onHalf=true;g.paused=true;g.half=1;g.seconds=g.halfSeconds;
 const snap=()=>JSON.stringify([g.seconds,g.score,g.ball,g.players.map(p=>[p.x,p.z])]);const initial=snap();
 m.tick(1000);assert.equal(m.halfDeadline,1000+duration);assert.equal(m.snapshot().halfStatus.remainingMs,duration);
 if(ready!=='none'){assert(m.readyHalf(0));assert(m.readyHalf(0));}
 m.tick(2100);assert.equal(m.halfDeadline,1000+duration);assert.equal(m.snapshot().halfStatus.remainingMs,duration-1100);assert.equal(snap(),initial);
 assert(!m.input(0,{type:'move',x:1,z:0,sprint:true}));
 assert.deepEqual(m.snapshot().halfStatus,m.snapshot().halfStatus,'both snapshots same server clock');
 if(ready==='both'){assert(m.readyHalf(1));m.tick(2200);assert.equal(g.half,2);}
 else{m.tick(1000+duration-1);assert(g.onHalf);assert.equal(m.snapshot().halfStatus.remainingMs,1);assert.equal(snap(),initial);m.tick(1000+duration);assert.equal(g.half,2);}
 assert(!g.onHalf);assert.equal(m.snapshot().halfStatus,null);assert.equal(g.restart.team,1);assert(!m.readyHalf(0));
}
console.log('V48.3 actual authority halftime: Rivals 10, other modes 30, no/one/both ready, duplicate ready, delayed inputs and single deadline passed');
