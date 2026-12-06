import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quote,limits,net,increment,validateOffer,cardKind,quality,matches,eligible,assertLockedSave} from '../server/v42/rules.mjs';
const config=JSON.parse(readFileSync(new URL('../server/v42/config.json',import.meta.url),'utf8'));
const p=(ovr,rarity='gold',type='common',stats={})=>({id:'p'+ovr,first:'Test',last:'Player',ovr,rarity,type,pos:'ST',nation:'Deutschland',league:'Bundesliga',club:'Dortmund',stats});
for(const [rating,lo,hi] of config.bands){const c=p(rating,rating<=69?'bronze':rating<=74?'silver':'gold');assert(quote(c,config)>=lo&&quote(c,config)<=hi);}
assert(quote(p(90,'icon','icon'),config)>=350000);assert(quote(p(80,'hero','hero'),config)>=150000);assert(quote(p(85,'gold','totw'),config)>=quote(p(85),config)*1.5-50);
assert(quote(p(87,'gold','rare',{PAC:98,SHO:95,DRI:95}),config)>quote(p(87),config));
assert.equal(net(10001,config),9500);assert.equal(increment(1000),50);assert.equal(increment(100000),1000);
const c=p(85),range=limits(c,config);assert.throws(()=>validateOffer(c,range.min,range.min,1,config));assert.throws(()=>validateOffer(c,range.min,range.max,2,config));assert.equal(validateOffer(c,range.min,range.max,72,config).net,net(range.max,config));
const offer={startPrice:40000,buyPrice:50000};const filters={name:'test player',quality:'gold',type:'standard',position:'ST',nation:'Deutschland',league:'Bundesliga',club:'Dortmund',minRating:85,maxRating:85,minBid:40000,maxBid:40000,minBuy:50000,maxBuy:50000};assert(matches(c,offer,filters));
for(const [k,v] of Object.entries({name:'other',quality:'silver',type:'icon',position:'TW',nation:'France',league:'LaLiga',club:'Bayern',minRating:86,maxRating:84,minBid:40001,maxBid:39999,minBuy:50001,maxBuy:49999}))assert(!matches(c,offer,{[k]:v}),k);
const cards=Array.from({length:250},(_,i)=>({id:'c'+i,playerId:i%2?'p85':'p95',tradeable:true}));cards[2].tradeable=false;
const s={cards,squad:['c0']};assert.equal(eligible(s,new Set(['c1'])).length,247);assert(eligible(s).some(x=>x.id==='c249'));assert.throws(()=>assertLockedSave(s,{...s,cards:cards.filter(x=>x.id!=='c1')},new Set(['c1'])));assert.throws(()=>assertLockedSave(s,{...s,squad:['c1']},new Set(['c1'])));assertLockedSave(s,s,new Set(['c1']));
console.log('V42 rule tests passed: price bands, specials, filters, tax, increments, duration, inventory and locked save guards');
