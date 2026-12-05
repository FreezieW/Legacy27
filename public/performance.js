// Presentation-only timing and diagnostics. Fixed simulation is never scaled by graphics quality.
export const FIXED_STEP=1/60,MAX_STEPS=8,MAX_DEBT=.25;
export function frameBudget(acc,seconds){const total=Math.min(Math.max(0,acc)+Math.max(0,seconds),MAX_DEBT);const steps=Math.min(MAX_STEPS,Math.floor((total+1e-9)/FIXED_STEP));return {steps,remainder:Math.max(0,total-steps*FIXED_STEP),discarded:Math.max(0,acc+seconds-total)}}
export class DynamicResolution{
 constructor(enabled=true){this.enabled=enabled;this.scale=1;this.slow=0;this.fast=0;this.last=-Infinity;this.ema=16.7}
 setEnabled(v){this.enabled=!!v;this.slow=this.fast=0;this.ema=16.7;if(!v)this.scale=1;return this.scale}
 observe(ms,now){if(!this.enabled||ms<=0||!Number.isFinite(ms))return false;this.ema+=.075*(Math.min(250,ms)-this.ema);if(this.ema>23){this.slow++;this.fast=0}else if(this.ema<18.5){this.fast++;this.slow=0}else{this.slow=this.fast=0}if(now-this.last<1200)return false;const prev=this.scale;if(this.slow>=25){this.scale=Math.max(.55,Math.round((this.scale-.10)*100)/100);this.slow=0}else if(this.fast>=100){this.scale=Math.min(1,Math.round((this.scale+.05)*100)/100);this.fast=0}if(this.scale!==prev){this.last=now;return true}return false}
}
export class FrameMetrics{
 constructor(){this.samples=new Float32Array(240);this.cpu=new Float32Array(240);this.count=0;this.index=0;this.calls=0;this.triangles=0;this.geometries=0;this.textures=0}
 push(ms,cpu,info){if(ms>0&&Number.isFinite(ms)){this.samples[this.index]=ms;this.cpu[this.index]=cpu;this.index=(this.index+1)%this.samples.length;this.count=Math.min(this.count+1,this.samples.length)}this.calls=info.render.calls;this.triangles=info.render.triangles;this.geometries=info.memory.geometries;this.textures=info.memory.textures}
 report(){const n=this.count;if(!n)return null;const a=Array.from(this.samples.subarray(0,n)).sort((x,y)=>x-y),sum=a.reduce((s,x)=>s+x,0),tail=a.slice(-Math.max(1,Math.ceil(n*.01)));const recent=Math.min(n,12);let recentSum=0;for(let i=0;i<recent;i++)recentSum+=this.samples[(this.index-1-i+this.samples.length)%this.samples.length];return {currentFps:1000*recent/recentSum,currentFrameMs:recentSum/recent,fps:1000*n/sum,low:1000*tail.length/tail.reduce((s,x)=>s+x,0),frameMs:sum/n,p95:a[Math.min(n-1,Math.ceil(n*.95)-1)],cpuMs:this.cpu.subarray(0,n).reduce((s,x)=>s+x,0)/n,calls:this.calls,triangles:this.triangles,geometries:this.geometries,textures:this.textures,samples:n}}
}

