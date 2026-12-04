import {runSpeed,movePlayer,clearVelocity,keeperMotion,keeperContact,keeperSkill,goalFrameContact} from './balance.js';
import {offsideFrame,offsideInvolvement,evaluateDuel,applyCard,livePlayers,MatchClock} from './football.js';
import {prepareSetPiece,setpieceShot,FK_TYPES} from './setpieces.js';
import {TacticalAI,DIFFICULTIES,difficultyKey,intelligence,switchRanking,passTarget,cpuDecision,attemptPress} from './tactics.js';
import {bodyProfile,newMotion,markAction,updateMotion} from './animation.js';
import {R,SHOTS,CELEBRATIONS,shotProfile,shotStats,boundary,snapshot,ReplayBuffer,sampleReplay} from './rules.js';
// World coordinates: x runs from left goal to right, y across the pitch, z above grass.
export const W=105,H=68;const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);const norm=(x,y)=>{const d=Math.hypot(x,y)||1;return [x/d,y/d]};const base=[[5,34],[20,10],[18,26],[18,42],[20,58],[39,22],[39,46],[55,34],[65,11],[71,34],[65,57]];
export class Match{constructor(cards=[],duration=240,difficulty='professional'){this.difficulty=difficultyKey(difficulty);this.ai=new TacticalAI(this.difficulty);this.switchHistory=[];this.clock=new MatchClock(duration);this.offside=null;this.advantage=null;this.pendingCards=[];this.decision=null;this.setFlight=null;this.indirect=null;this.referee={x:48,y:23,heading:0};this.duration=duration;this.time=0;this.score=[0,0];this.half=1;this.finished=false;this.pause=0;this.event='Anstoß';this.players=Array.from({length:22},(_,i)=>{const t=+(i>=11),n=i%11,[x,y]=base[n];return {id:i,t,n,x:t?W-x:x,y:t?H-y:y,homeX:t?W-x:x,homeY:t?H-y:y,pace:cards[n]?.stats?.PAC||65,shot:cards[n]?.stats?.SHO||65,pass:cards[n]?.stats?.PAS||65,def:cards[n]?.stats?.DEF||65,number:n+1}});for(const p of this.players){p.body=bodyProfile(p.t===0?cards[p.n]:null,p.id);p.anim=newMotion(p);p.brain=intelligence(p,p.t===0?cards[p.n]:null);p.yellow=0;p.sentOff=false;p.recovery=0;p.slide=null;p.gk=cards[p.n]?.stats?.GK??p.def;clearVelocity(p);p.saveRead=null}this.active=9;this.ball={x:W/2,y:H/2,z:0,vx:0,vy:0,vz:0,owner:9,lock:0};this.players[9].x=W/2-1;this.players[9].y=H/2;this.cool=0;this.aiCool=0;this.dir=[1,0];this.lastTeam=0;this.receive=null;this.slideTime=0;this.random=Math.random;this.phase='play';this.phaseTime=0;this.restart=null;this.replayBuffer=new ReplayBuffer(300);this.recordTime=0;this.goal=null;this.lastShot=null;this.lastTouch=9;this.celebrationChoice=null;this.motion=0;this.kickoffTeam=0;this.throwMotion=null;this.pendingRestart=null;this.keeperHeld=null;this.windup=0;this.replayBuffer.push(snapshot(this));}
 reset(team){this.offside=null;this.advantage=null;this.setFlight=null;this.indirect=null;this.ai.reset();this.switchHistory=[];for(const p of this.players){p.x=p.homeX;p.y=p.homeY;p.anim=newMotion(p);p.slide=null;p.recovery=0;clearVelocity(p);p.saveRead=null}const i=(livePlayers(this).find(p=>p.t===team&&p.n===9)||livePlayers(this).find(p=>p.t===team&&p.n>0)||livePlayers(this).find(p=>p.t===team)).id;this.players[i].x=W/2+(team?1:-1);this.players[i].y=H/2;Object.assign(this.ball,{x:W/2,y:H/2,z:0,vx:0,vy:0,vz:0,owner:i,lock:0});this.active=team===0?i:(livePlayers(this).find(p=>p.t===0&&p.n===9)||livePlayers(this).find(p=>p.t===0&&p.n>0)||livePlayers(this).find(p=>p.t===0)).id;this.pause=1;this.lastTeam=team;this.receive=null;this.slideTime=0;this.ball.spin=0;this.lastTouch=i;this.lastShot=null;this.phase='kickoff';this.phaseTime=0;this.kickoffTeam=team;this.restart=null;this.goal=null;this.replayBuffer.clear();this.recordTime=0;this.cool=0;this.aiCool=.5;this.throwMotion=null;this.pendingRestart=null;this.keeperHeld=null;}
 switch(){const rank=switchRanking(this,this.switchHistory);if(!rank.length)return;this.switchHistory.unshift(this.active);this.switchHistory=this.switchHistory.slice(0,3);this.active=rank[0].id;}

