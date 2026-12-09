// V48 development candidate. Deliberately not selected by the production version dispatcher.
// The patch is applied to the composed V47.3 simulation (V47.5 runtime baseline),
// not to the archived source. Historical proof versions are left alone.
export function patchV48Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V48 anchor mismatch: '+a.slice(0,120));source=source.replace(a,()=>b);};
 // The existing set-piece and cross branches continue to use their existing paths.
 replace('   if(!dangerous)continue;', '   if(this.v48OpenShot(p,b)){this.v48Save(p,b,dt);continue;}\\n   if(!dangerous)continue;'.replace('\\n','\n'));
 const steer='const dx=destX-p.x,dz=destZ-p.z,d=Math.hypot(dx,dz);';
 replace(steer,'if(isKeeper){const target=this.v48KeeperPlan(p,b,dt);if(target){destX=target.x;destZ=target.z;}}\\n '+steer.replace('\\n','\n'));
 // Limit intentional open-play interception to the existing ordinary locomotion cap.
 // Keep penalties, crosses, manual movement and all original collision geometry.
 const speed="const aiResponse=isKeeper?";
 replace(speed,'if(isKeeper&&this.v48OpenShot(p,b))targetSpeed=4.15+clamp((Number(p.info.stats.REF)||73)/100,.25,.99)*.65;\\n  '+speed);
 source=source.replaceAll('\\n  const aiResponse=isKeeper?', '\n  const aiResponse=isKeeper?').replaceAll('\\n const dx=destX-p.x','\n const dx=destX-p.x');
 replace('window.LegacyMatch=MatchGame;','('+keeperRuntime.toString()+')();\nwindow.LegacyMatch=MatchGame;');
 return source;
}
function keeperRuntime(){
 const proto=MatchGame.prototype,old=proto.v4662KeeperTarget;
 const unit=(p,key,fallback=70)=>clamp((Number(p.info?.stats?.[key])||fallback)/100,.25,.99);
 const side=p=>p.team===0?1:-1;
 const keeperLimit=p=>4.15+unit(p,'REF',73)*.65;
 const idx=(g,p)=>g.players.indexOf(p);
 function eligible(g,b){
  return !g.restart&&!g.goalFlow&&!g.penaltyFlight&&!g.wallContext?.active&&!g.onlineShootout&&b.owner===null&&
   !!b.shotPhysics&&!b.shotPhysics.v4665Kind&&!g.v4662Setpiece&&
   !['penalty','freekick'].includes(b.shotPhysics.variant)&&!b.v41Flight;
 }
 proto.v48OpenShot=function(p,b){
  return eligible(this,b)&&b.vx*(-side(p))>1&&this.players[b.from]?.team!==p.team;
 };
 // Before release: position with visible ball, open angle and cover; no input/aim inspection.
 proto.v4662KeeperTarget=function(p,b,prior,opp,box){
  if(!opp||!this.v4662Open(b))return old.call(this,p,b,prior,opp,box);
  const c=this.players[b.owner],s=side(p),goal=-s*FIELD_X,d=Math.max(.5,(b.x-goal)*s),position=unit(p,'POS',p.info?.stats?.REF||73);
  if(!c||c.team===p.team)return prior;
  const near=Math.atan2(b.z-3.66,d),far=Math.atan2(b.z+3.66,d);
  let depth=clamp(1.7+.9*position-.6*Math.abs(b.z)/Math.max(4,d),1.2,2.7);
  let covered=false;
  for(let i=p.team*11+1;i<(p.team+1)*11;i++){const q=this.players[i];if((c.x-q.x)*s>0&&Math.abs(q.z-c.z)<3.8&&dist(q,c)<7){covered=true;break;}}
  const towards=-s*c.vx,control=dist(c,b),timeToBall=dist(p,b)/keeperLimit(p),timeToGoal=d/Math.max(3,towards+1);
  if(box&&!covered&&Math.abs(b.z)<9&&d>5&&d<17&&towards>1.6&&timeToBall<timeToGoal*(control>1.1?.98:.68))depth=clamp(d*.42,3.0,8.0);
  const z=clamp(b.z-Math.tan((near+far)*.5)*(d-depth),-4.4,4.4);
  return {x:goal+s*depth,z};
 };
 function reaction(g,p,b){
  const dx=b.x-p.x,dz=b.z-p.z,dd=Math.hypot(dx,dz)||1;
  let screened=0;
  for(const q of g.players){if(q===p||q.index===0||idx(g,q)===b.from)continue;
   const along=((q.x-p.x)*dx+(q.z-p.z)*dz)/(dd*dd);
   if(along>.06&&along<.94&&Math.abs((q.x-p.x)*dz-(q.z-p.z)*dx)/dd<.65)screened++;
  }
  const facing=clamp((Math.sin(p.face)*dx+Math.cos(p.face)*dz)/dd,-1,1);
  return clamp(.115+.105*(1-unit(p,'REF'))+.045*(1-facing)+Math.min(.15,.06*screened),.115,.42);
 }
 // Sample the same spin/drag/gravity/bounce solver on a disposable ball.
 // Only observed physical state is supplied; the shooter's hidden target/aim
 // and input are deliberately omitted. The forecast is revised after release.
 function forecast(g,p,b,remaining){
  const s=side(p),goal=-s*FIELD_X,max=keeperLimit(p),ref=unit(p,'REF'),div=unit(p,'DIV',p.info?.stats?.REF||70);
  const ball={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,spin:b.spin||0,owner:null,from:b.from,shotPhysics:{variant:b.shotPhysics.variant}};
  const dummy={ball,players:[],wallContext:null};
  let best=null,fall=null;
  for(let n=1;n<=120;n++){
   const h=1/60,t=n*h;
   g.v472SpinStep(ball,h);g.v464FreeBall.call(dummy,h);
   const depth=(ball.x-goal)*s;
   if(depth<-.12||Math.abs(ball.z)>FIELD_Z||!ball.shotPhysics||ball.vx*s>=0)break;
   if(n%3!==0||depth>12||depth<1.38||Math.abs(ball.z)>8.5||ball.y>2.65)continue;
   const move=Math.max(0,t-remaining),coast=Math.min(t,remaining),x0=p.x+p.vx*coast*.55,z0=p.z+p.vz*coast*.55;
   const depthLimit=Math.max(3.2,(p.x-goal)*s),targetDepth=clamp(depth,1.4,depthLimit);
   // Only plan at points inside the actual movement corridor; the former
   // first-reachable candidate could lie ahead of the clamped steering target.
   if(Math.abs(depth-targetDepth)>.42)continue;
   const dx=ball.x-x0,dz=ball.z-z0,need=Math.hypot(dx,dz),against=need>.001?Math.max(0,-(p.vx*dx+p.vz*dz)/need):0;
   // Account for finite acceleration and changing direction, not distance / speed alone.
   const accel=8.5,delay=against/Math.max(max*accel,1),travel=max*Math.max(0,move-delay-(1-Math.exp(-accel*move))/accel);
   const lateralReach=move>.16?.70+.36*div:.48;
   const needBody=Math.hypot(Math.max(0,Math.abs(dx)-.42),Math.max(0,Math.abs(dz)-lateralReach));
   const reachable=needBody<=travel&&ball.y<2.15+.30*div;
   const cost=needBody-travel+Math.max(0,ball.y-1.80)*1.5;
   const point={x:ball.x,z:ball.z,y:ball.y,t,reachable,cost};
   if(!fall||cost<fall.cost)fall=point;
   if(reachable&&(!best||cost<best.cost-.12))best=point;
  }
  return best||fall;
 }
 proto.v48KeeperPlan=function(p,b,dt){
  if(!this.v48OpenShot(p,b)){p.v48Read=null;return null;}
  let st=p.v48Read;
  if(!st||st.shot!==b.shotPhysics||st.from!==b.from){
   st=p.v48Read={shot:b.shotPhysics,from:b.from,age:0,wait:reaction(this,p,b),scan:0,point:null,x:p.x,z:p.z};
  }
  st.age+=dt;st.scan-=dt;
  const remain=Math.max(0,st.wait-st.age);
  if(remain>0)return {x:st.x,z:st.z};
  if(st.scan<=0){
   st.scan=.075;st.point=forecast(this,p,b,0);
  }
  const target=st.point;
  if(!target||p.diveTimer>0||p.v465JumpElapsed!=null)return {x:p.x,z:p.z};
  const s=side(p),goal=-s*FIELD_X;
  const dx=target.x-p.x,dz=target.z-p.z;
  // A dive is a committed pose, not a way to increase movement speed.
  // Choose only an approximately reachable local contact point; the real
  // v41KeeperContact gate below remains the final decision.
  if(target.t<.27&&target.t>.045&&Math.abs(dx)<1.20&&Math.abs(dz)>.44&&Math.abs(dz)<1.27&&target.y<1.65){
   p.diveTotal=.88;p.diveTimer=.88;p.diveDirection=Math.sign(dz);p.diveHeight=target.y>1.15?'high':'low';
   return {x:p.x,z:p.z};
  }
  if(target.t>.10&&target.t<.38&&Math.abs(dx)<1.5&&Math.abs(dz)<.50&&target.y>1.88&&target.y<2.45){
   p.v465JumpElapsed=0;p.v465JumpY=0;return {x:p.x,z:p.z};
  }
  return {x:goal+s*clamp((target.x-goal)*s,1.4,Math.max(3.2,(p.x-goal)*s)),z:clamp(target.z,-6.8,6.8)};
 };
 // This branch executes only after the actual contact test. Neither prediction,
 // rating, distance category nor animation can manufacture a save.
 proto.v48Save=function(p,b,dt){
  if(!this.v41KeeperContact(p,b,dt))return;
  const i=idx(this,p),handling=unit(p,'HAN',p.info?.stats?.REF||70),speed=Math.hypot(b.vx,b.vy,b.vz),dz=Math.abs(b.z-p.z);
  const st=p.v48Read,prepared=st&&st.age>=st.wait,balanced=Math.hypot(p.vx,p.vz)<2.1,central=dz<.44;
  const incomingX=b.vx,incomingZ=b.vz,incomingY=b.y;
  // A direct body collision is effective even before conscious reaction.
  // Handling decides clean possession versus a physically bounded deflection.
  b.saveBlockedBy=i;
  const secure=central&&incomingY<1.65&&speed<20+12*handling&&p.diveTimer<=0&&(prepared||balanced);
  b.shotPhysics=null;b.spin=0;b.passAssist=0;b.passTarget=null;b.passTravel=null;b.passFromTeam=null;
  this.lastTouchTeam=p.team;this.lastTouchPlayer=i;this.saves[p.team]++;
  if(secure){
   b.owner=i;b.from=i;b.lock=.28;b.vx=b.vy=b.vz=0;b.y=.22;b.x=p.x+Math.sin(p.face)*.65;b.z=p.z+Math.cos(p.face)*.65;this.keeperHold=0;
  }else{
   const dir=Math.sign(b.z-p.z)||Math.sign(incomingZ)||1,energy=Math.max(.1,speed);
   // Leave the ball at its contact position. V47.3 can still redirect difficult
   // successful contacts behind the end line, with its existing energy gate.
   b.owner=null;b.lock=.32;b.vx=side(p)*Math.min(11,Math.abs(incomingX)*.38);
   b.vz=dir*Math.min(13,energy*.43);b.vy=Math.min(incomingY<.65?1.7:4.1,energy*.14);
   if(incomingY<.65&&p.diveTimer>0)p.diveHeight='low';
  }
 };
}
