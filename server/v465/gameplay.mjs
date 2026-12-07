// V46.5 candidate: shared, anchor-checked gameplay changes; no economy or physics edits.
export function patchV465Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V46.5 anchor mismatch: '+a.slice(0,100));source=source.replace(a,()=>b);};
 // Preserve the established 80 PAC pace, increase the gradient around it, cap the fastest.
 replace('const pace=3.70+4.65*Math.pow(t,1.42); // PAC 70 ≈5.2; PAC 90 ≈7.2',
 'const pace=Math.min(8.95,(3.70+4.65*Math.pow(t,1.42))*(1+.30*(t-35/54)));');
 replace("2.5+5.8*statUnit(p,'DRI')+2.2*statUnit(p,'PAC')",
 "2.5+5.8*statUnit(p,'DRI')+4.0*statUnit(p,'PAC')-1.8*35/54");
 replace("2.0+4.2*statUnit(p,'DRI')+1.7*statUnit(p,'PAC')",
 "2.0+4.2*statUnit(p,'DRI')+3.1*statUnit(p,'PAC')-1.4*35/54");
 // Same gate for manual input, AI, and the canonical server action. No queued slide.
 replace('  // Prefer the ball carrier, then the loose ball, using analogue direction when given.',
 "  if(!Number.isFinite(b.x)||!Number.isFinite(b.z)||dist(p,b)>2.85||b.y>.95||(b.owner!==null&&this.players[b.owner]?.team===p.team))return false;\n  // Prefer the ball carrier, then the loose ball, using analogue direction when given.");
 // Secure possession, not a save rebound. AI distribution and other rules are unchanged.
 replace('  const b=this.ball;if(b.owner!==0&&b.owner!==11){this.keeperHold=0;return;}',
 "  const b=this.ball;if(b.owner!==0&&b.owner!==11){this.keeperHold=0;this.v465Keeper=null;return;}\n  const held=b.owner,keeper=this.players[held];\n  if(this.controllers||keeper.team===0){\n   const controller=this.controllers?.[keeper.team]||this;\n   if(this.v465Keeper!==held||this.keeperHold===0){keeper.vx=keeper.vz=0;controller.inputBuffer=null;this.v465Keeper=held;}\n   controller.active=held;this.keeperHold+=dt;return;\n  }");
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
 return source;
}
