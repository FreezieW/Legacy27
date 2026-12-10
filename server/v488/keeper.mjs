// V48.8 candidate: observed-flight decisions, no new hitbox or wire fields.
export function patchV488Keeper(source){
 const marker='window.LegacyMatch=MatchGame;';
 if(source.split(marker).length!==2)throw Error('V48.8 keeper anchor');
 return source.replace(marker,()=> '('+runtime.toString()+')();\n'+marker);
}
function runtime(){
 const proto=MatchGame.prototype,old=proto.v48KeeperPlan,oldTarget=proto.v4662KeeperTarget,oldCross=proto.v473CrossKeeperTarget,contact=proto.v41KeeperContact;
 const step=1/60,side=p=>p.team===0?1:-1,unit=(p,k,d=73)=>clamp((Number(p.info?.stats?.[k])||d)/100,.25,.99);
 const vec=b=>[b.x,b.y,b.z,b.vx,b.vy,b.vz,b.spin||0],same=(a,b)=>a&&a.every((v,i)=>Math.abs(v-b[i])<1e-5);
 const limit=p=>4.15+unit(p,'REF')*.65;
 function advance(k,x,z,max){
  const dx=x-k.x,dz=z-k.z,d=Math.hypot(dx,dz),v=d>.22?max*Math.min(1,d/1.35):0;
  k.vx=lerp(k.vx,d?dx/d*v:0,step*12.5);k.vz=lerp(k.vz,d?dz/d*v:0,step*12.5);
  k.x=clamp(k.x+k.vx*step,-FIELD_X+1.4,FIELD_X-1.4);k.z=clamp(k.z+k.vz*step,-FIELD_Z+1.6,FIELD_Z-1.6);
 }
 function forecast(g,p,b,st){
  const v=vec(b),cached=st.rows;
  if(cached&&same(cached[0]?.v,v))return cached;
  if(cached&&same(cached[1]?.v,v)){cached.shift();return cached;}
  // Exact disposable free-ball solver; no private aim, future target or opponent inputs.
  const ball={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,spin:b.spin||0,owner:null,from:b.from,shotPhysics:b.shotPhysics?{variant:b.shotPhysics.variant,v4665Kind:b.shotPhysics.v4665Kind}:null},dummy={ball,players:[],wallContext:null};
  const rows=[],s=side(p);
  for(let i=0;i<=120;i++){
   rows.push({...ball,v:vec(ball)});
   if(Math.abs(ball.x)>FIELD_X+.14||Math.abs(ball.z)>FIELD_Z||i>0&&ball.vx*s>=0)break;
   g.v472SpinStep(ball,step);g.v464FreeBall.call(dummy,step);
  }
  return st.rows=rows;
 }
 function state(g,p,b,dt){
  let st=p.v488Read;
  const shot=b.shotPhysics||b.v41Flight;
  if(!st||st.shot!==shot||st.from!==b.from){
   const facing=clamp((Math.sin(p.face)*(b.x-p.x)+Math.cos(p.face)*(b.z-p.z))/(Math.hypot(b.x-p.x,b.z-p.z)||1),-1,1);
   st=p.v488Read={shot,from:b.from,age:0,wait:.016+.055*(1-unit(p,'REF'))+.017*(1-facing),rows:null,refresh:0,target:null,attempted:false,kind:null};
  }
  st.age+=dt;st.refresh-=dt;return st;
 }
 function choose(g,p,rows){
  const goal=-side(p)*FIELD_X,max=limit(p),depth=Math.max(3.35,(p.x-goal)*side(p)),s=side(p),div=unit(p,'DIV',p.info?.stats?.REF||73);
  // Fixed small candidate set. Each candidate traces the existing movement once,
  // instead of resimulating every path from zero for every future frame.
  const options=[];
  for(let i=2;i<rows.length;i+=6){
   const q=rows[i],d=(q.x-goal)*s;if(d<.4||d>depth+.7||Math.abs(q.z)>5||q.y>2.65)continue;
   options.push({x:goal+s*clamp(d,1.4,depth),z:clamp(q.z,-4.2,4.2)});
  }
  const last=rows.at(-1),z=clamp(last?.z??p.z,-4.1,4.1);
  options.push({x:p.x,z},{x:goal+s*1.4,z},{x:p.x,z:p.z});
  let best=null,miss=null;
  for(const opt of options){
   const k={...p};
   for(let i=1;i<rows.length;i++){
    const q=rows[i],t=i*step;advance(k,opt.x,opt.z,max);
    if(Math.abs(q.x-k.x)>.95||q.y>2.65)continue;
    const cost=Math.hypot(q.x-k.x,q.z-k.z)+Math.max(0,q.y-2)*.4+t*.12;
    if(!miss||cost<miss.cost)miss={...opt,cost};
    const stand=contact.call({}, {...k,diveTimer:0,v465JumpY:0},q,0);
    const jump=q.y>1.55&&t>.09&&contact.call({}, {...k,diveTimer:0,v465JumpY:.48},q,0);
    if(stand||jump){const c=cost+(jump?.12*(1-div):0);if(!best||c<best.cost)best={...opt,cost:c};}
   }
  }
  return best||miss||{x:p.x,z};
 }
 function pose(g,p,rows,target){
  const standing={...p},coast={...p},max=limit(p),div=unit(p,'DIV',p.info?.stats?.REF||73);
  let miss=null,choice=null;
  for(let i=1;i<Math.min(rows.length,31);i++){
   const q=rows[i],t=i*step;advance(standing,target.x,target.z,max);advance(coast,p.x,p.z,max);
   if(Math.abs(q.x-standing.x)<.58&&contact.call({}, {...standing,diveTimer:0,v465JumpY:0},q,0))return null;
   if(Math.abs(q.x-coast.x)>.72||q.y>2.8)continue;
   const gap=q.z-coast.z,dir=Math.sign(gap)||1;
   const modes=q.y>.98?['high','jump']:q.y<.56?['foot','low']:['mid','low','high'];
   for(const kind of modes)for(const total of [.38+.12*(1-div),.58,.78]){
    if(t>=total||kind==='jump'&&Math.abs(gap)>.64)continue;
    const k={...coast,diveTimer:kind==='jump'?0:total-t,diveTotal:total,diveHeight:kind,diveDirection:kind==='foot'?-dir:dir,v465JumpY:kind==='jump'||kind==='high'?.48*Math.sin(Math.PI*clamp(t/.56,0,1)):0};
    if(contact.call({},k,q,0)&&!choice)choice={kind,dir:k.diveDirection,total};
   }
   if(t<.12&&Math.abs(q.z)<4.0&&q.y<2.8)miss={kind:q.y>1.12?'high':q.y<.56?'low':'mid',dir,total:.58};
  }
  return choice||miss;
 }
 function begin(p,st,a){
  st.attempted=true;st.kind=a.kind;
  if(a.kind==='jump'||a.kind==='high'){p.v465JumpElapsed=0;p.v465JumpY=0;}
  if(a.kind!=='jump'){p.diveTotal=a.total;p.diveTimer=a.total;p.diveDirection=a.dir;p.diveHeight=a.kind;}
 }
 proto.v48KeeperPlan=function(p,b,dt){
  if(!this.v48OpenShot(p,b)||this.v4662Human?.(p)){p.v488Read=null;return old.call(this,p,b,dt);}
  const st=state(this,p,b,dt);p.v48Read=st;p.v482Read=st;
  if(st.age<st.wait||p.diveTimer>0||p.v465JumpElapsed!=null)return {x:p.x,z:p.z};
  // Recompute expensive trajectories only on a bounded cadence; any deflection
  // near the keeper is immediately reconsidered from observed state.
  const near=dist(p,b)<7;
  if(st.refresh<=0||!st.rows||near&&!same(st.rows[0]?.v,vec(b))&&!same(st.rows[1]?.v,vec(b))){
   const rows=forecast(this,p,b,st);st.target=choose(this,p,rows);st.refresh=near?.05:.10;
  }else if(same(st.rows[1]?.v,vec(b)))st.rows.shift();
  const target=st.target||{x:p.x,z:p.z};
  if(near&&!st.attempted){const a=pose(this,p,forecast(this,p,b,st),target);if(a){begin(p,st,a);return {x:p.x,z:p.z};}}
  // Return to position after a completed attempt; a new release creates new state.
  return target;
 };
 proto.v4662KeeperTarget=function(p,b,prior,opp,box){
  const t=oldTarget.call(this,p,b,prior,opp,box);if(!opp||!this.v4662Open(b)||this.v4662Human?.(p))return t;
  const s=side(p),goal=-s*FIELD_X,depth=(t.x-goal)*s,carrier=this.players[b.owner];
  if(!carrier)return t;
  // Limit premature rushes against an opponent with controlled possession.
  if(depth>3.1&&dist(carrier,b)<1.12)return {x:goal+s*Math.min(depth,3.8),z:t.z};
  return t;
 };
 // Existing swept contact geometry is unchanged. Add physical crossing
 // samples only on a genuine recorded sweep, avoiding extrapolation behind
 // a post/wall deflection or before the goal line.
 proto.v41KeeperContact=function(p,b,dt){
  if(contact.call(this,p,b,dt))return true;
  const a=this.v464Sweep;if(!a||a.endX!==b.x||a.endZ!==b.z||dt<=0||Math.abs(b.x)>FIELD_X+.12)return false;
  const d=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),n=Math.min(12,Math.ceil(d/.12));
  for(let j=1;j<n;j++){const f=j/n,q={...b,x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f),z:lerp(a.z,b.z,f)};if(contact.call({},p,q,0))return true;}
  return false;
 };
}
