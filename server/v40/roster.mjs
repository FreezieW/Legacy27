// Load the original catalog and chemistry calculation, not client-supplied ratings.
import {expandCatalog} from '../v451/catalog.mjs';
import {expandTotwCatalog} from '../v461/totw.mjs';
import {expandForgottenCatalog} from '../v46/catalog.mjs';
import {expandFoundingCatalog,foundingChemistry} from '../v462/catalog.mjs';
export function originalCatalog(verifiedOriginal){
 verifiedOriginal=foundingChemistry(expandFoundingCatalog(expandForgottenCatalog(expandTotwCatalog(expandCatalog(verifiedOriginal)))));
 const start=verifiedOriginal.indexOf('/* LEGACY27 REAL PLAYER CATALOG'),end=verifiedOriginal.indexOf('</script>',start);
 if(start<0||end<=start)throw Error('Missing V39 catalog');
 const window={};new Function('window',verifiedOriginal.slice(start,end))(window);
 const DATA=window.GameData;
 if(!DATA?.byId||!DATA.formations)throw Error('Invalid original catalog');
 const cs=verifiedOriginal.indexOf('const CHEM39_LINKS='),ce=verifiedOriginal.indexOf('// Automated chemistry verification',cs);
 if(cs<0||ce<=cs)throw Error('Missing original chemistry');
 const chemistry=new Function('DATA','clamp',verifiedOriginal.slice(cs,ce)+'\nreturn {chemistryDetails,effectiveMatchPlayer};')(DATA,(v,a,b)=>Math.max(a,Math.min(b,v)));
 return {DATA,chemistry};
}
export function rosterFromState(catalog,state){
 if(!state||!Array.isArray(state.cards)||!Array.isArray(state.squad)||state.squad.length!==11||new Set(state.squad).size!==11||!state.squad.every(x=>typeof x==='string'))throw Error('A complete eleven is required');
 if(!Object.hasOwn(catalog.DATA.formations,state.formation))throw Error('Invalid formation');
 const cards=new Map(state.cards.map(c=>[c.id,c]));
 const raw=state.squad.map(id=>catalog.DATA.byId.get(cards.get(id)?.playerId));
 if(raw.some(x=>!x)||raw[0].pos!=='TW'||new Set(raw.map(x=>x.id)).size!==11)throw Error('Invalid starting eleven');
 const chemistry=catalog.chemistry.chemistryDetails(raw,state.formation);
 const players=raw.map((p,i)=>{
   const x=catalog.chemistry.effectiveMatchPlayer(p,chemistry.perPlayer[i]);
   // Strip large photo assets from authority memory and network packets.
   const keys=['id','first','last','pos','ovr','stats','skills','weakFoot','foot','height','weight','skin','hair','shirt','boot','model','nation','club','league','rarity','type','matchChemistry','matchChemistryFactor'];
   return Object.fromEntries(keys.filter(k=>x[k]!==undefined).map(k=>[k,x[k]]));
 });
 return {formation:state.formation,players,chemistry:chemistry.total,autoSwitch:state.settings?.autoSwitch!==false};
}
