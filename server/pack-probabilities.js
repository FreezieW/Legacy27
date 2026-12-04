import {REWARD_PACKS} from '../public/reward-config.js';
import {randomInt,randomUUID} from 'node:crypto';
import {generatedCard,FORMATIONS} from '../public/modes.js';
export const VERSION='12.0.0-odds.1';
const make=(id,name,price,count,rare,tier,thresholds,odds,special={})=>Object.freeze({id,name,price,count,rare,tier,thresholds,odds,special});
export const STORE_PACKS=Object.freeze({
 bronze:make('bronze','Bronze Pack',400,3,1,'bronze',[45,60,63,64],[1,.5,.15,.05]),
 premiumBronze:make('premiumBronze','Premium Bronze Pack',750,4,2,'bronze',[45,60,63,64],[1,.7,.3,.1]),
 silver:make('silver','Silber Pack',2500,3,1,'silver',[65,70,73,74],[1,.4,.1,.03]),
 premiumSilver:make('premiumSilver','Premium Silber Pack',3750,4,2,'silver',[65,70,73,74],[1,.6,.2,.07]),
 gold:make('gold','Gold Pack',5000,3,1,'gold',[75,80,83,85,87,90],[1,.25,.05,.01,.003,.0005],{totw:.0015,icon:.00005}),
 premiumGold:make('premiumGold','Premium Gold Pack',7500,4,2,'gold',[75,80,83,85,87,90],[1,.4,.1,.03,.008,.001],{totw:.004,icon:.00015})
});
// Effective opportunity count weights rares more than commons. Preserve V12 store models exactly.
export const PACKS=Object.freeze({...STORE_PACKS,...Object.fromEntries(REWARD_PACKS.map(([id,name,count,rare])=>{const effective=rare+(count-rare)*.25,base=rare>=2?STORE_PACKS.premiumGold:STORE_PACKS.gold,exponent=rare>=2?1+6*(1-Math.exp(-Math.max(0,effective-2.5)/6)):Math.max(1.05,effective/1.5),boost=p=>1-Math.pow(1-p,exponent);return [id,{...make(id,name,0,count,rare,'gold',base.thresholds,base.odds.map(boost),Object.fromEntries(Object.entries(base.special).map(([k,p])=>[k,boost(p)]))),rewardOnly:true}]}))});
export const WEIGHT={regular:.48,special:.60,filler:.44};
export const SPECIALS={
 totw:{label:'TOTW',start:Date.parse('2026-12-04T00:00:00Z'),end:Date.parse('2026-12-11T00:00:00Z'),bands:[[75,79,.4],[80,82,.35],[83,84,.17],[85,86,.06],[87,88,.016],[89,90,.0035],[91,99,.0005]],max:94,animation:'totw'},
 icon:{label:'Icon',start:Date.parse('2026-12-04T00:00:00Z'),end:Infinity,bands:[[85,87,.55],[88,89,.30],[90,91,.12],[92,93,.025],[94,95,.0045],[96,99,.0005]],max:97,animation:'icon'}
};
const positions=FORMATIONS['4-3-3'].positions;
const catalog=[];
function build(kind,min,max,n){
 for(let rating=min;rating<=max;rating++)for(let i=0;i<n;i++){
  const seed='v12:'+kind+':'+rating+':'+i,pos=positions[(rating+i*3)%11],raw=generatedCard(seed,pos,rating,0);
  const stats=Object.fromEntries(Object.entries(raw.stats).map(([k,v])=>[k,Math.max(20,Math.min(99,v+rating-raw.rating))]));
  catalog.push({...raw,id:seed,playerKey:seed,position:pos,rating,stats,tier:kind==='regular'?(rating<65?'bronze':rating<75?'silver':'gold'):'special',variant:kind==='regular'?'base':kind,rare:kind!=='regular'||i%2===0,club:kind==='icon'?'Legacy Icons':raw.club,league:kind==='icon'?'Icons':raw.league})
 }
}
build('regular',45,94,12);build('totw',75,94,2);build('icon',85,97,2);
export const CATALOG=Object.freeze(catalog.map(c=>Object.freeze(c)));
const group=(items)=>{const m=new Map();for(const c of items){const key=c.rating;if(!m.has(key))m.set(key,[]);m.get(key).push(c)}return m};
const pools={regular:{rare:group(CATALOG.filter(c=>c.variant==='base'&&c.rare)),common:group(CATALOG.filter(c=>c.variant==='base'&&!c.rare))},totw:group(CATALOG.filter(c=>c.variant==='totw')),icon:group(CATALOG.filter(c=>c.variant==='icon'))};
function weightedRatings(map,min,max,decay){const available=[...map.keys()].filter(r=>r>=min&&r<=max).sort((a,b)=>a-b);const weights=available.map(r=>Math.exp(-decay*(r-min))),sum=weights.reduce((a,b)=>a+b,0);return available.map((rating,i)=>({rating,p:weights[i]/sum}))}
function choose(items,u){let running=0;for(const x of items){running+=x.p;if(u<running)return x}return items.at(-1)}
const capFor=t=>t==='bronze'?64:t==='silver'?74:94;
const idxFor=(pack,r)=>pack.thresholds.findLastIndex(t=>r>=t);
export function compile(id,now=Date.now(),availability=null){
 const pack=PACKS[id];if(!pack)throw Error('Unbekanntes Pack');
 const mass=pack.odds.map((p,i)=>p-(pack.odds[i+1]||0)),special=[],specialOdds={};
 for(const [type,prob] of Object.entries(pack.special)){
  const s=SPECIALS[type];if(!s||now<s.start||now>=s.end)continue;
  const source=availability?.[type]??pools[type];if(!source?.size)continue;
  const bands=s.bands.map(([lo,hi,p])=>({lo,hi,p,ratings:weightedRatings(source,lo,hi,WEIGHT.special)})).filter(b=>b.ratings.length);
  const sum=bands.reduce((a,b)=>a+b.p,0);if(!sum)continue;
  const candidates=bands.flatMap(b=>b.ratings.map(r=>({type,rating:r.rating,p:prob*b.p/sum*r.p,pool:source.get(r.rating)})));
  // If a future promo lacks lower bands, cap its overall rate only as much as
  // needed to preserve every advertised cumulative rating target.
  const byBin=mass.map((_,i)=>candidates.filter(x=>idxFor(pack,x.rating)===i).reduce((a,b)=>a+b.p,0));
  let scale=1;for(let i=0;i<mass.length;i++)if(byBin[i]>0)scale=Math.min(scale,Math.max(0,mass[i]/byBin[i]));
  for(const x of candidates){x.p*=scale;if(x.p>0){mass[idxFor(pack,x.rating)]-=x.p;special.push(x)}}
  if(scale>0)specialOdds[type]=prob*scale;
 }
 const events=[...special];for(let i=0;i<mass.length;i++){if(mass[i]<-1e-10)throw Error('Inconsistent pack probabilities');const lo=pack.thresholds[i],hi=(pack.thresholds[i+1]??(capFor(pack.tier)+1))-1;const ratings=weightedRatings(pools.regular.rare,lo,hi,WEIGHT.regular);if(mass[i]>1e-12&&!ratings.length)throw Error('Missing regular rating band');for(const r of ratings)if(mass[i]>0)events.push({type:'regular',rating:r.rating,p:mass[i]*r.p,pool:pools.regular.rare.get(r.rating)})}
 let total=0;for(const event of events){total+=event.p;event.end=total;const min=pack.thresholds[0],max=Math.min(event.rating,capFor(pack.tier),pack.tier==='gold'?79:event.rating);event.fillers={};for(const kind of ['rare','common']){const map=pools.regular[kind];event.fillers[kind]=weightedRatings(map,min,max,WEIGHT.filler).map(r=>({...r,pool:map.get(r.rating)}))}}if(Math.abs(total-1)>1e-9)throw Error('Probability mass mismatch');events.at(-1).end=1;
 const displayed=pack.thresholds.map((rating,i)=>({rating,probability:events.filter(e=>e.rating>=rating).reduce((s,e)=>s+e.p,0),target:pack.odds[i]}));
 return {pack,events,displayed,specialOdds,version:pack.rewardOnly?'13.0.0-rewards.1':VERSION}
}
export function eventAt(model,u){let lo=0,hi=model.events.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(u<model.events[mid].end)hi=mid;else lo=mid+1}return model.events[lo]}
export const secureRandom=()=>randomInt(0,2**48-1)/(2**48-1);
const cached=new Map();
export function modelFor(id,now=Date.now()){const active=Object.entries(SPECIALS).filter(([,s])=>now>=s.start&&now<s.end).map(([k])=>k).join(','),key=id+':'+active;if(!cached.has(key))cached.set(key,compile(id,now));return cached.get(key)}
export function packInfo(id,now=Date.now()){const {pack,displayed,specialOdds,version}=modelFor(id,now);const {special,odds,...visible}=pack;return {...visible,description:pack.count+' Spieler · '+pack.rare+' selten · '+pack.tier,probabilities:displayed.map(x=>({rating:x.rating,probability:x.probability})),activeSpecials:Object.entries(specialOdds).map(([id,p])=>({id,label:SPECIALS[id].label,probability:p})),version}}
// Same sampler used by real draws and simulations. Scratch array avoids
// allocation in statistical tests; no account or database access.
export function samplePack(model,random=secureRandom,out=[]){
 const e=eventAt(model,random()),take=a=>a[Math.min(a.length-1,Math.floor(random()*a.length))];
 out[0]=take(e.pool);for(let i=1;i<model.pack.count;i++){const kind=i<model.pack.rare?'rare':'common';out[i]=take(choose(e.fillers[kind],random()).pool)}out.length=model.pack.count;return out
}
export function drawPack(id,{now=Date.now(),random=secureRandom,uuid=randomUUID,tradeable=true}={}){
 return samplePack(modelFor(id,now),random).map(c=>({...c,id:uuid(),tradeable,unassigned:true}))
}
export function quickSell(c){if(c.tradeable===false)return 0;const r=c.rating,range=(lo,hi,a,b)=>Math.round(a+(b-a)*Math.max(0,Math.min(1,(r-lo)/(hi-lo))));if(c.variant==='totw')return range(75,94,2500,5000);if(c.variant==='icon')return range(85,97,8000,15000);if(r<65)return c.rare?range(45,64,25,40):range(45,64,10,20);if(r<75)return c.rare?range(65,74,100,175):range(65,74,50,100);if(r>=90)return range(90,99,900,1200);if(r>=85)return range(85,89,650,900);return c.rare?range(75,84,350,650):range(75,84,200,350)}
export const cardIdentity=c=>c.playerKey||[c.name,c.position,c.nation,c.club,c.rating,c.variant||'base'].join('|');
