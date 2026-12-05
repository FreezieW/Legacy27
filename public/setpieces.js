import {clamp,livePlayers} from './football.js';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const FK_TYPES={inside:{label:'Innenspann',spin:5.7,lift:1.05,speed:1},outside:{label:'Außenspann',spin:-5.7,lift:1,speed:.98},knuckle:{label:'Flatterball',spin:0,lift:.82,speed:1.12},power:{label:'Vollspann',spin:0,lift:.85,speed:1.2},low:{label:'Unter der Mauer',spin:0,lift:.045,speed:1.02},dip:{label:'Hohe Flugbahn',spin:2.5,lift:1.3,speed:.86}};
export const timingCircle=t=>.28+.72*(.5+.5*Math.cos(t*Math.PI*2/1.35));
export const timingQuality=(t,skill)=>clamp(1-(timingCircle(t)-.28)/( .72+skill*.23),0,1);
export function setpieceShot(p,r,power,elapsed,random=Math.random,preview=false){
 const q=clamp(power,0,1),skill=clamp((p.shot*.65+p.pass*.35)/100,.1,.99),s=r.team?-1:1,goal=r.team?0:105,d=Math.max(.5,Math.abs(goal-r.x)),pen=r.kind==='penalty',type=FK_TYPES[r.type]||FK_TYPES.inside;
 if(r.rework)return contactShot(p,r,q,elapsed,random,preview,skill,s,d,pen);
 if(!pen&&r.simple){const speed=(14+q*23)*(.88+.2*skill),spin=clamp(r.curve||0,-1,1)*(5+skill*5),flight=d/speed,spread=(1-skill)*1.3+Math.max(0,q-.82)*2,error=preview?0:(random()*2-1)*spread,vy=(34+clamp(r.aim||0,-1,1)*4-r.y+error)/Math.max(.15,flight),vz=.2+q*(2.5+flight*4.4)+Math.max(0,q-.75)*9;return {vx:s*speed,vy,vz,spin,knuckle:false,timing:1,kind:'shoot'}}
 const timing=pen?timingQuality(elapsed,skill):1,spread=pen?(.12+(1-timing)*1.85+Math.max(0,q-.85)*.8)*(1.3-skill):(.2+(1-skill)*.85)*(1+Math.max(0,q-.8)*3);
 const error=preview?0:(random()*2-1)*spread,contactX=clamp(r.contactX||0,-1,1),contactY=clamp(r.contactY||0,-1,1);
 const speed=pen?(r.type==='panenka'?11+q*7:17+q*15)*(.9+.15*skill):(14+q*20)*type.speed*(.85+.22*skill);
 const spin=pen?0:(type.spin+contactX*4.5)*( .7+.4*skill);
 const target=34+clamp(r.aim||0,-1,1)*3.65+error,flight=d/speed,vy=(target-r.y)/Math.max(.15,flight)-spin*flight*.48;
 const vz=pen?(r.type==='panenka'?5.4+q*2: .4+clamp(r.height??.4,0,1)*4.3+Math.max(0,q-.82)*18):r.type==='low'?.15+q*.45:(4.905*flight+clamp(r.height??.5,0,1)*2.1/Math.max(.2,flight))*type.lift+contactY*1.1+Math.max(0,q-.86)*12;
 return {vx:s*speed,vy,vz:Math.max(.08,vz),spin,knuckle:!pen&&r.type==='knuckle',timing,kind:pen&&r.type==='panenka'?'lob':r.type==='low'?'low':r.type==='power'?'power':'shoot'};
}
export function trajectory(p,r,power=.65){const b={x:r.x,y:r.y,z:.11,...setpieceShot(p,r,power,0,()=>.5,true)},points=r.rework?[{x:r.x,y:r.y,z:.11}]:[];for(let i=0;i<(r.rework?15:36);i++){const dt=.04;b.vy+=b.spin*dt;b.spin*=Math.pow(.82,dt);b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.vz-=9.81*dt;if(b.verticalSpin){b.vz+=b.verticalSpin*dt;b.verticalSpin*=Math.pow(.82,dt)}const friction=Math.pow(b.z>.05?.94:.54,dt);b.vx*=friction;b.vy*=friction;if(b.knuckle)b.vy+=Math.sin(i*dt*23)*dt*1.7;if(b.z<0)break;points.push({x:b.x,y:b.y,z:b.z});if(b.x<0||b.x>105)break}return points}
export function prepareSetPiece(m,out){
 const team=out.team,s=team?-1:1,g=team?0:105,pen=out.kind==='penalty',x=pen?g-s*11:clamp(out.x,1,104),y=pen?34:clamp(out.y,1,67),field=livePlayers(m),taker=field.filter(p=>p.t===team&&p.n!==0).sort((a,b)=>(b.shot*.65+b.pass*.35)-(a.shot*.65+a.pass*.35))[0]||field.find(p=>p.t===team),keeper=field.find(p=>p.t!==team&&p.n===0)||field.find(p=>p.t!==team);
 const wall=[],distance=Math.hypot(g-x,34-y),n=pen||out.kind==='indirect'||distance>38?0:distance<20?4:distance<29?3:2;
 const [ux,uy]=[(g-x)/Math.max(.01,distance),(34-y)/Math.max(.01,distance)];
 for(const p of field){p.x=p.homeX;p.y=p.homeY;if(p.id===taker.id||p.id===keeper.id)continue;if(pen){p.x=g-s*(17.5+(p.n%3)*2.5);p.y=p.n%2?10+(p.n%4)*2:58-(p.n%4)*2}else{const d=Math.hypot(p.x-x,p.y-y);if(d<9.5){p.x=clamp(x+(p.x-x||-s)*10/Math.max(.1,d),1,104);p.y=clamp(y+(p.y-y)*10/Math.max(.1,d),1,67)}}}
 for(const p of field.filter(p=>p.t!==team&&p.id!==keeper.id).sort((a,b)=>dist(a,{x,y})-dist(b,{x,y})).slice(0,n)){const offset=(wall.length-(n-1)/2)*.82;p.x=clamp(x+ux*9.3-uy*offset,1,104);p.y=clamp(y+uy*9.3+ux*offset,1,67);wall.push(p.id)}
 keeper.x=g-s*.15;keeper.y=34+(pen?0:clamp((y-34)*.07,-1.2,1.2));setpieceStance(taker,{...out,x,y});
 return {...out,x,y,taker:taker.id,keeper:keeper.id,wall,aim:0,height:.45,contactX:0,contactY:0,type:pen?'normal':'inside',distance,keeperAim:0,keeperHeight:.5,diveTime:null,cpuAim:m.random()*1.7-.85,cpuHeight:.25+m.random()*.55};
}

