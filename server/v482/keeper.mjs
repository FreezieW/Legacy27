// V48.2 keeper-only decision patch. No change to physical contact, shot launch,
// locomotion integrator, penalty paths, outfield AI, or historical replay engines.
export function patchV482Keeper(source){
 const marker='window.LegacyMatch=MatchGame;';
 if(source.split(marker).length!==2)throw Error('V48.2 keeper marker');
 return source.replace(marker,()=> '('+keeperRestoration.toString()+')();\n'+marker);
}
function keeperRestoration(){
 const proto=MatchGame.prototype,previous=proto.v48KeeperPlan;
 const unit=(p,k,d=73)=>clamp((Number(p.info?.stats?.[k])||d)/100,.25,.99);
 const side=p=>p.team===0?1:-1;
 // Exact existing ball integration on a disposable state. No hidden shot target.
 // Only sample the local interception plane, up to 0.65 seconds ahead.
 function impact(g,p,b){
  const s=side(p),ball={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,spin:b.spin||0,owner:null,from:b.from,shotPhysics:{variant:b.shotPhysics.variant}},dummy={ball,players:[],wallContext:null};
  if((b.x-p.x)*s<-.58)return null;
  let before={x:ball.x,y:ball.y,z:ball.z};
  for(let n=1;n<=39;n++){
   g.v472SpinStep(ball,1/60);g.v464FreeBall.call(dummy,1/60);
   if(!ball.shotPhysics||ball.vx*s>=0)break;
   const a=(before.x-p.x)*s,d=(ball.x-p.x)*s;
   if(d<=0){
    const f=clamp(a/Math.max(.00001,a-d),0,1);
    return {x:p.x,y:lerp(before.y,ball.y,f),z:lerp(before.z,ball.z,f),t:(n-1+f)/60,vx:ball.vx,vy:ball.vy,vz:ball.vz};
   }
   before={x:ball.x,y:ball.y,z:ball.z};
  }
  return null;
 }
 function coast(p,t){return (1-Math.exp(-12.5*t))/12.5;}
 function poseHits(g,p,q,mode,dir,total){
  const k={...p,x:p.x+p.vx*coast(p,q.t),z:p.z+p.vz*coast(p,q.t),diveTimer:mode==='standing'?0:Math.max(.001,total-q.t),diveTotal:total,diveDirection:dir,diveHeight:mode==='high'?'high':'low'};
  return g.v41KeeperContact.call({},k,q,0);
 }
 function choose(g,p,q,near){
  const z=p.z+p.vz*coast(p,q.t),gap=q.z-z,dir=Math.sign(gap)||1,abs=Math.abs(gap);
  // A body already in the path is better than unnecessarily falling away.
  if(poseHits(g,p,q,'standing',dir,.88))return null;
  const total=near?.56:.78;
  const options=q.y<.56?[['foot',-dir],['low',dir],['high',dir]]:q.y<1.12?[['low',dir],['high',dir]]:[['high',dir],['low',dir]];
  for(const [kind,direction] of options)if(poseHits(g,p,q,kind,direction,total))return {kind,direction,total};
  // Attempt an honest missed save for a threatening trajectory even when
  // neither pose can physically touch the ball. Never change ball/contact.
  // Wait until close to the impact so movement still has time to help.
  if(abs>.55&&abs<6.4&&q.y<2.7&&q.t<(near?.17:.14))
   return {kind:q.y<.56?'low':q.y<1.12?'mid':'high',direction:dir,total};
  return null;
 }
 function begin(p,st,choice){
  st.attempted=true;st.kind=choice.kind;
  p.diveTotal=choice.total;p.diveTimer=choice.total;p.diveDirection=choice.direction;
  // V47.4 renderer and V47.5 snapshots already carry this pose selector.
  p.diveHeight=choice.kind; // high vs non-high collision dimensions are unchanged
 }
 proto.v48KeeperPlan=function(p,b,dt){
  if(!this.v48OpenShot(p,b)){p.v482Read=null;return previous.call(this,p,b,dt);}
  const s=side(p),goal=-s*FIELD_X;
  let st=p.v482Read;
  if(!st||st.shot!==b.shotPhysics||st.from!==b.from){
   const origin=this.v439Shot?.index===b.from?this.v439Shot.x:b.x;
   const distance=(origin-goal)*s,near=distance<=18.5;
   // Reflex window from visible flight; no charge, aim or private input.
   const facing=clamp((Math.sin(p.face)*(b.x-p.x)+Math.cos(p.face)*(b.z-p.z))/(Math.hypot(b.x-p.x,b.z-p.z)||1),-1,1);
   const wait=clamp(.035+.07*(1-unit(p,'REF'))+.027*(1-facing),.035,.13);
   st=p.v482Read={shot:b.shotPhysics,from:b.from,near,age:0,wait,scan:0,point:null,attempted:false,kind:null};
  }
  st.age+=dt;st.scan-=dt;
  // Preserve the V48 distance-shot forecast and locomotion, adding only
  // late failed-attempt animation where the ball is clearly out of reach.
  if(!st.near){
   const target=previous.call(this,p,b,dt);
   if(p.diveTimer>0||p.v465JumpElapsed!=null||st.attempted)return target;
   const t=(p.x-b.x)/b.vx;
   if(t>0&&t<.14&&Math.abs(b.z+b.vz*t-p.z)>2.35&&Math.abs(b.z+b.vz*(goal-b.x)/b.vx)<4.0){
    const q=impact(this,p,b);
    if(q&&Math.abs(q.z-p.z)>2.25&&q.y<2.65)begin(p,st,{kind:q.y>1.12?'high':'low',direction:Math.sign(q.z-p.z)||1,total:.78});
   }
   return p.diveTimer>0?{x:p.x,z:p.z}:target;
  }
  // Keep the V48 read state current for handling decisions, but do not use
  // its overly restrictive reachable-point dive gate for nearby shots.
  let read=p.v48Read;
  if(!read||read.shot!==b.shotPhysics)read=p.v48Read={shot:b.shotPhysics,from:b.from,age:0,wait:st.wait,x:p.x,z:p.z};
  read.age=st.age;
  if(p.diveTimer>0||p.v465JumpElapsed!=null)return {x:p.x,z:p.z};
  if(st.age<st.wait)return {x:p.x,z:p.z};
  if(st.scan<=0){st.scan=.05;st.point=impact(this,p,b);}
  const q=st.point;
  const t=(p.x-b.x)/b.vx;
  if(!q||t<0)return {x:p.x,z:p.z};
  // Refresh timing between short scans; recompute at most once per 3 ticks,
  // and at the final decision so the tested pose matches actual flight.
  const projected={...q,t:Math.max(0,t)};
  const goalZ=b.z+b.vz*(goal-b.x)/b.vx;
  const threatening=Math.abs(goalZ)<4.4||Math.abs(q.z)<3.9;
  if(threatening&&!st.attempted&&t<.26){
   const point=impact(this,p,b)||projected;
   const choice=choose(this,p,point,true);
   if(choice){begin(p,st,choice);return {x:p.x,z:p.z};}
   // Existing overhead two-hand animation, without widening the contact.
   if(t>.075&&point.y>1.95&&point.y<2.55&&Math.abs(point.z-p.z)<.55){
    st.attempted=true;st.kind='jump';p.v465JumpElapsed=0;p.v465JumpY=0;return {x:p.x,z:p.z};
   }
  }
  // Hold the existing depth and use the ordinary V48 speed cap to cover
  // the actual observed path. This avoids chasing an unreachable depth.
  return {x:p.x,z:clamp(q.z,-6.8,6.8)};
 };
}

