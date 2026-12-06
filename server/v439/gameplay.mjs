// V43.9: deterministic regulation clock, fixed-step cinematic scheduling and visual-only camera.
export function patchV439Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V43.9 anchor mismatch: '+a.slice(0,120));source=source.replace(a,b);};
 const offline="this.seconds+=dt;\n const halfEnd=this.half*this.halfSeconds;if(!this.goalFlow&&this.seconds>=halfEnd){if(this.half===1){this.onHalf=true;this.paused=true;this.callbacks.onHalf?.(this.score);}else this.endGame();return;}";
 const online="if(!this.onlineShootout){this.seconds+=dt;const halfEnd=this.onlineEndAt??this.half*this.halfSeconds;if(!this.goalFlow&&this.seconds>=halfEnd){if(this.half===1){this.onHalf=true;this.paused=true;this.callbacks.onHalf?.(this.score);}else this.endGame();return;}}";
 if(source.includes(online))replace(online,"if(this.half>2){"+online+"}");
 else replace(offline,"if(this.half>2){"+offline+"}");
 // Keep all physics ticks at 1/60. Real-time budget is consumed at the current cinematic rate.
 replace("this.acc=Math.min(this.acc+delta,.15);let count=0;while(this.acc>=1/60&&count++<5){this.tick(1/60);this.acc-=1/60;}","this.acc=Math.min(this.acc+delta,.15);let count=0;while(count++<5&&!this.paused&&!this.onHalf&&!this.ended){const cost=(1/60)/this.v439Rate();if(this.acc+1e-10<cost)break;this.acc=Math.max(0,this.acc-cost);this.tick(1/60);}");
 replace("const stamp=String(matchMinute).padStart(2,'0')+':'+String(gameSec).padStart(2,'0');","const stamp=this.v439TimeLabel();");
 replace("this.r.begin(cam,target);this.renderPitch();","const cinematic=this.v439View(cam,target);this.r.begin(cinematic.cam,cinematic.target);this.renderPitch();");
 replace("window.LegacyMatch=MatchGame;",METHODS+'\nwindow.LegacyMatch=MatchGame;');
 return source;
}
const METHODS=String.raw`// V43.9 shared simulation; no RNG, shot/keeper coefficients or gameplay integration changes.
{
 const proto=MatchGame.prototype,old={};
 for(const k of ['tick','releaseShot','v41Direct','startKickoff','beginRestart','continueHalf','checkGoalAndOut','render','stop'])old[k]=proto[k];
 const STEP=1/60,RATE=.30,DRAMA_LIMIT=1.65,EPS=1e-8;
 const direction=(g,t)=>t===0?1:-1;
 const regulation=g=>!g.onlineShootout&&(g.half===1||g.half===2);
 const periodEnd=g=>g.half*g.halfSeconds;
 const format=seconds=>{const s=Math.max(0,Math.floor(seconds+1e-6));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
 const state=g=>{if(g.v439Clock?.half!==g.half)g.v439Clock={half:g.half,lost:0,added:0,announced:false,initial:true,graceTeam:null,graceUntil:null,hardUntil:null,cards:g.players.map(p=>p.card),cardPending:false,lossBy:{goal:0,offside:0,foul:0,card:0,restart:0}};return g.v439Clock;};
 const allowance=(g,s)=>Math.min(5,Math.max(0,Math.ceil(s.lost*45/g.halfSeconds-.08)));
 const limit=(g,s)=>periodEnd(g)+s.added*g.halfSeconds/45;
 const stopDrama=g=>{if(!g.v439Drama)return;g.v439Drama=null;g.callbacks.onDrama?.(false);};
 const clearShot=g=>{g.v439Shot=null;g.v439Rebound=null;stopDrama(g);};
 proto.v439Rate=function(){return this.v439Drama?RATE:1;};
 proto.v439TimeLabel=function(){
  if(!regulation(this))return format(Math.min(120*60,this.seconds/this.halfSeconds*45*60));
  const s=this.__legacyOnline?this.v439Clock:state(this),end=periodEnd(this);
  if(this.seconds+EPS<end)return format(this.seconds/this.halfSeconds*45*60);
  const added=s?.added??0;
  return format(this.half*45*60)+(added||this.seconds>end+EPS?' +'+added+' · '+format((this.seconds-end)*45*60/this.halfSeconds):'');
 };
 proto.v439ClockPacket=function(){if(!regulation(this))return null;const s=state(this);return {half:s.half,added:s.added,announced:s.announced,elapsed:Math.max(0,this.seconds-periodEnd(this))*45*60/this.halfSeconds};};
 proto.v439DramaPacket=function(){return this.v439Drama?{...this.v439Drama}:null;};
 // Every actual shot release, including delayed power and direct aerial shots.
 function shot(g,i,before,x,z,variant){
  const p=g.players[i],b=g.ball;if(!p||g.shots[p.team]===before||b.owner!==null||b.from!==i||g.restart||g.goalFlow||!b.shotPhysics)return;
  g.v439Shot={index:i,team:p.team,x,z,elapsed:0,variant,when:g.seconds};g.v439Rebound=null;
  if(g.half===2&&!g.onlineShootout&&g.seconds+EPS>=2*g.halfSeconds&&!g.ended&&!g.onHalf){
   g.v439Drama={id:g.v439Serial=(g.v439Serial||0)+1,index:i,team:p.team,x,z,elapsed:0,rate:RATE,variant};
   g.callbacks.onDrama?.(true,g.v439Drama);
  }
 }
 proto.releaseShot=function(i,power,variant){const p=this.players[i],before=p?this.shots[p.team]:-1,x=this.ball.x,z=this.ball.z;const r=old.releaseShot.call(this,i,power,variant);shot(this,i,before,x,z,variant||'normal');return r;};
 proto.v41Direct=function(p,power,swipe,kind,clearance=false){const i=this.players.indexOf(p),before=p?this.shots[p.team]:-1,x=this.ball.x,z=this.ball.z,r=old.v41Direct.call(this,p,power,swipe,kind,clearance);if(!clearance)shot(this,i,before,x,z,kind);return r;};
 function flight(g,dt){
  const s=g.v439Shot,b=g.ball;if(!s){if(g.v439Drama)stopDrama(g);return;}
  s.elapsed+=dt;if(g.v439Drama){g.v439Drama.elapsed+=dt;if(g.v439Drama.elapsed+EPS>=DRAMA_LIMIT)stopDrama(g);}
  if(g.goalFlow||g.restart||g.v438Replay){clearShot(g);return;}
  const owner=b.owner!==null?g.players[b.owner]:null;
  const decisive=owner||!b.shotPhysics||g.lastTouchTeam!==s.team||Math.hypot(b.vx,b.vy,b.vz)<1.7||s.elapsed>=6.5;
  if(decisive){
   if(!owner||owner.team===s.team){if(b.x*direction(g,s.team)>FIELD_X-22&&Math.abs(b.z)<23)g.v439Rebound={team:s.team,until:g.seconds+.85};}
   g.v439Shot=null;stopDrama(g);
  }
 }
 proto.checkGoalAndOut=function(...args){const r=old.checkGoalAndOut.apply(this,args);if(this.goalFlow||this.restart||this.v438Replay)clearShot(this);return r;};
 for(const k of ['startKickoff','beginRestart'])proto[k]=function(...args){clearShot(this);return old[k].apply(this,args);};
 proto.continueHalf=function(...args){this.v439Clock=null;clearShot(this);this.v439Credit=0;const r=old.continueHalf.apply(this,args);state(this);this.updateHUD();return r;};
 const dangerTeam=g=>{
  if(g.restart||g.v438Replay)return null;
  if(g.pendingShot&&g.ball.owner===g.pendingShot.owner)return g.players[g.pendingShot.owner]?.team??null;
  if(g.v439Shot&&g.ball.owner===null&&g.ball.shotPhysics)return g.v439Shot.team;
  const b=g.ball,r=g.v439Rebound,carrier=b.owner!==null?g.players[b.owner]:null;
  if(r&&g.seconds<=r.until+EPS&&(!carrier||carrier.team===r.team)&&g.players.some(p=>p.team===r.team&&dist(p,b)<3.3))return r.team;
  if(carrier&&carrier.index!==0){const side=direction(g,carrier.team);if(b.x*side>FIELD_X-13&&Math.abs(b.z)<15&&Math.sin(carrier.face)*side>.45&&carrier.vx*side>1.0)return carrier.team;}
  return null;
 };
 function closePeriod(g,s){
  clearShot(g);s.closed=true;g.seconds=Math.max(g.seconds,limit(g,s));g.updateHUD();
  if(g.half===1){g.onHalf=true;g.paused=true;g.callbacks.onHalf?.(g.score);}else g.endGame();
 }
 function lossKind(g,s){
  let changed=false;for(let i=0;i<g.players.length;i++){const c=g.players[i].card;if(c!==s.cards[i]&&c!=null)changed=true;s.cards[i]=c;}
  if(changed)s.cardPending=true;
  if(g.goalFlow){s.cardPending=false;s.cardRestart=null;return 'goal';}
  if(g.v438Replay){s.cardPending=false;s.cardRestart=null;return 'offside';}
  if(!g.restart){s.cardPending=false;s.cardRestart=null;return null;}
  if(s.cardPending&&!s.cardRestart)s.cardRestart=g.restart;
  if(s.cardRestart===g.restart)return 'card';
  s.cardPending=false;s.cardRestart=null;
  if(g.restart.indirect)return 'offside';
  if(g.restart.type==='freekick'||g.restart.type==='penalty')return 'foul';
  return g.restart.elapsed>=.75?'restart':null;
 }
 proto.tick=function(dt){
  if(this.ended||this.onHalf)return;
  if(!regulation(this)){const r=old.tick.call(this,dt);flight(this,dt);return r;}
  const s=state(this),end=periodEnd(this),start=end-this.halfSeconds;
  if(s.initial&&this.restart?.type==='kickoff'&&this.seconds<=start+EPS)return old.tick.call(this,dt);
  s.initial=false;
  if(this.seconds+EPS>=end){s.announced=true;s.added=Math.max(s.added,allowance(this,s));}
  const deadline=limit(this,s),expired=this.seconds+EPS>=deadline;
  if(expired){
   if(this.goalFlow||this.v438Replay){const r=old.tick.call(this,dt);flight(this,dt);return r;}
   const team=dangerTeam(this);
   if(s.hardUntil===null&&team!==null){s.graceTeam=team;s.graceUntil=this.seconds+1.1;s.hardUntil=this.seconds+6.5;}
   const continuingShot=!!(this.v439Shot&&this.ball.owner===null&&this.ball.shotPhysics&&this.v439Shot.team===s.graceTeam);
   const immediateRebound=!!(this.v439Rebound?.team===s.graceTeam&&this.seconds<=this.v439Rebound.until+EPS);
   if(team===null||team!==s.graceTeam||this.seconds+EPS>=s.hardUntil||(!continuingShot&&!immediateRebound&&this.seconds+EPS>=s.graceUntil)){closePeriod(this,s);return;}
  }
  const kind=lossKind(this,s);
  if(kind&&!expired){s.lost+=dt;s.lossBy[kind]+=dt;}
  this.seconds+=dt;
  if(this.seconds+EPS>=end){s.announced=true;s.added=Math.max(s.added,allowance(this,s));}
  const r=old.tick.call(this,dt);flight(this,dt);
  if(s.announced){const label=this.v439TimeLabel();if(label!==s.lastHUD){s.lastHUD=label;this.updateHUD();}}
  return r;
 };
 proto.v439WallStep=function(){this.v439Credit=(this.v439Credit||0)+this.v439Rate();if(this.v439Credit+EPS<1)return false;this.v439Credit=Math.max(0,this.v439Credit-1);this.tick(STEP);return true;};
 // Rendering is isolated from simulation. The same canonical release is mirrored for both viewers.
 proto.v439View=function(cam,target){
  const d=this.v439Drama;if(this.v438Replay){this.v439Camera=null;return {cam,target};}
  const now=performance.now(),prior=this.v439Camera;
  if(!d&&!prior)return {cam,target};
  const dt=prior?clamp((now-prior.at)/1000,1/240,.065):1/60;
  let desiredCam=cam,desiredTarget=target;
  if(d&&!this.goalFlow){
   const b=this.ball,side=direction(this,d.team),goal=side*FIELD_X,shooter=this.players[d.index];
   const span=Math.abs(goal-b.x),wide=clamp(span/42,0,1);
   const focusX=lerp(b.x,goal,lerp(.37,.23,wide)),focusZ=clamp(b.z*.72+(shooter?.z||0)*.10,-FIELD_Z+8,FIELD_Z-8);
   const aspect=this.canvas.clientWidth/Math.max(1,this.canvas.clientHeight),portrait=aspect<1.45?1.26:1;
   desiredCam={x:focusX-side*(5+wide*7),y:(18+wide*20)*portrait,z:focusZ+(26+wide*23)*portrait};
   desiredTarget={x:focusX,y:clamp(.65+b.y*.27,.65,2.5),z:focusZ};
  }
  const base=prior||{cam:{...cam},target:{...target},at:now,blend:0};
  const weight=1-Math.exp(-dt*(d?8:11)),mix=(a,b)=>({x:lerp(a.x,b.x,weight),y:lerp(a.y,b.y,weight),z:lerp(a.z,b.z,weight)});
  const current={cam:mix(base.cam,desiredCam),target:mix(base.target,desiredTarget),at:now,blend:lerp(base.blend,d?1:0,weight)};
  if(!d&&current.blend<.015){this.v439Camera=null;return {cam,target};}
  this.v439Camera=current;return {cam:current.cam,target:current.target};
 };
 const overlay=(g,active)=>{const root=document.getElementById?.('match-root');if(!root?.appendChild||!document.createElement)return;
  let el=document.getElementById('v439-drama');if(!el&&active){el=document.createElement('div');el.id='v439-drama';el.setAttribute('aria-hidden','true');el.innerHTML='<span>LAST MINUTE DRAMA</span>';root.appendChild(el);}if(el)el.classList.toggle('active',!!active);
 };
 // Interpolate only visual transforms between the fixed simulation steps. The saved
 // authoritative positions, input reads, collision tests and replay traces never use this interpolation.
 proto.render=function(...args){
  const d=this.v439Drama,active=!!d&&!this.goalFlow&&!this.restart&&!this.v438Replay;overlay(this,active);
  if(!active){this.v439Visual=null;return old.render.apply(this,args);}
  const now=performance.now(),prior=this.v439Visual;
  const keys=['x','z','vx','vz','face','anim','diveTimer'],ballKeys=['x','y','z'];
  const capture=(o,ks)=>Object.fromEntries(ks.map(k=>[k,o[k]]));
  const real={ball:capture(this.ball,ballKeys),players:this.players.map(p=>capture(p,keys))};
  const priorPose=this.players.map(p=>p.v41Pose);
  const oldFrame=prior?.id===d.id?prior.frame:null,step=prior?clamp((now-prior.at)/1000,1/240,.065):1/60;
  const w=1-Math.exp(-step*32),mix=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?lerp(a,b,w):b;
  const next=oldFrame?{ball:Object.fromEntries(ballKeys.map(k=>[k,mix(oldFrame.ball[k],real.ball[k])])),players:real.players.map((p,i)=>Object.fromEntries(keys.map(k=>[k,k==='face'?oldFrame.players[i].face+Math.atan2(Math.sin(p.face-oldFrame.players[i].face),Math.cos(p.face-oldFrame.players[i].face))*w:mix(oldFrame.players[i][k],p[k])])))}:real;
  const poses=priorPose.map((p,i)=>p&&prior?.id===d.id&&prior.poses[i]?.kind===p.kind?{...p,elapsed:mix(prior.poses[i].elapsed,p.elapsed)}:p?{...p}:null);
  this.v439Visual={id:d.id,at:now,frame:next,poses};
  try{Object.assign(this.ball,next.ball);for(let i=0;i<this.players.length;i++){Object.assign(this.players[i],next.players[i]);this.players[i].v41Pose=poses[i];}return old.render.apply(this,args);}
  finally{Object.assign(this.ball,real.ball);for(let i=0;i<this.players.length;i++){Object.assign(this.players[i],real.players[i]);this.players[i].v41Pose=priorPose[i];}}
 };
 proto.stop=function(...args){overlay(this,false);stopDrama(this);this.v439Camera=null;this.v439Visual=null;return old.stop.apply(this,args);};
}
`;
export function patchV439UI(html){
 const replace=(a,b)=>{if(html.split(a).length!==2)throw Error('V43.9 UI anchor mismatch: '+a.slice(0,100));html=html.replace(a,b);};
 replace("byId('match-time').textContent=data.time;","byId('match-time').textContent=data.time;byId('match-time').classList.toggle('v439-added-time',data.time.includes(' +'));");
 replace("onKick(kind){soundEvent(kind);},onHalf(score)","onKick(kind){soundEvent(kind);},onDrama(active){if(active&&state.settings.volume){soundTone(56,.20,'sine',.045);soundTone(44,.24,'sine',.027,.18);}},onHalf(score)");
 replace('</head>','<style>#match-time.v439-added-time{font-size:clamp(9px,2vw,13px);white-space:nowrap;letter-spacing:0}#v439-drama{position:absolute;inset:0;pointer-events:none;z-index:18;opacity:0;background:radial-gradient(ellipse at 50% 46%,transparent 42%,rgba(0,0,0,.37) 100%);transition:opacity .28s ease}#v439-drama.active{opacity:1}#v439-drama span{position:absolute;top:13%;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:clamp(9px,1.6vw,14px);letter-spacing:.27em;font-weight:800;color:#f5e5bb;text-shadow:0 2px 6px #000;background:#071019b0;border:1px solid #d5b87466;padding:6px 12px;border-radius:4px}</style></head>');
 return html;
}