 controlsMode(){return (this.ball.owner===null?this.lastTeam:this.players[this.ball.owner].t)===0?'offense':'defense';}
 kick(p,kind,dir,power=.58,requested=null){
  const b=this.ball;if(b.owner!==p.id||p.sentOff)return;if(this.checkOffside(p))return;if(this.indirect!==null&&p.id!==this.indirect)this.indirect=null;this.captureOffside(p,['goalKick','corner','throw'].includes(this.phase));power=clamp(Number.isFinite(power)?power:.58,0,1);this.lastTouch=p.id;let [dx,dy]=dir;let speed=16,z=.1,spin=0;this.receive=null;this.lastTeam=p.t;
  if(SHOTS.includes(kind)){
   const sign=p.t?-1:1,dist=Math.max(1,p.t?p.x:W-p.x),pressure=this.players.filter(q=>q.t!==p.t&&distance(q,p)<4).length;
   const lateral=clamp(dy*3.23,-3.23,3.23),angle=Math.abs(p.y-H/2)/34,skill=p.shot/100;
   const keeper=livePlayers(this).find(q=>q.t!==p.t&&q.n===0)||this.players[p.t?0:11],advanced=(p.t?keeper.x:W-keeper.x)>4;
   const profile=shotProfile(kind,power,dist,p.shot),cfg=[profile.speed,profile.vz,profile.spin*(lateral>=0?1:-1),({shoot:.8,lob:1.15,power:1.65,low:.85,finesse:.65,header:1.1,volley:1.25})[kind]];
   let spread=cfg[3]*(1.4-skill)*(1+pressure*.45+angle*.6+this.motion*.35+Math.max(0,power-.8)*2);
   if(kind==='lob')spread*=advanced?.65:1.55;
   if(kind==='low'&&dist>23)spread*=1.6;
   if(kind==='finesse'&&dist<8)spread*=1.4;
   if(kind==='power'&&dist>18)spread*=.85;
   const targetY=H/2+lateral+(this.random()*2-1)*spread,flight=dist/cfg[0];
   [dx,dy]=norm(sign*dist,targetY-p.y-cfg[2]*flight*flight*.43);
   speed=cfg[0];z=cfg[1];spin=cfg[2];this.lastShot=shotStats(this,p,kind,power,speed,z);
   this.event={shoot:'Normaler Schuss',lob:'Lupfer',power:'Powershot',low:'Low Driven Shot',finesse:'Finesse Shot',header:'Kopfball',volley:'Volley'}[kind];
  }else if(['pass','through','cross','highThrough'].includes(kind)){
   this.lastShot=null;const high=kind==='cross'||kind==='highThrough',through=kind==='through'||kind==='highThrough',sign=p.t?-1:1;
   const chosen=passTarget(this,p,kind,dir,requested);if(!chosen)return;const {q,tx,ty}=chosen,d=Math.hypot(tx-p.x,ty-p.y);
   [dx,dy]=norm(tx-p.x,ty-p.y);speed=(clamp(d*(high?1.1:1.65),high?12:10,high?25:29)+p.pass*.025)*(.65+.6*power);z=high?clamp(d/speed*4.9,3.8,10):.12;
   this.receive={id:q.id,x:tx,y:ty};if(p.t===0)this.active=q.id;
   this.event={pass:'Pass',through:'Steilpass',cross:'Flanke / hoher Pass',highThrough:'Hoher Steilpass'}[kind];
  }else return;
  const clip=this.phase==='goalKick'?'goalKick':p.n===0&&this.keeperHeld===p.id&&['pass','through','cross','highThrough'].includes(kind)?'keeperThrow':kind;if(clip==='keeperThrow'){b.z=1.5;z=Math.max(z,2.2)}markAction(this,p,clip,b.x,b.y,b.z);this.keeperHeld=null;Object.assign(b,{owner:null,vx:dx*speed,vy:dy*speed,vz:z,spin,lock:.24,z:Math.max(R,b.z)});this.replayBuffer.push(snapshot(this));
 }
 step(dt,input={}){if(this.finished)return;if(this.phase!=='play')this.clock.interruption(this.half,dt);const before=this.players.map(p=>({x:p.x,y:p.y})),phase=this.phase;this.windup=clamp(input.charge||0,0,1);this.simulate(dt,input);if(phase==='play'&&this.phase==='play')updateMotion(this,before,dt);else if(phase==='celebration'&&this.phase==='celebration')updateMotion(this,before,dt);if(this.phase==='play'&&this.recordTime===0)this.replayBuffer.push(snapshot(this));}
 simulate(dt,input={}){if(this.finished)return;if(this.phase!=='play'){this.advancePhase(dt,input);return;}if(this.pause>0){this.pause-=dt;return}this.time+=dt;if(this.throwMotion){this.throwMotion.time+=dt;if(this.throwMotion.time>.55)this.throwMotion=null;}this.cool=Math.max(0,this.cool-dt);this.aiCool=Math.max(0,this.aiCool-dt);if(this.clock.decision(this)){if(this.advantage){this.finishAdvantage(false);return}this.flushCards();if(this.half===2){this.finished=true;this.event='Abpfiff';return}this.half=2;this.clock.nextHalf();this.event='Halbzeit';this.reset(1);return}const b=this.ball,manualSwitch=input.switch||input.action==='switch';if(manualSwitch)this.switch();const p=this.players[this.active];this.updateReferee(dt);for(const q of this.players){q.recovery=Math.max(0,(q.recovery||0)-dt);if(q.slide){this.advanceSlide(q,dt);if(this.phase!=='play')return}}if(this.advantage&&this.checkAdvantage())return;let dx=input.moveX??((input.right?1:0)-(input.left?1:0)),dy=input.moveY??((input.down?1:0)-(input.up?1:0));
 const defense=this.controlsMode()==='defense';this.slideTime=Math.max(0,this.slideTime-dt);
 const action=input.action||(input.shoot?'shoot':input.through?'through':input.pass?'pass':input.tackle?'tackle':null);
 if(input.sprint&&defense&&Math.hypot(dx,dy)<.08){[dx,dy]=norm(b.x-p.x,b.y-p.y);if(distance(p,b)<1.1){dx=0;dy=0}}
 if(!defense&&this.receive?.id===p.id&&b.owner===null&&Math.hypot(dx,dy)<.08){const d=distance(p,this.receive);if(d>.6){[dx,dy]=norm(this.receive.x-p.x,this.receive.y-p.y);dx*=.85;dy*=.85}}
 const magnitude=Math.min(1,Math.hypot(dx,dy));this.motion=magnitude;if(magnitude>.001)this.dir=norm(dx,dy);
 if(!p.recovery&&!p.slide&&!(this.setFlight?.kind==='penalty'&&p.id===this.setFlight.keeper))movePlayer(p,dx,dy,runSpeed(p,input.sprint,b.owner===p.id),dt);else clearVelocity(p);
 // Slide is a discrete action, independent of shot/pass cooldown. A free
 // ball is a legal target; a near miss still produces a full animation.
 if(action==='slide'&&!p.recovery&&!p.slide&&(defense||b.owner===null)&&!this.setFlight?.kind?.includes('penalty')){this.beginSlide(p);this.advanceSlide(p,dt);if(this.phase!=='play')return;}

 if(this.cool===0&&!p.recovery&&!this.setFlight?.kind?.includes('penalty')){
  if(action==='slide'||action==='switch'||manualSwitch){/* already applied once, independently of action cooldown */}
  else if((SHOTS.includes(action)||['pass','through','cross','highThrough'].includes(action))&&b.owner===p.id){this.kick(p,action,this.dir,input.power);this.cool=.28;}else if(SHOTS.includes(action)&&b.owner===null&&b.z>.35&&b.z<2.1&&distance(p,b)<2.1&&b.lock<=0){b.owner=p.id;this.kick(p,b.z>1.1?'header':'volley',this.dir,input.power);this.cool=.35;}
  else if(action==='tackle'&&b.owner!==null&&this.players[b.owner].t!==0){
   const owner=this.players[b.owner];this.challenge(p,owner,action);if(this.phase!=='play')return;this.cool=action==='slide'?.85:.45;
  }else if(input.sprint&&defense&&b.owner!==null&&this.players[b.owner].t===1&&distance(p,this.players[b.owner])<1.05){this.offside=null;b.owner=p.id;this.lastTouch=p.id;this.lastShot=null;this.lastTeam=0;this.receive=null;this.aiCool=.75;this.cool=.4;this.event='Ball gewonnen';markAction(this,p,'duel');}
 }

 if(this.phase!=='play')return;this.ai.update(this,dt);
 for(const q of this.players){if(q.id===this.active||q.sentOff||q.recovery||q.slide||this.setFlight?.keeper===q.id&&this.setFlight.kind==='penalty'||this.setFlight?.wall?.includes(q.id))continue;const target=this.ai.targets[q.id]||{x:q.homeX,y:q.homeY};const d=distance(q,target),[ux,uy]=norm(target.x-q.x,target.y-q.y);
 // Same maximum running speed on every difficulty. Roles determine destinations, not boosts.
 if(q.n===0&&this.lastShot&&this.ball.owner===null&&keeperMotion(this,q,dt)){clearVelocity(q);if(q.saveRead?.dive&&!q.saveRead.animated){q.saveRead.animated=true;markAction(this,q,this.ball.z>.7?'diveHigh':'diveLow',q.x,q.saveRead.dive.target,this.ball.z)}continue}const speed=q.n===0?4.3:runSpeed(q,false,b.owner===q.id,true);movePlayer(q,ux*Math.min(1,d/.8),uy*Math.min(1,d/.8),speed,dt);}

 for(const q of this.players){if(q.sentOff)continue;q.x=clamp(q.x,0,W);q.y=clamp(q.y,0,H)}
 if(b.owner!==null){const o=this.players[b.owner];if(this.checkOffside(o))return;const face=o.id===this.active?Math.atan2(this.dir[0],this.dir[1]):o.anim.heading;const carry=o.n===0&&this.keeperHeld===o.id?.34:.45;b.x=clamp(o.x+Math.sin(face)*carry,R,W-R);b.y=clamp(o.y+Math.cos(face)*carry,R,H-R);b.z=o.n===0&&this.keeperHeld===o.id?1.15:.15;b.vx=0;b.vy=0;b.spin=0;this.lastTeam=o.t;this.lastTouch=o.id;this.receive=null;if(o.t===1&&this.aiCool===0){const choice=cpuDecision(this,o);if(choice){this.kick(o,choice.kind,choice.dir,choice.power,choice.target);this.aiCool=.42+DIFFICULTIES[this.difficulty].decision;}else this.aiCool=DIFFICULTIES[this.difficulty].decision;}
 if(b.owner!==null){const enemy=attemptPress(this,dt);if(enemy&&!enemy.recovery&&!enemy.slide){if(this.checkOffside(enemy))return;if(enemy.t===1&&distance(enemy,o)>1.05&&this.random()<.22)this.beginSlide(enemy);else this.challenge(enemy,o,'tackle');if(this.phase!=='play')return;}}
}else{const prev={x:b.x,y:b.y,z:b.z};if(this.setFlight?.knuckle)b.vy+=Math.sin((this.time-this.setFlight.start)*23)*dt*1.7;if(this.setFlight)this.updateSetFlight(dt,input);b.vy+=(b.spin||0)*dt;b.spin=(b.spin||0)*Math.pow(.82,dt);b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.vz-=9.81*dt;if(b.z<0){b.z=0;b.vz=Math.abs(b.vz)>.7?-b.vz*.35:0;}const friction=Math.pow(b.z>.05?.94:.54,dt);b.vx*=friction;b.vy*=friction;b.lock-=dt;const frame=goalFrameContact(prev,b);if(frame){b.x=prev.x+(b.x-prev.x)*frame.t;b.y=prev.y+(b.y-prev.y)*frame.t;b.z=Math.max(0,prev.z+(b.z-prev.z)*frame.t);b.x=frame.gx+(frame.gx===0?.19:-.19);b.vx*=-.65;if(frame.axis==='y')b.vy+=Math.sign(b.y-34)*2;else b.vz=-Math.abs(b.vz)*.65;this.event=frame.bar;this.lastShot=null;b.lock=.08}const out=frame?null:boundary(prev,b,this.players[this.lastTouch]?.t??this.lastTeam);if(out){if(this.advantage&&out.kind!=='goal'){this.finishAdvantage(false);return;}if(out.kind==='goal'&&this.indirect!==null){this.startRestart({kind:'goalKick',team:1-out.team,x:out.team?5.5:99.5,y:34});return;}if(out.kind==='goal'){Object.assign(b,{x:out.x,y:out.y,z:out.z});this.onGoal(out.team);}else this.startRestart(out);return;}if(b.z<2.35){const closest=livePlayers(this).filter(q=>(b.lock<=0||q.n===0&&this.lastShot&&q.t!==this.lastShot.team)&&!q.recovery&&(!this.setFlight||q.id!==this.setFlight.taker)&&(q.n===0?(this.setFlight?.kind==='penalty'?q.id===this.setFlight.keeper&&this.penaltyCanSave(q)&&distance(q,b)<1.05:!!keeperContact(this,q,b,prev)):b.z<.65&&distance(q,b)<.94*q.body.reach)).sort((a,c)=>distance(a,b)-distance(c,b))[0];if(closest){if(this.checkOffside(closest))return;if(this.indirect!==null&&closest.id!==this.indirect)this.indirect=null;if(this.offside&&closest.t!==this.offside.team&&closest.n!==0&&!this.lastShot)this.offside=null;const wasPenalty=this.setFlight?.kind==='penalty';this.setFlight=null;const wasShot=!!this.lastShot,velocity=Math.hypot(b.vx,b.vy),height=b.z;if(closest.n===0&&wasShot&&!wasPenalty&&velocity>23&&(distance(closest,b)>.42||velocity>33+keeperSkill(closest)*7)){markAction(this,closest,height>.8?'diveHigh':'parry',b.x,b.y,height);b.vx*=-.28;b.vy+=(b.y<34?-1:1)*4.5;b.vz=Math.max(1.2,b.vz*.3);b.lock=.32;this.lastTouch=closest.id;this.lastTeam=closest.t;this.lastShot=null;this.event='Torwart wehrt ab';}else{markAction(this,closest,closest.n===0?(wasShot?(height>.8?'diveHigh':'diveLow'):'catch'):wasShot?'block':'intercept',b.x,b.y,height);if(closest.n===0)this.keeperHeld=closest.id;else this.keeperHeld=null;b.owner=closest.id;this.lastTouch=closest.id;this.lastShot=null;this.lastTeam=closest.t;this.receive=null;if(closest.t===0)this.active=closest.id;}}}}this.recordTime+=dt;if(this.recordTime>=1/30-1e-6){this.recordTime=0;}}

