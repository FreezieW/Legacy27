// Canonical movement and contact tuning. Units: metres, seconds.
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const GOAL=Object.freeze({width:7.32,height:2.44,postRadius:.06,depth:2.15});
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function runSpeed(p,sprint=false,carrying=false,ai=false){
 const pace=clamp(p.pace||65,1,99),old=ai?5.1+pace*.016:5.4+pace*.025;
 const speed=old*(sprint?1.32*.75* .80*(p.n===0?1:1.09*1.06):.8*.85*(p.n===0?1:1.07*1.06));return speed*(carrying?.92:1);
}
export function movePlayer(p,dx,dy,limit,dt){
 const old=p.velocity||(p.velocity={x:0,y:0}),len=Math.hypot(dx,dy),scale=Math.min(1,len)/(len||1),tx=dx*scale*limit,ty=dy*scale*limit;
 const reversing=old.x*tx+old.y*ty<0,rate=(p.n===0?(len<.01?39:reversing?30:35):(len<.01?29.4:reversing?19.36:28.336)*(1+(clamp(p.agility??p.dribble??65,1,99)-65)*.0015))*(.93+(p.dribble??65)*.0011),deltaX=tx-old.x,deltaY=ty-old.y,d=Math.hypot(deltaX,deltaY),factor=Math.min(1,rate*dt/(d||1));
 old.x+=deltaX*factor;old.y+=deltaY*factor;
 const mag=Math.hypot(old.x,old.y);if(mag>limit&&len>.01){old.x*=limit/mag;old.y*=limit/mag}
 p.x+=old.x*dt;p.y+=old.y*dt;
}
export function clearVelocity(p){if(p.velocity){p.velocity.x=0;p.velocity.y=0}else p.velocity={x:0,y:0}}
// Close control in metres; only used while an outfield player owns the ball.
export function carryDistance(p,speed,ai=false){const skill=clamp(p.dribble??65,1,99)/100,walk=runSpeed(p,false,true,ai),sprint=runSpeed(p,true,true,ai),pace=clamp(speed/Math.max(.01,walk),0,1),stretch=clamp((speed-walk*.95)/Math.max(.15,sprint-walk*.95),0,1);return clamp(.28+(1-skill)*.12+pace*.035+stretch*.16,.28,.59)}
export function forecast(m,t){
 const b=m.ball;if(b.owner!==null){const p=m.players[b.owner],v=p.velocity||{x:Math.sin(p.anim?.heading||0)*(p.anim?.pace||0),y:Math.cos(p.anim?.heading||0)*(p.anim?.pace||0)},factor=Math.min(t,1.35);return {x:clamp(b.x+v.x*factor,.2,104.8),y:clamp(b.y+v.y*factor,.2,67.8),z:.15}}
 // Integrate the same drag, spin and bounce used by open play.
 let x=b.x,y=b.y,z=b.z||0,vx=b.vx||0,vy=b.vy||0,vz=b.vz||0,spin=b.spin||0;
 for(let a=0;a<t-1e-8;){const dt=Math.min(.05,t-a);vy+=spin*dt;spin*=Math.pow(.82,dt);x+=vx*dt;y+=vy*dt;z+=vz*dt;vz-=9.81*dt;if(z<0){z=0;vz=Math.abs(vz)>.7?-vz*.35:0}const drag=Math.pow(m.receive?.rolling?.82:z>.05?.94:.54,dt);vx*=drag;vy*=drag;a+=dt}
 return {x:clamp(x,.2,104.8),y:clamp(y,.2,67.8),z};
}
// Integrate each complete .05s interval once; evaluate partial sample steps on a scratch copy.
export function interceptionSamples(m,count=26,interval=.12){const b=m.ball;if(b.owner!==null)return Array.from({length:count},(_,i)=>({t:i*interval,...forecast(m,i*interval)}));const state={x:b.x,y:b.y,z:b.z||0,vx:b.vx||0,vy:b.vy||0,vz:b.vz||0,spin:b.spin||0},scratch={...state},rolling=!!m.receive?.rolling,advance=(s,dt)=>{s.vy+=s.spin*dt;s.spin*=Math.pow(.82,dt);s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.vz-=9.81*dt;if(s.z<0){s.z=0;s.vz=Math.abs(s.vz)>.7?-s.vz*.35:0}const drag=Math.pow(rolling?.82:s.z>.05?.94:.54,dt);s.vx*=drag;s.vy*=drag};let elapsed=0;const samples=[];for(let i=0;i<count;i++){const t=i*interval;while(elapsed+.05<=t+1e-8){advance(state,.05);elapsed+=.05}Object.assign(scratch,state);if(t-elapsed>1e-8)advance(scratch,t-elapsed);samples.push({t,x:clamp(scratch.x,.2,104.8),y:clamp(scratch.y,.2,67.8),z:scratch.z})}return samples}
export function interceptRanking(m,recent=[],team=0,includeActive=false){
 const b=m.ball,def=m.controlsMode(team)==='defense',owner=b.owner===null?null:m.players[b.owner],samples=interceptionSamples(m);
 return m.players.filter(p=>p.t===team&&!p.sentOff&&p.n!==0&&(includeActive||p.id!==(m.activeFor?m.activeFor(team):m.active))).map(p=>{
 const cap=runSpeed(p,true,false),v=p.velocity||{x:Math.sin(p.anim?.heading||0)*(p.anim?.pace||0),y:Math.cos(p.anim?.heading||0)*(p.anim?.pace||0)},skill=p.brain?.interceptions??.65;
 const recovery=Math.max(p.recovery||0,p.slide?.left||0);let best=null,fallback=null;
 for(const f of samples){if(f.z>1.15)continue;const dx=f.x-p.x,dy=f.y-p.y,d=Math.hypot(dx,dy),toward=clamp((v.x*dx+v.y*dy)/(d||1),-cap,cap),need=Math.max(0,d-.78),acc=28.336*(1+(clamp(p.agility??p.dribble??65,1,99)-65)*.0015)*(.93+(p.dribble??65)*.0011),accelerate=(cap-toward)/acc,accDistance=(toward+cap)*accelerate*.5;
 const eta=recovery+(need===0?0:need<=accDistance?(-toward+Math.sqrt(toward*toward+2*acc*need))/acc:accelerate+(need-accDistance)/cap),behind=def&&owner&&(team?f.x-p.x:p.x-f.x)>1.5,penalty=behind?.65+Math.min(.8,Math.abs(p.x-f.x)*.09):0;
 const arrival=Math.max(f.t,eta),cost=arrival+penalty+(1-skill)*.22,entry={cost,eta:arrival,point:f,between:team?p.x>=f.x-1.5:p.x<=f.x+1.5};
 if(eta<=f.t+.035&&(!best||cost<best.cost))best=entry;
 const late={...entry,cost:cost+Math.max(0,eta-f.t)*2+1};if(!fallback||late.cost<fallback.cost)fallback=late;
 }
 best??=fallback??{cost:10+distance(p,b)/cap,eta:10+distance(p,b)/cap,point:b,between:team?p.x>=b.x-1.5:p.x<=b.x+1.5};
 const history=recent.includes(p.id)?Math.max(.35,1.45-recent.indexOf(p.id)*.35):0;
 return {id:p.id,score:-best.cost-history,eta:best.eta,point:best.point,between:best.between};
 }).sort((a,b)=>b.score-a.score||a.id-b.id);
}
export function keeperSkill(p){return clamp(p.gk??p.def??65,1,99)/100}
export function beginKeeperRead(m,p){const s=m.lastShot;if(!s||s.team===p.t)return null;if(p.saveRead?.shot===s)return p.saveRead;const skill=keeperSkill(p),reaction=.245-.115*skill;return p.saveRead={shot:s,ready:m.time+reaction,dive:null}}
export function keeperMotion(m,p,dt){if(m.setFlight)return legacyKeeperMotion(m,p,dt);
 const read=beginKeeperRead(m,p);if(!read)return false;const b=m.ball,s=p.t?1:-1,skill=keeperSkill(p);if(m.time<read.ready)return true;
 if(read.dive){const d=read.dive,age=m.time-d.time;if(age<.42)p.y+=clamp(d.target-p.y,-d.speed*dt,d.speed*dt);return true}
 const seconds=(p.x-b.x)/(b.vx||.00001);if(seconds<=0||b.vx*s<=0||seconds>1.25)return false;
 const f=forecast(m,Math.min(seconds,1.25)),delta=f.y-p.y;if(f.z>2.65||Math.abs(f.y-34)>5.5)return true;
 if(seconds<.53&&Math.abs(delta)>.38&&Math.abs(delta)<3.15){read.dive={time:m.time,target:clamp(f.y,29.8,38.2),speed:2.9+skill*1.65,side:Math.sign(delta),height:f.z,kind:f.z>1.05?'diveHigh':f.z<.32&&seconds<.24?'footSave':'diveLow'};return true}
 p.y+=clamp(delta,-(2.6+skill*.85)*dt,(2.6+skill*.85)*dt);return true;
}
export function keeperContact(m,p,b,prev){if(m.setFlight)return legacyKeeperContact(m,p,b,prev);
 if(m.setFlight?.kind==='penalty')return false;const shot=m.lastShot,skill=keeperSkill(p),read=p.saveRead,active=!!shot&&shot.team!==p.t;
 const dive=active&&read?.shot===shot&&read.dive,age=dive?m.time-dive.time:0,extension=dive?Math.sin(clamp(age/.42,0,1)*Math.PI)*(.38+skill*.28):0;
 const center={x:p.x,y:p.y+(dive?dive.side*extension:0)},dx=b.x-prev.x,dy=b.y-prev.y,den=dx*dx+dy*dy||1,u=clamp(((center.x-prev.x)*dx+(center.y-prev.y)*dy)/den,0,1),x=prev.x+dx*u,y=prev.y+dy*u,z=prev.z+(b.z-prev.z)*u;
 const reach=active?.47+skill*.19+(dive?extension*.55:0):.93,top=active?1.57+skill*.18+(dive&&dive.kind==='diveHigh'?extension*.95:0):1.85,offset=Math.hypot(x-center.x,y-center.y);
 if(z>top||z<-.1||offset>reach)return false;
 return {x,y,z,reach,dive:!!dive,offset,kind:dive?.kind};
}
export function keeperSave(m,p,b,prev){const hit=keeperContact(m,p,b,prev);if(!hit)return null;const skill=keeperSkill(p),speed=Math.hypot(b.vx,b.vy,b.vz),offset=Math.abs(hit.y-p.y),edge=hit.offset/Math.max(.01,hit.reach),height=hit.z,pressure=speed/36+edge*.50+(height>1.25?.17:0)+(hit.dive?.16:0),secure=.85+skill*.38;const parry=pressure>secure||pressure>secure-.18&&(m.random?.()??.5)>.38+skill*.44;let kind=hit.kind||(height<.35&&speed>20?'footSave':speed>29&&offset<.45?'reflexSave':height>1.05?'diveHigh':offset>.36?'diveLow':'catch');if(parry&&kind==='catch')kind='parry';const side=Math.abs(hit.y-p.y)>.07?Math.sign(hit.y-p.y):Math.sign(b.vy)||((m.random?.()??.5)<.5?-1:1),s=p.t?1:-1,glance=clamp(offset/hit.reach,0,1),behind=glance>.75&&speed>24;return {...hit,kind,parry,recovery:kind==='footSave'?.22:.32,ball:{x:hit.x,y:hit.y,z:Math.max(.11,hit.z),vx:behind?s*speed*.13:-s*speed*(.16+.13*(1-glance)),vy:side*(2.2+speed*.19*glance)+b.vy*.14,vz:Math.max(.25,(height>.8?1.6:.6)+speed*.038),spin:(b.spin||0)*.15,lock:.18,owner:null}}}
export function goalFrameContact(prev,b){
 const dx=b.x-prev.x,dy=b.y-prev.y,dz=b.z-prev.z;
 if(Math.abs(dx)<1e-8)return null;
 const gx=dx>0?105:0,r=.11+GOAL.postRadius,t=(gx-prev.x)/dx;
 if(t<-.2||t>1.2)return null;
 let best=null;
 for(const bar of [{axis:'y',value:34-GOAL.width/2-GOAL.postRadius},{axis:'y',value:34+GOAL.width/2+GOAL.postRadius},{axis:'z',value:GOAL.height+GOAL.postRadius}]){
  const u=bar.axis==='y'?dy:dz,v=prev[bar.axis]-bar.value,px=prev.x-gx,den=dx*dx+u*u;
  const closest=clamp(-(px*dx+v*u)/(den||1),0,1),ax=px+dx*closest,ay=v+u*closest;
  const other=bar.axis==='y'?prev.z+dz*closest:prev.y+dy*closest;
  if(ax*ax+ay*ay>r*r|| (bar.axis==='y'?(other<0||other>GOAL.height+GOAL.postRadius):(Math.abs(other-34)>GOAL.width/2+GOAL.postRadius)))continue;
  const root=Math.max(0,closest-Math.sqrt(Math.max(0,r*r-ax*ax-ay*ay)/(den||1)));
  if(!best||root<best.t)best={t:root,bar:bar.axis==='y'?'Pfosten':'Latte',gx,axis:bar.axis};
 }
 return best;
}

