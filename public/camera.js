import {presentationCamera,SEQUENCES} from './presentation.js';
// Canonical simulation remains unchanged. Rotate the presentation and input
// together in half two so screen-right always means screen-right.
export const GRAPHICS=Object.freeze({
 low:{scale:.72,dpr:1,shadow:0,texture:64,segments:6,light:.9,antialias:false},
 medium:{scale:.9,dpr:1.25,shadow:512,texture:128,segments:8,light:1,antialias:true},
 high:{scale:1,dpr:1.6,shadow:1024,texture:256,segments:10,light:1.15,antialias:true},
 ultra:{scale:1,dpr:2,shadow:2048,texture:512,segments:14,light:1.25,antialias:true}
});
export const CAMERAS=Object.freeze({standard:{height:28,back:40,fov:41},near:{height:21,back:30,fov:40},wide:{height:35,back:48,fov:44}});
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
 if(['goalKick','corner','throw'].includes(m.phase)){const v=fieldPoint(b.x,b.y,m.half);return {x:v.x*.8,z:v.z*.7,height:16,back:23,fov:48,side:s,offsetX:0}}
 const flight=b.owner===null?clamp(Math.hypot(b.vx,b.vy)/35,0,1):0,look=fieldPoint(clamp(b.x+b.vx*flight*.32,0,105),clamp(b.y+b.vy*flight*.32,0,68),m.half);
 const separation=Math.hypot(look.x-a.x,look.z-a.z),zoom=1+clamp(separation/65,0,.25)+flight*.08+clamp((1.45-aspect)*.35,0,.25);
 const owner=m.ball.owner===null?null:m.players[m.ball.owner],ahead=owner?((owner.t?-1:1)*s)*4.1:0;const x=clamp(look.x*.72+a.x*.28+ahead,-46,46),z=clamp(look.z*.72+a.z*.28,-25,25);
 return {x,z,height:c.height*zoom*1.035,back:c.back*zoom*1.035,fov:c.fov,side:s,offsetX:0};
}
export function smoothCamera(prev,next,dt){if(!prev||prev.side!==next.side)return {...next};const t=1-Math.exp(-5.4*clamp(dt,0,.1));return {side:next.side,...Object.fromEntries(['x','z','height','back','fov','offsetX','targetY'].map(k=>[k,(prev[k]||0)+((next[k]||0)-(prev[k]||0))*t]))}}
