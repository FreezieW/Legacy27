// V46.5 candidate: shared, anchor-checked gameplay changes; no economy or physics edits.
export function patchV465Engine(source){
 const replace=(a,b,count=1)=>{if(source.split(a).length!==count+1)throw Error('V46.5 anchor mismatch: '+a.slice(0,100));source=source.split(a).join(b);};
 // V46.5.1: halve the previous increase around 80 PAC; preserve original floor and stamina.
 replace('const pace=3.70+4.65*Math.pow(t,1.42); // PAC 70 ≈5.2; PAC 90 ≈7.2',
 'const pace=Math.min(8.65,Math.max(3.70,(3.70+4.65*Math.pow(t,1.42))*(1+.15*(t-35/54))));');
 replace("2.5+5.8*statUnit(p,'DRI')+2.2*statUnit(p,'PAC')",
 "2.5+5.8*statUnit(p,'DRI')+3.1*statUnit(p,'PAC')-.9*35/54");
 replace("2.0+4.2*statUnit(p,'DRI')+1.7*statUnit(p,'PAC')",
 "2.0+4.2*statUnit(p,'DRI')+2.4*statUnit(p,'PAC')-.7*35/54");
 // Same gate for manual input, AI, and the canonical server action. No queued slide.
 replace('  // Prefer the ball carrier, then the loose ball, using analogue direction when given.',
 "  if(!Number.isFinite(b.x)||!Number.isFinite(b.z)||dist(p,b)>2.85||b.y>.95||(b.owner!==null&&this.players[b.owner]?.team===p.team))return false;\n  // Prefer the ball carrier, then the loose ball, using analogue direction when given.");
 // Secure possession, not a save rebound. AI distribution and other rules are unchanged.
 replace('  const b=this.ball;if(b.owner!==0&&b.owner!==11){this.keeperHold=0;return;}',
 "  const b=this.ball;if(b.owner!==0&&b.owner!==11){this.keeperHold=0;this.v465Keeper=null;return;}\n  const held=b.owner,keeper=this.players[held];\n  if(this.controllers||keeper.team===0){\n   const controller=this.controllers?.[keeper.team]||this;\n   if(this.v465Keeper!==held||this.keeperHold===0){keeper.vx=keeper.vz=0;controller.inputBuffer=null;this.v465Keeper=held;}\n   controller.active=held;this.keeperHold+=dt;return;\n  }");

 // Never turn a securely held human goalkeeper ball into an automatic sprint touch.
 replace("if(p.v41Sprint&&speed>3.0", "if(!(p.index===0&&(this.controllers||p.team===0))&&p.v41Sprint&&speed>3.0");
 // Goalkeeper positioning: angle-dependent line, bounded interception and retreat.
 // Do not touch v41KeeperContact, any body/hand shape or V46.4 sweep geometry.
 replace("const goalLine=goalX+(p.team===0?3.25:-3.25);",
 "const inward=p.team===0?1:-1;const goalDistance=Math.abs(b.x-goalX);const width=Math.abs(b.z);const narrow=clamp(width/Math.max(3,goalDistance),0,3);let depth=clamp(3.35-narrow*.85,1.25,3.35);const goalLine=goalX+inward*depth;");
 replace("const t=threat?(goalLine-b.x)/b.vx:-1;\n   const predictedZ=t>0&&t<2.1?b.z+b.vz*t:b.z;",
 "const predict=(line)=>{const ratio=(line-b.x)*.18/(b.vx||1);return ratio>0&&ratio<.91?-Math.log(1-ratio)/.18:-1;};let t=threat?predict(goalLine):-1;\n   let predictedZ=t>0&&t<2.8?b.z+b.vz*(1-Math.exp(-.18*t))/.18:b.z;");
 replace("destX=goalLine+(oppHasBall&&ballInBox?(p.team===0?1.25:-1.25):0);\n   destZ=clamp(lerp(b.z*.18,predictedZ,threat?.95:ballInBox?.74:.36),-3.6,3.6);",
 "destX=goalLine;destZ=clamp(b.z*(.32+.25*narrow),-3.05,3.05);\n   if(threat&&t>0&&t<2.8){const height=b.y+b.vy*t-7.6*t*t;if(b.vy>1&&height>1.92&&goalDistance>2.2){destX=goalX+inward*1.35;t=predict(destX);predictedZ=t>0?b.z+b.vz*(1-Math.exp(-.18*t))/.18:b.z;}destZ=clamp(predictedZ,-3.50,3.50);}\n   else if(oppHasBall&&ballInBox){const carrier=this.players[b.owner],gap=dist(carrier,b),toward=-inward*carrier.vx;const defenders=this.players.filter(q=>q.team===p.team&&q.index!==0);const cover=defenders.some(q=>(q.x-goalX)*inward<(carrier.x-goalX)*inward&&Math.abs(q.z-carrier.z)<4.0&&dist(q,carrier)<8);const intercept=dist(p,b)/Math.max(6,10.8+(p.info.stats.REF||73)/100*4.4);const carrierTime=goalDistance/Math.max(4,toward+2);if(!cover&&width<8&&goalDistance>5&&goalDistance<17&&gap<1.6&&toward>1.8&&intercept<carrierTime*.88){const rush=clamp(goalDistance*.53,4.0,9.5);destX=goalX+inward*rush;destZ=clamp(carrier.z*.72,-5.5,5.5);}}");
 replace("if(dx<5.1&&dx>2.45&&p.diveTimer<=0){\n    p.diveTotal=.88;p.diveTimer=.88;p.diveDirection=Math.sign(b.z-p.z)||1;",
 "const impactTime=dx/Math.max(5,Math.abs(b.vx)),impactZ=b.z+b.vz*impactTime,impactGap=Math.abs(impactZ-p.z);\n   if(dx<4.2&&dx>1.1&&p.diveTimer<=0&&impactGap>.47&&impactGap<1.45){\n    p.diveTotal=.88;p.diveTimer=.88;p.diveDirection=Math.sign(impactZ-p.z)||1;");
 replace("const success=clamp(.34+reaction*.42-Math.max(0,Math.abs(b.vx)-30)*.0045,.34,.79);",
 "const success=clamp(.38+reaction*.46-Math.max(0,Math.abs(b.vx)-30)*.005,.34,.84);");

 // Open-play dispersion: continuous error around the actual aimed point. Preserve launch
 // power, existing special-shot variants, spin, assist toward the chosen (possibly missed)
 // target, and V46.4 gravity/contact/rolling. Set-piece aim is intentionally unchanged.
 replace('  let targetZ=aim.targetZ+rand(-spread,spread);',
 "  const openPlay=variant!=='penalty'&&variant!=='freekick';\n  const gx=aim.side*FIELD_X-b.x,gz=aim.targetZ-b.z,gd=Math.hypot(gx,gz)||1;\n  const face=Math.sin(p.face)*gx/gd+Math.cos(p.face)*gz/gd;\n  const run=Math.hypot(p.vx,p.vz),pressure=this.players.reduce((sum,q)=>q.team!==p.team&&q.index!==0?sum+clamp(1-dist(p,q)/3.2,0,1):sum,0);\n  const angle=Math.abs(Math.atan2(b.z,Math.max(1,Math.abs(gx))));\n  const foot=String(p.info?.preferredFoot||p.info?.foot||'').toLowerCase();\n  const weak=Number(p.info?.weakFoot),lateral=(Math.cos(p.face)*gx-Math.sin(p.face)*gz)/gd;\n  const wrongFoot=(foot==='left'||foot==='links')?lateral>.25:(foot==='right'||foot==='rechts')?lateral<-.25:false;\n  const weakPenalty=wrongFoot&&Number.isFinite(weak)&&weak>=1&&weak<=5?(5-weak)*.12:0;\n  const difficulty=1+.22*angle+.26*Math.max(0,1-face)+.045*run+.20*Math.min(3,pressure)+.30*Math.max(0,strength-.75)+weakPenalty;\n  if(openPlay)spread=clamp((spread+Math.pow(Math.max(0,aim.distance-7)/22,1.55)*(1.55+(1-rating)*2.9))*difficulty,.15,9.5);\n  let targetZ=aim.targetZ+rand(-spread,spread);");
 replace("if(variant!=='power'&&variant!=='lowDriven'&&aim.distance<47){","if(!openPlay&&variant!=='power'&&variant!=='lowDriven'&&aim.distance<47){");
 replace("const elevationError=rand(-1,1)*(.04+(1-rating)*.57)*(variant==='power'?1.5:variant==='chip'?1.25:1);",
 "const elevationError=rand(-1,1)*(.04+(1-rating)*.57+(openPlay&&variant!=='lowDriven'?Math.pow(Math.max(0,aim.distance-8)/28,1.5)*(.55+1.3*(1-rating))*difficulty:0))*(variant==='power'?1.5:variant==='chip'?1.25:1);");
 replace("desiredY=clamp(desiredY+elevationError,.22,3.25);","desiredY=clamp(desiredY+elevationError,.22,variant==='lowDriven'?.40:openPlay?5.2:3.25);");
 // Primary presser approaches the actual carrier rather than a fixed distant point.
 // Existing rank, zone, human-control exclusions and supporting-lane logic are retained.
 replace("if(rank>=0&&rank<maxPressers&&inZone&&d<29){","if(rank>=0&&rank<maxPressers&&inZone&&d<29&&p.stamina>.25){");
 replace("b.x-side*(rank===0?1.1:4)","b.x-side*(rank===0?.68:4)");
 // A chip may trigger an actual body jump, never a larger collision shape.
 replace("const p=this.players[i];p.diveTimer=Math.max(0,p.diveTimer-dt);",
 "const p=this.players[i];p.diveTimer=Math.max(0,p.diveTimer-dt);if(p.v465JumpElapsed!=null){p.v465JumpElapsed+=dt;const progress=clamp(p.v465JumpElapsed/.56,0,1);p.v465JumpY=.48*Math.sin(PI*progress);if(progress>=1){p.v465JumpElapsed=null;p.v465JumpY=0;}}");
 replace("const impactTime=dx/Math.max(5,Math.abs(b.vx)),impactZ=b.z+b.vz*impactTime,impactGap=Math.abs(impactZ-p.z);",
 "const impactTime=dx/Math.max(5,Math.abs(b.vx)),impactZ=b.z+b.vz*impactTime,impactGap=Math.abs(impactZ-p.z);const impactY=b.y+b.vy*impactTime-7.6*impactTime*impactTime;if(b.shotPhysics?.variant==='chip'&&p.diveTimer<=0&&p.v465JumpElapsed==null&&impactTime>.10&&impactTime<.37&&impactGap<.60&&impactY>1.72&&impactY<2.55){p.v465JumpElapsed=0;p.v465JumpY=0;}");
 replace("if(dx<4.2&&dx>1.1&&p.diveTimer<=0&&impactGap>.47&&impactGap<1.45){","if(dx<4.2&&dx>1.1&&p.diveTimer<=0&&p.v465JumpElapsed==null&&impactGap>.47&&impactGap<1.45){");
 replace("dy=y-.11,dz=z-p.z;","dy=y-.11-(p.v465JumpY||0),dz=z-p.z;");
 replace("p.x+(x-p.x)*size,y*size,p.z+(z-p.z)*size","p.x+(x-p.x)*size,y*size+(p.index===0&&y>.075?(p.v465JumpY||0):0),p.z+(z-p.z)*size");
 replace("diveHeight:p.diveHeight,v41Pose:p.v41Pose?","diveHeight:p.diveHeight,v465JumpY:p.v465JumpY||0,v41Pose:p.v41Pose?",2);
 replace("p.diveHeight=u.diveHeight||'low';p.v41Pose=","p.diveHeight=u.diveHeight||'low';p.v465JumpY=lerp(u.v465JumpY||0,v.v465JumpY||0,f);p.v41Pose=");
 // The normal camera preserves its zoom and tilt but changes ends in each even half.
 // Simulation coordinates are team-relative; input is transformed at the UI boundary.
 replace("{x:cx+2.45,y:(53*scale)/zoom,z:cz+(51*scale)/zoom}","{x:cx+(this.half%2===0?-1:1)*2.45,y:(53*scale)/zoom,z:cz+(this.half%2===0?-1:1)*(51*scale)/zoom}");
 replace("const x=v=>7+(v+FIELD_X)/PITCH.length*(w-14),y=v=>8+(v+FIELD_Z)/PITCH.width*(h-16);","const viewSide=this.half%2===0?-1:1;const x=v=>7+(viewSide*v+FIELD_X)/PITCH.length*(w-14),y=v=>8+(viewSide*v+FIELD_Z)/PITCH.width*(h-16);");
 // Collective pressing: faster decision response, not an artificial speed boost.
 replace("(chase?1.13:.86);","(chase?(defending&&p.stamina>.30?1.32:1.13):.86);");
 replace("p.vz=lerp(p.vz,d>.22?dz/d*targetSpeed*move:0,Math.min(1,dt*aiResponse));","p.vz=lerp(p.vz,d>.22?dz/d*targetSpeed*move:0,Math.min(1,dt*aiResponse));if(!isKeeper){const pressing=chase&&own!==-1&&own!==p.team;const phy=statUnit(p,'PHY');p.stamina=clamp(p.stamina+(pressing?-(.018-.009*phy):.003+.004*phy)*dt,.22,1);}");
 replace('window.LegacyMatch=MatchGame;',`for(const k of ['startKickoff','beginRestart']){const old=MatchGame.prototype[k];MatchGame.prototype[k]=function(...args){for(const p of this.players||[]){p.v465JumpY=0;p.v465JumpElapsed=null;}return old.apply(this,args);};}\nwindow.LegacyMatch=MatchGame;`);
 // V46.5.1: share the unchanged position/heading/animation integration with the visual predictor.
 replace("p.x=clamp(p.x+p.vx*dt,-FIELD_X+1.4,FIELD_X-1.4);p.z=clamp(p.z+p.vz*dt,-FIELD_Z+1.6,FIELD_Z-1.6);let speed=Math.hypot(p.vx,p.vz);if(speed>.4){let heading=Math.atan2(p.vx,p.vz),delta=Math.atan2(Math.sin(heading-p.face),Math.cos(heading-p.face));const turnRate=2.8+3.0*statUnit(p,'DRI');p.face+=clamp(delta,-turnRate*dt,turnRate*dt);}p.anim+=speed*dt*3.2;",'this.v4651IntegratePlayer(p,dt);');
 replace('window.LegacyMatch=MatchGame;',String.raw`
 MatchGame.prototype.v4651IntegratePlayer=function(p,dt){p.x=clamp(p.x+p.vx*dt,-FIELD_X+1.4,FIELD_X-1.4);p.z=clamp(p.z+p.vz*dt,-FIELD_Z+1.6,FIELD_Z-1.6);let speed=Math.hypot(p.vx,p.vz);if(speed>.4){let heading=Math.atan2(p.vx,p.vz),delta=Math.atan2(Math.sin(heading-p.face),Math.cos(heading-p.face));const turnRate=2.8+3.0*statUnit(p,'DRI');p.face+=clamp(delta,-turnRate*dt,turnRate*dt);}p.anim+=speed*dt*3.2;};
 MatchGame.prototype.v4651PredictPlayer=function(player,input,seconds,chem){
  const p={...player};if(!p.info||p.slide||p.standTackle||p.stumbleTimer>0||p.skill||p.v41Pose||p.diveTimer>0)return p;
  const proto=MatchGame.prototype,shadow={players:[p],active:0,stick:input.stick,keys:input.keys,sprint:input.sprint,teamChem:Number.isFinite(chem)?chem:this.teamChem};
  let left=clamp(seconds,0,.12);while(left>1e-7){const dt=Math.min(1/60,left);proto.updateUser.call(shadow,dt);proto.v4651IntegratePlayer.call(shadow,p,dt);left-=dt;}return p;
 };
 window.LegacyMatch=MatchGame;`);
 return source;
}
