import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {originalCatalog} from '../server/v40/roster.mjs';
import {decorateCards} from '../server/v434/presentation.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),server=originalCatalog(source),browser=originalCatalog(decorateCards(source,{totw:true}));
const {DATA,chemistry}=server,valid=new Set(['ST','MS','LF','RF','ZOM','ZM','ZDM','LM','RM','LV','RV','IV']);
const counts={},review=[];
const observed=JSON.parse(readFileSync(new URL('../server/v488/observed-positions.json',import.meta.url),'utf8'));
assert.equal(Object.keys(observed).length,860);
for(const p of DATA.players){
 const q=browser.DATA.byId.get(p.id);assert(q);assert.deepEqual(p.altPositions,q.altPositions,p.id);
 assert(Array.isArray(p.altPositions));assert(p.altPositions.every(x=>valid.has(x)&&x!==p.pos));
 assert.equal(new Set(p.altPositions).size,p.altPositions.length);
 if(p.pos==='TW')assert.equal(p.altPositions.length,0);else assert(p.altPositions.length,p.id+' missing position');
 if(observed[p.id]){assert.equal(p.altPositionEvidence,'historical-lineup-starts');assert.deepEqual(p.altPositions,observed[p.id].positions);assert(observed[p.id].starts.every(n=>n>=3));}
 counts[p.altPositionEvidence]=(counts[p.altPositionEvidence]||0)+1;
 if(p.altPositionEvidence!=='goalkeeper')review.push({id:p.id,name:[p.first,p.last].join(' '),club:p.club,nation:p.nation,primary:p.pos,alternatives:p.altPositions,evidence:p.altPositionEvidence});
 for(const [formation,spots] of Object.entries(DATA.formations)){
  const slot=spots.findIndex(x=>p.altPositions.includes(x));if(slot<0)continue;
  const team=Array(11).fill(null);team[slot]=p;
  const a=chemistry.chemistryDetails(team,formation).perPlayer[slot],b=browser.chemistry.chemistryDetails(team,formation).perPlayer[slot];
  assert.equal(a.fit,4);assert.deepEqual(a,b);break;
 }
}
mkdirSync('v488-checks',{recursive:true});writeFileSync('v488-checks/position-review.json',JSON.stringify(review,null,2));
console.log('V48.8 position coverage '+JSON.stringify({total:DATA.players.length,counts,reviewRecords:review.length}));
assert.equal(counts['historical-lineup-starts'],860);
console.log('Candidate catalog parity, chemistry and historical evidence checks passed. Other positions are explicitly game estimates, not verified career facts.');
