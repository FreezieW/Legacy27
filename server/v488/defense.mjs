// V48.8: standing-tackle timing, bounded pass interception and defensive compactness.
export function patchV488Defense(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V48.8 defense anchor mismatch: '+a.slice(0,90));source=source.replace(a,()=>b);};
 replace("t.hit=true;\n   const carrier=this.players[t.target];","const carrier=this.players[t.target];");
 replace("const access=this.v4665TackleReach(p,carrier,b);if(!access)continue;const reach=clamp(1-dist(p,b)/3,0,1);\n   const success=clamp((.24+.54*defence+.10*strength-.17*dribble+.17*reach)*access,.08,.88);","const access=this.v4665TackleReach(p,carrier,b);if(!access||t.elapsed>.20)continue;t.hit=true;const reach=clamp(1-dist(p,b)/3,0,1);\n   const clean=clamp((1.45-dist(p,b))/.85,0,1),loose=clamp((Math.hypot(carrier.vx,carrier.vz)-3)/5,0,1);\n   const success=clamp((.34+.54*defence+.10*strength-.17*dribble+.17*reach+.12*clean+.08*loose)*access,.08,.94);");
 const marker='window.LegacyMatch=MatchGame;';
 replace(marker,'('+runtime.toString()+')();\n'+marker);
 return source;
}
function runtime(){
 const proto=MatchGame.prototype,oldMove=proto.moveBall,oldPossession=proto.checkPossession,oldPlan=proto.v4662Plan;
 proto.moveBall=function(dt){
  const b=this.ball,pass=b.owner===null&&Number.isInteger(b.passFromTeam)&&!b.shotPhysics&&!this.restart&&!this.goalFlow?{x:b.x,z:b.z,y:b.y,team:b.passFromTeam}:null;
  const r=oldMove.call(this,dt);
  this.v488PassSweep=pass&&b.owner===null&&b.passFromTeam===pass.team?{...pass,endX:b.x,endZ:b.z,endY:b.y}:null;return r;
 };
 proto.checkPossession=function(dt){
  const b=this.ball,s=this.v488PassSweep;this.v488PassSweep=null;
  if(s&&b.owner===null&&b.lock<=.035&&!b.shotPhysics&&!this.restart&&!this.goalFlow&&b.passFromTeam===s.team&&s.endX===b.x&&s.endZ===b.z&&b.y<.85&&s.y<.85){
   const dx=b.x-s.x,dz=b.z-s.z,len=dx*dx+dz*dz;
   if(len>1e-8&&len<4){
    let best=null;
    for(const p of this.players){
     if(p.team===s.team||p.index===0||p.slide||p.standTackle||p.stumbleTimer>0)continue;
     const t=clamp(((p.x-s.x)*dx+(p.z-s.z)*dz)/len,0,1),x=s.x+t*dx,z=s.z+t*dz,d=Math.hypot(x-p.x,z-p.z),reach=.65+.22*statUnit(p,'DEF',65);
     const face=d>.01?((x-p.x)*Math.sin(p.face)+(z-p.z)*Math.cos(p.face))/d:1;
     if(d>reach||face<-.08||dist(p,b)>1.05)continue;
     if(!best||t<best.t||t===best.t&&d<best.d)best={p,t,d};
    }
    if(best){this.receiveBall(this.players.indexOf(best.p));return;}
   }
  }
  return oldPossession.call(this,dt);
 };
 proto.v4662Plan=function(team,b,own){
  const plan=oldPlan.call(this,team,b,own);
  if(!plan||own<0||own===team||this.restart||this.goalFlow)return plan;
  const side=team===0?1:-1,goal=-side*FIELD_X;
  for(let i=1;i<plan.length;i++){
   const a=plan[i],p=this.players[team*11+i];if(!a||!p||this.v4662Human(p)||a.assignment==='press'||a.assignment==='cover'||a.assignment==='second')continue;
   if(a.assignment==='screen'&&Math.abs(b.x-goal)<35){a.z=lerp(a.z,clamp(b.z*.28,-11,11),.18);a.x=lerp(a.x,clamp(b.x-side*7,-FIELD_X+5,FIELD_X-5),.12);}
  }
  return plan;
 };
}
