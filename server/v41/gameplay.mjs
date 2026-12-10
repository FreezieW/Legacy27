import {patchV4881Keeper,patchV4881Presentation} from '../v4881/keeper.mjs';
import {patchV488Defense} from '../v488/defense.mjs';
import {patchV488Keeper} from '../v488/keeper.mjs';
import {patchV487Keeper,patchV487KeeperPresentation} from '../v487/keeper.mjs';
import {patchV484Crowd} from '../v484/crowd.mjs';
import {patchV484Stadium} from '../v484/stadium.mjs';
import {patchV483Engine} from '../v483/gameplay.mjs';
import {patchV483Html} from '../v483/presentation.mjs';
import {patchV482Keeper,patchV482Presentation} from '../v482/keeper.mjs';
import {patchV481Stadium} from '../v481/stadium.mjs';
import {patchV48Attack} from '../v48/attack-candidate.mjs';
import {patchV48Engine} from '../v48/keeper-candidate.mjs';
import {installPlayerPresentation} from '../v474/players.mjs';
import {patchV473Engine,patchV473Html} from '../v473/gameplay.mjs';
import {patchV472Engine,patchV472Html} from '../v472/gameplay.mjs';
import {patchV471Html} from '../v471/performance.mjs';
import {patchV47Engine} from '../v47/gameplay.mjs';
import {patchV47UI} from '../v47/presentation.mjs';
import {patchV4665Engine,patchV4665UI} from '../v4665/gameplay.mjs';
import {patchV4664Graphics} from '../v4664/graphics.mjs';
// V41 patch of the archived V39 engine, used by offline and online.
import {patchV437Engine,patchV437UI} from '../v437/gameplay.mjs';
import {patchV438Engine,patchV438UI} from '../v438/gameplay.mjs';
import {patchV439Engine,patchV439UI} from '../v439/gameplay.mjs';
import {patchV440Engine,patchV440UI} from '../v440/gameplay.mjs';
import {patchV464Engine} from '../v464/gameplay.mjs';
import {patchV465Engine} from '../v465/gameplay.mjs';
import {patchV4652Engine} from '../v4652/gameplay.mjs';
import {patchV4653Engine} from '../v4653/gameplay.mjs';
import {patchV4662Engine} from '../v4662/gameplay.mjs';
import {patchV465Stats} from '../v465/stats.mjs';
import {patchV465UI} from '../v465/presentation.mjs';
export function patchV41Engine(source,version='46.5.2'){
 if(version==='48.8.1')return patchV4881Keeper(patchV41Engine(source,'48.8'));
 if(version==='48.8')return patchV488Defense(patchV488Keeper(patchV41Engine(source,'48.7')));
 if(version==='48.7')return patchV487Keeper(patchV41Engine(source,'48.3'));
 if(version==='48.3')return patchV483Engine(patchV41Engine(source,'48.2'));
 if(version==='48.2')return patchV482Keeper(patchV41Engine(source,'48.0'));
 if(version==='48.0')return patchV48Attack(patchV48Engine(patchV41Engine(source,'47.3')));
 if(version==='47.3')return patchV473Engine(patchV41Engine(source,'47.2'));
 if(version==='47.2')return patchV472Engine(patchV41Engine(source,'47.0'));
 const replace=(a,b,count=1)=>{if(source.split(a).length!==count+1)throw Error('V41 engine anchor mismatch: '+a.slice(0,100));source=source.split(a).join(b);};
 replace('const skillBurst=(p.skillCooldown||0)>0?1.055:1;','p.v41Sprint=isSprinting&&length>.45;const skillBurst=(p.skillCooldown||0)>0?1.055:1;');
 replace('const backLine=clamp(ballAx-29,-42,-29);','const carrier=b.owner==null?null:this.players[b.owner],counter=carrier&&carrier.team!==p.team&&carrier.vx*side<-5;const backLine=clamp(ballAx-(counter?31:22),-42,-8);');
 replace('const midLine=clamp(backLine+14,-26,5);','const midLine=clamp(backLine+12,-29,9);');
 replace('const forwardLine=clamp(midLine+14,-11,28);','const forwardLine=clamp(midLine+13,-16,28);');
 replace('const maxMove=isBack?15:isMid?32:37;','const maxMove=isBack?29:isMid?32:37;');
 replace('const weight=isBack?.76:isMid?.94:.89;','const weight=isBack?.90:isMid?.94:.89;');
 replace('const backLinePenalty=q.index>=1&&q.index<=4?13:0;','const backLinePenalty=q.index>=2&&q.index<=3?5:0;');
 replace("const zoneRange=shape.role==='forward'?37:shape.role==='mid'?43:19;","const zoneRange=shape.role==='forward'?37:shape.role==='mid'?43:34;");
 replace("(shape.role!=='back'||b.x*side<-19);","(shape.role!=='back'||b.x*side<18);");
 replace("const pressX=shape.role==='back'?15:shape.role==='mid'?34:32;","const pressX=shape.role==='back'?29:shape.role==='mid'?34:32;");
 replace("destZ=lerp(destZ,clamp(opponent.z*(shape.role==='back'?.26:.48),p.homeZ-18,p.homeZ+18),weight*(shape.role==='back'?.22:.86));","destZ=lerp(destZ,clamp(opponent.z*(shape.role==='back'?.26:.48),p.homeZ-18,p.homeZ+18),weight*(shape.role==='back'?.22:.86));const lane=this.v41CoverLane(p,opponent,shape);if(lane){destX=lerp(destX,lane.x,.50);destZ=lerp(destZ,lane.z,.48);}");
 replace('const dx=destX-p.x,dz=destZ-p.z,d=Math.hypot(dx,dz);let targetSpeed=',"const aerial=this.v41AerialDestination(p,b,own);if(aerial){destX=aerial.x;destZ=aerial.z;chase=aerial.chase;}const dx=destX-p.x,dz=destZ-p.z,d=Math.hypot(dx,dz);let targetSpeed=");
 replace('const reach=1.18+((p.info.stats.REF||72)/100)*1.55;','const reach=1.25;');
 replace('if(dx>2.45||dz>reach||futureY>2.72)continue;','if(!this.v41KeeperContact(p,b,dt))continue;');
 replace('if(Math.abs(b.vx)<27&&dz<1.0&&futureY<1.75){','if(Math.abs(b.vx)<27&&dz<.62&&futureY<1.65){');
 replace('  // Full-body tackle: low horizontal torso, leading leg outstretched, trailing knee bent.',V41_POSE+'\n  // Full-body tackle: low horizontal torso, leading leg outstretched, trailing knee bent.');
 replace("r.draw('sphere',b.x+.035,y+.073,b.z+.05,.09,.07,.07,color('#172a36'));","const rot=b.v41Rotation||0;r.draw('sphere',b.x+Math.cos(rot)*.055,y+.073,b.z+Math.sin(rot)*.055,.09,.07,.07,color('#172a36'));");
 replace("r.draw('sphere',b.x-.05,y-.04,b.z-.055,.06,.045,.055,color('#172a36'));","r.draw('sphere',b.x-Math.cos(rot)*.065,y-.04,b.z-Math.sin(rot)*.065,.06,.045,.055,color('#172a36'));");
 replace('diveHeight:p.diveHeight,slide:p.slide?','diveHeight:p.diveHeight,v41Pose:p.v41Pose?{...p.v41Pose}:null,slide:p.slide?',2);
 replace("p.diveHeight=u.diveHeight||'low';p.slide=","p.diveHeight=u.diveHeight||'low';p.v41Pose=u.v41Pose&&v.v41Pose?{...u.v41Pose,elapsed:lerp(u.v41Pose.elapsed,v.v41Pose.elapsed,f)}:u.v41Pose?{...u.v41Pose}:null;p.slide=");
 replace("spin:this.ball.spin,owner:this.ball.owner","spin:this.ball.spin,v41Rotation:this.ball.v41Rotation||0,owner:this.ball.owner");
 replace('b.owner=null;b.vx=b.vz=b.vy=0;\n  this.cameraX=','b.owner=null;b.vx=b.vz=b.vy=0;b.v41Rotation=lerp(a.ball.v41Rotation||0,c.ball.v41Rotation||0,f);\n  this.cameraX=');
 replace("||(this.ball.owner!==null&&this.players[this.ball.owner].team===0),stamina:","||(this.ball.owner!==null&&this.players[this.ball.owner].team===0)||this.v41AttackingHUD(),stamina:");
 replace('window.LegacyMatch=MatchGame;',V41_METHODS+'\nwindow.LegacyMatch=MatchGame;');
 const base=patchV465Stats(patchV465Engine(patchV464Engine(patchV440Engine(patchV439Engine(patchV438Engine(patchV437Engine(source)))))));
 return version==='47.0'?patchV47Engine(patchV4665Engine(patchV4662Engine(patchV4653Engine(patchV4652Engine(base))))):version==='46.6.5'?patchV4665Engine(patchV4662Engine(patchV4653Engine(patchV4652Engine(base)))):version==='46.6.2'?patchV4662Engine(patchV4653Engine(patchV4652Engine(base))):version==='46.5.3'?patchV4653Engine(patchV4652Engine(base)):version==='46.5.2'?patchV4652Engine(base):base;
}
export function gameplayV41Html(html,version='46.5.2'){
 if(version==='48.8.1'){const rendered=gameplayV41Html(html,'48.8'),start=rendered.indexOf('/* LEGACY 27 — self-contained WebGL'),end=rendered.indexOf('</script>',start);if(start<0||end<=start)throw Error('Missing V48.8.1 engine');return patchV4881Presentation(rendered.slice(0,start)+patchV4881Keeper(rendered.slice(start,end))+rendered.slice(end)).replace('name="legacy-release" content="48.8"','name="legacy-release" content="48.8.1"');}
 if(version==='48.8'){const rendered=gameplayV41Html(html,'48.7'),start=rendered.indexOf('/* LEGACY 27 — self-contained WebGL'),end=rendered.indexOf('</script>',start);if(start<0||end<=start)throw Error('Missing V48.8 engine');return (rendered.slice(0,start)+patchV488Defense(patchV488Keeper(rendered.slice(start,end)))+rendered.slice(end)).replace('name="legacy-release" content="48.7"','name="legacy-release" content="48.8"');}
 if(version==='48.7'){const rendered=gameplayV41Html(html,'48.4'),start=rendered.indexOf('/* LEGACY 27 — self-contained WebGL'),end=rendered.indexOf('</script>',start);if(start<0||end<=start)throw Error('Missing V48.7 engine');return patchV487KeeperPresentation(rendered.slice(0,start)+patchV487Keeper(rendered.slice(start,end))+rendered.slice(end)).replace('name="legacy-release" content="48.4"','name="legacy-release" content="48.7"');}
 if(version==='48.4')return patchV484Stadium(patchV484Crowd(gameplayV41Html(html,'48.3'))).replace('name="legacy-release" content="48.3"','name="legacy-release" content="48.4"');
 if(version==='48.3'){const rendered=gameplayV41Html(html,'48.2'),start=rendered.indexOf('/* LEGACY 27 — self-contained WebGL'),end=rendered.indexOf('</script>',start);if(start<0||end<=start)throw Error('Missing V48.3 engine');return patchV483Html(rendered.slice(0,start)+patchV483Engine(rendered.slice(start,end))+rendered.slice(end)).replace('name="legacy-release" content="48.2"','name="legacy-release" content="48.3"');}
 // V48.2 keeps V48.1 stadium and applies the same versioned keeper patch as authority/proof.
 if(version==='48.2'){const rendered=gameplayV41Html(html,'48.1'),start=rendered.indexOf('/* LEGACY 27 — self-contained WebGL'),end=rendered.indexOf('</script>',start);if(start<0||end<=start)throw Error('Missing keeper renderer');return patchV482Presentation(rendered.slice(0,start)+patchV482Keeper(rendered.slice(start,end))+rendered.slice(end)).replace('name="legacy-release" content="48.1"','name="legacy-release" content="48.2"');}
 // V48.1 only changes presentation; proof engine remains 48.0.
 if(version==='48.1')return patchV481Stadium(gameplayV41Html(html,'48.0')).replace('name="legacy-release" content="48.0"','name="legacy-release" content="48.1"');
 if(version==='47.1')return patchV471Html(gameplayV41Html(html,'47.0'));
 const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
 if(start<0||end<=start)throw Error('Missing original V41 engine');
 const engine=patchV41Engine(html.slice(start,end),version);
 html=html.slice(0,start)+(['46.6.2','46.6.5','47.0','47.2','47.3','48.0'].includes(version)?patchV4664Graphics(engine):engine)+html.slice(end);
 const replace=(a,b)=>{if(html.split(a).length!==2)throw Error('V41 UI anchor mismatch: '+a.slice(0,100));html=html.replace(a,b);};
 replace('.act-shoot[data-action="shoot"]::before,.act-shoot[data-action="shoot"]::after{','.act-pass[data-action="pass"]::after,.act-through[data-action="through"]::after,.act-shoot[data-action="shoot"]::before,.act-shoot[data-action="shoot"]::after{');
 replace('.act-shoot[data-action="shoot"]::after{top:-13px;','.act-pass[data-action="pass"]::after,.act-through[data-action="through"]::after,.act-shoot[data-action="shoot"]::after{top:-13px;');
 replace("if(['shoot','pass','through'].includes(obj.a))game.action","if(obj.a==='pass'||obj.a==='through')swipe=dy<-24&&Math.abs(dy)>Math.abs(dx)?'up':'';if(['shoot','pass','through'].includes(obj.a))game.action");
 replace("  obj.btn.dataset.drag=dir;\n }\n e.preventDefault();","  obj.btn.dataset.drag=dir;\n }else if(obj.a==='pass'||obj.a==='through'){const dx=e.clientX-obj.x,dy=e.clientY-obj.y;obj.btn.dataset.drag=dy<-24&&Math.abs(dy)>Math.abs(dx)?'loft':'';}\n e.preventDefault();");
 replace('.act-shoot[data-drag="power"]{','.act[data-drag="loft"]{box-shadow:0 0 0 3px #eacf78,inset 0 0 20px #eacf7855}\n.act-shoot[data-drag="power"]{');
 html=html.replace(/<title>LEGACY 27 V(?:39|40\.1) — ULTIMATE CLUB<\/title>/,'<title>LEGACY 27 V41 — ULTIMATE CLUB</title>');
 const result=patchV465UI(patchV440UI(patchV439UI(patchV438UI(patchV437UI(html)))));return version==='48.0'?installPlayerPresentation(patchV473Html(patchV472Html(patchV471Html(patchV47UI(patchV4665UI(result)))))).replace('name="legacy-release" content="47.3"','name="legacy-release" content="48.0"'):version==='47.3'?installPlayerPresentation(patchV473Html(patchV472Html(patchV471Html(patchV47UI(patchV4665UI(result)))))):version==='47.2'?patchV472Html(patchV471Html(patchV47UI(patchV4665UI(result)))):version==='47.0'?patchV47UI(patchV4665UI(result)):version==='46.6.5'?patchV4665UI(result):result;
}

