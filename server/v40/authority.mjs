// Online-only adaptation of the immutable V39 engine. Never served to offline clients.
// All patch anchors are checked, so an incompatible future engine fails closed.
import {repairMatchStart} from '../match-start-fix.mjs';
import {validateInput} from './match-registry.mjs';
import {patchV41Engine} from '../v41/gameplay.mjs';
const BLOCK='/* LEGACY 27 — self-contained WebGL';
function replace(s,from,to,count=1){
  if(s.split(from).length!==count+1)throw Error('V40 engine anchor mismatch: '+from.slice(0,100));
  return s.split(from).join(to);
}
export function onlineEngineSource(verifiedOriginal,version='46.5.2'){
  const html=repairMatchStart(verifiedOriginal),start=html.indexOf(BLOCK),end=html.indexOf('</script>',start);
  if(start<0||end<=start)throw Error('Missing V39 engine');
  let s=html.slice(start,end);
  const patches=[
    ["this.callbacks=callbacks||{};try{","this.callbacks=callbacks||{};this.controlledTeam=0;this.controllers=[0,1].map(side=>({active:side*11+9,keys:{},stick:{x:0,z:0},sprint:false,secondDefender:false,inputBuffer:null,shotAimZ:null,shotCharging:0}));for(const key of ['active','keys','stick','sprint','secondDefender','inputBuffer','shotAimZ','shotCharging'])Object.defineProperty(this,key,{get:()=>this.controllers[this.controlledTeam][key],set:v=>{this.controllers[this.controlledTeam][key]=v;}});try{"],
    ["this.formSpots=formationSpots[opts.formation]||spots;","this.formSpots=formationSpots[opts.formation]||spots;this.awayFormSpots=formationSpots[opts.awayFormation]||this.formSpots;"],
    ["let x=this.formSpots[i][0]*FX*(team===0?1:-1),z=this.formSpots[i][1]*FZ*(team===0?1:-1);","let f=team===0?this.formSpots:this.awayFormSpots;let x=f[i][0]*FX*(team===0?1:-1),z=f[i][1]*FZ*(team===0?1:-1);"],
    ["this.active=team===0?idx:this.closestHomeToBall();","for(let side=0;side<2;side++)this.controllers[side].active=team===side?idx:this.closestHomeToBall(side);"],
    ["if(team===0)this.active=index;\n  else this.active=this.closestHomeToBall();","for(let side=0;side<2;side++)this.controllers[side].active=side===team?index:this.closestHomeToBall(side);"],
    ["p.penaltyAim=team===1?rand(-.95,.95):restart.aimZ;","p.penaltyAim=restart.aimZ;"],
    ["const stickLength=team===0?Math.hypot(this.stick.x,this.stick.z):0;","const stickLength=Math.hypot(this.controllers[team].stick.x,this.controllers[team].stick.z);"],
    ["if(team===0&&this.opts.autoSwitch!==false)this.active=targetIndex;","if(this.opts.onlineAutoSwitch?.[team]!==false)this.controllers[team].active=targetIndex;"],
    ["if(r.team===0&&(r.type==='freekick'||r.type==='penalty')&&r.elapsed>.4){","if((r.type==='freekick'||r.type==='penalty')&&r.elapsed>.4){"],
    ["if(r.team===1&&r.elapsed>(r.type==='freekick'||r.type==='penalty'?2.5:1.45)){\n   const shoot=(r.type==='penalty'||(r.type==='freekick'&&Math.abs(r.x)>FIELD_X-34&&Math.random()<.77));\n   if(shoot&&r.type==='freekick')r.aimZ=Math.random()<.5?-.74:.74;\n   this.takeRestart(false,.60+.12*Math.random(),shoot);\n  }else if(r.team===0&&r.type!=='freekick'&&r.type!=='penalty'&&r.elapsed>5.2)this.takeRestart();","if(r.type!=='freekick'&&r.type!=='penalty'&&r.elapsed>5.2)this.takeRestart();"],
    ["closestHomeToBall(){let best=1e9,at=0;for(let i=0;i<11;i++){","closestHomeToBall(side=this.controlledTeam){let best=1e9,at=side*11;for(let i=side*11;i<(side+1)*11;i++){"],
    ["this.players.slice(0,11).map((p,i)=>({i,d:Math.hypot(p.x-b.x,p.z-b.z)}))","this.players.slice(this.controlledTeam*11,(this.controlledTeam+1)*11).map((p,i)=>({i:i+this.controlledTeam*11,d:Math.hypot(p.x-b.x,p.z-b.z)}))"],
    ["item.i!==0 && item.i!==this.active","item.i%11!==0 && item.i!==this.active"],
    ["this.restart.team===0&&['pass','through','shoot'].includes(act)","this.restart.team===this.controlledTeam&&['pass','through','shoot'].includes(act)"],
    ["this.restart.team===1&&act==='switch'","this.restart.team!==this.controlledTeam&&act==='switch'"],
    ["if(team!==0){if(team===-1&&","if(team!==this.controlledTeam){if(team===-1&&"],
    ["if(p.team===0&&this.players[this.active]===p&&Math.hypot(this.stick.x,this.stick.z)>.35)","if(p.team===this.controlledTeam&&this.players[this.active]===p&&Math.hypot(this.stick.x,this.stick.z)>.35)"],
    ["const hasAim=p.team===0&&magnitude>.21;","const hasAim=p.team===this.controlledTeam&&magnitude>.21;"],
    ["if(p.team===0&&this.opts.autoSwitch!==false)this.active=t.index;","if(this.opts.onlineAutoSwitch?.[p.team]!==false)this.controllers[p.team].active=this.players.indexOf(t);"],
    ["const rawStick=p.team===0?(Number(this.stick.z)||0):0;","const rawStick=Number(this.controllers[p.team].stick.z)||0;"],
    ["this.restart?.team===0&&['penalty','freekick'].includes(this.restart.type)","this.restart?.team===p.team&&['penalty','freekick'].includes(this.restart.type)"],
    ["p.team===0&&Number.isFinite(this.shotAimZ)?this.shotAimZ:rawStick","Number.isFinite(this.controllers[p.team].shotAimZ)?this.controllers[p.team].shotAimZ:rawStick"],
    ["this.releaseShot(ps.owner,ps.power,ps.variant);","this.withTeam(shooter.team,()=>this.releaseShot(ps.owner,ps.power,ps.variant));"],
    ["if(this.restart){this.tickRestart(dt);return;}","if(this.restart){this.withTeam(this.restart.team,()=>this.tickRestart(dt));return;}"],
    ["this.seconds+=dt;\n const halfEnd=this.half*this.halfSeconds;if(!this.goalFlow&&this.seconds>=halfEnd){if(this.half===1){this.onHalf=true;this.paused=true;this.callbacks.onHalf?.(this.score);}else this.endGame();return;}","if(!this.onlineShootout){this.seconds+=dt;const halfEnd=this.onlineEndAt??this.half*this.halfSeconds;if(!this.goalFlow&&this.seconds>=halfEnd){if(this.half===1){this.onHalf=true;this.paused=true;this.callbacks.onHalf?.(this.score);}else this.endGame();return;}}"],
    ["this.updateUser(dt);this.updateAI(dt);","this.withTeam(0,()=>this.updateUser(dt));this.withTeam(1,()=>this.updateUser(dt));this.updateAI(dt);"],
    ["if(this.inputBuffer){this.inputBuffer.ttl-=dt;if(this.inputBuffer.ttl<=0)this.inputBuffer=null;else if(this.ball.owner!==null&&this.players[this.ball.owner].team===0){const queued=this.inputBuffer;this.inputBuffer=null;this.action(queued.act,queued.power,queued.swipe);}}","for(let side=0;side<2;side++)this.withTeam(side,()=>{if(this.inputBuffer){this.inputBuffer.ttl-=dt;if(this.inputBuffer.ttl<=0)this.inputBuffer=null;else if(this.ball.owner!==null&&this.players[this.ball.owner].team===side){const queued=this.inputBuffer;this.inputBuffer=null;this.action(queued.act,queued.power,queued.swipe);}}});"],
    ["if(p.team===0&&p.index===selected)continue;","if(this.controllers[p.team].active===this.players.indexOf(p))continue;",2],
    ["if(p.team===1){p.aiTimer-=dt;","if(false){p.aiTimer-=dt;"],
    ["!(q.team===0&&q.index===selected)","this.controllers[q.team].active!==this.players.indexOf(q)"],
    ["const maxPressers=p.team===0&&this.secondDefender?2:1;","const maxPressers=this.controllers[p.team].secondDefender?2:1;"],
    ["if(p.team===0&&this.opts.autoSwitch!==false)this.active=index;","if(this.opts.onlineAutoSwitch?.[p.team]!==false)this.controllers[p.team].active=index;"],
    ["if(keeper.team===0)this.active=outfield.index;","this.controllers[keeper.team].active=this.players.indexOf(outfield);"],
    [" start(){if(this.running)return;"," onlinePenaltySpot(side){return (side===0?1:-1)*(FIELD_X-11);}\n withTeam(side,fn){const old=this.controlledTeam;this.controlledTeam=side;try{return fn();}finally{this.controlledTeam=old;}}\n start(){if(this.running)return;"]
  ];
  for(const [a,b,n] of patches)s=replace(s,a,b,n);
  return patchV41Engine(s,version);
}
export function compileOnlineEngine(verifiedOriginal,version='46.5.2'){
  const window={devicePixelRatio:1};
  const ctx={};const document={getElementById:()=>({width:200,height:100,getContext:()=>ctx})};
  const canvas={clientWidth:960,clientHeight:540,width:960,height:540,getContext:k=>k==='2d'?ctx:null};
  // This executes trusted, hash-verified repository code only, never input from users.
  new Function('window','document','GameData','performance','requestAnimationFrame','console',onlineEngineSource(verifiedOriginal,version))(window,document,{players:[]},{now:()=>0},()=>{}, {warn(){},log(){},error(){}});
  return (opts,callbacks={})=>{
    if(!Array.isArray(opts.home)||opts.home.length!==11||!Array.isArray(opts.away)||opts.away.length!==11)throw Error('Two complete server-validated squads required');
    const game=new window.LegacyMatch(canvas,opts,callbacks);
    if(game.players.length!==22||game.controllers.length!==2)throw Error('Invalid original engine state');
    return game;
  };
}
export const visualPlayerKeys=['x','z','vx','vz','face','anim','stamina','card','diveTimer','diveDirection','diveTotal','diveHeight','slide','standTackle','stumbleTimer','skill','skillOffsetX','skillOffsetZ','wallJump','keeperThreat','v41Pose','v465JumpY','skillCooldown'];
function copy(o,keys){
 const selected={};
 for(const key of keys)if(o[key]!==undefined)selected[key]=o[key];
 return selected;
}
import {observeMatch} from '../v46/stats.mjs';
export class AuthorityMatch{
  constructor(make,opts){
    this.events=[];this.eventId=0;this.skipVotes=new Set();this.result=null;this.sequence=0;this.phase='regulation';this.shootout=null;this.decisive=opts.decisive===true;
    this.game=make(opts,{
      onGoal:(team,score,scorer,metres)=>{if(this.shootout)this.shootout.scored=team===this.shootout.turn;else this.event('goal',{team,score,scorer,metres});},
      onGoalCelebration:team=>this.event('celebration',{team}),
      onGoalReplay:()=>this.event('replay',{}),
      onGoalEnd:()=>{this.skipVotes.clear();this.event('goalEnd',{});},
      onKick:action=>this.event('kick',{action}),
      onRestart:(type,team)=>this.event('restart',{type,team}),
      onFoul:data=>this.event('foul',{data}),
      onHalf:()=>this.event('halftime',{}),
      onEnd:r=>{this.result={score:[...r.score]};this.event('end',this.result);}
    });
    this.seasonObserver=observeMatch(this.game,opts);this.halfDeadline=null;this.halfReady=new Set();this.halfNow=0;this.halfDurationMs=opts.mode==='rivals'?10000:30000;
    const g=this.game,normalEnd=g.endGame.bind(g);g.endGame=()=>this.finishPeriod(normalEnd);
  }
  finishPeriod(normalEnd){
    const g=this.game,draw=g.score[0]===g.score[1];
    if(!this.decisive||this.phase==='extra-second'&&!draw||this.phase==='regulation'&&!draw)return normalEnd();
    if(this.phase==='regulation'){
      this.phase='extra-first';g.seconds=g.halfSeconds*2;g.half=3;g.onlineEndAt=g.halfSeconds*7/3;g.startKickoff(0);this.event('extraTime',{});return;
    }
    if(this.phase==='extra-first'){
      this.phase='extra-second';g.seconds=g.halfSeconds*7/3;g.half=4;g.onlineEndAt=g.halfSeconds*8/3;g.startKickoff(1);return;
    }
    if(this.phase==='extra-second'&&draw){
      this.regulationPresentation=this.matchPresentation();
      this.phase='shootout';g.onlineShootout=true;
      g.__v46PenaltyShootout=true;this.shootout={score:[0,0],attempts:[0,0],turn:0,regularScore:[...g.score],scored:false,flight:0,shot:false};
      this.nextPenalty();return;
    }
    return normalEnd();
  }
  nextPenalty(){
    const g=this.game,s=this.shootout;
    g.goalFlow=null;g.celebrationTimer=0;g.goalNetTarget=null;g.replayData=null;g.replayHistory=[];
    g.score=[...s.regularScore];g.paused=false;g.restart=null;g.pendingShot=null;
    s.scored=false;s.flight=0;s.shot=false;
    // Original V39 penalty spot, derived inside the original engine coordinate system.
    g.beginRestart('penalty',s.turn,g.onlinePenaltySpot(s.turn),0);
    this.event('penaltyTurn',{turn:s.turn,score:[...s.score],attempts:[...s.attempts]});
  }
  finishPenalty(){
    const g=this.game,s=this.shootout,i=s.turn;
    s.attempts[i]++;if(s.scored)s.score[i]++;
    g.score=[...s.regularScore];
    this.event('penaltyResult',{turn:i,scored:s.scored,score:[...s.score],attempts:[...s.attempts]});
    const [a,b]=s.attempts,[x,y]=s.score;
    const early=x>y+Math.max(0,5-b)||y>x+Math.max(0,5-a);
    const sudden=a>=5&&a===b&&x!==y;
    if(early&&(a<=5&&b<=5)||sudden){
      g.ended=true;g.paused=true;g.goalFlow=null;
      this.result={score:[...s.regularScore],shootout:[...s.score]};
      this.event('end',this.result);return;
    }
    s.turn=1-i;this.nextPenalty();
  }
  event(kind,data){this.events.push({id:++this.eventId,kind,...data});if(this.events.length>16)this.events.shift();}
  input(side,message){
    if(side!==0&&side!==1)throw Error('Invalid side');
    if(this.game.ended||this.result||this.game.onHalf)return false;
    const m=validateInput(message),g=this.game;
    if(m.type==='move'||m.type==='controls'){
      const c=g.controllers[side];c.stick={x:m.x,z:m.z};c.sprint=m.sprint;c.secondDefender=m.second;
      if(m.type==='controls'){c.keys={ArrowLeft:!!(m.keys&1),ArrowRight:!!(m.keys&2),ArrowUp:!!(m.keys&4),ArrowDown:!!(m.keys&8)};c.shotCharging=m.charge;}else{c.keys={};c.shotCharging=0;}if(g.v47Enabled)c.v47Stick=m.secondary||{x:0,z:0,active:false};
    }else if(!g.paused)g.withTeam(side,()=>g.action(m.action,m.power,m.swipe));
    return true;
  }
  skipReplay(side){if(side!==0&&side!==1)return false;if(this.game.goalFlow?.phase!=='replay')return false;this.skipVotes.add(side);if(this.skipVotes.size===2){this.game.skipGoalReplay();this.skipVotes.clear();}return true;}
  readyHalf(side){if(!this.game.onHalf||this.result||(side!==0&&side!==1))return false;this.halfReady.add(side);return true;}
  initHalf(now){if(this.halfDeadline!==null)return;this.halfDeadline=now+this.halfDurationMs;this.halfReady.clear();for(const c of this.game.controllers){c.stick={x:0,z:0};c.keys={};c.sprint=false;c.secondDefender=false;c.inputBuffer=null;c.shotCharging=0;c.shotAimZ=null;c.v47Stick={x:0,z:0,active:false};}}
  tick(now=Date.now()){
    const g=this.game;if(g.ended)return;this.halfNow=now;
    if(g.onHalf){
      this.initHalf(now);
      if(this.halfReady.size===2||now>=this.halfDeadline){g.continueHalf();this.halfDeadline=null;this.halfReady.clear();}
      return;
    }
    if(g.restart?.elapsed>15&&['freekick','penalty'].includes(g.restart.type))g.withTeam(g.restart.team,()=>g.takeRestart(false,.6,true));
    if(!g.paused)g.v439WallStep();if(g.onHalf)this.initHalf(now);
    if(this.shootout&&!this.result){const s=this.shootout;if(!s.shot&&!g.restart)s.shot=true;if(s.shot){s.flight+=1/60;if(s.scored||g.goalFlow||g.restart||g.ball.owner!==null||s.flight>=4)this.finishPenalty();}}
    if(!g.players.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z))||!Number.isFinite(g.ball.x)||!Number.isFinite(g.ball.z))throw Error('Non-finite authoritative state');
  }
  matchPresentation(){if(this.regulationPresentation)return this.regulationPresentation;const g=this.game,q=v=>Math.round((Number(v)||0)*100)/100;
    const highlights=g.highlights.filter(h=>h.frames?.length>2).slice(-14).map(h=>{const frames=Array.from({length:Math.min(24,h.frames.length)},(_,i)=>{const f=h.frames[Math.round(i*(h.frames.length-1)/(Math.min(24,h.frames.length)-1))];return {b:[q(f.ball.x),q(f.ball.y),q(f.ball.z),q(f.ball.spin)],c:[q(f.cameraX),q(f.cameraZ)],p:f.players.map(p=>[q(p.x),q(p.z),q(p.face),q(p.anim),q(p.vx),q(p.vz),q(p.diveTimer),q(p.diveDirection),p.diveHeight==='high'?1:0,q(p.v465JumpY)])};});return {...copy(h,['kind','team','scorer','scorerName','minute','metres','speedKmh','simChance','variant','duration','limbs']),frames};});
    return {facts:structuredClone(g.v465MatchStats),metrics:g.playerMetrics.map(m=>({...m})),base:structuredClone(copy(g,['shots','passes','successfulPasses','possession','fouls','saves','distanceCovered'])),highlights};}
  snapshot(){
    const g=this.game;
    // Compact presentation cue on the existing snapshot, only after an authoritative contact.
    const ball=g.ball;
    const technique=ball.owner===null?(ball.shotPhysics?.v47Technique||ball.shotPhysics?.variant||ball.v41Flight?.kind||(ball.passTravel?.through?'through':null)):null;
    const appearance=technique?{technique}:((ball.owner===0||ball.owner===11)&&g.keeperHold>0)?{held:true}:{};
    return {seq:++this.sequence,movementChem:g.teamChem,time:g.seconds,maxTime:g.halfSeconds*2,score:this.shootout?[...this.shootout.regularScore]:[...g.score],phase:this.phase,shootout:this.shootout?{score:[...this.shootout.score],attempts:[...this.shootout.attempts],turn:this.shootout.turn}:null,half:g.half,onHalf:g.onHalf,halfStatus:g.onHalf?{remainingMs:Math.max(0,(this.halfDeadline??this.halfNow+this.halfDurationMs)-this.halfNow),ready:[0,1].map(i=>this.halfReady.has(i))}:null,paused:g.paused,active:g.controllers.map(c=>c.active),stadium:g.v440Packet(),addedTime:g.v439ClockPacket(),drama:g.v439DramaPacket(),offside:g.v438ReplayPacket(),ball:{...copy(g.v438VisualBall(),['x','y','z','vx','vy','vz','spin','owner','from','v41Flight','v41Loose','v41Rotation']),...appearance,lock:ball.lock||0,saveBlockedBy:Number.isInteger(ball.saveBlockedBy)?ball.saveBlockedBy:null},players:g.players.map((p,i)=>copy(g.v438VisualPlayer(i),visualPlayerKeys)),restart:g.restart?copy(g.restart,['type','team','index','x','z','elapsed','aimZ','aimY','keeperChoice','contactX','contactY','v47TimingLocked','v47TimingRadius','cornerAimH','cornerAimV','indirect']):null,goalFlow:g.goalFlow?copy(g.goalFlow,['phase','team','scorer','metres','elapsed','duration','minute','id','x','z']):null,celebrationTimer:g.celebrationTimer,lastGoalScorer:g.lastGoalScorer,lastGoalTeam:g.lastGoalTeam,goalStyle:g.goalStyle,cameraX:g.cameraX,cameraZ:g.cameraZ,replayTeam:g.replayData?.team??null,replay:g.replayData?copy(g.replayData,['team','scorer','metres','speedKmh','simChance','variant','duration']):null,stats:copy(g,['shots','passes','successfulPasses','possession','fouls','saves','distanceCovered']),matchFacts:g.onHalf||g.ended?g.v465MatchStats:undefined,matchPlayerMetrics:g.onHalf||g.ended?g.playerMetrics:undefined,setpieceFlightCam:g.setpieceFlightCam?copy(g.setpieceFlightCam,['type','team','x','z','aimZ','remaining']):null,penaltyFlight:g.v47Enabled&&g.penaltyFlight?copy(g.penaltyFlight,['defender','remaining']):null,goalNetTarget:g.goalNetTarget,finesseTrail:g.finesseTrail,events:this.events.map(e=>({...e}))};
  }
}