 captureOffside(p,exempt=false){this.offside=offsideFrame(this,p,exempt);if(this.offside?.ids.length)this.offside.frame=snapshot(this)}
 checkOffside(p){if(!offsideInvolvement(this.offside,p))return false;const f=this.offside,out={kind:'indirect',team:1-p.t,x:p.x,y:p.y};this.decision={out,frame:f.frame,line:f.line,attacker:f.positions[p.id].x,ballX:f.ballX,offender:p.id};this.offside=null;this.phase='offsideReplay';this.phaseTime=0;this.event='Abseits';this.ball.owner=null;this.ball.vx=this.ball.vy=this.ball.vz=0;this.clock.interruption(this.half,2);return true}
 beginSlide(p){
  if(p.sentOff||p.recovery||p.slide)return false;const b=this.ball,q=b.owner===null?null:this.players[b.owner],target=q&&q.t!==p.t?q:b,d=distance(p,target),near=d<=3.35&&!(q&&q.t===p.t);
  const [dx,dy]=norm(target.x-p.x,target.y-p.y);const direction=near?[dx,dy]:p.id===this.active?this.dir:[Math.sin(p.anim.heading),Math.cos(p.anim.heading)];
  p.slide={dx:direction[0],dy:direction[1],left:.32,speed:near?Math.min(4.2,2.2+d*.7):0,contact:false,near};p.recovery=.92;clearVelocity(p);
  markAction(this,p,'slide',p.x+direction[0],p.y+direction[1],b.z);this.event='Grätsche';return true
 }
 advanceSlide(p,dt){
  const v=p.slide;if(!v)return;const b=this.ball,move=Math.min(dt,v.left),before={x:p.x,y:p.y};p.x+=v.dx*move*v.speed;p.y+=v.dy*move*v.speed;v.left-=move;v.speed*=Math.exp(-dt*3.8);
  if(!v.contact&&v.near&&!p.sentOff){
   const q=b.owner===null?null:this.players[b.owner];if(q&&q.t!==p.t&&distance(p,q)<=2.48*(p.body?.reach||1)){
    const result=evaluateDuel(this,p,q,'slide');if(result.contact&&(result.won||result.foul)){v.contact=true;if(this.checkOffside(p))return;if(result.foul){q.recovery=.52;markAction(this,q,'fall',p.x,p.y,0);this.foul(p,q,result)}else this.winDuel(p,'slide')}
   }else if(!q&&b.z<.65&&b.lock<=0&&distance(p,b)<=1.05*(p.body?.reach||1)){v.contact=true;if(this.checkOffside(p))return;this.winDuel(p,'slide')}
  }
  if(v.left<=1e-8){p.slide=null;if(!v.contact)this.event='Grätsche verfehlt'}
 }
 winDuel(p,kind){
  this.offside=null;this.indirect=null;this.ball.owner=p.id;this.ball.lock=0;this.lastTouch=p.id;this.lastTeam=p.t;this.lastShot=null;this.receive=null;this.keeperHeld=null;if(p.t===0)this.active=p.id;this.aiCool=.9;this.event=kind==='slide'?'Grätsche gewonnen':'Tackle gewonnen';return true;
 }
 challenge(p,q,kind){
  if(p.sentOff||q.sentOff||p.recovery)return false;if(this.checkOffside(p))return false;
  if(kind==='slide'){if(!this.beginSlide(p))return false;this.advanceSlide(p,.016);return this.ball.owner===p.id}
  const result=evaluateDuel(this,p,q,kind);if(result.contact)markAction(this,p,'tackle',q.x,q.y,this.ball.z);
  if(result.foul){q.recovery=.48;markAction(this,q,'fall',p.x,p.y,0);this.foul(p,q,result);return false}
  if(result.won)return this.winDuel(p,kind);this.event='Tackle verfehlt';return false
 }