const V41_POSE="  if(p.v41Pose){\n   const pose=p.v41Pose,t=clamp(pose.elapsed/pose.duration,0,1),arc=Math.sin(PI*t),jump=pose.kind==='header'?.48*arc:pose.kind==='bicycle'?.72*arc:.16*arc;\n   const f=(forward,lateral=0)=>rx(lateral,forward),tor=f(pose.kind==='header'?.27*arc:-.15*arc),head=f(pose.kind==='header'?.48*arc:pose.kind==='bicycle'?-.86*arc:0);\n   const horizontal=pose.kind==='bicycle'&&arc>.42,bodyY=horizontal?1.02+jump:1.47*scale+jump;\n   drawPlayer('cyl',p.x,.012,p.z,1.2,.012,.8,[0,0,0,.23]);\n   drawPlayer('cube',tor.x,bodyY,tor.z,torsoW,horizontal?.45:torsoH,horizontal?1.15:.43,shirt,yaw);\n   drawPlayer('cube',tor.x,bodyY-.39,tor.z,hipW,.22,.43,shorts,yaw);\n   drawPlayer('sphere',head.x,horizontal?bodyY+.12:2.31*scale+jump,head.z,headR,headR*1.08,headR*.96,skin);\n   drawPlayer('sphere',head.x,(horizontal?bodyY+.12:2.31*scale+jump)+.24,head.z,headR,.18,headR,hair);\n   for(const side of [-1,1]){\n    const arm=f(-.2,side*.56);drawPlayer('cyl',arm.x,bodyY+.02,arm.z,armT,armL,armT,skin,yaw);\n    const kick=side===1&&pose.kind!=='header',foot=f(kick?1.08*arc:-.18,side*.21);\n    const footY=horizontal?(kick?1.9*arc+.4:.55):kick?.15+.92*arc:.12+jump;\n    drawPlayer('cube',foot.x,footY+.28,foot.z,legT,.55,legT,shorts,yaw);\n    drawPlayer('cyl',foot.x,footY+.12,foot.z,legT*.92,.29,legT*.92,socks,yaw);\n    drawPlayer('cube',foot.x,footY,foot.z,.29,.17,.45,boot,yaw);\n   }\n   if(i===this.active)drawPlayer('cyl',p.x,.06,p.z,1.55,.025,1.55,color('#4af3df'));\n   return;\n  }";
import {V41_METHODS} from './mechanics.mjs';
