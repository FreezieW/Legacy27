import {patchV488Positions} from '../v488/positions.mjs';
// Load the original catalog and chemistry calculation, not client-supplied ratings.
import {expandCatalog} from '../v451/catalog.mjs';
import {expandTotwCatalog} from '../v461/totw.mjs';
import {expandForgottenCatalog} from '../v46/catalog.mjs';
import {expandFoundingCatalog,foundingChemistry} from '../v462/catalog.mjs';
export function originalCatalog(verifiedOriginal){
 verifiedOriginal=foundingChemistry(expandFoundingCatalog(expandForgottenCatalog(expandTotwCatalog(expandCatalog(verifiedOriginal)))));
 verifiedOriginal=patchV488Positions(verifiedOriginal);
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
// The existing club builder and offline modes allow out-of-position players and
// separate owned card instances of the same catalog player. Chemistry is unchanged.
export class LineupError extends Error{constructor(reason,message){super(message);this.name='LineupError';this.reason=reason;}}
const bad=(reason,message)=>{throw new LineupError(reason,message);};
export function resolveLineup(catalog,state,{repair=false,locked=new Set()}={}){
 if(!state||!Array.isArray(state.cards))bad('inventory','Dein Verein konnte nicht vollständig geladen werden.');
 if(!Array.isArray(state.squad)||state.squad.length!==11||state.squad.some(x=>x===null||x===undefined||x===''))bad('incomplete','Deine Startelf enthält weniger als elf Spieler.');
 if(!Object.hasOwn(catalog.DATA.formations,state.formation))bad('formation','Deine gespeicherte Formation ist nicht verfügbar.');
 const byId=new Map(),byInstance=new Map(),byPlayer=new Map();
 const add=(map,key,card)=>{if(typeof key!=='string'||!key)return;const a=map.get(key)||[];a.push(card);map.set(key,a);};
 for(const c of state.cards){if(!c)continue;add(byId,c.id,c);add(byInstance,c.instanceId,c);add(byPlayer,c.playerId,c);}
 const used=new Set(),instances=new Set();
 const cards=state.squad.map((ref,i)=>{
  if(typeof ref!=='string')bad('reference','Startelf, Position '+(i+1)+': ungültiger Kartenverweis.');
  let hits=byId.get(ref)||[];
  if(!hits.length&&repair){hits=[...new Set([...(byInstance.get(ref)||[]),...(byPlayer.get(ref)||[])])];}
  if(hits.length!==1)bad(hits.length?'ambiguous':'missing',hits.length?'Startelf, Position '+(i+1)+': Kartenverweis ist nicht eindeutig.':'Ein Spieler deiner Startelf befindet sich nicht mehr in deinem Verein (Position '+(i+1)+').');
  const c=hits[0];
  if(typeof c.id!=='string'||used.has(c.id)||c.instanceId&&instances.has(c.instanceId))bad('duplicate','Deine Startelf enthält dieselbe Karteninstanz mehrfach.');
  if(locked.has(c.id))bad('locked','Ein Spieler deiner Startelf ist auf dem Transfermarkt gesperrt.');
  if(!catalog.DATA.byId.has(c.playerId))bad('catalog','Startelf, Position '+(i+1)+': Spieler ist im Spielerkatalog nicht verfügbar.');
  used.add(c.id);if(c.instanceId)instances.add(c.instanceId);return c;
 });
 const squad=cards.map(c=>c.id);
 return {cards,squad,raw:cards.map(c=>catalog.DATA.byId.get(c.playerId)),changed:squad.some((id,i)=>id!==state.squad[i])};
}
// Called under the same market transaction lock as inventory mutations. Never
// reconstruct ownership from a client claim or change the inventory itself.
export async function verifyOwnedLineup(c,user,catalog,state,locked=new Set()){
 const lineup=resolveLineup(catalog,state,{repair:true,locked});
 const rows=(await c.query('SELECT instance_id::text,card_id,player_id FROM legacy_v42_instances WHERE owner_id=$1 AND retired_at IS NULL AND card_id=ANY($2::text[])',[user,lineup.squad])).rows;
 const verified=new Map(rows.map(r=>[r.card_id,r]));
 for(const card of lineup.cards){const r=verified.get(card.id);if(!r||r.instance_id!==card.instanceId||r.player_id!==card.playerId)bad('ownership','Ein Spieler deiner Startelf konnte nicht als Besitz deines Vereins bestätigt werden.');}
 return lineup.changed?{...state,squad:lineup.squad}:state;
}
export function rosterFromState(catalog,state){
 const {raw}=resolveLineup(catalog,state);
 const chemistry=catalog.chemistry.chemistryDetails(raw,state.formation);
 const players=raw.map((p,i)=>{
   const x=catalog.chemistry.effectiveMatchPlayer(p,chemistry.perPlayer[i]);
   const keys=['id','first','last','pos','ovr','stats','skills','weakFoot','foot','height','weight','skin','hair','shirt','boot','model','nation','club','league','rarity','type','matchChemistry','matchChemistryFactor'];
   return Object.fromEntries(keys.filter(k=>x[k]!==undefined).map(k=>[k,x[k]]));
 });
 return {formation:state.formation,players,chemistry:chemistry.total,autoSwitch:state.settings?.autoSwitch!==false};
}
