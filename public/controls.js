import {chargeFor} from './rules.js';
// Pure input functions shared with automated tests.
export const controls={
 offense:{shoot:{label:'SHOOT',dirs:['up','left','right','down']},through:{label:'THROUGH',dirs:['up']},pass:{label:'PASS',dirs:['up']},sprint:{label:'SPRINT & SKILL',dirs:['up','left','right','down']}},
 defense:{shoot:{label:'TACKLE',dirs:[]},through:{label:'SLIDE',dirs:[]},pass:{label:'SWITCH',dirs:[]},sprint:{label:'SPRINT & PRESSURE',dirs:[]}}
};
export function gestureDirection(dx,dy,threshold){return Math.hypot(dx,dy)<threshold?'tap':Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up'}
export function actionFor(mode,role,dir){
 if(role==='sprint')return null;
 if(mode==='defense')return dir==='tap'?({shoot:'tackle',through:'slide',pass:'switch'}[role]||null):null;
 if(dir!=='tap'&&!controls.offense[role]?.dirs.includes(dir))return null;
 if(role==='shoot')return {tap:'shoot',up:'lob',left:'power',right:'low',down:'finesse'}[dir];
 if(role==='pass')return dir==='up'?'cross':'pass';
 if(role==='through')return dir==='up'?'highThrough':'through';
 return null;
}
export function analog(dx,dy,radius){const len=Math.hypot(dx,dy);if(len<radius*.07||radius<=0)return [0,0];const strength=len>=radius?1:Math.max(0,(len/radius-.07)/.93);return [dx/len*strength,dy/len*strength]}
export class InputState{
 constructor(){this.gestures=new Map();this.sprints=new Set();this.actions=[];this.stick=null;this.move=[0,0];this.skillGesture=null}
 begin(id,role,mode,x,y,threshold,now=0){if(this.gestures.has(id)||[...this.gestures.values()].some(g=>g.role===role))return false;this.gestures.set(id,{role,mode,x,y,threshold,dir:'tap',swiped:false,started:now});if(role==='sprint')this.sprints.add(id);else if(mode==='defense'){const action=actionFor(mode,role,'tap');if(action){this.actions.push({action,mode,power:0});this.gestures.get(id).dispatched=true}}return true}
 update(id,x,y){const g=this.gestures.get(id);if(!g)return null;if(g.mode==='defense'&&g.role!=='sprint')return g;const dir=gestureDirection(x-g.x,y-g.y,g.threshold);if(dir!=='tap'){g.swiped=true;g.dir=dir}return g}
 end(id,mode,cancel=false,now=0){const g=this.gestures.get(id);if(!g)return null;this.gestures.delete(id);this.sprints.delete(id);if(cancel||mode!==g.mode||g.dispatched)return g;if(g.role==='sprint'&&mode==='offense'&&g.swiped){this.skillGesture=g.dir;return g}const action=actionFor(g.mode,g.role,g.dir);if(action)this.actions.push({action,mode,power:chargeFor(now-g.started)});return g}
 startStick(id){if(this.stick!==null)return false;this.stick=id;return true}
 moveStick(id,dx,dy,r){if(this.stick===id)this.move=analog(dx,dy,r)}
 endStick(id){if(this.stick===id){this.stick=null;this.move=[0,0]}}
 nextPacket(mode){while(this.actions.length){const a=this.actions.shift();if(a.mode===mode)return a}return null}
 next(mode){return this.nextPacket(mode)?.action??null}
 charge(now){for(const g of this.gestures.values())if(g.mode==='offense'&&(g.role==='shoot'||g.role==='pass'||g.role==='through'))return {role:g.role,power:chargeFor(now-g.started)};return null}
 clear(){this.gestures.clear();this.sprints.clear();this.actions.length=0;this.stick=null;this.move=[0,0];this.skillGesture=null}
}