export function simpleFreeKick(r,input,dt){
 r.simple=true;const x=clamp(input.aimX||0,-1,1),charging=!!input.charging;
 if(charging){if(!r.charging)r.lockedAim=r.aim||0;r.aim=r.lockedAim;r.curve=x;r.charging=true;r.height=clamp(input.charge||0,0,1)}
 else if(input.action==='setShoot'||input.action==='shoot'){r.aim=r.lockedAim??r.aim;r.charging=false;r.height=clamp(input.power||0,0,1)}
 else{r.charging=false;r.lockedAim=undefined;r.curve=0;r.aim=clamp((r.aim||0)+x*dt*1.35,-1,1);r.height=.2}
 return r
}

export function contactTechnique(x=0,y=0){if(Math.abs(x)<.16&&Math.abs(y)<=.15)return {key:'straight',label:'Straight Shot'};if(Math.abs(x)<.14&&Math.abs(y-.23)<.08)return {key:'knuckle',label:'Knuckleball'};if(Math.abs(x)>=.16)return {key:x<0?'inside':'outside',label:x<0?'Inside Foot Curled':'Outside Foot Curled'};return y>.15?{key:'top',label:'Top Spin'}:{key:'back',label:'Back Spin'}}
export function timingColor(t,skill=.65){const q=timingQuality(t,skill);return q>=.92?0x57ef80:q>=.55?0xf8d54d:0xf05a3c}
function contactShot(p,r,q,elapsed,random,preview,skill,s,d,pen){
 const timing=pen?timingQuality(elapsed,skill):1,x=clamp(r.contactX||0,-1,1),y=clamp(r.contactY||0,-1,1),tech=contactTechnique(x,y).key;
 const speed=pen?(r.type==='panenka'?12+q*7:17+q*15)*(.9+.15*skill):(15+q*23)*(.86+.20*skill),flight=d/speed;
 const spread=pen?(.12+(1-timing)*2.1+Math.max(0,q-.84)*1.6)*(1.35-skill):(.2+(1-skill)*.85)*(1+Math.max(0,q-.82)*3);
 const error=preview?0:(random()*2-1)*spread,verticalError=preview?0:(random()*2-1)*spread*.32;
 const spin=pen?0:-x*(5.8+skill*5.2),target=34+clamp(r.aim||0,-1,1)*3.25+error;
 const vy=(target-r.y)/Math.max(.15,flight)-(pen?0:spin*flight*.22);
 const targetHeight=pen?.23+clamp(r.height??.45,0,1)*1.72+q*.17+Math.max(0,q-.84)*3.2+verticalError:.18+clamp(r.height??.38,0,1)*1.85+q*.6-y*.8+Math.max(0,q-.84)*5+verticalError;
 const verticalSpin=pen||tech==='knuckle'?0:-y*(1.15+skill*1.8);const vz=pen&&r.type==='panenka'?5.4+q*2:Math.max(.12,4.905*flight+targetHeight/Math.max(.15,flight)-(pen?0:verticalSpin*flight*.22));
 return {vx:s*speed,vy,vz,spin,verticalSpin,knuckle:!pen&&tech==='knuckle',timing,kind:pen?(r.type==='panenka'?'lob':'shoot'):Math.abs(x)>.16?'finesse':tech==='back'?'lob':tech==='top'?'power':tech==='knuckle'?'power':'shoot'};
}
export function setpieceStance(p,r){const dx=(r.team?0:105)-r.x,dy=34-r.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d,side=r.kind==='penalty'?.65:1.05,back=r.kind==='penalty'?3:3.3;p.x=clamp(r.x-ux*back-uy*side,.5,104.5);p.y=clamp(r.y-uy*back+ux*side,.5,67.5);if(p.anim)p.anim.heading=Math.atan2(r.x-p.x,r.y-p.y)}
export function beginRunup(m,r,shot){const p=m.players[r.taker];r.runup={fromX:p.x,fromY:p.y,start:m.phaseTime,duration:.72,shot:{...shot},locked:{aim:r.aim,height:r.height,contactX:r.contactX,contactY:r.contactY,type:r.type,rework:r.rework,simple:r.simple,curve:r.curve}};m.pendingRestart=null}
export function advanceRunup(m,r){const u=r.runup,p=m.players[r.taker],t=clamp((m.phaseTime-u.start)/u.duration,0,1),ease=t*t*(3-2*t),dx=r.x-u.fromX,dy=r.y-u.fromY,d=Math.hypot(dx,dy)||1;p.x=u.fromX+(dx-dx/d*.35)*ease;p.y=u.fromY+(dy-dy/d*.35)*ease;return t>=1}
