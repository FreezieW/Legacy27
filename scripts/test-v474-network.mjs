import assert from 'node:assert/strict';
import fs from 'node:fs';
import {AuthorityMatch,compileOnlineEngine} from '../server/v40/authority.mjs';
import '../server/v40/parity.js';
const source=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const roster=Array.from({length:11},(_,i)=>({id:'pose'+i,first:'Test',last:'Player',pos:i?'ZM':'TW',stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75},ovr:75}));
const m=new AuthorityMatch(compileOnlineEngine(source,'47.3'),{home:roster,away:roster,formation:'4-3-3',minutes:4});
const g=m.game,raw=g.ball;
for(const kind of ['normal','power','finesse','chip','lowDriven','inside','outside','knuckle']){
  Object.assign(raw,{owner:null,from:9,shotPhysics:{variant:kind}});
  const snap=m.snapshot();
  for(const side of [0,1]){
    const view=globalThis.LegacyParity.project(snap,side);
    assert.equal(view.ball.technique,kind);assert.equal(view.ball.from,side?20:9);
  }
}
Object.assign(raw,{owner:11,from:11,shotPhysics:null});g.keeperHold=.4;
for(const side of [0,1]){const v=globalThis.LegacyParity.project(m.snapshot(),side);assert.equal(v.ball.held,true);assert.equal(v.ball.owner,side?0:11);}
raw.owner=8;const ball=m.snapshot().ball;assert(!('technique' in ball)&&!('held' in ball));
console.log('Eight action cues, both viewer perspectives, keeper ownership and reset passed.');

Object.assign(raw,{owner:null,from:11,saveBlockedBy:11,lock:.18});
for(const side of [0,1]){
 const view=globalThis.LegacyParity.project(m.snapshot(),side);
 assert.equal(view.ball.saveBlockedBy,side?0:11);
 assert.equal(view.ball.lock,.18);
}
delete raw.saveBlockedBy;raw.lock=0;
assert.equal(m.snapshot().ball.saveBlockedBy,null);
console.log('Keeper contact lock and defender index mirrored and cleared.');
