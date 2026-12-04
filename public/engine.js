import {bodyProfile,newMotion,markAction,updateMotion} from './animation.js';
import {R,SHOTS,CELEBRATIONS,shotProfile,shotStats,boundary,snapshot,ReplayBuffer,sampleReplay} from './rules.js';
// World coordinates: x runs from left goal to right, y across the pitch, z above grass.
export const W=105,H=68;const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);const norm=(x,y)=>{const d=Math.hypot(x,y)||1;return [x/d,y/d]};const base=[[5,34],[20,10],[18,26],[18,42],[20,58],[39,22],[39,46],[55,34],[65,11],[71,34],[65,57]];
export class Match{constructor(cards=[],duration=240){this.duration=duration;this.time=0;this.score=[0,0];this.half=1;this.finished=false;this.pause=0;this.event='Anstoß';this.players=Array.from({length:22},(_,i)=>{const t=+(i>=11),n=i%11,[x,y]=base[n];return {id:i,t,n,x:t?W-x:x,y:t?H-y:y,homeX:t?W-x:x,homeY:t?H-y:y,pace:cards[n]?.stats?.PAC||65,shot:cards[n]?.stats?.SHO||65,pass:cards[n]?.stats?.PAS||65,def:cards[n]?.stats?.DEF||65,number:n+1}});for(const p of this.players){p.body=bodyProfile(p.t===0?cards[p.n]:null,p.id);p.anim=newMotion(p)}this.active=9;this.ball={x:W/2,y:H/2,z:0,vx:0,vy:0,vz:0,owner:9,lock:0};this.players[9].x=W/2-1;this.players[9].y=H/2;this.cool=0;this.aiCool=0;this.dir=[1,0];this.lastTeam=0;this.receive=null;this.slideTime=0;this.random=Math.random;this.phase='play';this.phaseTime=0;this.restart=null;this.replayBuffer=new ReplayBuffer(300);this.recordTime=0;this.goal=null;this.lastShot=null;this.lastTouch=9;this.celebrationChoice=null;this.motion=0;this.kickoffTeam=0;this.throwMotion=null;this.pendingRestart=null;this.keeperHeld=null;this.windup=0;this.replayBuffer.push(snapshot(this));}
 reset(team){for(const p of this.players){p.x=p.homeX;p.y=p.homeY;p.anim=newMotion(p)}const i=team*11+9;this.players[i].x=W/2+(team?1:-1);this.players[i].y=H/2;Object.assign(this.ball,{x:W/2,y:H/2,z:0,vx:0,vy:0,vz:0,owner:i,lock:0});this.active=9;this.pause=1;this.lastTeam=team;this.receive=null;this.slideTime=0;this.ball.spin=0;this.lastTouch=i;this.lastShot=null;this.phase='kickoff';this.phaseTime=0;this.kickoffTeam=team;this.restart=null;this.goal=null;this.replayBuffer.clear();this.recordTime=0;this.cool=0;this.aiCool=.5;this.throwMotion=null;this.pendingRestart=null;this.keeperHeld=null;}
 switch(){const a=this.players.filter(p=>p.t===0&&p.id!==this.active).sort((a,b)=>distance(a,this.ball)-distance(b,this.ball));this.active=a[0].id;}

