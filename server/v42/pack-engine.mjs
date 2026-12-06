import {randomInt} from 'node:crypto';
import {totwStatus} from '../v461/totw.mjs';
import {PACKS,SCALE,RATING_THRESHOLDS,ICON_GROUPS,HERO_GROUPS,kind,availability} from './economy-config.mjs';
// First choose a rating, then an equiprobable player of that rating.
const weight=(rating,min)=>Math.pow(.55,rating-min);
function bucket(players,min,max){
 const by=new Map();for(const p of players)if(p.ovr>=min&&p.ovr<=max){if(!by.has(p.ovr))by.set(p.ovr,[]);by.get(p.ovr).push(p);}
 const entries=[...by].sort((a,b)=>a[0]-b[0]).map(([rating,players])=>({rating,players,weight:weight(rating,min)}));// Preserve descending rating mass AND descending per-player odds even in uneven pools.
 for(let i=1;i<entries.length;i++){const a=entries[i-1],b=entries[i];b.weight=Math.min(b.weight,a.weight*weight(b.rating,a.rating)*Math.min(1,b.players.length/a.players.length));}
 const total=entries.reduce((s,e)=>s+e.weight,0);
 return entries.map(e=>({...e,p:e.weight/total}));
}
function pick(entries,u){let r=u();for(const e of entries){r-=e.p;if(r<0)return e;}return entries.at(-1);}
const cryptoUnit=()=>randomInt(0,2**48-1)/2**48;
const index=(n,u)=>Math.min(n-1,Math.floor(u()*n));
const choose=(b,u)=>{const e=pick(b,u);if(!e)throw Error('Pack unavailable: catalog conflicts');return e.players[index(e.players.length,u)];};
const bands=RATING_THRESHOLDS.map((lo,i)=>[lo,(RATING_THRESHOLDS[i+1]??100)-1]);
function bandOf(r){return bands.findIndex(([lo,hi])=>r>=lo&&r<=hi);}
export function conditional(players,groups){
 const missing=[],entries=[];
 for(const [lo,hi,percent] of groups){const b=bucket(players,lo,hi);if(!b.length){missing.push([lo,hi,percent]);continue;}for(const e of b)entries.push({...e,p:e.p*percent/100});}
 return {missing,entries};
}
export function compilePackEngine(players,{now=Date.now(),specs=PACKS}={}){
 const unique=[...new Map(players.map(p=>[p.id,p])).values()];
 const pool=unique.filter(p=>availability(p,now).active&&availability(p,now).channels.includes('pack'));
 const standard=pool.filter(p=>kind(p)==='standard'),icons=pool.filter(p=>kind(p)==='icon'),heroes=pool.filter(p=>kind(p)==='hero'),totw=pool.filter(p=>kind(p)==='totw');
 const iconPlan=conditional(icons,ICON_GROUPS),heroPlan=conditional(heroes.filter(p=>p.ovr<=89),HERO_GROUPS),plans=new Map();
 for(const spec of specs){
  const issues=[],normal=bucket(standard,spec.min,spec.max);let rows=[],events=[];
  if(!normal.length)issues.push('Keine Standardkarten in der Qualitätsstufe.');
  if(spec.rating){
   const caps=spec.rating.map((n,i)=>(n-(spec.rating[i+1]||0))/SCALE),free=[...caps];
   const reserve=(e,p,k)=>{const i=bandOf(e.rating);if(i<0){issues.push(k+' rating outside gold range');return;}free[i]-=p;events.push({p,entry:e,kind:k,band:i});};
   if(spec.icon){if(iconPlan.missing.length)issues.push('Icon-Ratinggruppen fehlen: '+iconPlan.missing.map(([lo,hi])=>lo+'–'+hi).join(', ')+'.');for(const e of iconPlan.entries)reserve(e,e.p*spec.icon/SCALE,'icon');}
   if(spec.hero){if(heroPlan.missing.length)issues.push('Hero-Ratinggruppen fehlen: '+heroPlan.missing.map(([lo,hi])=>lo+'–'+hi).join(', ')+'.');for(const e of heroPlan.entries)reserve(e,e.p*spec.hero/SCALE,'hero');}
   // A future promo can reserve an explicit per-pack rate via the same allocator.
   for(const [special,rate,candidates] of [['totw',spec.totw,totw],['promo',spec.promo||0,pool.filter(p=>kind(p)==='promo')]]){
    if(!rate)continue;
    const t=bucket(candidates,75,99);if(!t.length)issues.push('Keine packbare '+special.toUpperCase()+'-Karte im Katalog.');
    let remaining=rate/SCALE,eligible=t.filter(e=>free[bandOf(e.rating)]>1e-14);
    while(remaining>1e-13&&eligible.length){
     const total=eligible.reduce((s,e)=>s+e.weight,0),byBand=new Map();
     for(const e of eligible){const i=bandOf(e.rating);byBand.set(i,(byBand.get(i)||0)+remaining*e.weight/total);}
     const capped=[...byBand].filter(([i,p])=>p>free[i]+1e-14).map(([i])=>i);
     if(!capped.length){for(const e of eligible)reserve(e,remaining*e.weight/total,special);remaining=0;break;}
     for(const i of capped){const es=eligible.filter(e=>bandOf(e.rating)===i),w=es.reduce((s,e)=>s+e.weight,0),mass=Math.max(0,free[i]);for(const e of es)reserve(e,mass*e.weight/w,special);remaining-=mass;}
     eligible=eligible.filter(e=>!capped.includes(bandOf(e.rating)));
    }
    if(remaining>1e-12&&t.length)issues.push(special.toUpperCase()+'-Masse passt nicht in Ratinggrenzen.');
   }
   for(let i=0;i<bands.length;i++){
    const [lo,hi]=bands[i],b=bucket(standard,lo,hi);
    if(free[i]<-1e-12)issues.push('Spezialkarten überschreiten Ratinggrenze '+lo+'+.');
    else if(free[i]>1e-12){if(!b.length)issues.push('Keine Standardkarte für Ratingband '+lo+'–'+hi+'.');else for(const e of b)events.push({p:free[i]*e.p,entry:e,kind:'standard',band:i});}
   }
   if(!bucket(standard,75,79).length)issues.push('75–79-Füllkarten fehlen.');
   if(Math.abs(events.reduce((s,e)=>s+e.p,0)-1)>1e-9)issues.push('Gemeinsame Wahrscheinlichkeitsmasse unvollständig.');
   rows=RATING_THRESHOLDS.map((r,i)=>({rating:r,target:spec.rating[i]/SCALE*100,probability:issues.length?null:spec.rating[i]/SCALE*100}));
  }else if(normal.length){
   rows=normal.map(e=>({rating:e.rating,probability:(1-Math.pow(1-normal.filter(x=>x.rating>=e.rating).reduce((s,x)=>s+x.p,0),spec.count))*100}));
  }
  plans.set(spec.id,{spec,normal,events,low:bucket(standard,75,79),issues,available:issues.length===0,rating:rows,types:{totw:issues.length?null:spec.totw/SCALE*100,icon:issues.length?null:spec.icon/SCALE*100,hero:spec.hero&&issues.length?null:(spec.hero||0)/SCALE*100,promo:spec.promo&&issues.length?null:(spec.promo||0)/SCALE*100},targets:{totw:spec.totw/SCALE*100,icon:spec.icon/SCALE*100,hero:spec.hero==null?null:spec.hero/SCALE*100,promo:(spec.promo||0)/SCALE*100}});
 }
 function open(id,u=cryptoUnit){
  const p=plans.get(id);if(!p)throw Error('Invalid economy action');if(!p.available)throw Error('Pack unavailable: catalog conflicts');
  const spec=p.spec,result=[];
  if(spec.rating){const e=pick(p.events,u);const player=e.entry.players[index(e.entry.players.length,u)];result.push({player,type:e.kind==='standard'?'rare':e.kind});}
  while(result.length<spec.count){const player=choose(spec.rating?p.low:p.normal,u);result.push({player,type:result.length<spec.rare?'rare':'common'});}
  for(let i=result.length-1;i>0;i--){const j=index(i+1,u);[result[i],result[j]]=[result[j],result[i]];}
  return result;
 }
 function earned(spec,u=cryptoUnit){
  if(spec.type==='legends'||spec.id==='legends'){
   const b=bucket([...icons,...heroes],85,99);return Array.from({length:spec.count},()=>{const player=choose(b,u);return {player,type:kind(player)};});
  }
  const lo=spec.min,hi=spec.rarity==='bronze'?69:spec.rarity==='silver'?74:99,b=bucket(standard,lo,hi);
  if(!b.length)throw Error('Pack unavailable: catalog conflicts');
  return Array.from({length:spec.count},(_,i)=>({player:choose(b,u),type:spec.seasonReward?i<(spec.rare||0)?'rare':'common':i===0?'rare':'common'}));
 }
 const publicOdds=(statusNow=now)=>({version:'V46.1',totw:totwStatus(statusNow),packs:[...plans.values()].map(({spec,available,issues,rating,types,targets})=>({...spec,available,issues,ratingOdds:rating,types,targets})),
 icon:{groups:ICON_GROUPS,missing:iconPlan.missing,available:iconPlan.missing.length===0},hero:{groups:HERO_GROUPS,missing:heroPlan.missing,available:heroPlan.missing.length===0,general:null,reason:'Keine kompatible bisherige Packwahrscheinlichkeit; Standardpacks enthalten derzeit keine Heroes.'}});
 return {plans,open,earned,publicOdds,iconPlan,heroPlan,pool};
}
