// Original procedural character rig and deterministic animation clips.
// No third-party character assets. All dimensions in metres.
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const lerp=(a,b,t)=>a+(b-a)*t;
export const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
export function bodyProfile(card,id=0){
 const seed=hash(card?.id||card?.name||'CPU-'+id),u=(shift)=>((seed>>>shift)&255)/255;
 const pos=card?.position||(['GK','LB','CB','CB','RB','CM','CM','CAM','LW','ST','RW'][id%11]);
 let height=Number(card?.heightCm??card?.height);if(height>0&&height<3)height*=100;
 if(!Number.isFinite(height)||height<150||height>210)height=Math.round((pos==='GK'||pos==='CB'?181:165)+u(0)*(pos==='GK'||pos==='CB'?17:28));
 const phy=Number(card?.stats?.PHY)||65,weight=Number(card?.weightKg??card?.weight),mass=Number.isFinite(weight)&&weight>=45&&weight<=120?clamp((weight-75)*.003,-.08,.12):0,build=clamp(.88+(phy-55)*.006+u(8)*.15+mass,.83,1.23);
 return {height,scale:height/180*1.12,build,skin:[0xe6b28e,0xc38d66,0x9a6548,0x70462f,0x543322,0xf0c6a3][(seed>>>12)%6],hair:[0x2d201a,0x171719,0x76513a,0xb18a52][(seed>>>18)%4],style:(seed>>>22)%4,reach:clamp(1+(height-180)*.0025,.95,1.05)};
}
export const CLIPS=Object.freeze({
 shoot:{length:.52,leg:1.04,back:.54,lean:.18,arm:.45},power:{length:.66,leg:1.38,back:.72,lean:.36,arm:.75},finesse:{length:.60,leg:.87,back:.36,lean:.12,arm:.61,twist:.5},lob:{length:.50,leg:.71,back:.18,lean:-.18,arm:.35},low:{length:.42,leg:.79,back:.24,lean:.34,arm:.27},pass:{length:.34,leg:.56,back:.21,lean:.08,arm:.22,twist:.32},through:{length:.42,leg:.77,back:.32,lean:.14,arm:.35},highThrough:{length:.57,leg:1.03,back:.45,lean:-.12,arm:.55},cross:{length:.62,leg:1.12,back:.5,lean:-.08,arm:.64,twist:.43},header:{length:.5,head:true,lean:.45},volley:{length:.62,leg:1.6,back:.37,lean:-.35,arm:.9},halfVolley:{length:.49,leg:1.16,back:.25,lean:-.08,arm:.66},firstTime:{length:.38,leg:.82,back:.19,lean:.18,arm:.34},goalKick:{length:.65,leg:1.32,back:.6,lean:.2,arm:.65},keeperThrow:{length:.48,throw:true},throw:{length:.55,throw:true},tackle:{length:.45,defense:true},slide:{length:.95,defense:true},fall:{length:.85,defense:true},intercept:{length:.35,defense:true},block:{length:.48,defense:true},duel:{length:.40,defense:true},catch:{length:.65,keeper:true},diveLow:{length:1.0,keeper:true},diveHigh:{length:1.15,keeper:true},parry:{length:1.0,keeper:true},footSave:{length:.58,keeper:true},reflexSave:{length:.50,keeper:true}
});
export function newMotion(p){return {heading:p.t?-Math.PI/2:Math.PI/2,pace:0,cycle:0,forward:0,lateral:0,windup:0,action:null}}
export function markAction(m,p,kind,x=m.ball.x,y=m.ball.y,z=m.ball.z){
 const clip=CLIPS[kind];if(!clip)return;const a=p.anim||(p.anim=newMotion(p));const dx=x-p.x,dy=y-p.y;
 const heading=Math.hypot(dx,dy)>.03?Math.atan2(dx,dy):a.heading;
 a.action={kind,start:m.time,heading,side:Math.sin(angleDelta(a.heading,heading))<0?-1:1,contact:{x,y,z},duration:clip.length};
}
export function updateMotion(m,before,dt){
 for(const p of m.players){const a=p.anim||(p.anim=newMotion(p)),old=before[p.id],dx=p.x-old.x,dy=p.y-old.y,d=Math.hypot(dx,dy),teleport=d>Math.max(3,dt*15),speed=teleport?0:d/Math.max(dt,.001);
  const alpha=1-Math.exp(-dt*13);a.pace=lerp(a.pace,speed,alpha);a.windup=lerp(a.windup||0,m.ball.owner===p.id&&(m.activeFor?m.activeFor(p.t):m.active)===p.id?(m.online?.inputs?.[p.t]?.charge??m.windup??0):0,1-Math.exp(-dt*18));
  if(!teleport&&d>.001){const move=Math.atan2(dx,dy),defending=p.n===0||m.controlsMode(p.t)==='defense'&&p.id===(m.activeFor?m.activeFor(p.t):m.active)&&m.ball.owner!==p.id;const desired=defending?Math.atan2(m.ball.x-p.x,m.ball.y-p.y):move;
   a.heading+=angleDelta(a.heading,desired)*(1-Math.exp(-dt*(p.n===0?14:15.5+(Math.max(1,Math.min(99,p.agility??p.dribble??65))-65)*.035)));a.forward=lerp(a.forward,Math.cos(angleDelta(a.heading,move)),alpha);a.lateral=lerp(a.lateral,Math.sin(angleDelta(a.heading,move)),alpha);a.cycle+=d/(.44+clamp(speed/9,0,1)*.52)*Math.PI;
  }else{a.forward=lerp(a.forward,0,alpha);a.lateral=lerp(a.lateral,0,alpha)}
  if(teleport){a.pace=0;a.cycle=0;a.action=null}
  if(a.action&&m.time-a.action.start>a.action.duration+.12)a.action=null;
 }
}
export function copyMotion(a){return a?{...a,action:a.action?{...a.action,contact:{...a.action.contact}}:null}:null}
export function interpolateMotion(a,b,q,time){
 if(!a||!b)return copyMotion(a||b);const action=b.action&&(b.action.start<=time||b.action.prepare&&b.action.start-b.action.prepare<=time)?b.action:a.action;
 return {heading:a.heading+angleDelta(a.heading,b.heading)*q,pace:lerp(a.pace,b.pace,q),cycle:lerp(a.cycle,b.cycle,q),forward:lerp(a.forward,b.forward,q),lateral:lerp(a.lateral,b.lateral,q),windup:lerp(a.windup||0,b.windup||0,q),action:action?{...action,contact:{...action.contact}}:null};
}
export function poseFor(p,m){
 const a=p.anim||newMotion(p),speed=clamp(a.pace,0,10),amp=clamp(speed/6.2,0,1)*.82,phase=a.cycle,own=m.ball.owner===p.id;
 const wave=Math.sin(phase),stride=own?.74:1,reverse=a.forward<-.15?-1:1;
 const pose={heading:a.heading,lean:clamp(speed*.026,0,.24)*reverse,roll:a.lateral*.11,twist:0,lift:Math.abs(Math.cos(phase))*amp*.045,drop:0,hip:[wave*amp*stride*reverse,-wave*amp*stride*reverse],hipZ:[-.04+a.lateral*.22,.04+a.lateral*.22],knee:[Math.max(0,-wave)*amp*.95,Math.max(0,wave)*amp*.95],ankle:[-.15*wave,.15*wave],arm:[-wave*amp*.72,wave*amp*.72],armZ:[-.16,.16],elbow:[-.35-Math.max(0,wave)*.36,-.35-Math.max(0,-wave)*.36],neck:0};
 if(speed<.35){pose.lift=Math.sin(m.time*2+p.id)*.006;pose.arm=[-.04,-.04];pose.hip=[0,0];pose.knee=[.06,.06]}
 if(p.n===0&&own){pose.arm=[-.95,-.95];pose.elbow=[-1.25,-1.25];pose.armZ=[-.12,.12]}
 if(p.n===0&&!own){pose.drop=.08;pose.hip=pose.hip.map(v=>v+.16);pose.knee=pose.knee.map(v=>v+.32);pose.arm=[-.25,-.25];pose.armZ=[-.42,.42];pose.elbow=[-.63,-.63]}
 if(own&&a.windup>.01){pose.hip[1]+=.42*a.windup;pose.knee[1]+=.5*a.windup;pose.armZ[0]-=.28*a.windup;pose.lean-=.14*a.windup}
 const ev=a.action;if(ev){const age=m.time-ev.start,clip=CLIPS[ev.kind];if(clip&&age<0&&ev.prepare&&age>=-ev.prepare){const t=clamp(1+age/ev.prepare,0,1),leg=ev.foot===-1?0:1;pose.heading=ev.heading;pose.hip[leg]=.2+(clip.back||.25)*t;pose.knee[leg]=.25+.75*t;pose.hip[1-leg]=-.12;pose.knee[1-leg]=.14;pose.lean-=.14*t;pose.armZ=[-.42*t,.42*t];if(clip.head){pose.lift=.22*t;pose.knee=[.35*t,.35*t];pose.armZ=[-.65*t,.65*t]}}if(clip&&age>=0&&age<=clip.length){const t=clamp(age/clip.length,0,1),w=(1-t)*(1-t),recover=Math.sin(t*Math.PI),side=ev.side||1;
  pose.heading=a.heading+angleDelta(a.heading,ev.heading)*w;
  if(clip.leg){const leg=ev.foot===-1?0:1,plant=1-leg;pose.hip[leg]=lerp(pose.hip[leg],-clip.leg*(1-t)+clip.back*recover,w);pose.knee[leg]=lerp(pose.knee[leg],.10+recover*.62,w);pose.ankle[leg]=clip.twist?-.35*w:.18*w;pose.hipZ[leg]=(clip.twist||0)*w*(leg?1:-1);pose.hip[plant]*=1-w;pose.knee[plant]=lerp(pose.knee[plant],.14,w);pose.lean+=clip.lean*w;pose.twist=(clip.twist||0)*w;pose.arm[0]=-clip.arm*w;pose.armZ[0]=-.16-clip.arm*w}
  if(clip.head){pose.lift+=clamp(ev.contact.z-(p.body?.height??180)/100*.9,.08,.56)*w;pose.lean+=.40*w;pose.neck=.45*w;pose.knee=[.35*w,.35*w];pose.armZ=[-.7*w,.7*w]}
  if(clip.throw){pose.arm=[-2.2*w,-2.2*w];pose.elbow=[-.55*w,-.55*w];pose.lean+=.18*w}
  if(ev.kind==='slide'){const ground=t<.42?1:Math.max(0,(1-t)/.58);pose.drop=.72*ground;pose.lean=-.78*ground;pose.hip=[-1.45*ground,.52*ground];pose.knee=[.12,.85*ground];pose.armZ=[-.75*ground,.75*ground]}else if(ev.kind==='fall'){pose.drop=.65*w;pose.roll=1.2*w;pose.armZ=[-.9*w,.9*w];pose.knee=[.65*w,.85*w]}
  else if(clip.defense){pose.hip[1]=-.7*w;pose.knee[1]=.3*w;pose.lean+=.17*w;pose.armZ=[-.42,.42]}
  if(clip.keeper){const foot=ev.kind==='footSave',reflex=ev.kind==='reflexSave',dive=ev.kind!=='catch'&&!foot&&!reflex;pose.drop=dive?.55*w:foot?.24*w:.12*w;pose.roll=dive?side*1.14*w:0;pose.lift+=ev.kind==='diveHigh'?.42*w:0;pose.arm=[-1.7*w,-1.7*w];pose.armZ=dive?[-.9*w,.9*w]:[-.3,.3];pose.elbow=[-.45,-.45];if(foot){const leg=side<0?0:1;pose.hipZ[leg]=side*.9*w;pose.hip[leg]=-.9*w;pose.knee[leg]=.22*w}if(reflex){pose.armZ=[-.75*w,.75*w];pose.arm=[-1.25*w,-1.25*w]}}
 }}
 const wall=m.restart||m.setFlight;if(wall?.wall?.includes(p.id)&&wall.wallJump!==undefined){const t=(m.restart?m.phaseTime:wall.releaseAt+m.time-wall.start)-wall.wallJump;if(t>=0&&t<.65){pose.lift+=Math.sin(t/.65*Math.PI)*.52;pose.knee=[.35,.35];pose.arm=[-.25,-.25]}}
 if(m.phase==='throw'&&m.restart?.taker===p.id){pose.arm=[-2.75,-2.75];pose.elbow=[-.35,-.35]}
 if(m.phase==='celebration'&&m.goal&&p.t===m.goal.team){const g=m.goal,celebrator=g.celebrator??g.scorer,t=g.animationAt===undefined?m.phaseTime:m.phaseTime-(g.animationAt??m.phaseTime),scorer=p.id===celebrator,near=Math.hypot(p.x-m.players[celebrator].x,p.y-m.players[celebrator].y)<4;if(g.animationAt!==null&&(scorer||near)){const v=scorer?g.celebration:4,w=clamp(t*5,0,1)*clamp(((g.animationAt===undefined?4:1.5)-t)*5,0,1);if(v===0){pose.armZ=[-1.5*w,1.5*w];pose.arm=[0,0];pose.elbow=[0,0]}if(v===1){pose.armZ=[-2.4*w,2.4*w];pose.elbow=[-.9+Math.sin(t*7)*.4,-.9+Math.cos(t*7)*.4]}if(v===2){pose.lift+=Math.max(0,Math.sin(t*6))*.45*w;pose.armZ=[-2.2*w,2.2*w];pose.knee=[.5*w,.5*w]}if(v===3){pose.drop=.57*w;pose.hip=[.62*w,.62*w];pose.knee=[1.55*w,1.55*w];pose.lean=-.3*w;pose.armZ=[-1.3*w,1.3*w]}if(v===4){pose.armZ=[-1.2*w,1.2*w];pose.arm=[-.45*w,-.45*w];pose.elbow=[-.5*w,-.5*w]}}}
 if(m.phase==='outro'&&m.score){const winner=m.score[0]===m.score[1]?-1:m.score[0]>m.score[1]?0:1,w=clamp(m.phaseTime*2,0,1);if(p.t===winner){pose.armZ=[-1.6*w,1.6*w];pose.arm=[-.25,-.25];pose.lift+=Math.max(0,Math.sin(m.phaseTime*5+p.id))*.18*w}else if(winner!==-1){pose.lean=.18*w;pose.neck=.25*w;pose.arm=[-.2,-.2]}}return pose;
}
