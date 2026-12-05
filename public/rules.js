import {GOAL} from './balance.js';
import {copyMotion,interpolateMotion} from './animation.js';
// Canonical field: 105 x 68 m. Ball coordinates describe its centre.
export const R=.11,W=105,H=68;
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const SHOTS=['shoot','lob','power','low','finesse','header','volley','halfVolley','firstTime'];
export const CELEBRATIONS=['Arme ausbreiten','Fäuste nach oben','Sprungjubel','Knierutscher','Mannschaftsjubel'];
export function chargeFor(ms){return clamp(Math.max(0,ms)/500,0,1)}
export function shotProfile(kind,power,distance,attribute){
 const q=clamp(power,0,1),skill=attribute/100;kind=kind==='halfVolley'||kind==='firstTime'?'volley':kind;
 const speeds={shoot:34,lob:24,power:41,low:37,finesse:32,header:25,volley:37};
 const lifts={shoot:.3+q*q*9.5,lob:4+q*7.8+Math.min(distance,30)*.065,power:.4+q*q*8.2,low:.12+q*.5,finesse:.5+q*q*7.7,header:1+q*3,volley:.7+q*q*7};
 return {speed:Math.min(46,speeds[kind]*1.30*(.34+.66*q)*(.82+.24*skill)),vz:lifts[kind],spin:kind==='finesse'?7.0:0};
}
export function shotStats(m,p,kind,power,speed,vz){
 const gx=p.t?0:W,dy=H/2-p.y,dx=Math.abs(gx-p.x),distance=Math.hypot(dx,dy);
 const a=Math.atan2(H/2-3.66-p.y,Math.max(.05,dx)),b=Math.atan2(H/2+3.66-p.y,Math.max(.05,dx)),angle=Math.abs(b-a);
 const keeper=m.players.find(q=>q.t!==p.t&&q.n===0&&!q.sentOff)||m.players[p.t?0:11],keeperDepth=Math.abs(keeper.x-gx),keeperOffset=Math.abs(keeper.y-H/2);
 const pressure=m.players.filter(q=>q.t!==p.t&&q.n!==0&&Math.hypot(q.x-p.x,q.y-p.y)<4).length;
 const kindFactor=kind==='firstTime'?-.12:kind==='halfVolley'?-.22:kind==='lob'?(keeperDepth>4?.55:-.65):kind==='header'?-.32:kind==='volley'?-.15:kind==='finesse'?.14:kind==='low'&&distance<15?.15:0;
 const logit=1.2-.105*distance+1.15*Math.log(Math.max(.04,angle)/.55)-.43*pressure+.045*keeperOffset+.065*Math.min(keeperDepth,12)+(p.shot-65)*.022+kindFactor-.8*Math.abs(power-.58);
 return {id:p.id,team:p.t,minute:m.minutes,kind,power:Math.round(power*100),speed:Math.hypot(speed,vz)*3.6,distance,angle,pressure,keeperDepth,keeperOffset,xg:clamp(1/(1+Math.exp(-logit)),.001,.97),time:m.time};
}
// Sweep against the outer boundary of the whole ball, using the earliest line crossed.
export function boundary(prev,b,lastTeam){
 const hits=[];for(const [axis,limit,sign] of [['x',-R,-1],['x',W+R,1],['y',-R,-1],['y',H+R,1]]){
  if(sign*(b[axis]-limit)>0&&sign*(prev[axis]-limit)<=0){const t=(limit-prev[axis])/(b[axis]-prev[axis]);hits.push({axis,sign,t})}
 }
 const h=hits.sort((a,b)=>a.t-b.t)[0];if(!h)return null;
 const x=prev.x+(b.x-prev.x)*h.t,y=prev.y+(b.y-prev.y)*h.t,z=Math.max(R,prev.z+(b.z-prev.z)*h.t);
 if(h.axis==='y')return {kind:'throw',team:1-lastTeam,x:clamp(x,.2,W-.2),y:h.sign<0?0:H};
 const defending=h.sign<0?0:1,goal=Math.abs(y-H/2)<=GOAL.width/2-R&&z+R<=GOAL.height;
 if(goal)return {kind:'goal',team:1-defending,x,y,z};
 if(lastTeam===defending)return {kind:'corner',team:1-defending,x:h.sign<0?.3:W-.3,y:y<H/2?.3:H-.3};
 return {kind:'goalKick',team:defending,x:h.sign<0?5.5:W-5.5,y:y<H/2?H/2-6:H/2+6};
}
export function snapshot(m){return {time:m.time,half:m.half,active:m.active,ball:{...m.ball},players:m.players.map(p=>({id:p.id,t:p.t,n:p.n,x:p.x,y:p.y,sentOff:p.sentOff,yellow:p.yellow,originalNumber:p.originalNumber,anim:copyMotion(p.anim)})),score:[...m.score],throwMotion:m.throwMotion?{...m.throwMotion}:null}}
export class ReplayBuffer{
 constructor(capacity=300){this.frames=new Array(capacity);this.capacity=capacity;this.count=0;this.cursor=0}
 push(frame){const last=(this.cursor-1+this.capacity)%this.capacity;if(this.count&&this.frames[last].time===frame.time){this.frames[last]=frame;return}this.frames[this.cursor]=frame;this.cursor=(this.cursor+1)%this.capacity;this.count=Math.min(this.count+1,this.capacity)}
 take(){return Array.from({length:this.count},(_,i)=>this.frames[(this.cursor-this.count+i+this.capacity)%this.capacity])}
 clear(){this.frames.fill(undefined);this.count=0;this.cursor=0}
}
export function sampleReplay(frames,t){
 if(!frames.length)return null;let hi=frames.findIndex(f=>f.time>=t);if(hi<0)return frames.at(-1);if(hi===0)return frames[0];
 const a=frames[hi-1],b=frames[hi],q=clamp((t-a.time)/Math.max(.000001,b.time-a.time),0,1),lerp=(x,y)=>x+(y-x)*q;
 return {...a,time:t,active:q<.5?a.active:b.active,ball:{...a.ball,x:lerp(a.ball.x,b.ball.x),y:lerp(a.ball.y,b.ball.y),z:lerp(a.ball.z,b.ball.z),owner:q<.5?a.ball.owner:b.ball.owner,netImpact:b.ball.netImpact&&b.ball.netImpact.time<=t?b.ball.netImpact:a.ball.netImpact},players:a.players.map((p,i)=>({...p,x:lerp(p.x,b.players[i].x),y:lerp(p.y,b.players[i].y),anim:interpolateMotion(p.anim,b.players[i].anim,q,t)}))};
}