function legacyKeeperRead(m,p){const s=m.lastShot;if(!s||s.team===p.t)return null;if(p.saveRead?.shot===s)return p.saveRead;const skill=keeperSkill(p),reaction=.23-.105*skill;return p.saveRead={shot:s,ready:m.time+reaction,dive:null}}
function legacyKeeperMotion(m,p,dt){
 const read=legacyKeeperRead(m,p);if(!read)return false;const b=m.ball;if(m.time<read.ready)return true;
 if(read.dive){const d=read.dive,age=m.time-d.time;if(age<.36){p.y+=clamp(d.target-p.y,-d.speed*dt,d.speed*dt);return true}return true}
 const goal=p.t?105:0,depth=p.x,seconds=(depth-b.x)/(b.vx||.00001);
 if(seconds>0&&seconds<.48&&Math.abs(goal-b.x)<23){const predicted=b.y+b.vy*seconds+(b.spin||0)*seconds*seconds*.5,delta=predicted-p.y;if(Math.abs(delta)>.42&&Math.abs(delta)<3.15){read.dive={time:m.time,target:clamp(predicted,30.5,37.5),speed:3.1+keeperSkill(p)*1.5,side:Math.sign(delta)};return true}}
 return false;
}
function legacyKeeperContact(m,p,b,prev){
 if(m.setFlight?.kind==='penalty')return false;const shot=m.lastShot,skill=keeperSkill(p),read=p.saveRead,active=!!shot&&shot.team!==p.t;
 const dive=active&&read?.shot===shot&&read.dive,age=dive?m.time-dive.time:0,extension=dive?Math.sin(clamp(age/.36,0,1)*Math.PI)*.52:0;
 const center={x:p.x,y:p.y+(dive?dive.side*extension:0)},dx=b.x-prev.x,dy=b.y-prev.y,den=dx*dx+dy*dy||1,u=clamp(((center.x-prev.x)*dx+(center.y-prev.y)*dy)/den,0,1),x=prev.x+dx*u,y=prev.y+dy*u,z=prev.z+(b.z-prev.z)*u;
 const reach=active?.47+skill*.19+(dive?extension*.35:0):.93,top=active?1.57+skill*.18+(dive?.12:0):1.85;
 if(z>top||z<-.1||Math.hypot(x-center.x,y-center.y)>reach)return false;
 return {x,y,z,reach,dive:!!dive};
}

