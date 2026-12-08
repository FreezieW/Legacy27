// V47.3: corner-specific shared physics, keeper and goal-line adjustments. Older proof versions untouched.
export function patchV473Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V47.3 anchor: '+a.slice(0,115)+' count '+(source.split(a).length-1));source=source.replace(a,()=>b);};
 replace(":(p.keeperThreat?7.4:5.0)+reflex*(p.keeperThreat?2.3:1.8);",":(p.keeperThreat?4.6:3.6)+reflex*.65;");
 replace("keeperTime=dist(p,b)/Math.max(6,10.8+(p.info.stats.REF||73)/100*4.4)","keeperTime=dist(p,b)/Math.max(3.8,4.15+(p.info.stats.REF||73)/100*.65)");
 replace("intercept=dist(p,b)/Math.max(6,10.8+(p.info.stats.REF||73)/100*4.4)","intercept=dist(p,b)/Math.max(3.8,4.15+(p.info.stats.REF||73)/100*.65)");
 replace("if(Math.random()<.48+statUnit(p,'REF',72)*.25){this.receiveBall(this.players.indexOf(p));","if(Math.random()<.48+statUnit(p,'REF',72)*.25){if(this.v473CrossPunch(p,b))return;this.receiveBall(this.players.indexOf(p));");
 replace("speed>19&&b.owner===null&&!this.goalFlow&&!this.restart","speed>(Math.abs(b.x)>FIELD_X-23&&(b.v41Flight?.kind==='cross'||b.shotPhysics)?12:19)&&b.owner===null&&!this.goalFlow&&!this.restart");
 replace("const lastTeam=this.lastTouchTeam===0||this.lastTouchTeam===1?this.lastTouchTeam:0;\n if(Math.abs(b.x)>FIELD_X){","const lastTeam=this.lastTouchTeam===0||this.lastTouchTeam===1?this.lastTouchTeam:0;\n if(Math.abs(b.x)>FIELD_X+.12){");
 replace("if(r&&Math.abs(b.x)>FIELD_X&&Math.abs(b.z)<3.66","if(r&&Math.abs(b.x)>FIELD_X+.12&&Math.abs(b.z)<3.66");
 // Before the ball has crossed the entire end line, retain play.
 // Only end-line handling is changed; sideline and indirect rule stay the same.
 replace("window.LegacyMatch=MatchGame;","("+v473Runtime.toString()+")();\nwindow.LegacyMatch=MatchGame;");
 return source;
}
function v473Runtime(){
 const p=MatchGame.prototype,old={};
 for(const k of ['beginRestart','tickRestart','takeRestart','action','v47View','renderShotAim','v41AerialDestination','checkPossession','resolveKeepers','updateUser','updateAI','v4651IntegratePlayer','v47LastAttack','startKickoff'])old[k]=p[k];
 p.v473Enabled=true;
 const sign=t=>t===0?1:-1,ctrl=(g,t)=>g.controllers?.[t]||(t===0?g:null);
 const field=(g,t)=>g.players.filter(q=>q.team===t&&q.index!==0);
 const index=(g,q)=>g.players.indexOf(q),unit=(p,k,d=70)=>clamp((Number(p.info?.stats?.[k])||d)/100,.25,.99);
 const currentCross=(b,p)=>b?.owner===null&&b.v41Flight?.kind==='cross'&&b.v41Flight.team!==p.team;
 const shotResponse=(g,q)=>g.ball?.owner===null&&!!g.ball.shotPhysics&&!currentCross(g.ball,q)&&g.ball.vx*(-sign(q.team))>1&&g.v439Shot?.team!==q.team;
 function capKeeper(g,q,manual=false){
  if(!q||q.index!==0||g.penaltyFlight?.defender===q.team||shotResponse(g,q))return;
  const max=manual?(q.v41Sprint?4.4+unit(q,'PAC')*.7:3.15+unit(q,'PAC')*.65):4.15+unit(q,'REF')*.65;
  const speed=Math.hypot(q.vx,q.vz);if(speed>max){q.vx*=max/speed;q.vz*=max/speed;}
 }
 // All keeper locomotion paths (including client prediction) use the cap at
 // integration. Real shot responses, penalty movement and physical contact stay unchanged.
 p.updateUser=function(dt){const result=old.updateUser.call(this,dt);capKeeper(this,this.players[this.active],true);return result;};
 p.v4651IntegratePlayer=function(q,dt){capKeeper(this,q,ctrl(this,q.team)?.active===index(this,q));return old.v4651IntegratePlayer.call(this,q,dt);};
 function place(q,x,z,look){q.x=x;q.z=z;q.vx=q.vz=0;q.face=Math.atan2(look.x-x,look.z-z);}
 function rankAerial(q){return unit(q,'PHY')*.40+unit(q,'HEA',q.info?.stats?.SHO||70)*.32+clamp((Number(q.info?.height)||180)/200,.75,1)*.28;}
 p.beginRestart=function(type,team,x,z){
  const result=old.beginRestart.call(this,type,team,x,z),r=this.restart;this.v473CornerFlight=null;this.v473PreviewCache=null;
  if(type!=='corner'||!r)return result;
  const s=sign(team),wing=Math.sign(z)||1,taker=this.players[r.index],ball={x:r.x,z:r.z},goal={x:s*FIELD_X,z:0};
  r.cornerAimH=0;r.cornerAimV=0;r.contactX=0;r.contactY=0;
  // Taker stands just behind the ball, facing inward, not inside the arc.
  place(taker,r.x+s*.55,r.z+wing*1.35,{x:s*(FIELD_X-11),z:0});
  const candidates=field(this,team).filter(q=>q!==taker);
  const nearest=()=>candidates.sort((a,b)=>dist(a,ball)-dist(b,ball)).shift();
  const short=nearest();r.cornerShort=index(this,short);place(short,s*(FIELD_X-9),wing*(FIELD_Z-7),ball);
  const support=candidates.slice().sort((a,b)=>a.homeX*s-b.homeX*s).slice(0,2);
  for(const q of support)candidates.splice(candidates.indexOf(q),1);
  support.forEach((q,i)=>place(q,s*(FIELD_X-38-i*7),wing*(i?-13:12),goal));
  const slots=[{x:s*(FIELD_X-5.8),z:wing*6.2},{x:s*(FIELD_X-9.2),z:0},{x:s*(FIELD_X-7.5),z:-wing*7.0},{x:s*(FIELD_X-13),z:wing*2.6},{x:s*(FIELD_X-19),z:-wing*4.5},{x:s*(FIELD_X-24),z:wing*13}];
  candidates.sort((a,b)=>rankAerial(b)-rankAerial(a)||a.index-b.index);
  r.cornerRunners=candidates.map((q,i)=>{const a=slots[i];place(q,a.x,a.z,ball);return index(this,q);});
  const defenders=field(this,1-team);
  const take=(x,z)=>{let best=0;for(let i=1;i<defenders.length;i++)if(Math.hypot(defenders[i].x-x,defenders[i].z-z)<Math.hypot(defenders[best].x-x,defenders[best].z-z))best=i;return defenders.splice(best,1)[0];};
  for(const zz of [wing*3.0,-wing*3.0])place(take(s*(FIELD_X-1.6),zz),s*(FIELD_X-1.6),zz,ball);
  for(const a of candidates){const xx=a.x+s*1.25,zz=a.z-wing*.45;place(take(xx,zz),xx,zz,ball);}
  place(take(short.x-s*2.4,short.z-wing*2.0),short.x-s*2.4,short.z-wing*2.0,ball);
  if(defenders.length)place(defenders[0],s*(FIELD_X-30),-wing*12,ball);
  const keeper=this.players[(1-team)*11];place(keeper,s*(FIELD_X-2.0),wing*1.1,ball);
  // Enforce 9.15 m opponent distance from the corner spot.
  for(const q of field(this,1-team)){const d=dist(q,ball);if(d<9.15){const f=9.15/Math.max(.001,d);q.x=clamp(ball.x+(q.x-ball.x)*f,-FIELD_X+1.4,FIELD_X-1.4);q.z=clamp(ball.z+(q.z-ball.z)*f,-FIELD_Z+1.6,FIELD_Z-1.6);}}
  const defender=ctrl(this,1-team);if(defender)defender.active=index(this,field(this,1-team).sort((a,b)=>dist(a,ball)-dist(b,ball))[0]);
  return result;
 };
 p.startKickoff=function(...args){this.v473CornerFlight=null;this.v473PreviewCache=null;return old.startKickoff.apply(this,args);};
 function selection(g,r,dt){
  const c=ctrl(g,r.team);if(!c)return;
  // Client input x/z is mirrored on the wire, secondary is screen-local.
  // Keyboard directions are already local, so apply them after unmirroring.
  const s=sign(r.team),k=c.keys||{};let h=(Number(c.stick?.x)||0)*s,v=-(Number(c.stick?.z)||0)*s;
  if(k.ArrowLeft||k.KeyA)h=-1;if(k.ArrowRight||k.KeyD)h=1;
  if(k.ArrowUp||k.KeyW)v=1;if(k.ArrowDown||k.KeyS)v=-1;
  r.cornerAimH=clamp((r.cornerAimH||0)+clamp(h,-1,1)*dt*.95,-1,1);
  r.cornerAimV=clamp((r.cornerAimV||0)+clamp(v,-1,1)*dt*.95,-1,1);
  if(c.v47Stick?.active){r.contactX=clamp(c.v47Stick.x,-1,1);r.contactY=clamp(c.v47Stick.z,-1,1);}
 }
 p.tickRestart=function(dt){
  const r=this.restart;if(r?.type!=='corner')return old.tickRestart.call(this,dt);
  r.elapsed+=dt;selection(this,r,dt);
  if(!ctrl(this,r.team)&&r.elapsed>1.75){r.cornerAimH=rand(-.45,.45);r.cornerAimV=rand(-.48,.65);r.contactX=rand(-.65,.65);r.contactY=rand(-.35,.65);return this.takeRestart(false,.52+Math.random()*.18,true);}
  if(r.elapsed>9.5)return this.takeRestart(false,.60,true);
  this.cameraX=lerp(this.cameraX,clamp(r.x,-FIELD_X+8,FIELD_X-8),.12);this.cameraZ=lerp(this.cameraZ,clamp(r.z,-FIELD_Z+13,FIELD_Z-13),.12);
  if(Math.random()<.13)this.updateHUD();
 };
 p.v473CornerTarget=function(r){
  const s=sign(r.team),w=Math.sign(r.z)||1,h=r.cornerAimH||0,v=r.cornerAimV||0;
  // Inward view direction (-s*.30,-w*.95), right=(w*.95,-s*.30).
  return {x:s*clamp(FIELD_X-11+h*w*s*10.0-v*3.5,FIELD_X-25,FIELD_X-2.6),z:clamp(-w*v*18.0-s*h*3.2,-23,23)};
 };
 p.v473CornerSpec=function(r,power=.60,local=false){
  const q=this.players[r.index],target=this.v473CornerTarget(r),s=sign(r.team),w=Math.sign(r.z)||1,quality=unit(q,'CRO',q.info?.stats?.PAS||70),curve=unit(q,'CUR',q.info?.stats?.CRV||q.info?.stats?.PAS||70);
  const stick=local&&this.v47Stick?.active?this.v47Stick:null,cx=clamp(stick?.x??r.contactX??0,-1,1),cy=clamp(stick?.z??r.contactY??0,-1,1),strength=clamp(power,.16,1),d=dist(r,target);
  const T=clamp(d/(22+quality*5)*(1+.27*cy),.72,2.25),steps=Math.max(1,Math.round(T*60)),time=steps/60;
  const spin=-cx*(95+curve*100)*(.68+.48*strength),dt=1/60;
  // Integrate a unit launch in the same rotating/air-drag coordinate system,
  // then solve the 2-D initial vector for the chosen nominal destination.
  const v={vx:1,vz:0,spin};let ax=0,az=0;
  const drag=Math.exp(-.18*dt);
  for(let i=0;i<steps;i++){this.v472SpinStep(v,dt);ax+=v.vx*(1+drag)*dt*.5;az+=v.vz*(1+drag)*dt*.5;v.vx*=drag;v.vz*=drag;}
  const dx=target.x-r.x,dz=target.z-r.z,den=ax*ax+az*az||1,force=(.66+.57*strength)*(.92+.10*quality);
  const vx=(dx*ax+dz*az)/den*force,vz=(dz*ax-dx*az)/den*force;
  const endY=clamp(1.22+.32*cy,.72,1.8),vy=7.6*time+(endY-.23)/time;
  return {vx,vz,vy,spin,y:.23,target,time,technique:Math.abs(cx)<.13?'GERADE':cx*w*s>0?'ZUM TOR':'VOM TOR WEG'};
 };
 p.v473CornerPreview=function(r,power=.60){
  const q=this.players[r.index],stick=this.v47Stick?.active?this.v47Stick:null;
  const key=[r.team,r.index,r.x,r.z,r.cornerAimH,r.cornerAimV,stick?.x??r.contactX,stick?.z??r.contactY,power,q.info?.id].join('|');
  if(this.v473PreviewCache?.key===key)return this.v473PreviewCache;
  const spec=this.v473CornerSpec(r,power,true),b={x:r.x,z:r.z,y:spec.y,vx:spec.vx,vy:spec.vy,vz:spec.vz,spin:spec.spin,owner:null,from:r.index,lock:0,shotPhysics:null,v41Flight:{kind:'cross',team:r.team,offside:[]}};
  const dummy={ball:b,players:[],wallContext:null},points=[{x:b.x,y:b.y,z:b.z}];let landing=null;
  for(let i=1;i<=180;i++){this.v472SpinStep(b,1/60);this.v464FreeBall.call(dummy,1/60);if(i%4===0)points.push({x:b.x,y:b.y,z:b.z});if(!landing&&b.vy<0&&b.y<=1.50)landing={x:b.x,y:b.y,z:b.z,time:i/60};
   if(b.x>FIELD_X+.12||b.x<-FIELD_X-.12||Math.abs(b.z)>FIELD_Z+.12||b.vy<0&&b.y<=.75||landing&&i/60>landing.time+.35)break;}
  if(!landing)landing={x:b.x,y:b.y,z:b.z,time:Math.max(.25,(points.length-1)*4/60)};
  return this.v473PreviewCache={key,points,landing,spec};
 };
 p.takeRestart=function(through=false,power=.65,shot=false,swipe=''){
  const r=this.restart;if(r?.type!=='corner')return old.takeRestart.call(this,through,power,shot,swipe);
  if(this.v438Replay||r.elapsed<.25)return;
  selection(this,r,0);const b=this.ball,q=this.players[r.index],team=r.team,short=this.players[r.cornerShort];
  if(!shot&&!through){
   // Use the ordinary pass implementation, with the prepared short option
   // and the legal first-touch exemption of a corner.
   if(!short)return;
   this.restart=null;b.owner=r.index;b.lock=0;b.x=r.x;b.z=r.z;b.y=.23;b.vx=b.vy=b.vz=0;b.v41Flight=null;b.v41Loose=null;b.saveBlockedBy=-1;
   const pick=this.pickPassTarget;this.pickPassTarget=()=>short;
   try{this.kickPass(false,clamp(power,.16,1),'');}finally{delete this.pickPassTarget;if(this.pickPassTarget!==pick)this.pickPassTarget=pick;}
   this.v438Phase=null;this.v438Indirect=null;this.callbacks.onRestart?.(null,team);this.v473CornerFlight=null;return;
  }
  // Exact same launch and swept free-flight integration as the nominal preview.
  // No hidden trajectory correction, automatic goal or arbitrary player boost.
  const preview=this.v473CornerPreview(r,power),spec=this.v473CornerSpec(r,power,false),landing=preview.landing;
  const eligible=(r.cornerRunners||[]).map(i=>this.players[i]).filter(Boolean);
  const targets=eligible.slice().sort((a,b)=>dist(a,landing)-dist(b,landing)-(rankAerial(a)-rankAerial(b))*1.5),target=targets[0]||short;
  if(!target)return;
  const ti=index(this,target),s=sign(team),others=targets.slice(1,3).map((a,i)=>({index:index(this,a),x:clamp(landing.x-s*(i?5:1.9),-FIELD_X+2,FIELD_X-2),z:clamp(landing.z+(i?1:-1)*3.4,-FIELD_Z+2,FIELD_Z-2)}));
  this.v473CornerFlight={team,from:r.index,target:ti,others};this.restart=null;this.v438Phase=null;this.v438Indirect=null;
  Object.assign(b,{x:r.x,z:r.z,y:spec.y,vx:spec.vx,vy:spec.vy,vz:spec.vz,spin:spec.spin,owner:null,from:r.index,passFromTeam:team,passTarget:ti,passTravel:null,shotPhysics:null,passAssist:0,lock:.13,saveBlockedBy:-1,lastSaveAttempt:-99,v41Loose:null,v41Rotation:0,v41Flight:{kind:'cross',corner:true,team,target:ti,x:landing.x,z:landing.z,offside:[],elapsed:0,duration:Math.max(.35,landing.time)}});
  q.face=Math.atan2(spec.vx,spec.vz);this.lastTouchTeam=team;this.lastTouchPlayer=r.index;this.lastShotData=null;
  this.passes[team]++;if(this.playerMetrics[r.index])this.playerMetrics[r.index].passes++;
  this.setpieceFlightCam={type:'corner',team,x:r.x,z:r.z,remaining:.85};
  this.callbacks.onRestart?.(null,team);this.callbacks.onKick?.('pass');
  const c=ctrl(this,team);if(c&&(this.controllers?this.opts.onlineAutoSwitch?.[team]!==false:this.opts.autoSwitch!==false))c.active=ti;
 };
 p.action=function(act,power=.5,swipe=''){
  const r=this.restart;if(r?.type!=='corner')return old.action.call(this,act,power,swipe);
  if(this.paused||this.ended||this.v438Replay||r.team!==(this.controlledTeam??0))return;
  if(act==='pass'||act==='shoot')return this.takeRestart(false,power,act==='shoot','');
 };
 // A keeper reads the released cross, never the hidden target coordinates.
 // Estimate reachability from actual velocity/rotation and remaining fall time.
 p.v473CrossKeeperTarget=function(q,b){
  const s=sign(q.team),goal=-s*FIELD_X,stay={x:goal+s*2.05,z:clamp(b.z*.115,-2.65,2.65),chase:false},f=b.v41Flight,ref=unit(q,'REF'),handling=unit(q,'HAN',q.info?.stats?.REF||72);
  if(!currentCross(b,q)||f.elapsed<.17+.12*(1-ref))return stay;
  const v={x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,spin:b.spin},dt=.10,max=4.15+ref*.65;
  for(let i=1;i<=15;i++){
   const t=i*dt;this.v472SpinStep(v,dt);const decay=Math.exp(-.18*dt);v.x+=v.vx*(1+decay)*dt*.5;v.z+=v.vz*(1+decay)*dt*.5;v.vx*=decay;v.vz*=decay;v.y+=v.vy*dt-7.6*dt*dt;v.vy-=15.2*dt;
   if(v.y<.23||Math.abs(v.z)>FIELD_Z||Math.abs(v.x)>FIELD_X+.12)break;
   const depth=(v.x-goal)*s;if(v.vy>1||v.y>1.87||depth<1.4||depth>11.2||Math.abs(v.z)>10.0)continue;
   const d=dist(q,v);if(d>max*Math.max(0,t-.11)+.50)continue;
   let rival=Infinity;for(const a of this.players){if(a.team===q.team||a.index===0)continue;rival=Math.min(rival,dist(a,v)/Math.max(4,runningSpeed(a,true)));}
   if(d>.75&&rival<t-.10-.13*handling)continue;
   return {x:v.x,z:v.z,chase:true};
  }
  return stay;
 };
 p.v41AerialDestination=function(q,b,own){
  if(q.index===0&&currentCross(b,q))return this.v473CrossKeeperTarget(q,b);
  const f=b.v41Flight,run=this.v473CornerFlight;
  if(f?.corner&&b.owner===null&&run&&run.from===b.from&&q.index!==0&&f.elapsed<f.duration+.35){
   if(q.team===f.team){const route=run.others.find(a=>a.index===index(this,q));if(route)return {...route,chase:true};}
  }
  return old.v41AerialDestination.call(this,q,b,own);
 };
 p.updateAI=function(dt){const out=old.updateAI.call(this,dt);for(const q of [this.players[0],this.players[11]])capKeeper(this,q,ctrl(this,q.team)?.active===index(this,q));return out;};
 p.checkPossession=function(dt){
  const b=this.ball;if(!this.restart&&!this.goalFlow&&Math.abs(b.x)>FIELD_X+.12)return;
  if(b.owner===null&&b.v41Flight?.corner&&b.y>.72&&b.lock<=.035&&!this.restart&&!this.goalFlow&&!this.v438Replay){
   const f=b.v41Flight,choices=[];
   for(const q of this.players){if(q.index===0||ctrl(this,q.team)?.active===index(this,q))continue;const kind=this.v41DirectKind(q);if(!kind)continue;
    const height=clamp((Number(q.info?.height)||180)/182,.91,1.12),quality=rankAerial(q),pressure=this.players.filter(a=>a.team!==q.team&&dist(a,q)<1.55).length,score=quality+height*.18-dist(q,b)*.24-pressure*.045;
    choices.push({q,kind,score,quality,pressure});}
   choices.sort((a,c)=>c.score-a.score||a.q.index-c.q.index);const a=choices[0];
   if(a&&Math.random()<dt*clamp(5.5+7*a.quality-a.pressure*.7,3,12)){
    const clear=a.q.team!==f.team,fire=()=>this.v41Direct(a.q,.56,'',clear?'header':a.kind,clear);
    return this.controllers?this.withTeam(a.q.team,fire):fire();
   }
   return;
  }
  return old.checkPossession.call(this,dt);
 };
 // Only at an already reachable, successful cross contact. A contested high
 // claim may be punched instead of caught; no extra hitbox or teleport.
 p.v473CrossPunch=function(q,b){
  const f=b.v41Flight;if(f?.kind!=='cross'||f.team===q.team)return false;
  const pressure=this.players.some(a=>a.team!==q.team&&a.index!==0&&dist(a,q)<1.85);
  const speed=Math.hypot(b.vx,b.vy,b.vz),handling=unit(q,'HAN',q.info?.stats?.REF||72);
  if(!(b.y>1.30&&(pressure||speed>19+handling*8)))return false;
  const side=sign(q.team),away=Math.sign(b.z||b.vz||1),force=clamp(speed*.60,6,16),i=index(this,q);
  Object.assign(b,{owner:null,from:i,vx:side*force*.83,vz:away*force*.52,vy:clamp(speed*.26,3.2,6.3),spin:b.spin*.25,passTarget:null,passFromTeam:null,passTravel:null,passAssist:0,v41Flight:null,v41Loose:null,shotPhysics:null,lock:.23,saveBlockedBy:i});
  this.lastTouchTeam=q.team;this.lastTouchPlayer=i;this.lastShotData=null;this.v438RecordTouch?.(i);return true;
 };
 p.resolveKeepers=function(dt){
  const b=this.ball;if(!this.restart&&!this.goalFlow&&Math.abs(b.x)>FIELD_X+.12)return;
  const before=this.saves[0]+this.saves[1],incoming={vx:b.vx,vy:b.vy,vz:b.vz,y:b.y,x:b.x,z:b.z,penalty:b.shotPhysics?.v4665Kind==='penalty',cross:b.v41Flight?.kind==='cross'},result=old.resolveKeepers.call(this,dt);
  if(incoming.penalty||incoming.cross||b.owner!==null||before===this.saves[0]+this.saves[1])return result;
  const q=this.players[this.lastTouchPlayer];if(!q||q.index!==0)return result;
  const outward=-sign(q.team),depth=FIELD_X-b.x*outward,speed=Math.hypot(incoming.vx,incoming.vz),energy=Math.hypot(incoming.vx,incoming.vy,incoming.vz),handling=unit(q,'HAN',q.info?.stats?.REF||72);
  if(incoming.vx*outward<5||depth<.15||depth>5.6||speed<15)return result;
  // A hard, high contact can tip over the bar; a stretched low contact
  // can redirect the incoming momentum beyond a post. Verify the proposed
  // physical crossing before selecting it; never move the ball to a boundary.
  const vzSign=Math.sign(incoming.z||incoming.vz||q.diveDirection||1),wide=Math.abs(incoming.z)>1.15||Math.abs(incoming.z-q.z)>.60;
  let vx=outward*clamp(Math.abs(incoming.vx)*.43,5.5,16),vy=0,vz=0;
  if(incoming.y>1.42&&speed>18&&incoming.y+.35>1.75){vy=clamp(energy*(.32+.10*(1-handling)),5.0,10.5);vz=incoming.vz*.30;}
  else if(wide&&speed>19){vy=clamp(.65+incoming.y*.9,1,3.5);vz=vzSign*clamp(speed*(.47+.13*(1-handling)),8,17);}
  else return result;
  const t=(depth+.12)/Math.abs(vx),z=b.z+vz*t,y=b.y+vy*t-7.6*t*t;
  if(Math.hypot(vx,vy,vz)>energy||!(Math.abs(z)>3.96||y>2.75))return result;
  b.vx=vx;b.vz=vz;b.vy=vy;b.spin=0;b.lock=Math.max(b.lock,.26);return result;
 };
 p.v47LastAttack=function(s){
  const f=this.ball.v41Flight,r=this.restart;
  if(!r&&f?.corner&&this.ball.owner===null&&s.v47Restart?.type==='corner'&&s.graceTeam===f.team&&!s.v47RestartUsed){
   s.v47RestartUsed=true;s.v47Restart=null;s.v47Started=this.seconds;s.v47High=f.x*sign(f.team);s.v47Progress=this.seconds;s.v47FlightStart=null;s.v473CornerAt=this.seconds;
  }
  if(!r&&f?.corner&&this.ball.owner===null&&s.v473CornerAt!=null&&s.graceTeam===f.team&&this.seconds-s.v473CornerAt<4&&f.elapsed<f.duration+.45){s.lastAttack=true;return true;}
  return old.v47LastAttack.call(this,s);
 };
 p.v47View=function(cam,target){
  const r=this.restart,f=this.setpieceFlightCam,sp=r?.type==='corner'?r:!r&&f?.type==='corner'?f:null;
  if(!sp||this.goalFlow||this.v438Replay||this.v439Drama||this.v440Intro)return old.v47View.call(this,cam,target);
  const s=sign(sp.team),w=Math.sign(sp.z)||1,portrait=this.canvas.clientWidth/Math.max(1,this.canvas.clientHeight)<1.25;
  const len=portrait?13.5:10.4,c={x:sp.x+s*len*.31+w*1.85,y:portrait?4.6:3.85,z:sp.z+w*len*.95-s*1.85};
  const t=r?{x:s*(FIELD_X-8.5),y:1.20,z:sp.z*.44}:{x:lerp(this.ball.x,s*(FIELD_X-9),.24),y:clamp(this.ball.y*.50+.70,.85,3.3),z:this.ball.z*.80};
  const now=performance.now(),prior=this.v47Camera;
  if(!prior||prior.corner!==true){this.v47Camera={cam:c,target:t,at:now,blend:1,corner:true};return {cam:c,target:t};}
  const dt=clamp((now-prior.at)/1000,1/240,.07),a=1-Math.exp(-dt*12),mix=(u,v)=>({x:lerp(u.x,v.x,a),y:lerp(u.y,v.y,a),z:lerp(u.z,v.z,a)});
  this.v47Camera={cam:mix(prior.cam,c),target:mix(prior.target,t),at:now,blend:1,corner:true};return {cam:this.v47Camera.cam,target:this.v47Camera.target};
 };
 p.renderShotAim=function(){
  const r=this.restart;if(r?.type!=='corner')return old.renderShotAim.call(this);
  if(r.team!==0)return;
  const path=this.v473CornerPreview(r,this.shotCharging||.60),points=path.points,glow=color('#63f4dd',.76),stride=Math.max(1,Math.ceil(points.length/18));
  this.r.layer=3;for(let i=stride;i<points.length;i+=stride)this.segment(points[i-stride],points[i],.047,glow);
  const a=path.landing;if(Math.abs(a.x)<FIELD_X&&Math.abs(a.z)<FIELD_Z)this.r.draw('cyl',a.x,.046,a.z,.85,.025,.85,color('#63f4dd',.55));
 };
}
export function patchV473Html(html){
 const replace=(a,b)=>{if(html.split(a).length!==2)throw Error('V47.3 UI anchor: '+a.slice(0,115));html=html.replace(a,()=>b);};
 replace('name="legacy-release" content="47.2"','name="legacy-release" content="47.3"');
 replace("const special=type==='freekick'||type==='penalty';","const special=type==='freekick'||type==='penalty'||type==='corner';");
 replace("const r=g.restart,direct=r&&!r.indirect&&['freekick','penalty'].includes(r.type)","const r=g.restart,direct=r&&!r.indirect&&['freekick','penalty','corner'].includes(r.type)");
 replace("free=!!(direct&&r.type==='freekick'&&r.team===0)","free=!!(direct&&['freekick','corner'].includes(r.type)&&r.team===0)");
 replace("mode=def?'dive':free?'contact':pen?'penalty':''","mode=def?'dive':free?(r.type==='corner'?'corner':'contact'):pen?'penalty':''");
 replace("root.classList.remove('v47-defend-penalty','v47-standard-active','v472-setpiece-view');","root.classList.remove('v47-defend-penalty','v47-standard-active','v472-setpiece-view');v473CornerUI(false);");
 replace("const playing=!g.paused&&!g.goalFlow;const standardView=","const playing=!g.paused&&!g.goalFlow;v473CornerUI(playing&&mode==='corner');const standardView=");
 replace("const q=g.players[r.index],s=q?.info?.stats||{},distance=","if(r.type==='corner'){const path=g.v473CornerPreview(r,g.shotCharging||.60),stats=g.players[r.index]?.info?.stats||{},power=Math.round((g.shotCharging||.60)*100);byId('v47-info-text').textContent=path.spec.technique+' · '+(g.shotCharging?'KRAFT ':'VORSCHAU ')+power+'%'+(Number.isFinite(stats.PAS)?' · PAS '+stats.PAS:'');byId('setpiece-instruction').textContent='LINKS: ZIEL · RECHTS: TREFFPUNKT · FLANKEN HALTEN';byId('setpiece-tip').textContent='PASS: KURZE ECKE';const local=g.v47Stick?.active?g.v47Stick:null;point47.style.left=(50+(local?.x??r.contactX??0)*35)+'%';point47.style.top=(50-(local?.z??r.contactY??0)*35)+'%';return;}\n  const q=g.players[r.index],s=q?.info?.stats||{},distance=");
 replace("function v47Frame(g){",`let v473CornerButton=null;
 function v473CornerUI(active){
  if(root.classList.contains('v473-corner-active')!==active)root.classList.toggle('v473-corner-active',active);
  if(active){setDefenceButtons(false);const button=byId('action-grid').querySelector('[data-action="shoot"]');if(button&&button.textContent!=='FLANKEN'){v473CornerButton={button,html:button.innerHTML};button.innerHTML='FLANKEN';}}
  else if(v473CornerButton){const {button,html}=v473CornerButton;if(button.dataset.action==='shoot'&&button.textContent==='FLANKEN')button.innerHTML=html;v473CornerButton=null;}
 }
 function v47Frame(g){`);
 replace("function setDefenceButtons(def){","function setDefenceButtons(def){if(game?.restart?.type==='corner'&&game.restart.team===0)def=false;");
 replace('</head>','<style>.v473-corner-active #action-grid .act:not([data-action="pass"]):not([data-action="shoot"]){display:none!important}.v473-corner-active #action-grid{position:absolute!important;left:auto!important;top:auto!important;right:clamp(10px,2.4vw,25px)!important;bottom:clamp(12px,3vh,26px)!important;width:auto!important;height:auto!important;display:grid!important;grid-template-columns:repeat(2,clamp(56px,12vh,90px))!important;gap:12px!important;align-items:end!important;pointer-events:none!important}.v473-corner-active #action-grid .act[data-action]{position:relative!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;margin:0!important;width:clamp(56px,12vh,90px)!important;height:clamp(56px,12vh,90px)!important;pointer-events:auto!important}.v473-corner-active #action-grid [data-action="shoot"]{font-size:clamp(8px,2.1vh,13px)!important}.v473-corner-active #action-grid [data-action="shoot"]::before,.v473-corner-active #action-grid [data-action="shoot"]::after{display:none!important}.v473-corner-active #setpiece-panel .setpiece-aimbar{display:none!important}.v473-corner-active #v47-controls{bottom:calc(clamp(12px,3vh,26px) + clamp(56px,12vh,90px) + 22px)!important}.v473-corner-active #minimap{visibility:hidden!important}</style></head>');
 return html;
}
