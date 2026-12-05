// Pure V40 competitive domain. No HTTP, browser or database side effects.
const DAY=86400000;
function fail(message){throw new Error(message);}
function nonnegative(n){return Number.isSafeInteger(n)&&n>=0;}
export function checkConfig(c){
  const r=c.rivals,h=c.champions;
  if(r.stages.length!==10||r.stages.some(n=>!nonnegative(n)||n<1)||r.qualificationPoints.length!==11||r.weeklyCoins.length!==11)fail('Invalid rivals config');
  if(!nonnegative(r.checkpointEvery)||!r.checkpointEvery||!nonnegative(h.entryPoints)||h.entryPoints<1||h.playoffs.games!==10||h.finals.games!==20)fail('Invalid competitive config');
  if(h.finals.ranks.length!==10||h.finals.ranks.some((x,i,a)=>!nonnegative(x.points)||!nonnegative(x.coins)||(i>0&&x.points>=a[i-1].points)))fail('Invalid rank config');
  return c;
}
function parts(ms,zone){
  const f=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const p=Object.fromEntries(f.formatToParts(new Date(ms)).filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));
  return p;
}
function localDay(ms,zone){const p=parts(ms,zone);return Date.UTC(p.year,p.month-1,p.day);}
function localTime(day,hour,zone){
  const target=day+hour*3600000;
  let t=target;
  for(let i=0;i<4;i++){const p=parts(t,zone),asUTC=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);t+=target-asUTC;}
  return t;
}
const dateKey=day=>new Date(day).toISOString().slice(0,10);
function previousWeekday(day,dow){return day-((new Date(day).getUTCDay()-dow+7)%7)*DAY;}
export function periods(now,c){
  const ms=Number(now),zone=c.timeZone,day=localDay(ms,zone),r=c.rivals.reset,fs=c.champions.finals.start,fe=c.champions.finals.end;
  if(!Number.isFinite(ms))fail('Invalid time');
  let resetDay=previousWeekday(day,r.weekday);
  if(ms<localTime(resetDay,r.hour,zone))resetDay-=7*DAY;
  let friday=previousWeekday(day,fs.weekday);
  const duration=((fe.weekday-fs.weekday+7)%7||7)*DAY;
  if(ms>=localTime(friday+duration,fe.hour,zone))friday+=7*DAY;
  const start=localTime(friday,fs.hour,zone),end=localTime(friday+duration,fe.hour,zone);
  return {rivalsKey:dateKey(resetDay),nextReset:localTime(resetDay+7*DAY,r.hour,zone),championsKey:dateKey(friday),finalsStart:start,finalsEnd:end,finalsOpen:ms>=start&&ms<end};
}
export function newProfile(c){return {division:10,stage:0,checkpoint:0,streak:0,rating:c.rivals.eliteInitialRating,qualification:0};}
export function newWeek(profile){return {wins:0,bestDivision:profile.division};}
export function newChampions(){return {entered:false,playoffs:{games:0,wins:0,losses:0,points:0,finished:false},finals:{games:0,wins:0,losses:0,points:0,finished:false}};}
export function outcome(score,side){
  if(!Array.isArray(score)||score.length!==2||score.some(n=>!nonnegative(n)))fail('Invalid authoritative score');
  return score[side]===score[1-side]?'draw':score[side]>score[1-side]?'win':'loss';
}
const clone=x=>JSON.parse(JSON.stringify(x));
export function rivalsResult(profile,week,result,opponentRating,c){
  if(!['win','loss','draw'].includes(result))fail('Invalid result');
  const p=clone(profile),w=clone(week),r=c.rivals;
  if(result==='draw'){
    if(p.division===0&&Number.isFinite(opponentRating)){const expected=1/(1+10**((opponentRating-p.rating)/400));p.rating=Math.max(0,Math.round(p.rating+r.eliteK*(.5-expected)));}
    p.streak=0;return {profile:p,week:w};
  }
  if(p.division===0&&Number.isFinite(opponentRating)){const expected=1/(1+10**((opponentRating-p.rating)/400));p.rating=Math.max(0,Math.round(p.rating+r.eliteK*((result==='win'?1:0)-expected)));}
  if(result==='win'){
    w.wins++;p.streak++;p.qualification+=r.qualificationPoints[10-p.division];
    let steps=p.streak>=r.streakMultiplierFrom?2:1;
    while(steps--&&p.division>0){
      p.stage++;
      if(p.stage>=r.stages[10-p.division]){p.division--;p.stage=0;p.checkpoint=0;}
      else if(p.stage%r.checkpointEvery===0)p.checkpoint=p.stage;
    }
  }else{
    p.streak=0;
    if(p.division>0)p.stage=Math.max(p.checkpoint,p.stage-1);
  }
  w.bestDivision=Math.min(w.bestDivision,p.division);
  return {profile:p,week:w};
}
export function weeklyReward(week,c){
  const r=c.rivals,n=week.wins>=r.weeklyWins[1]?1:week.wins>=r.weeklyWins[0]?0:-1;
  return n<0?null:{tier:n===1?'upgrade':'base',coins:r.weeklyCoins[10-week.bestDivision][n]};
}
export function enterPlayoffs(profile,entry,c){
  if(entry.entered)fail('Already entered');
  if(profile.qualification<c.champions.entryPoints)fail('Insufficient qualification points');
  const p=clone(profile),e=clone(entry);p.qualification-=c.champions.entryPoints;e.entered=true;
  return {profile:p,entry:e};
}
export function qualified(entry,c){return entry.entered&&entry.playoffs.finished&&entry.playoffs.points>=c.champions.playoffs.qualificationScore;}
export function canPlay(mode,entry,period,c){
  if(mode==='rivals'||mode==='friendly')return true;
  if(mode==='playoffs')return entry.entered&&!entry.playoffs.finished&&entry.playoffs.games<c.champions.playoffs.games;
  if(mode==='finals')return period.finalsOpen&&qualified(entry,c)&&!entry.finals.finished&&entry.finals.games<c.champions.finals.games;
  return false;
}
export function rank(points,c){return c.champions.finals.ranks.find(x=>points>=x.points)||null;}
export function championsResult(entry,mode,result,c){
  if(!['playoffs','finals'].includes(mode)||!['win','loss'].includes(result))fail('Champions requires decisive result');
  if(!entry.entered||(mode==='finals'&&!qualified(entry,c)))fail('Not qualified');
  const e=clone(entry),s=e[mode],cfg=c.champions[mode];
  if(s.finished||s.games>=cfg.games)fail('No games remaining');
  s.games++;s[result==='win'?'wins':'losses']++;s.points+=result==='win'?cfg.winPoints:cfg.lossPoints;
  s.finished=s.games===cfg.games;return e;
}
export function championsReward(entry,mode,c){
  const s=entry[mode];if(!s?.finished)return null;
  if(mode==='finals'){const r=rank(s.points,c);return r?{tier:r.name,coins:r.coins}:null;}
  const tier=s.points>=c.champions.playoffs.qualificationScore?2:s.points>=12?1:0;
  return {tier:String(tier),coins:c.champions.playoffs.rewardCoins[tier]};
}
