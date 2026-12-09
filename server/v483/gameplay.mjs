// V48.3 changes only manual defensive selection, open-play keeper planning and
// rendering/UI adapters. Historical engines are never patched in place.
export function patchV483Engine(source){
 const marker='window.LegacyMatch=MatchGame;';
 if(source.split(marker).length!==2)throw Error('V48.3 engine marker');
 return source.replace(marker,()=> '('+switchRuntime.toString()+')();\n('+keeperRuntime.toString()+')();\n'+marker);
}
function switchRuntime(){
 const proto=MatchGame.prototype,old=proto.switchPlayer;
 const side=t=>t===0?1:-1;
 const safe=(v,d=0)=>Number.isFinite(v)?v:d;
 const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
 function ownFlight(g,b,team){
  return b.owner===null&&(b.v41Flight?.team===team||b.passFromTeam===team&&Number.isInteger(b.passTarget)&&g.players[b.passTarget]?.team===team||b.v41Loose&&g.players[b.v41Loose.index]?.team===team);
 }
 proto.v483SwitchRank=function(team){
  const b=this.ball,s=side(team),goal=-s*FIELD_X,carrier=b.owner===null?null:this.players[b.owner];
  if(carrier?.team===team||ownFlight(this,b,team))return null;
  const x=carrier?safe(carrier.x,b.x):b.x,z=carrier?safe(carrier.z,b.z):b.z;
  const vx=carrier?safe(carrier.vx):safe(b.vx),vz=carrier?safe(carrier.vz):safe(b.vz);
  const ax=(x-goal)*s,goalZ=clamp(z,-3.3,3.3),dx=goal-x,dz=goalZ-z,len=Math.hypot(dx,dz)||1;
  const speed=Math.hypot(vx,vz),headingToGoal=(vx*dx+vz*dz)/len;
  const path=[];
  if(carrier){
   // Observed movement only. Beyond a short extrapolation, blend toward the
   // open goal instead of assuming knowledge of the opponent's next input.
   for(const t of [.18,.36,.60,.85,1.10]){
    const follow=Math.min(t,.65),toward=Math.max(0,t-follow)*Math.max(3,headingToGoal);
    const px=clamp(x+vx*follow+dx/len*toward,-FIELD_X+1.4,FIELD_X-1.4),pz=clamp(z+vz*follow+dz/len*toward,-FIELD_Z+1.6,FIELD_Z-1.6);
    path.push({x:px,z:pz,t,control:true});
   }
  }else{
   // Use the existing free-flight integrator, on a private ball. This includes
   // spin, drag, gravity and bounce. Never inspect a hidden pass/shot aim.
   const ball={x:b.x,y:b.y,z:b.z,vx:safe(b.vx),vy:safe(b.vy),vz:safe(b.vz),spin:safe(b.spin),owner:null,from:b.from,shotPhysics:b.shotPhysics?{variant:b.shotPhysics.variant}:null,v41Loose:b.v41Loose?{}:null};
   const dummy={ball,players:[],wallContext:null};
   for(let n=1;n<=72;n++){
    this.v472SpinStep(ball,1/60);this.v464FreeBall.call(dummy,1/60);
    if(Math.abs(ball.x)>FIELD_X||Math.abs(ball.z)>FIELD_Z)break;
    if(n%6===0&&ball.y<2.1)path.push({x:ball.x,z:ball.z,t:n/60,control:ball.y<1.38});
   }
   if(!path.length)path.push({x,z,t:.4,control:true});
  }
  const rank=[];
  for(let i=team*11+1;i<(team+1)*11;i++){
   const p=this.players[i];if(!p||p.card==='red'||p.sentOff||p.dismissed)continue;
   const depth=(p.x-goal)*s,between=depth<ax-.20&&depth>=.4;
   const distBall=Math.hypot(p.x-x,p.z-z),pace=Math.max(2,runningSpeed(p,true)*(team===0?this.teamChem||1:1));
   let best=Infinity,eta=Infinity,intercept=null;
   for(const q of path){
    const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz),heading=Math.atan2(dx,dz);
    const facing=angle(heading,safe(p.face,heading))/Math.PI;
    const projected=d>.01?(safe(p.vx)*dx+safe(p.vz)*dz)/d:0;
    const reaction=.055+.16*facing+Math.max(0,-projected)/Math.max(18,pace*4)+(p.slide||p.standTackle?.duration>0?.25:0)+Math.max(0,safe(p.stumbleTimer));
    const time=reaction+Math.max(0,d-.48)/pace;
    // A playable interception in the opponent's path, not merely a close
    // defender at the wrong end of a sprint.
    const miss=time-q.t,goalSide=(p.x-q.x)*s<=.20;
    const cost=Math.max(0,miss)*2.1+time*.38+q.t*.16+(goalSide?0:.5)+(q.control?0:.12);
    if(cost<best){best=cost;eta=time;intercept=q;}
   }
   const laneZ=z+(goalZ-z)*clamp((ax-depth)/Math.max(1,ax),0,1);
   const lateral=Math.abs(p.z-laneZ);
   const possible=between&&(eta<=((intercept?.t||.4)+.48)||lateral<3.8&&depth>=ax-12&&distBall<16);
   // A clearly overrun defender never beats a viable goal-side defender.
   const tier=possible?0:between?1:2;
   const score=best+lateral*.045+distBall*.025+(tier===1?.4:0)+(carrier&&headingToGoal>2&&!between?.65:0);
   rank.push({i,tier,score,eta,between,intercept});
  }
  // If nobody on the goal side has a real interception chance, the fallback
  // is the fastest realistic recovery (including a nearby trailing player).
  const viable=rank.some(r=>r.tier===0);
  rank.sort((a,b)=>viable?a.tier-b.tier||a.score-b.score||a.i-b.i:a.score-b.score||a.tier-b.tier||a.i-b.i);
  return rank;
 };
 proto.switchPlayer=function(){
  if(this.restart||this.goalFlow||this.onHalf||this.ended)return old.call(this);
  const team=this.controlledTeam??0,rank=this.v483SwitchRank(team);
  if(!rank)return old.call(this);
  const best=rank[0];if(!best)return old.call(this);
  // Exclude the selected player if a comparably useful alternative exists.
  // Never bounce to a clearly overrun player just to force a change.
  const pool=rank.filter(r=>r.tier===best.tier&&r.score<=best.score+1.2);
  const ctrl=this.controllers?.[team]||this;
  const history=ctrl.v483SwitchHistory;
  const recent=history&&this.seconds-history.at<.75?history.ids:[];
  let next=pool.find(r=>r.i!==this.active&&!recent.includes(r.i))||pool.find(r=>r.i!==this.active);
  if(!next&&best.i!==this.active)next=best;
  // With only one viable goal-side player, keep it under control. In a
  // genuine fallback with no viable player, manual switching remains possible.
  if(!next&&best.tier!==0)next=rank.find(r=>r.i!==this.active);
  if(!next)return;
  ctrl.v483SwitchHistory={at:this.seconds,ids:[...recent.slice(-3),this.active]};
  this.active=next.i;this.updateHUD();
 };
}
function keeperRuntime(){
 const proto=MatchGame.prototype,previous=proto.v48KeeperPlan;
 const unit=(p,k,d=73)=>clamp((Number(p.info?.stats?.[k])||d)/100,.25,.99);
 const side=p=>p.team===0?1:-1,step=1/60;
 const key=b=>[b.x,b.y,b.z,b.vx,b.vy,b.vz,b.spin||0];
 function matches(a,b){return a&&a.every((v,i)=>Math.abs(v-b[i])<1e-7);}
 // Reuse the same observed trajectory across successive ticks if the live
 // ball exactly matches the forecast. A deflection or changed velocity
 // invalidates immediately. No future target/aim or other players simulated.
 function flight(g,p,b,st){
  const v=key(b),old=st.flight;
  if(old&&matches(old[0],v))return old;
  if(old&&matches(old[1],v)){old.shift();return old;}
  const ball={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,spin:b.spin||0,owner:null,from:b.from,shotPhysics:{variant:b.shotPhysics.variant}},dummy={ball,players:[],wallContext:null};
  const s=side(p),rows=[v];
  for(let n=1;n<=45;n++){
   g.v472SpinStep(ball,step);g.v464FreeBall.call(dummy,step);
   rows.push(key(ball));
   if(!ball.shotPhysics||ball.vx*s>=0||Math.abs(ball.x)>FIELD_X+.2)break;
  }
  return st.flight=rows;
 }
 function point(row){return {x:row[0],y:row[1],z:row[2],vx:row[3],vy:row[4],vz:row[5]};}
 function crossing(rows,p){
  const s=side(p);
  for(let n=1;n<rows.length;n++){
   const a=rows[n-1],b=rows[n],d0=(a[0]-p.x)*s,d1=(b[0]-p.x)*s;
   if(d0>=0&&d1<=0){const f=clamp(d0/Math.max(.000001,d0-d1),0,1);return {x:p.x,y:lerp(a[1],b[1],f),z:lerp(a[2],b[2],f),t:(n-1+f)*step};}
  }
  return null;
 }
 function goalThreat(rows,p,b){
  const s=side(p),goal=-s*FIELD_X;
  for(let n=1;n<rows.length;n++){const a=rows[n-1],q=rows[n];if((a[0]-goal)*s>=0&&(q[0]-goal)*s<=0){const f=clamp((a[0]-goal)/(a[0]-q[0]),0,1);return Math.abs(lerp(a[2],q[2],f))<3.95&&lerp(a[1],q[1],f)<2.78;}}
  const t=(goal-b.x)/b.vx;return t>=0&&Math.abs(b.z+b.vz*t)<4.2;
 }
 // Simulate only the keeper's existing lateral steering and existing pose,
 // then test the *unchanged* physical contact function at discrete flight
 // positions. No contact generated by the forecast. Bounded to local plane.
 function traceKeeper(p,rows,target,dive){
  const k={x:p.x,z:p.z,vx:p.vx,vz:p.vz},max=4.15+unit(p,'REF')*.65,contacts=[];
  for(let n=1;n<rows.length;n++){
   const row=rows[n],gap=(row[0]-k.x)*side(p);
   if(gap<-.65)break;
   const dz=dive?0:target-k.z,d=Math.abs(dz);
   const want=d>.22?Math.sign(dz)*max*Math.min(1,d/1.35):0;
   k.vx=lerp(k.vx,0,Math.min(1,step*12.5));k.vz=lerp(k.vz,want,Math.min(1,step*12.5));
   k.x=clamp(k.x+k.vx*step,-FIELD_X+1.4,FIELD_X-1.4);k.z=clamp(k.z+k.vz*step,-FIELD_Z+1.6,FIELD_Z-1.6);
   if(Math.abs(row[0]-k.x)<.72)contacts.push({x:k.x,z:k.z,t:n*step,q:point(row)});
  }
  return contacts;
 }
 function tryPose(g,p,contacts,kind,dir,total){
  const k={...p},base=g.v41KeeperContact,dive=kind!=='standing';
  k.diveTotal=total;k.diveDirection=dir;k.diveHeight=kind==='high'?'high':'low';
  for(const a of contacts){k.x=a.x;k.z=a.z;k.diveTimer=dive?Math.max(0,total-a.t):0;if(base.call({},k,a.q,0))return true;}
  return false;
 }
 function begin(p,st,kind,dir,total){
  st.attempted=true;st.kind=kind;p.diveTotal=total;p.diveTimer=total;p.diveDirection=dir;p.diveHeight=kind;
 }
 proto.v48KeeperPlan=function(p,b,dt){
  if(!this.v48OpenShot(p,b)){p.v483Read=null;return previous.call(this,p,b,dt);}
  const s=side(p),goal=-s*FIELD_X,origin=this.v439Shot?.index===b.from?this.v439Shot.x:b.x;
  if((origin-goal)*s>18.5)return previous.call(this,p,b,dt);
  let st=p.v483Read;
  if(!st||st.shot!==b.shotPhysics||st.from!==b.from){
   const facing=clamp((Math.sin(p.face)*(b.x-p.x)+Math.cos(p.face)*(b.z-p.z))/(Math.hypot(b.x-p.x,b.z-p.z)||1),-1,1);
   // Prepared keeper reacts faster, but only to an actually released ball.
   const wait=clamp(.025+.05*(1-unit(p,'REF'))+.022*(1-facing),.025,.095);
   st=p.v483Read={shot:b.shotPhysics,from:b.from,age:0,wait,attempted:false,flight:null,kind:null};
  }
  st.age+=dt;
  // Preserve actual handling logic's observed reaction state.
  p.v48Read=st;p.v482Read=st;
  if(p.diveTimer>0||p.v465JumpElapsed!=null||st.age<st.wait)return {x:p.x,z:p.z};
  const rows=flight(this,p,b,st),q=crossing(rows,p);
  if(!q||q.t<0)return {x:p.x,z:p.z};
  const z=clamp(q.z,-6.8,6.8),threat=goalThreat(rows,p,b),gap=q.z-p.z,dir=Math.sign(gap)||1;
  if(!threat||st.attempted)return {x:p.x,z};
  // Keep moving if standing contact is possible; don't freeze a good
  // intercept to start an early, unreachable dive.
  if(q.t<=.42){
   const stand=tryPose(this,p,traceKeeper(p,rows,z,false),'standing',dir,.56);
   if(!stand){
    const diveTrace=traceKeeper(p,rows,z,true);
    const modes=q.y<.56?[['foot',-dir],['low',dir],['high',dir]]:q.y<1.15?[['low',dir],['high',dir]]:[['high',dir],['low',dir]];
    // Try both ordinary and shorter reflex timing, same physical pose shape.
    for(const total of [.56,.38,.72])for(const [kind,direction] of modes){
     if(tryPose(this,p,diveTrace,kind,direction,total)){begin(p,st,kind,direction,total);return {x:p.x,z:p.z};}
    }
    if(q.y>1.91&&Math.abs(gap)<1.0&&q.t>.05&&q.t<.37){
     st.attempted=true;st.kind='jump';p.v465JumpElapsed=0;p.v465JumpY=0;return {x:p.x,z:p.z};
    }
    // A late missed attempt remains a visible reaction, not extra reach.
    if(q.t<.105&&(Math.abs(gap)>.42||q.y>1.75)){
     begin(p,st,q.y<.60?'low':q.y<1.15?'mid':'high',dir,.56);return {x:p.x,z:p.z};
    }
   }
  }
  return {x:p.x,z};
 };
}
