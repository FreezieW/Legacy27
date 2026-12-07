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
export function offlineQuoteV4653(p,c){
 const prior=quote(p,c);
 if(quality(p)!=='gold'||p.ovr>=87)return prior;
 const percent=p.ovr<80?15:p.ovr<83?12:p.ovr<85?10:5;
 const resale=quicksellValue(p,c,{tradeable:true,type:p.type||'common'});
 return Math.max(resale+1,Math.round(prior*(100-percent)/100));
}
// V46.6.5 offline price bands. Online quote, limits and quicksell unchanged.
export const offlineBands=Object.freeze([[69,150,350],[70,350,450],[71,400,500],[72,450,600],[73,550,700],[74,650,800],[76,800,1500],[78,1500,2500],[79,2500,3500],[80,3500,5000],[81,5000,7000],[82,7000,10000],[83,10000,15000],[84,15000,20000],[85,20000,30000],[86,30000,40000],[87,40000,55000],[88,55000,75000],[89,75000,100000],[90,100000,140000],[91,140000,190000],[92,190000,260000],[93,260000,350000],[94,350000,470000],[95,470000,630000],[96,630000,850000],[97,850000,1150000],[98,1150000,1500000],[99,1500000,2000000]].map(Object.freeze));
export function offlineQuote(p,c){
 if(!p||!Number.isInteger(p.ovr)||p.ovr<1||p.ovr>99)throw Error('Invalid catalog rating');
 const [,lo,hi]=offlineBands.find(b=>p.ovr<=b[0]),s=p.stats||{},keys=p.pos==='TW'?['DIV','HAN','KIC','REF','SPD','POS']:['PAC','SHO','PAS','DRI','DEF','PHY'];
 const mean=keys.reduce((sum,k)=>sum+(Number(s[k])||p.ovr),0)/keys.length;
 const role=Number(s[p.pos==='TW'?'REF':['IV','LV','RV','ZDM'].includes(p.pos)?'DEF':['ST','LF','RF','LM','RM'].includes(p.pos)?'SHO':'PAS'])||p.ovr;
 const demand=clamp(.42+(mean-p.ovr)*.026+(role-p.ovr)*.018+(p.type==='rare'?.16:0)+(p.pos==='TW'?0:((Number(s.PAC)||p.ovr)-p.ovr)*.013),0,1);
 const normal=lo+(hi-lo)*demand,k=cardKind(p);
 const factor=k==='totw'?1.26+.18*demand:k==='hero'?1.40+.25*demand:k==='icon'?1.65+.35*demand:k==='promo'?1.25+.25*demand:1;
 const resale=quicksellValue(p,c,{tradeable:true,type:p.type||'common'}),floor=Math.ceil((resale+1)/50)*50;
 if(k==='standard'&&floor>hi)throw Error('Offline standard band below quicksell');
 const value=Math.max(lo,floor,Math.round(normal*factor/50)*50);
 return Math.min(c.maxPrice,k==='standard'?Math.min(hi,value):value);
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
