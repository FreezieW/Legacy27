// V46.5.2 shared tactical and shot balance. No rules, collision or reward changes.
export function patchV4652Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V46.5.2 anchor mismatch: '+a.slice(0,100));source=source.replace(a,()=>b);};
 // Pace changes the actual target velocity; max possible PAC effect is .34
 // sprinting or .28 walking before common stamina and situational factors.
 replace('const pace=Math.min(8.65,Math.max(3.70,(3.70+4.65*Math.pow(t,1.42))*(1+.15*(t-35/54))));\n const sprint=sprinting?1.36+.13*t:1;\n return pace*sprint*(.72+.28*(p.stamina??1));',
 'const pace=sprinting?5.65+.34*t:4.15+.28*t;\n return pace*(.72+.28*(p.stamina??1));');
 replace("2.5+5.8*statUnit(p,'DRI')+3.1*statUnit(p,'PAC')-.9*35/54","4.25+5.8*statUnit(p,'DRI')+.40*statUnit(p,'PAC')");
 replace("2.0+4.2*statUnit(p,'DRI')+2.4*statUnit(p,'PAC')-.7*35/54","3.15+4.2*statUnit(p,'DRI')+.35*statUnit(p,'PAC')");
 // Shape in team-relative coordinates; retreat with the projected counter
 // instead of chasing blindly, keep the midfield connected to the back four.
 replace("const carrier=b.owner==null?null:this.players[b.owner],counter=carrier&&carrier.team!==p.team&&carrier.vx*side<-5;const backLine=clamp(ballAx-(counter?31:22),-42,-8);",
 "const carrier=b.owner==null?null:this.players[b.owner],opponent=carrier&&carrier.team!==p.team;const incoming=(opponent?carrier.vx:b.owner===null?b.vx:0)*side;const counter=incoming<-2.4;const projected=ballAx+clamp(incoming*.85,-9,4);const backLine=clamp(projected-(counter?24:19),-48,-8);");
 replace("const midLine=clamp(backLine+12,-29,9);","const midLine=clamp(backLine+10,-37,4);");
 replace("const forwardLine=clamp(midLine+13,-16,28);","const forwardLine=clamp(midLine+13,-24,24);");
 replace("if(centreBack)targetZ=p.homeZ*.69+b.z*.10;\n  else if(isMid)targetZ=p.homeZ*.39+b.z*.22;\n  else if(fullback)targetZ=p.homeZ*.83+b.z*.10;",
 "if(centreBack)targetZ=p.homeZ*.60+clamp(b.z*.16,-4,4);\n  else if(isMid)targetZ=p.homeZ*.34+clamp(b.z*.23,-7,7);\n  else if(fullback){const near=p.homeZ*b.z>0;targetZ=p.homeZ*(near?.85:.58)+clamp(b.z*.20,-6,6);}");
 replace("else if(!isKeeper){const advance=clamp(b.x*side*.23,-10,13);destX=p.homeX+advance*side;destZ=p.homeZ+b.z*.17;}",
 "else if(!isKeeper){const advance=clamp(b.x*side*.23,-10,13);destX=p.homeX+advance*side;destZ=p.homeZ+b.z*.17;if(p.index>=1&&p.index<=4){const line=clamp(b.x*side-34,-39,-9);destX=side*lerp(p.homeX*side,line,.88);destZ=p.homeZ*(p.index===2||p.index===3?.78:.90)+clamp(b.z*.14,-4,4);}}");
 replace("const backLinePenalty=q.index>=2&&q.index<=3?5:0;",
 "const goalSide=(opponent.x-q.x)*side,central=q.index===2||q.index===3;const cover=central&&this.players.some(r=>r!==q&&r.team===q.team&&(r.index===2||r.index===3)&&(opponent.x-r.x)*side>2&&Math.abs(r.z-opponent.z)<12);const backLinePenalty=(central?(cover?1.8:8):0)+(goalSide<-.5?Math.min(8,-goalSide*.75):0)+(1-q.stamina)*4+(1-statUnit(q,'DEF',50))*1.6;");
 replace("const weight=clamp((36-d)/35,0,shape.role==='back'?.22:.60);","const weight=clamp((36-d)/35,0,shape.role==='back'?.28:.65);");
 // Use the existing shot launch and continuous ball physics. Geometry,
 // facing, moving keeper, lane obstruction and technical rating influence
 // suitability continuously; no RNG result forcing or new input mappings.
 replace("  let targetZ=aim.targetZ+rand(-spread,spread);",`  let situationalFit=.5;
  if(openPlay&&!Number.isFinite(p.setpieceAim)&&!Number.isFinite(p.penaltyAim)){
   const d=aim.distance,keeper=this.players[p.team===0?11:0];
   const depth=clamp(FIELD_X-aim.side*(keeper?.x??aim.side*FIELD_X),0,20);
   const coming=clamp(-aim.side*(keeper?.vx||0)/5,0,1);
   const exposure=clamp((depth-2)/7+coming*.18,0,1);
   const technical=clamp(.65*rating+.35*statUnit(p,'DRI'),.2,1);
   const alignment=clamp((face+.15)/1.15,0,1);
   const space=1/(1+.70*pressure+.12*run);
   const far=clamp(.5-.5*Math.sign(b.z||.001)*Math.sign(aim.targetZ||.001),0,1);
   const range=(center,width)=>Math.exp(-Math.pow((d-center)/width,2));
   const angleFit=Math.exp(-Math.pow((angle-.43)/.38,2));
   const chargeFit=1-clamp(Math.abs(strength-.66)*1.8,0,.7);
   let blocks=0;for(const q of this.players){if(q.team===p.team||q.index===0)continue;const qx=q.x-b.x,qz=q.z-b.z,along=(qx*gx+qz*gz)/gd;if(along>1&&along<gd-1)blocks+=clamp(1-Math.abs(qx*gz-qz*gx)/gd/1.6,0,1)*clamp(1-along/gd,0,1);}
   const lane=1/(1+blocks*.65);
   if(variant==='finesse')situationalFit=range(19,15)*angleFit*(.45+.55*far)*alignment*space*(.6+.4*technical)/(1+weakPenalty);
   else if(variant==='power')situationalFit=range(25,16)*alignment*space*chargeFit*(.65+.35*rating)*lane;
   else if(variant==='lowDriven')situationalFit=range(10,12)*alignment*lane*(.65+.35*space)*(1-.35*exposure);
   else if(variant==='chip')situationalFit=range(15,12)*exposure*alignment*space*(.65+.35*technical)*chargeFit;
   else situationalFit=range(11,17)*Math.exp(-angle*angle*1.5)*(.60+.40*alignment)*(.7+.3*space);
   situationalFit=clamp(situationalFit,0,1);
   const penalty=variant==='normal'?1.12-.33*situationalFit:variant==='chip'?2.15-1.42*situationalFit:1.55-.95*situationalFit;
   spread=clamp(spread*penalty,.13,9.5);
   assist=clamp(assist*(.74+.34*situationalFit),.05,.95);
   if(variant==='power')speed*=.91+.18*situationalFit;
   if(variant==='finesse')spin*=.74+.50*situationalFit;
   if(variant==='lowDriven')speed*=.91+.14*situationalFit;
   if(variant==='chip'){speed=clamp(speed*(1-.46*exposure*range(15,13)),13.5,31);desiredY=lerp(desiredY,1.75+.30*strength,exposure*.8);}
  }
  let targetZ=aim.targetZ+rand(-spread,spread);`);
 replace("const curveOffset=variant==='finesse'?clamp(Math.abs(dx)*.11,1.35,3.8):0;","const curveOffset=variant==='finesse'?clamp(Math.abs(dx)*.11,1.35,3.8)*(openPlay?.74+.50*situationalFit:1):0;");
 replace("desiredY=clamp(desiredY+elevationError,.22,variant==='lowDriven'?.40:openPlay?5.2:3.25);","desiredY=clamp(desiredY+elevationError*(openPlay&&!Number.isFinite(p.setpieceAim)&&!Number.isFinite(p.penaltyAim)?1.25-.50*situationalFit:1),.22,variant==='lowDriven'?.40:openPlay?5.2:3.25);");
 return source;
}
