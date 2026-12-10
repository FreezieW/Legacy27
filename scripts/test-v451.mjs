import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {expansion,expandCatalog,variantIds} from '../server/v451/catalog.mjs';
import {originalCatalog} from '../server/v40/roster.mjs';
import {decorateCards} from '../server/v434/presentation.mjs';
import {createRenderer} from './test-v434-cards.mjs';
import {compileLegacyEconomy} from '../server/v42/economy.mjs';
import {compilePackEngine} from '../server/v42/pack-engine.mjs';
import {PACKS,ICON_GROUPS,HERO_GROUPS,availability} from '../server/v42/economy-config.mjs';
import {limits,quicksellValue,matches,cardKind} from '../server/v42/rules.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),expanded=expandCatalog(source);
assert.equal(expandCatalog(expanded),expanded);
const start=source.indexOf('/* LEGACY27 REAL PLAYER CATALOG'),end=source.indexOf('</script>',start),w={};new Function('window',source.slice(start,end))(w);const old=w.GameData;
const {DATA,chemistry}=originalCatalog(source),economy=compileLegacyEconomy(source,{clock:()=>Date.parse('2026-12-07T08:34:59Z')}),engine=economy.packEngine;
const browser=originalCatalog(decorateCards(source)).DATA;
assert.equal(expansion.length,41);assert.equal(DATA.players.length,old.players.length+41+11+15+5);assert.equal(DATA.byId.size,old.byId.size+41+11+15+5);assert.equal(new Set(expansion.map(p=>p.id)).size,41);
assert.deepEqual(DATA.players.slice(0,old.players.length).map(({altPositions,altPositionEvidence,...p})=>p),old.players);
const norm=p=>(p.first+' '+p.last).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z]/g,'');
const conflicts=[];const config=JSON.parse(readFileSync(new URL('../server/v42/config.json',import.meta.url),'utf8'));
const {cardHTML,fallbackPortraitURL}=createRenderer(),portraits=new Set();
for(const e of expansion){
 const p=DATA.byId.get(e.id);assert(!old.byId.has(e.id));{const {altPositions,altPositionEvidence,...a}=p,{altPositions:bp,altPositionEvidence:be,...b}=browser.byId.get(e.id);assert.deepEqual(a,b);assert.deepEqual(altPositions,bp);assert.equal(altPositionEvidence,be);}for(const key of ['ovr','pos','nation','league','stats','height','weight','foot','skills','weakFoot','specialAttributes'])assert.deepEqual(p[key],e[key],e.id+' '+key);
 assert.equal(Object.keys(p.stats).length,6);assert(availability(p).tradeable);assert.equal(cardKind(p),e.rarity);assert(p.price>0);const range=limits(p,config);assert(range.min<range.max);
 assert.equal(quicksellValue(p,config,{tradeable:false}),0);assert(p.rarity==='icon'?quicksellValue(p,config,{tradeable:true})===5000:quicksellValue(p,config,{tradeable:true})>0);
 assert(matches(p,{},{name:p.last,type:p.rarity,nation:p.nation,league:p.league,minRating:p.ovr,maxRating:p.ovr}));
 for(const other of old.players.filter(q=>norm(q)===norm(p))){conflicts.push([p.id,other.id,other.rarity,other.ovr]);if(other.rarity===p.rarity)assert.equal(variantIds[p.id],other.id);}
 const markup=cardHTML(p);assert(markup.includes('data-card-art="'+p.rarity+'"'));const portrait=fallbackPortraitURL(p);assert(portrait.startsWith('data:image/svg+xml'));assert(!decodeURIComponent(portrait).includes('#09131d'));portraits.add(portrait);
 for(const k of Object.keys(p.stats))assert(markup.includes('<b>'+p.stats[k]+'</b><i>'+k+'</i>'));
 const normal=DATA.players.find(q=>q.rarity==='gold'&&q.league===p.league&&q.pos!=='TW')||DATA.players.find(q=>q.rarity==='gold');
 const team=Array(11).fill(normal);team[0]=p;const links=chemistry.chemistryDetails(team,'4-3-3').perPlayer[0].links;
 assert(links.every(l=>l.value>=1));if(p.rarity==='hero'&&normal.league===p.league)assert(links.every(l=>l.value===2));
}
assert.equal(portraits.size,41);assert.equal(expansion.filter(p=>p.rarity==='icon').length,23);assert.equal(expansion.filter(p=>p.rarity==='hero').length,18);
assert.deepEqual(HERO_GROUPS,[[85,85,35],[86,86,30],[87,87,20],[88,88,10],[89,89,5]]);
assert.equal(engine.iconPlan.missing.length,0);assert.equal(engine.heroPlan.missing.length,0);assert(engine.heroPlan.entries.every(e=>e.rating<=89));
for(const [plan,groups] of [[engine.iconPlan,ICON_GROUPS],[engine.heroPlan,HERO_GROUPS]])for(const [lo,hi,pct] of groups){const group=plan.entries.filter(e=>e.rating>=lo&&e.rating<=hi);assert(Math.abs(group.reduce((s,e)=>s+e.p,0)-pct/100)<1e-12);for(let i=1;i<group.length;i++){assert(group[i-1].p>group[i].p);assert(group[i-1].p/group[i-1].players.length>group[i].p/group[i].players.length);}}
const odds=engine.publicOdds();assert(odds.icon.available&&odds.hero.available);const club={...economy.prepare(null),coins:20000};
for(const id of ['gold','premium']){const p=engine.plans.get(id);assert(!p.available);assert.equal(p.issues.length,1);assert(p.issues[0].includes('TOTW'));assert.throws(()=>economy.command(club,'pack',{packId:id}),/catalog conflicts/);}
assert.equal(club.coins,20000);
const excluded=old.players.filter(p=>p.rarity==='hero'&&p.ovr>89);assert(excluded.every(p=>DATA.byId.has(p.id)&&!engine.heroPlan.entries.some(e=>e.players.some(q=>q.id===p.id))));
console.log('V45.1 catalog '+JSON.stringify({old:old.players.length,new:DATA.players.length,conflicts,excluded:excluded.map(p=>[p.id,p.ovr]),icons:engine.iconPlan.entries.map(e=>[e.rating,e.players.length,e.p]),heroes:engine.heroPlan.entries.map(e=>[e.rating,e.players.length,e.p]),odds:odds.packs.map(p=>({id:p.id,available:p.available,issues:p.issues})),portraits:portraits.size}));
const syntheticTotw=[75,83,87].map(r=>({id:'V451_TEST_ONLY_TOTW_'+r,ovr:r,pos:'ST',rarity:'totw',type:'totw',price:10000}));
const fixture=compilePackEngine([...DATA.players,...syntheticTotw],{now:Date.parse('2026-12-07T08:34:59Z')});
for(const id of ['gold','premium']){
 const p=fixture.plans.get(id);assert(p.available,p.issues.join(';'));
 for(let i=0;i<6;i++)assert(Math.abs(p.events.filter(e=>e.band>=i).reduce((s,e)=>s+e.p,0)-p.spec.rating[i]/1e6)<1e-10);
 for(const k of ['totw','icon'])assert(Math.abs(p.events.filter(e=>e.kind===k).reduce((s,e)=>s+e.p,0)-p.spec[k]/1e6)<1e-10);
 assert(p.events.every(e=>e.kind!=='hero'&&e.entry.players.every(q=>!q.id.includes('FORGOTTEN'))));
}
console.log('V45.1 41 additive catalog cards, stable legacy variants, exact stats, chemistry, portraits, price/filters, group completeness, unavailable production gold and mathematical TOTW-only fixture passed');
if(process.argv.includes('--simulate')){
 let seed=0x9e3779b9;const u=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
 for(const [label,e] of [['actual',engine],['TOTW-test-only',fixture]])for(const spec of PACKS){
  const p=e.plans.get(spec.id);if(!p.available||label!=='actual'&&!spec.rating)continue;
  const n=spec.rating?1000000:250000,thresholdCounts=[0,0,0,0,0,0],types={icon:0,hero:0,totw:0};let total=0,rating=0,profitable=0;
  for(let i=0;i<n;i++){const draw=e.open(spec.id,u),max=Math.max(...draw.map(x=>x.player.ovr));assert.equal(draw.length,spec.count);assert(draw.filter(x=>x.type!=='common').length>=spec.rare);let val=0;
   for(let j=0;j<6;j++)if(max>=[75,80,83,85,87,90][j])thresholdCounts[j]++;
   for(const {player,type} of draw){assert(!/forgotten/i.test(player.id));rating+=player.ovr;val+=quicksellValue(player,config,{type,tradeable:true});if(Object.hasOwn(types,type))types[type]++;}
   total+=val;if(val>spec.cost)profitable++;
  }
  assert(total/n<spec.cost);if(spec.rating){for(let j=0;j<6;j++){const q=spec.rating[j]/1e6;assert(Math.abs(thresholdCounts[j]/n-q)<=7*Math.sqrt(q*(1-q)/n)+1/n);}for(const k of ['icon','totw']){const q=spec[k]/1e6;assert(Math.abs(types[k]/n-q)<=7*Math.sqrt(q*(1-q)/n)+1/n);}}assert.equal(types.hero,0);
  console.log('V45.1 simulation '+JSON.stringify({label,id:spec.id,n,thresholdCounts,types,averageRating:rating/(n*spec.count),averageQuicksell:total/n,profitable}));
 }
 for(const [kind,plan,groups] of [['icon',engine.iconPlan,ICON_GROUPS],['hero',engine.heroPlan,HERO_GROUPS]]){
  const n=500000,counts=groups.map(()=>0);
  for(let i=0;i<n;i++){let x=u(),chosen=plan.entries.at(-1);for(const row of plan.entries){x-=row.p;if(x<0){chosen=row;break;}}counts[groups.findIndex(([lo,hi])=>chosen.rating>=lo&&chosen.rating<=hi)]++;}
  for(let j=0;j<groups.length;j++){const q=groups[j][2]/100;assert(Math.abs(counts[j]/n-q)<7*Math.sqrt(q*(1-q)/n)+1/n);}
  console.log('V45.1 conditional simulation '+JSON.stringify({kind,n,groups,counts}));
 }
}