// Offline view is interpolated, not the authoritative simulation. Reuse its buffers and proxy objects.
const MOTION_FIELDS=[['pace',3],['cycle',4],['forward',5],['lateral',6],['windup',7]];
export class LocalInterpolation{
 constructor(){this.before=new Float64Array(22*8);this.valid=false;this.render=null;this.rigs=[];this.ball=null;this.ballBefore=new Float64Array(3)}
 reset(){this.valid=false}
 capture(m){this.valid=true;this.phase=m.phase;this.half=m.half;this.owner=m.ball.owner;this.ballBefore[0]=m.ball.x;this.ballBefore[1]=m.ball.y;this.ballBefore[2]=m.ball.z;for(const p of m.players){const i=p.id*8,a=p.anim||{};this.before[i]=p.x;this.before[i+1]=p.y;this.before[i+2]=a.heading||0;this.before[i+3]=a.pace||0;this.before[i+4]=a.cycle||0;this.before[i+5]=a.forward||0;this.before[i+6]=a.lateral||0;this.before[i+7]=a.windup||0}}
 view(m,alpha){if(!this.valid||m.phase!=='play'||this.phase!==m.phase||this.half!==m.half)return m;const t=Math.max(0,Math.min(1,alpha)),l=(a,b)=>a+(b-a)*t;if(!this.render||Object.getPrototypeOf(this.render)!==m){this.render=Object.create(m);this.rigs=m.players.map(p=>Object.create(p));this.render.players=this.rigs;this.ball=Object.create(m.ball);this.render.ball=this.ball}
 for(const p of m.players){const q=this.rigs[p.id],i=p.id*8;if(Object.getPrototypeOf(q)!==p)Object.setPrototypeOf(q,p);const warp=Math.hypot(p.x-this.before[i],p.y-this.before[i+1])>3;q.x=warp?p.x:l(this.before[i],p.x);q.y=warp?p.y:l(this.before[i+1],p.y);if(p.anim){let a=Object.hasOwn(q,'anim')?q.anim:null;if(!a||Object.getPrototypeOf(a)!==p.anim){a=Object.create(p.anim);q.anim=a}const angle=p.anim.heading-this.before[i+2];a.heading=warp?p.anim.heading:this.before[i+2]+Math.atan2(Math.sin(angle),Math.cos(angle))*t;for(const [k,j] of MOTION_FIELDS)a[k]=warp?p.anim[k]:l(this.before[i+j],p.anim[k]||0)}}
 if(Object.getPrototypeOf(this.ball)!==m.ball)Object.setPrototypeOf(this.ball,m.ball);const snap=this.owner!==m.ball.owner||Math.hypot(m.ball.x-this.ballBefore[0],m.ball.y-this.ballBefore[1])>4;this.ball.x=snap?m.ball.x:l(this.ballBefore[0],m.ball.x);this.ball.y=snap?m.ball.y:l(this.ballBefore[1],m.ball.y);this.ball.z=snap?m.ball.z:l(this.ballBefore[2],m.ball.z);return this.render}
}

// Adaptive visual quality only. Settings are a user-selected ceiling; simulation never reads them.
const TIERS=['low','medium','high','ultra'],SCALES=[1,.82,.76,.68,.59,.50],DENSITY=[1,1,.75,.50,.30,.18];
export function graphicsProfile(quality,level=0){const base=Math.max(0,TIERS.indexOf(quality)),n=Math.max(0,Math.min(5,Math.round(level))),tier=Math.max(0,base-Math.max(0,n-1));return {level:n,tier:TIERS[tier],scale:SCALES[n],shadow:[0,512,1024,2048][tier],shadowHz:[0,15,25,60][tier],density:DENSITY[n],crowdHz:n>=4?0:n>=3?2:n===2?4:Infinity,stadiumDetail:n<3,minorDetails:tier>=1&&n<3,headDetail:n<5,effects:n<4,playerDetail:tier>=2&&n<3}}
export class AdaptiveGraphics{
 constructor(quality='high',enabled=true,initial=0){this.quality=quality;this.enabled=enabled;this.level=enabled?Math.max(0,Math.min(5,initial)):0;this.ema=16.7;this.slow=0;this.fast=0;this.last=-Infinity}
 get profile(){return graphicsProfile(this.quality,this.level)}
 setEnabled(value){this.enabled=!!value;this.ema=16.7;this.slow=this.fast=0;if(!value)this.level=0;return this.profile}
 observe(ms,now){if(!this.enabled||ms<=0||!Number.isFinite(ms))return false;const dt=Math.min(ms,250);this.ema+=(1-Math.exp(-dt/400))*(dt-this.ema);if(this.ema>23){this.slow+=dt;this.fast=0}else if(this.ema<18.4){this.fast+=dt;this.slow=0}else{this.slow=this.fast=0}if(now-this.last<1500)return false;const old=this.level;if(this.slow>=(this.ema>35?650:1500)){this.level=Math.min(5,this.level+1);this.slow=0}else if(this.fast>=10000){this.level=Math.max(0,this.level-1);this.fast=0}if(old!==this.level){this.last=now;return true}return false}
 resetTiming(){this.ema=16.7;this.slow=this.fast=0}
}
export const passBoost=d=>1.15+.10*Math.max(0,Math.min(1,(d-8)/25));
