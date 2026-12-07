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
 for(const k of ['x','z','vx','vz','dx','dz','aimZ','skillOffsetX','skillOffsetZ','diveDirection'])if(Number.isFinite(o[k]))o[k]=-o[k];
 if(Number.isFinite(o.face))o.face+=Math.PI;
 for(const k of ['index','owner','from','scorer','target'])if(Number.isInteger(o[k]))o[k]=swapIndex(o[k],side);
 if(Number.isInteger(o.team))o.team=swapTeam(o.team,side);
 if(o.slide)o.slide=spatial(o.slide,side);
 if(o.standTackle)o.standTackle=spatial(o.standTackle,side);
 if(o.v41Flight){o.v41Flight=spatial(o.v41Flight,side);o.v41Flight.offside=o.v41Flight.offside.map(i=>swapIndex(i,side));}
 if(o.v41Loose)o.v41Loose=spatial(o.v41Loose,side);
 return o;
}
function project(s,side){
 const players=Array.from({length:22},(_,i)=>spatial(s.players[swapIndex(i,side)],side));
 return {...s,players,ball:spatial(s.ball,side),score:swapPair(s.score,side),active:swapIndex(s.active[side],side),halfStatus:s.halfStatus?{...s.halfStatus,ready:swapPair(s.halfStatus.ready,side)}:null,
  stadium:s.stadium?{intro:s.stadium.intro,reaction:spatial(s.stadium.reaction,side)}:null,drama:s.drama?spatial(s.drama,side):null,offside:s.offside?{...spatial(s.offside,side),lineX:side?-s.offside.lineX:s.offside.lineX,attackerX:side?-s.offside.attackerX:s.offside.attackerX,centerZ:side?-s.offside.centerZ:s.offside.centerZ}:null,
  restart:spatial(s.restart,side),goalFlow:spatial(s.goalFlow,side),lastGoalScorer:swapIndex(s.lastGoalScorer,side),lastGoalTeam:swapTeam(s.lastGoalTeam,side),
  cameraX:side?-s.cameraX:s.cameraX,cameraZ:side?-s.cameraZ:s.cameraZ,
  replay:s.replay?spatial(s.replay,side):null,goalNetTarget:spatial(s.goalNetTarget,side),setpieceFlightCam:spatial(s.setpieceFlightCam,side),
  finesseTrail:(s.finesseTrail||[]).map(x=>spatial(x,side)),
  shootout:s.shootout?{...s.shootout,score:swapPair(s.shootout.score,side),attempts:swapPair(s.shootout.attempts,side),turn:swapTeam(s.shootout.turn,side)}:null};
}
function controls(game,side){
 const k=game.keys||{};let left=!!(k.ArrowLeft||k.KeyA),right=!!(k.ArrowRight||k.KeyD),up=!!(k.ArrowUp||k.KeyW),down=!!(k.ArrowDown||k.KeyS);
 if(side){[left,right]=[right,left];[up,down]=[down,up];}
 const direction=side?-1:1;
 return {type:'controls',x:clamp(Number(game.stick?.x)||0,-1.7,1.7)*direction,z:clamp(Number(game.stick?.z)||0,-1.7,1.7)*direction,keys:(left?1:0)|(right?2:0)|(up?4:0)|(down?8:0),sprint:!!(game.sprint||k.ShiftLeft||k.ShiftRight),second:!!game.secondDefender,charge:clamp(Number(game.shotCharging)||0,0,1)};
}
function createReplica(game,room,send,ui){
 const $=id=>document.getElementById(id),root=$('match-root'),overlay=$('match-overlay'),side=room.side;
 let lastSeq=0,lastEvent=0,previous=null,localPause=false,disconnected=false,finished=false,lastMove=0,lastPayload='',lastKeep=0,intro=!!room.waiting,disposed=false;
 const mode={rivals:'DIVISION RIVALS',playoffs:'CHAMPIONS PLAY-OFFS',finals:'CHAMPIONS FINALS',friendly:'ONLINE-FREUNDSCHAFTSSPIEL'}[room.mode]||'ONLINE';
 const own=room.names[side],opponent=room.names[1-side];
 const homeLabel=root.querySelector('.hud-home'),awayLabel=root.querySelector('.hud-away');
 const initial={home:homeLabel.textContent,away:awayLabel.textContent,homeTitle:homeLabel.title,awayTitle:awayLabel.title,button:$('match-home-v37').textContent};
 const short=n=>String(n||'LEG').replace(/\s/g,'').slice(0,3).toUpperCase();
 homeLabel.textContent=short(own);awayLabel.textContent=short(opponent);homeLabel.title=own;awayLabel.title=opponent;
 $('match-home-v37').textContent='⌂ MATCH AUFGEBEN';
 $('match-mode').textContent=mode;
 const status=document.createElement('span');status.id='v40-parity-status';status.className='v40-parity-status';status.textContent='ONLINE · '+opponent;root.appendChild(status);
 function panel(kind,data={}){
  const half=kind==='half',end=kind==='end',title=end?(data.abandon?'MATCH ABGEBROCHEN':'ABPFIFF'):half?'HALBZEIT':'MATCHMENÜ';
  const score=data.score||game.score;
  if((half||end)&&global.LegacyV465UI){const rr=data.rewards?.[side],sr=data.season?.[side];const rewards=end&&(rr||sr)?{'Match-Coins':rr?.total,'Grundbelohnung':rr?.base,'Torbonus':rr?.goalBonus,'Season-XP':sr?.xp,'Objectives':sr?.completed?.length?sr.completed.join(' · '):undefined}:null;const current={...data,score,shots:game.shots,passes:game.passes,successfulPasses:game.successfulPasses,possession:game.possession,fouls:game.fouls,saves:game.saves,v465MatchStats:game.v465MatchStats,playerMetrics:game.playerMetrics,highlights:game.highlights||[]};global.LegacyV465UI.render(overlay,{game,names:[own,opponent],kind:end?'end':'halftime',mode,time:game.v439TimeLabel?.()||$('match-time').textContent,formation:game.opts.formation,data:current,rewards,online:true,halfStatus:previous?.halfStatus,action:a=>{if(a==='continue'){if(end)ui.returnMenu();else game.continueHalf();}else if(a==='quit')api.quit();}});overlay.classList.remove('hidden');root.classList.add('match-menu-open');return;}
  overlay.replaceChildren();
  const el=document.createElement('div');el.className='overlay-panel match-hub';
  const header=document.createElement('header');header.className='mh-scoreboard';
  for(const [cls,t] of [['mh-team',own],['mh-result',score.join(' : ')],['mh-team',opponent]]){const n=document.createElement('div');n.className=cls;n.textContent=t;header.appendChild(n);}
  el.appendChild(header);
  const titleEl=document.createElement('div');titleEl.className='mh-title';const strong=document.createElement('strong');strong.textContent=title;titleEl.appendChild(strong);el.appendChild(titleEl);
  const content=document.createElement('div');content.className='mh-content';
  const desc=document.createElement('p');desc.className='muted';desc.textContent=end?(data.abandon?'Keine kompetitive Wertung.':'Ergebnis serverseitig verarbeitet.')+(data.shootout?' · Elfmeterschießen: '+data.shootout.join(':'):''):half?'Die zweite Hälfte beginnt für beide Spieler synchron.':'Das Online-Match läuft weiter. Du kannst es fortsetzen oder aufgeben.';content.appendChild(desc);if(end&&data.rewards?.[side]){const r=data.rewards[side],p=document.createElement('p');p.className='muted';p.textContent='Grundbelohnung '+r.base+' · Torbonus '+r.goalBonus+' · Gesamt '+r.total+' Coins'+(r.reason?' · '+r.reason:'');content.appendChild(p);}if(end&&data.season?.[side]){const r=data.season[side],p=document.createElement('p');p.className='muted';p.textContent='Season 1 · '+r.xp+' XP'+(r.completed?.length?' · Objectives: '+r.completed.join(' · '):'');content.appendChild(p);}
  const actions=document.createElement('div');actions.className='mh-actions';
  const button=(label,fn)=>{const b=document.createElement('button');b.className='button-primary';b.textContent=label;b.onclick=fn;actions.appendChild(b);};
  if(end)button('ULTIMATE CLUB ›',()=>ui.returnMenu());
  else if(!half){button('SPIEL FORTSETZEN ▶',()=>api.pause(false));button('MATCH AUFGEBEN',()=>api.quit());}
  content.appendChild(actions);el.appendChild(content);overlay.appendChild(el);overlay.classList.remove('hidden');root.classList.add('match-menu-open');
 }
 function hidePanel(){overlay.classList.add('hidden');root.classList.remove('match-menu-open');}
 function updatePaused(){game.paused=finished||disconnected||localPause||intro||!!previous?.paused||!!previous?.waiting;}
 function pushInput(force=false){
  if(disposed||finished||disconnected||previous?.onHalf)return;
  const now=performance.now(),packet=controls(game,side),encoded=JSON.stringify(packet);
  if(!force&&now-lastMove<35)return;
  if(!force&&encoded===lastPayload&&now-lastKeep<250)return;
  lastMove=now;lastKeep=now;lastPayload=encoded;send(packet);
 }
 const api={
  opponentName:opponent,
  ready(){if(disposed||finished)return;intro=false;send({type:'ready'});updatePaused();},
  quit(){if(finished){ui.returnMenu();return;}if(confirm('Online-Match wirklich aufgeben?')){ui.reset();send({type:'forfeit'});}},
  pause(toggle){if(disposed||finished||intro||previous?.paused)return;if(toggle===true)return;localPause=toggle===undefined?!localPause:!!toggle;if(localPause){ui.reset();pushInput(true);panel('pause');}else hidePanel();updatePaused();},
  half(){localPause=false;panel('half');},
  connection(ok){disconnected=!ok;if(!ok){ui.reset();status.textContent='VERBINDUNG GETRENNT · WIEDERVERBINDUNG';}else{status.textContent='ONLINE · '+opponent;lastPayload='';}updatePaused();},
  reset(){ui.reset();pushInput(true);},
  poll(){pushInput();},
  apply(s){
   if(disposed||finished||!s||!Array.isArray(s.players)||s.players.length!==22||s.seq<=lastSeq)return;
   const first=!previous,old=previous,v=project(s,side);lastSeq=s.seq;previous=v;
   if(!v.waiting&&intro){intro=false;ui.stopLineupIntro(false);}
   game.seconds=v.time;game.halfSeconds=v.maxTime/2;game.half=v.half;game.v440Intro=v.stadium?.intro??null;game.v440Reaction=v.stadium?.reaction??null;game.v439Clock=v.addedTime;game.v439Drama=v.drama;game.onlineShootout=!!v.shootout;if(v.drama?.id!==old?.drama?.id)game.callbacks.onDrama?.(!!v.drama,v.drama);game.score=v.score;game.onHalf=!!v.onHalf;
   Object.assign(game.ball,v.ball);
   for(let i=0;i<22;i++)Object.assign(game.players[i],v.players[i]);
   game.active=v.active;game.restart=v.restart;game.v438Replay=v.offside;game.goalFlow=v.goalFlow;game.celebrationTimer=v.celebrationTimer;game.lastGoalScorer=v.lastGoalScorer;game.lastGoalTeam=v.lastGoalTeam;game.goalStyle=v.goalStyle;game.replayData=v.replay;game.setpieceFlightCam=v.setpieceFlightCam;game.goalNetTarget=v.goalNetTarget;game.finesseTrail=v.finesseTrail;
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
   if(v.restart&&!v.restart.indirect&&!v.offside&&['freekick','penalty'].includes(v.restart.type))game.callbacks.onSetpieceAim?.(v.restart.aimZ||0);
   if(v.onHalf&&!old?.onHalf)game.callbacks.onHalf?.(v.score);
   if(v.onHalf)global.LegacyV465UI?.updateReady(overlay,v.halfStatus);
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
   status.textContent=disconnected?'VERBINDUNG GETRENNT · WIEDERVERBINDUNG':v.waiting?'ONLINE · WARTE AUF GEGNER':v.shootout?'ONLINE · ELFMETERSCHIESSEN':v.phase?.startsWith('extra')?'ONLINE · VERLÄNGERUNG':'ONLINE · '+opponent;
  },
  finish(result){if(finished||disposed)return;finished=true;ui.reset();ui.endGoalCelebration();ui.endGoalReplay();ui.stopLineupIntro(false);game.ended=true;game.paused=true;game.stop();const data={...result,score:result.score?swapPair(result.score,side):game.score,shootout:result.shootout?swapPair(result.shootout,side):null};game.score=data.score;if(result.presentation){const p=result.presentation;for(const [k,v] of Object.entries(p.base||{}))game[k]=swapPair(v,side);if(p.facts)game.v465MatchStats=Object.fromEntries(Object.entries(p.facts).map(([k,v])=>[k,swapPair(v,side)]));if(p.metrics)game.playerMetrics=Array.from({length:22},(_,i)=>p.metrics[swapIndex(i,side)]);}game.updateHUD();panel('end',data);},
  dispose(){if(disposed)return;disposed=true;ui.reset();status.remove();homeLabel.textContent=initial.home;awayLabel.textContent=initial.away;homeLabel.title=initial.homeTitle;awayLabel.title=initial.awayTitle;$('match-home-v37').textContent=initial.button;hidePanel();}
 };
 game.__legacyOnline=api;
 // Original frame, renderer, HUD, joystick and action handlers remain in place. Never tick client physics.
 game.tick=()=>{};
 game.action=(act,power=.5,swipe='')=>{if(game.paused||game.v438Replay||game.v440Intro||game.goalFlow?.phase==='limbs'||finished||disconnected)return;if(act==='second')game.secondDefender=true;if(act==='sprint')game.sprint=true;pushInput(true);send({type:'action',action:act,power,swipe});};
 game.pause=toggle=>api.pause(toggle);
 game.skipGoalReplay=()=>{if(game.goalFlow?.phase==='replay')send({type:'skipReplay'});};
 game.continueHalf=()=>{if(previous?.onHalf&&!previous.halfStatus?.ready?.[0]&&!finished&&!disconnected)send({type:'half-ready'});};
 return api;
}
global.LegacyParity={project,controls,createReplica};
})(globalThis);
