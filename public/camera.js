import {presentationCamera,SEQUENCES} from './presentation.js';
// Canonical simulation remains unchanged. Rotate the presentation and input
// together in half two so screen-right always means screen-right.
export const GRAPHICS=Object.freeze({
 low:{scale:.65,dpr:1,shadow:0,texture:64,segments:6,light:.9,antialias:false,shadowHz:0},
 medium:{scale:.85,dpr:1.15,shadow:512,texture:128,segments:8,light:1,antialias:false,shadowHz:20},
 high:{scale:1,dpr:1.5,shadow:1024,texture:256,segments:10,light:1.15,antialias:true,shadowHz:30},
 ultra:{scale:1,dpr:2,shadow:2048,texture:512,segments:14,light:1.25,antialias:true,shadowHz:60}
});
export const CAMERAS=Object.freeze({standard:{height:20.16,back:28.8,fov:41},near:{height:16.8,back:24,fov:40},wide:{height:25.2,back:34.56,fov:44}});
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const halfSign=half=>half===2?-1:1;
export function fieldPoint(x,y,half){const s=halfSign(half);return {x:(x-52.5)*s,z:(y-34)*s}}
export function screenInput(x,y,half){const s=halfSign(half);return {moveX:x*s,moveY:y*s}}
export function settings(quality,camera){return {quality:Object.hasOwn(GRAPHICS,quality)?quality:'high',camera:Object.hasOwn(CAMERAS,camera)?camera:'standard'}}
export function cameraTarget(m,preset='standard',aspect=16/9){
 const c=CAMERAS[preset]||CAMERAS.standard,b=m.ball,p=m.players[m.active]||m.players[0],s=halfSign(m.half),a=fieldPoint(p.x,p.y,m.half);
 if(Object.hasOwn(SEQUENCES,m.phase))return presentationCamera(m.phase,m.phaseTime,s);
 if((['freeKick','penalty','indirect'].includes(m.phase)&&m.restart)||m.setFlight?.kind==='penalty'){const r=m.restart||m.setFlight,v=fieldPoint(r.x,r.y,m.half),sign=(r.team?-1:1)*s,aim=m.setFlight?.kind==='penalty'&&m.setFlight.team===1?0:r.team===1?0:r.aim||0,height=r.kind==='penalty'?.45:r.team===1?.45:r.height??.45;return {x:v.x+sign*Math.min(9,r.distance*.4),z:v.z+(34-r.y)*s*.23+(r.kind==='penalty'?0:aim*s*1.35),height:3.8+r.distance*.085+height*.65,back:r.kind==='freeKick'?sign*.9:0,fov:57,side:s,offsetX:-sign*Math.min(23,11+r.distance*.4),targetY:.75+height*.65}}if(m.phase==='offsideReplay'&&m.decision){const v=fieldPoint(m.decision.line,34,m.half);return {x:v.x,z:0,height:22,back:38,fov:47,side:s,offsetX:0}}if(m.phase==='card'&&m.decision){const q=m.players[m.decision.offender],v=fieldPoint(q.x,q.y,m.half);return {x:v.x,z:v.z,height:4,back:9,fov:50,side:s,offsetX:3}}if(m.phase==='celebration'&&m.goal){const q=m.players[m.goal.celebrator??m.goal.scorer],v=fieldPoint(q.x,q.y,m.half),t=m.phaseTime;return {x:v.x,z:v.z,height:5.2,back:10.4,fov:53,side:s,offsetX:Math.sin(t*.65)*2.8}}
 if(m.phase==='replay'){const v=fieldPoint(b.x,b.y,m.half);return {x:v.x*.7+a.x*.3,z:v.z*.7+a.z*.3,height:11,back:20,fov:49,side:s,offsetX:-10}}
 if(['goalKick','corner','throw'].includes(m.phase)){const v=fieldPoint(b.x,b.y,m.half);return {x:clamp(v.x*.92,-49,49),z:clamp(v.z*.86,-29,29),height:16,back:23,fov:44,side:s,offsetX:0}}
 const flight=b.owner===null?clamp(Math.hypot(b.vx||0,b.vy||0)/35,0,1):0,ball=fieldPoint(b.x,b.y,m.half),look=fieldPoint(clamp(b.x+clamp((b.vx||0)*flight*.11,-4,4),0,105),clamp(b.y+clamp((b.vy||0)*flight*.11,-3,3),0,68),m.half);
 // The ball stays the anchor. A remote selected defender must not pull the camera across the pitch.
 const zoom=1+clamp((1.45-aspect)*.06,0,.045);
 const owner=b.owner===null?null:m.players[b.owner],direction=owner?(owner.t?-1:1)*s:Math.abs(b.vx||0)>2?Math.sign(b.vx)*s:0,ahead=direction*3.4*clamp(aspect/1.6,.4,1);
 const x=clamp(look.x+clamp(a.x-ball.x,-8,8)*.09+ahead,-49,49),z=clamp(look.z+clamp(a.z-ball.z,-6,6)*.09,-29,29);
 return {x,z,height:c.height*zoom,back:c.back*zoom,fov:c.fov,side:s,offsetX:0,tracking:true,ballX:ball.x,ballZ:ball.z,aspect};
}
// Use bounded integration intervals so slow display frames do not change the follow dynamics.
export function smoothCamera(prev,next,dt){if(!prev||prev.side!==next.side)return {...next};let left=clamp(dt,0,.1),view=prev;while(left>1e-8){const step=Math.min(1/60,left);view=smoothCameraStep(view,next,step);left-=step}return view}
function smoothCameraStep(prev,next,dt){if(!prev||prev.side!==next.side)return {...next};const step=clamp(dt,0,.1),out={side:next.side,tracking:next.tracking};for(const k of ['x','z','height','back','fov','offsetX','targetY']){const a=prev[k]||0,b=next[k]||0,delta=b-a;if(next.tracking&&prev.tracking&&(k==='x'||k==='z')){const dead=.32,error=Math.sign(delta)*Math.max(0,Math.abs(delta)-dead),ball=k==='x'?next.ballX:next.ballZ,safe=k==='x'?clamp(next.back*(next.aspect||1.7)*.30,6,14):8,urgent=Math.max(0,Math.abs(ball-a)-safe),rate=2.65+Math.min(5,urgent*.8),targetV=clamp(error*rate,-(14+urgent*4),14+urgent*4),key=k+'Velocity',v=(prev[key]||0)+(targetV-(prev[key]||0))*(1-Math.exp(-step*(6+urgent*.5)));out[key]=v;out[k]=a+clamp(v*step,Math.min(0,delta),Math.max(0,delta));}else{const rate=['height','back','fov'].includes(k)?3.8:6.4;out[k]=a+delta*(1-Math.exp(-rate*step));}}if(next.tracking&&prev.tracking){const h=out.height,back=out.back,L=Math.hypot(h,back),tan=Math.tan(out.fov*Math.PI/360),limit=.88*tan,near=limit*L*L/(h+limit*back),far=h>limit*back?limit*L*L/(h-limit*back):100;out.z=clamp(out.z,next.ballZ-near,next.ballZ+far);const depth=L-(next.ballZ-out.z)*back/L,margin=Math.max(2,limit*depth*(next.aspect||1.7));out.x=clamp(out.x,next.ballX-margin,next.ballX+margin);}return out;}
