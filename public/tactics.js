import {runOpportunity,leadPass,clearance,freeSpace,velocity,receiveTarget} from './attacking.js';
import {interceptRanking} from './balance.js';
// Canonical field-space tactical planner. No renderer, database or input dependencies.
const W=105,H=68,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),mix=(a,b,t)=>a+(b-a)*t;
const unit=(x,y)=>{const d=Math.hypot(x,y)||1;return [x/d,y/d]};
export const DIFFICULTIES=Object.freeze({
 amateur:{interval:.48,read:.28,press:.65,risk:.26,decision:.68},
 semiPro:{interval:.35,read:.45,press:.77,risk:.40,decision:.52},
 professional:{interval:.25,read:.65,press:.88,risk:.55,decision:.40},
 worldClass:{interval:.18,read:.83,press:.96,risk:.68,decision:.31},
 legendary:{interval:.12,read:1,press:1,risk:.78,decision:.24}
});
export const DIFFICULTY_NAMES={amateur:'Amateur',semiPro:'Semi-Pro',professional:'Professional',worldClass:'World Class',legendary:'Legendary'};
export const difficultyKey=k=>Object.hasOwn(DIFFICULTIES,k)?k:'professional';
const OWN=DIFFICULTIES.worldClass;
export const role=p=>p.tacticalRole||['GK','FB','CB','CB','FB','DM','CM','AM','WG','ST','WG'][p.n];
export function intelligence(p,card){
 const def=Number(card?.stats?.DEF??p.def??65),pas=Number(card?.stats?.PAS??p.pass??65),phy=Number(card?.stats?.PHY??65),dri=Number(card?.stats?.DRI??65),sho=Number(card?.stats?.SHO??p.shot??65);
 const attr=(k,fallback)=>clamp(Number.isFinite(card?.attributes?.[k])?card.attributes[k]:fallback,1,99)/100;
 return {awareness:attr('defensiveAwareness',def*.85+phy*.15),positioning:attr('positioning',def*.45+sho*.3+dri*.25),interceptions:attr('interceptions',def*.8+pas*.2),reactions:attr('reactions',def*.45+dri*.35+phy*.2),vision:attr('vision',pas*.85+dri*.15),passing:attr('passing',pas),aggression:attr('aggression',phy*.75+def*.25)};
}
const skills=p=>p.brain||intelligence(p);
export const progress=(x,t)=>t?W-x:x;
const world=(x,t)=>t?W-x:x;
const goal=t=>({x:t?W:0,y:H/2});
export function motion(p){return velocity(p)}
export function predictBall(m,seconds=.6){const b=m.ball;if(b.owner!==null){const p=m.players[b.owner],v=motion(p);return {x:clamp(p.x+v.x*seconds,1,W-1),y:clamp(p.y+v.y*seconds,1,H-1)}}const f=(1-Math.exp(-.6*seconds))/.6;return {x:clamp(b.x+b.vx*f,1,W-1),y:clamp(b.y+b.vy*f,1,H-1)}}
export function lineDistance(p,a,b){const x=b.x-a.x,y=b.y-a.y,d=x*x+y*y||1,t=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/d,0,1);return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y)}
export function switchRanking(m,recent=[],team=0){return interceptRanking(m,recent,team)}
function keeperTarget(m,p,profile){
 const b=m.ball,t=p.t,g=goal(t),px=progress(b.x,t),central=Math.abs(b.y-H/2),owner=b.owner===null?null:m.players[b.owner],danger=owner&&owner.t!==t&&px<20&&central<15;
 let depth=clamp(1.65+(20-px)*.095,1.25,3.8),y=H/2+clamp((b.y-H/2)*depth/Math.max(px,depth),-3.15,3.15);
 if(danger){const defenders=m.players.filter(q=>!q.sentOff&&q.t===t&&q.n>0&&progress(q.x,t)<px&&dist(q,owner)<7);if(!defenders.length&&px<14){depth=clamp(px*.43,2.2,5.8);y=mix(y,b.y,.25)}}
 if(!owner&&!m.lastShot){const f=predictBall(m,.55+profile.read*.2);if(progress(f.x,t)<7.5&&Math.abs(f.y-H/2)<6&&dist(p,f)<6&&b.z<1.6){depth=clamp(progress(f.x,t),1,5.8);y=f.y}}
 if(!owner&&m.lastShot){const vx=b.vx||0;if(vx*(t?1:-1)>0&&Math.abs(vx)>1){const time=(g.x-b.x)/vx;if(time>0&&time<1.6){const crossing=b.y+b.vy*time;if(Math.abs(crossing-H/2)<5){y=mix(y,crossing,.62+profile.read*.25);depth=Math.min(depth,3.8)}}}}
 if(owner?.id===p.id){depth=3;y=H/2}
 return {x:world(depth,t),y:clamp(y,H/2-5.8,H/2+5.8),job:'keeper'};
}
function pressScore(p,target,t){const a=skills(p),behind=Math.max(0,progress(p.x,t)-progress(target.x,t));return dist(p,target)/(0.8+a.reactions*.3)+behind*.85-(role(p)==='DM'||role(p)==='CM'?2:0)-(a.aggression+a.awareness)*2}
function planDefense(m,t,profile,field,targets){
 const b=m.ball,loose=b.owner===null&&!m.lastShot,f=predictBall(m,.35+profile.read*.5),ballP=progress(f.x,t),danger=ballP<23,wide=f.y<9||f.y>59,poorTouch=loose&&Math.hypot(b.vx,b.vy)<10;
 const controlled=m.players[m.activeFor?m.activeFor(t):t===0?m.active:-1],available=field.filter(p=>p.id!==controlled?.id);
 const sorted=available.slice().sort((a,b)=>pressScore(a,f,t)-pressScore(b,f,t)||a.id-b.id);
 let primary=sorted[0];if(controlled&&dist(controlled,f)<4&&progress(controlled.x,t)<ballP+2)primary=null;if(primary&&dist(primary,f)>20&&!danger&&!wide&&!poorTouch)primary=null;
 const enemy=m.players.filter(q=>!q.sentOff&&q.t!==t&&q.n>0&&q.id!==b.owner),assigned=new Set();
 const line=clamp(ballP-14,6,42),mid=clamp(line+12,13,57),front=clamp(mid+14,25,76),shift=clamp((f.y-34)*.35,-10,10);
 // A single presser. Other players own lanes, goalside marks and cover.
 for(const p of field){const r=role(p),a=skills(p);let x,y,job='cover';
  if(r==='CB'||r==='FB'){x=line+(r==='FB'&&wide?2:0);y=clamp(p.homeY+shift,5,63);const close=enemy.filter(q=>!assigned.has(q.id)&&Math.abs(q.y-y)<14&&progress(q.x,t)<line+12).sort((a,b)=>dist(a,{x:world(x,t),y})-dist(b,{x:world(x,t),y}))[0];if(close){assigned.add(close.id);const v=motion(close),anticipation=.35+.35*profile.read,qp=progress(close.x+v.x*anticipation,t);x=mix(x,clamp(qp-2.8,line-6,line+3),.45+.3*a.awareness);y=mix(y,clamp(close.y+v.y*anticipation,2,66),.48+.22*profile.read);job='mark'}if(danger)x=clamp(x,2,Math.max(2,ballP-1.6));}
  else if(['DM','CM','AM'].includes(r)){x=mid+(r==='DM'?-3:r==='AM'?5:0);y=clamp(p.homeY+shift*.7,6,62);const lanes=enemy.filter(q=>!assigned.has(q.id)&&progress(q.x,t)<ballP+9&&Math.abs(q.y-y)<18).sort((a,b)=>dist(a,{x:world(x,t),y})-dist(b,{x:world(x,t),y}));const q=lanes[0];if(q){assigned.add(q.id);const lane={x:mix(q.x,f.x,.28),y:mix(q.y,f.y,.28)};x=mix(x,clamp(progress(lane.x,t)-1.5,line+4,mid+7),.55);y=mix(y,lane.y,.7);job='lane'}if(danger)x=Math.min(x,line+13);}
  else{x=front+(r==='ST'?3:0);y=clamp(p.homeY+shift*.55,6,62);if(ballP<30)x=Math.min(x,ballP+14);}
  if(primary?.id===p.id){x=clamp(ballP-(loose?0:danger||wide||poorTouch?.65:mix(1.7,.85,profile.press)),2,W-2);y=f.y;job=loose?'intercept':'press'}
  targets[p.id]={x:world(clamp(x,2,W-2),t),y:clamp(y,2,H-2),job,sprint:job==='intercept'||job==='press'&&dist(p,f)>4||['CB','FB','DM','CM'].includes(r)&&progress(p.x,t)>x+3.5};
 }
}
function planAttack(m,t,profile,field,targets){
 const b=m.ball,owner=b.owner===null?null:m.players[b.owner],ballP=progress(b.x,t),enemies=m.players.filter(q=>!q.sentOff&&q.t!==t).sort((a,b)=>progress(b.x,t)-progress(a.x,t)),offside=progress(enemies[1]?.x??world(100,t),t),limit=Math.max(52.4,offside-1.7,ballP-.4),counter=m.ai?.owner===t&&m.ai?.transition[t]<2.2;
 for(const p of field){const r=role(p),a=skills(p);let x,y,job='support';const home=progress(p.homeX,t),side=p.homeY<34?-1:1;
  if(r==='CB'){x=clamp(ballP-32,15,51);y=34+side*9;job='rest'}
  else if(r==='FB'){const flank=owner&&Math.sign(owner.y-34)===side&&ballP>45;x=clamp(ballP-(flank?1:19),16,flank?limit:65);y=side<0?6:62;job=flank?'overlap':'rest'}
  else if(r==='DM'){x=clamp(ballP-13,24,72);y=clamp(34+side*8+(b.y-34)*.18,8,60);job='rest'}
  else if(r==='CM'||r==='AM'){x=clamp(ballP+(r==='CM'?-4:7),27,limit);y=clamp(34+side*(r==='CM'?13:5)+(b.y-34)*.18,8,60);}
  else{const run=counter?17:10;x=clamp(Math.max(home,ballP+run),45,Math.min(101,limit));y=r==='WG'?(side<0?7:61):34+clamp((b.y-34)*-.2,-5,5);job='run';if(ballP>77&&Math.abs(b.y-34)>16){x=Math.min(limit,r==='ST'?96:90);y=r==='ST'?34:side===Math.sign(b.y-34)?25:43}}
  if(owner?.id===p.id){const g={x:world(101,t),y:34},forward=world(clamp(ballP+9,3,101),t),options=[{x:forward,y:p.y},{x:forward,y:clamp(p.y-8,3,65)},{x:forward,y:clamp(p.y+8,3,65)}];options.sort((a,b)=>carrierSpace(b,enemies,g)-carrierSpace(a,enemies,g));targets[p.id]={...options[0],job:'carry',sprint:space(p,enemies)>6&&space(options[0],enemies)>4};continue}
  if(r!=='CB'&&r!=='DM'){const options=[y,y-4,y+4].map(Y=>({x:world(x,t),y:clamp(Y,3,65)}));const value=q=>space(q,enemies)+(owner&&['CM','AM'].includes(r)?clearance(owner,q,enemies)*.65-Math.abs(dist(owner,q)-12)*.17:0);options.sort((u,v)=>value(v)-value(u));y=mix(y,options[0].y,.4+a.vision*.35)}
  targets[p.id]={x:world(clamp(x,2,102),t),y:clamp(y,2,66),job};
 }
 if(owner&&owner.t===t){const proposals=[];for(const p of field){if(p.id===owner.id||p.id===(m.activeFor?.(t)??-1))continue;const r=role(p),candidate=runOpportunity(m,p,owner,enemies,Math.min(101,limit),r,targets[p.id]);if(candidate)proposals.push({p,candidate})}proposals.sort((a,b)=>b.candidate.score-a.candidate.score||a.p.id-b.p.id);for(const {p,candidate} of proposals.slice(0,counter?3:2))targets[p.id]=candidate;}
}
function space(p,opps){let d=20;for(const e of opps)d=Math.min(d,dist(p,e));return d}
function carrierSpace(p,opps,g){return space(p,opps)*1.5-dist(p,g)*.16}
export function tacticalPlan(m,t,profile=t===0?OWN:DIFFICULTIES[difficultyKey(m.difficulty)]){
 const targets={},field=m.players.filter(p=>!p.sentOff&&p.t===t&&p.n>0),owner=m.ball.owner===null?m.lastTeam:m.players[m.ball.owner].t;
 if(owner===t)planAttack(m,t,profile,field,targets);else planDefense(m,t,profile,field,targets);
 const k=m.players.find(p=>p.t===t&&p.n===0&&!p.sentOff);if(k)targets[k.id]=keeperTarget(m,k,profile);
 for(let i=0;i<field.length;i++)for(let j=i+1;j<field.length;j++){const a=targets[field[i].id],b=targets[field[j].id];if(!a||!b||a.job==='press'||b.job==='press'||a.job==='intercept'||b.job==='intercept'||a.job==='carry'||b.job==='carry')continue;const d=dist(a,b);if(d<2.4){const offset=(2.4-d)/2;a.y=clamp(a.y-offset,2,66);b.y=clamp(b.y+offset,2,66)}}
 if(m.receive&&m.ball.owner===null){const p=m.players[m.receive.id];if(p.t===t){targets[p.id]=receiveTarget(m,p)}}
 return targets;
}
export class TacticalAI{
 constructor(difficulty){this.difficulty=difficultyKey(difficulty);this.next=[-1,-1];this.targets={};this.owner=null;this.transition=[99,99];this.updates=[0,0];this.contacts=new Map()}
 reset(){this.next=[-1,-1];this.targets={};this.owner=null;this.transition=[99,99];this.contacts.clear()}
 update(m,dt){const owner=m.ball.owner===null?m.lastTeam:m.players[m.ball.owner].t;if(owner!==this.owner){this.owner=owner;this.transition=[0,0];this.next=[-1,-1]}for(let t=0;t<2;t++){this.transition[t]+=dt;const profile=t===0||m.online?OWN:DIFFICULTIES[this.difficulty];if(m.time>=this.next[t]){Object.assign(this.targets,tacticalPlan(m,t,profile));this.next[t]=m.time+profile.interval;this.updates[t]++}}}
}
// Directional target selection. Prediction uses measured player movement,
// with a forward bias only when a through pass is deliberately requested.
export function passCandidates(m,p,kind,power=.58){const through=kind==='through'||kind==='highThrough',high=kind==='cross'||kind==='highThrough',t=p.t,s=t?-1:1,a=skills(p),opps=m.players.filter(q=>!q.sentOff&&q.t!==t),mates=m.players.filter(q=>!q.sentOff&&q.t===t&&q.id!==p.id&&q.n!==0);return mates.map(q=>{const [ux,uy]=unit(q.x-p.x,q.y-p.y),d=dist(q,p),f=(q.x-p.x)*s,{tx,ty}=leadPass(m,p,q,kind,power),lane=clearance(p,{x:tx,y:ty},opps),run=m.ai?.targets?.[q.id]?.sprint?1:0,[px,py]=unit(tx-p.x,ty-p.y),open=freeSpace(q,opps);return {q,tx,ty,clearance:lane,d,ux,uy,px,py,through,high,f,run,open,vision:a.vision,central:kind==='cross'&&Math.abs(q.y-34)<15?7:0}})}
export function passTarget(m,p,kind,dir,requested=null,power=.58,candidates=null){const [dx,dy]=unit(...dir);let best;for(const c of candidates||passCandidates(m,p,kind,power)){const {q,tx,ty,clearance:lane,d,ux,uy,px,py,through,high,f,run,open,vision,central}=c,align=ux*dx+uy*dy,futureAlign=px*dx+py*dy,aim=align*.65+futureAlign*.35,score=aim*52-(align<.15?28:0)-d*(through?.16:.43)+(through?Math.max(-10,Math.min(22,f))*.25+run*4:0)+open*.65+Math.min(7,lane)*(high?.35:1.55)*vision+central+(requested===q.id?200:0);if(!best||score>best.score||score===best.score&&q.id<best.q.id)best={q,tx,ty,score,clearance:lane,d}}return best}
export function cpuDecision(m,p){
 const profile=DIFFICULTIES[difficultyKey(m.difficulty)],d=progress(p.x,0),g=goal(0),pressure=m.players.filter(q=>!q.sentOff&&q.t===0&&dist(q,p)<4).length,angle=Math.abs(p.y-34),aim=unit(g.x-p.x,g.y-p.y);
 if(p.n===0){const pass=passTarget(m,p,'pass',[-1,0]);return {kind:pass?.clearance>2?'pass':'highThrough',dir:[-1,0],target:pass?.q.id,power:.65}}
 if(d<12&&angle<15||d<25&&angle<14&&pressure<2&&m.random()<profile.risk){const keeper=m.players.find(q=>q.t===0&&q.n===0&&!q.sentOff)||m.players[0],kind=keeper.x>5&&d<19?'lob':d<10?'low':angle>7?'finesse':d>18?'power':'shoot';return {kind,dir:aim,power:kind==='low'?.55:.66}}
 const dirs=[[-1,0],[-.7,-.7],[-.7,.7],[0,-1],[0,1],[1,0]],options=[],enemies=m.players.filter(e=>!e.sentOff&&e.t===0);
 for(const kind of ['pass','through',...(p.x<37&&angle>17?['cross']:[])]){const candidates=passCandidates(m,p,kind);for(const dir of dirs){const q=passTarget(m,p,kind,dir,null,.58,candidates);if(!q)continue;const gain=(p.x-q.tx),score=q.clearance*1.2+space(q.q,enemies)*.55+gain*(kind==='through'?.44:.25)-q.d*.12+(kind==='cross'?4:0);options.push({kind,dir,target:q.q.id,score,power:kind==='pass'?.53:.68})}}
 options.sort((a,b)=>b.score-a.score);const best=options[Math.min(options.length-1,Math.floor(m.random()*(1+(1-profile.read)*3)))];
 const age=m.time-(m.cpuHold?.id===p.id?m.cpuHold.since:m.time),nearest=space(p,enemies),urgent=nearest<2.1,open=nearest>5,forward=m.ai?.targets?.[p.id],room=forward&&freeSpace(forward,enemies);if(best&&(urgent&&best.score>3||pressure&&age>.38&&best.score>8||!open&&age>.95&&best.score>12||age>(room>4?2.8:1.65)&&best.score>13+profile.risk*2||age>4.5&&best.score>8))return best;
 return null;
}
export function attemptPress(m,dt){
 const b=m.ball;if(b.owner===null)return null;const p=m.players[b.owner],t=1-p.t,profile=t===0||m.online?OWN:DIFFICULTIES[difficultyKey(m.difficulty)],target=m.ai.targets;
 const candidates=m.players.filter(q=>!q.sentOff&&q.t===t&&q.n!==0&&q.id!==(m.activeFor?m.activeFor(q.t):m.active)&&target[q.id]?.job==='press'&&dist(q,p)<1.25*q.body.reach&&progress(q.x,t)<=progress(p.x,t)+.7);
 for(const q of candidates){const a=skills(q),key=q.id,elapsed=(m.ai.contacts.get(key)||0)+dt;m.ai.contacts.set(key,elapsed);const hold=profile.interval+.12+(1-a.reactions)*.18;if(elapsed>=hold){m.ai.contacts.delete(key);return q}}
 for(const key of m.ai.contacts.keys())if(!candidates.some(q=>q.id===key))m.ai.contacts.delete(key);
 return null;
}
