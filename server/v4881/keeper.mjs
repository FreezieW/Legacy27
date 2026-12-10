// V48.8.1: authoritative keeper launch and flight. Existing contact dimensions
// and wire pose fields are reused. Only automatic keepers in open play change.
export function patchV4881Keeper(source){
 const marker='window.LegacyMatch=MatchGame;';
 if(source.split(marker).length!==2)throw Error('V48.8.1 keeper anchor');
 return source.replace(marker,()=> '('+runtime.toString()+')();\n'+marker);
}
function runtime(){
 const proto=MatchGame.prototype,old={};
 for(const k of ['v48KeeperPlan','v4662KeeperTarget','v4651IntegratePlayer','resolveKeepers','startKickoff','beginRestart','v41KeeperContact','v48OpenShot','updateAI','v4651PredictPlayer'])old[k]=proto[k];
 const side=p=>p.team===0?1:-1,unit=(p,k,d=73)=>clamp((Number(p.info?.stats?.[k])||d)/100,.25,.99);
 const free=g=>!g.restart&&!g.goalFlow&&!g.penaltyFlight&&!g.onlineShootout&&!g.v438Replay;
 const ownBox=(p,b)=>Math.abs(b.x)<=FIELD_X+.12&&FIELD_X+side(p)*b.x<=16.5&&Math.abs(b.z)<=20.16;
 const auto=(g,p)=>p.index===0&&!g.v4662Human?.(p);
 const isEnemy=(g,p,b)=>g.players[b.owner??b.from]?.team===1-p.team;
 const flightActive=p=>!!p.v4881Flight;
 function finish(p){p.v4881Flight=null;p.v465JumpElapsed=null;p.v465JumpY=0;p.diveTimer=0;p.vx=p.vz=0;}
 for(const name of ['startKickoff','beginRestart'])proto[name]=function(...args){
  for(const p of this.players||[])if(flightActive(p))finish(p);
  return old[name].apply(this,args);
 };
 // A single ballistic impulse, with a continuous deceleration after landing.
 // The existing player root, not a render offset, traverses the actual path.
 // No changes to ordinary movement, penalty input or ball integration.
 function motion(f,t){
  const u=clamp(t,0,f.air),land=Math.max(0,t-f.air),drag=.85;
  const travel=(1-Math.exp(-drag*u))/drag;
  const ground=(1-Math.exp(-12*land))/12;
  const d=travel+Math.exp(-drag*f.air)*ground*.28;
  return {x:f.x+f.vx*d,z:f.z+f.vz*d,y:Math.max(0,f.up*u-.5*f.gravity*u*u),vx:f.vx*(land?Math.exp(-drag*f.air)*.28*Math.exp(-12*land):Math.exp(-drag*u)),vz:f.vz*(land?Math.exp(-drag*f.air)*.28*Math.exp(-12*land):Math.exp(-drag*u))};
 }
 function launch(p,dx,dz,kind,goal,claim=false){
  const d=Math.hypot(dx,dz),div=unit(p,'DIV',p.info?.stats?.REF||73),vertical=kind==='high'||kind==='vertical';
  const up=claim?0:vertical?4.5+div*1.3:kind==='mid'?3.2+.65*div:1.75+.55*div;
  const gravity=13.0,air=claim?.30:2*up/gravity,total=air+.22;
  const speed=d>.12?Math.min(claim?6.6:8.7+1.6*div,d/((1-Math.exp(-.85*air*.58))/.85)):0;
  const vx=d?dx/d*speed:0,vz=d?dz/d*speed:0;
  return {x:p.x,z:p.z,vx,vz,up,gravity,air,total,age:0,kind,claim,dir:Math.sign(dz)||1,face:Math.atan2(side(p),0),goal};
 }
 function applyPose(p,f,t){
  const q=motion(f,t);
  p.x=clamp(q.x,-FIELD_X+1.4,FIELD_X-1.4);
  p.z=clamp(q.z,-FIELD_Z+1.6,FIELD_Z-1.6);
  p.vx=q.vx;p.vz=q.vz;p.face=f.face;p.v465JumpElapsed=null;p.v465JumpY=q.y;
  // Preserve the actual geometric contact parts and their existing dimensions.
  // Vertical saves use the upright contact shape translated by the jump.
  p.diveDirection=f.dir;p.diveHeight=f.kind==='vertical'?'high':f.kind;
  p.diveTotal=f.total;p.diveTimer=f.kind==='vertical'?0:Math.max(.0001,f.total-t);
 }
 function begin(p,f){
  p.v4881Flight=f;applyPose(p,f,0);
  p.v4881LastLaunch={kind:f.kind,claim:f.claim,x:f.x,z:f.z,vx:f.vx,vz:f.vz,up:f.up,air:f.air};
 }
 proto.v4651IntegratePlayer=function(p,dt){
  const f=p.v4881Flight;
  if(!f)return old.v4651IntegratePlayer.call(this,p,dt);
  if(!free(this)){finish(p);return;}
  if(f.claim&&this.ball.owner!==this.players.indexOf(p)){const c=this.players[this.ball.owner];if(c&&c.team!==p.team&&this.v4665Shielded?.(p,c,this.ball)){finish(p);return;}}
  const before=motion(f,f.age),px=p.x,pz=p.z,age=f.age;
  f.age=Math.min(f.total,f.age+dt);const after=motion(f,f.age);applyPose(p,f,f.age);
  // Integrate an actual displacement from the current root; never snap back
  // to the original trajectory after a player-separation correction.
  p.x=clamp(px+after.x-before.x,-FIELD_X+1.4,FIELD_X-1.4);
  p.z=clamp(pz+after.z-before.z,-FIELD_Z+1.6,FIELD_Z-1.6);
  f.previous={x:px,z:pz,age};
  if(f.age>=f.total)finish(p);
 };
 proto.v4651PredictPlayer=function(p,...args){if(p.index===0&&(flightActive(p)||p.v465JumpY>0))return {...p};return old.v4651PredictPlayer.call(this,p,...args);};
 // Test ball and keeper at the same instant during a new physical dive. The
 // previous geometry remains intact; don't test a previous ball against a future root.
 proto.v41KeeperContact=function(p,b,dt){
  const f=p.v4881Flight;
  if(!f||dt<=0)return old.v41KeeperContact.call(this,p,b,dt);
  if(old.v41KeeperContact.call({},p,b,0))return true;
  const a=this.v464Sweep,previous=f.previous;
  if(!a||!previous||a.endX!==b.x||a.endZ!==b.z||Math.abs(b.x)>FIELD_X+.12)return false;
  const n=Math.min(16,Math.max(4,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)/.12)));
  for(let i=0;i<n;i++){const t=i/n,k={...p};applyPose(k,f,lerp(previous.age,f.age,t));k.x=lerp(previous.x,p.x,t);k.z=lerp(previous.z,p.z,t);const q={...b,x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),z:lerp(a.z,b.z,t)};if(old.v41KeeperContact.call({},k,q,0))return true;}
  return false;
 };
 // Predict from measured release only, using existing solver. No hidden aim.
 function forecast(g,p,b){
  const ball={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,spin:b.spin||0,owner:null,from:b.from,shotPhysics:b.shotPhysics?{variant:b.shotPhysics.variant,v4665Kind:b.shotPhysics.v4665Kind}:null},dummy={ball,players:[],wallContext:null};
  const rows=[],s=side(p),goal=-s*FIELD_X;
  for(let i=1;i<=90;i++){
   g.v472SpinStep(ball,1/60);g.v464FreeBall.call(dummy,1/60);
   const depth=(ball.x-goal)*s;if(depth<-.12||Math.abs(ball.z)>FIELD_Z)break;
   if(Math.abs(ball.x-p.x)<1.9&&Math.abs(ball.z)<6.6&&ball.y<3.6)rows.push({x:ball.x,y:ball.y,z:ball.z,t:i/60});
   if(b.shotPhysics&&ball.vx*s>=0)break;
  }
  return rows;
 }
 function intercept(g,p,b,rows){
  let best=null,miss=null;
  for(const q of rows){
   if(q.t>.65||q.t<.035)continue;
   const gap=q.z-p.z,abs=Math.abs(gap),dx=q.x-p.x;
   if(q.y<1.92&&abs<.40&&Math.abs(dx)<.65&&old.v41KeeperContact.call({},p,q,0))return {standing:true};
   const kind=q.y>1.55?(abs<.46?'vertical':'high'):q.y>.65?'mid':'low';
   const f=launch(p,clamp(dx,-.65,.85),kind==='vertical'?0:Math.sign(gap)*Math.max(0,abs-.78),kind,q,false);
   const k={...p};applyPose(k,f,Math.min(q.t,f.total-.001));
   const cost=Math.hypot(k.x-q.x,k.z-q.z)+Math.abs(q.y-k.v465JumpY-1)*.18;
   if(!miss||cost<miss.cost)miss={f,cost,q};
   if(old.v41KeeperContact.call({},k,q,0)&&(!best||cost<best.cost))best={f,cost,q};
  }
  if(best)return {flight:best.f};
  // Threats that cannot be reached still receive a genuine failed attempt.
  if(miss&&miss.q.t<.40&&Math.abs(miss.q.z)<4.1)return {flight:miss.f};
  return null;
 }
 function safeApproach(g,p,b){
  if(!ownBox(p,b)||!ownBox(p,p)||b.y>.65||b.shotPhysics)return false;
  if(b.owner!==null&&!isEnemy(g,p,b))return false;
  if(b.owner===null&&(b.passFromTeam===p.team||g.players[b.from]?.team===p.team||b.from==null&&g.lastTouchTeam===p.team))return false;
  const d=dist(p,b);if(d>2.2)return false;
  const c=b.owner===null?null:g.players[b.owner];
  if(c){
   if(c.index===0||g.v4665Shielded?.(p,c,b))return false;
   // The straight path to the ball must not pass through the attacker's body.
   const dx=b.x-p.x,dz=b.z-p.z,l=dx*dx+dz*dz;
   const t=l>1e-8?((c.x-p.x)*dx+(c.z-p.z)*dz)/l:0;
   if(t>0&&t<1&&Math.hypot(c.x-p.x-t*dx,c.z-p.z-t*dz)<.43)return false;
  }
  return true;
 }
 proto.v48KeeperPlan=function(p,b,dt){
  if(!free(this)||!auto(this,p))return old.v48KeeperPlan.call(this,p,b,dt);
  if(flightActive(p))return {x:p.x,z:p.z};
  if(b.owner===this.players.indexOf(p)){p.v4881Read=null;return old.v48KeeperPlan.call(this,p,b,dt);}
  if(safeApproach(this,p,b)){
   // Already touching the physical standing shape: do not jump away from a reachable ball.
   if(old.v41KeeperContact.call({},p,b,0))return {x:p.x,z:p.z};
   if(dist(p,b)>.36&&dist(p,b)<1.85){
    const dx=b.x-p.x,dz=b.z-p.z,kind='low';
    begin(p,launch(p,dx,dz,kind,null,true));return {x:p.x,z:p.z};
   }
   return {x:b.x,z:b.z};
  }
  const shot=this.v48OpenShot(p,b),cross=b.owner===null&&b.v41Flight?.team===1-p.team&&ownBox(p,b)&&b.y>.8;
  if(!shot&&!cross){p.v4881Read=null;return old.v48KeeperPlan.call(this,p,b,dt);}
  const id=b.shotPhysics||b.v41Flight;
  let st=p.v4881Read;
  if(!st||st.id!==id||st.from!==b.from)st=p.v4881Read={id,from:b.from,age:0,wait:.025+.055*(1-unit(p,'REF')),scan:0,attempted:false};
  st.age+=dt;st.scan-=dt;p.v48Read=st;p.v482Read=st;
  if(st.age<st.wait||st.attempted)return {x:p.x,z:p.z};
  if(st.scan<=0){
   st.scan=.045;
   const rows=forecast(this,p,b),a=intercept(this,p,b,rows);
   if(a?.flight){st.attempted=true;begin(p,a.flight);return {x:p.x,z:p.z};}
   if(a?.standing)return {x:p.x,z:p.z};
   const q=rows.find(q=>q.t<.8);
   if(q)return {x:p.x,z:clamp(q.z,-4.2,4.2)};
  }
  return {x:p.x,z:p.z};
 };
 proto.v4662KeeperTarget=function(p,b,prior,opp,box){
  if(free(this)&&auto(this,p)&&safeApproach(this,p,b))return {x:b.x,z:b.z};
  return old.v4662KeeperTarget.call(this,p,b,prior,opp,box);
 };
 // Ball possession can change only on the already-existing physical contact
 // geometry, from a clear unshielded path within the keeper's penalty area.
 function tryClaim(g,p,b){
  if(!p||!auto(g,p)||!safeApproach(g,p,b)||!old.v41KeeperContact.call({},p,b,0))return false;
  const i=g.players.indexOf(p),oldOwner=b.owner,point={x:b.x,y:b.y,z:b.z};
  if(oldOwner===i)return false;
  g.receiveBall(i);
  if(b.owner!==i)return false;
  p.v4881LastClaim={previousOwner:oldOwner,...point,kind:p.v4881Flight?.kind||'standing',tick:g.seconds};
  if(!flightActive(p)){const f=launch(p,0,0,'low',null,true);f.up=0;f.air=0;f.total=.42;begin(p,f);}
  b.vx=b.vy=b.vz=0;g.keeperHold=0;g.lastTouchPlayer=i;g.lastTouchTeam=p.team;
  b.v41Flight=null;b.v41Loose=null;b.passTarget=null;b.passFromTeam=null;b.passTravel=null;b.passAssist=0;
  g.v438RecordTouch?.(i);return true;
 }
 // Resolve a ball already in physical reach before an older AI layer can
 // release a shot from the carrier. Then run the unchanged team AI.
 proto.updateAI=function(dt){
  if(free(this))for(const p of [this.players[0],this.players[11]])if(tryClaim(this,p,this.ball))break;
  return old.updateAI.call(this,dt);
 };
 proto.resolveKeepers=function(dt){
  const b=this.ball;
  if(free(this))for(const p of [this.players[0],this.players[11]])if(tryClaim(this,p,b))return;
  // A high cross can intersect a translated upright or diving shape above
  // the old stationary cross-claim height. Only real contact can claim/punch.
  if(free(this)&&b.owner===null&&b.v41Flight&&b.y>.8)for(const p of [this.players[0],this.players[11]]){
   if(!p||!auto(this,p)||!flightActive(p)||b.v41Flight.team===p.team||!ownBox(p,b)||b.saveBlockedBy===this.players.indexOf(p)||!this.v41KeeperContact(p,b,0))continue;
   if(this.v473CrossPunch?.(p,b))return;
   this.receiveBall(this.players.indexOf(p));this.keeperHold=0;return;
  }
  return old.resolveKeepers.call(this,dt);
 };
}
export function patchV4881Presentation(html){
 const rep=(a,b)=>{if(html.split(a).length!==2)throw Error('V48.8.1 renderer anchor '+a.slice(0,100));html=html.replace(a,()=>b);};
 // The existing snapshot fields carry physical root motion, height and pose.
 rep("const drawBall=MatchGame.prototype.renderBall;",String.raw`
 function v4881HeldPoint(p,h){
  const progress=p.diveTimer>0?clamp(1-p.diveTimer/(p.diveTotal||.88),0,1):0,reach=clamp(progress*5,0,1)*clamp((1-progress)*3.3,0,1);
  const scoop=p.diveTimer>0&&p.diveTotal<=.43,dir=p.diveDirection||1,forward=.23+(scoop?.22*reach:-.15*reach);
  const low=scoop?.38:lerp(1.45,p.diveHeight==='high'?1.15:.49,reach)*.71+.18;
  return [p.x+Math.sin(p.face)*forward,lerp(1.13*h,low,reach)+(p.v465JumpY||0),p.z+Math.cos(p.face)*forward+(scoop?0:dir*.83*reach)];
 }
 const drawBall=MatchGame.prototype.renderBall;
`);
 rep("const offset=taker?.07:.23, y=(taker?1.82:1.13)*h+(q.v465JumpY||0);",String.raw`if(!taker&&p?.index===0&&!this.penaltyFlight&&!this.onlineShootout&&(p.diveTimer>0||p.v465JumpY>0)){
      const hold=v4881HeldPoint(p,h);this.r.layer=4;
      this.r.draw(this.r.gl?'football':'sphere',hold[0],hold[1],hold[2],.224,.224,.224,pigment('#f3f8f5'),p.face);return;
    }
    const offset=taker?.07:.23, y=(taker?1.82:1.13)*h+(q.v465JumpY||0);`);
 rep("const lean=.12*stride+ready*.15+receive*.06+.08*header+.1*disappointed-.9*slide-1.42*bike+.15*(p.stumbleTimer>0);","const scoop=keeper&&owns&&p.diveTimer>0&&p.diveTotal<=.43&&!this.penaltyFlight&&!this.onlineShootout;const lean=.12*stride+ready*.15+receive*.06+.08*header+.1*disappointed-.9*slide-1.42*bike+.15*(p.stumbleTimer>0)+(scoop?.94*dive:0);");
 rep("dive*1.48*(p.diveDirection||1)*(-sn||1);","dive*(scoop?0:1.48)*(p.diveDirection||1)*(-sn||1);");
 rep("if(dive||throwIn){",String.raw`if(keeper&&owns&&(dive||p.v465JumpY>0)&&!this.penaltyFlight&&!this.onlineShootout){
        const hold=v4881HeldPoint(p,h);
        hand[0]=hold[0]+side*.082*h*cs;hand[1]=hold[1];hand[2]=hold[2]-side*.082*h*sn;
        for(let axis=0;axis<3;axis++)elbow[axis]=.54*shoulder[axis]+.46*hand[axis];
      }
      if(dive||throwIn){`);

 // Keep the visual torso and hands aligned with the actual contact regions.
 rep("if(keeper&&(dive||punch)&&Number.isFinite(st.contactX)){",`if(keeper&&dive&&p.diveTimer>0&&!this.penaltyFlight&&b?.shotPhysics?.v4665Kind!=='penalty'){
        const progress=clamp(1-p.diveTimer/(p.diveTotal||.88),0,1),reach=clamp(progress*5,0,1)*clamp((1-progress)*3.3,0,1);
        const dir=p.diveDirection||1,cy=lerp(1.45,p.diveHeight==='high'?1.15:.49,reach)*.71+.18+(p.v465JumpY||0),weight=reach*(side===Math.sign(-sn*dir)?1:.72);
        const target=[p.x+sn*.13*h,cy,p.z+dir*(1.00*h-side*.04)];
        for(let axis=0;axis<3;axis++){hand[axis]=lerp(hand[axis],target[axis],weight);elbow[axis]=lerp(elbow[axis],.52*shoulder[axis]+.48*hand[axis],weight);}
      }
      if(keeper&&(dive||punch)&&Number.isFinite(st.contactX)){`);
 rep("if(keeper&&p.v465JumpY>0&&!this.penaltyFlight","if(keeper&&p.v465JumpY>0&&!dive&&!this.penaltyFlight");
 return html;
}
