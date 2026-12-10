import {grindGroup} from '../v488/grind.mjs';
import {SEASON,start,end,active,released,period,nextReset,publicNews} from './config.mjs';
export const allowedModes=new Set(['squad','rivals','playoffs','finals']);
export const freshSeason=()=>({xp:0,levels:{},groups:{},sbcs:{},matchXp:{},processed:{}});
const fail=()=>{throw Error('Season action unavailable');};
const groups=release=>[SEASON.daily,SEASON.weekly,SEASON.milestones,...SEASON.objectives,grindGroup(release)].filter(Boolean);
const key=(g,now)=>g.id+'@'+period(g.id,now);
function qualifies(a,f={}){return !!a&&(!f.nation||a.nation===f.nation)&&(!f.club||a.club===f.club)&&(!f.positions||f.positions.includes(a.pos));}
export function progressValue(t,m){
 const f=t.filter||{},starters=m.stats.starters||[];if(f.starter&&starters.filter(p=>qualifies(p,f.starter)).length<(f.starter.count||1))return 0;
 const goals=(m.stats.goals||[]).filter(e=>qualifies(e.actor,f.actor)&&(!f.variant||e.variant===(f.variant==='low'?'lowDriven':f.variant)));
 switch(t.metric){
 case 'games':return 1;
 case 'wins':return m.result==='win'?1:0;
 case 'clean':return m.against===0?1:0;
 case 'saves':return m.stats.saves||0;
 case 'goals':return f.actor||f.variant?goals.length:m.goals;
 case 'scoringMatches':return goals.length?1:0;
 case 'assists':return (m.stats.assists||[]).filter(e=>qualifies(e.actor,f.actor)).length;
 case 'tackles':return (m.stats.tackles||[]).filter(e=>qualifies(e.actor,f.actor)).length;
 default:return 0;
 }
}
function addXp(s,n){const before=s.xp;s.xp=Math.min(SEASON.maxXp,s.xp+n);return s.xp-before;}
const row=(s,k)=>s.groups[k]??(s.groups[k]={counts:{},done:{},claims:{},groupDone:false,groupClaimed:false});
export function recordMatch(s,m,now,grindRelease){
 if(!active(now)||(Number.isFinite(m.startedAt)&&m.startedAt<start)||!allowedModes.has(m.mode)||m.regular!==true||typeof m.id!=='string'||s.processed[m.id]||!['win','draw','loss'].includes(m.result)||!Number.isSafeInteger(m.goals)||m.goals<0||!Number.isSafeInteger(m.against)||m.against<0||!m.stats)return {xp:0,matchXp:0,completed:[]};
 s.processed[m.id]=true;
 const before=s.xp,day=period('daily',now),used=s.matchXp[day]||0,grant=50;s.matchXp[day]=used+grant;addXp(s,grant);const completed=[];
 for(const g of groups(grindRelease)){
  if(g.id==='season-grind'&&!Number.isFinite(m.startedAt)||!released(g,now)||(Number.isFinite(m.startedAt)&&m.startedAt<Date.parse(g.release)))continue;
  const r=row(s,key(g,now));
  for(const t of g.tasks){if(r.done[t.id])continue;const n=progressValue(t,m);if(!Number.isSafeInteger(n)||n<0)continue;r.counts[t.id]=Math.min(t.target,(r.counts[t.id]||0)+n);if(r.counts[t.id]===t.target){r.done[t.id]=true;if(g.id!=='season-grind'){if(t.reward.xp)addXp(s,t.reward.xp);if(!t.reward.coins&&!t.reward.pack&&!t.reward.player)r.claims[t.id]=true;}completed.push(g.title+': '+t.title);}}
  if(g.reward&&!r.groupDone&&g.tasks.every(t=>r.done[t.id])){r.groupDone=true;if(g.reward.xp)addXp(s,g.reward.xp);if(!g.reward.coins&&!g.reward.pack&&!g.reward.player)r.groupClaimed=true;completed.push(g.title+' abgeschlossen');}
 }
 return {xp:s.xp-before,matchXp:grant,completed};
}
function visibleGroup(g,r,k,now){return {...g,key:k,reset:g.id==='daily'||g.id==='weekly'?nextReset(g.id,now):end,groupDone:!!r?.groupDone,groupClaimed:!!r?.groupClaimed,tasks:g.tasks.map(t=>({...t,count:r?.counts[t.id]||0,done:!!r?.done[t.id],claimed:!!r?.claims[t.id]}))};}
export function viewSeason(s,now,grindRelease){
 const shown=now>=start,matchDay=period('daily',now);
 return {id:SEASON.id,name:SEASON.name,start:SEASON.start,end:SEASON.end,status:now<start?'scheduled':active(now)?'active':'archived',xp:s.xp,level:Math.floor(s.xp/SEASON.step),step:SEASON.step,maxXp:SEASON.maxXp,matchXp:s.matchXp[matchDay]||0,matchCap:null,levels:shown?SEASON.levels.map(l=>({...l,unlocked:s.xp>=l.xp,claimed:!!s.levels[l.level]})):[],groups:shown?groups(grindRelease).filter(g=>released(g,now)).flatMap(g=>{const k=key(g,now),items=[visibleGroup(g,s.groups[k],k,now)];if(g.id==='daily'||g.id==='weekly')for(const [old,r] of Object.entries(s.groups))if(old.startsWith(g.id+'@')&&old!==k&&(r.groupDone&&!r.groupClaimed||g.tasks.some(t=>r.done[t.id]&&!r.claims[t.id])))items.push({...visibleGroup(g,r,old,Number(old.split('@')[1])),archived:true});return items;}):[],sbcs:shown?SEASON.sbcs.filter(g=>released(g,now)).map(g=>({...g,done:s.sbcs[g.id]?.done||[],claimed:!!s.sbcs[g.id]?.claimed})):[],news:publicNews(now),serverNow:now};
}
export function claim(s,args,now,grindRelease){
 if(now<start||!args||typeof args!=='object')fail();
 if(args.kind==='level'){const l=SEASON.levels.find(l=>l.level===args.level);if(!l||s.xp<l.xp||s.levels[l.level])fail();s.levels[l.level]=true;return l.reward;}
 if(args.kind==='task'||args.kind==='group'){
  const k=args.key;if(typeof k!=='string')fail();const g=groups(grindRelease).find(g=>k.startsWith(g.id+'@')),r=s.groups[k];if(!g||!released(g,now)||!r)fail();
  if(args.kind==='group'){if(!g.reward||!r.groupDone||r.groupClaimed)fail();r.groupClaimed=true;return g.reward;}
  const t=g.tasks.find(t=>t.id===args.task);if(!t||!r.done[t.id]||r.claims[t.id])fail();r.claims[t.id]=true;if(g.id==='season-grind'&&t.reward.xp)addXp(s,t.reward.xp);return t.reward;
 }
 if(args.kind==='sbc'){const g=SEASON.sbcs.find(g=>g.id===args.id),r=s.sbcs[args.id];if(!g||!released(g,now)||!r||r.claimed||r.done.length!==g.segments.length)fail();r.claimed=true;return g.reward;}
 fail();
}
export function submitSbc(s,args,players,now){
 if(!active(now)||!args||!Array.isArray(players))fail();const g=SEASON.sbcs.find(g=>g.id===args.id),seg=g?.segments[args.segment];if(!g||!released(g,now)||!Number.isInteger(args.segment)||!seg||players.length!==11||new Set(players.map(p=>p.id)).size!==11||players.some(p=>!p||!Number.isInteger(p.ovr)))fail();
 const r=s.sbcs[g.id]??(s.sbcs[g.id]={done:[],claimed:false});if(r.done.includes(args.segment)||r.claimed||players.reduce((sum,p)=>sum+p.ovr,0)<11*seg.rating||!players.some(p=>p[seg.field]===seg.value))fail();r.done.push(args.segment);return {completed:r.done.length===g.segments.length};
}
