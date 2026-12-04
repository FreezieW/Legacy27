import {randomUUID} from 'node:crypto';
import {FORMATIONS,CONFIG,DIFF,week,points,opponent,normalize,publicState,draftOffers,draftOrder,draftCards} from '../public/modes.js';
const bad=(message,status=400)=>Object.assign(new Error(message),{status});
export function action(state,username,data,now=Date.now(),uuid=randomUUID){
 const p=normalize(state,username,now),a=data?.action;
 if(a==='profile'){if(typeof data.name!=='string'||data.name.trim().length<2||data.name.trim().length>28||!Object.hasOwn(FORMATIONS,data.formation))throw bad('Ungültiger Vereinsname oder Formation');p.name=data.name.trim();p.formation=data.formation}
 else if(a==='refresh'){if(p.ticket||p.battle.round>=CONFIG.battleRounds-1||!p.battle.played.filter(x=>x!==4).length)throw bad('Aktualisierung nicht verfügbar');p.battle.round++;p.battle.played=p.battle.played.includes(4)?[4]:[]}
 else if(a==='draftStart'){if(p.ticket||p.draft&&!p.draft.ended||!Object.hasOwn(FORMATIONS,data.formation))throw bad('Draft bereits aktiv oder Formation ungültig');p.draft={seed:uuid(),formation:data.formation,order:draftOrder(),picks:[],wins:0,ended:false,slots:null}}
 else if(a==='draftPick'){const d=p.draft;if(!d||d.ended||d.picks.length>=23)throw bad('Keine Draft-Auswahl');const card=draftOffers(d).find(c=>c.id===data.id);if(!card)throw bad('Ungültiges Kartenangebot');d.picks.push(card);if(d.picks.length===23)d.slots=draftCards(d).map(c=>c.id)}
 else if(a==='draftSwap'){const d=p.draft;if(!d||d.ended||p.ticket||!d.slots||!Array.isArray(data.slots)||data.slots.length!==23||new Set(data.slots).size!==23||data.slots.some(id=>!d.picks.some(c=>c.id===id)))throw bad('Ungültige Draft-Mannschaft');d.slots=data.slots}
 else if(a==='start'){if(p.ticket)throw bad('Ein Spiel ist bereits aktiv');if(!DIFF.includes(data.difficulty)||!['battles','draft','friendlies'].includes(data.mode))throw bad('Spielmodus nicht verfügbar');
  let enemy;if(data.mode==='battles'){const i=data.index;if(!Number.isInteger(i)||i<0||i>4||(i===4?p.battle.played.includes(4)&&p.battle.matches<CONFIG.battleGames:p.battle.matches<CONFIG.battleGames&&p.battle.played.includes(i)))throw bad('Gegner nicht verfügbar');enemy=opponent(p.battle.week,i===4?0:p.battle.round,i)}
  else if(data.mode==='draft'){if(!p.draft?.slots||p.draft.ended)throw bad('Draft nicht bereit');enemy=opponent(p.draft.seed,p.draft.wins,Math.min(4,p.draft.wins+1))}
  else {if(!Number.isInteger(data.index)||data.index<0||data.index>4)throw bad('Gegner ungültig');enemy=opponent(week(now),0,data.index)}
  p.ticket={id:uuid(),mode:data.mode,index:data.index,difficulty:data.difficulty,started:now,expires:now+1800000,enemyId:enemy.id,enemyName:enemy.name,week:p.battle.week,round:p.battle.round};return {state:p,response:{...publicState(p),enemy,ticketId:p.ticket.id}}
 }else if(a==='finish'||a==='cancel'){const t=p.ticket;if(!t||t.id!==data.id)throw bad('Spiel bereits beendet oder ungültig');if(a==='finish'){if(!Array.isArray(data.score)||data.score.length!==2||data.score.some(x=>!Number.isInteger(x)||x<0||x>99)||now-t.started<180000)throw bad('Ungültiges Spielergebnis');const score=data.score;
   let earned=0;if(t.mode==='battles'){if(t.week!==p.battle.week||t.round!==p.battle.round)throw bad('Wettbewerbsrunde abgelaufen. Spiel bitte abbrechen.');earned=points(score,t.difficulty);p.battle.points+=earned;p.battle.matches++;p.battle.played.push(t.index)}
   if(t.mode==='draft'){if(score[0]>score[1])p.draft.wins++;else p.draft.ended=true;if(p.draft.wins>=CONFIG.draftMax)p.draft.ended=true}p.history=[{mode:t.mode,score:[...score],difficulty:t.difficulty,opponent:t.enemyName||'KI',points:earned,at:new Date(now).toISOString(),verified:false},...(p.history||[])].slice(0,50);
  }else if(t.mode==='draft')p.draft.ended=true;p.ticket=null
 }else throw bad('Unbekannte Aktion');
 return {state:p,response:publicState(p)}
}
