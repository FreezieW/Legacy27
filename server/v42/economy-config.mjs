// One public, server-owned configuration; no per-account probabilities.
export const SCALE=1000000;
const make=(id,name,cost,count,rare,rarity,min,max,rating=null,totw=0,icon=0)=>Object.freeze({id,name,cost,count,rare,rarity,min,max,rating,totw,icon,hero:null,desc:count+' Spieler · mindestens '+rare+' selten'});
export const PACKS=Object.freeze([
 make('bronze','BRONZE PACK',400,3,1,'bronze',1,69),
 make('premium-bronze','PREMIUM BRONZE PACK',750,5,2,'bronze',1,69),
 make('silver','SILVER PACK',2500,3,1,'silver',70,74),
 make('premium-silver','PREMIUM SILVER PACK',3750,5,2,'silver',70,74),
 make('gold','GOLD PACK',5000,3,1,'gold',75,99,[1000000,500000,150000,50000,15000,2000],10000,1000),
 make('premium','PREMIUM GOLD PACK',7500,5,2,'gold',75,99,[1000000,750000,250000,100000,30000,5000],20000,2500)
]);
// Earned standard packs retain their original probabilities, regardless of purchase odds.
export const LEGACY_REWARD_PACKS=Object.freeze(PACKS.map(p=>p.id==='gold'?Object.freeze({...p,rating:[1000000,250000,50000,10000,3000,500],totw:2000,icon:100}):p.id==='premium'?Object.freeze({...p,rating:[1000000,400000,100000,30000,8000,1000],totw:5000,icon:300}):p));
export const RATING_THRESHOLDS=Object.freeze([75,80,83,85,87,90]);
export const ICON_GROUPS=Object.freeze([[85,87,60],[88,89,25],[90,91,10],[92,93,4],[94,99,1]]);
export const HERO_GROUPS=Object.freeze([[85,85,35],[86,86,30],[87,87,20],[88,88,10],[89,89,5]]);
export const FRIENDLY_PAIR_LIMIT=1;
export const AVAILABILITY=Object.freeze({
 SBCNEYMARFB:{channels:['sbc','market'],tradeable:true},SBCCOUTINHOHERO:{channels:['sbc','market'],tradeable:true}
});
export function kind(p){
 const key=String(p?.rarity||'').toLowerCase(),type=String(p?.type||'').toLowerCase();
 if(key==='icon'||type==='icon')return 'icon';if(key==='hero'||type==='hero')return 'hero';
 if([key,type].some(x=>['totw','inform','if'].includes(x)))return 'totw';
 if(['bronze','silver','gold'].includes(key)&&['','common','rare','standard','bronze','silver','gold'].includes(type))return 'standard';
 return 'promo';
}
export function availability(p,now=Date.now()){
 const k=kind(p);if(k==='totw'&&p?.totwNumber){const from=Date.parse(p.packFrom),until=Date.parse(p.packUntil);const valid=Number.isFinite(from)&&Number.isFinite(until)&&from<until;const released=valid&&now>=from;return {channels:released?(now<until?['pack','market']:['market']):[],tradeable:released,active:released};}
 if(p?.rarity==='founding-legends'||p?.type==='founding-legends')return {channels:['pick'],tradeable:false,active:false};
 const label=[p?.id,p?.type,p?.rarity,p?.promo,p?.event].map(x=>String(x||'').toLowerCase()).join(' ');
 if(/^V46FB_/.test(p?.id||'')&&['season','objective','sbc'].includes(p.rewardChannel)){return {channels:[p.rewardChannel],tradeable:false,active:now>=Date.parse(p.releaseAt)&&now<Date.parse(p.expiresAt)};}
 if(/forgotten[\s_-]*ballers/.test(label)){const rule=AVAILABILITY[p?.id];return {channels:['season','objective','sbc'].filter(x=>!rule||rule.channels.includes(x)),tradeable:false,active:!!rule&&rule.released===true&&(!rule.from||now>=Date.parse(rule.from))&&(!rule.until||now<Date.parse(rule.until))};}
 if(p?.rarity==='pro')return {channels:[],tradeable:false,active:false};
 const rule=AVAILABILITY[p?.id]||(k==='standard'||k==='totw'||k==='icon'||k==='hero'?{channels:['pack','market'],tradeable:true}:{channels:[],tradeable:false});
 return {...rule,active:(!rule.from||now>=Date.parse(rule.from))&&(!rule.until||now<Date.parse(rule.until))};
}
export function matchReward(score,online=false,side=0,shootout=null){
 const a=score[side],b=score[1-side],result=shootout||score,x=result[side],y=result[1-side];
 if(![a,b,x,y].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid server score');
 const base=online?(x>y?600:x===y?450:350):(x>y?450:x===y?350:250),goalBonus=Math.min(125,a*25);
 return {base,goalBonus,total:base+goalBonus};
}
// V46.5.3 only for newly started competitive matches; legacy friendlies and proofs retain matchReward.
export function competitiveMatchReward(score,online=false,side=0,shootout=null){
 const a=score[side],b=score[1-side],result=shootout||score,x=result[side],y=result[1-side];
 if(![a,b,x,y].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid server score');
 const base=online?(x>y?1600:x===y?1100:750):(x>y?1400:x===y?900:600);
 const goalBonus=Math.min(500,a*100),cleanSheetBonus=x>y&&b===0?200:0;
 return {base,goalBonus,cleanSheetBonus,total:base+goalBonus+cleanSheetBonus};
}
export function quickValue(p,c,card,legacyHero){
 if(card&&card.tradeable!==true)return 0;
 const k=kind(p),rare=(card?.type??p?.type)==='rare',r=p.ovr;
 if(p.rarity==='founding-legends'||p.type==='founding-legends'||p.rarity==='pro'||/forgotten[\s_-]*ballers/i.test([p.id,p.rarity,p.type,p.promo,p.event].join(' ')))return 0;
 if(k==='icon')return 5000;if(k==='hero')return legacyHero(p,c);if(k==='totw'||k==='promo')return 2500;
 if(r<70)return rare?30:15;if(r<75)return rare?100:50;if(r<80)return rare?250:150;if(r<83)return rare?350:200;if(r<85)return rare?450:300;if(r<87)return rare?550:400;if(r<90)return rare?700:500;return rare?800:600;
}
