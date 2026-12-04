// Deterministic law decisions, independent of graphics and input.
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const W=105,H=68,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const livePlayers=m=>m.players.filter(p=>!p.sentOff);
export function offsideFrame(m,p,exempt=false){
 if(exempt)return null;const s=p.t?-1:1,progress=x=>s*(x-52.5),defenders=livePlayers(m).filter(q=>q.t!==p.t).sort((a,b)=>progress(b.x)-progress(a.x)),line=defenders[1]?.x??(p.t?0:105),limit=Math.max(0,progress(line),progress(m.ball.x));
 const ids=livePlayers(m).filter(q=>q.t===p.t&&q.id!==p.id&&progress(q.x)>limit+.035).map(q=>q.id);
 return {team:p.t,ids,line,ballX:m.ball.x,time:m.time,positions:m.players.map(q=>({id:q.id,x:q.x,y:q.y})),passer:p.id};
}
export function offsideInvolvement(frame,p){return !!frame&&frame.team===p.t&&frame.ids.includes(p.id)}
export function penaltyArea(team,x,y){return (team===0?x<=16.5:x>=88.5)&&Math.abs(y-34)<=20.16}
export function evaluateDuel(m,p,q,kind){
 const d=dist(p,q),slide=kind==='slide',skill=clamp((p.def??65)/100+((p.physical??65)-(q.physical??65))*.0018,.15,.99),heading=q.anim?.heading??(q.t?-Math.PI/2:Math.PI/2),vx=Math.sin(heading),vy=Math.cos(heading);
 const rear=d>.15?((p.x-q.x)*vx+(p.y-q.y)*vy)/d:0,back=rear<-.45,pace=clamp(((p.anim?.pace||0)+(q.anim?.pace||0))/18,0,1);
 const reach=(slide?2.45:1.55)*(p.body?.reach||1);if(d>reach+.55)return {contact:false,foul:false,won:false,card:null,rear:back};
 // At possession, ball lies on the carrier's forward side. Evaluate
 // which body/ball contact the challenge can plausibly reach first.
 const ball=dist(m.ball,q)<1.2?m.ball:{x:q.x+vx*.5,y:q.y+vy*.5},bd=dist(p,ball);
 const ballFirst=d<.25||bd<=d+.12||(!back&&bd<=reach&&skill>.55);
 const intensity=(slide?.48:.17)+pace*.27+(back?.24:0)+(ballFirst?-.12:.12);
 const foul=d<=reach+.22&&(!ballFirst&&(back||intensity>.55)||slide&&back&&intensity>.88);
 const goalX=p.t?105:0,goalDist=Math.abs(q.x-goalX),cover=livePlayers(m).some(a=>a.t===p.t&&a.id!==p.id&&a.n!==0&&Math.abs(a.x-goalX)<goalDist&&dist(a,q)<8);
 const dogso=foul&&goalDist<24&&Math.abs(q.y-34)<15&&!cover;
 const penalty=penaltyArea(p.t,q.x,q.y);
 let card=null;if(foul){if(intensity>.88||dogso&&(!penalty||!ballFirst))card='red';else if(intensity>.53||dogso||back)card='yellow'}
 return {contact:d<=reach+.22,won:!foul&&d<=reach&&ballFirst,foul,card,penalty,ballFirst,rear:back,intensity,dogso};
}
export function applyCard(p,card){if(!card||p.sentOff)return null;if(card==='red'){p.sentOff=true;return 'red'}p.yellow=(p.yellow||0)+1;if(p.yellow>=2){p.sentOff=true;return 'secondYellow'}return 'yellow'}
export class MatchClock{
 constructor(duration){this.duration=duration;this.extra=[0,0];this.lost=[0,0];this.locked=[false,false];this.deadline=null;this.dangerUntil=0;this.lastThreatTeam=null}
 interruption(half,seconds){if(!this.locked[half-1])this.lost[half-1]+=seconds}
 end(half){const i=half-1,base=this.duration*half/2+(half===2?this.extra[0]*this.duration/90:0);if(!this.locked[i])this.extra[i]=clamp(Math.round(this.lost[i]/2.5),0,5);return base+this.extra[i]*this.duration/90}
 decision(m){const i=m.half-1,base=this.duration*m.half/2+(m.half===2?this.extra[0]*this.duration/90:0);if(m.time>=base&&!this.locked[i]){this.end(m.half);this.locked[i]=true}if(m.time+1e-8<this.end(m.half))return false;
  if(this.deadline===null)this.deadline=m.time+Math.min(3.2,this.duration*.12);
  const b=m.ball,goal=m.lastShot?.team===1?0:105,threat=b.owner===null&&!!m.lastShot&&Math.abs(b.x-goal)<50&&Math.hypot(b.vx,b.vy)>3;
  if(threat){this.lastThreatTeam=m.lastShot.team;this.dangerUntil=m.time+.8}const rebound=this.lastThreatTeam!==null&&m.time<this.dangerUntil&&(b.owner===null||m.players[b.owner].t===this.lastThreatTeam&&m.players[b.owner].n!==0)&&Math.abs(b.x-(this.lastThreatTeam?0:105))<18;return !(threat||rebound)||m.time>=this.deadline;
 }
 nextHalf(){this.deadline=null;this.dangerUntil=0;this.lastThreatTeam=null}
 minute(m){const offset=m.half===2?this.extra[0]*this.duration/90:0;return clamp(Math.floor((m.time-offset)/this.duration*90),(m.half-1)*45,m.half*45)}
 label(m){const minute=this.minute(m),i=m.half-1,base=this.duration*m.half/2+(m.half===2?this.extra[0]*this.duration/90:0);return minute+'′'+(m.time>=base&&this.extra[i]>0?' +'+this.extra[i]:'')}
}
