// V46.5 match facts: observe existing shared simulation events, never award anything.
export function patchV465Stats(source){
 const replace=(a,b,count=1)=>{if(source.split(a).length!==count+1)throw Error('V46.5 stats anchor: '+a.slice(0,90));source=source.split(a).join(b);};
 replace("this.playerMetrics=Array.from({length:22},()=>({passes:0,shots:0,goals:0,receives:0,distance:0}));",
 "this.playerMetrics=Array.from({length:22},()=>({passes:0,shots:0,goals:0,receives:0,distance:0,completedPasses:0,tackles:0,interceptions:0,assists:0,saves:0,fouls:0}));this.v465MatchStats={shotsOnTarget:[0,0],tackles:[0,0],interceptions:[0,0],corners:[0,0],offsides:[0,0]};this.v465LastPass=null;");
 replace("this.callbacks.onTackle?.(p.team,'ball');","this.v465MatchStats.tackles[p.team]++;if(this.playerMetrics[this.players.indexOf(p)])this.playerMetrics[this.players.indexOf(p)].tackles++;this.v465LastPass=null;this.callbacks.onTackle?.(p.team,'ball');",2);
 replace("this.fouls[tackler.team]++;","this.fouls[tackler.team]++;if(this.playerMetrics[this.players.indexOf(tackler)])this.playerMetrics[this.players.indexOf(tackler)].fouls++;");
 replace("const complete=b.passFromTeam===p.team;",
 "const complete=b.passFromTeam===p.team,passer=b.from;if(complete&&passer!==index&&this.players[passer]?.team===p.team){if(this.playerMetrics[passer])this.playerMetrics[passer].completedPasses++;this.v465LastPass={team:p.team,passer,receiver:index};}else{if(b.passFromTeam!==null&&b.passFromTeam!==undefined&&b.passFromTeam!==p.team){this.v465MatchStats.interceptions[p.team]++;if(this.playerMetrics[index])this.playerMetrics[index].interceptions++;}this.v465LastPass=null;}");
 replace("this.restart={type,team,index,x,z,elapsed:0,aimZ:0};","this.restart={type,team,index,x,z,elapsed:0,aimZ:0};if(type==='corner')this.v465MatchStats.corners[team]++;this.v465LastPass=null;");
 replace("this.callbacks.onFoul?.({type:'offside',team,x,z});","this.v465MatchStats.offsides[1-team]++;this.callbacks.onFoul?.({type:'offside',team,x,z});");
 replace("b.shotPhysics=null;b.spin=0;\n   this.lastTouchTeam=p.team;this.lastTouchPlayer=i;this.saves[p.team]++;",
 "const shot=this.lastShotData;if(shot&&shot.team!==p.team&&!shot.v465OnTarget){const tx=p.team===0?-FIELD_X:FIELD_X;const t=(tx-b.x)/(b.vx||1);if(t>=0&&t<1.6&&Math.abs(b.z+b.vz*t)<3.66&&Math.max(.23,b.y+b.vy*t-7.6*t*t)<2.44){shot.v465OnTarget=true;this.v465MatchStats.shotsOnTarget[shot.team]++;}}this.v465LastPass=null;b.shotPhysics=null;b.spin=0;\n   this.lastTouchTeam=p.team;this.lastTouchPlayer=i;this.saves[p.team]++;if(this.playerMetrics[i])this.playerMetrics[i].saves++;");
 replace("this.score[team]++;if(this.playerMetrics[scorer])this.playerMetrics[scorer].goals++;",
 "this.score[team]++;if(shot&&!shot.v465OnTarget){shot.v465OnTarget=true;this.v465MatchStats.shotsOnTarget[team]++;}if(this.playerMetrics[scorer])this.playerMetrics[scorer].goals++;if(this.v465LastPass?.team===team&&this.v465LastPass.receiver===scorer&&this.playerMetrics[this.v465LastPass.passer])this.playerMetrics[this.v465LastPass.passer].assists++;this.v465LastPass=null;");
 replace("this.active=team===0?idx:this.closestHomeToBall();","this.v465LastPass=null;this.active=team===0?idx:this.closestHomeToBall();",source.includes("this.active=team===0?idx:this.closestHomeToBall();")?1:0);
 // Online startKickoff uses its two-controller assignment; reset the same assist state.
 if(source.includes("for(let side=0;side<2;side++)this.controllers[side].active=team===side?idx:this.closestHomeToBall(side);"))
 replace("for(let side=0;side<2;side++)this.controllers[side].active=team===side?idx:this.closestHomeToBall(side);","this.v465LastPass=null;for(let side=0;side<2;side++)this.controllers[side].active=team===side?idx:this.closestHomeToBall(side);");
 replace("highlights:[...this.highlights]});}","highlights:[...this.highlights],v465MatchStats:JSON.parse(JSON.stringify(this.v465MatchStats))});}");
 replace("this.celebrationTimer=0;this.v440Reaction.kind='limbs';this.v440Reaction.duration=LIMBS;","this.celebrationTimer=0;this.v440Reaction.kind='limbs';this.v440Reaction.duration=LIMBS;const clip=this.highlights.at(-1);if(clip&&clip.scorer===scorer&&clip.team===team&&!clip.kind)clip.limbs={...this.goalFlow,score:[...this.score]};");
 // Use the existing rolling replay buffer for actual non-goal highlights.
 replace("this.lastTouchTeam=p.team;this.lastTouchPlayer=i;this.saves[p.team]++;if(this.playerMetrics[i])this.playerMetrics[i].saves++;",
 "this.lastTouchTeam=p.team;this.lastTouchPlayer=i;this.saves[p.team]++;if(this.playerMetrics[i])this.playerMetrics[i].saves++;if(!this.__v46PenaltyShootout)this.v465RecordHighlight('save',p.team,i,shot);");
 replace("const h=best,nx=h.x||0,ny=h.y||0,nz=h.z||0,t=h.t;",
 "const h=best,nx=h.x||0,ny=h.y||0,nz=h.z||0,t=h.t;if(h.kind!=='player'&&this.lastShotData&&!this.__v46PenaltyShootout)this.v465RecordHighlight(h.kind,this.lastShotData.team,this.lastShotData.player,this.lastShotData);");
 replace("const defendingTeam=endSide>0?1:0;","const chance=this.lastShotData;if(chance&&Math.abs(b.z)<5.2&&b.y<3.6&&!this.__v46PenaltyShootout)this.v465RecordHighlight('chance',chance.team,chance.player,chance);const defendingTeam=endSide>0?1:0;");
 replace("window.LegacyMatch=MatchGame;",String.raw`
 MatchGame.prototype.v465RecordHighlight=function(kind,team,actor,shot){
  const key=kind+':'+team+':'+actor+':'+(shot?.when??Math.floor(this.seconds));
  if(this.v465HighlightKey===key||!this.replayHistory?.length||this.goalFlow||this.restart)return;
  this.v465HighlightKey=key;this.captureReplayFrame(0,true);
  const frames=this.replayHistory.slice(-65);if(frames.length<3)return;
  const p=this.players[actor];
  this.highlights.push({kind,team,scorer:actor,scorerName:p?.info?.last||'SPIELER',minute:Math.max(1,Math.floor(this.seconds/this.halfSeconds*45)),metres:shot?.distance??0,speedKmh:shot?.speedKmh??0,duration:Math.min(6,Math.max(2,frames.length*.05/.68)),frames});
  if(this.highlights.length>14)this.highlights.shift();
 };
 window.LegacyMatch=MatchGame;`);
 return source;
}
