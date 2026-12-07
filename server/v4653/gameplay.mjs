// V46.5.3: additive pace and long-range keeper decisions only. Historical patches stay intact.
export function patchV4653Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V46.5.3 anchor mismatch: '+a.slice(0,100));source=source.replace(a,()=>b);};
 // Equal additive offsets: +18.0% at average full-stamina sprint and +18.6% walk.
 replace('const pace=sprinting?5.65+.34*t:4.15+.28*t;', 'const pace=sprinting?6.70+.34*t:4.95+.28*t;');
 // Use only observed ball position, velocity and elapsed flight time.
 // Exclude chips, set pieces, rebound/loose balls and all shots from inside the box.
 replace('if(b.owner===null&&ballInBox&&dist(p,b)<6.4&&Math.abs(b.vx)<6)', 
 'const longFlight=this.v4653LongFlight(p,b);if(longFlight){const line=goalX+inward*2.35;const arrival=(line-b.x)/(b.vx||1);if(arrival>0&&arrival<3){const drag=b.y>.25?.18:b.shotPhysics?.variant==="lowDriven"?.55:.13;const ratio=(line-b.x)*drag/b.vx;const time=ratio>0&&ratio<.95?-Math.log(1-ratio)/drag:arrival;const z=b.z+b.vz*(1-Math.exp(-drag*time))/drag;const ref=clamp((p.info.stats.REF||73)/100,.25,.99);const readiness=clamp(longFlight.elapsed/(.20-.08*ref),0,1);destX=lerp(destX,line,readiness);destZ=lerp(destZ,clamp(z,-3.15,3.15),readiness);t=time;}}else if(oppHasBall&&!ballInBox&&goalDistance>=18.5&&goalDistance<42){destX=goalX+inward*2.65;destZ=clamp(b.z*2.65/Math.max(18.5,goalDistance),-2.6,2.6);}if(b.owner===null&&ballInBox&&dist(p,b)<6.4&&Math.abs(b.vx)<6)');
 // Anticipate the physical dive only after release; unchanged contact geometry.
 replace('if(dx<4.2&&dx>1.1&&p.diveTimer<=0&&p.v465JumpElapsed==null&&impactGap>.47&&impactGap<1.45){',
 'const longFlight=this.v4653LongFlight(p,b);const longReady=!!longFlight&&longFlight.elapsed>=.18;const diveTime=.23+.08*clamp((p.info.stats.REF||73)/100,.25,.99);const longDive=longReady&&impactTime>.10&&impactTime<diveTime&&impactGap>.56&&impactGap<1.45;const normalDive=!longReady&&dx<4.2&&dx>1.1&&impactGap>.47&&impactGap<1.45;if((longDive||normalDive)&&p.diveTimer<=0&&p.v465JumpElapsed==null){');
 // Only after the unchanged physical-contact gate: a prepared, centered keeper
 // is less likely to fumble a reachable shot; fast/corner shots remain difficult.
 replace('const success=clamp(.38+reaction*.46-Math.max(0,Math.abs(b.vx)-30)*.005,.34,.84);',
 'const priorSuccess=clamp(.38+reaction*.46-Math.max(0,Math.abs(b.vx)-30)*.005,.34,.84);const prepared=longReady?clamp((longFlight.elapsed-.18)/.5,0,1)*clamp(1-dz/1.35,0,1)*clamp((35-Math.hypot(b.vx,b.vz))/16,0,1):0;const success=clamp(priorSuccess+prepared*(.13+.10*reaction),.34,longReady?.95:.84);');
 replace('if(Math.abs(b.vx)<27&&dz<.62&&futureY<1.65){','const handling=clamp((p.info.stats.HAN||p.info.stats.REF||72)/100,.25,.99);const secure=longReady?Math.hypot(b.vx,b.vz)<24+5*handling&&dz<.50+.15*handling&&futureY<1.65:Math.abs(b.vx)<27&&dz<.62&&futureY<1.65;if(secure){');
 replace('window.LegacyMatch=MatchGame;',`
 MatchGame.prototype.v4653LongFlight=function(p,b){
  const shot=this.v439Shot,goal=p.team===0?-FIELD_X:FIELD_X;
  if(!shot||shot.team===p.team||shot.index!==b.from||!b.shotPhysics||b.owner!==null||this.restart||this.penaltyFlight||this.wallContext?.active||b.shotPhysics.variant==='chip'||b.shotPhysics.variant==='penalty'||b.shotPhysics.variant==='freekick'||(goal-b.x)*b.vx<=0)return null;
  if(Math.abs(goal-shot.x)<18.5&&Math.abs(shot.z)<21)return null;
  return shot;
 };
 window.LegacyMatch=MatchGame;`);
 return source;
}
