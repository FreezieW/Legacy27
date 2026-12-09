// V40.1 network replica. No renderer, gameplay or pointer/keyboard implementation is duplicated.
// The original MatchGame instance is the view and original offline handlers call its normal interface.
(function(global){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const swapIndex=(i,side)=>side&&Number.isInteger(i)&&i>=0&&i<22?(i+11)%22:i;
const swapTeam=(i,side)=>side&&(i===0||i===1)?1-i:i;
const swapPair=(a,side)=>side?[a[1],a[0]]:[...a];
function spatial(obj,side){
 if(!obj)return obj;
 const o={...obj};if(!side)return o;
 for(const k of ['x','z','vx','vz','dx','dz','aimZ','keeperChoice','skillOffsetX','skillOffsetZ','diveDirection'])if(Number.isFinite(o[k]))o[k]=-o[k];
 if(Number.isFinite(o.face))o.face+=Math.PI;
 for(const k of ['index','owner','from','scorer','target','saveBlockedBy'])if(Number.isInteger(o[k]))o[k]=swapIndex(o[k],side);
 if(Number.isInteger(o.team))o.team=swapTeam(o.team,side);
 if(o.slide)o.slide=spatial(o.slide,side);
 if(o.standTackle)o.standTackle=spatial(o.standTackle,side);
 if(o.v41Flight){o.v41Flight=spatial(o.v41Flight,side);o.v41Flight.offside=o.v41Flight.offside.map(i=>swapIndex(i,side));}
 if(o.v41Loose)o.v41Loose=spatial(o.v41Loose,side);
 return o;
}
function unpack(s){
 if(!s?.playerColumns)return s;
 const players=Array.from({length:22},()=>({}));
 for(const [key,[mask,values]] of Object.entries(s.playerColumns)){
  let n=0;
  for(let i=0;i<22;i++)if(mask&(1<<i))players[i][key]=values.length===1?values[0]:values[n++];
 }
 s.players=players;delete s.playerColumns;return s;
}
function project(s,side){
 const players=Array.from({length:22},(_,i)=>spatial(s.players[swapIndex(i,side)],side));
 return {...s,players,ball:spatial(s.ball,side),score:swapPair(s.score,side),active:swapIndex(s.active[side],side),halfStatus:s.halfStatus?{...s.halfStatus,ready:swapPair(s.halfStatus.ready,side)}:null,
  stadium:s.stadium?{intro:s.stadium.intro,reaction:spatial(s.stadium.reaction,side)}:null,drama:s.drama?spatial(s.drama,side):null,offside:s.offside?{...spatial(s.offside,side),lineX:side?-s.offside.lineX:s.offside.lineX,attackerX:side?-s.offside.attackerX:s.offside.attackerX,centerZ:side?-s.offside.centerZ:s.offside.centerZ}:null,
  restart:spatial(s.restart,side),penaltyFlight:s.penaltyFlight?{...s.penaltyFlight,defender:swapTeam(s.penaltyFlight.defender,side)}:null,goalFlow:spatial(s.goalFlow,side),lastGoalScorer:swapIndex(s.lastGoalScorer,side),lastGoalTeam:swapTeam(s.lastGoalTeam,side),
  cameraX:side?-s.cameraX:s.cameraX,cameraZ:side?-s.cameraZ:s.cameraZ,
  replay:s.replay?spatial(s.replay,side):null,goalNetTarget:spatial(s.goalNetTarget,side),setpieceFlightCam:spatial(s.setpieceFlightCam,side),
  finesseTrail:(s.finesseTrail||[]).map(x=>spatial(x,side)),
  shootout:s.shootout?{...s.shootout,score:swapPair(s.shootout.score,side),attempts:swapPair(s.shootout.attempts,side),turn:swapTeam(s.shootout.turn,side)}:null};
}
function controls(game,side){
 const k=game.keys||{};let left=!!(k.ArrowLeft||k.KeyA),right=!!(k.ArrowRight||k.KeyD),up=!!(k.ArrowUp||k.KeyW),down=!!(k.ArrowDown||k.KeyS);
 if(side){[left,right]=[right,left];[up,down]=[down,up];}
 const direction=side?-1:1;
 return {type:'controls',x:clamp(Number(game.stick?.x)||0,-1.7,1.7)*direction,z:clamp(Number(game.stick?.z)||0,-1.7,1.7)*direction,keys:(left?1:0)|(right?2:0)|(up?4:0)|(down?8:0),sprint:!!(game.sprint||k.ShiftLeft||k.ShiftRight),second:!!game.secondDefender,charge:clamp(Number(game.shotCharging)||0,0,1),...(game.v47Enabled&&game.v47Stick?.active?{secondary:{x:clamp(Number(game.v47Stick?.x)||0,-1,1),z:clamp(Number(game.v47Stick?.z)||0,-1,1),active:!!game.v47Stick?.active}}:{})};
}
// V46.5.1 render-only motion. Each packet is still a complete authoritative state.
// The local player advances using the same updateUser/integration as offline,
// on a disposable copy. No ball, score, input or collision state is predicted.
const PLAYER_VISUAL=['x','z','vx','vz','face','anim'];
const BALL_VISUAL=['x','y','z','vx','vy','vz','spin','v41Rotation'];
const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const mix=(a,b,t)=>a+(b-a)*t;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ordinary=v=>v&&!v.paused&&!v.waiting&&!v.onHalf&&!v.restart&&!v.goalFlow&&!v.offside&&!v.stadium?.intro&&!v.drama&&!v.shootout;
const eligible=p=>p&&p.info&&!p.slide&&!p.standTackle&&!(p.stumbleTimer>0)&&!p.skill&&!p.v41Pose&&!(p.diveTimer>0);
function blendVisual(a,b,keys,t,limit){
 if(!a||!b||distance(a,b)>limit)return b;
 const o={...b};
 for(const k of keys)if(Number.isFinite(a[k])&&Number.isFinite(b[k]))o[k]=k==='face'||k==='v41Rotation'?a[k]+angleDelta(a[k],b[k])*t:mix(a[k],b[k],t);
 return o;
}
function createMotion(game,metrics,replay,readOnly=false){
 let state=null,offset=null,playhead=-Infinity,lastVisual=null;
 const samples=[];
 function clear(){state=null;lastVisual=null;samples.length=0;offset=null;playhead=-Infinity;}
 function buffer(view,now){
  if(!Number.isFinite(view.tick))return;
  const time=view.tick*1000/60,last=samples.at(-1);
  if(last&&(time<last.time||time-last.time>300))clear();
  const measured=now-time;
  offset=offset===null?measured:Math.min(measured,offset+.5);
  if(samples.at(-1)?.time===time)samples.pop();
  samples.push({time,view});
  if(samples.length>8)samples.shift();
 }
 function remote(now,i){
  if(samples.length<2)return {from:i.from,to:i.to,elapsed:Math.max(0,now-i.start),duration:i.duration};
  const delay=clamp(50+(metrics.jitterMs||0)*1.5,50,100);
  playhead=Math.max(playhead,Math.min(samples.at(-1).time+35,now-offset-delay));
  let j=1;while(j<samples.length-1&&samples[j].time<playhead)j++;
  const a=samples[j-1],b=samples[j];
  return {from:a.view,to:b.view,elapsed:Math.max(0,playhead-a.time),duration:b.time-a.time};
 }
 const input=()=>{const p=controls(game,0);const n=Math.max(1,Math.hypot(p.x,p.z)/1.7);return {stick:{x:p.x/n,z:p.z/n},keys:{ArrowLeft:!!(p.keys&1),ArrowRight:!!(p.keys&2),ArrowUp:!!(p.keys&4),ArrowDown:!!(p.keys&8)},sprint:p.sprint};};
 function localAt(i,now){
  const local=i.local,end=Math.min(now,i.start+120);
  const dt=clamp((end-local.at)/1000,0,.12);
  if(dt>0){
   local.p=game.v4651PredictPlayer(local.p,input(),dt,i.to.movementChem);
   local.at=end;
  }
  const decay=Math.exp(-Math.max(0,now-i.start)/55);
  return {...local.p,x:local.p.x+local.dx*decay,z:local.p.z+local.dz*decay,
   face:local.p.face+local.df*decay,anim:local.p.anim+local.da*decay};
 }
 function advance(now,selection){
  const i=state;if(!i)return null;
  const frame=remote(now,i),elapsed=frame.elapsed,t=clamp(elapsed/frame.duration,0,1);
  const local=i.local,idx=i.to.active;
  const players=frame.to.players.map((p,j)=>{
   if(j===idx&&local&&!selection)return localAt(i,now);
   const a=frame.from.players[j],o=blendVisual(a,p,PLAYER_VISUAL,t,4);
   // Bounded continuation during small jitter gaps, never across a restart or collision.
   const extra=clamp((elapsed-frame.duration)/1000,0,.035);
   if(extra&&t===1&&distance(a,p)<=4&&!(p.slide||p.standTackle||p.stumbleTimer>0||p.skill||p.v41Pose||p.diveTimer>0)){
    const vx=Number(p.vx)||0,vz=Number(p.vz)||0;return {...p,x:clamp(p.x+vx*extra,-58.6,58.6),z:clamp(p.z+vz*extra,-37.4,37.4),anim:(p.anim||0)+Math.hypot(vx,vz)*extra*3.2};
   }
   return o;
  });
  if(selection){
   const index=selection.selection,target=i.to.players[index],shown=players[index];
   const nearby=i.to.players.some((p,j)=>j!==index&&distance(target,p)<1.15);
   const preview=selection.movement;
   if(preview&&eligible({...game.players[index],...target})&&!nearby){
    const end=Math.min(now,selection.start+120);
    const dt=Math.max(0,(end-preview.at)/1000);
    if(dt>0){
     preview.player=game.v4651PredictPlayer(preview.player,input(),dt,i.to.movementChem);
     preview.at=end;
    }
    players[index]={...shown,...preview.player};
   }
  }
  let targetBall=i.to.ball,ball;
  if(local&&!selection&&targetBall.owner===idx){
   // Preserve the server's actual relative foot contact; move only its rendered
   // position along with the locally predicted carrier. No possession is invented.
   const anchor=i.to.players[idx],carrier=players[idx];
   const rel={...targetBall,x:targetBall.x-anchor.x,z:targetBall.z-anchor.z};
   const prev=i.from.ball,prevCarrier=i.from.players[idx];
   if(i.from.ball.owner===idx&&prevCarrier){
    rel.x=mix(prev.x-prevCarrier.x,rel.x,t);rel.z=mix(prev.z-prevCarrier.z,rel.z,t);
   }
   ball={...blendVisual(prev,targetBall,BALL_VISUAL,t,6),x:carrier.x+rel.x,z:carrier.z+rel.z};
  }else if(frame.to.ball.owner!==targetBall.owner||frame.to.ball.from!==targetBall.from){
   ball=targetBall;
  }else{
   const before=frame.from.ball;
   targetBall=frame.to.ball;
   ball=before.owner===targetBall.owner&&before.from===targetBall.from?blendVisual(before,targetBall,BALL_VISUAL,t,6):targetBall;
   // Same flight only: a tiny horizontal continuation, no speculative goal/bounce.
   if(t===1&&targetBall.owner===null&&before.owner===null&&targetBall.from===before.from&&targetBall.technique===before.technique&&targetBall.vx*before.vx+targetBall.vz*before.vz>0&&targetBall.vy*before.vy>=0&&Math.abs(targetBall.x)<51&&Math.abs(targetBall.z)<33){
    const extra=clamp((elapsed-frame.duration)/1000,0,.035);if(extra)ball={...ball,x:ball.x+(ball.vx||0)*extra,z:ball.z+(ball.vz||0)*extra};
   }
  }
  const cameraX=Number.isFinite(frame.from.cameraX)&&Number.isFinite(frame.to.cameraX)?mix(frame.from.cameraX,frame.to.cameraX,t):frame.to.cameraX;
  const cameraZ=Number.isFinite(frame.from.cameraZ)&&Number.isFinite(frame.to.cameraZ)?mix(frame.from.cameraZ,frame.to.cameraZ,t):frame.to.cameraZ;
  return {players,ball,cameraX,cameraZ};
 }
 function ingest(old,v,now,confirmedSelection,previewActive=false){
  if(!ordinary(old)||!ordinary(v)||v.half!==old.half||v.phase!==old.phase){clear();return;}
  const from=lastVisual||old,idx=v.active,p=v.players[idx];let local=null;
  const base={...game.players[idx],...p};
  // Switching, specials and nearby physical contact are hard authority boundaries.
  const close=v.players.some((q,j)=>j!==idx&&distance(p,q)<1.15);
  if(!readOnly&&!close&&eligible(base)&&typeof game.v4651PredictPlayer==='function'){
   const lead=clamp((metrics.rttMs||0)/2000,0,.045);
   const predicted=replay?.(base,v,now)??game.v4651PredictPlayer(base,input(),lead,v.movementChem);
   // Compare at the packet time. Reusing the previous draw's position here
   // discards all movement between that draw and this acknowledgement.
   const prior=state?.local&&state.to.active===idx&&!previewActive
    ?localAt(state,now):from.players[idx],d=prior?distance(prior,predicted):Infinity;
   const continuous=(idx===old.active||idx===confirmedSelection)&&d<2.2&&!old.players[idx]?.slide&&!old.players[idx]?.skill;
   if(continuous){
    if(d>.025){metrics.corrections++;metrics.correctionDistance=(metrics.correctionDistance||0)+d;metrics.maxCorrection=Math.max(metrics.maxCorrection||0,d);}
    local={p:predicted,at:now,dx:prior.x-predicted.x,dz:prior.z-predicted.z,df:angleDelta(predicted.face,prior.face),da:prior.anim-predicted.anim};
   }else{if(idx===old.active&&Number.isFinite(d)&&d>=2.2)metrics.hardCorrections=(metrics.hardCorrections||0)+1;local={p:predicted,at:now,dx:0,dz:0,df:0,da:0};}
  }
  buffer(v,now);
  state={from,to:v,start:now,duration:clamp((metrics.packetIntervalMs||50)+(metrics.jitterMs||0)*.35,40,85),local};
 }
 return {ingest,sample(now,selection){lastVisual=advance(now,selection);return lastVisual;},
  startSelection(index,now){
   if(!state||typeof game.v4651PredictPlayer!=='function')return null;
   const player={...game.players[index],...state.to.players[index],...lastVisual?.players[index]};
   return {player,at:now};
  },clear};
}

function createReplica(game,room,send,ui){
 const $=id=>document.getElementById(id),root=$('match-root'),overlay=$('match-overlay'),side=room.side,spectator=room.spectator===true;
 let lastSeq=0,lastEvent=0,previous=null,localPause=false,disconnected=false,finished=false,lastMove=0,lastPayload='',lastKeep=0,intro=!!room.waiting,disposed=false;
 let sequence=0,lastMoving=false,cue=null;
 const history=[];
 function replay(base,view,now){
  const ack=view.inputAck?.[side];
  if(!Number.isSafeInteger(ack)||!history.length)return null;
  while(history.length>1&&history[1].seq<=ack)history.shift();
  const windowMs=clamp((metrics.rttMs??0)/2,0,100);
  let at=now-windowMs,p=base,current=history[0];
  const step=end=>{
   if(end>at)p=game.v4651PredictPlayer(p,current.control,(end-at)/1000,view.movementChem);
   at=end;
  };
  for(const entry of history){
   if(entry.seq<=ack||entry.time<=at){current=entry;continue;}
   step(entry.time);current=entry;
  }
  step(now);return p;
 }
 const metrics={rttMs:null,packetIntervalMs:null,jitterMs:0,frames:0,frameMs:null,lastPacket:0,lastFrame:0,corrections:0,hardCorrections:0,correctionDistance:0,maxCorrection:0,inputs:0,staleSnapshots:0,maxFrameMs:0};const motion=createMotion(game,metrics,replay,spectator);
 const mode={rivals:'DIVISION RIVALS',playoffs:'CHAMPIONS PLAY-OFFS',finals:'CHAMPIONS FINALS',friendly:'ONLINE-FREUNDSCHAFTSSPIEL',squad:'SQUAD BATTLES',draft:'OFFLINE-DRAFT'}[room.mode]||'ONLINE';
 const own=room.names[side],opponent=room.names[1-side];
 const homeLabel=root.querySelector('.hud-home'),awayLabel=root.querySelector('.hud-away');
 const initial={home:homeLabel.textContent,away:awayLabel.textContent,homeTitle:homeLabel.title,awayTitle:awayLabel.title,button:$('match-home-v37').textContent};
 const short=n=>String(n||'LEG').replace(/\s/g,'').slice(0,3).toUpperCase();
 homeLabel.textContent=short(own);awayLabel.textContent=short(opponent);homeLabel.title=own;awayLabel.title=opponent;
 $('match-home-v37').textContent=spectator?'ZUSCHAUEN BEENDEN':'⌂ MATCH AUFGEBEN';
 $('match-mode').textContent=mode;
 const status=document.createElement('span');status.id='v40-parity-status';status.className='v40-parity-status';status.textContent='ONLINE · '+opponent;root.appendChild(status);if(spectator){root.classList.add('v481-spectator');status.textContent='ÜBERTRAGUNG WIRD GELADEN · 8 S VERZÖGERUNG';}
 function panel(kind,data={}){
  const half=kind==='half',end=kind==='end',title=end?(data.abandon?'MATCH ABGEBROCHEN':'ABPFIFF'):half?'HALBZEIT':'MATCHMENÜ';
  const score=data.score||game.score;
  if(spectator){if(!end)return;overlay.replaceChildren();const el=document.createElement('div');el.className='overlay-panel';const h=document.createElement('h2');h.textContent='ABPFIFF · '+score.join(' : ');const b=document.createElement('button');b.className='button-primary';b.textContent='ZURÜCK ZU LEGACY CONNECT';b.onclick=ui.returnMenu;el.append(h,b);overlay.appendChild(el);overlay.classList.remove('hidden');root.classList.add('match-menu-open');return;}
  if((half||end)&&global.LegacyV465UI){const rr=data.rewards?.[side],sr=data.season?.[side],pr=data.progress?.[side];const rewards=end&&(rr||sr)?{'Match-Coins':rr?.total,'Grundbelohnung':rr?.base,'Torbonus':rr?.goalBonus,'Zu-null-Bonus':rr?.cleanSheetBonus,'Season-XP':sr?.xp,'Objectives':sr?.completed?.length?sr.completed.join(' · '):undefined,'Division Rivals':pr?.mode==='rivals'?(pr.division===0?'Elite · '+pr.rating:'Division '+pr.division+' · Stufe '+pr.stage)+' · '+pr.weeklyWins+' Wochensiege':undefined,'Champions-Qualifikation':pr?.mode==='rivals'?pr.qualification:undefined,'Legacy Champions':pr&&['playoffs','finals'].includes(pr.mode)?pr.points+' Punkte · '+pr.games+' Spiele (+'+pr.earned+' Punkte)':undefined}:null;const current={...data,score,shots:game.shots,passes:game.passes,successfulPasses:game.successfulPasses,possession:game.possession,fouls:game.fouls,saves:game.saves,v465MatchStats:game.v465MatchStats,playerMetrics:game.playerMetrics,highlights:game.highlights||[]};global.LegacyV465UI.render(overlay,{game,names:[own,opponent],kind:end?'end':'halftime',mode,time:game.v439TimeLabel?.()||$('match-time').textContent,formation:game.opts.formation,data:current,rewards,audio:ui.audio,online:true,halfStatus:previous?.halfStatus,action:a=>{if(a==='continue'){if(end)ui.returnMenu();else game.continueHalf();}else if(a==='quit')api.quit();}});overlay.classList.remove('hidden');root.classList.add('match-menu-open');return;}
  overlay.replaceChildren();
  const el=document.createElement('div');el.className='overlay-panel match-hub';
  const header=document.createElement('header');header.className='mh-scoreboard';
  for(const [cls,t] of [['mh-team',own],['mh-result',score.join(' : ')],['mh-team',opponent]]){const n=document.createElement('div');n.className=cls;n.textContent=t;header.appendChild(n);}
  el.appendChild(header);
  const titleEl=document.createElement('div');titleEl.className='mh-title';const strong=document.createElement('strong');strong.textContent=title;titleEl.appendChild(strong);el.appendChild(titleEl);
  const content=document.createElement('div');content.className='mh-content';
  const desc=document.createElement('p');desc.className='muted';desc.textContent=end?(data.abandon?'Keine kompetitive Wertung.':'Ergebnis serverseitig verarbeitet.')+(data.shootout?' · Elfmeterschießen: '+data.shootout.join(':'):''):half?'Die zweite Hälfte beginnt für beide Spieler synchron.':'Das Online-Match läuft weiter. Du kannst es fortsetzen oder aufgeben.';content.appendChild(desc);if(end&&data.rewards?.[side]){const r=data.rewards[side],p=document.createElement('p');p.className='muted';p.textContent='Grundbelohnung '+r.base+' · Torbonus '+r.goalBonus+(r.cleanSheetBonus===undefined?'':' · Zu-null-Bonus '+r.cleanSheetBonus)+' · Gesamt '+r.total+' Coins'+(r.reason?' · '+r.reason:'');content.appendChild(p);}if(end&&data.season?.[side]){const r=data.season[side],p=document.createElement('p');p.className='muted';p.textContent='Season 1 · '+r.xp+' XP'+(r.completed?.length?' · Objectives: '+r.completed.join(' · '):'');content.appendChild(p);}
  const actions=document.createElement('div');actions.className='mh-actions';
  const button=(label,fn)=>{const b=document.createElement('button');b.className='button-primary';b.textContent=label;b.onclick=fn;actions.appendChild(b);};
  if(end)button('ULTIMATE CLUB ›',()=>ui.returnMenu());
  else if(!half){button('SPIEL FORTSETZEN ▶',()=>api.pause(false));button('MATCH AUFGEBEN',()=>api.quit());}
  content.appendChild(actions);el.appendChild(content);overlay.appendChild(el);overlay.classList.remove('hidden');root.classList.add('match-menu-open');
 }
 function hidePanel(){overlay.classList.add('hidden');root.classList.remove('match-menu-open');}
 function updatePaused(){game.paused=finished||disconnected||localPause||intro||!!previous?.paused||!!previous?.waiting;}
 function pushInput(force=false){
  if(spectator||disposed||finished||disconnected||previous?.onHalf)return;
  const now=performance.now();
  const packet=controls(game,side);
  const moving=!!(packet.x||packet.z||packet.keys);
  const release=lastMoving&&!moving;
  if(!force&&!release&&now-lastMove<35)return;
  const encoded=JSON.stringify(packet);
  if(!force&&encoded===lastPayload&&now-lastKeep<750)return;
  if(room.id){packet.inputSeq=++sequence;packet.matchId=room.id;}
  if(send(packet,force||release)===false)return;
  const local=controls(game,0),n=Math.max(1,Math.hypot(local.x,local.z)/1.7);
  history.push({seq:sequence,time:now,control:{stick:{x:local.x/n,z:local.z/n},keys:{ArrowLeft:!!(local.keys&1),ArrowRight:!!(local.keys&2),ArrowUp:!!(local.keys&4),ArrowDown:!!(local.keys&8)},sprint:local.sprint}});
  if(history.length>64)history.shift();
  lastMoving=moving;lastMove=now;lastKeep=now;lastPayload=encoded;metrics.inputs++;
 }
 // Predict only the preparation pose or selection marker. Contacts, kicks and
 // movement from a tackle never run on the replica. Use the original eligibility checks.
 function actionCue(act,power,swipe){
  if(!room.id||game.goalFlow||!game.players[game.active])return null;
  const index=game.active,start=performance.now(),common={index,start,seq:sequence};
  if(['pass','through','shoot'].includes(act)&&(game.ball.owner===index||game.restart?.team===0))
   return {...common,charge:clamp(power,0,1)};
  if(!['switch','skill','slide','tackle'].includes(act))return null;
  const shadow=Object.create(game);
  shadow.players=game.players.slice();
  const player=shadow.players[index]={...game.players[index]};
  shadow.ball={...game.ball};shadow.active=index;shadow.updateHUD=()=>{};
  if(act==='switch'){
   shadow.switchPlayer?.();
   const selection=shadow.active;
   const movement=ordinary(previous)&&selection!==index?motion.startSelection(selection,start):null;
   return {...common,selection,movement};
  }
  if(game.restart)return null;
  if(act==='skill')shadow.skillMove?.(swipe);
  else if(act==='slide'||act==='tackle')shadow.doTackle?.(act==='slide');
  for(const key of ['skill','slide','standTackle']){
   if(player[key]&&player[key]!==game.players[index][key])return {...common,key,pose:player[key]};
  }
  return null;
 }
 function drawCue(render,args){
  if(!cue)return render(...args);
  const age=(performance.now()-cue.start)/1000,p=game.players[cue.index];
  const maxAge=cue.selection===undefined?.14:.35;
  if(age>maxAge||game.active!==cue.index||!p||game.paused){cue=null;return render(...args);}
  const active=game.active,charge=game.shotCharging,prior=cue.key?p[cue.key]:null;
  const key=cue.key;
  try{
   if(cue.selection!==undefined)game.active=cue.selection;
   if(cue.charge!==undefined)game.shotCharging=Math.max(charge||0,cue.charge);
   if(key&&!prior)p[key]={...cue.pose,[key==='skill'?'time':'elapsed']:age};
   return render(...args);
  }finally{if(key)p[key]=prior;game.active=active;game.shotCharging=charge;}
 }
 const api={
  opponentName:opponent,
  noteRTT(ms){if(Number.isFinite(ms)&&ms>=0)metrics.rttMs=ms;},
  performance(){return {...metrics,fps:metrics.frameMs?1000/metrics.frameMs:null};},
  ready(){if(spectator||disposed||finished)return;intro=false;send({type:'ready'});updatePaused();},
  quit(){if(spectator||finished){ui.returnMenu();return;}if(confirm('Online-Match wirklich aufgeben?')){ui.reset();send({type:'forfeit'});}},
  pause(toggle){if(spectator||disposed||finished||intro||previous?.paused)return;if(toggle===true)return;localPause=toggle===undefined?!localPause:!!toggle;motion.clear();if(localPause){ui.reset();pushInput(true);panel('pause');}else hidePanel();updatePaused();},
  half(){if(spectator)return;localPause=false;panel('half');},
  connection(ok){cue=null;history.length=0;motion.clear();disconnected=!ok;if(!ok){ui.reset();status.textContent='VERBINDUNG GETRENNT · WIEDERVERBINDUNG';}else{status.textContent='ONLINE · '+opponent;lastPayload='';}updatePaused();},
  reset(){ui.reset();pushInput(true);},
  poll(){pushInput();},
  apply(s){
   if(disposed||finished||!s||!Array.isArray(s.players)||s.players.length!==22)return;if(s.seq<=lastSeq){metrics.staleSnapshots++;return;}
   const first=!previous,old=previous,v=project(s,side),now=performance.now();if(metrics.lastPacket){const dt=now-metrics.lastPacket,prior=metrics.packetIntervalMs??dt;metrics.jitterMs=.90*metrics.jitterMs+.10*Math.abs(dt-prior);metrics.packetIntervalMs=.9*prior+.1*dt;}metrics.lastPacket=now;lastSeq=s.seq;previous=v;
   const previewActive=!!cue?.movement;
   const confirmedSelection=cue&&s.inputAck?.[side]>=cue.seq?cue.selection:undefined;
   if(cue&&(s.inputAck?.[side]>=cue.seq||v.onHalf||v.goalFlow||v.offside))cue=null;
   motion.ingest(old,v,now,confirmedSelection,previewActive);
   if(!v.waiting&&intro){intro=false;ui.stopLineupIntro(false);}
   game.seconds=v.time;game.halfSeconds=v.maxTime/2;game.half=v.half;game.v440Intro=v.stadium?.intro??null;game.v440Reaction=v.stadium?.reaction??null;game.v439Clock=v.addedTime;game.v439Drama=v.drama;game.onlineShootout=!!v.shootout;if(v.drama?.id!==old?.drama?.id)game.callbacks.onDrama?.(!!v.drama,v.drama);game.score=v.score;game.onHalf=!!v.onHalf;
   Object.assign(game.ball,v.ball);
   game.v474Technique=v.ball.technique??null;game.v474Held=!!v.ball.held;
   for(let i=0;i<22;i++)Object.assign(game.players[i],v.players[i]);
   game.active=v.active;game.restart=v.restart;game.penaltyFlight=v.penaltyFlight;game.v438Replay=v.offside;game.goalFlow=v.goalFlow;game.celebrationTimer=v.celebrationTimer;game.lastGoalScorer=v.lastGoalScorer;game.lastGoalTeam=v.lastGoalTeam;game.goalStyle=v.goalStyle;game.replayData=v.replay;game.setpieceFlightCam=v.setpieceFlightCam;game.goalNetTarget=v.goalNetTarget;game.finesseTrail=v.finesseTrail;
   if(Number.isFinite(v.cameraX))game.cameraX=v.cameraX;if(Number.isFinite(v.cameraZ))game.cameraZ=v.cameraZ;
   if(v.stats)for(const [k,value] of Object.entries(v.stats))game[k]=side&&Array.isArray(value)&&value.length===2?swapPair(value,side):value;
   if(v.matchFacts)game.v465MatchStats=Object.fromEntries(Object.entries(v.matchFacts).map(([k,a])=>[k,swapPair(a,side)]));
   if(v.matchPlayerMetrics)game.playerMetrics=Array.from({length:22},(_,i)=>v.matchPlayerMetrics[swapIndex(i,side)]);
   // Snapshot transitions recover UI on reconnect without replaying duplicate events.
   const oldPhase=old?.goalFlow?.phase,newPhase=v.goalFlow?.phase;
   if(oldPhase&&!newPhase){ui.endGoalCelebration();ui.endGoalReplay();}
   if(newPhase&&newPhase!=='limbs'&&(!oldPhase||first)&&(first||!(s.events||[]).some(e=>e.kind==='goal'&&e.id>lastEvent&&!v.shootout))){const flow=v.goalFlow,player=game.players[flow.scorer];ui.showGoalLowerThird(flow.team,player?[player.info?.first,player.info?.last].filter(Boolean).join(' '):'SPIELER',flow.metres);}
   if(newPhase==='celebrate'&&oldPhase!=='celebrate')ui.showGoalCelebration(v.goalFlow.team);
   if(newPhase==='replay'&&oldPhase!=='replay')ui.showGoalReplay(v.replay||v.goalFlow);
   if(newPhase==='replay')game.callbacks.onReplayProgress?.(clamp(v.goalFlow.elapsed/(v.replay?.duration||1),0,1));
   const restartKey=r=>r?r.type+':'+r.team+':'+r.index:'';
   if(first||!!v.offside!==!!old?.offside||restartKey(v.restart)!==restartKey(old?.restart)){game.callbacks.onRestart?.(v.offside?null:v.restart?.indirect?'indirect':v.restart?.type??null,v.restart?.team??0);}
   if(!spectator&&v.restart&&!v.restart.indirect&&!v.offside&&['freekick','penalty'].includes(v.restart.type))game.callbacks.onSetpieceAim?.(v.restart.team===0?v.restart.aimZ||0:v.restart.keeperChoice||0,v.restart.team===0?v.restart.aimY||0:0);
   if(!spectator&&v.onHalf&&!old?.onHalf)game.callbacks.onHalf?.(v.score);
   if(!spectator&&v.onHalf)global.LegacyV465UI?.updateReady(overlay,v.halfStatus);
   if(old?.onHalf&&!v.onHalf&&!localPause)hidePanel();
   for(const event of s.events||[]){
    if(!Number.isInteger(event.id)||event.id<=lastEvent)continue;lastEvent=event.id;if(first)continue;
    if(event.kind==='kick')game.callbacks.onKick?.(event.action);
    if(event.kind==='foul')game.callbacks.onFoul?.(spatial(event.data,side));
    if(event.kind==='goal'&&!v.shootout){game.callbacks.onGoal?.(swapTeam(event.team,side),swapPair(event.score,side),swapIndex(event.scorer,side),event.metres);}
   }
   updatePaused();game.updateHUD();
   if(v.phase?.startsWith('extra')||v.shootout){const minute=clamp(v.time/v.maxTime*90,0,120),m=Math.floor(minute);$('match-time').textContent=String(m).padStart(2,'0')+':'+String(Math.floor((minute-m)*60)).padStart(2,'0');$('match-time').classList?.remove('v439-added-time');}
   if(v.shootout)$('match-score').textContent=v.score.join(' - ')+' ('+v.shootout.score.join(':')+')';
   const label=disconnected?'VERBINDUNG GETRENNT · WIEDERVERBINDUNG':spectator?'LIVE · 8 S VERZÖGERUNG':v.waiting?'ONLINE · WARTE AUF GEGNER':v.shootout?'ONLINE · ELFMETERSCHIESSEN':v.phase?.startsWith('extra')?'ONLINE · VERLÄNGERUNG':'ONLINE · '+opponent;
   if(status.textContent!==label)status.textContent=label;
  },
  finish(result){if(finished||disposed)return;finished=true;ui.reset();ui.endGoalCelebration();ui.endGoalReplay();ui.stopLineupIntro(false);game.ended=true;game.paused=true;game.stop();const data={...result,score:result.score?swapPair(result.score,side):game.score,shootout:result.shootout?swapPair(result.shootout,side):null};game.score=data.score;if(result.presentation){const p=result.presentation;for(const [k,v] of Object.entries(p.base||{}))game[k]=swapPair(v,side);if(p.facts)game.v465MatchStats=Object.fromEntries(Object.entries(p.facts).map(([k,v])=>[k,swapPair(v,side)]));if(p.metrics)game.playerMetrics=Array.from({length:22},(_,i)=>p.metrics[swapIndex(i,side)]);if(Array.isArray(p.highlights))game.highlights=p.highlights.map(h=>({...h,team:swapTeam(h.team,side),scorer:swapIndex(h.scorer,side),limbs:h.limbs?{...spatial(h.limbs,side),score:swapPair(h.limbs.score,side)}:null,frames:h.frames.map(f=>({ball:spatial({x:f.b[0],y:f.b[1],z:f.b[2],spin:f.b[3]},side),cameraX:side?-f.c[0]:f.c[0],cameraZ:side?-f.c[1]:f.c[1],players:Array.from({length:22},(_,i)=>{const a=f.p[swapIndex(i,side)];return spatial({x:a[0],z:a[1],face:a[2],anim:a[3],vx:a[4],vz:a[5],diveTimer:a[6],diveDirection:a[7],diveHeight:a[8]?'high':'low',v465JumpY:a[9]||0,slide:null,standTackle:null},side);})}))}));}game.updateHUD();panel('end',data);},
  dispose(){if(disposed)return;disposed=true;ui.reset();status.remove();root.classList.remove('v481-spectator');homeLabel.textContent=initial.home;awayLabel.textContent=initial.away;homeLabel.title=initial.homeTitle;awayLabel.title=initial.awayTitle;$('match-home-v37').textContent=initial.button;hidePanel();}
 };
 game.__legacyOnline=api;
 // Original frame, renderer, HUD, joystick and action handlers remain in place. Never tick client physics.
 game.tick=()=>{};
 // Render only; restore canonical state in finally, including animation and camera.
 const render=game.render.bind(game),saveP=Array.from({length:22},()=>new Array(PLAYER_VISUAL.length)),saveB=new Array(BALL_VISUAL.length);game.render=function(...args){
  const now=performance.now();if(metrics.lastFrame){const dt=now-metrics.lastFrame;if(dt>0&&dt<500){metrics.frameMs=metrics.frameMs==null?dt:.9*metrics.frameMs+.1*dt;metrics.maxFrameMs=Math.max(metrics.maxFrameMs,dt);}}metrics.lastFrame=now;metrics.frames++;
  if(game.paused||game.ended)return render(...args);pushInput();
  if(cue?.selection!==undefined&&(now-cue.start>350||cue.index!==game.active))cue=null;
  const selection=cue?.movement&&ordinary(previous)?cue:null;
  const visual=motion.sample(now,selection);if(!visual)return drawCue(render,args);
  for(let j=0;j<game.players.length;j++)for(let i=0;i<PLAYER_VISUAL.length;i++)saveP[j][i]=game.players[j][PLAYER_VISUAL[i]];for(let i=0;i<BALL_VISUAL.length;i++)saveB[i]=game.ball[BALL_VISUAL[i]];const cameraX=game.cameraX,cameraZ=game.cameraZ;
  try{for(let j=0;j<game.players.length;j++)for(const k of PLAYER_VISUAL)if(Number.isFinite(visual.players[j][k]))game.players[j][k]=visual.players[j][k];for(const k of BALL_VISUAL)if(Number.isFinite(visual.ball[k]))game.ball[k]=visual.ball[k];if(Number.isFinite(visual.cameraX))game.cameraX=visual.cameraX;if(Number.isFinite(visual.cameraZ))game.cameraZ=visual.cameraZ;return drawCue(render,args);}
  finally{for(let j=0;j<game.players.length;j++)for(let i=0;i<PLAYER_VISUAL.length;i++)game.players[j][PLAYER_VISUAL[i]]=saveP[j][i];for(let i=0;i<BALL_VISUAL.length;i++)game.ball[BALL_VISUAL[i]]=saveB[i];game.cameraX=cameraX;game.cameraZ=cameraZ;}
 };
 game.action=(act,power=.5,swipe='')=>{if(spectator||game.paused||game.v438Replay||game.v440Intro||game.goalFlow?.phase==='limbs'||finished||disconnected)return;if(act==='second')game.secondDefender=true;if(act==='sprint')game.sprint=true;pushInput(true);if(send({type:'action',action:act,power,swipe,...(room.id?{inputSeq:++sequence,matchId:room.id}:{})})!==false)cue=actionCue(act,power,swipe);};
 game.pause=toggle=>api.pause(toggle);
 game.skipGoalReplay=()=>{if(!spectator&&game.goalFlow?.phase==='replay')send({type:'skipReplay'});};
 game.continueHalf=()=>{if(!spectator&&previous?.onHalf&&!previous.halfStatus?.ready?.[0]&&!finished&&!disconnected)send({type:'half-ready'});};
 return api;
}
global.LegacyParity={unpack,project,controls,createReplica,createMotion};
})(globalThis);
