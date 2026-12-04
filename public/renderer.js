import {SEQUENCES} from './presentation.js';
import * as THREE from './three.module.js';
import {createWorld,createPlayers} from './world3d.js';
import {settings,fieldPoint,halfSign,cameraTarget,smoothCamera} from './camera.js';
export function createRenderer(canvas,radar,label,cards,quality,cameraMode,options={}){
 const prefs=settings(quality,cameraMode),world=createWorld(THREE,prefs.quality,options.stadium,options.time),{scene,ball,ballShadow,ring,cfg}=world;
 let renderer;
 try{renderer=new THREE.WebGLRenderer({canvas,antialias:cfg.antialias,alpha:false,powerPreference:prefs.quality==='low'?'low-power':'high-performance'})}
 catch(e){disposeScene(scene);throw new Error('WebGL 2 ist auf diesem Gerät nicht verfügbar.')}
 renderer.shadowMap.enabled=!!cfg.shadow;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
 const camera=new THREE.PerspectiveCamera(43,1,.3,260),players=createPlayers(THREE,world,cards),radarCtx=radar.getContext('2d'),proj=new THREE.Vector3(),axis=new THREE.Vector3(),delta=new THREE.Quaternion();
 // Small jersey number plates. Textures shared between the two teams.
 const nums=[];for(let i=0;i<11;i++){const c=document.createElement('canvas');c.width=64;c.height=64;const ctx=c.getContext('2d');ctx.clearRect(0,0,64,64);ctx.font='bold 46px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText(String(i+1),32,34);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;nums.push(new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:THREE.DoubleSide}))}
 const numberGeo=new THREE.PlaneGeometry(.23,.23);
 for(let i=0;i<22;i++){const mesh=new THREE.Mesh(numberGeo,nums[i%11]);mesh.position.set(0,.08,-.166);mesh.rotation.y=Math.PI;players.roots[i].spine.add(mesh)}
 const blob=new THREE.InstancedMesh(new THREE.CircleGeometry(.38,12).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x102716,transparent:true,opacity:.24,depthWrite:false}),22),shadowDummy=new THREE.Object3D();if(!cfg.shadow)scene.add(blob);else{blob.geometry.dispose();blob.material.dispose();blob.dispose()}
 let view=null,lastHalf=0,lastX=null,lastZ=null,lastRadar=-1,disposed=false,contextLost=false,elapsed=0,netActive=false;
 function resize(){const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,cfg.dpr)*cfg.scale);renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();const rr=radar.getBoundingClientRect();radar.width=Math.max(1,Math.round(rr.width*1.5));radar.height=Math.max(1,Math.round(rr.height*1.5));lastRadar=-1}
 function map(m){const c=radarCtx,w=radar.width,h=radar.height;if(!c)return;c.clearRect(0,0,w,h);c.fillStyle='#112d22c9';c.fillRect(0,0,w,h);c.strokeStyle='#e3f0e38c';c.lineWidth=1;c.strokeRect(2,2,w-4,h-4);c.beginPath();c.moveTo(w/2,2);c.lineTo(w/2,h-2);c.stroke();c.beginPath();c.ellipse(w/2,h/2,w*.087,h*.134,0,0,Math.PI*2);c.stroke();for(const p of m.players){const v=fieldPoint(p.x,p.y,m.half);c.fillStyle=p.id===m.active?'#deff54':p.t?'#f7687e':'#64caff';c.beginPath();c.arc((v.x/105+.5)*(w-4)+2,(v.z/68+.5)*(h-4)+2,p.id===m.active?3:2,0,Math.PI*2);c.fill()}const v=fieldPoint(m.ball.x,m.ball.y,m.half);c.fillStyle='#fff';c.beginPath();c.arc((v.x/105+.5)*(w-4)+2,(v.z/68+.5)*(h-4)+2,2.4,0,Math.PI*2);c.fill()}
 function draw(m,dt,ts){if(disposed||contextLost)return;const changed=lastHalf!==m.half,sign=halfSign(m.half),b=m.ball,p=m.players[m.phase==='celebration'?m.goal.scorer:m.active],v=fieldPoint(b.x,b.y,m.half);players.update(m.players,sign,Math.max(dt,.001),changed,m,camera);
  if(!cfg.shadow){for(const q of m.players){const f=fieldPoint(q.x,q.y,m.half);shadowDummy.position.set(f.x,.027,f.z);shadowDummy.updateMatrix();blob.setMatrixAt(q.id,shadowDummy.matrix)}blob.instanceMatrix.needsUpdate=true}elapsed+=dt;world.venue.update(m,elapsed,dt,camera);const ripple=m.phase==='celebration'?Math.max(0,1-m.phaseTime/1.2):0;if(ripple>0||netActive){for(const net of world.nets){const pos=net.geometry.attributes.position,goalSide=m.goal?(m.goal.team===0?1:-1)*sign:0;for(let i=0;i<pos.count;i++){const X=net.base[i*3],Y=net.base[i*3+1],Z=net.base[i*3+2],amount=net.side===goalSide?ripple*Math.sin(m.phaseTime*21-Z*.4)*.21*Math.min(1,Math.abs(X-net.side*52.5)/2.15)*Math.sin(Math.PI*Y/2.44):0;pos.setX(i,X+amount*net.side)}pos.needsUpdate=true}netActive=ripple>0}
  const height=Math.max(.11,Number.isFinite(b.z)?b.z:.11);ball.position.set(v.x,height,v.z);
  if(!changed&&lastX!==null){const dx=v.x-lastX,dz=v.z-lastZ,d=Math.hypot(dx,dz);if(d>.0001&&d<5){axis.set(dz,0,-dx).normalize();delta.setFromAxisAngle(axis,Math.min(d/.11,Math.PI));ball.quaternion.premultiply(delta)}}lastX=v.x;lastZ=v.z;
  ballShadow.position.set(v.x,.031,v.z);ballShadow.scale.setScalar(1+Math.min(height,5)*.11);ballShadow.material.opacity=.34/(1+height*.4);
  const active=fieldPoint(p.x,p.y,m.half);ring.position.set(active.x,.033,active.z);const cinematic=m.phase==='celebration'||m.phase==='replay'||Object.hasOwn(SEQUENCES,m.phase);ring.visible=!cinematic;
  view=smoothCamera(view,cameraTarget(m,prefs.camera,camera.aspect),dt);camera.position.set(view.x+(view.offsetX||0),view.height,view.z+view.back);camera.fov=view.fov;camera.updateProjectionMatrix();camera.lookAt(view.x,0,view.z);camera.updateMatrixWorld(true);
  proj.set(active.x,(players.roots[p.id].body.height/100)+.28,active.z).project(camera);label.hidden=cinematic||proj.z>1||Math.abs(proj.x)>1||Math.abs(proj.y)>1;label.style.left=(proj.x*.5+.5)*100+'%';label.style.top=(-proj.y*.5+.5)*100+'%';const name=cards[p.n]?.name||'Spieler '+(p.n+1);if(label.textContent!==name)label.textContent=name;
  radar.hidden=cinematic;if(!radar.hidden&&(lastRadar<0||ts-lastRadar>=80)){map(m);lastRadar=ts}renderer.render(scene,camera);lastHalf=m.half;
 }
 function lost(e){e.preventDefault();contextLost=true;canvas.dispatchEvent(new CustomEvent('legacy-render-error',{detail:'Die WebGL-Verbindung wurde unterbrochen. Bitte das Match neu starten.'}))}
 canvas.addEventListener('webglcontextlost',lost);
 function dispose(){if(disposed)return;disposed=true;canvas.removeEventListener('webglcontextlost',lost);disposeScene(scene);renderer.dispose();renderer.forceContextLoss()}
 resize();return {resize,draw,dispose};
}
function disposeScene(scene){const geos=new Set(),mats=new Set(),textures=new Set();scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geos.add(o.geometry);for(const mat of (Array.isArray(o.material)?o.material:o.material?[o.material]:[])){mats.add(mat);for(const v of Object.values(mat))if(v?.isTexture)textures.add(v)}});geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());textures.forEach(t=>t.dispose())}
