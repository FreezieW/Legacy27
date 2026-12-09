// V48 development candidate: attacking decisions and run persistence only.
// Selected only by the V48.0 version dispatcher; older replay engines stay unchanged.
export function patchV48Attack(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V48 attack anchor: '+a.slice(0,100));source=source.replace(a,()=>b);};
 const a=source.indexOf('if(p.team===1){p.aiTimer-=dt;'),b=source.indexOf('if(false){p.aiTimer-=dt;');
 const start=a>=0?a:b,endText='destX=side*(FIELD_X-4.2);destZ=clamp(p.z*.5,-15,15);',end=source.indexOf(endText,start);
 if(start<0||end<start||end-start>1200)throw Error('V48 carrier anchor');
 source=source.slice(0,start)+'const v48Carrier=this.v48Carrier(p,b,dt);destX=v48Carrier.x;destZ=v48Carrier.z;'+source.slice(end+endText.length);
 // Preserve a committed route until the next clear phase change. A player
 // should not be sent back just because pressure briefly crosses a threshold.
 replace("||now>r.until||(!canPass&&nearest<1.10)||px>r.endX-.9", "||now>r.until||(px>r.endX-.9&&Math.abs(p.z-r.z)<1.6)");
 replace("now-r.offsideSince>.66+.22*statUnit(p,'SHO')","now-r.offsideSince>.80+.22*statUnit(p,'SHO')");
 // Don't override a committed entry/depth run with the continuously moving
 // supplementary V47 wide-support target.
 replace("if(run&&q.v4665Run?.phase==='return')return run;","if(run&&['entry','depth','return'].includes(q.v4665Run?.phase))return run;");
 replace('window.LegacyMatch=MatchGame;','('+attackRuntime.toString()+')();\nwindow.LegacyMatch=MatchGame;');
 return source;
}
function attackRuntime(){
 const proto=MatchGame.prototype,oldPlan=proto.v4665PlanRuns,oldTarget=proto.v4665RunTarget,oldAim=proto.aimShot;
 const side=t=>t===0?1:-1,ix=(g,p)=>g.players.indexOf(p);
 function clearance(ax,az,bx,bz,enemies){
  const dx=bx-ax,dz=bz-az,d2=dx*dx+dz*dz||1;let min=9;
  for(const q of enemies){const f=((q.x-ax)*dx+(q.z-az)*dz)/d2;if(f<.08||f>1.02)continue;min=Math.min(min,Math.hypot(q.x-ax-dx*f,q.z-az-dz*f));}
  return min;
 }
 function gap(x,z,enemies){let d=12;for(const q of enemies)d=Math.min(d,Math.hypot(q.x-x,q.z-z));return d;}
 function quality(x,z,s,k,enemies){
  const d=Math.hypot(FIELD_X-s*x,z),angle=Math.abs(Math.atan2(z,Math.max(1,FIELD_X-s*x)));
  const left=clearance(x,z,s*FIELD_X,-2.5,enemies),right=clearance(x,z,s*FIELD_X,2.5,enemies);
  const a=left+.45*Math.abs(k.z+2.5),b=right+.45*Math.abs(k.z-2.5),aim=a>b?-.68:.68;
  const lane=a>b?left:right;
  return {value:clamp((34-d)*.27,0,8.5)-angle*2.9+Math.min(lane,3)*.65+Math.min(4,Math.abs((aim<0?-2.5:2.5)-k.z))*.42,aim,lane,d};
 }
 proto.aimShot=function(q,power){
  const a=oldAim.call(this,q,power),aim=q.v48AiAim;
  if(!Number.isFinite(aim)||this.restart)return a;
  const sign=side(q.team),targetZ=aim*3.22;
  return {...a,targetZ,distance:Math.max(1.5,Math.hypot(sign*FIELD_X-this.ball.x,targetZ-this.ball.z)),sideAim:aim,assisted:true};
 };
 // Score actual tactical alternatives using current visible positions. No
 // random choice, hidden input, artificial speed boost or forced shot result.
 proto.v48AttackOptions=function(p,b){
  const s=side(p.team),own=ix(this,p),enemies=this.players.filter(q=>q.team!==p.team&&q.index!==0),keeper=this.players[(1-p.team)*11],pressure=gap(p.x,p.z,enemies);
  const offside=new Set(this.v41Offside(p)),ax=p.x*s;
  const history=this.v48AttackHistory?.team===p.team?this.v48AttackHistory:null;
  const recent=history&&this.seconds-history.at<4?history:null;
  const options=[];
  for(const offset of [-9,-4,0,4,9]){
   const x=s*clamp(ax+(pressure<2?4:8),-FIELD_X+4,FIELD_X-3),z=clamp(p.z+offset,-FIELD_Z+3,FIELD_Z-3);
   const clear=clearance(p.x,p.z,x,z,enemies),space=gap(x,z,enemies),forward=(x-p.x)*s;
   const val=forward*.22+Math.min(clear,4)*.95+Math.min(space,6)*.42-Math.abs(offset)*.075+(ax>40?quality(x,z,s,keeper,enemies).value*.22:0);
   options.push({kind:'dribble',x,z,score:val-(pressure<1.7?1.5:0)});
  }
  for(const q of this.players){
   const i=ix(this,q);if(q.team!==p.team||q===p||q.index===0||offside.has(i))continue;
   const d=dist(q,b),forward=(q.x-p.x)*s;if(d<3||d>55)continue;
   const lane=clearance(b.x,b.z,q.x,q.z,enemies),room=gap(q.x,q.z,enemies);
   const repetition=recent?.from===i&&recent?.to===own?2.0:recent?.to===i?1.2:0;
   const support=clamp(forward/8,-1.7,2.8)+Math.min(room,8)*.46+Math.min(lane,4)*.60-d*.044+(pressure<2.8?1.3:0)-repetition;
   const future=quality(q.x,q.z,s,keeper,enemies),current=quality(p.x,p.z,s,keeper,enemies);
   const switchSide=Math.abs(q.z-p.z)>28&&Math.abs(q.z)>10;
   const cutback=ax>FIELD_X-12&&Math.abs(p.z)>8&&forward<-2&&Math.abs(q.z)<11;
   const wide=Math.abs(p.z)>15&&ax>FIELD_X-34&&q.x*s>FIELD_X-25&&Math.abs(q.z)<15;
   if(lane>1.05)options.push({kind:cutback?'cutback':switchSide?'switch':'pass',target:i,score:support+(cutback?2.8:0)+(switchSide?Math.min(2,room*.24):0)+clamp((future.value-current.value)*.30,-1,2.5)});
   const route=q.v4665Run,runner=(route&&['entry','depth'].includes(route.phase))||q.vx*s>3.0;
   if(runner&&forward>2&&d<38){
    const tx=clamp(q.x+s*5,-FIELD_X+3,FIELD_X-3),tz=clamp(q.z+q.vz*.45,-FIELD_Z+3,FIELD_Z-3),deep=gap(tx,tz,enemies),flight=clearance(b.x,b.z,tx,tz,enemies);
    if(flight>1.5&&deep>2)options.push({kind:'through',target:i,score:support+1.4+Math.min(deep,7)*.28});
    if(flight<1.5&&deep>3.4&&d>13)options.push({kind:'loftThrough',target:i,score:support+1.7+Math.min(deep,7)*.30});
   }
   if(wide&&d>10&&room>2.3)options.push({kind:'cross',target:i,score:support+2.1+future.value*.12-(lane>2.8?1.1:0)});
   if(switchSide&&lane<1.4&&room>4&&d<51)options.push({kind:'loftSwitch',target:i,score:support+2.2});
  }
  const shot=quality(p.x,p.z,s,keeper,enemies),depth=FIELD_X-keeper.x*s;
  if(shot.d<33&&shot.lane>1.1){
   const face=Math.sin(p.face)*s,fit=shot.value+clamp(face,0,1)*.8-Math.max(0,2.4-pressure)*1.1;
   let variant='normal',power=.57;
   if(depth>6&&shot.d>7&&shot.d<21){variant='chip';power=.65;}
   else if(shot.d<13&&Math.abs(keeper.z-shot.aim*3.22)>2.0){variant='lowDriven';power=.65;}
   else if(shot.d>17&&Math.abs(p.z)>5&&shot.lane>2.2){variant='finesse';power=.66;}
   else if(shot.d>21&&shot.lane>2.8){variant='normal';power=.78;}
   options.push({kind:'shot',variant,power,aim:shot.aim,score:fit});
  }
  options.sort((a,b)=>b.score-a.score||(a.target??-1)-(b.target??-1));
  return options;
 };
 proto.v48Carrier=function(p,b,dt){
  const s=side(p.team),fallback={x:s*(FIELD_X-4.2),z:clamp(p.z*.5,-15,15)};
  // Online has two human-controlled sides. Never make autonomous actions
  // for either user, or the user's offline team.
  if(this.controllers||p.team!==1||this.restart||this.goalFlow||this.pendingShot)return fallback;
  if(b.owner!==ix(this,p))return fallback;
  let plan=p.v48AttackPlan;
  if(plan&&this.seconds<plan.until)return plan.dest;
  const opts=this.v48AttackOptions(p,b),choice=opts[0],dribble=opts.find(o=>o.kind==='dribble')||fallback;
  const dest={x:dribble.x,z:dribble.z};
  p.v48AttackPlan={until:this.seconds+.30,dest};
  if(!choice||choice.kind==='dribble')return dest;
  if(choice.kind==='shot'){
   const swipe=choice.variant==='chip'?'up':choice.variant==='finesse'?'down':choice.variant==='lowDriven'?'right':'';
   p.v48AiAim=choice.aim;
   try{this.kickShot(choice.power,swipe);}finally{delete p.v48AiAim;}
  }else{
   const q=this.players[choice.target];if(!q||q.team!==p.team)return dest;
   if(['loftThrough','loftSwitch','cross'].includes(choice.kind))this.v41Loft(choice.kind==='loftThrough',.64,p,q);
   else{
    const original=this.pickPassTarget,had=Object.hasOwn(this,'pickPassTarget');
    this.pickPassTarget=()=>q;
    try{this.kickPass(choice.kind==='through',.58,'');}
    finally{if(had)this.pickPassTarget=original;else delete this.pickPassTarget;}
   }
   if(b.owner===null)this.v48AttackHistory={team:p.team,from:ix(this,p),to:choice.target,kind:choice.kind,at:this.seconds};
  }
  return dest;
 };
 // Keep the intended receiving route through a legal pass flight. Defensive
 // field-player decisions are not modified; the existing pass-target and aerial
 // overrides still drive the actual receiver.
 proto.v4665PlanRuns=function(b,team){
  if(!this.restart&&!this.goalFlow&&b.owner===null&&b.passTarget!=null&&b.passFromTeam===this.v4665Attack?.team){
   const q=this.players[b.passTarget],state=q?.v4665Run;
   if(q&&q.team===b.passFromTeam&&!b.v41Flight?.offside?.includes(b.passTarget)){
    for(const a of this.players){if(a!==q)a.v4665Run=null;}
    if(state&&['entry','depth'].includes(state.phase))state.until=Math.max(state.until,this.seconds+.45);
    return;
   }
  }
  return oldPlan.call(this,b,team);
 };
 proto.v4665RunTarget=function(q){
  const active=q.v4665Run;
  if(active&&['entry','depth','return'].includes(active.phase)&&!this.v4662Human(q)){
   return {x:side(q.team)*(active.phase==='entry'?active.entryX:active.phase==='depth'?active.endX:active.x),z:active.z};
  }
  return oldTarget.call(this,q);
 };
}
