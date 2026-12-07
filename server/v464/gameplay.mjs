// V46.4 additive shared simulation patch. Preserve calibrated launch gravity and input/AI.
export function patchV464Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V46.4 anchor mismatch: '+a.slice(0,90));source=source.replace(a,()=>b);};
 replace("moveBall(dt){\n  const b=this.ball;","moveBall(dt){\n  this.v464Sweep=null;const b=this.ball;");
 replace("   b.vy-=15.2*dt;\n",""); // integrate gravity continuously, including contact within the tick
 replace("   if(b.y<=.23){\n    b.y=.23;\n    if(b.shotPhysics?.variant==='lowDriven')b.vy=0;else if(b.vy<-.85)b.vy*=-.39;else b.vy=0;\n    const groundDrag=Math.exp(-(b.shotPhysics?.variant==='lowDriven'?.55:b.shotPhysics?.13:2.1)*dt);\n    b.vx*=groundDrag;b.vz*=groundDrag;\n   }else{\n    b.vx*=Math.exp(-.18*dt);b.vz*=Math.exp(-.18*dt);\n   }\n  }\n  b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;\n  if(b.y<.22){b.y=.22;b.vy=Math.max(b.vy,0);}",
 "   this.v464FreeBall(dt);\n  }");
 replace("if(b.v41Flight||b.v41Loose||b.v41Rotation)b.v41Rotation=((b.v41Rotation||0)+Math.hypot(b.vx,b.vz)*dt*5+b.spin*dt*.015)%(2*PI);","if(!this.goalFlow)b.v41Rotation=((b.v41Rotation||0)+Math.hypot(b.vx,b.vz)*dt/.12+b.spin*dt*.015)%(2*PI);");
 replace("return test(b.x,b.y,b.z)||test(b.x-b.vx*dt*.5,b.y-b.vy*dt*.5,b.z-b.vz*dt*.5);","if(test(b.x,b.y,b.z)||test(b.x-b.vx*dt*.5,b.y-b.vy*dt*.5,b.z-b.vz*dt*.5))return true;const a=this.v464Sweep;if(a&&a.endX===b.x&&a.endZ===b.z){for(let j=0;j<4;j++){const f=j/4;if(test(lerp(a.x,b.x,f),lerp(a.y,b.y,f),lerp(a.z,b.z,f)))return true;}}return false;");
 // Remove the flat placeholder audience strips, retaining original stadium structure.
 const a=source.indexOf(" const crowdColors=['#425b72'"),b=source.indexOf("  r.draw('cube',0,18.2",a);
 if(a<0||b<0)throw Error('V46.4 original crowd anchor missing');
 source=source.slice(0,a)+" for(let side of [-1,1]){\n"+source.slice(b);
 replace("window.LegacyMatch=MatchGame;",METHODS+'\nwindow.LegacyMatch=MatchGame;');
 return source;
}
const METHODS = String.raw`
{
 const proto=MatchGame.prototype,G=15.2,FLOOR=.23,R=.12,EPS=.00001;
 // 0.11 m legacy vertical offset: rendered centre is ball.y-.11.
 // Analytical time of floor impact; integrate remaining tick after rebound.
 function vertical(y,vy,dt,low){
  y=Math.max(FLOOR,y);
  if(low&&y<=FLOOR+.015&&vy<=0)return {y:FLOOR,vy:0,air:0,ground:dt,hits:0};
  let left=dt,air=0,ground=0,hits=0;
  for(let n=0;n<5&&left>EPS;n++){
   if(y<=FLOOR+EPS&&vy<.85){y=FLOOR;vy=0;ground+=left;left=0;break;}
   const hit=(vy+Math.sqrt(Math.max(0,vy*vy+2*G*(y-FLOOR))))/G;
   if(hit>left){y+=vy*left-.5*G*left*left;vy-=G*left;air+=left;left=0;break;}
   const elapsed=Math.max(0,hit),impact=vy-G*elapsed;air+=elapsed;left-=elapsed;y=FLOOR;hits++;
   vy=low?0:Math.max(0,-impact*.48);if(vy<.85)vy=0;
  }
  if(left>0){ground+=left;y=FLOOR;vy=0;}
  return {y:Math.max(FLOOR,y),vy,air,ground,hits};
 }
 // Earliest segment-circle contact in the plane perpendicular to a cylinder.
 function circle(a,c,u,v,cu,cv,r){const x=a[u]-cu,y=a[v]-cv,dx=c[u]-a[u],dy=c[v]-a[v],d=dx*dx+dy*dy;if(d<EPS)return null;const k=x*dx+y*dy,cc=x*x+y*y-r*r;if(k>=0)return null;const disc=k*k-d*cc;if(disc<0)return null;const t=cc<=0?0:(-k-Math.sqrt(disc))/d;if(t<0||t>1)return null;const nx=x+dx*t,ny=y+dy*t,len=Math.hypot(nx,ny)||1;return {t,[u]:nx/len,[v]:ny/len};}
 proto.v464FreeBall=function(dt){
  const b=this.ball;if(!(dt>0)||!Number.isFinite(dt))return;
  const a={x:b.x,y:Math.max(FLOOR,b.y),z:b.z},low=b.shotPhysics?.variant==='lowDriven',v=vertical(a.y,b.vy,dt,low);
  const oldX=b.vx,oldZ=b.vz;
  // Preserve low-driven, assisted shot and sprint-touch drag calibration.
  const roll=low?.55:b.shotPhysics?.13:b.v41Loose?2.1:.95,decay=Math.exp(-.18*v.air-roll*v.ground)*Math.pow(.86,v.hits);
  b.vx*=decay;b.vz*=decay;b.vy=v.vy;b.y=v.y;
  if(v.ground>0&&!b.v41Loose&&!b.shotPhysics&&Math.hypot(b.vx,b.vz)<.14)b.vx=b.vz=0;
  b.x+=((oldX+b.vx)*.5)*dt;b.z+=((oldZ+b.vz)*.5)*dt;
  const c={x:b.x,y:b.y,z:b.z};let best=null;
  const select=(h,kind,player=-1)=>{if(h&&(!best||h.t<best.t))best={...h,kind,player};};
  // Goal posts and crossbar use swept geometry: no tunnelling between ticks.
  if(Math.max(Math.abs(a.x),Math.abs(c.x))>FIELD_X-2){
   for(const side of [-1,1]){const x=side*(FIELD_X+.15);
    for(const z of [-3.66,3.66]){const h=circle(a,c,'x','z',x,z,R+.065);if(h&&lerp(a.y,c.y,h.t)<=2.55+R)select(h,'post');}
    const h=circle(a,c,'x','y',x,2.55,R+.055);if(h&&Math.abs(lerp(a.z,c.z,h.t))<=3.66+R)select(h,'bar');
   }
  }
  // Existing low-speed receiving, aerial/header and keeper logic stays authoritative.
  // High-speed body contact blocks an incoming ball even if the endpoint misses.
  const speed=Math.hypot(oldX,oldZ);
  if(!b.v41Loose&&!this.wallContext?.active&&speed>19&&b.owner===null&&!this.goalFlow&&!this.restart){
   for(let i=0;i<this.players.length;i++){const p=this.players[i];if(i===b.from||i===this.lastTouchPlayer||i===b.passTarget||p.index===0||p.slide||p.standTackle)continue;
    if(b.v41Flight&&p.team===b.v41Flight.team)continue;
    const h=circle(a,c,'x','z',p.x,p.z,.42+R);if(!h)continue;
    const y=lerp(a.y,c.y,h.t),scale=clamp((Number(p.info?.height)||180)/182,.91,1.12);
    if(y>=FLOOR&&y<=1.93*scale+.11&&(!b.v41Flight||y<1.38))select(h,'player',i);
   }
  }
  if(best){
   const h=best,nx=h.x||0,ny=h.y||0,nz=h.z||0,t=h.t;
   if(h.kind==='player'&&this.v41OffsideTouch(h.player))return;
   const dot=b.vx*nx+b.vy*ny+b.vz*nz;
   const e=h.kind==='player'?.42:.72,tangent=h.kind==='player'?.76:.91;
   if(dot<0){b.vx=tangent*(b.vx-dot*nx)-e*dot*nx;b.vy=tangent*(b.vy-dot*ny)-e*dot*ny;b.vz=tangent*(b.vz-dot*nz)-e*dot*nz;}
   const rest=dt*(1-t);
   b.x=lerp(a.x,c.x,t)+nx*.012+b.vx*rest;b.y=Math.max(FLOOR,lerp(a.y,c.y,t)+ny*.012+b.vy*rest);b.z=lerp(a.z,c.z,t)+nz*.012+b.vz*rest;
   if(b.y<=FLOOR&&b.vy<0)b.vy=0;
   b.shotPhysics=null;b.spin*=.35;b.passAssist=0;b.passTravel=null;
   if(h.kind==='player'){const p=this.players[h.player];this.lastTouchPlayer=h.player;this.lastTouchTeam=p.team;this.lastShotData=null;b.passTarget=null;b.passFromTeam=null;b.v41Flight=null;b.lock=Math.max(b.lock,.045);}
   // Post/latte are not player touches; preserve existing offside phase and scorer history.
  }
  this.v464Sweep={...a,endX:b.x,endZ:b.z};
 };
}
`;
