// Three.js scene construction. No DOM, WebGL context or simulation writes.
import {GRAPHICS} from './camera.js';
export function createWorld(T,quality='high'){
 const cfg=GRAPHICS[quality]||GRAPHICS.high,scene=new T.Scene();scene.background=new T.Color(0x9ab8c5);scene.fog=new T.Fog(0x9ab8c5,105,225);
 const material=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.88,...extra});
 const groundMat=material(0x397547),grassMat=material(0xffffff),white=new T.MeshBasicMaterial({color:0xe9f1dc});
 // Seeded repeatable grass microtexture; GPU quality only, never physics.
 const size=cfg.texture,data=new Uint8Array(size*size*4);let seed=271;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const shade=220+(seed>>>27),i=(y*size+x)*4;data[i]=shade;data[i+1]=Math.min(255,shade+7);data[i+2]=shade-8;data[i+3]=255}
 const grass=new T.DataTexture(data,size,size,T.RGBAFormat);grass.colorSpace=T.SRGBColorSpace;grass.wrapS=grass.wrapT=T.RepeatWrapping;grass.magFilter=T.LinearFilter;grass.minFilter=T.LinearMipmapLinearFilter;grass.generateMipmaps=true;grass.repeat.set(4,28);grass.needsUpdate=true;grassMat.map=grass;
 function mesh(geo,mat,x,y,z,cast=false,receive=false){const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=receive;scene.add(m);return m}
 function box(w,h,d,mat,x,y,z,cast=false){return mesh(new T.BoxGeometry(w,h,d),mat,x,y,z,cast,true)}
 box(145,.22,108,groundMat,0,-.15,0);
 const stripeGeo=new T.PlaneGeometry(7.5,68),stripes=new T.InstancedMesh(stripeGeo,grassMat,14),dummy=new T.Object3D();
 for(let i=0;i<14;i++){dummy.position.set(-52.5+3.75+i*7.5,.005,0);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();stripes.setMatrixAt(i,dummy.matrix);stripes.setColorAt(i,new T.Color(i%2?0x39864a:0x347b43))}stripes.receiveShadow=true;scene.add(stripes);
 // Markings are thin solid ground-plane triangles, not 2D screen artwork.
 const verts=[];function segment(x,z,X,Z,width=.105){const dx=X-x,dz=Z-z,l=Math.hypot(dx,dz)||1,a=-dz/l*width/2,b=dx/l*width/2;verts.push(x+a,.022,z+b,x-a,.022,z-b,X+a,.022,Z+b,x-a,.022,z-b,X-a,.022,Z-b,X+a,.022,Z+b)}
 function rect(x,z,w,h){segment(x,z,x+w,z);segment(x+w,z,x+w,z+h);segment(x+w,z+h,x,z+h);segment(x,z+h,x,z)}
 function arc(x,z,r,start,end,n=48){for(let i=0;i<n;i++){const a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n;segment(x+r*Math.cos(a),z+r*Math.sin(a),x+r*Math.cos(b),z+r*Math.sin(b))}}
 rect(-52.5,-34,105,68);segment(0,-34,0,34);arc(0,0,9.15,0,Math.PI*2,64);
 for(const side of [-1,1]){const goal=side*52.5;rect(Math.min(goal,goal-side*16.5),-20.16,16.5,40.32);rect(Math.min(goal,goal-side*5.5),-9.16,5.5,18.32);const px=goal-side*11,angle=Math.acos(5.5/9.15);arc(px,0,9.15,side===1?Math.PI-angle:-angle,side===1?Math.PI+angle:angle,30);for(const z of [-34,34]){const start=side===1?(z<0?Math.PI/2:Math.PI):(z<0?0:-Math.PI/2);arc(goal,z,1,start,start+Math.PI/2,8)}}
 const marks=new T.BufferGeometry();marks.setAttribute('position',new T.Float32BufferAttribute(verts,3));white.side=T.DoubleSide;mesh(marks,white,0,0,0);
 for(const x of [-41.5,0,41.5]){const dot=mesh(new T.CircleGeometry(.12,12),white,x,.023,0);dot.rotation.x=-Math.PI/2}
 const post=material(0xf4f7f4,{roughness:.5}),netMat=new T.LineBasicMaterial({color:0xd9e6db,transparent:true,opacity:.65});
 function bar(a,b,r=.06){const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A),m=mesh(new T.CylinderGeometry(r,r,v.length(),8),post,0,0,0,true);m.position.copy(A.add(B).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize())}
 for(const s of [-1,1]){
  const x=s*52.5,back=x+s*2.15,lo=-3.66,hi=3.66,h=2.44;
  for(const z of [lo,hi]){bar([x,0,z],[x,h,z]);bar([x,h,z],[back,h,z],.035);bar([back,h,z],[back,0,z],.035)}
  bar([x,h,lo],[x,h,hi]);bar([back,h,lo],[back,h,hi],.035);
  const a=[];const ln=(x,y,z,X,Y,Z)=>a.push(x,y,z,X,Y,Z);
  for(let i=0;i<=24;i++){const z=lo+(hi-lo)*i/24;ln(back,0,z,back,h,z);ln(x,h,z,back,h,z)}
  for(let i=0;i<=8;i++){const y=h*i/8;ln(back,y,lo,back,y,hi);for(const z of [lo,hi])ln(x,y,z,back,y,z)}
  for(let i=0;i<=8;i++){const X=x+(back-x)*i/8;ln(X,h,lo,X,h,hi);for(const z of [lo,hi])ln(X,0,z,X,h,z)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));scene.add(new T.LineSegments(g,netMat));
 }
 // Stadium foundation: low advertising boundary and tiered distant stands.
 const concrete=material(0x445861),seats=[material(0x264452),material(0x395d69),material(0x607d83)],boards=material(0x112f37);
 for(const z of [-40,40])box(115,1.05,.25,boards,0,.5,z);
 for(const x of [-59,59])box(.25,1.05,76,boards,x,.5,0);
 for(let i=0;i<6;i++){box(127,.85,2.4,seats[i%3],0,.43+i*.78,-45-i*2.4);for(const side of [-1,1])box(2.4,.85,89,seats[(i+1)%3],side*(64+i*2.4),.43+i*.78,0)}
 box(140,1,2.5,concrete,0,.5,-43);box(140,.45,2,concrete,0,.2,44);
 const hemi=new T.HemisphereLight(0xe4f3ff,0x557147,2.05*cfg.light);scene.add(hemi);
 const sun=new T.DirectionalLight(0xfff0d7,2.1*cfg.light);sun.position.set(-38,62,20);scene.add(sun);sun.castShadow=cfg.shadow>0;sun.shadow.mapSize.set(cfg.shadow||512,cfg.shadow||512);Object.assign(sun.shadow.camera,{left:-65,right:65,top:58,bottom:-58,near:1,far:150});sun.shadow.bias=-.0002;sun.shadow.normalBias=.035;
 const ballMat=material(0xf7f7f0,{roughness:.52});const ball=new T.Group();const sphere=new T.Mesh(new T.SphereGeometry(.11,Math.max(12,cfg.segments*2),12),ballMat);sphere.castShadow=cfg.shadow>0;ball.add(sphere);
 // Raised black panels on the actual sphere, not a screen sprite.
 const panelMat=material(0x17252b),panelGeo=new T.CircleGeometry(.036,5);for(const [x,y,z] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]]){const n=new T.Vector3(x,y,z).normalize(),p=new T.Mesh(panelGeo,panelMat);p.position.copy(n.clone().multiplyScalar(.112));p.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),n);ball.add(p)}scene.add(ball);
 const shadowMat=new T.MeshBasicMaterial({color:0x0b2913,transparent:true,opacity:.34,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const ballShadow=mesh(new T.CircleGeometry(.18,20),shadowMat,0,.031,0);ballShadow.rotation.x=-Math.PI/2;
 const ring=mesh(new T.RingGeometry(.48,.57,32),new T.MeshBasicMaterial({color:0xe2ff55,side:T.DoubleSide,depthWrite:false}),0,.032,0);ring.rotation.x=-Math.PI/2;
 return {scene,ball,ballShadow,ring,cfg,sun};
}
// Batched articulated humanoids: shared geometry, per-instance team/skin colors,
// joint transforms. Future rigged GLTF models can implement the same update API.
export function createPlayers(T,world){
 const {scene,cfg}=world,mat=new T.MeshStandardMaterial({roughness:.82,vertexColors:false}),seg=cfg.segments;
 const batches={};const spec={
 torso:[new T.CylinderGeometry(.235,.17,.48,seg),22],shorts:[new T.BoxGeometry(.37,.23,.26),22],head:[new T.SphereGeometry(.125,seg,seg),22],hair:[new T.SphereGeometry(.127,seg,seg,0,Math.PI*2,0,Math.PI*.48),22],
 upperArm:[new T.CylinderGeometry(.075,.067,.25,seg),44],forearm:[new T.CylinderGeometry(.06,.046,.24,seg),44],hand:[new T.SphereGeometry(.054,seg,seg),44],
 thigh:[new T.CylinderGeometry(.095,.078,.35,seg),44],shin:[new T.CylinderGeometry(.075,.055,.34,seg),44],shoe:[new T.BoxGeometry(.135,.09,.235),44]
 };
 for(const [k,[g,count]] of Object.entries(spec)){const b=new T.InstancedMesh(g,mat,count);b.instanceMatrix.setUsage(T.DynamicDrawUsage);b.castShadow=cfg.shadow>0&&['torso','head','thigh','shin'].includes(k);b.receiveShadow=cfg.shadow>0;b.frustumCulled=false;scene.add(b);batches[k]=b}
 const roots=[];const skin=[0xd9aa83,0x9a6549,0xe6b995,0x69432e,0xc58b60],jerseys=[0x31a7e8,0xe64b64],shorts=[0x163754,0x451b31],keepers=[0xe9c548,0x56d685];
 function obj(parent,x,y,z){const o=new T.Object3D();o.position.set(x,y,z);parent.add(o);return o}
 function part(root,k,index,parent,x,y,z,color){const o=obj(parent,x,y,z);batches[k].setColorAt(index,new T.Color(color));root.parts.push({k,index,o});return o}
 for(let i=0;i<22;i++){
  const t=+(i>=11),n=i%11,root=new T.Group(),r={root,parts:[],legs:[],arms:[],phase:i*.7,angle:t?-Math.PI/2:Math.PI/2,lastX:null,lastZ:null};
  scene.add(root);roots.push(r);const jersey=n===0?keepers[t]:jerseys[t],pants=n===0?0x24352c:shorts[t],tone=skin[i%skin.length];
  part(r,'torso',i,root,0,1.27,0,jersey);part(r,'shorts',i,root,0,.92,0,pants);part(r,'head',i,root,0,1.68,0,tone);part(r,'hair',i,root,0,1.71,0,0x342820);
  for(let j=0;j<2;j++){const s=j?1:-1,k=i*2+j,hip=obj(root,s*.11,.80,0),knee=obj(hip,0,-.37,0);part(r,'thigh',k,hip,0,-.17,0,pants);part(r,'shin',k,knee,0,-.17,0,jersey);part(r,'shoe',k,knee,0,-.385,.045,0x172327);r.legs.push({hip,knee});
   const shoulder=obj(root,s*.28,1.45,0),elbow=obj(shoulder,0,-.25,0);shoulder.rotation.z=s*.16;part(r,'upperArm',k,shoulder,0,-.105,0,jersey);part(r,'forearm',k,elbow,0,-.11,0,tone);part(r,'hand',k,elbow,0,-.245,0,tone);r.arms.push({shoulder,elbow});}
 }
 for(const b of Object.values(batches))if(b.instanceColor)b.instanceColor.needsUpdate=true;
 function update(states,sign,dt,reset=false,match=null){
  for(const p of states){const r=roots[p.id],x=(p.x-52.5)*sign,z=(p.y-34)*sign,dx=reset||r.lastX===null?0:x-r.lastX,dz=reset||r.lastZ===null?0:z-r.lastZ;const d=Math.hypot(dx,dz),speed=Math.min(10,d/Math.max(dt,.001));r.lastX=x;r.lastZ=z;
   if(d>.003&&d<4){const target=Math.atan2(dx,dz),delta=Math.atan2(Math.sin(target-r.angle),Math.cos(target-r.angle));r.angle+=delta*(1-Math.exp(-18*dt))}else if(reset)r.angle=(p.t?-1:1)*sign*Math.PI/2;
   const amp=d>4?0:Math.min(.62,speed*.085);r.phase+=dt*(4+speed*1.35);r.root.position.set(x,Math.abs(Math.sin(r.phase))*amp*.045,z);r.root.rotation.y=r.angle;
   for(let j=0;j<2;j++){const wave=Math.sin(r.phase+j*Math.PI),leg=r.legs[j],arm=r.arms[j];leg.hip.rotation.x=wave*amp;leg.knee.rotation.x=Math.max(0,-wave)*amp*.85;arm.shoulder.rotation.z=(j?1:-1)*.16;arm.shoulder.rotation.x=-wave*amp*.9;arm.elbow.rotation.x=-.22-Math.max(0,wave)*amp*.35}
   if(match?.phase==='celebration'&&match.goal&&p.t===match.goal.team){const g=match.goal,t=match.phaseTime,isScorer=p.id===g.scorer,near=Math.hypot(p.x-states[g.scorer].x,p.y-states[g.scorer].y)<4;if(isScorer||near){const variant=isScorer?g.celebration:1;for(let j=0;j<2;j++){const s=j?1:-1,arm=r.arms[j];if(variant===0){arm.shoulder.rotation.z=s*1.48;arm.shoulder.rotation.x=0;arm.elbow.rotation.x=0}else if(variant===1){arm.shoulder.rotation.z=s*2.35;arm.elbow.rotation.x=-.8+Math.sin(t*7+j)*.4}else if(variant===2){arm.shoulder.rotation.z=s*2.1;arm.elbow.rotation.x=-.45;r.root.position.y+=Math.max(0,Math.sin(t*5))*.42}else if(variant===3){arm.shoulder.rotation.z=s*.48;arm.shoulder.rotation.x=-1.05;arm.elbow.rotation.x=-1.25}else{arm.shoulder.rotation.z=s*(j?2.45:.5);arm.elbow.rotation.x=-.8}}}}
   if((match?.phase==='throw'&&match.restart?.taker===p.id)||match?.throwMotion?.id===p.id){const release=match?.throwMotion?.id===p.id?match.throwMotion.time:0;const t=match.phaseTime||0;for(let j=0;j<2;j++){r.arms[j].shoulder.rotation.x=release>0?-2.65+Math.min(2.65,release*5.4):-2.75+Math.min(.6,t*.2);r.arms[j].elbow.rotation.x=-.35;r.arms[j].shoulder.rotation.z=(j?1:-1)*.18}}
   r.root.updateMatrixWorld(true);for(const part of r.parts)batches[part.k].setMatrixAt(part.index,part.o.matrixWorld)
  }for(const b of Object.values(batches))b.instanceMatrix.needsUpdate=true;
 }
 return {roots,batches,update};
}
