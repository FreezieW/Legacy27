// Presentation-only timing and diagnostics. Fixed simulation is never scaled by graphics quality.
export const FIXED_STEP=1/60,MAX_STEPS=4;
export function frameBudget(acc,seconds){const total=Math.min(Math.max(0,acc)+Math.max(0,seconds),FIXED_STEP*MAX_STEPS);const steps=Math.min(MAX_STEPS,Math.floor((total+1e-9)/FIXED_STEP));return {steps,remainder:Math.max(0,total-steps*FIXED_STEP),discarded:Math.max(0,acc+seconds-total)}}
export class DynamicResolution{
 constructor(enabled=true){this.enabled=enabled;this.scale=1;this.slow=0;this.fast=0;this.last=-Infinity;this.ema=16.7}
 setEnabled(v){this.enabled=!!v;this.slow=this.fast=0;this.ema=16.7;if(!v)this.scale=1;return this.scale}
 observe(ms,now){if(!this.enabled||ms<=0||ms>250)return false;this.ema+=.075*(ms-this.ema);if(this.ema>23){this.slow++;this.fast=0}else if(this.ema<18.5){this.fast++;this.slow=0}else{this.slow=this.fast=0}if(now-this.last<1200)return false;const prev=this.scale;if(this.slow>=25){this.scale=Math.max(.55,Math.round((this.scale-.10)*100)/100);this.slow=0}else if(this.fast>=100){this.scale=Math.min(1,Math.round((this.scale+.05)*100)/100);this.fast=0}if(this.scale!==prev){this.last=now;return true}return false}
}
export class FrameMetrics{
 constructor(){this.samples=new Float32Array(240);this.cpu=new Float32Array(240);this.count=0;this.index=0;this.calls=0;this.triangles=0;this.geometries=0;this.textures=0}
 push(ms,cpu,info){if(ms>0&&ms<=250){this.samples[this.index]=ms;this.cpu[this.index]=cpu;this.index=(this.index+1)%this.samples.length;this.count=Math.min(this.count+1,this.samples.length)}this.calls=info.render.calls;this.triangles=info.render.triangles;this.geometries=info.memory.geometries;this.textures=info.memory.textures}
 report(){const n=this.count;if(!n)return null;const a=Array.from(this.samples.subarray(0,n)).sort((x,y)=>x-y),sum=a.reduce((s,x)=>s+x,0),tail=a.slice(-Math.max(1,Math.ceil(n*.01)));return {fps:1000*n/sum,low:1000*tail.length/tail.reduce((s,x)=>s+x,0),frameMs:sum/n,p95:a[Math.min(n-1,Math.ceil(n*.95)-1)],cpuMs:this.cpu.subarray(0,n).reduce((s,x)=>s+x,0)/n,calls:this.calls,triangles:this.triangles,geometries:this.geometries,textures:this.textures,samples:n}}
}
