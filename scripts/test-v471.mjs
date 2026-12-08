import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {patchSquadBattleRanks,ORIGINAL_THRESHOLDS,RANK_THRESHOLDS,FIRST_NEW_WEEK} from '../server/v471/ranks.mjs';
import {compileLegacyEconomy} from '../server/v42/economy.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {decorateV40,decorateParity} from '../server/v40/presentation.mjs';
import {decorateV42} from '../server/v42/presentation.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const readRanks=html=>{const a=html.indexOf('const SB_RANKS='),b=html.indexOf('let sbTab=',a);return new Function(html.slice(a,b)+';return SB_RANKS;')();};
const old=readRanks(source),modified=patchSquadBattleRanks(source);
assert.equal(patchSquadBattleRanks(modified),modified);
assert.deepEqual(old.map(x=>x.at),ORIGINAL_THRESHOLDS);
assert.deepEqual(readRanks(modified),old.map(x=>({...x,at:x.at*3})));
const rank=(points,ranks)=>ranks.reduce((a,b)=>points>=b.at?b:a,ranks[0]);
const newer=readRanks(modified);
for(let i=0;i<newer.length;i++){assert.equal(rank(newer[i].at,newer).name,old[i].name);if(i)assert.equal(rank(newer[i].at-1,newer).name,old[i-1].name);}
assert.equal(rank(5000,newer).name,'BRONZE 1');
assert.deepEqual(newer.map(r=>r.at),RANK_THRESHOLDS);
const economy=compileLegacyEconomy(source),state=economy.prepare(null);
const week=Date.UTC(2026,11,7); // rank functions in compiled server use real Date; exercise weekly selection separately.
state.squadBattles={week,points:5000,history:[{points:5000,score:[3,0]}],round:2,opponents:[],played:[],selected:0,pending:[{week:week-604800000,points:5000,rank:'SILBER 1',coins:1700,pack:'gold',packName:'GOLD PACK'}]};
const prepared=economy.prepare(state);assert.deepEqual(prepared.squadBattles,state.squadBattles);assert.equal(prepared.coins,state.coins);
const a=modified.indexOf('const reward=sb.week<'),b=modified.indexOf('sb.pending.push',a);
const reward=new Function('SB_RANKS','sb','sbRank',modified.slice(a,b)+'return reward;');
assert.equal(reward(newer,{week:FIRST_NEW_WEEK-604800000,points:5000},p=>rank(p,newer)).name,'SILBER 1');
assert.equal(reward(newer,{week:FIRST_NEW_WEEK,points:5000},p=>rank(p,newer)).name,'BRONZE 1');
const points=html=>{const a=html.indexOf('function sbPointsForMatch('),b=html.indexOf('function sbRecordResult(',a);return new Function(html.slice(a,b)+';return sbPointsForMatch;')();};
for(let i=1;i<=6;i++)for(let a=0;a<15;a++)for(let b=0;b<15;b++)assert.deepEqual(points(source)({score:[a,b]},i),points(modified)({score:[a,b]},i));
for(const [kind,html] of [['offline',gameplayV41Html(repairMatchStart(source),'47.1')],['account',decorateV42(gameplayV41Html(decorateParity(decorateV40(repairMatchStart(source))),'47.1'))]]){
 assert(html.includes('name="legacy-release" content="47.1"'));assert.deepEqual(readRanks(html),newer);for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))if(m[1].trim())new Function(m[1]);console.log('V47.1 exact '+kind+' HTML compiled and rank table validated');
}
console.log('V47.1 rank thresholds, 1350 score/difficulty combinations, historical reward preservation, non-mutating existing clubs and idempotence passed');
