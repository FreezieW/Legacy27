import {quickValue} from './economy-config.mjs';
export function cardKind(p){
 const key=String(p.rarity||'').toLowerCase(),type=String(p.type||'').toLowerCase();
 if(key==='icon'||type==='icon')return 'icon';
 if(key==='hero'||type==='hero')return 'hero';
 if([key,type].some(x=>x==='totw'||x==='inform'||x==='if'))return 'totw';
 if(['bronze','silver','gold'].includes(key)&&['','common','rare','standard','bronze','silver','gold'].includes(type))return 'standard';
 return 'promo';
}
export function quality(p){return cardKind(p)==='standard'?(p.ovr<70?'bronze':p.ovr<75?'silver':'gold'):'special';}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function quote(p,c){
 if(!p||!Number.isInteger(p.ovr)||p.ovr<1||p.ovr>99)throw Error('Invalid catalog rating');
 const [,lo,hi]=c.bands.find(b=>p.ovr<=b[0]),s=p.stats||{};
 const keys=p.pos==='TW'?['DIV','HAN','KIC','REF','SPD','POS']:['PAC','SHO','PAS','DRI','DEF','PHY'];
 const mean=keys.reduce((a,k)=>a+(Number(s[k])||p.ovr),0)/keys.length;
 const pace=Number(s.PAC)||p.ovr, role=p.pos==='TW'?(Number(s.REF)||p.ovr):['IV','LV','RV','ZDM'].includes(p.pos)?(Number(s.DEF)||p.ovr):['ST','LF','RF','LM','RM'].includes(p.pos)?(Number(s.SHO)||p.ovr):(Number(s.PAS)||p.ovr);
 const demand=clamp(.24+(mean-p.ovr)*.035+(role-p.ovr)*.018+(p.pos==='TW'?0:(pace-p.ovr)*.023)+(p.type==='rare'?.13:0),0,1);
 let value=lo+(hi-lo)*demand;
 if(p.pos!=='TW'&&pace>=94&&p.ovr>=85)value*=1+clamp((pace-90)*.07,0,.65);
 const k=cardKind(p);
 if(k==='totw')value*=1.5+1.5*demand;
 if(k==='hero')value=Math.max(c.heroFloor,value*1.35);
 if(k==='icon')value=Math.min(c.iconCap,Math.max(c.iconFloor,value*1.8));
 if(k==='promo')value*=1.5;
 return Math.min(c.maxPrice,Math.max(lo,Math.round(value/50)*50));
}
// Offline-only quote. Keep the online quote, limits and all card/pack data unchanged.
export function offlineQuote(p,c){
 const prior=quote(p,c);
 if(quality(p)!=='gold'||p.ovr>=87)return prior;
 const percent=p.ovr<80?15:p.ovr<83?12:p.ovr<85?10:5;
 const resale=quicksellValue(p,c,{tradeable:true,type:p.type||'common'});
 return Math.max(resale+1,Math.round(prior*(100-percent)/100));
}
export function limits(p,c){const v=quote(p,c);return {min:Math.max(c.minimumPrice,Math.floor(v*c.onlineLowFactor/50)*50),max:Math.min(c.maxPrice,Math.ceil(v*c.onlineHighFactor/50)*50)};}
export function legacyHeroQuicksell(p,c){return Math.max(0,Math.min(Math.floor((Number(p.price)||0)*.35),Math.floor(limits(p,c).min*.5)));}
export function quicksellValue(p,c,card){return quickValue(p,c,card,legacyHeroQuicksell);}
export function net(price,c){return Math.floor(price*(100-c.taxPercent)/100);}
export function increment(price){return Math.max(50,Math.ceil(price*.01/50)*50);}
export function validateOffer(p,start,buy,hours,c){
 const {min,max}=limits(p,c);
 if(![start,buy].every(Number.isSafeInteger)||start<min||buy>max||buy<=start||!c.durations.includes(hours))throw Error('Invalid offer price or duration');
 return {start,buy,hours,net:net(buy,c)};
}
const norm=v=>String(v??'').trim().normalize('NFKC').toLowerCase();
export function matches(p,o,f={}){
 const q=norm(f.name);if(q&&!norm([p.first,p.last].join(' ')).includes(q))return false;
 for(const [key,value] of [['quality',quality(p)],['type',cardKind(p)],['position',p.pos],['nation',p.nation],['league',p.league],['club',p.club]])if(norm(f[key])&&norm(f[key])!==norm(value))return false;
 for(const [min,max,value] of [['minRating','maxRating',p.ovr],['minBid','maxBid',o.startPrice],['minBuy','maxBuy',o.buyPrice]]){
  for(const [k,op] of [[min,(v,n)=>v>=n],[max,(v,n)=>v<=n]])if(f[k]!==undefined&&f[k]!==''&&f[k]!==null){const n=Number(f[k]);if(!Number.isSafeInteger(n)||n<0||!Number.isFinite(value)||!op(value,n))return false;}
 }
 return true;
}
export function eligible(state,locked=new Set()){
 const squad=new Set(state?.squad||[]);return (state?.cards||[]).filter(c=>c.tradeable===true&&!squad.has(c.id)&&!locked.has(c.id));
}
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
export function assertLockedSave(before,after,locked){
 const old=new Map((before.cards||[]).map(c=>[c.id,c])),next=new Map((after.cards||[]).map(c=>[c.id,c]));
 for(const id of locked){const a=old.get(id),b=next.get(id);if(!a||!b||stable(a)!==stable(b)||(after.squad||[]).includes(id))throw Error('Listed card locked');}
}