 controlsMode(){return (this.ball.owner===null?this.lastTeam:this.players[this.ball.owner].t)===0?'offense':'defense';}
 kick(p,kind,dir,power=.58){
  const b=this.ball;if(b.owner!==p.id)return;power=clamp(Number.isFinite(power)?power:.58,0,1);this.lastTouch=p.id;let [dx,dy]=dir;let speed=16,z=.1,spin=0;this.receive=null;this.lastTeam=p.t;
  if(SHOTS.includes(kind)){
   const sign=p.t?-1:1,dist=Math.max(1,p.t?p.x:W-p.x),pressure=this.players.filter(q=>q.t!==p.t&&distance(q,p)<4).length;
   const lateral=clamp(dy*2.8,-2.8,2.8),angle=Math.abs(p.y-H/2)/34,skill=p.shot/100;
   const keeper=this.players[p.t?0:11],advanced=(p.t?keeper.x:W-keeper.x)>4;
   const profile=shotProfile(kind,power,dist,p.shot),cfg=[profile.speed,profile.vz,profile.spin*(lateral>=0?1:-1),({shoot:.8,lob:1.15,power:1.65,low:.85,finesse:.65,header:1.1,volley:1.25})[kind]];
   let spread=cfg[3]*(1.4-skill)*(1+pressure*.45+angle*.6+this.motion*.35+Math.max(0,power-.8)*2);
   if(kind==='lob')spread*=advanced?.65:1.55;
   if(kind==='low'&&dist>23)spread*=1.6;
   if(kind==='finesse'&&dist<8)spread*=1.4;
   if(kind==='power'&&dist>18)spread*=.85;
   const targetY=H/2+lateral+(this.random()*2-1)*spread,flight=dist/cfg[0];
   [dx,dy]=norm(sign*dist,targetY-p.y-cfg[2]*flight*flight*.32);
   speed=cfg[0];z=cfg[1];spin=cfg[2];this.lastShot=shotStats(this,p,kind,power,speed,z);
   this.event={shoot:'Normaler Schuss',lob:'Lupfer',power:'Powershot',low:'Low Driven Shot',finesse:'Finesse Shot',header:'Kopfball',volley:'Volley'}[kind];
  }else if(['pass','through','cross','highThrough'].includes(kind)){
   this.lastShot=null;const high=kind==='cross'||kind==='highThrough',through=kind==='through'||kind==='highThrough',sign=p.t?-1:1;
   const mates=this.players.filter(q=>q.t===p.t&&q.id!==p.id&&q.n!==0);
   const candidates=mates.map(q=>{const [a,c]=norm(q.x-p.x,q.y-p.y);const forward=(q.x-p.x)*sign;const openness=this.players.filter(e=>e.t!==p.t&&distance(e,q)<4).length;return {q,score:(a*dx+c*dy)*22-distance(q,p)*.18+(through?forward*.45:0)-openness*1.5+(high&&kind==='cross'&&Math.abs(q.y-H/2)<20?2:0)}}).sort((a,b)=>b.score-a.score);
   const q=candidates[0]?.q;if(!q)return;const lead=through?(high?9:6):high?1.8:0,runX=through?sign*lead:0,runY=through?clamp((q.y-q.homeY)*.45,-4,4):0;
   const tx=clamp(q.x+runX+(high&&!through?sign*lead:0),2,W-2),ty=clamp(q.y+runY,2,H-2),d=Math.hypot(tx-p.x,ty-p.y);
   [dx,dy]=norm(tx-p.x,ty-p.y);speed=(clamp(d*(high?1.1:1.65),high?12:10,high?25:29)+p.pass*.025)*(.65+.6*power);z=high?clamp(d/speed*4.9,3.8,10):.12;
   this.receive={id:q.id,x:tx,y:ty};if(p.t===0)this.active=q.id;
   this.event={pass:'Pass',through:'Steilpass',cross:'Flanke / hoher Pass',highThrough:'Hoher Steilpass'}[kind];
  }else return;
  const clip=this.phase==='goalKick'?'goalKick':p.n===0&&this.keeperHeld===p.id&&['pass','through','cross','highThrough'].includes(kind)?'keeperThrow':kind;if(clip==='keeperThrow'){b.z=1.5;z=Math.max(z,2.2)}markAction(this,p,clip,b.x,b.y,b.z);this.keeperHeld=null;Object.assign(b,{owner:null,vx:dx*speed,vy:dy*speed,vz:z,spin,lock:.24,z:Math.max(R,b.z)});this.replayBuffer.push(snapshot(this));
 }
 step(dt,input={}){if(this.finished)return;const before=this.players.map(p=>({x:p.x,y:p.y})),phase=this.phase;this.windup=clamp(input.charge||0,0,1);this.simulate(dt,input);if(phase==='play'&&this.phase==='play')updateMotion(this,before,dt);else if(phase==='celebration'&&this.phase==='celebration')updateMotion(this,before,dt);if(this.phase==='play'&&this.recordTime===0)this.replayBuffer.push(snapshot(this));}
 simulate(dt,input={}){if(this.finished)return;if(this.phase!=='play'){this.advancePhase(dt,input);return;}if(this.pause>0){this.pause-=dt;return}this.time+=dt;if(this.throwMotion){this.throwMotion.time+=dt;if(this.throwMotion.time>.55)this.throwMotion=null;}this.cool=Math.max(0,this.cool-dt);this.aiCool=Math.max(0,this.aiCool-dt);if(this.time>=this.duration){this.finished=true;this.event='Abpfiff';return}if(this.half===1&&this.time>=this.duration/2){this.half=2;this.event='Halbzeit';this.reset(1);return}const b=this.ball;if(input.switch&&this.cool===0){this.switch();this.cool=.24}const p=this.players[this.active];let dx=input.moveX??((input.right?1:0)-(input.left?1:0)),dy=input.moveY??((input.down?1:0)-(input.up?1:0));
 const defense=this.controlsMode()==='defense';this.slideTime=Math.max(0,this.slideTime-dt);
 const action=input.action||(input.shoot?'shoot':input.through?'through':input.pass?'pass':input.tackle?'tackle':null);
 if(input.sprint&&defense&&Math.hypot(dx,dy)<.08){[dx,dy]=norm(b.x-p.x,b.y-p.y);if(distance(p,b)<1.1){dx=0;dy=0}}
 if(!defense&&this.receive?.id===p.id&&b.owner===null&&Math.hypot(dx,dy)<.08){const d=distance(p,this.receive);if(d>.6){[dx,dy]=norm(this.receive.x-p.x,this.receive.y-p.y);dx*=.85;dy*=.85}}
 const magnitude=Math.min(1,Math.hypot(dx,dy));this.motion=magnitude;if(magnitude>.001){[dx,dy]=norm(dx,dy);this.dir=[dx,dy];const speed=(5.4+p.pace*.025)*magnitude*(input.sprint?1.32:1)*(this.slideTime>0?.4:1);p.x+=dx*speed*dt;p.y+=dy*speed*dt;}
 if(this.cool===0){
  if(action==='switch'){this.switch();this.cool=.24;}
  else if((SHOTS.includes(action)||['pass','through','cross','highThrough'].includes(action))&&b.owner===p.id){this.kick(p,action,this.dir,input.power);this.cool=.28;}else if(SHOTS.includes(action)&&b.owner===null&&b.z>.35&&b.z<2.1&&distance(p,b)<2.1&&b.lock<=0){b.owner=p.id;this.kick(p,b.z>1.1?'header':'volley',this.dir,input.power);this.cool=.35;}
  else if((action==='tackle'||action==='slide')&&b.owner!==null&&this.players[b.owner].t!==0){
   const owner=this.players[b.owner],d=distance(p,owner);if(d<4)markAction(this,p,action,owner.x,owner.y,b.z);
   if(action==='slide'&&d<4){const [sx,sy]=norm(owner.x-p.x,owner.y-p.y);p.x+=sx*Math.min(1.3,d);p.y+=sy*Math.min(1.3,d);this.slideTime=.42;}
   if(distance(p,owner)<(action==='slide'?2.35:2.1)*p.body.reach){b.owner=p.id;b.lock=0;this.lastTouch=p.id;this.lastShot=null;this.lastTeam=0;this.receive=null;this.aiCool=.9;this.event=action==='slide'?'Grätsche gewonnen':'Tackle gewonnen';}else this.event=action==='slide'?'Grätsche verfehlt':'Tackle verfehlt';
   this.cool=action==='slide'?.65:.45;
  }else if(input.sprint&&defense&&b.owner!==null&&this.players[b.owner].t===1&&distance(p,this.players[b.owner])<1.05){b.owner=p.id;this.lastTouch=p.id;this.lastShot=null;this.lastTeam=0;this.receive=null;this.aiCool=.75;this.cool=.4;this.event='Ball gewonnen';markAction(this,p,'duel');}
 }

 const nearest=[0,1].map(t=>this.players.filter(q=>q.t===t&&q.n!==0&&q.id!==this.active).sort((a,c)=>distance(a,b)-distance(c,b))[0]?.id);for(const q of this.players){if(q.id===this.active)continue;let tx=q.homeX,ty=q.homeY;if(q.n===0){tx=q.t?W-2.8:2.8;ty=clamp(b.y, H/2-4,H/2+4);if(Math.abs(b.x-tx)<9&&Math.abs(b.y-H/2)<10){tx=clamp(b.x,q.t?W-9:1,q.t?W-1:9);ty=b.y;}}else if(q.id===b.owner){tx=q.t?7:W-7;ty=H/2;}else if(this.receive?.id===q.id&&b.owner===null){tx=this.receive.x;ty=this.receive.y;}else if(q.id===nearest[q.t]&&(b.owner===null||this.players[b.owner].t!==q.t)){tx=b.x;ty=b.y;}else{tx=clamp(q.homeX+(b.x-W/2)*.34,4,W-4);ty=clamp(q.homeY+(b.y-H/2)*.16,3,H-3);}const dist=Math.hypot(tx-q.x,ty-q.y);const [ux,uy]=norm(tx-q.x,ty-q.y);const speed=q.n===0?6.6:5.1+q.pace*.016;const move=Math.min(dist,speed*dt);q.x+=ux*move;q.y+=uy*move;}
 for(const q of this.players){q.x=clamp(q.x,1,W-1);q.y=clamp(q.y,1,H-1)}
 if(b.owner!==null){const o=this.players[b.owner];const face=o.id===this.active?Math.atan2(this.dir[0],this.dir[1]):o.anim.heading;const carry=o.n===0&&this.keeperHeld===o.id?.34:.53;b.x=clamp(o.x+Math.sin(face)*carry,R,W-R);b.y=clamp(o.y+Math.cos(face)*carry,R,H-R);b.z=o.n===0&&this.keeperHeld===o.id?1.15:.15;b.vx=0;b.vy=0;b.spin=0;this.lastTeam=o.t;this.lastTouch=o.id;this.receive=null;if(o.t===1&&this.aiCool===0){const goalDist=o.x;if(goalDist<24&&o.n!==0){this.kick(o,'shoot',[-1,0]);this.aiCool=1.2;}else if(o.n===0||this.players.some(q=>q.t===0&&distance(q,o)<3)){this.kick(o,'pass',[-1,0]);this.aiCool=1.2;}}if(b.owner!==null&&o.t===0&&this.aiCool===0){const enemy=this.players.find(q=>q.t===1&&q.n!==0&&distance(q,o)<1.1);if(enemy){markAction(this,enemy,'duel',o.x,o.y,b.z);b.owner=enemy.id;this.lastTouch=enemy.id;this.lastTeam=enemy.t;this.lastShot=null;this.aiCool=1.5;}}}else{const prev={x:b.x,y:b.y,z:b.z};b.vy+=(b.spin||0)*dt;b.spin=(b.spin||0)*Math.pow(.82,dt);b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.vz-=9.81*dt;if(b.z<0){b.z=0;b.vz=Math.abs(b.vz)>.7?-b.vz*.35:0;}const friction=Math.pow(b.z>.05?.94:.54,dt);b.vx*=friction;b.vy*=friction;b.lock-=dt;const out=boundary(prev,b,this.players[this.lastTouch]?.t??this.lastTeam);if(out){if(out.kind==='goal'){Object.assign(b,{x:out.x,y:out.y,z:out.z});this.onGoal(out.team);}else this.startRestart(out);return;}if(b.lock<=0&&b.z<2.1){const closest=this.players.filter(q=>b.z<(q.n===0?1.85:.65)&&distance(q,b)<(q.n===0?1.45:1.05)*q.body.reach).sort((a,c)=>distance(a,b)-distance(c,b))[0];if(closest){const wasShot=!!this.lastShot,velocity=Math.hypot(b.vx,b.vy),height=b.z;if(closest.n===0&&wasShot&&velocity>23&&distance(closest,b)>.75){markAction(this,closest,height>.8?'diveHigh':'parry',b.x,b.y,height);b.vx*=-.35;b.vy+=(b.y<34?-1:1)*5;b.vz=Math.max(1.2,b.vz*.3);b.lock=.32;this.lastTouch=closest.id;this.lastTeam=closest.t;this.lastShot=null;this.event='Torwart wehrt ab';}else{markAction(this,closest,closest.n===0?(wasShot?(height>.8?'diveHigh':'diveLow'):'catch'):wasShot?'block':'intercept',b.x,b.y,height);if(closest.n===0)this.keeperHeld=closest.id;else this.keeperHeld=null;b.owner=closest.id;this.lastTouch=closest.id;this.lastShot=null;this.lastTeam=closest.t;this.receive=null;if(closest.t===0)this.active=closest.id;}}}}this.recordTime+=dt;if(this.recordTime>=1/30-1e-6){this.recordTime=0;}}