 foul(p,q,result){const out={kind:result.penalty?'penalty':'freeKick',team:q.t,x:q.x,y:q.y},card=result.card;this.clock.interruption(this.half,2);
  const ahead=livePlayers(this).some(a=>a.t===q.t&&a.id!==q.id&&a.n!==0&&(q.t?q.x-a.x:a.x-q.x)>3&&distance(a,q)<18);
  if(!this.advantage&&!result.penalty&&card!=='red'&&ahead&&this.ball.owner===q.id){this.advantage={team:q.t,out,offender:p.id,card,time:this.time};this.event='Vorteil';return}
  if(this.advantage){const a=this.advantage;this.advantage=null;if(a.card)this.pendingCards.push({id:a.offender,card:a.card})}this.stopFoul(out,p.id,card);
 }
 stopFoul(out,id,card){this.offside=null;this.setFlight=null;this.ball.owner=null;this.ball.vx=this.ball.vy=this.ball.vz=0;this.flushCards();const actual=this.book(id,card);if(actual){this.decision={out,offender:id,card:actual};this.phase='card';this.phaseTime=0;this.event=actual==='yellow'?'Gelbe Karte':actual==='secondYellow'?'Gelb-Rot':'Rote Karte';this.clock.interruption(this.half,2)}else this.startRestart(out)}
 book(id,card){const p=this.players[id],actual=applyCard(p,card);if(actual&&p.sentOff&&p.n===0){const substitute=livePlayers(this).filter(q=>q.t===p.t&&q.n!==0).sort((a,b)=>b.def-a.def)[0];if(substitute){substitute.originalNumber=substitute.n;substitute.n=0;substitute.homeX=p.t?100:5;substitute.homeY=34;substitute.x=substitute.homeX;substitute.y=34}}if(p.sentOff&&this.active===id){this.active=livePlayers(this).find(q=>q.t===0&&q.n>0)?.id??0}this.ai.reset();return actual}
 flushCards(){for(const c of this.pendingCards)this.book(c.id,c.card);this.pendingCards=[]}
 checkAdvantage(){const a=this.advantage;if(!a)return false;const own=this.ball.owner===null?this.lastTeam:this.players[this.ball.owner].t;if(own!==a.team){this.finishAdvantage(false);return true}if(this.time-a.time>2.2){const p=this.ball.owner===null?this.ball:this.players[this.ball.owner],gain=(p.x-a.out.x)*(a.team?-1:1);this.finishAdvantage(gain>3||!!this.lastShot);return this.phase!=='play'}return false}
 finishAdvantage(success){const a=this.advantage;if(!a)return;this.advantage=null;if(success){if(a.card)this.pendingCards.push({id:a.offender,card:a.card})}else this.stopFoul(a.out,a.offender,a.card)}
 updateReferee(dt){const r=this.referee,b=this.ball,tx=clamp(b.x-6,5,100),ty=clamp(b.y+((b.y<34)?9:-9),5,63),d=Math.hypot(tx-r.x,ty-r.y);if(d>.2){r.heading=Math.atan2(tx-r.x,ty-r.y);const v=Math.min(d,5.5*dt);r.x+=(tx-r.x)/d*v;r.y+=(ty-r.y)/d*v}}
 beginSetPiece(out){this.phase=out.kind;this.phaseTime=0;this.restart=prepareSetPiece(this,out);const r=this.restart;for(const p of this.players){p.anim=newMotion(p);p.recovery=0;p.slide=null;clearVelocity(p);p.saveRead=null}this.active=r.team===0?r.taker:r.kind==='penalty'?r.keeper:(livePlayers(this).find(p=>p.t===0&&p.n!==0)?.id??0);Object.assign(this.ball,{x:r.x,y:r.y,z:R,vx:0,vy:0,vz:0,spin:0,owner:r.taker,lock:0});this.dir=norm((r.team?0:105)-r.x,34-r.y);this.lastTouch=r.taker;this.lastTeam=r.team;this.lastShot=null;this.receive=null;this.cool=0;this.pendingRestart=null;this.event=r.kind==='penalty'?'Elfmeter':r.kind==='indirect'?'Indirekter Freistoß':'Freistoß';this.replayBuffer.clear();this.replayBuffer.push(snapshot(this))}
 advanceSetPiece(dt,input){const r=this.restart,user=r.team===0,p=this.players[r.taker],k=this.players[r.keeper];if(user){const charge=clamp(input.charge||0,0,1);p.x=r.x-(r.team?-1:1)*(.9-.55*charge);r.aim=clamp(r.aim+(input.aimX??0)*dt*1.35,-1,1);r.height=clamp(r.height+(input.aimY??0)*dt*.9,0,1);if(input.setAim!==undefined)r.aim=clamp(input.setAim,-1,1);if(input.setHeight!==undefined)r.height=clamp(input.setHeight,0,1);if(input.contactX!==undefined)r.contactX=clamp(input.contactX,-1,1);if(input.contactY!==undefined)r.contactY=clamp(input.contactY,-1,1);if(input.setType&&(Object.hasOwn(FK_TYPES,input.setType)||r.kind==='penalty'&&['normal','panenka'].includes(input.setType)))r.type=input.setType;
   if(input.taker!==r.taker&&Number.isInteger(input.taker)&&livePlayers(this).some(a=>a.id===input.taker&&a.t===r.team&&a.n!==0)){p.x=p.homeX;p.y=p.homeY;r.taker=input.taker;const next=this.players[r.taker];next.x=r.x-(r.team?-1:1)*.9;next.y=r.y;this.ball.owner=next.id;this.active=next.id}
  }else if(r.kind==='penalty'){r.keeperAim=clamp(r.keeperAim+(input.aimX||0)*dt*1.8,-1,1);if(input.setAim!==undefined)r.keeperAim=clamp(input.setAim,-1,1);if(input.setHeight!==undefined)r.keeperHeight=clamp(input.setHeight,0,1);k.y=34+r.keeperAim*2.7;if(input.action==='dive'||input.action==='tackle'||input.action==='slide'){r.diveTime=this.phaseTime;markAction(this,k,r.keeperHeight>.5?'diveHigh':'diveLow',k.x,k.y+r.keeperAim,1)}}
  else {if(input.action==='switch')this.switch();if(input.action==='jump'||input.action==='tackle')r.wallJump=this.phaseTime;const a=this.players[this.active];if(a.t===0&&!r.wall.includes(a.id)){a.x=clamp(a.x+(input.moveX||0)*dt*5,1,104);a.y=clamp(a.y+(input.moveY||0)*dt*5,1,67);if(distance(a,r)<9.15){const [x,y]=norm(a.x-r.x,a.y-r.y);a.x=r.x+x*9.15;a.y=r.y+y*9.15}}}
  const action=input.action,shoot=SHOTS.includes(action)||action==='setShoot';if(user&&action&&(['pass','through','cross','highThrough'].includes(action)||shoot))this.pendingRestart={action,power:input.power,at:this.phaseTime};
  if(this.phaseTime<.35)return;if(user&&!this.pendingRestart&&!input.skip)return;if(!user&&this.phaseTime<2.1)return;
  const shot=this.pendingRestart||{action:'setShoot',power:.65,at:this.phaseTime};if(!user){r.aim=r.cpuAim;r.height=r.cpuHeight;r.type=r.kind==='penalty'?'normal':Object.keys(FK_TYPES)[Math.floor(this.random()*6)%6]}
  if(r.kind==='indirect'||r.kind==='freeKick'&&['pass','through','cross','highThrough'].includes(shot.action)||!user&&r.kind==='freeKick'&&r.distance>37){const taker=this.players[r.taker];this.kick(taker,shot.action==='setShoot'?'pass':SHOTS.includes(shot.action)?'pass':shot.action,this.dir,shot.power);if(r.kind==='indirect')this.indirect=taker.id;this.phase='play';this.phaseTime=0;this.restart=null;this.pendingRestart=null;return}
  if(r.kind==='penalty'&&shot.action==='lob')r.type='panenka';this.releaseSetPiece(r,Number.isFinite(shot.power)?shot.power:.65,shot.at);
 }
 releaseSetPiece(r,power,at){const p=this.players[r.taker],b=this.ball,shot=setpieceShot(p,r,power,at,this.random);p.x=r.x-(r.team?-1:1)*.35;p.y=r.y;this.captureOffside(p,r.kind==='penalty');markAction(this,p,shot.kind,r.x,r.y,R);Object.assign(b,{owner:null,x:r.x,y:r.y,z:R,vx:shot.vx,vy:shot.vy,vz:shot.vz,spin:shot.spin,lock:.12});this.lastShot=shotStats(this,p,shot.kind,power,Math.hypot(shot.vx,shot.vy),shot.vz);this.lastTouch=p.id;this.lastTeam=p.t;this.setFlight={...r,start:this.time,knuckle:shot.knuckle,keeperAim:r.team===0?this.random()*2-1:r.keeperAim,keeperHeight:r.team===0?this.random():r.keeperHeight,diveTime:r.team===0?at-.15:r.diveTime,releaseAt:at};this.phase='play';this.phaseTime=0;this.restart=null;this.pendingRestart=null;this.aiCool=1;this.event=r.kind==='penalty'?'Elfmeter ausgeführt':'Freistoß ausgeführt';this.replayBuffer.push(snapshot(this))}
 updateSetFlight(dt,input){const f=this.setFlight,k=this.players[f.keeper];if(f.kind==='penalty'){const age=this.time-f.start;if(f.team===1&&(input.action==='dive'||input.action==='tackle')){f.diveTime=f.releaseAt+age;f.keeperAim=clamp(input.setAim??f.keeperAim,-1,1);f.keeperHeight=clamp(input.setHeight??f.keeperHeight,0,1)}k.x=f.team? .25:104.75;const target=34+f.keeperAim*3.1;if(f.diveTime!==null){k.y+=clamp(target-k.y,-7.2*dt,7.2*dt);if(!k.anim.action)markAction(this,k,f.keeperHeight>.5?'diveHigh':'diveLow',k.x,target,f.keeperHeight*2)}else k.y=34+f.keeperAim*2.3;if(age>2.8)this.setFlight=null}
  else if(f.wall?.length&&this.ball.z<2.5){for(const id of f.wall){const p=this.players[id],jump=f.wallJump!==undefined&&f.releaseAt-f.wallJump<.6||f.team===0&&this.time-f.start<.65;if(distance(p,this.ball)<.55&&this.ball.z<(jump?2.45:1.8)){this.ball.vx*=-.2;this.ball.vy+=2;this.ball.vz*=.2;this.lastTouch=id;this.lastShot=null;markAction(this,p,'block');this.event='Mauer blockt';this.setFlight=null;break}}if(this.setFlight&&this.time-f.start>3)this.setFlight=null}
 }
 penaltyCanSave(q){const f=this.setFlight;if(!f||f.kind!=='penalty')return true;const age=this.time-f.start,timing=f.diveTime===null?0:Math.max(0,1-Math.abs(f.diveTime-f.releaseAt-.12)/.65),height=this.ball.z;return (Math.abs(q.y-this.ball.y)<.42+timing*.65)&& (height<.65||f.keeperHeight>.35&&timing>.15)&&age<2.5}

