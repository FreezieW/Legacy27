// Compact, exact authoritative transaction delta. No client-owned values.
export function clubPatch(before,after,revision,locked){
 if(!Number.isSafeInteger(revision)||revision<1||before.cards.length!==after.cards.length||before.cards.some((c,i)=>c.id!==after.cards[i].id))return null;
 const fields={},cards=[];
 for(const k of Object.keys(after))if(k!=='cards'&&JSON.stringify(before[k])!==JSON.stringify(after[k]))fields[k]=after[k];
 if(Object.keys(before).some(k=>!Object.hasOwn(after,k)))return null;
 for(let i=0;i<after.cards.length;i++)if(JSON.stringify(before.cards[i])!==JSON.stringify(after.cards[i]))cards.push(after.cards[i]);
 return {baseRevision:revision-1,revision,fields,cards,locked:[...locked]};
}
// The current round's committed server history is enough to restore a missing
// played marker, never enough to invent an absent score or grant coins/points.
export function missingPlayed(state){
 const sb=state?.squadBattles;if(!sb||!Array.isArray(sb.history)||!Array.isArray(sb.opponents)||!Array.isArray(sb.played))return [];
 return sb.history.filter(h=>h.round===sb.round&&(!h.week||h.week===sb.week)&&sb.opponents.includes(h.club)&&!sb.played.includes(h.club)&&Array.isArray(h.score)&&h.score.length===2&&h.score.every(n=>Number.isSafeInteger(n)&&n>=0)&&Number.isSafeInteger(h.points)&&h.points>=0);
}
export function repairPlayed(state,receipts=[]){
 const sb=state?.squadBattles,missing=missingPlayed(state);if(!missing.length)return state;
 const played=new Set(sb.played);
 for(const h of missing){
  // Exact server-issued match ID is preferred. Legacy entries must uniquely
  // match a durable server receipt including score, points, opponent and time.
  const matches=receipts.filter(r=>r.battle?.club===h.club&&JSON.stringify(r.receipt?.score)===JSON.stringify(h.score)&&r.receipt?.matchAward?.total===h.points&&
   (h.matchId?r.id===h.matchId:!r.receipt.matchAward.matchId&&Number.isFinite(h.date)&&Math.abs(new Date(r.submitted_at||r.started_at).getTime()-h.date)<=300000&&(!r.battle.round||r.battle.round===h.round)));
  if(matches.length===1)played.add(h.club);
 }
 if(played.size===sb.played.length)return state;
 const next={...sb,played:[...played]},index=next.opponents.findIndex(c=>!played.has(c));if(index>=0)next.selected=index;return {...state,squadBattles:next};
}
