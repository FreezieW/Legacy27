// Client-only presentation. No draw or economy logic lives here.
import * as T from './three.module.js';import {createPlayers} from './world3d.js';import {newMotion} from './animation.js';
export function tunnel(canvas,card,quality,style){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.1,80),renderer=new T.WebGLRenderer({canvas,antialias:quality==='high'||quality==='ultra',powerPreference:'low-power'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,quality==='low'?1:quality==='medium'?1.25:1.75));
 const color=style.color,night=style.kind==='totw'?0x07080c:0x101727;scene.background=new T.Color(night);scene.fog=new T.FogExp2(night,.045);
 const mats={wall:new T.MeshStandardMaterial({color:night,roughness:.65,metalness:.45}),floor:new T.MeshStandardMaterial({color:0x202a38,roughness:.26,metalness:.65}),trim:new T.MeshBasicMaterial({color}),door:new T.MeshStandardMaterial({color:style.kind==='icon'?0xe6e1d2:0x29313d,metalness:.7,roughness:.38}),black:new T.MeshBasicMaterial({color:0x0b111c})};
 function box(w,h,d,x,y,z,mat){const o=new T.Mesh(new T.BoxGeometry(w,h,d),mat);o.position.set(x,y,z);scene.add(o);return o}
 box(8,.15,28,0,-.08,4,mats.floor);box(8,.22,22,0,5.2,5,mats.wall);for(const s of [-1,1])box(.25,5.3,25,s*4,2.6,4,mats.wall);
 for(let z=0;z<=17;z+=2.1){for(const s of [-1,1]){box(.10,4.2,.12,s*3.85,2.5,z,mats.trim);box(.10,.12,1.3,s*3.4,.15,z,mats.trim);box(.12,.20,1.65,s*3.7,3.8,z,mats.trim)}box(7.7,.07,.07,0,4.8,z,mats.trim)}
 const left=box(3.7,4.65,.3,-1.85,2.35,-.3,mats.door),right=box(3.7,4.65,.3,1.85,2.35,-.3,mats.door);
 const floorStage=box(8,.25,9,0,-.12,-4,mats.floor);box(8,5,.25,0,2.5,-8.6,mats.wall);
 for(const s of [-1,1]){box(.13,4.6,.15,s*3.8,2.3,-.55,mats.trim);box(.1,2.5,4,s*3.75,2.1,-4,mats.trim)}
 scene.add(new T.HemisphereLight(0xfff3d9,0x24324f,2));const key=new T.DirectionalLight(color,3);key.position.set(1,5,4);scene.add(key);const light=new T.PointLight(color,38,16);light.position.set(0,3,-2);scene.add(light);
 const particleCount=quality==='low'?70:quality==='medium'?130:style.walkout?330:150,geo=new T.BufferGeometry(),positions=new Float32Array(particleCount*3),seeds=Array.from({length:particleCount},(_,i)=>({x:Math.sin(i*12.9898)*3.8,z:Math.cos(i*78.233)*4-2,y:(i*.137)%4.8,v:.5+(i%7)*.15}));geo.setAttribute('position',new T.BufferAttribute(positions,3));const particles=new T.Points(geo,new T.PointsMaterial({color,size:quality==='low'?.08:.065,transparent:true,opacity:.9}));scene.add(particles);particles.visible=false;
 let rig=null,actor=null;
 if(style.walkout){const cards=Array(11).fill(null);cards[9]=card;rig=createPlayers(T,{scene,cfg:{segments:quality==='low'?6:quality==='medium'?8:12,shadow:0}},cards,[]);const states=Array.from({length:22},(_,id)=>({id,t:+(id>=11),n:id%11,x:52.5,y:34,sentOff:true,anim:newMotion({t:+(id>=11)})}));actor=states[9];actor.anim.heading=0;rig.update(states,1,.016,true,{time:0,ball:{owner:null},players:states,phase:'play'},camera)}
 const clamp=x=>Math.max(0,Math.min(1,x));let disposed=false;
 function draw(t){if(disposed)return;const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);if(canvas.width!==Math.round(w*renderer.getPixelRatio())||canvas.height!==Math.round(h*renderer.getPixelRatio())){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
 const p=clamp(t/2.5),door=clamp((t-2.0)/.85),reveal=clamp((t-style.reveal)/1.2);left.position.x=-1.85-door*3.6;right.position.x=1.85+door*3.6;camera.position.set(style.walkout?reveal*1.6:0,1.9+reveal*.2,13-p*10-reveal*1.5);camera.lookAt(style.walkout?-.45:0,1.7,-2.8);
 light.intensity=25+door*45+Math.sin(t*5)*3;particles.visible=t>style.reveal-.2;if(particles.visible){for(let i=0;i<particleCount;i++){const s=seeds[i],age=t-style.reveal;positions[i*3]=s.x+Math.sin(age+i)*.15;positions[i*3+1]=((s.y-age*s.v)%4.8+4.8)%4.8;positions[i*3+2]=s.z+Math.sin(age*.7+i)*.25}geo.attributes.position.needsUpdate=true}
 if(rig&&actor){const a=Math.max(0,t-style.reveal),walk=clamp(a/1.45);actor.sentOff=t<style.reveal-.35;actor.x=51.2;actor.y=29+walk*5;actor.anim.pace=walk<1?3.5:0;actor.anim.cycle=a*8;const m={time:t,ball:{owner:null},players:Array.from({length:10},()=>actor),phase:walk>=1?'celebration':'play',phaseTime:Math.min(3.8,a-1.45),goal:{team:0,scorer:9,celebration:1}};rig.update([actor],1,.016,false,m,camera)}
 renderer.render(scene,camera)
 }
 function dispose(){if(disposed)return;disposed=true;const materials=new Set(),geometries=new Set(),textures=new Set();scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){materials.add(m);if(m.map)textures.add(m.map)}if(o.isInstancedMesh)o.dispose?.()});for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();renderer.dispose();renderer.forceContextLoss?.()}
 return {draw,dispose}
}