 onGoal(team){
  if(this.advantage){if(this.advantage.team!==team){this.finishAdvantage(false);return}this.finishAdvantage(true)}this.flushCards();this.offside=null;this.setFlight=null;this.indirect=null;this.clock.interruption(this.half,3);this.score[team]++;const b=this.ball,scorer=this.players[this.lastTouch]||this.players[team*11+9],shot=this.lastShot&&this.lastShot.id===scorer.id?this.lastShot:null;
  this.replayBuffer.push(snapshot(this));const history=this.replayBuffer.take(),start=Math.min(this.time-4,(shot?.time??this.time)-2);const frames=history.filter(f=>f.time>=Math.max(this.time-8,start));
  this.goal={team,scorer:scorer.id,minute:this.minutes,shot,frames,celebration:this.celebrationChoice??((this.score[0]+this.score[1]-1)%CELEBRATIONS.length),replayTime:frames[0]?.time??this.time};
  this.phase='celebration';this.phaseTime=0;this.event='TOR!';b.owner=null;b.vx=b.vy=b.vz=b.spin=0;this.restart=null;
 }
 startRestart(out){
  this.flushCards();this.offside=null;this.setFlight=null;this.indirect=null;this.ai.reset();if(['freeKick','penalty','indirect'].includes(out.kind)){this.beginSetPiece(out);return;}this.switchHistory=[];this.phase=out.kind;this.phaseTime=0;this.pendingRestart=null;this.throwMotion=null;this.keeperHeld=null;this.lastShot=null;this.receive=null;this.cool=0;this.aiCool=0;
  const team=out.team,own=team?W:0,attack=team?-1:1;
  for(const p of this.players){p.x=p.homeX;p.y=p.homeY;p.anim=newMotion(p);p.slide=null;p.recovery=0;clearVelocity(p);p.saveRead=null}
  const taker=out.kind==='goalKick'?(livePlayers(this).find(p=>p.t===team&&p.n===0)||livePlayers(this).find(p=>p.t===team)):livePlayers(this).filter(p=>p.t===team&&p.n!==0).sort((a,b)=>Math.hypot(a.x-out.x,a.y-out.y)-Math.hypot(b.x-out.x,b.y-out.y))[0];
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
  if(this.phase==='card'||this.phase==='offsideReplay'){if(input.skip||this.phaseTime>=2.4){const out=this.decision.out;this.decision=null;this.startRestart(out)}return}
  if(['freeKick','penalty','indirect'].includes(this.phase)){this.advanceSetPiece(dt,input);return}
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
  if(r.kind==='throw'){this.offside=null;markAction(this,p,'throw');this.throwMotion={id:p.id,time:0};const mates=this.players.filter(q=>q.t===r.team&&q.id!==p.id&&q.n!==0).map(q=>({q,d:distance(q,p),align:norm(q.x-p.x,q.y-p.y)})).filter(a=>a.d<32).sort((a,b)=>(b.align[0]*this.dir[0]+b.align[1]*this.dir[1])*10-b.d*.13-((a.align[0]*this.dir[0]+a.align[1]*this.dir[1])*10-a.d*.13));const q=mates[0]?.q;if(q){const [x,y]=norm(q.x-p.x,q.y-p.y),speed=clamp(distance(q,p)*(.75+.6*power),5,17);Object.assign(this.ball,{owner:null,vx:x*speed,vy:y*speed,vz:1.4+power*2.7,z:1.9,lock:.35});this.receive={id:q.id,x:q.x,y:q.y};if(user)this.active=q.id}else this.kick(p,'pass',this.dir,power)}
  else{this.kick(p,action,this.dir,power);if(r.kind==='goalKick'&&this.ball.owner===null)this.ball.z=R;}
  this.phase='play';this.phaseTime=0;this.restart=null;this.pendingRestart=null;this.cool=.3;this.aiCool=.9;this.replayBuffer.clear();this.recordTime=0;this.replayBuffer.push(snapshot(this));
 }
 presentation(){if(this.phase==='offsideReplay'&&this.decision?.frame)return {...this.decision.frame,phase:'offsideReplay',phaseTime:this.phaseTime,decision:this.decision,referee:this.referee};if(this.phase==='replay'&&this.goal){const s=sampleReplay(this.goal.frames,this.goal.replayTime);if(s)return {...s,phase:'replay',phaseTime:this.phaseTime,goal:this.goal,minutes:this.minutes,active:this.goal.scorer};}return this}
 get minutes(){return this.clock.minute(this)}get clockLabel(){return this.clock.label(this)}}