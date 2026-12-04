// Future authoritative online integration only; not exposed via HTTP.
import {CONFIG} from '../public/modes.js';
const valid=r=>['win','draw','loss'].includes(r);
export function rivalsResult(previous,result){
 if(!valid(result))throw Error('Invalid result');const s={checkpoint:0,streak:0,...previous};
 if(result==='win'){s.weeklyWins++;s.streak++;s.stage+=s.streak>=CONFIG.rivalsWinStreak?2:1;s.qualification+=Math.round(CONFIG.rivalsQualificationWin*(1+(10-s.division)*.08))}
 else{s.streak=0;if(result==='loss')s.stage=Math.max(s.checkpoint,s.stage-1);s.qualification+=Math.round((result==='draw'?CONFIG.rivalsQualificationDraw:CONFIG.rivalsQualificationLoss)*(1+(10-s.division)*.08))}
 if(s.stage>=CONFIG.rivalsStages){if(s.division>0){s.division--;s.stage=0;s.checkpoint=0}else s.stage=CONFIG.rivalsStages}
 s.checkpoint=Math.max(s.checkpoint,s.stage>=CONFIG.rivalsCheckpoint?CONFIG.rivalsCheckpoint:0);return s;
}
export function enterPlayoffs(rivals,champions){if(rivals.qualification<CONFIG.qualification||champions.phase!=='qualification')throw Error('Not qualified');return {rivals:{...rivals,qualification:rivals.qualification-CONFIG.qualification},champions:{phase:'playoffs',wins:0,losses:0,draws:0,week:champions.week,period:champions.period}}}
export function championsResult(previous,result){if(!valid(result)||!['playoffs','finals'].includes(previous.phase))throw Error('Invalid tournament result');const s={draws:0,...previous};if(result==='win')s.wins++;else if(result==='loss')s.losses++;else s.draws++;if(s.phase==='playoffs'&&s.wins+s.losses+s.draws>=CONFIG.playoffMatches){s.phase=s.wins>=CONFIG.playoffWins?'qualified':'eliminated'}if(s.phase==='finals'&&s.wins+s.losses+s.draws>=CONFIG.finalMatches)s.phase='complete';return s}
export function enterFinals(previous,active){if(previous.phase!=='qualified'||!active)throw Error('Finals not open');return {phase:'finals',wins:0,losses:0,draws:0,week:previous.week,period:previous.period}}
