// V48.7 candidate, shared deterministic keeper decision layer. No contact
// dimensions, shot launch, penalty controls, movement integrator or netcode changes.
export function patchV487Keeper(source){
 const marker='window.LegacyMatch=MatchGame;';
 if(source.split(marker).length!==2)throw Error('V48.7 keeper marker');
 return source.replace(marker,()=> '('+keeperRuntime.toString()+')();\n'+marker);
}
function keeperRuntime(){
 const proto=MatchGame.prototype,previous=proto.v48KeeperPlan,oldOpen=proto.v48OpenShot;
 const dt=1/60,side=p=>p.team===0?1:-1,unit=(p,k,d=73)=>clamp((Number(p.info?.stats?.[k])||d)/100,.25,.99);
 const high=b=>b.y>1.30||b.vy>2||b.shotPhysics?.variant==='chip'||b.shotPhysics?.variant==='freekick'||b.shotPhysics?.v4665Kind==='freekick';
 const free=b=>b.shotPhysics?.variant==='freekick'||b.shotPhysics?.v4665Kind==='freekick';
 proto.v48OpenShot=function(p,b){
  if(oldOpen.call(this,p,b))return true;
  return free(b)&&!this.restart&&!this.goalFlow&&!this.penaltyFlight&&!this.onlineShootout&&b.owner===null&&!b.v41Flight&&b.vx*(-side(p))>1&&this.players[b.from]?.team!==p.team;
 };
 const vector=b=>[b.x,b.y,b.z,b.vx,b.vy,b.vz,b.spin||0];
 function equal(a,b){return a&&a.every((v,i)=>Math.abs(v-b[i])<1e-7);}
 function scan(g,p,b,st){
  const v=vector(b),rows=st.rows;
  if(rows&&equal(rows[0].v,v))return rows;
  if(rows&&equal(rows[1]?.v,v)){rows.shift();return rows;}
  const ball={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,spin:b.spin||0,owner:null,from:b.from,shotPhysics:{variant:b.shotPhysics.variant,v4665Kind:b.shotPhysics.v4665Kind}},dummy={ball,players:[],wallContext:null};
  const out=[{v,x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz}];
  for(let n=1;n<=150;n++){
   g.v472SpinStep(ball,dt);g.v464FreeBall.call(dummy,dt);
   out.push({v:vector(ball),x:ball.x,y:ball.y,z:ball.z,vx:ball.vx,vy:ball.vy,vz:ball.vz});
   if(!ball.shotPhysics||ball.vx*side(p)>=0||Math.abs(ball.x)>FIELD_X+.14||Math.abs(ball.z)>FIELD_Z)break;
  }
  return st.rows=out;
 }
 function contact(g,k,q,kind,t,total,dir){
  const jump=kind==='jump'?.48*Math.sin(Math.PI*clamp(t/.56,0,1)):0;
  const dive=kind!=='stand'&&kind!=='jump';
  return g.v41KeeperContact.call({}, {...k,v465JumpY:kind==='high'?.48*Math.sin(Math.PI*clamp(t/.56,0,1)):jump,diveTimer:dive?Math.max(0,total-t):0,diveTotal:total,diveHeight:kind,diveDirection:dir},q,0);
 }
 function move(k,x,z,max){
  const dx=x-k.x,dz=z-k.z,d=Math.hypot(dx,dz),speed=d>.22?max*Math.min(1,d/1.35):0;
  k.vx=lerp(k.vx,d?dx/d*speed:0,dt*12.5);k.vz=lerp(k.vz,d?dz/d*speed:0,dt*12.5);
  k.x=clamp(k.x+k.vx*dt,-FIELD_X+1.4,FIELD_X-1.4);k.z=clamp(k.z+k.vz*dt,-FIELD_Z+1.6,FIELD_Z-1.6);
 }
 function choose(g,p,rows){
  const s=side(p),goal=-s*FIELD_X,max=4.15+unit(p,'REF')*.65,limit=Math.max(3.35,(p.x-goal)*s);
  // Compare staying on depth, retreating to the legal movement boundary and
  // a reachable intercept along the actual observed flight. Never chase
  // imaginary positions behind the goal line.
  let best=null,miss=null;
  for(let n=2;n<rows.length;n+=2){
   const q=rows[n],t=n*dt,depth=(q.x-goal)*s;
   if(depth<.05||depth>limit+.8||Math.abs(q.z)>5.5||q.y>2.65)continue;
   const x=goal+s*clamp(depth,1.4,limit),z=clamp(q.z,-4.2,4.2);
   const k={...p};
   for(let j=0;j<n;j++)move(k,x,z,max);
   const dist=Math.hypot(k.x-q.x,k.z-q.z);
   const cost=dist+Math.max(0,q.y-2)*.7+t*.18;
   if(!miss||cost<miss.cost)miss={x,z,q,t,cost};
   if(contact(g,k,q,'stand',t,.56,1)&&(!best||cost<best.cost))best={x,z,q,t,cost};
   // A jump is evaluated with the existing translated body geometry, not an
   // expanded hitbox. It starts only when time to impact allows it.
   if(q.y>1.65&&contact(g,k,q,'jump',.28,.56,1)&&(!best||cost+.06<best.cost))best={x,z,q,t,cost:cost+.06};
  }
  return best||miss;
 }
 function localPose(g,p,rows,st){
  const k={...p},max=4.15+unit(p,'REF')*.65;
  let threatening=null;
  for(let n=1;n<Math.min(rows.length,27);n++){
   const t=n*dt,q=rows[n];
   move(k,p.x,p.z,max);
   if(Math.abs(q.x-k.x)>.85||q.y>2.8)continue;
   const gap=q.z-k.z,dir=Math.sign(gap)||1;
   if(contact(g,k,q,'stand',t,.56,dir))return null;
   if(q.y>1.65&&t>=.075&&contact(g,k,q,'jump',t,.56,dir))return {kind:'jump',dir,total:.56};
   const kinds=q.y<.56?['foot','low']:q.y<1.15?['mid','low']:['high'];
   for(const kind of kinds)for(const total of [.56,.72,.88]){
    if(t<total&&contact(g,k,q,kind,t,total,kind==='foot'?-dir:dir))return {kind,dir:kind==='foot'?-dir:dir,total};
   }
   if(t<.13&&Math.abs(q.z)<4.1&&q.y<2.8)threatening={kind:q.y>1.15?'high':q.y<.56?'low':'mid',dir,total:.72};
  }
  return threatening;
 }
 proto.v48KeeperPlan=function(p,b,delta){
  if(!this.v48OpenShot(p,b)||!high(b)&&p.v487Read?.shot!==b.shotPhysics){p.v487Read=null;return previous.call(this,p,b,delta);}
  if(this.v4662Human?.(p)&&b.owner===p.team*11)return previous.call(this,p,b,delta);
  let st=p.v487Read;
  if(!st||st.shot!==b.shotPhysics||st.from!==b.from){
   const facing=clamp((Math.sin(p.face)*(b.x-p.x)+Math.cos(p.face)*(b.z-p.z))/(Math.hypot(b.x-p.x,b.z-p.z)||1),-1,1);
   st=p.v487Read={shot:b.shotPhysics,from:b.from,age:0,wait:.045+.07*(1-unit(p,'REF'))+.025*(1-facing),scan:0,rows:null,target:null,attempted:false,kind:null};
  }
  st.age+=delta;st.scan-=delta;p.v48Read=st;p.v482Read=st;
  if(st.age<st.wait||p.diveTimer>0||p.v465JumpElapsed!=null)return {x:p.x,z:p.z};
  const rows=scan(this,p,b,st);
  if(st.scan<=0){st.target=choose(this,p,rows);st.scan=.075;}
  if(!st.attempted){
   const pose=localPose(this,p,rows,st);
   if(pose){st.attempted=true;st.kind=pose.kind;if(pose.kind==='jump'){p.v465JumpElapsed=0;p.v465JumpY=0;}else{p.diveTotal=pose.total;p.diveTimer=pose.total;p.diveHeight=pose.kind;p.diveDirection=pose.dir;if(pose.kind==='high'){p.v465JumpElapsed=0;p.v465JumpY=0;}}return {x:p.x,z:p.z};}
  }
  return st.target?{x:st.target.x,z:st.target.z}:{x:p.x,z:p.z};
 };
}

export function patchV487KeeperPresentation(html){
 const rep=(a,b)=>{if(html.split(a).length!==2)throw Error('V48.7 pose anchor '+a.slice(0,100));html=html.replace(a,()=>b);};
 rep('if(keeper&&(dive||punch)&&Number.isFinite(st.contactX)){', 'if(keeper&&p.v465JumpY>0&&!this.penaltyFlight&&b?.shotPhysics?.v4665Kind!==\'penalty\'){\n        const a=clamp(p.v465JumpY/.28,0,1),highHand=point(side*(dive?.25:.14),1.81,dive?.12:.16),highElbow=point(side*.23,1.58,.08);\n        for(let axis=0;axis<3;axis++){hand[axis]=lerp(hand[axis],highHand[axis],a);elbow[axis]=lerp(elbow[axis],highElbow[axis],a);}\n      }\n      if(keeper&&(dive||punch)&&Number.isFinite(st.contactX)){');
 return html;
}
