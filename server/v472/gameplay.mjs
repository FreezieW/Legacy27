// V47.2 only: preserve all earlier deterministic engine versions.
export function patchV472Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V47.2 anchor: '+a.slice(0,100)+' count '+(source.split(a).length-1));source=source.replace(a,()=>b);};
 const splice=(a,b,replacement)=>{const i=source.indexOf(a),j=source.indexOf(b,i+a.length);if(i<0||j<=i)throw Error('V47.2 block: '+a);source=source.slice(0,i)+replacement+source.slice(j);};
 replace("p.v47Enabled=true;","p.v47Enabled=true;p.v472Enabled=true;");
 splice(" function commit(g,r,team,stick){"," p.tickRestart=function(dt){",` function commit(g,r,team,stick){
  if(!stick.active)return;
  r.v47Dive=Math.abs(stick.h)>.27?{dir:Math.sign(stick.h)*sign(team),height:stick.v>.30?'high':stick.v<-.30?'low':'mid'}:null;
 }
`);
 splice("    if(controller(this,def)){commit(this,r,def,secondary(this,def));","    q.x=sign(r.team)*FIELD_X;",`    if(controller(this,def)){
     commit(this,r,def,secondary(this,def));q.z=clamp(q.z+m.h*sign(def)*dt*3.1,-3.02,3.02);
     q.diveTimer=0;q.v465JumpY=0;q.v465JumpElapsed=null;
    }
`);
 replace("dive:r.v47Dive?{...r.v47Dive}:null,started:false","dive:r.v47Dive?{...r.v47Dive,at:this.seconds,origin:keeper.z}:null,started:false");
 replace("this.setpieceFlightCam={type:'penalty',team:r.team,x:r.x,z:r.z,remaining:1.05};","this.setpieceFlightCam={type:'penalty',team:r.team,x:r.x,z:r.z,remaining:1.05};this.v47KeeperStep(0);");
 replace("  if(!f.dive&&f.manual&&age<1.10)commit(this,f,f.team,secondary(this,f.team));\n  // commit stores the selection on the given object, not on the input packet.\n  if(!f.dive&&f.v47Dive)f.dive=f.v47Dive;\n","  // Manual selection is locked at actual ball release. AI still observes the ball after its reaction delay.\n");
 replace("if(isKeeper){const reflex=(p.info.stats.REF||73)/100;targetSpeed=b.shotPhysics?.v4665Kind==='penalty'&&this.penaltyFlight?.defender===p.team?8.8+reflex*2.7:(p.keeperThreat?15.5:10.8)+reflex*4.4;}",
 "const v472ShotResponse=isKeeper&&b.owner===null&&!!b.shotPhysics&&b.vx*(p.team===0?-1:1)>1&&this.v439Shot?.team!==p.team;if(isKeeper){const reflex=(p.info.stats.REF||73)/100;targetSpeed=b.shotPhysics?.v4665Kind==='penalty'&&this.penaltyFlight?.defender===p.team?8.8+reflex*2.7:p.diveTimer>0||v472ShotResponse?(p.keeperThreat?15.5:10.8)+reflex*4.4:(p.keeperThreat?7.4:5.0)+reflex*(p.keeperThreat?2.3:1.8);}");
 replace("const aiResponse=isKeeper?12.5:","const aiResponse=isKeeper?(this.penaltyFlight?.defender===p.team||p.diveTimer>0||v472ShotResponse?12.5:8.5):");
 replace("c={x:-FIELD_X-6.7,y:3.9,z:0};t={x:sp.x+3,y:1.15,z:0};","c={x:-FIELD_X-11.2,y:3.85,z:0};t={x:sp.x+2.6,y:1.10,z:0};");
 replace("const len=sp.type==='penalty'?7.6:clamp(distGoal*.25,6.6,10.8),dx=(s*FIELD_X-sp.x)/Math.max(1,distGoal),dz=-sp.z/Math.max(1,distGoal);",
 "const len=sp.type==='penalty'?7.6:clamp(distGoal*.33,12.2,15.0)+(portrait?2.0:0),dx=(s*FIELD_X-sp.x)/Math.max(1,distGoal),dz=-sp.z/Math.max(1,distGoal);");
 replace("c={x:sp.x-dx*len-dz*.85,y:(sp.type==='penalty'?3.25:3.65)*(portrait?1.18:1),z:sp.z-dz*len+dx*.85};t={x:lerp(sp.x,s*FIELD_X,sp.type==='penalty'?.68:.55),y:1.32,z:sp.z*.32};",
 "const lateral=sp.type==='penalty'?.85:-2.55;c={x:sp.x-dx*len-dz*lateral,y:(sp.type==='penalty'?3.25:3.75)*(portrait?1.18:1),z:sp.z-dz*len+dx*lateral};t={x:lerp(sp.x,s*FIELD_X,sp.type==='penalty'?.68:.48),y:sp.type==='penalty'?1.32:1.10,z:sp.type==='penalty'?sp.z*.32:lerp(sp.z,0,.48)};");
 replace("a.spin=-aim.side*dir*(60+curve*190)*amount*clamp(power/.62,.30,1.15);a.curve=dir*Math.min(3.2,Math.abs(a.spin)*a.speed*.00033*T*T);",
 "a.spin=-dir*(60+curve*190)*amount*clamp(power/.62,.30,1.15);a.curve=aim.side*dir*Math.min(3.2,Math.abs(a.spin)*a.speed*.00033*T*T);");
 // Long direct free kicks remain physical: lower effective strike efficiency and larger execution dispersion only at exceptional range.
 replace("a.y=clamp(a.y+v.y*.39,.12,3.4);return a;","a.y=clamp(a.y+v.y*.39,.12,3.4);const far=clamp((aim.distance-38)/12,0,1);a.speed*=1-.32*far;a.spread*=1+1.6*far;a.vertical*=1+.8*far;return a;");
 replace("b.vx=dx/d*speed;b.vz=dz/d*speed;b.vy=launchY;\n  b.spin=spin;b.y=variant==='lowDriven'?.24:.28;",
 "if(standard?.kind==='freekick'){Object.assign(b,this.v472FreeLaunch(b,aim,standard,targetZ,desiredY));}else{b.vx=dx/d*speed;b.vz=dz/d*speed;b.vy=launchY;b.spin=spin;b.y=variant==='lowDriven'?.24:.28;}");
 replace("b.vx+=b.vz*b.spin*.001*dt;b.vz-=b.vx*b.spin*.001*dt;\n   b.spin*=Math.exp(-1.1*dt);","this.v472SpinStep(b,dt);");
 replace("if((x>FIELD_X-38&&front&&forward&&Math.abs(carrier.z)<FIELD_Z-1.5)||(near&&forward&&(front||x>FIELD_X-12&&Math.abs(carrier.z)<13))){team=t;ax=x;progress=front;immediate=near&&x>FIELD_X-10&&Math.abs(carrier.z)<10&&front;}",
 "const goalLane=Math.abs(carrier.z)<FIELD_Z-1.5,third=x>FIELD_X-40&&goalLane,openBreak=x>5&&front&&forward&&goalLane&&carrier.vx*d>4.5&&!g.players.some(q=>q.team!==t&&q.index!==0&&q.x*d>x+1&&Math.abs(q.z-carrier.z)<9);if(openBreak||third&&(forward||front||near)){team=t;ax=x;progress=front;immediate=near&&x>FIELD_X-10&&Math.abs(carrier.z)<10&&front;}");
 replace("if(team===null||s.graceTeam!==null&&team!==s.graceTeam)return false;",`if(s.graceTeam!==null&&carrier&&carrier.team!==s.graceTeam){
   const attacking=s.graceTeam,dir=sign(attacking),contested=now-(s.v47Started??now)<12&&carrier.index!==0&&carrier.x*dir>FIELD_X-24&&Math.abs(carrier.z)<24&&g.players.some(q=>q.team===attacking&&q.index!==0&&dist(q,carrier)<1.9);
   if(!contested||now-(s.v472DefTouch??now)>.30)return false;
   if(s.v472DefTouch==null)s.v472DefTouch=now;
   s.lastAttack=true;return true;
  }
  s.v472DefTouch=null;
  if(team===null&&s.graceTeam!==null&&!carrier&&!r&&now-(s.v47Started??now)<12){const t=s.graceTeam,dir=sign(t),near=b.x*dir>FIELD_X-24&&Math.abs(b.z)<25;
   if(near&&b.vx*dir>-4&&g.players.some(q=>q.team===t&&q.index!==0&&dist(q,b)<3.1)){if(s.v472LooseAt==null)s.v472LooseAt=now;if(now-s.v472LooseAt<.85){team=t;ax=b.x*dir;protectedFlight=true;}}}
  else s.v472LooseAt=null;
  if(team===null||s.graceTeam!==null&&team!==s.graceTeam)return false;`);
 replace("else{const k=this.v47Technique(r),bend=(r.contactX||0)*(k==='outside'?-1:k==='inside'?1:0)*2.8;let prev=from;for(let i=1;i<=16;i++){const t=i/16,point={x:lerp(from.x,end.x,t),y:lerp(from.y,end.y,t)+Math.sin(PI*t)*(2.1+(r.contactY||0)*.85),z:lerp(from.z,end.z,t)+Math.sin(PI*t)*bend};if(i%2)this.segment(prev,point,.045,glow);prev=point;}}",
 "else{const points=this.v472Preview(r,q,this.shotCharging||.60),stride=Math.max(1,Math.ceil(points.length/18));for(let i=stride;i<points.length;i+=2*stride)this.segment(points[i-stride],points[i],.045,glow);}");
 replace("window.LegacyMatch=MatchGame;","("+v472Runtime.toString()+")();\nwindow.LegacyMatch=MatchGame;");
 return source;
}
function v472Runtime(){
 const p=MatchGame.prototype;
 p.v472SpinStep=function(b,dt){b.vx+=b.vz*b.spin*.001*dt;b.vz-=b.vx*b.spin*.001*dt;b.spin*=Math.exp(-1.1*dt);};
 p.v472FreeLaunch=function(b,aim,standard,targetZ,desiredY){
  const dx=aim.side*(FIELD_X+.15)-b.x,dz=targetZ-standard.curve-b.z,d=Math.hypot(dx,dz)||1,speed=standard.speed,drag=.18;
  const ratio=clamp(d*drag/Math.max(10,speed),0,.91),flightTime=-Math.log(1-ratio)/drag;
  return {vx:dx/d*speed,vz:dz/d*speed,vy:clamp((desiredY-.28+7.6*flightTime*flightTime)/Math.max(.14,flightTime),.1,standard.vyMax),spin:standard.spin,y:.28};
 };
 p.v472Preview=function(r,q,power=.60){
  power=clamp(power,.16,1);
  const local=this.v47Stick?.active?this.v47Stick:null,x=local?.x??r.contactX??0,y=local?.z??r.contactY??0;
  const drag=this.shotCharging?document.querySelector?.('[data-action="shoot"]')?.dataset?.drag:null,variant=['power','chip','finesse'].includes(drag)?drag:'freekick';
  const key=[r.team,r.index,r.x,r.z,r.aimZ,r.aimY,x,y,power,variant].join('|');
  if(this.v472PreviewCache?.key===key)return this.v472PreviewCache.points;
  const prior=q.v47Strike,kind=q.v4665Kind,curve=q.v4665Curve;let aim,a;
  try{q.v47Strike={kind:'freekick',x,y};q.v4665Kind='freekick';q.v4665Curve=variant==='finesse'?-1:0;aim=this.aimShot(q,power);a=this.v4665Standard(q,aim,power,variant);}
  finally{q.v47Strike=prior;q.v4665Kind=kind;q.v4665Curve=curve;}
  const b={x:r.x,z:r.z,owner:null,from:r.index,shotPhysics:{variant,v4665Kind:'freekick'},...this.v472FreeLaunch(r,aim,a,aim.targetZ,clamp(a.y,.12,4))};
  const points=[{x:b.x,y:b.y,z:b.z}],dummy={ball:b,players:[],wallContext:null},step=1/60;
  const knuckle=Math.abs(x)<.24&&y>.32;
  for(let i=1;i<=240;i++){
   if(knuckle&&b.y>.25){const age=i*step;b.spin=11*Math.sin(age*19+1.6)+7*Math.sin(age*31+.4);}
   this.v472SpinStep(b,step);this.v464FreeBall.call(dummy,step);
   if(i%5===0||b.x*aim.side>=FIELD_X)points.push({x:b.x,y:b.y,z:b.z});
   if(b.x*aim.side>=FIELD_X||Math.abs(b.z)>FIELD_Z||Math.hypot(b.vx,b.vy,b.vz)<.4||!b.shotPhysics)break;
  }
  this.v472PreviewCache={key,points};return points;
 };
}
export function patchV472Html(html){
 const replace=(a,b)=>{if(html.split(a).length!==2)throw Error('V47.2 UI anchor: '+a.slice(0,100));html=html.replace(a,()=>b);};
 replace('name="legacy-release" content="47.1"','name="legacy-release" content="47.2"');
 replace('root.appendChild(info47);',"byId('setpiece-panel').appendChild(info47);");
 replace('</head>','<style>#match-root.setpiece-mode #minimap,#match-root.v472-setpiece-view #minimap{visibility:hidden!important}#setpiece-panel #v47-standard-info{position:static;max-width:none;width:auto;margin:5px 0 0;padding:5px 0 0;border:0;border-top:1px solid #65dfc35c;background:transparent;display:flex;align-items:center;gap:8px}#setpiece-panel #v47-info-text{flex:1;min-width:0}#setpiece-panel #v47-contact-ball{flex:none;margin:0;width:clamp(35px,6.8vh,56px);height:clamp(35px,6.8vh,56px)}.v47-defend-penalty #setpiece-panel .setpiece-aimbar{display:none!important}@media(max-height:460px){#setpiece-panel #setpiece-tip{display:none}#setpiece-panel #v47-standard-info{padding:3px 0 0;margin-top:3px}}</style></head>');
 replace("||!r&&g.penaltyFlight?.defender===0&&g.ball.owner===null&&!g.goalFlow","");
 replace("root.classList.remove('v47-defend-penalty','v47-standard-active');","root.classList.remove('v47-defend-penalty','v47-standard-active','v472-setpiece-view');");
 replace("const playing=!g.paused&&!g.goalFlow;const cHidden=","const playing=!g.paused&&!g.goalFlow;const standardView=playing&&!!(direct||g.setpieceFlightCam||g.v47Camera);if(root.classList.contains('v472-setpiece-view')!==standardView)root.classList.toggle('v472-setpiece-view',standardView);const cHidden=");
 replace("captionText=def?'HECHTEN':'TREFFPUNKT'","captionText=def?'PARADE VORBEREITEN':'TREFFPUNKT'");
 replace("+technique+' · KRAFT '+power+'%'+","+technique+' · '+(g.shotCharging?'KRAFT '+power+'%':'VORSCHAU 60%')+");
 replace("if(def){byId('v47-info-text').textContent='TORWART · LINKS: POSITION · RECHTS: PARADE (UNTEN / MITTE / OBEN)';byId('setpiece-instruction').textContent='LINKER STICK: TORLINIE · RECHTER STICK: HECHTEN';return;}","if(def){const s=g.v47Stick,dir=s?.active&&Math.abs(s.x)>.27?(s.x<0?'LINKS':'RECHTS')+' · '+(s.z>.30?'OBEN':s.z<-.30?'UNTEN':'MITTE'):'ZENTRAL BLEIBEN';byId('v47-info-text').textContent='VORBEREITET: '+dir;byId('setpiece-instruction').textContent='LINKS POSITIONIEREN · RECHTS RICHTUNG WÄHLEN · PARADE BEI SCHUSS';return;}");
 return html;
}