// V48.2 only: use the existing V47.4 joint rig and the existing diveHeight
// snapshot field. No meshes, dimensions, collision tests or new wire fields.
export function patchV482Presentation(html){
 const rep=(a,b)=>{if(html.split(a).length!==2)throw Error('V48.2 pose anchor '+a.slice(0,100));html=html.replace(a,()=>b);};
 // V48's deflection leaves 'from' as the shooter, so the existing rig's
 // parry arm cue was unreachable for these real saves.
 rep("const parry=b?.saveBlockedBy===i&&b?.from===i&&!owns&&b.lock>0;","const parry=b?.saveBlockedBy===i&&!owns&&b.lock>0&&(b.from===i||(keeper&&!b.shotPhysics&&Number.isInteger(b.from)&&this.players[b.from]?.team!==p.team));");
 rep("const lift=(dive&&p.diveHeight==='high'?.39*dive:0)","const lift=(dive*(p.diveHeight==='high'?.39:p.diveHeight==='mid'?.15:0))");
 rep("const ankleX=side*(footSet+.025*shield)+(kicking&&st.kind==='finesse'?kick*.16:0)+side*.115+swing*lateral*.22+sweep;","const saveFoot=keeper&&p.diveHeight==='foot'&&side===Math.sign((p.diveDirection||1)*sn)?dive:0;\n      const ankleX=side*(footSet+.025*shield)+(kicking&&st.kind==='finesse'?kick*.16:0)+side*.115+swing*lateral*.22+sweep+side*.14*saveFoot;");
 rep("dive*(p.diveHeight==='high'?.68:.36)","dive*(p.diveHeight==='high'?.68:p.diveHeight==='mid'?.49:.36)");
 return html;
}
