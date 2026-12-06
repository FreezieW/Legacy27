// V43.7: shared, scoped patch after V41; archive stays byte-identical.
export function patchV437Engine(source){
 const replace=(a,b,n=1)=>{if(source.split(a).length!==n+1)throw Error('V43.7 engine anchor mismatch: '+a.slice(0,120));source=source.split(a).join(b);};
 // Existing charge and release path, independent low-drive branch.
 replace("else if(swipe==='up')variant='chip';","else if(swipe==='up')variant='chip';\n  else if(swipe==='right')variant='lowDriven';");
 replace("swipe==='left'?'power':'freekick';","swipe==='left'?'power':swipe==='right'?'lowDriven':'freekick';");
 replace("if(variant==='power'){\n   spread=clamp", "if(variant==='lowDriven'){\n   const gx=aim.side*FIELD_X-b.x,gz=aim.targetZ-b.z,d=Math.hypot(gx,gz)||1;\n   const facing=(Math.sin(p.face)*gx+Math.cos(p.face)*gz)/d;\n   const run=Math.hypot(p.vx,p.vz),alignment=run>.4?(p.vx*gx+p.vz*gz)/(run*d):1;\n   const pressure=this.players.reduce((sum,q)=>q.team!==p.team&&q.index!==0?sum+clamp(1-dist(q,p)/3.2,0,1):sum,0);\n   const angle=Math.abs(Math.atan2(gz,Math.max(1,Math.abs(gx))));\n   const difficulty=Math.max(0,aim.distance-15)*.055+angle*.48+Math.max(0,1-facing)*.68+pressure*.46+run*.025+Math.max(0,1-alignment)*run*.035;\n   spread=clamp(spread*.78+difficulty+Math.max(0,strength-.80)*.8,.22,4.0);\n   speed=clamp(18+strength*14+(shotValue-65)*.16-pressure*.7-Math.max(0,1-facing)*1.8,14,39);\n   desiredY=.24;assist=clamp((.36+rating*.30)/(1+difficulty),.08,.60);lock=.27;\n   p.v41Pose={kind:'lowDriven',elapsed:0,duration:.36};\n  }else if(variant==='power'){\n   spread=clamp");
 replace("if(variant!=='power'&&aim.distance<47){","if(variant!=='power'&&variant!=='lowDriven'&&aim.distance<47){");
 replace("const launchY=clamp((desiredY-.28+7.6*flightTime*flightTime)/Math.max(.14,flightTime),.1,24);","const launchY=variant==='lowDriven'?(.22+.34*strength):clamp((desiredY-.28+7.6*flightTime*flightTime)/Math.max(.14,flightTime),.1,24);if(variant==='lowDriven')desiredY=.24;");
 replace("(variant==='power'?.83:variant==='finesse'?1.12:1)*100","(variant==='power'?.83:variant==='finesse'?1.12:variant==='lowDriven'?clamp(1.02-Math.max(0,distance-15)*.022,.35,1.02):1)*100");
 replace("b.spin=spin;b.y=.28;","b.spin=spin;b.y=variant==='lowDriven'?.24:.28;");
 replace("if(b.vy<-.85)b.vy*=-.39;else b.vy=0;\n    const groundDrag=Math.exp(-(b.shotPhysics?.13:2.1)*dt);","if(b.shotPhysics?.variant==='lowDriven')b.vy=0;else if(b.vy<-.85)b.vy*=-.39;else b.vy=0;\n    const groundDrag=Math.exp(-(b.shotPhysics?.variant==='lowDriven'?.55:b.shotPhysics?.13:2.1)*dt);");
 replace("jump=pose.kind==='header'?.48*arc:pose.kind==='bicycle'?.72*arc:.16*arc;","jump=pose.kind==='lowDriven'?0:pose.kind==='header'?.48*arc:pose.kind==='bicycle'?.72*arc:.16*arc;");
 replace("kick?.15+.92*arc:.12+jump;","kick?(pose.kind==='lowDriven'?.13+.15*arc:.15+.92*arc):.12+jump;");
 // Normal dribble follows actual movement, skill moves retain the old foot geometry.
 replace("const p=this.players[b.owner],dx=Math.sin(p.face),dz=Math.cos(p.face);","const p=this.players[b.owner],v=Math.hypot(p.vx,p.vz),dribbleHeading=!p.skill&&v>.45,dx=dribbleHeading?p.vx/v:Math.sin(p.face),dz=dribbleHeading?p.vz/v:Math.cos(p.face);");
 replace("offset=.71+speed*.030+(1-statUnit(p,'DRI'))*.20;","offset=p.skill?.71+speed*.030+(1-statUnit(p,'DRI'))*.20:.64+Math.min(.18,speed*.014)+(1-statUnit(p,'DRI'))*.12;");
 replace("const smoothing=clamp(dt*(8+22*grip),0,1);","const smoothing=clamp(dt*(p.skill?8+22*grip:16+26*grip),0,1);");
 // Treat a self-touch as contestable possession for a standing tackle only.
 replace("const b=this.ball,carrier=b.owner!==null?this.players[b.owner]:null;","const b=this.ball,carrier=this.players[b.owner??b.v41Loose?.index]||null;");
 replace("b.owner!==this.players.indexOf(carrier)||dist(p,carrier)>2.85","(b.owner??b.v41Loose?.index)!==this.players.indexOf(carrier)||dist(p,carrier)>2.85");
 replace("b.owner!==t.target||carrier.team===p.team","(b.owner??b.v41Loose?.index)!==t.target||carrier.team===p.team");
 replace("b.v41Loose?.team===0&&dist(p,b)<4","b.v41Loose?.index===this.active&&dist(p,b)<4");
 replace("p.v41Sprint&&speed>5.5", "p.v41Sprint&&speed>3.0");
 // The real ball rolls with its original ground drag. Release only from foot range;
 // its modest extra speed and short, physical contact window permit a repeat touch.
 replace("const dx=p.vx/speed,dz=p.vz/speed;clear(b);b.owner=null;b.from=i;b.passTarget=null;b.passFromTeam=null;b.passTravel=null;b.passAssist=0;b.shotPhysics=null;b.lock=.16;b.y=.23;b.vy=0;b.spin=0;b.vx=dx*(speed+4.4);b.vz=dz*(speed+4.4);b.v41Loose={team:p.team,index:i,elapsed:0};p.v41Touch=.48;this.lastTouchTeam=p.team;this.lastTouchPlayer=i;",
 "const dx=p.vx/speed,dz=p.vz/speed,quality=statUnit(p,'DRI'),lead=.85+(1-quality)*.65;\n    const footDistance=dist(p,b),ahead=(b.x-p.x)*dx+(b.z-p.z)*dz;\n    if(footDistance<=1.05&&ahead>=-.16&&Math.abs(b.x+dx*1.35)<FIELD_X-.15&&Math.abs(b.z+dz*1.35)<FIELD_Z-.15){clear(b);b.owner=null;b.from=i;b.passTarget=null;b.passFromTeam=null;b.passTravel=null;b.passAssist=0;b.shotPhysics=null;b.lock=.045;b.y=.23;b.vy=0;b.spin=0;b.vx=dx*(speed+lead);b.vz=dz*(speed+lead);b.v41Loose={team:p.team,index:i,elapsed:0,dx,dz};p.v41Touch=.43+(1-quality)*.15;this.lastTouchTeam=p.team;this.lastTouchPlayer=i;}");
 replace("if(b.v41Loose){b.v41Loose.elapsed+=dt;if(b.v41Loose.elapsed>1.0)b.v41Loose=null;}","if(b.v41Loose){const l=b.v41Loose;l.elapsed+=dt;if(this.restart||this.goalFlow||b.owner!==null||this.lastTouchPlayer!==l.index)b.v41Loose=null;}");
 replace("proto.receiveBall=function(index){if(this.v41OffsideTouch(index))return;clear(this.ball);return old.receiveBall.call(this,index);};", "proto.receiveBall=function(index){if(this.v41OffsideTouch(index))return;const b=this.ball,wasLoose=!!b.v41Loose,x=b.x,z=b.z;clear(b);const result=old.receiveBall.call(this,index);if(wasLoose&&b.owner===index){b.x=x;b.z=z;}return result;};");
 // No teleport on a player's own repeat touch, no invented receives statistic.
 // Opponents compete on physical distance, including during the owner's contact grace.
 replace("const b=this.ball;if(b.owner!==null||b.lock>.035)return old.checkPossession.call(this,dt);",
 "const b=this.ball;if(b.v41Loose&&b.owner===null){\n   const l=b.v41Loose,p=this.players[l.index];if(!p||this.lastTouchPlayer!==l.index){b.v41Loose=null;return old.checkPossession.call(this,dt);}\n   let other=-1,best=Infinity;for(let i=0;i<this.players.length;i++){if(i===l.index)continue;const q=this.players[i],d=dist(q,b);if(!q.slide&&d<(q.index===0?.68:.90)&&b.y<.72&&d<best){other=i;best=d;}}\n   const d=dist(p,b),v=Math.hypot(p.vx,p.vz),alignment=v>.25?(p.vx*l.dx+p.vz*l.dz)/v:0,transition=!p.v41Sprint||v<2.8||alignment<.82;\n   const reach=transition?1.64:1.28+.18*statUnit(p,'DRI');\n   const ownContact=!p.slide&&!p.standTackle&&p.stumbleTimer<=0&&b.y<.72&&d<=reach&&l.elapsed>=(transition?.045:.115);\n   if(other>=0&&(!ownContact||best<d+.05)){this.receiveBall(other);return;}\n   if(ownContact){b.v41Loose=null;b.owner=l.index;b.from=l.index;b.lock=.12;b.vy=0;b.spin=0;this.lastTouchTeam=p.team;this.lastTouchPlayer=l.index;return;}\n   // An actually missed or challenged touch becomes an ordinary free ball, not a reservation.\n   if(d>2.25||l.elapsed>.70||p.slide||p.standTackle||p.stumbleTimer>0){b.v41Loose=null;return old.checkPossession.call(this,dt);}return;\n  }\n  if(b.owner!==null||b.lock>.035)return old.checkPossession.call(this,dt);");
 replace("const last=b.saveBlockedBy,result=old.resolveKeepers.call(this,dt);if(f&&(b.owner!==null||b.saveBlockedBy!==last&&this.lastTouchTeam!==f.team))clear(b);return result;",
 "const l=b.v41Loose,last=b.saveBlockedBy,result=old.resolveKeepers.call(this,dt);if(f&&(b.owner!==null||b.saveBlockedBy!==last&&this.lastTouchTeam!==f.team)||l&&(b.owner!==null||this.lastTouchPlayer!==l.index))clear(b);return result;");
 return source;
}
export function patchV437UI(html){
 const replace=(a,b)=>{if(!html.includes(a))throw Error('V43.7 UI anchor mismatch: '+a.slice(0,100));html=html.split(a).join(b);};
 replace("swipe=dx<-24?'left':'';","swipe=dx<-24?'left':dx>24?'right':'';");
 replace("(dx<0?'power':'')","(dx<0?'power':'lowDriven')");
 replace('.act-shoot[data-drag="finesse"]{','.act-shoot[data-action="shoot"] .drag-right{position:absolute;right:-13px;top:calc(50% - 5px);width:0;height:0;border-top:5px solid transparent;border-bottom:5px solid transparent;border-left:8px solid #a7e8a1;pointer-events:none;filter:drop-shadow(0 1px 2px #001c29bb)}.act-shoot[data-drag="lowDriven"]{box-shadow:0 0 0 3px #a7e8a1,inset 0 0 20px #a7e8a166}\n.act-shoot[data-drag="finesse"]{');
 replace('<span class="drag-down" aria-hidden="true"></span>','<span class="drag-down" aria-hidden="true"></span><span class="drag-right" aria-hidden="true"></span>');
 return html;
}
