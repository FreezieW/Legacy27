// Shared deterministic gameplay decisions; no movement or contact geometry changes.
function tactics(){
 MatchGame.prototype.v4662Open=function(b){return !this.restart&&!this.goalFlow&&!this.penaltyFlight&&!this.wallContext?.active&&!this.onlineShootout&&!(b.shotPhysics&&(this.v4662Setpiece||b.shotPhysics.variant==='penalty'||b.shotPhysics.variant==='freekick'));};
 MatchGame.prototype.v4662Loose=function(b){return b.passFromTeam??b.v41Loose?.team??this.players[b.from]?.team;};
 MatchGame.prototype.v4662Human=function(q){return this.controllers?this.controllers[q.team].active===q.team*11+q.index:q.team===0&&this.active===q.index;};
 MatchGame.prototype.v4662Plan=function(team,b,own=b.owner===null?-1:this.players[b.owner]?.team){
  const side=team===0?1:-1,start=team*11,ax=b.x*side,bz=b.z,car=b.owner===null?null:this.players[b.owner],enemy=own!==team;
  const incoming=enemy?(car?car.vx:b.vx)*side:0,focus=clamp(ax+clamp(incoming*.70,-7,4),-FIELD_X+4,FIELD_X-4),deep=clamp((-ax-18)/30,0,1);
  let line=own===team?clamp(ax-27,-43,3):clamp(focus-(14+4*deep+(incoming<-3?4:0)),-50,0);
  const runners=[];if(enemy)for(let i=(1-team)*11+1;i<(2-team)*11;i++){const q=this.players[i];if(!q||q===car)continue;const x=q.x*side;if(x<ax+8&&x>line-13&&Math.abs(q.z-bz)<28){const projected=x+clamp(q.vx*side*.70,-5,2);runners.push({q,x:projected,z:q.z+clamp(q.vz*.55,-4,4),threat:Math.max(0,ax-projected)+Math.max(0,-projected)*.2-Math.abs(q.z)*.26});if(enemy&&q.vx*side<-1.5&&projected<line+2)line=Math.max(-50,Math.min(line,projected-2));}}
  const plans=new Array(11),middle=clamp(line+10,-43,12),shift=clamp(bz*.36,-10,10);
  for(let i=1;i<11;i++){const q=this.players[start+i],r=i<=4?'back':q.homeX*side<6?'mid':'forward',full=i===1||i===4,near=q.homeZ*bz>=0;let x,z;
   if(r==='back'){x=line+(full?1.5:0);z=full?q.homeZ*(near?.78:.51)+shift:q.homeZ*.66+shift*.55;}
   else if(r==='mid'){x=clamp(middle+clamp((q.homeX*side+5)*.24,-3,5),line+6,line+15);z=q.homeZ*.48+shift*.67;}
   else{x=clamp(middle+13+clamp(q.homeX*side*.13,-3,6),-34,28);z=q.homeZ*.67+shift*.70;}
   plans[i]={x:clamp(x,-FIELD_X+6,FIELD_X-7)*side,z:clamp(z,-FIELD_Z+6,FIELD_Z-6),role:r,chase:false,assignment:'shape'};
  }
  plans[0]={x:this.players[start].homeX,z:0,role:'keeper',chase:false};
  if(own===team||(!car&&this.v4662Loose(b)!==1-team))return plans;
  const tx=clamp(ax+clamp((car?.vx??b.vx)*side*.24,-2.5,2.5),-FIELD_X+2,FIELD_X-2),tz=clamp(bz+clamp((car?.vz??b.vz)*.22,-2.5,2.5),-FIELD_Z+2,FIELD_Z-2);
  const vulnerable=!car||dist(car,b)>1.30||Math.sin(car.face)*side>.15||Math.abs(bz)>FIELD_Z-9;
  let primary=-1,best=Infinity;
  for(let i=1;i<11;i++){const q=this.players[start+i],r=plans[i].role;if(this.v4662Human(q)||q.slide||q.standTackle||q.stumbleTimer>0||q.stamina<.25)continue;
   const dx=tx-q.x*side,dz=tz-q.z,d=Math.hypot(dx,dz),def=statUnit(q,'DEF',50),pace=statUnit(q,'PAC'),phy=statUnit(q,'PHY');
   const cb=i===2||i===3,partner=this.players[start+(i===2?3:2)],cover=cb&&(tx-partner.x*side)>2&&Math.abs(partner.z-tz)<15;
   if(d>(vulnerable?24:20)||dx<-8||cb&&!cover&&ax>-34)continue;
   const wide=Math.abs(tz)>17,centralPenalty=cb&&!cover?5:cb&&wide?4:0;
   const level=clamp((this.difficulty||3)/6,0,1);const score=d/(.88+.12*pace)+Math.max(0,-dx)*.85+centralPenalty+(r==='forward'&&ax<-15?4:0)+(1-q.stamina)*5+(1-def)*(1.9+level*1.1)+(1-phy)*.6+(r==='mid'&&!wide?-1.5:0);
   if(score<best){best=score;primary=i;}
  }
  if(primary>=0){const plan=plans[primary];plan.x=side*clamp(tx-(vulnerable?.78:1.55),-FIELD_X+2,FIELD_X-2);plan.z=tz;plan.chase=true;plan.assignment='press';}
  const second=this.controllers?this.controllers[team].secondDefender:team===0&&this.secondDefender;
  let secondary=-1;
  if(second&&primary>=0){let s=Infinity;for(let i=1;i<11;i++){const q=this.players[start+i];if(i===primary||this.v4662Human(q)||q.slide||q.standTackle||q.stamina<.3||i===2||i===3)continue;const d=Math.hypot(q.x*side-tx,q.z-tz);if(d<15&&d<s){s=d;secondary=i;}}if(secondary>=0){const p=plans[secondary];p.x=side*clamp(tx-4,-FIELD_X+3,FIELD_X-3);p.z=clamp(tz+(this.players[start+secondary].z<tz?-3:3),-FIELD_Z+3,FIELD_Z-3);p.chase=true;p.assignment='second';}}
  const used=new Set();
  for(const i of [2,3,1,4,5,6,7,8,9,10]){
   const q=this.players[start+i],p=plans[i];if(p.chase||this.v4662Human(q))continue;
   const cb=i===2||i===3,full=i===1||i===4;
   if(cb&&(primary===2||primary===3)){p.x=side*Math.min(line-2,tx-7);p.z=clamp(tz*.45+q.homeZ*.25,-11,11);p.assignment='cover';continue;}
   if(p.role==='forward')continue;
   let chosen=null,quality=-Infinity;
   for(const r of runners){if(used.has(r.q)||r.x>ax+4)continue;const dz=Math.abs(r.z-p.z),dx=Math.abs(r.x-p.x*side);if(dz>(full?15:cb?13:14)||dx>(cb?14:18))continue;const score=r.threat-dz*.85-dx*.65;if(score>quality){quality=score;chosen=r;}}
   if(chosen){used.add(chosen.q);const def=statUnit(q,'DEF',50),weight=.34+.30*def,markX=clamp(chosen.x-1.8,line-(p.role==='back'?6:0),p.role==='back'?line+6:middle+6);p.x=side*lerp(p.x*side,markX,weight);p.z=lerp(p.z,chosen.z*.88+tz*.12,weight);p.assignment='mark';}
   else if(p.role==='mid'){p.x=side*clamp(lerp(p.x*side,tx-6,.52),line+5,line+15);p.z=lerp(p.z,clamp(tz*.52,-15,15),.40);p.assignment='screen';}
  }
  return plans;
 };
 const release=MatchGame.prototype.releaseShot;MatchGame.prototype.releaseShot=function(i,power,variant){const p=this.players[i],wasSetpiece=Number.isFinite(p?.setpieceAim)||Number.isFinite(p?.penaltyAim)||variant==='penalty'||variant==='freekick',n=p?this.shots[p.team]:0;const r=release.call(this,i,power,variant);if(p&&this.shots[p.team]!==n)this.v4662Setpiece=wasSetpiece;return r;};
 const previousShape=MatchGame.prototype.defensiveShape;
 MatchGame.prototype.defensiveShape=function(p,b){if(!this.v4662Open(b))return previousShape.call(this,p,b);return this.v4662Plan(p.team,b)[p.index];};
 MatchGame.prototype.v4662KeeperTarget=function(p,b,prior,opp,box){
  const inward=p.team===0?1:-1,goal=-inward*FIELD_X,d=Math.abs(b.x-goal),width=Math.abs(b.z),position=clamp((p.info.stats.POS||p.info.stats.REF||73)/100,.25,.99);
  const carrier=opp?this.players[b.owner]:null;
  if(carrier){
   const near=Math.atan2(b.z-3.66,Math.max(1,d)),far=Math.atan2(b.z+3.66,Math.max(1,d));
   let depth=clamp(2.6+.5*position-width/Math.max(4,d)*1.3,1.15,3.2);
   let z=clamp(b.z-Math.tan((near+far)/2)*(d-depth),-3.10,3.10);
   let covered=false;for(let i=p.team*11+1;i<(p.team+1)*11;i++){const q=this.players[i];if((carrier.x-q.x)*inward>0&&Math.abs(q.z-carrier.z)<4.0&&dist(q,carrier)<7.5){covered=true;break;}}
   const separation=dist(carrier,b),toward=-inward*carrier.vx,keeperTime=dist(p,b)/Math.max(6,10.8+(p.info.stats.REF||73)/100*4.4),attackTime=d/Math.max(4,toward+2),loose=separation>1.15;
   if(box&&!covered&&width<9&&d>5&&d<17&&toward>1.8&&keeperTime<attackTime*(loose?.96:.67)){depth=clamp(d*(loose?.55:.39),3.3,9.2);z=clamp(carrier.z*.72,-5.2,5.2);}
   return {x:goal+inward*depth,z};
  }
  const shot=this.v439Shot;
  if(b.owner===null&&shot&&shot.team!==p.team&&b.shotPhysics&&b.from===shot.index&&(goal-b.x)*b.vx>0&&b.shotPhysics.variant==='chip'&&b.vy>-.5&&Math.abs(p.x-goal)>2.0){const line=goal+inward*1.35,t=(line-b.x)/(b.vx||1);if(t>0&&t<2.1){const readiness=clamp((shot.elapsed-.035)/(.22-.07*position),0,1),estimate=b.z+b.vz*(1-Math.exp(-.18*t))/.18;return {x:lerp(prior.x,line,readiness),z:lerp(prior.z,clamp(estimate,-3.35,3.35),readiness)};}}
  return prior;
 };
}
export function patchV4662Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V46.6.2 anchor mismatch: '+a.slice(0,110));source=source.replace(a,()=>b);};
 replace(' const defending=own!==p.team;\n const shape=this.defensiveShape(p,b);',' const defending=own!==p.team;\n const shape=this.v4662Plans?.[p.team]?.[p.index]||this.defensiveShape(p,b);');
 const marker=' for(const p of this.players){if(',begin=source.indexOf(' updateAI(dt){'),at=source.indexOf(marker,begin);
 if(begin<0||at<begin||at>begin+650)throw Error('V4662 updateAI anchor');
 source=source.slice(0,at)+' this.v4662Plans=this.v4662Open(b)?[this.v4662Plan(0,b,own),this.v4662Plan(1,b,own)]:null;\n'+source.slice(at);
 replace('const line=clamp(b.x*side-34,-39,-9);destX=side*lerp(p.homeX*side,line,.88);destZ=p.homeZ*(p.index===2||p.index===3?.78:.90)+clamp(b.z*.14,-4,4);','const tactical=this.v4662Plans?.[p.team]?.[p.index];const line=clamp(b.x*side-34,-39,-9);destX=tactical?tactical.x:side*lerp(p.homeX*side,line,.88);destZ=tactical?tactical.z:p.homeZ*(p.index===2||p.index===3?.78:.90)+clamp(b.z*.14,-4,4);');
 replace(' else if(own===-1){\n  if(b.passTarget===this.players.indexOf(p))',' else if(this.v4662Plans&&defending&&(own!==-1||this.v4662Loose(b)===1-p.team)){\n  const assignment=this.v4662Plans[p.team][p.index];destX=assignment.x;destZ=assignment.z;chase=assignment.chase;\n }\n else if(own===-1){\n  if(b.passTarget===this.players.indexOf(p))');
 replace('p.keeperThreat=threat&&t>0&&t<1.5;','if(this.v4662Open(b)&&b.owner!==this.players.indexOf(p)){const k=this.v4662KeeperTarget(p,b,{x:destX,z:destZ},oppHasBall,ballInBox);destX=k.x;destZ=k.z;}\n   p.keeperThreat=threat&&t>0&&t<1.5;');
 replace('  let targetZ=aim.targetZ+rand(-spread,spread);',`  if(openPlay&&!Number.isFinite(p.setpieceAim)&&!Number.isFinite(p.penaltyAim)){
   const keeper=this.players[p.team===0?11:0],d=aim.distance,depth=FIELD_X-aim.side*(keeper?.x??aim.side*FIELD_X);
   const range=(c,w)=>Math.exp(-Math.pow((d-c)/w,2)),body=clamp((face+.12)/1.12,0,1),ratingQuality=clamp((rating-.35)/.60,0,1);
   const control=clamp(1-Math.max(0,dist(p,b)-1.05)*.62,0,1),prep=body*control/(1+.70*pressure+.065*run),exposure=clamp((depth-3.0)/7.0,0,1);
   const far=clamp(.5-.5*Math.tanh(b.z/3)*Math.tanh(aim.targetZ/1.5),0,1),kGap=Math.abs(aim.targetZ-(keeper?.z||0));
   let congestion=0;for(const q of this.players){if(q.team===p.team||q.index===0)continue;const qx=q.x-b.x,qz=q.z-b.z,along=(qx*gx+qz*gz)/gd;if(along>.5&&along<gd-.75)congestion+=clamp(1-Math.abs(qx*gz-qz*gx)/gd/1.35,0,1)*clamp(1-along/gd,.20,1);}
   const lane=1/(1+congestion*.85),charge=clamp(1-Math.abs(strength-.66)*1.65,.18,1);let fit=0;
   if(variant==='normal')fit=range(10,20)*prep*(.75+.25*lane)*Math.exp(-angle*angle*.9);
   else if(variant==='finesse')fit=range(18,15)*Math.exp(-Math.pow((angle-.43)/.48,2))*prep*(.56+.44*far)*(.7+.3*lane)/(1+weakPenalty);
   else if(variant==='power')fit=range(25,19)*prep*lane*charge;
   else if(variant==='lowDriven')fit=range(10,14)*prep*lane*(.8+.2*clamp(kGap/3,0,1));
   else if(variant==='chip')fit=range(15,13)*prep*exposure*charge*clamp(dist(p,keeper)/5,.10,1);
   fit=clamp(fit,0,1);const good=fit*(.76+.24*ratingQuality),risk=variant==='normal'?.34:variant==='chip'?.66:.52,reduction=variant==='normal'?.30:variant==='finesse'?.28:variant==='chip'?.25:.24;
   spread=clamp(spread*(1+risk*(1-prep)+.12*(1-lane)-reduction*good),.13,9.5);situationalFit=clamp(.5*situationalFit+.5*fit,0,1);
   if(variant==='chip'&&exposure>.35&&fit>.18){const ratio=clamp((d-depth)/Math.max(d,1),.18,.92),flight=clamp(Math.sqrt(Math.max(0,2.38-.28)/(7.6*ratio*(1-ratio)))+.10,.72,2.1),want=d*.18/(1-Math.exp(-.18*flight)),weight=clamp(exposure*prep*charge,0,.68);speed=lerp(speed,clamp(want,13.5,31),weight);desiredY=lerp(desiredY,1.9,weight*.5);}
  }
  let targetZ=aim.targetZ+rand(-spread,spread);`);
 replace('const success=clamp(priorSuccess+prepared*(.18+.14*reaction),.34,longReady?.95:.84);',`const openSave=this.v4662Open(b)&&this.v439Shot?.team!==p.team&&!!b.shotPhysics;
   const prior=priorSuccess+prepared*(.18+.14*reaction),steady=clamp(1-Math.hypot(p.vx,p.vz)/11,0,1),centered=clamp(1-dz/1.3,0,1),velocity=Math.hypot(b.vx,b.vz),technical=clamp(((p.info.stats.POS||p.info.stats.REF||72)+(p.info.stats.DIV||p.info.stats.REF||72))/200,.25,.99);
   const success=clamp(prior+(openSave?(.025+.065*technical)*steady*centered-.045*(1-centered)*clamp((velocity-24)/22,0,1):0),.34,longReady?.95:openSave?.86:.84);`);
 replace('const secure=longReady?Math.hypot(b.vx,b.vz)<24+5*handling&&dz<.50+.15*handling&&futureY<1.65:Math.abs(b.vx)<27&&dz<.62&&futureY<1.65;','const secure=openSave?Math.hypot(b.vx,b.vz)<23+7*handling&&dz<.45+.22*handling&&futureY<1.65&&(steady>.18||futureY<.45):longReady?Math.hypot(b.vx,b.vz)<24+5*handling&&dz<.50+.15*handling&&futureY<1.65:Math.abs(b.vx)<27&&dz<.62&&futureY<1.65;');
 replace('b.vz=(p.diveDirection||1)*rand(8,15);b.vy=rand(1.8,4.3);',`const reboundZ=rand(8,15),reboundY=rand(1.8,4.3);
    if(openSave){let left=0,right=0;for(const q of this.players){if(q.team===p.team)continue;const distance=dist(p,q);if(distance<18){const w=1/(2+distance);if(q.z<p.z)left+=w;else right+=w;}}const natural=Math.sign(b.z-p.z)||p.diveDirection||1,direction=Math.abs(left-right)>.07?(left<right?-1:1):natural;b.vz=direction*reboundZ;b.vy=futureY>1.8&&steady<.55?Math.max(3.2,reboundY):reboundY;}else{b.vz=(p.diveDirection||1)*reboundZ;b.vy=reboundY;}`);
 replace('window.LegacyMatch=MatchGame;','('+tactics.toString()+')();\nwindow.LegacyMatch=MatchGame;');return source;
}
