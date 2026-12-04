// Pure presentation clock, independent from match simulation.
export const SEQUENCES={intro:4.2,halftime:3.1,outro:3.8};
export class Presentation{
 constructor(){this.kind='intro';this.time=0;this.half=1;this.ended=false}
 observe(m){if(m.finished&&!this.ended){this.ended=true;this.kind='outro';this.time=0}else if(m.half!==this.half){this.half=m.half;this.kind='halftime';this.time=0}}
 step(dt,skip=false){if(!this.kind)return false;this.time+=dt;if(skip||this.time>=SEQUENCES[this.kind]){this.kind=null;this.time=0;return false}return true}
 view(m){return this.kind?{...m,phase:this.kind,phaseTime:this.time}:m.presentation()}
}
export function presentationCamera(kind,t,side){const p=Math.min(1,t/SEQUENCES[kind]),a=p*Math.PI*.72;return {x:-24+48*p,z:-8+12*Math.sin(a),height:kind==='intro'?25+9*Math.sin(a):21+7*Math.sin(a),back:kind==='outro'?43:39,fov:55,side,offsetX:-19+38*p}}
