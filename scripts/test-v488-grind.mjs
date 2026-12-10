import assert from 'node:assert/strict';
import {freshSeason,recordMatch,claim,viewSeason} from '../server/v46/progress.mjs';
import {grindGroup} from '../server/v488/grind.mjs';
const release=Date.parse('2026-12-10T12:00:00+01:00'),now=release+3600000;
const g=grindGroup(release);assert.equal(g.tasks.length,14);assert.equal(g.tasks.reduce((n,t)=>n+t.reward.xp,0),7750);
const s=freshSeason(),match=(id,mode='squad',startedAt=release)=>({id,mode,startedAt,regular:true,result:'win',goals:2,against:0,stats:{starters:[],goals:[],assists:[{actor:{id:'lab-a'}},{actor:{id:'lab-b'}}],tackles:[]}});
assert.equal(viewSeason(s,release-1,release).groups.some(g=>g.id==='season-grind'),false);
recordMatch(s,match('before','squad',release-1000),now,release);
assert.equal(viewSeason(s,now,release).groups.find(g=>g.id==='season-grind').tasks.every(t=>t.count===0),true);
assert.equal(recordMatch(s,match('friendly','friendly'),now,release).xp,0);
assert.equal(recordMatch(s,match('draft','draft'),now,release).xp,0);
assert.equal(recordMatch(s,{...match('missing'),startedAt:undefined},now,release).matchXp,50);
assert.equal(viewSeason(s,now,release).groups.find(g=>g.id==='season-grind').tasks.every(t=>t.count===0),true);
for(let i=0;i<30;i++)assert.equal(recordMatch(s,match('m'+i,['squad','rivals','playoffs','finals'][i%4]),now,release).matchXp,50);
const group=viewSeason(s,now,release).groups.find(g=>g.id==='season-grind');
assert(group.tasks.every(t=>t.done&&!t.claimed));assert.equal(recordMatch(s,match('m0'),now,release).xp,0);
const before=s.xp;for(const t of group.tasks){const args={kind:'task',key:group.key,task:t.id};claim(s,args,now,release);assert.throws(()=>claim(s,args,now,release));}
assert.equal(s.xp-before,7750);assert(viewSeason(s,now,release).groups.find(g=>g.id==='season-grind').tasks.every(t=>t.claimed));
console.log('V48.8 grind: 14/14 complete, exactly 7750 manually claimed XP, release cutover and deduplication pass');