 onGoal(team){
  this.score[team]++;const b=this.ball,scorer=this.players[this.lastTouch]||this.players[team*11+9],shot=this.lastShot&&this.lastShot.id===scorer.id?this.lastShot:null;
  this.replayBuffer.push(snapshot(this));const history=this.replayBuffer.take(),start=Math.min(this.time-4,(shot?.time??this.time)-2);const frames=history.filter(f=>f.time>=Math.max(this.time-8,start));
  this.goal={team,scorer:scorer.id,minute:this.minutes,shot,frames,celebration:this.celebrationChoice??((this.score[0]+this.score[1]-1)%CELEBRATIONS.length),replayTime:frames[0]?.time??this.time};
  this.phase='celebration';this.phaseTime=0;this.event='TOR!';b.owner=null;b.vx=b.vy=b.vz=b.spin=0;this.restart=null;
 }
 startRestart(out){
  this.phase=out.kind;this.phaseTime=0;this.pendingRestart=null;this.throwMotion=null;this.keeperHeld=null;this.lastShot=null;this.receive=null;this.cool=0;this.aiCool=0;
  const team=out.team,own=team?W:0,attack=team?-1:1;
  for(const p of this.players){p.x=p.homeX;p.y=p.homeY;p.anim=newMotion(p)}
  const taker=out.kind==='goalKick'?this.players[team*11]:this.players.filter(p=>p.t===team&&p.n!==0).sort((a,b)=>Math.hypot(a.x-out.x,a.y-out.y)-Math.hypot(b.x-out.x,b.y-out.y))[0];
  if(out.kind==='corner'){const goal=team?0:W;const counts=[0,0];for(const p of this.players){if(p.id===taker.id||p.n===0)continue;const i=counts[p.t]++;p.x=clamp(goal-attack*(5+(i%3)*4+(p.t===team?1:0)),1,W-1);p.y=H/2+(Math.floor(i/3)-1)*6+(p.t===team?1.2:-1.2)}}
  if(out.kind==='throw'){let n=0;for(const p of this.players.filter(p=>p.t===team&&p.id!==taker.id&&p.n!==0).sort((a,b)=>distance(a,out)-distance(b,out)).slice(0,4)){p.x=clamp(out.x+[-7,5,12,-13][n],1,W-1);p.y=out.y===0?5+n*3:H-5-n*3;n++}}
  if(out.kind==='goalKick'){for(const p of this.players.filter(p=>p.t===team&&p.n>0&&p.n<5)){p.x=own+attack*(13+p.n*2);p.y=8+p.n*10}for(const p of this.players.filter(p=>p.t!==team&&Math.abs(p.x-own)<17))p.x=own+attack*19}
  for(const q of this.players.filter(q=>q.t!==team)){const d=distance(q,out),minimum=out.kind==='corner'?9.15:out.kind==='throw'?2:0;if(d<minimum){const [dx,dy]=norm(q.x-out.x||attack,q.y-out.y);q.x=clamp(out.x+dx*(minimum+.5),1,W-1);q.y=clamp(out.y+dy*(minimum+.5),1,H-1)}}taker.x=out.x;taker.y=out.y;this.restart={...out,taker:taker.id};this.lastTouch=taker.id;this.lastTeam=team;if(team===0)this.active=taker.id;
  Object.assign(this.ball,{x:out.x,y:out.y,z:out.kind==='throw'?1.9:R,vx:0,vy:0,vz:0,spin:0,owner:taker.id,lock:0});
  this.dir=out.kind==='corner'?norm(attack*8,H/2-out.y):out.kind==='throw'?norm(attack*.5,out.y===0?1:-1):[attack,0];
  this.event={goalKick:'Abstoß',corner:'Eckball',throw:'Einwurf'}[out.kind];
 }
 advancePhase(dt,input){
  this.phaseTime+=dt;
  if(this.phase==='celebration'){
   const g=this.goal,p=this.players[g.scorer],destX=clamp(p.x+(p.t?-1:1)*.7*dt,2,W-2);p.x=destX;
   for(const q of this.players.filter(q=>q.t===g.team&&q.id!==p.id&&q.n!==0)){const d=distance(q,p);if(d>2.2){const [x,y]=norm(p.x-q.x,p.y-q.y),move=Math.min(d-2.2,5.5*dt);q.x+=x*move;q.y+=y*move}}
   if(input.skip||this.phaseTime>=4){this.phase='replay';this.phaseTime=0;g.replayTime=g.frames[0]?.time??this.time;this.event='Wiederholung'}return;
  }
  if(this.phase==='replay'){const g=this.goal,last=g.frames.at(-1)?.time??this.time;const shotTime=g.shot?.time??last-1.2;g.replayTime+=dt*(g.replayTime>=shotTime-.18&&g.replayTime<Math.min(last,shotTime+1.6)?.38:g.replayTime>last-.7?.55:1.6);if(input.skip||g.replayTime>=last||this.phaseTime>=14){this.reset(1-g.team);this.event='Anstoß'}return;}
  if(this.phase==='kickoff'){if(this.phaseTime>=.9){this.phase='play';this.phaseTime=0;this.pause=0;this.event='Anstoß';this.replayBuffer.push(snapshot(this));}return;}
  const r=this.restart;if(!r){this.phase='play';return}
  const user=r.team===0,p=this.players[r.taker],kind=input.action||(input.pass?'pass':input.shoot?'shoot':null);
  if(user&&Math.hypot(input.moveX||0,input.moveY||0)>.1)this.dir=norm(input.moveX,input.moveY);
  if(user&&kind&&!['switch','slide','tackle'].includes(kind))this.pendingRestart={kind,power:input.power};
  if(this.phaseTime<.55)return;
  if(user&&!this.pendingRestart)return;
  let action=user?this.pendingRestart.kind:kind,power=Number.isFinite(this.pendingRestart?.power)?this.pendingRestart.power:.56;
  if(!user||!action){power=r.kind==='goalKick'?.8:.62;action=r.kind==='corner'?'cross':r.kind==='goalKick'?'highThrough':'pass'}
  if(action==='switch'||action==='slide'||action==='tackle')return;
  if(SHOTS.includes(action))action=r.kind==='throw'?'through':'cross';
  if(r.kind==='throw'){markAction(this,p,'throw');this.throwMotion={id:p.id,time:0};const mates=this.players.filter(q=>q.t===r.team&&q.id!==p.id&&q.n!==0).map(q=>({q,d:distance(q,p),align:norm(q.x-p.x,q.y-p.y)})).filter(a=>a.d<32).sort((a,b)=>(b.align[0]*this.dir[0]+b.align[1]*this.dir[1])*10-b.d*.13-((a.align[0]*this.dir[0]+a.align[1]*this.dir[1])*10-a.d*.13));const q=mates[0]?.q;if(q){const [x,y]=norm(q.x-p.x,q.y-p.y),speed=clamp(distance(q,p)*(.75+.6*power),5,17);Object.assign(this.ball,{owner:null,vx:x*speed,vy:y*speed,vz:1.4+power*2.7,z:1.9,lock:.35});this.receive={id:q.id,x:q.x,y:q.y};if(user)this.active=q.id}else this.kick(p,'pass',this.dir,power)}
  else{this.kick(p,action,this.dir,power);if(r.kind==='goalKick'&&this.ball.owner===null)this.ball.z=R;}
  this.phase='play';this.phaseTime=0;this.restart=null;this.pendingRestart=null;this.cool=.3;this.aiCool=.9;this.replayBuffer.clear();this.recordTime=0;this.replayBuffer.push(snapshot(this));
 }
 presentation(){if(this.phase==='replay'&&this.goal){const s=sampleReplay(this.goal.frames,this.goal.replayTime);if(s)return {...s,phase:'replay',phaseTime:this.phaseTime,goal:this.goal,minutes:this.minutes,active:this.goal.scorer};}return this}
 get minutes(){return Math.min(90,Math.floor(this.time/this.duration*90));}}