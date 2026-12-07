import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {offlineQuote,offlineBands,quote,quicksellValue,cardKind} from '../server/v42/rules.mjs';
import {originalCatalog} from '../server/v40/roster.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),config=JSON.parse(readFileSync(new URL('../server/v42/config.json',import.meta.url),'utf8'));
let prices=0,minMargin=Infinity;const stats={};
for(const p of originalCatalog(source).DATA.byId.values()){
 const price=offlineQuote(p,config),resale=quicksellValue(p,config,{tradeable:true,type:p.type||'common'}),k=cardKind(p),[,lo,hi]=offlineBands.find(row=>p.ovr<=row[0]);
 assert(price>resale,p.id+' quicksell');assert(Number.isSafeInteger(price));if(k==='standard')assert(price>=lo&&price<=hi,p.id+' band');prices++;minMargin=Math.min(minMargin,price-resale);if(k==='standard'&&p.ovr===86){stats.min=Math.min(stats.min??Infinity,price);stats.max=Math.max(stats.max??0,price);stats.count=(stats.count||0)+1;}
}
for(let r=1;r<=99;r++){const p={ovr:r,pos:'ST',rarity:r<70?'bronze':r<75?'silver':'gold',type:'rare',stats:{PAC:99,SHO:99,PAS:99,DRI:99,DEF:99,PHY:99}},[,lo,hi]=offlineBands.find(x=>r<=x[0]);assert(offlineQuote(p,config)>=lo&&offlineQuote(p,config)<=hi);if(r===86)assert(offlineQuote(p,config)<=40000);}
console.log('V4665 price bands',JSON.stringify({prices,minMargin,gold86:stats}));
