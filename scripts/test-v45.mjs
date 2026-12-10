import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileLegacyEconomy} from '../server/v42/economy.mjs';
import {compilePackEngine,conditional} from '../server/v42/pack-engine.mjs';
import {PACKS,ICON_GROUPS,HERO_GROUPS,matchReward,availability,kind} from '../server/v42/economy-config.mjs';
import {quicksellValue,legacyHeroQuicksell} from '../server/v42/rules.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),economy=compileLegacyEconomy(source),actual=economy.packEngine;
const config=JSON.parse(readFileSync(new URL('../server/v42/config.json',import.meta.url),'utf8'));
const describe=p=>({id:p.id,available:p.available,issues:p.issues});
console.log('V45 actual catalog',JSON.stringify({players:economy.catalog.players.length,types:actual.pool.reduce((m,p)=>(m[kind(p)]=(m[kind(p)]||0)+1,m),{}),packs:actual.publicOdds().packs.map(describe),icon:actual.publicOdds().icon,hero:actual.publicOdds().hero,heroQuicksell:actual.pool.filter(p=>kind(p)==='hero').map(p=>[p.id,p.ovr,quicksellValue(p,config,{tradeable:true})])}));
const fresh=economy.prepare(null),club={...fresh,coins:100000};
for(const spec of PACKS){
 const plan=actual.plans.get(spec.id);
 if(!plan.available){assert.throws(()=>economy.command(club,'pack',{packId:spec.id}),/catalog conflicts/);continue;}
 const r=economy.command(club,'pack',{packId:spec.id});assert.equal(r.state.coins,club.coins-spec.cost);assert.equal(r.draw.cards.length,spec.count);assert(r.draw.cards.filter(c=>['rare','totw','icon','hero','promo'].includes(c.type)).length>=spec.rare);
}
assert.throws(()=>economy.command(club,'pack',{packId:'legends'}));assert.throws(()=>economy.command({...club,coins:0},'pack',{packId:'bronze'}));assert.equal(club.coins,100000);
const rewards=economy.prepare({...club,unopened:[{type:'gold',name:'Gold reward',rarity:'gold',min:75,count:3},{type:'gold',name:'Gold reward',rarity:'gold',min:75,count:3}]});assert(rewards.unopened.every(p=>p.instanceId));const opened=economy.command(rewards,'pack',{earnedIndex:0,earnedId:rewards.unopened[0].instanceId});assert.equal(opened.state.unopened.length,1);assert.throws(()=>economy.command(opened.state,'pack',{earnedIndex:0,earnedId:rewards.unopened[0].instanceId}));
for(const [r,a,b] of [[69,15,30],[74,50,100],[79,150,250],[82,200,350],[84,300,450],[86,400,550],[89,500,700],[96,600,800]]){
 const p={id:'std'+r,ovr:r,rarity:r<70?'bronze':r<75?'silver':'gold',type:'common'};
 assert.equal(quicksellValue(p,config,{type:'common',tradeable:true}),a);assert.equal(quicksellValue(p,config,{type:'rare',tradeable:true}),b);assert.equal(quicksellValue(p,config,{type:'rare',tradeable:false}),0);
}
const mk=(id,ovr,rarity,type=rarity)=>({id,ovr,rarity,type,price:20000});
assert.equal(quicksellValue(mk('i',94,'icon'),config,{tradeable:true}),5000);assert.equal(quicksellValue(mk('i',94,'icon'),config,{tradeable:false}),0);
assert.equal(quicksellValue(mk('t',84,'totw'),config,{tradeable:true}),2500);assert.equal(quicksellValue(mk('p',85,'flashback'),config,{tradeable:true}),2500);
assert.equal(quicksellValue(mk('h',90,'hero'),config,{tradeable:true}),legacyHeroQuicksell(mk('h',90,'hero'),config));
assert(!availability(mk('Forgotten-Ballers-1',90,'gold')).channels.includes('pack'));assert(!availability(mk('SBCCOUTINHOHERO',90,'hero')).channels.includes('pack'));
for(const [score,on,side,expected] of [[[3,1],false,0,525],[[5,1],true,0,725],[[8,1],true,0,725],[[2,3],false,0,300],[[2,2],true,0,500],[[0,2],true,0,350],[[0,3],true,1,675]])assert.equal(matchReward(score,on,side).total,expected);
assert.equal(matchReward([2,2],true,0,[4,3]).total,650);
assert.equal(economy.settleVerified(club,{mode:'friendly',result:{score:[3,0]},reward:{base:0,goalBonus:0,total:0}},new Set()).coinsAward,0);
const fixture=economy.catalog.players.filter(p=>kind(p)==='standard').concat(Array.from({length:12},(_,i)=>mk('fixture-icon'+i,85+i,'icon')),Array.from({length:8},(_,i)=>mk('fixture-hero'+i,85+i,'hero')),[mk('fixture-totw75',75,'totw'),mk('fixture-totw83',83,'totw'),mk('fixture-totw87',87,'totw')]);
for(const r of [75,80,83,85,87,90])fixture.push(mk('fixture-std'+r,r,'gold','common'));
const engine=compilePackEngine(fixture);
const configuredHero=compilePackEngine(fixture,{specs:[{...PACKS.find(p=>p.id==='premium'),hero:500}]});const hp=configuredHero.plans.get('premium');assert(hp.available,hp.issues.join(';'));assert(Math.abs(hp.events.filter(e=>e.kind==='hero').reduce((s,e)=>s+e.p,0)-.0005)<1e-12);
for(const p of engine.plans.values())assert(p.available,p.issues.join(';'));
for(const id of ['gold','premium']){
 const p=engine.plans.get(id);
 for(let i=0;i<6;i++)assert(Math.abs(p.events.filter(e=>e.band>=i).reduce((s,e)=>s+e.p,0)-p.spec.rating[i]/1e6)<1e-10);
 for(const k of ['totw','icon'])assert(Math.abs(p.events.filter(e=>e.kind===k).reduce((s,e)=>s+e.p,0)-p.spec[k]/1e6)<1e-10);
 for(const [lo,hi,pct] of ICON_GROUPS)assert(Math.abs(p.events.filter(e=>e.kind==='icon'&&e.entry.rating>=lo&&e.entry.rating<=hi).reduce((s,e)=>s+e.p,0)-p.spec.icon/1e6*pct/100)<1e-12);
}
// Deterministically exercise every rare-slot category, including special cards.
for(const id of ['gold','premium']){const plan=engine.plans.get(id);let lower=0;for(const event of plan.events){const middle=lower+event.p/2;lower+=event.p;if(event.p<=0)continue;const draw=engine.open(id,()=>middle);assert(draw.some(c=>c.type===(event.kind==='standard'?'rare':event.kind)&&event.entry.players.some(p=>p.id===c.player.id)));assert(draw.filter(c=>['rare','totw','icon','hero','promo'].includes(c.type)).length>=plan.spec.rare);}}
for(const [name,groups] of [['icon',ICON_GROUPS],['hero',HERO_GROUPS]]){
 const candidates=fixture.filter(p=>kind(p)===name),a=conditional(candidates,groups),b=conditional([...candidates,mk('extra-same',candidates[0].ovr,name)],groups);
 assert.equal(a.missing.length,0);for(const [lo,hi,pct] of groups){const x=a.entries.filter(e=>e.rating>=lo&&e.rating<=hi),y=b.entries.filter(e=>e.rating>=lo&&e.rating<=hi);assert(Math.abs(x.reduce((s,e)=>s+e.p,0)-pct/100)<1e-12);assert(Math.abs(y.reduce((s,e)=>s+e.p,0)-pct/100)<1e-12);for(const entries of [x,y])for(let i=1;i<entries.length;i++){assert(entries[i-1].p>entries[i].p);assert(entries[i-1].p/entries[i-1].players.length>entries[i].p/entries[i].players.length);}}
}
const uneven=conditional([...Array.from({length:100},(_,i)=>mk('many'+i,85,'icon')),mk('few',86,'icon')],[[85,86,100]]).entries;assert(uneven[0].p/100>uneven[1].p);
console.log('V45 mathematical cumulative rating/type/conditional group checks, prices, guarantees, disabled invalid packs, quicksell, match rewards passed');
if(process.argv.includes('--simulate')){
 let seed=0x9e3779b9;const u=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
 for(const [label,e] of [['actual',actual],['fixture',engine]])for(const spec of PACKS){
  const p=e.plans.get(spec.id);if(!p.available||label==='fixture'&&!spec.rating)continue;
  const n=spec.rating?1000000:250000,counts=[0,0,0,0,0,0],types={icon:0,hero:0,totw:0},iconRatings={};let ratings=0,sell=0,worth=0,rareFailure=0,profitable=0;
  for(let j=0;j<n;j++){const draw=e.open(spec.id,u),max=Math.max(...draw.map(x=>x.player.ovr));let value=0;ratings+=draw.reduce((s,x)=>s+x.player.ovr,0);for(let i=0;i<6;i++)if(max>=[75,80,83,85,87,90][i])counts[i]++;
   for(const {player,type} of draw){value+=quicksellValue(player,config,{type,tradeable:true});worth+=Number(player.price)||0;if(Object.hasOwn(types,type)){types[type]++;if(type==='icon')iconRatings[player.ovr]=(iconRatings[player.ovr]||0)+1;}}
   if(draw.filter(x=>x.type!=='common').length<spec.rare)rareFailure++;sell+=value;if(value>spec.cost)profitable++;
  }
  assert.equal(rareFailure,0);assert(sell/n<spec.cost);
  if(spec.rating){for(let i=1;i<6;i++){const exp=spec.rating[i]/1e6,tol=7*Math.sqrt(exp*(1-exp)/n)+1/n;assert(Math.abs(counts[i]/n-exp)<tol);}for(const k of ['icon','totw']){const exp=spec[k]/1e6,tol=7*Math.sqrt(exp*(1-exp)/n)+1/n;assert(Math.abs(types[k]/n-exp)<tol);}}
  console.log('V45 simulation '+JSON.stringify({label,id:spec.id,n,thresholdCounts:counts,types,iconRatings,averageRating:ratings/(n*spec.count),averageQuicksell:sell/n,averageCatalogPrice:worth/n,price:spec.cost,profitable,rareFailure}));
 }
 for(const [k,groups] of [['icon',ICON_GROUPS],['hero',HERO_GROUPS]]){
  const entries=conditional(fixture.filter(p=>kind(p)===k),groups).entries,counts=groups.map(()=>0),n=500000;
  for(let i=0;i<n;i++){let x=u(),selected=entries.at(-1);for(const e of entries){x-=e.p;if(x<0){selected=e;break;}}counts[groups.findIndex(([lo,hi])=>selected.rating>=lo&&selected.rating<=hi)]++;}
  for(let i=0;i<groups.length;i++){const exp=groups[i][2]/100;assert(Math.abs(counts[i]/n-exp)<7*Math.sqrt(exp*(1-exp)/n)+1/n);}
  console.log('V45 conditional simulation '+JSON.stringify({kind:k,n,groups,counts}));
 }
}
