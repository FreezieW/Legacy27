// V43.8: one decision path in the archived engine, including authority and trace replay.
export function patchV438Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V43.8 anchor mismatch: '+a.slice(0,100));source=source.replace(a,b);};
 // Only attacking support positions are adjusted, and only before a teammate releases the ball.
 replace('const dx=destX-p.x,dz=destZ-p.z,d=Math.hypot(dx,dz);let targetSpeed=','if(!isKeeper&&own===p.team&&b.owner!==null&&b.owner!==this.players.indexOf(p)){destX=this.v438SupportX(p,destX);}const dx=destX-p.x,dz=destZ-p.z,d=Math.hypot(dx,dz);let targetSpeed=');
 // Record only the actual V43.7 sprint release, rather than scanning every dribble tick.
 replace('if(footDistance<=1.05&&ahead>=-.16&&Math.abs(b.x+dx*1.35)<FIELD_X-.15&&Math.abs(b.z+dz*1.35)<FIELD_Z-.15){clear(b);','if(footDistance<=1.05&&ahead>=-.16&&Math.abs(b.x+dx*1.35)<FIELD_X-.15&&Math.abs(b.z+dz*1.35)<FIELD_Z-.15){this.v438RecordTouch(i);clear(b);');
 // Stop the remainder of a simulation tick after an offside call made by ball movement/contact.
 replace('this.moveBall(dt);this.resolveWallBlock(dt);','this.moveBall(dt);if(this.v438Replay)return;this.resolveWallBlock(dt);');
 replace('this.resolveKeepers(dt);this.checkPossession(dt);this.keeperRelease(dt);','this.resolveKeepers(dt);if(this.v438Replay)return;this.checkPossession(dt);if(this.v438Replay)return;this.keeperRelease(dt);');
 // Use the existing 3D renderer, with a special fixed camera only during the decision replay.
 replace("const setpiece=this.restart&&['freekick','penalty'].includes(this.restart.type)?this.restart:this.setpieceFlightCam;","const offside=this.v438Replay;const setpiece=!offside&&!this.restart?.indirect?(this.restart&&['freekick','penalty'].includes(this.restart.type)?this.restart:this.setpieceFlightCam):null;");
 replace('const cam=setpiece?','const cam=offside?{x:(offside.lineX+offside.attackerX)/2,y:35*scale,z:offside.centerZ+27*scale}:setpiece?');
 replace('const target=setpiece?','const target=offside?{x:(offside.lineX+offside.attackerX)/2,y:.2,z:offside.centerZ}:setpiece?');
 replace('this.r.begin(cam,target);this.renderPitch();if(focus&&this.software){',"this.r.begin(cam,target);this.renderPitch();if(offside){for(let z=-FIELD_Z;z<FIELD_Z;z+=3){const len=Math.min(3,FIELD_Z-z);this.r.draw('cube',offside.lineX,.065,z+len/2,.13,.045,len,color('#50ddff'));this.r.draw('cube',offside.attackerX,.075,z+len/2,.13,.045,len,color('#ff5369'));}}if(focus&&this.software){");
 replace('this.drawMinimap();this.r.flush?.();}',"if(offside){const p=this.players[offside.index];if(p){this.r.draw('cyl',p.x,.075,p.z,1.9,.04,1.9,color('#ff5369'));this.r.draw('cube',p.x,3.35,p.z,.48,.20,.48,color('#ff5369'),PI/4);}}this.drawMinimap();this.r.flush?.();}");
 replace('window.LegacyMatch=MatchGame;',METHODS+'\nwindow.LegacyMatch=MatchGame;');
 return source;
}
const METHODS=String.raw`// Shared V43.8 Law 11 state (metres; simulation positions, not later receiver positions).
{
 const proto=MatchGame.prototype,old={};
 for(const k of ['kickPass','v41Loft','releaseShot','v41Direct','receiveBall','clearBallForTackle','keeperRelease','resolveKeepers','resolveWallBlock','beginRestart','startKickoff','takeRestart','placeWallAndGoalkeeper','action','tick','checkPossession','checkGoalAndOut','render','stop'])old[k]=proto[k];
 const EPS=.05,exempt=new Set(['throwin','corner','goalkick']);
 const direction=(g,team)=>{const x=g.players[team*11]?.homeX;return Number.isFinite(x)&&Math.abs(x)>1?-Math.sign(x):team===0?1:-1;};
 const line=(g,team)=>{const side=direction(g,team),opponents=g.players.filter(p=>p.team!==team).map(p=>p.x*side).sort((a,b)=>b-a);return {side,limit:Math.max(0,g.ball.x*side,opponents[1]??FIELD_X)};};
 const marked=(g,p)=>{const {side,limit}=line(g,p.team);return g.players.map((q,i)=>({q,i})).filter(({q})=>q!==p&&q.team===p.team&&q.x*side>limit+EPS).map(({i})=>i);};
 const frame=g=>({t:g.seconds,ball:{x:g.ball.x,y:g.ball.y,z:g.ball.z,spin:g.ball.spin,owner:g.ball.owner,v41Rotation:g.ball.v41Rotation||0},cameraX:g.cameraX,cameraZ:g.cameraZ,players:g.players.map(p=>({x:p.x,z:p.z,vx:p.vx,vz:p.vz,face:p.face,anim:p.anim,diveTimer:p.diveTimer,diveDirection:p.diveDirection,diveHeight:p.diveHeight,slide:p.slide?{...p.slide}:null,standTackle:p.standTackle?{...p.standTackle}:null,v41Pose:p.v41Pose?{...p.v41Pose}:null}))});
 const capture=(g,i,excluded=false)=>{const p=g.players[i];if(!p||excluded)return null;const indices=marked(g,p);if(!indices.length)return null;const {side,limit}=line(g,p.team);return {team:p.team,kicker:i,indices,lineX:limit*side,frame:frame(g)};};
 const commit=(g,f)=>{g.v438Phase=f;};
 const otherTouch=(g,i)=>{if(g.v438Indirect&&i!==g.v438Indirect.kicker)g.v438Indirect=null;};
 const reset=g=>{g.v438Phase=null;g.v438Indirect=null;g.v438Replay=null;};
 proto.v41Offside=function(p){return marked(this,p);};
 proto.v438SupportX=function(p,x){const {side,limit}=line(this,p.team);const buffer=.55+Math.max(0,p.vx*side)*.10;return Math.min(x*side,Math.max(-1,limit-buffer))*side;};
 // Snapshot once per actual release, including a delayed powershot at release, not at input.
 proto.kickPass=function(...args){const i=this.ball.owner,f=capture(this,i);const r=old.kickPass.apply(this,args);if(i!==null&&this.ball.owner===null&&this.ball.from===i&&!this.restart&&!this.v438Replay){otherTouch(this,i);commit(this,f);}return r;};
 proto.v41Loft=function(through,power,p,target=null,excluded=false){const i=this.players.indexOf(p),f=capture(this,i,excluded);const r=old.v41Loft.call(this,through,power,p,target,excluded);if(r&&this.ball.owner===null&&!this.v438Replay){otherTouch(this,i);commit(this,f);}return r;};
 proto.releaseShot=function(i,...args){if(i==null||this.ball.owner!==i)return old.releaseShot.call(this,i,...args);if(this.v41OffsideTouch(i))return;const f=capture(this,i),r=old.releaseShot.call(this,i,...args);if(this.ball.owner===null&&!this.v438Replay){otherTouch(this,i);commit(this,f);}return r;};
 proto.v41Direct=function(p,...args){const i=this.players.indexOf(p);if(this.v41OffsideTouch(i))return true;const save=this.v438Phase?.team!==undefined&&this.v438Phase.team!==p.team&&this.v438GoalBound(p.team),f=save?null:capture(this,i),r=old.v41Direct.call(this,p,...args);if(r&&!this.v438Replay){otherTouch(this,i);if(!save)commit(this,f);}return r;};
 // A freely rolling sprint self-touch is also a teammate's touch; observe the release only, never alter ball control.
 proto.v438RecordTouch=function(i){otherTouch(this,i);commit(this,capture(this,i));};
 proto.receiveBall=function(i){if(this.restart||this.v438Replay||this.v41OffsideTouch(i))return;const r=old.receiveBall.call(this,i);if(this.ball.owner===i){otherTouch(this,i);commit(this,null);}return r;};
 proto.keeperRelease=function(...args){const i=this.ball.owner,f=(i===0||i===11)?capture(this,i):null,r=old.keeperRelease.apply(this,args);if((i===0||i===11)&&this.ball.owner===null&&this.ball.from===i){otherTouch(this,i);commit(this,f);}return r;};
 // Tackles are deliberate when taking a controlled or readily playable ball.
 // High-speed/airborne reflex contacts and wall blocks are deflections, not resets.
 proto.clearBallForTackle=function(p,...args){const i=this.players.indexOf(p);if(this.restart||this.v438Replay||this.v41OffsideTouch(i))return;const b=this.ball,controlled=b.owner!==null,deliberate=controlled||(b.y<1.05&&Math.hypot(b.vx,b.vy,b.vz)<19&&!this.v438GoalBound(p.team));const newTouch=deliberate||this.v438Phase?.team===p.team,f=newTouch?capture(this,i):null,r=old.clearBallForTackle.call(this,p,...args);otherTouch(this,i);if(newTouch)commit(this,f);return r;};
 proto.v438GoalBound=function(team){const b=this.ball,x=-direction(this,team)*FIELD_X;if(b.owner!==null||Math.abs(b.vx)<.1||b.vx*(x-b.x)<=0)return false;const t=(x-b.x)/b.vx;return t>=0&&t<1.5&&Math.abs(b.z+b.vz*t)<4&&b.y+Math.max(0,b.vy)*Math.min(t,.15)<2.8;};
 proto.resolveKeepers=function(...args){if(this.restart||this.v438Replay||this.v438Interference())return;const before=[...this.saves],r=old.resolveKeepers.apply(this,args);if(this.saves[0]!==before[0]||this.saves[1]!==before[1]){otherTouch(this,this.lastTouchPlayer);if(this.ball.owner!==null)commit(this,null);}return r;};
 proto.resolveWallBlock=function(...args){if(this.restart||this.v438Replay)return;const w=this.wallContext,was=w?.active,r=old.resolveWallBlock.apply(this,args);if(was&&!w.active&&this.lastTouchPlayer!==undefined)otherTouch(this,this.lastTouchPlayer);return r;};
 // Interference is deliberately conservative: actual close challenge/obstruction or
 // a player in the goalkeeper's sight line on a goal-bound ball. Mere position never whistles.
 proto.v438Interference=function(){const f=this.v438Phase,b=this.ball;if(!f||b.owner!==null||this.restart||this.goalFlow||this.v438Replay)return false;
  const opponents=this.players.filter(q=>q.team!==f.team);
  for(const i of f.indices){const p=this.players[i];if(!p)continue;
   for(const q of opponents){
    const pd=dist(p,b),qd=dist(q,b),pq=dist(p,q);
    if(b.y<1.65&&pd<1.55&&qd<1.85&&pq<1.25){
     const chasing=(p.vx*(b.x-p.x)+p.vz*(b.z-p.z))>.45,blocked=(q.vx*(p.x-q.x)+q.vz*(p.z-q.z))>.45;
     if(p.slide||p.standTackle||chasing||blocked)return this.v41OffsideTouch(i);
    }
    if(q.index===0&&this.v438GoalBound(q.team)&&pd>1.3&&pq<5.0){
     const dx=b.x-q.x,dz=b.z-q.z,d2=dx*dx+dz*dz;if(d2<.01)continue;
     const t=((p.x-q.x)*dx+(p.z-q.z)*dz)/d2,perp=Math.hypot(p.x-q.x-dx*t,p.z-q.z-dz*t);
     if(t>.06&&t<.95&&perp<.48&&b.y<2.6)return this.v41OffsideTouch(i);
    }
   }
  }return false;
 };
 proto.v41OffsideTouch=function(i){const f=this.v438Phase,p=this.players[i];if(!f||!p||!f.indices.includes(i)||this.restart||this.goalFlow||this.v438Replay)return false;
  const x=p.x,z=p.z,team=1-p.team,at=f.frame.players[i];
  const replay={id:(this.v438Serial=(this.v438Serial||0)+1),team:p.team,index:i,lineX:f.lineX,attackerX:at.x,centerZ:clamp((at.z+f.frame.ball.z)/2,-FIELD_Z+12,FIELD_Z-12),elapsed:0,duration:2.5,frame:f.frame};
  this.v438Awarding=true;try{this.beginRestart('freekick',team,x,z);}finally{this.v438Awarding=false;}
  if(!this.restart)return false;
  this.restart.indirect=true;this.v438Replay=replay;this.callbacks.onRestart?.(null,team);
  // Existing referee sound/UI callback, without incrementing foul or card statistics.
  this.callbacks.onFoul?.({type:'offside',team,x,z});this.updateHUD();return true;
 };
 for(const k of ['beginRestart','startKickoff'])proto[k]=function(...args){reset(this);return old[k].apply(this,args);};
 proto.placeWallAndGoalkeeper=function(...args){if(this.v438Awarding)return;return old.placeWallAndGoalkeeper.apply(this,args);};
 proto.takeRestart=function(through=false,power=.65,shot=false,swipe=''){if(this.v438Replay)return;const r=this.restart;if(!r)return old.takeRestart.call(this,through,power,shot,swipe);
  const f=capture(this,r.index,exempt.has(r.type));const out=old.takeRestart.call(this,through,power,r.indirect?false:shot,swipe);
  if(!this.restart&&this.ball.owner===null){commit(this,f);if(r.indirect)this.v438Indirect={team:r.team,kicker:r.index};}return out;
 };
 proto.checkPossession=function(...args){if(this.restart||this.v438Replay||this.v438Interference())return;return old.checkPossession.apply(this,args);};
 proto.checkGoalAndOut=function(...args){if(this.restart||this.v438Replay||this.v438Interference())return;
  const b=this.ball,r=this.v438Indirect;if(r&&Math.abs(b.x)>FIELD_X&&Math.abs(b.z)<3.66&&b.y<2.44){
   const side=Math.sign(b.x),attacking=direction(this,r.team)===side;
   this.beginRestart(attacking?'goalkick':'corner',1-r.team,side*(attacking?FIELD_X-5.5:FIELD_X-.3),attacking?clamp(b.z*.25,-7,7):(Math.sign(b.z)||1)*(FIELD_Z-.3));return;
  }
  return old.checkGoalAndOut.apply(this,args);
 };
 proto.action=function(...args){if(this.v438Replay)return;return old.action.apply(this,args);};
 proto.tick=function(dt){const r=this.v438Replay;if(r){r.elapsed+=dt;if(r.elapsed+1e-8>=r.duration){this.v438Replay=null;this.callbacks.onRestart?.('indirect',this.restart.team);this.updateHUD();}return;}return old.tick.call(this,dt);};
 // Use the same frozen kick frame for offline rendering and canonical online snapshots.
 proto.v438VisualPlayer=function(i){const p=this.players[i],f=this.v438Replay?.frame;return f?{...p,...f.players[i],wallJump:0,skill:null,skillOffsetX:0,skillOffsetZ:0}:p;};
 proto.v438VisualBall=function(){const f=this.v438Replay?.frame;return f?{...this.ball,...f.ball,owner:null,vx:0,vy:0,vz:0,v41Flight:null,v41Loose:null}:this.ball;};
 proto.v438ReplayPacket=function(){const r=this.v438Replay;if(!r)return null;const {frame,...packet}=r;return packet;};
 const overlay=(g,visible)=>{const root=document.getElementById?.('match-root');if(!root?.appendChild||!document.createElement)return;
  let el=document.getElementById('v438-offside');if(!el&&visible){el=document.createElement('div');el.id='v438-offside';el.setAttribute('role','status');el.innerHTML='<strong>ABSEITS</strong><span>ZEITPUNKT DER BALLABGABE · INDIREKTER FREISTOSS</span><small><b class="v438-blue">━</b> ABSEITSLINIE &nbsp; <b class="v438-red">━</b> ANGREIFER</small>';root.appendChild(el);}if(el)el.hidden=!visible;
 };
 proto.render=function(...args){const r=this.v438Replay;overlay(this,!!r);if(!r?.frame)return old.render.apply(this,args);
  const p=this.players.map(q=>({...q})),b={...this.ball},replay=this.replayData,cx=this.cameraX,cz=this.cameraZ;
  try{this.replayData={frames:[r.frame],duration:1};this.applyReplayFrame(0);for(let i=0;i<this.players.length;i++)Object.assign(this.players[i],this.v438VisualPlayer(i));Object.assign(this.ball,this.v438VisualBall());return old.render.apply(this,args);}
  finally{for(let i=0;i<p.length;i++)Object.assign(this.players[i],p[i]);Object.assign(this.ball,b);this.replayData=replay;this.cameraX=cx;this.cameraZ=cz;}
 };
 proto.stop=function(...args){overlay(this,false);return old.stop.apply(this,args);};
}
`;
export function patchV438UI(html){
 const replace=(a,b)=>{if(!html.includes(a))throw Error('V43.8 UI anchor mismatch: '+a.slice(0,100));html=html.replace(a,b);};
 replace("const titles={kickoff:'ANSTOSS'","const titles={indirect:'INDIREKTER FREISTOSS',kickoff:'ANSTOSS'");
 replace('</head>','<style>#v438-offside{position:absolute;z-index:90;pointer-events:none;top:15%;left:50%;transform:translateX(-50%);background:rgba(9,17,26,.94);color:#fff;border:1px solid #53677d;padding:12px 22px;text-align:center;min-width:220px;border-radius:8px;box-shadow:0 6px 25px #0007}#v438-offside[hidden]{display:none}#v438-offside strong{display:block;font-size:clamp(22px,5vw,36px);letter-spacing:.13em}#v438-offside span,#v438-offside small{display:block;font-size:10px;letter-spacing:.08em;margin-top:5px}.v438-blue{color:#50ddff}.v438-red{color:#ff5369}</style></head>');
 return html;
}
