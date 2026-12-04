import test from 'node:test';import assert from 'node:assert/strict';import {PACKS,VERSION,SPECIALS,compile,packInfo,drawPack,samplePack,eventAt,quickSell} from '../server/pack-probabilities.js';import {revealStyle} from '../public/pack-opening.js';
const now=Date.parse('2026-12-05T00:00:00Z');
const near=(a,b,t=1e-10)=>assert.ok(Math.abs(a-b)<t,a+' != '+b);
function rng(seed){let s=seed|0;return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296}}
test('V12 exact joint probabilities: cumulative rating, specials, conditional bands, expiry and unavailable bands',()=>{
 for(const id of Object.keys(PACKS)){const m=compile(id,now),p=PACKS[id];for(let i=0;i<p.thresholds.length;i++)near(m.events.filter(e=>e.rating>=p.thresholds[i]).reduce((s,e)=>s+e.p,0),p.odds[i]);for(const [k,v] of Object.entries(p.special)){near(m.specialOdds[k],v);const s=SPECIALS[k];for(const [lo,hi,q] of s.bands)near(m.events.filter(e=>e.type===k&&e.rating>=lo&&e.rating<=hi).reduce((a,b)=>a+b.p,0)/v,q)}near(m.events.reduce((a,b)=>a+b.p,0),1)}
 const expired=compile('gold',Date.parse('2026-12-12'));assert.equal(expired.specialOdds.totw,undefined);near(expired.specialOdds.icon,.00005);near(expired.displayed.at(-1).probability,.0005);
 const sparse=compile('gold',now,{totw:new Map([[94,[{rating:94}]]]),icon:new Map()});near(sparse.specialOdds.totw,.0005);assert.equal(sparse.specialOdds.icon,undefined);near(sparse.displayed.at(-1).probability,.0005);
 const visible=packInfo('gold',now);near(visible.activeSpecials.find(x=>x.id==='icon').probability,.00005)
});
test('V12 full pack sampler: 10,000,000 openings per gold pack with all card slots checked', {timeout:180000},()=>{
 const N=10000000;
 for(const [id,seed] of [['gold',451912],['premiumGold',743823]]){const m=compile(id,now),r=rng(seed),out=[],counts=m.pack.thresholds.map(()=>0),types={totw:0,icon:0},ratings={totw:{},icon:{}};let invalid=0;for(let i=0;i<N;i++){const cards=samplePack(m,r,out);let max=0,rare=0,special=0;for(let j=0;j<cards.length;j++){const c=cards[j];if(c.rating>max)max=c.rating;if(c.rare)rare++;if(c.variant!=='base'){special++;types[c.variant]++;ratings[c.variant][c.rating]=(ratings[c.variant][c.rating]||0)+1}if(c.rating<75)invalid++}if(cards.length!==m.pack.count||rare!==m.pack.rare||special>1)invalid++;for(let j=0;j<counts.length;j++)if(max>=m.pack.thresholds[j])counts[j]++}
 assert.equal(invalid,0);function check(observed,p){const expected=N*p,sigma=Math.sqrt(N*p*(1-p));assert.ok(Math.abs(observed-expected)<=Math.max(1,6*sigma),id+' observed '+observed+' expected '+expected)}
 counts.forEach((v,i)=>check(v,m.pack.odds[i]));for(const [k,p] of Object.entries(m.specialOdds))check(types[k],p);
 console.log('V12 SIM '+JSON.stringify({id,N,thresholds:m.pack.thresholds,counts,types,ratings,invalid}));
 }
});
test('V12 six packs, guarantees, rarity weighting, unique instances, quicksell bounds and forced isolated reveal tiers',()=>{
 for(const p of Object.values(PACKS)){const r=rng(p.price||p.count*13),ids=new Set();for(let i=0;i<2000;i++){const cards=drawPack(p.id,{now,random:r,tradeable:i%2===0});assert.equal(cards.length,p.count);assert.equal(cards.filter(c=>c.rare).length,p.rare);for(const c of cards){assert.equal(c.tradeable,i%2===0);assert.equal(c.unassigned,true);assert.ok(!ids.has(c.id));ids.add(c.id);assert.ok(c.rating>=p.thresholds[0]);if(p.tier!=='gold')assert.equal(c.tier,p.tier);if(!c.tradeable)assert.equal(quickSell(c),0)}if(!p.rewardOnly&&cards.every(c=>c.variant==='base'))assert.ok(cards.reduce((s,c)=>s+quickSell(c),0)<p.price)}
 const m=compile(p.id,now);for(const e of m.events){const previous=m.events[m.events.indexOf(e)-1]?.end||0;const actual=eventAt(m,(previous+e.end)/2);assert.equal(actual,e);const c=drawPack(p.id,{now,random:(()=>{let first=true;return ()=>{if(first){first=false;return (previous+e.end)/2}return .2}})()});assert.equal(Math.max(...c.map(x=>x.rating)),e.rating)}
 }
 for(const [rating,tier,variant,kind] of [[64,'bronze','base','bronze'],[74,'silver','base','silver'],[82,'gold','base','gold'],[83,'gold','base','boards'],[85,'gold','base','boards'],[86,'gold','base','walkout'],[90,'gold','base','extended'],[78,'special','totw','totw'],[86,'special','totw','totw'],[92,'special','icon','icon']])assert.equal(revealStyle({rating,tier,variant}).kind,kind);
 assert.equal(revealStyle({rating:92,tier:'special',variant:'icon'}).legendary,true);assert.equal(revealStyle({rating:86,tier:'special',variant:'totw'}).walkout,true)
});

test('V12 bronze and silver observed pack-level odds: 100,000 full packs per type',()=>{for(const id of ['bronze','premiumBronze','silver','premiumSilver']){const m=compile(id,now),r=rng(m.pack.price),out=[],counts=m.pack.thresholds.map(()=>0),N=100000;for(let i=0;i<N;i++){const cards=samplePack(m,r,out);let max=0;for(const c of cards)max=Math.max(max,c.rating);for(let j=0;j<counts.length;j++)if(max>=m.pack.thresholds[j])counts[j]++}for(let j=0;j<counts.length;j++){const p=m.pack.odds[j];assert.ok(Math.abs(counts[j]-N*p)<=Math.max(1,6*Math.sqrt(N*p*(1-p))))}console.log('V12 SIM '+JSON.stringify({id,N,thresholds:m.pack.thresholds,counts}))}});
