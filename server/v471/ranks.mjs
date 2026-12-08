// One immutable rank definition is shared by the authoritative economy and browser.
export const ORIGINAL_THRESHOLDS=Object.freeze([0,450,1050,1900,3000,4300,5800,7700,9900,12500,15500,19500]);
export const RANK_THRESHOLDS=Object.freeze(ORIGINAL_THRESHOLDS.map(x=>x*3));
// Weeks already completed before this release week keep their earned tier,
// even if an account has not logged in to materialize its pending reward.
export const FIRST_NEW_WEEK=Date.UTC(2026,11,7);
export function patchSquadBattleRanks(source){
 const start=source.indexOf('const SB_RANKS=['),end=source.indexOf('];',start);
 if(start<0||end<=start||source.indexOf('const SB_RANKS=[',start+1)>=0)throw Error('Missing unique Squad Battles rank table');
 const table=source.slice(start,end+2),values=[...table.matchAll(/\bat:(\d+)/g)].map(m=>Number(m[1]));
 const same=a=>values.length===a.length&&a.every((v,i)=>v===values[i]);
 if(same(ORIGINAL_THRESHOLDS))source=source.slice(0,start)+table.replace(/\bat:(\d+)/g,(_,n)=>'at:'+Number(n)*3)+source.slice(end+2);
 else if(!same(RANK_THRESHOLDS))throw Error('Unexpected Squad Battles rank table');
 const old='const reward=sbRank(sb.points);',replacement='const reward=sb.week<'+FIRST_NEW_WEEK+'?SB_RANKS.reduce((a,b)=>sb.points>=b.at/3?b:a,SB_RANKS[0]):sbRank(sb.points);';
 if(source.includes(replacement))return source;
 if(source.split(old).length!==2)throw Error('Missing unique Squad Battles weekly reward anchor');
 return source.replace(old,replacement);
}
