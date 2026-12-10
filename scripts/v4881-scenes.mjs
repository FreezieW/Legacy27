// Real observed-flight/claim fixtures. Never assign diveTimer, jumpY or flight.
export function setupKeeperScene(g,label){
 g.restart=null;g.goalFlow=null;g.paused=false;g.v440Intro=null;g.v440IntroDone=true;g.v438Phase=null;g.seconds=20;
 if(g.controllers){g.controllers[0].active=9;g.controllers[1].active=20;}else g.active=9;
 for(const p of g.players)Object.assign(p,{x:p.team===0?38:-38,z:30+p.index*.35,vx:0,vz:0,aiTimer:1000,diveTimer:0,v465JumpY:0,v465JumpElapsed:null});
 const k=g.players[0],a=g.players[20],b=g.ball;
 Object.assign(k,{x:-57.7,z:0,face:Math.PI/2,vx:0,vz:0});
 Object.assign(b,{x:-47,y:.23,z:0,vx:-18,vy:0,vz:0,spin:0,owner:null,from:20,lock:0,shotPhysics:{variant:'normal'},passTravel:null,passTarget:null,passFromTeam:null,passAssist:0,v41Flight:null,v41Loose:null,v41Rotation:0,saveBlockedBy:-1});
 const heights={low:.23,mid:1.04,high:2.08};
 if(label.startsWith('shot-')){
  const [,height,which]=label.split('-'),z=which==='left'?-3.0:which==='right'?3.0:0;
  b.z=z;b.y=which==='center'&&height==='high'?2.65:heights[height]??2.3;b.x=-49.6;b.vx=-18;b.vy=height==='low'?0:3.4;
  g.v439Shot={index:20,team:1,x:b.x,z:b.z,elapsed:0};
 }else if(label==='lob'){
  Object.assign(b,{x:-47.7,z:.10,y:.23,vx:-10,vy:9.1,shotPhysics:{variant:'chip'}});
  g.v439Shot={index:20,team:1,x:b.x,z:b.z,elapsed:0};
 }else if(label==='cross'){
  Object.assign(b,{x:-55,z:5,y:2.8,vx:-3,vy:-.8,vz:-11,shotPhysics:null,passFromTeam:1,v41Flight:{kind:'cross',team:1,target:20,x:-57,z:0,offside:[],elapsed:.5,duration:1}});
 }else{
  b.shotPhysics=null;b.vx=b.vy=b.vz=0;b.owner=20;b.x=k.x+.32;b.z=.18;b.y=.23;
  Object.assign(a,{x:k.x+.98,z:.18,face:-Math.PI/2});
  if(label==='side'||label==='stationary'){b.x=k.x+.08;b.z=.42;a.x=k.x+.08;a.z=1.08;a.face=Math.PI;}
  if(label==='slow'||label==='sprint'){b.x=k.x+1.6;a.x=b.x+.65;a.vx=label==='slow'?-2:-7;b.vx=a.vx;}
  if(label==='overrun'){b.owner=null;b.x=k.x+1.2;b.vx=-4;a.x=k.x+2.6;a.vx=-6;b.v41Loose={team:1,index:20,elapsed:0};}
  if(label==='past'){b.x=k.x+.46;b.z=.7;a.x=k.x+.46;a.z=1.36;a.vz=-3;}
  if(label==='shielded'){a.x=k.x+.52;a.z=0;a.face=Math.PI/2;b.x=k.x+1.12;b.z=0;}
  if(label==='loose'){b.owner=null;b.x=k.x+.28;b.z=.18;a.x=-42;a.z=8;}
  if(label==='outside'){k.x=-42.9;b.x=-42.5;b.z=0;a.x=-42;a.z=0;}
  if(label==='backpass'){b.owner=null;b.from=4;b.passFromTeam=0;b.x=k.x+.28;b.z=.18;a.x=-42;a.z=8;}
 }
 // Prescribed attacker inputs for the possession fixtures: no autonomous shot
 // or pass from the controlled attacker. Keeper, ball, contacts and movement
 // remain the actual simulation. This prevents offline AI from silently turning
 // a stationary owned-ball case into a shot test.
 if(!label.startsWith('shot-')&&label!=='lob'&&label!=='cross'){
  const shoot=g.releaseShot.bind(g),pass=g.kickPass.bind(g);
  g.releaseShot=(i,...args)=>i===20?false:shoot(i,...args);
  g.kickPass=(...args)=>b.owner===20?false:pass(...args);
 }
 g.lastTouchTeam=b.from===4?0:1;g.lastTouchPlayer=b.from;
 return {g,k,a,b,label,x:k.x,z:k.z,previous:{x:k.x,z:k.z},tick:0,maxSpeed:0,travel:0,maxY:0,launched:false,claimed:false,contacts:0,goal:false,frames:[]};
}
export function stepKeeperScene(s,full=false){
 const {g,k,a,b,label}=s,dt=1/60;
 if(full){g.tick(dt);}else{
  g.seconds+=dt;g.updateAI(dt);g.v4651IntegratePlayer(k,dt);
  // Controlled moving-carrier fixture, using the existing ball movement.
  if(b.owner===20&&['slow','sprint','past'].includes(label)){
   a.vx=label==='slow'?-2:label==='sprint'?-7:0;a.vz=label==='past'?-3:0;a.face=label==='past'?Math.PI:-Math.PI/2;
   g.v4651IntegratePlayer(a,dt);
  }
  g.moveBall(dt);g.resolveKeepers(dt);g.checkPossession(dt);g.keeperRelease(dt);
  if(g.v439Shot)g.v439Shot.elapsed+=dt;
 }
 s.tick++;const speed=Math.hypot(k.x-s.previous.x,k.z-s.previous.z)/dt;
 s.maxSpeed=Math.max(s.maxSpeed,speed);s.travel=Math.max(s.travel,Math.abs(k.z-s.z));s.maxY=Math.max(s.maxY,k.v465JumpY||0);
 s.previous={x:k.x,z:k.z};s.launched ||= !!k.v4881LastLaunch;
 s.claimed ||= b.owner===0;s.goal ||= b.x< -60.12&&Math.abs(b.z)<3.66&&b.y<2.44;
 s.frames.push({tick:s.tick,x:k.x,z:k.z,y:k.v465JumpY||0,dive:k.diveTimer||0,kind:k.diveHeight||null,flight:!!k.v4881Flight,ball:[b.x,b.y,b.z],owner:b.owner,saves:g.saves[0]});
 return s.frames.at(-1);
}
export function summarizeKeeperScene(s){return {label:s.label,travel:s.travel,maxY:s.maxY,maxSpeed:s.maxSpeed,launched:s.launched,claimed:s.claimed,goal:s.goal,saves:s.g.saves[0],launch:s.k.v4881LastLaunch||null,frames:s.frames};}
