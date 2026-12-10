import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {originalCatalog} from '../server/v40/roster.mjs';
import {expandCatalog} from '../server/v451/catalog.mjs';
import {TOTW_RELEASES,buildTotwCards,expandTotwCatalog,totwStatus} from '../server/v461/totw.mjs';
import {availability,PACKS,RATING_THRESHOLDS,ICON_GROUPS,HERO_GROUPS} from '../server/v42/economy-config.mjs';
import {compilePackEngine} from '../server/v42/pack-engine.mjs';
import {compileLegacyEconomy} from '../server/v42/economy.mjs';
import {limits,quicksellValue,matches,cardKind} from '../server/v42/rules.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),config=JSON.parse(readFileSync(new URL('../server/v42/config.json',import.meta.url),'utf8'));
const expanded=expandCatalog(source),start=expanded.indexOf('/* LEGACY27 REAL PLAYER CATALOG'),end=expanded.indexOf('</script>',start),w={};new Function('window',expanded.slice(start,end))(w);
const old=w.GameData,actual=originalCatalog(source).DATA,event=TOTW_RELEASES[0],from=Date.parse(event.releaseAt),until=Date.parse(event.expiresAt),cards=actual.players.filter(p=>p.totwNumber===1);
assert.equal(cards.length,11);assert.deepEqual(cards.map(p=>[p.baseId,p.ovr]),[['V2425G04',82],['V22FRO013',76],['V22CHE009',76],['V2303D03',79],['V22VIL014',80],['V22BOL019',81],['V22CHE017',89],['V22SGE020',80],['V2301A04',80],['B04025',86],['REAL0049',89]]);assert.equal(actual.players.length,old.players.length+11+15+5);assert.deepEqual(actual.players.slice(0,old.players.length).map(({altPositions,altPositionEvidence,...p})=>p),old.players);
assert.equal(new Set(cards.map(p=>p.id)).size,11);assert.equal(actual.byId.size,old.byId.size+11+15+5);assert.equal(cards.filter(p=>p.ovr>85).length,3);assert.deepEqual(cards.map(p=>p.pos),['TW','RV','IV','IV','LV','ZM','ZDM','ZOM','RF','ST','LF']);assert.deepEqual(cards.map(({altPositions,altPositionEvidence,...p})=>p),buildTotwCards(old.players,TOTW_RELEASES));
assert.equal(expandTotwCatalog(expandTotwCatalog(expanded)),expandTotwCatalog(expanded));assert.throws(()=>buildTotwCards(actual.players,TOTW_RELEASES));assert.throws(()=>buildTotwCards(old.players,[event,event]));
for(const p of cards){const base=old.byId.get(p.baseId);assert(base&&base.rarity==='gold'&&[1,2].includes(p.ovr-base.ovr));assert(['Bundesliga','Premier League','La Liga','Serie A'].includes(p.league));for(const key of ['first','last','club','league','nation','pos','height','weight','skills','weakFoot','foot','model','portraitAsset','skin','hair'])assert.deepEqual(p[key],base[key]);for(const k of Object.keys(p.stats))assert(p.stats[k]>=base.stats[k]&&p.stats[k]-base.stats[k]<=p.ovr-base.ovr+1);
 assert.equal(cardKind(p),'totw');assert(limits(p,config).min<limits(p,config).max);assert(matches(p,{},{name:p.last,type:'totw',nation:p.nation,league:p.league,club:p.club,minRating:p.ovr,maxRating:p.ovr}));assert.equal(quicksellValue(p,config,{tradeable:true}),2500);assert.equal(quicksellValue(p,config,{tradeable:false}),0);
 assert.deepEqual(availability(p,from-1).channels,[]);assert.deepEqual(availability(p,from).channels,['pack','market']);assert.deepEqual(availability(p,until).channels,['market']);assert(availability(p,until).tradeable);
}
assert.equal(totwStatus(from-1).length,0);assert.equal(totwStatus(from)[0].status,'active');assert.equal(totwStatus(until-1)[0].status,'active');assert.equal(totwStatus(until)[0].status,'archived');
for(const now of [from-1,from,until-1,until]){const e=compilePackEngine(actual.players,{now}),active=now>=from&&now<until;assert.equal(e.pool.filter(p=>p.totwNumber).length,active?11:0);for(const id of ['gold','premium']){const p=e.plans.get(id);assert.equal(p.available,active);if(!active)assert.throws(()=>e.open(id),/catalog conflicts/);}assert.equal(e.iconPlan.missing.length,0);assert.equal(e.heroPlan.missing.length,0);}
let time=from-1;const economy=compileLegacyEconomy(source,{clock:()=>time}),club={...economy.prepare(null),coins:25000};assert.throws(()=>economy.command(club,'pack',{packId:'gold'}),/catalog conflicts/);assert.equal(club.coins,25000);time=from;assert(economy.packOdds().packs.find(p=>p.id==='gold').available);const result=economy.command(club,'pack',{packId:'gold'});assert.equal(result.state.coins,20000);assert.equal(result.state.cards.length,club.cards.length+3);
time=until;assert.equal(economy.packOdds().totw[0].status,'archived');assert.throws(()=>economy.command(result.state,'pack',{packId:'gold'}),/catalog conflicts/);assert.equal(result.state.coins,20000);assert(actual.byId.has(cards[0].id));
const e=compilePackEngine(actual.players,{now:from});let seed=461;const u=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
for(const id of ['gold','premium']){const p=e.plans.get(id),n=1000000,counts=[0,0,0,0,0,0],draws={totw:0,icon:0,hero:0},ratings={};assert(p.available);
 const t=p.events.filter(x=>x.kind==='totw'),perCard=t.flatMap(x=>x.entry.players.map(c=>({rating:c.ovr,probability:x.p/x.entry.players.length}))).sort((a,b)=>a.rating-b.rating);
 assert(Math.abs(t.reduce((s,x)=>s+x.p,0)-p.spec.totw/1e6)<1e-12);for(let i=1;i<perCard.length;i++)if(perCard[i].rating>perCard[i-1].rating)assert(perCard[i].probability<perCard[i-1].probability);
 for(let j=0;j<6;j++)assert(Math.abs(p.events.filter(x=>x.band>=j).reduce((s,x)=>s+x.p,0)-p.spec.rating[j]/1e6)<1e-12);
 assert(Math.abs(p.events.filter(x=>x.kind==='icon').reduce((s,x)=>s+x.p,0)-p.spec.icon/1e6)<1e-12);
 for(let i=0;i<n;i++){const out=e.open(id,u),max=Math.max(...out.map(x=>x.player.ovr));assert.equal(out.length,p.spec.count);assert(out.filter(c=>c.type!=='common').length>=p.spec.rare);for(let j=0;j<6;j++)if(max>=RATING_THRESHOLDS[j])counts[j]++;for(const c of out){if(c.type in draws)draws[c.type]++;if(c.type==='totw')ratings[c.player.ovr]=(ratings[c.player.ovr]||0)+1;}}
 for(let j=1;j<6;j++){const v=p.spec.rating[j]/1e6;assert(Math.abs(counts[j]/n-v)<7*Math.sqrt(v*(1-v)/n)+1/n);}
 for(const k of ['totw','icon']){const v=p.spec[k]/1e6;assert(Math.abs(draws[k]/n-v)<7*Math.sqrt(v*(1-v)/n)+1/n);}assert.equal(draws.hero,0);
 console.log('V46.1 simulated '+JSON.stringify({id,n,counts,draws,ratings}));
}
console.log('V46.1 catalog, boundaries, archive/market, exact probabilities, monotonic TOTW and isolated economy checks passed');
