import {GOAL} from './balance.js';
import {grassTexture,createStadium} from './stadium.js';
import {bodyProfile,poseFor} from './animation.js';
// Three.js scene construction. No DOM, WebGL context or simulation writes.
import {GRAPHICS} from './camera.js';
export function createWorld(T,quality='high',stadium='legacy',time='afternoon'){
 const cfg=GRAPHICS[quality]||GRAPHICS.high,scene=new T.Scene();scene.background=new T.Color(0x9ab8c5);scene.fog=new T.Fog(0x9ab8c5,105,225);
 const material=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.88,...extra});
 const groundMat=material(0x416930),grassMat=material(0xffffff,{roughness:.99,metalness:0}),white=new T.MeshBasicMaterial({color:0xe2e8d8});
 const grass=grassTexture(T,quality);grassMat.map=grass;groundMat.map=grass;groundMat.color.setHex(0xf1f1e8);
 function mesh(geo,mat,x,y,z,cast=false,receive=false){const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=receive;scene.add(m);return m}
 function box(w,h,d,mat,x,y,z,cast=false){return mesh(new T.BoxGeometry(w,h,d),mat,x,y,z,cast,true)}
 box(145,.22,108,groundMat,0,-.15,0);
 const pitch=mesh(new T.PlaneGeometry(105,68),grassMat,0,.005,0,false,true);pitch.rotation.x=-Math.PI/2;
 // Markings are thin solid ground-plane triangles, not 2D screen artwork.
 const verts=[];function segment(x,z,X,Z,width=.105){const dx=X-x,dz=Z-z,l=Math.hypot(dx,dz)||1,a=-dz/l*width/2,b=dx/l*width/2;verts.push(x+a,.022,z+b,x-a,.022,z-b,X+a,.022,Z+b,x-a,.022,z-b,X-a,.022,Z-b,X+a,.022,Z+b)}
 function rect(x,z,w,h){segment(x,z,x+w,z);segment(x+w,z,x+w,z+h);segment(x+w,z+h,x,z+h);segment(x,z+h,x,z)}
 function arc(x,z,r,start,end,n=48){for(let i=0;i<n;i++){const a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n;segment(x+r*Math.cos(a),z+r*Math.sin(a),x+r*Math.cos(b),z+r*Math.sin(b))}}
 rect(-52.5,-34,105,68);segment(0,-34,0,34);arc(0,0,9.15,0,Math.PI*2,64);
 for(const side of [-1,1]){const goal=side*52.5;rect(Math.min(goal,goal-side*16.5),-20.16,16.5,40.32);rect(Math.min(goal,goal-side*5.5),-9.16,5.5,18.32);const px=goal-side*11,angle=Math.acos(5.5/9.15);arc(px,0,9.15,side===1?Math.PI-angle:-angle,side===1?Math.PI+angle:angle,30);for(const z of [-34,34]){const start=side===1?(z<0?Math.PI/2:Math.PI):(z<0?0:-Math.PI/2);arc(goal,z,1,start,start+Math.PI/2,8)}}
 const marks=new T.BufferGeometry();marks.setAttribute('position',new T.Float32BufferAttribute(verts,3));white.side=T.DoubleSide;mesh(marks,white,0,0,0);
 for(const x of [-41.5,0,41.5]){const dot=mesh(new T.CircleGeometry(.12,12),white,x,.023,0);dot.rotation.x=-Math.PI/2}
 const post=material(0xf4f7f4,{roughness:.5}),netMat=new T.LineBasicMaterial({color:0xd9e6db,transparent:true,opacity:.65});
 function bar(a,b,r=GOAL.postRadius){const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A),m=mesh(new T.CylinderGeometry(r,r,v.length(),8),post,0,0,0,true);m.position.copy(A.add(B).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize())}
 const nets=[];for(const s of [-1,1]){
  const x=s*52.5,back=x+s*2.15,lo=-GOAL.width/2-GOAL.postRadius,hi=GOAL.width/2+GOAL.postRadius,h=GOAL.height+GOAL.postRadius;
  for(const z of [lo,hi]){bar([x,0,z],[x,h,z]);bar([x,h,z],[back,h,z],.035);bar([back,h,z],[back,0,z],.035)}
  bar([x,h,lo],[x,h,hi]);bar([back,h,lo],[back,h,hi],.035);
  const a=[];const ln=(x,y,z,X,Y,Z)=>{const n=Math.max(1,Math.ceil(Math.hypot(X-x,Y-y,Z-z)/.38));for(let i=0;i<n;i++){const u=i/n,v=(i+1)/n;a.push(x+(X-x)*u,y+(Y-y)*u,z+(Z-z)*u,x+(X-x)*v,y+(Y-y)*v,z+(Z-z)*v)}};
  for(let i=0;i<=24;i++){const z=lo+(hi-lo)*i/24;ln(back,0,z,back,h,z);ln(x,h,z,back,h,z)}
  for(let i=0;i<=8;i++){const y=h*i/8;ln(back,y,lo,back,y,hi);for(const z of [lo,hi])ln(x,y,z,back,y,z)}
  for(let i=0;i<=8;i++){const X=x+(back-x)*i/8;ln(X,h,lo,X,h,hi);for(const z of [lo,hi])ln(X,0,z,X,h,z)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));const net=new T.LineSegments(g,netMat);scene.add(net);nets.push({side:s,geometry:g,base:Float32Array.from(a)});
 }
 const venue=createStadium(T,scene,quality,stadium,time,cfg),sun=venue.sun;
 const ballMat=material(0xf7f7f0,{roughness:.52});const ball=new T.Group();const sphere=new T.Mesh(new T.SphereGeometry(.11,Math.max(12,cfg.segments*2),12),ballMat);sphere.castShadow=cfg.shadow>0;ball.add(sphere);
 // Raised black panels on the actual sphere, not a screen sprite.
 const panelMat=material(0x17252b),panelGeo=new T.CircleGeometry(.036,5);for(const [x,y,z] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]]){const n=new T.Vector3(x,y,z).normalize(),p=new T.Mesh(panelGeo,panelMat);p.position.copy(n.clone().multiplyScalar(.112));p.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),n);ball.add(p)}scene.add(ball);
 const shadowMat=new T.MeshBasicMaterial({color:0x0b2913,transparent:true,opacity:.34,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const ballShadow=mesh(new T.CircleGeometry(.18,20),shadowMat,0,.031,0);ballShadow.rotation.x=-Math.PI/2;
 const ring=mesh(new T.CircleGeometry(.49,32),new T.MeshBasicMaterial({color:0x52eee3,transparent:true,opacity:.68,side:T.DoubleSide,depthWrite:false}),0,.032,0);ring.rotation.x=-Math.PI/2;
 return {scene,ball,ballShadow,ring,cfg,sun,venue,nets,pitch};
}
// Original articulated bone rigs with shared instanced mesh parts.
// No external models or licenses required. Geometry resolution follows graphics tier.
export function createPlayers(T,world,cards=[],opponents=[]){
 const {scene,cfg}=world,seg=Math.max(6,cfg.segments),batches={},roots=[];
 const mat=new T.MeshStandardMaterial({roughness:.96,metalness:0});
 const clothMat=new T.MeshStandardMaterial({roughness:1,metalness:0});
 const uv=new Uint8Array(32*32*4);for(let y=0;y<32;y++)for(let x=0;x<32;x++){const i=(y*32+x)*4,v=249-((x+y)%3===0?5:0);uv[i]=uv[i+1]=uv[i+2]=v;uv[i+3]=255}const tex=new T.DataTexture(uv,32,32,T.RGBAFormat);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;clothMat.map=tex;
 const sphere=(x,y,z,segments=seg)=>new T.SphereGeometry(1,segments,Math.max(5,Math.round(segments*.72))).scale(x,y,z);
 const lathe=(points,depth=1)=>new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),seg).scale(1,1,depth);
 const spec={
 torso:[lathe([[.13,-.25],[.18,-.21],[.19,-.10],[ .227,.11],[.226,.20],[.145,.25]],.65),22,clothMat],
 shorts:[lathe([[.13,-.12],[.19,-.095],[.20,.04],[.18,.12]],.72),22,clothMat],
 neck:[sphere(.07,.105,.07),22],head:[sphere(.112,.147,.105),22],hair:[new T.SphereGeometry(1,seg,Math.max(5,seg),0,Math.PI*2,0,Math.PI*.56).scale(.116,.149,.111),22],
 nose:[sphere(.026,.036,.036,6),22],ear:[sphere(.027,.047,.021,6),44],eye:[sphere(.021,.012,.008,6),44],brow:[sphere(.027,.007,.008,6),44],mouth:[sphere(.037,.006,.007,6),22],
 sleeve:[lathe([[.079,-.115],[.083,-.07],[.087,.06],[.067,.105]]),44,clothMat],
 upperArm:[lathe([[.065,-.125],[.074,-.07],[.073,.055],[.058,.125]]),44],
 forearm:[lathe([[.044,-.12],[.057,-.045],[.064,.04],[.057,.12]]),44],
 hand:[sphere(.047,.079,.03),44],thumb:[sphere(.018,.04,.019,6),44],
 thigh:[lathe([[.076,-.18],[.088,-.12],[.108,.06],[.095,.18]],1.05),44,clothMat],
 knee:[sphere(.077,.085,.078),44],calf:[lathe([[.052,-.175],[.071,-.08],[.083,.015],[.071,.175]]),44,clothMat],
 cuff:[new T.CylinderGeometry(.076,.076,.035,seg),44,clothMat],
 shoe:[sphere(.072,.048,.147),44],sole:[sphere(.073,.017,.15),44],lace:[new T.BoxGeometry(.061,.009,.058),44],
 collar:[new T.TorusGeometry(.079,.012,5,seg),22,clothMat],stripe:[new T.BoxGeometry(.12,.026,.008),44,clothMat],
 glove:[sphere(.056,.085,.039),44]
 };
 const detail=new Set(['nose','ear','eye','brow','mouth','thumb','lace','stripe','collar']);
 for(const [k,[g,count,material]] of Object.entries(spec)){const b=new T.InstancedMesh(g,material||mat,count);b.instanceMatrix.setUsage(T.DynamicDrawUsage);b.castShadow=cfg.shadow>0&&['torso','head','thigh','calf','shoe'].includes(k);b.receiveShadow=cfg.shadow>0;b.frustumCulled=false;if(detail.has(k))b.visible=false;scene.add(b);batches[k]=b}
 const jersey=[0x2272bc,0xc43246],pants=[0x183e70,0x601f30],keepers=[0xd4ad36,0x4ea97d],sock=[0x286aaf,0xb52e40];
 const zero=new T.Matrix4().makeScale(0,0,0),batchList=Object.values(batches),detailKeys=[...detail],frustum=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),3.4),minor=new Set(['sole','cuff','neck']);let compact=false,profile={playerDetail:true,minorDetails:true};
 function bone(parent,x,y,z){const o=new T.Bone();o.position.set(x,y,z);parent.add(o);return o}
 function part(r,k,index,parent,x,y,z,color,sx=1,sy=1,sz=1){const o=new T.Object3D();o.position.set(x,y,z);o.scale.set(sx,sy,sz);if(seg>=8||!detail.has(k))parent.add(o);batches[k].setColorAt(index,new T.Color(color));r.parts.push({k,index,o,parent});return o}
 for(let i=0;i<22;i++){
  const t=+(i>=11),n=i%11,b=bodyProfile(t===0?cards[n]:opponents[n],i),root=new T.Group();/* Bone transforms are consumed by instanced batches, not rendered a second time through the scene graph. */root.scale.set(b.build*b.scale,b.scale,b.scale);
  const pelvis=bone(root,0,.92,0),spine=bone(pelvis,0,.28,0),head=bone(spine,0,.46,0),r={root,pelvis,spine,head,parts:[],legs:[],arms:[],body:b};roots.push(r);
  const shirt=n===0?keepers[t]:jersey[t],short=n===0?0x273b30:pants[t],socks=n===0?keepers[t]:sock[t];
  part(r,'shorts',i,pelvis,0,0,0,short);part(r,'torso',i,spine,0,.07,0,shirt);part(r,'neck',i,head,0,-.125,0,b.skin);part(r,'head',i,head,0,.015,0,b.skin);
  const hair=part(r,'hair',i,head,0,.025,0,b.hair,1,[.95,1.08,1.22,1.04][b.style],[1,1.04,.96,1.12][b.style]);hair.rotation.x=b.style===3?-.22:.05;
  part(r,'nose',i,head,0,.01,.101,b.skin);part(r,'mouth',i,head,0,-.052,.098,0x683e36);
  const collar=part(r,'collar',i,spine,0,.31,0,0xe8f1ec);collar.rotation.x=Math.PI/2;
  for(let j=0;j<2;j++){const s=j?1:-1,k=i*2+j;
   part(r,'ear',k,head,s*.109,0,0,b.skin);part(r,'eye',k,head,s*.044,.045,.099,0x252a29);part(r,'brow',k,head,s*.044,.063,.099,b.hair);
   const hip=bone(pelvis,s*.102,-.10,0),knee=bone(hip,0,-.35,0),ankle=bone(knee,0,-.35,0);
   part(r,'thigh',k,hip,0,-.175,0,short);part(r,'knee',k,knee,0,0,0,b.skin);part(r,'calf',k,knee,0,-.177,0,socks);part(r,'cuff',k,knee,0,-.055,0,0xe7ede7);part(r,'shoe',k,ankle,0,-.066,.045,0x20272a);part(r,'sole',k,ankle,0,-.094,.045,0xdce5de);part(r,'lace',k,ankle,0,-.024,.065,0xe0e7e2);r.legs.push({hip,knee,ankle});
   const shoulder=bone(spine,s*.225,.23,0),elbow=bone(shoulder,0,-.26,0),wrist=bone(elbow,0,-.25,0);
   part(r,'upperArm',k,shoulder,0,-.13,0,b.skin);part(r,'sleeve',k,shoulder,0,-.055,0,shirt);part(r,'forearm',k,elbow,0,-.125,0,b.skin);part(r,'hand',k,wrist,0,-.047,0,b.skin);const thumb=part(r,'thumb',k,wrist,-s*.039,-.012,.013,b.skin);thumb.rotation.z=s*.3;part(r,'glove',k,wrist,0,-.047,0,n===0?0xe9eeed:b.skin,n===0?1:0,n===0?1:0,n===0?1:0);
   const stripe=part(r,'stripe',k,spine,s*.12,.22,.151,0xe7eae4);stripe.rotation.z=s*.11;r.arms.push({shoulder,elbow,wrist});
  }
  r.skeleton=new T.Skeleton([pelvis,spine,head,...r.legs.flatMap(l=>[l.hip,l.knee,l.ankle]),...r.arms.flatMap(a=>[a.shoulder,a.elbow,a.wrist])]);
 }
 for(const r of roots)for(const part of r.parts){part.o.updateMatrix();part.o.matrixAutoUpdate=false}for(const b of batchList)if(b.instanceColor){b.instanceColor.needsUpdate=true;b.userData.sourceColors=b.instanceColor.array.slice();b.userData.slots=new Int16Array(b.count).fill(-1)}
 function setRenderProfile(next){compact=true;profile=next;for(const r of roots)for(const part of r.parts){const allow=!(detail.has(part.k)&&(seg<8||!profile.playerDetail)||minor.has(part.k)&&!profile.minorDetails);if(allow&&!part.o.parent)part.parent.add(part.o);else if(!allow&&part.o.parent)part.o.removeFromParent()}}
 function update(states,sign,dt,reset=false,match=null,camera=null){
  const m=match||{time:0,ball:{owner:null},players:states,phase:'play'};let anyDetail=false;const cull=compact&&camera?.projectionMatrix&&camera?.matrixWorldInverse;if(cull)frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));if(compact)for(const b of batchList){b.count=0;b.userData.colorDirty=false}
  for(const p of states){const r=roots[p.id],x=(p.x-52.5)*sign,z=(p.y-34)*sign;
   const showDismissed=m.phase==='card'&&m.decision?.offender===p.id;if(p.body){r.body=p.body;r.root.scale.set(p.body.build*p.body.scale,p.body.scale,p.body.scale)}bounds.center.set(x,1,z);const onScreen=!cull||p.id===m.active||frustum.intersectsSphere(bounds);r.root.visible=(!p.sentOff||showDismissed)&&onScreen;if(!r.root.visible){if(!compact&&(!r.hidden||reset)){for(const part of r.parts)batches[part.k].setMatrixAt(part.index,zero)}r.hidden=true;continue}r.hidden=false;const pose=poseFor(p,m);r.root.position.set(x,0,z);r.root.rotation.y=pose.heading+(sign<0?Math.PI:0);
   r.pelvis.position.y=.92+pose.lift-pose.drop;r.pelvis.rotation.set(pose.lean,pose.twist,pose.roll);r.spine.rotation.set(-pose.lean*.27,pose.twist*.35,-pose.roll*.24);r.head.rotation.x=pose.neck;
   for(let j=0;j<2;j++){const leg=r.legs[j],arm=r.arms[j];leg.hip.rotation.set(pose.hip[j],0,pose.hipZ[j]);leg.knee.rotation.x=pose.knee[j];leg.ankle.rotation.x=pose.ankle[j];arm.shoulder.rotation.set(pose.arm[j],0,pose.armZ[j]);arm.elbow.rotation.x=pose.elbow[j]}
   // Contact-frame IK: solve a two-bone sagittal leg pose against the recorded ball position.
   const ev=p.anim?.action,age=ev?m.time-ev.start:Infinity;
   if(ev&&age>=0&&age<.13&&['shoot','power','finesse','lob','low','pass','through','highThrough','cross','goalKick','volley','halfVolley','firstTime'].includes(ev.kind)){
    const blend=Math.max(0,1-age/.13),dist=Math.hypot(ev.contact.x-p.x,ev.contact.y-p.y)/r.body.scale,dy=(ev.contact.z-.11)/r.body.scale-(r.pelvis.position.y-.10),dz=Math.min(.68,dist-.07),len=Math.max(.08,Math.min(.699,Math.hypot(dy,dz))),theta=Math.atan2(dz,-dy),bend=2*Math.acos(Math.min(1,len/.7));
    const leg=r.legs[ev.foot===-1?0:1];leg.hip.rotation.x=leg.hip.rotation.x*(1-blend)+(-theta-bend*.5)*blend;leg.knee.rotation.x=leg.knee.rotation.x*(1-blend)+bend*blend;leg.ankle.rotation.x=-(leg.hip.rotation.x+leg.knee.rotation.x)*.5;
   }
   r.root.updateMatrixWorld(true);
   const distance=camera?Math.hypot(camera.position.x-x,camera.position.y-1,camera.position.z-z):0,showDetail=seg>=8&&(!compact||profile.playerDetail)&&(distance<(seg>=14?48:32)||m.phase==='celebration'&&m.goal?.scorer===p.id);
   anyDetail||=showDetail;for(const part of r.parts){const isDetail=detail.has(part.k);if(compact){if(!part.o.parent||isDetail&&!showDetail||part.k==='glove'&&p.n!==0)continue;const b=batches[part.k],slot=b.count++;b.setMatrixAt(slot,part.o.matrixWorld);const u=b.userData;if(u.slots[slot]!==part.index){u.slots[slot]=part.index;const from=part.index*3,to=slot*3;for(let i=0;i<3;i++)b.instanceColor.array[to+i]=u.sourceColors[from+i];u.colorDirty=true}continue}if(isDetail&&!showDetail){if(r.detailVisible!==false||reset)batches[part.k].setMatrixAt(part.index,zero);continue}batches[part.k].setMatrixAt(part.index,part.o.matrixWorld)}r.detailVisible=showDetail
  }if(compact){for(const b of batchList){b.visible=b.count>0;if(b.visible){b.instanceMatrix.clearUpdateRanges?.();b.instanceMatrix.addUpdateRange?.(0,b.count*16);b.instanceMatrix.needsUpdate=true;if(b.userData.colorDirty){b.instanceColor.clearUpdateRanges?.();b.instanceColor.addUpdateRange?.(0,b.count*3);b.instanceColor.needsUpdate=true}}}}else{for(const key of detailKeys)batches[key].visible=anyDetail;for(const b of batchList)if(b.visible)b.instanceMatrix.needsUpdate=true;}
 }
 return {roots,batches,update,setRenderProfile};
}

// Shared teardown also works without a WebGL context (automated lifecycle checks).
export function disposeScene(scene){const geos=new Set(),mats=new Set(),textures=new Set(),shadows=new Set();scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geos.add(o.geometry);if(o.shadow)shadows.add(o.shadow);for(const mat of (Array.isArray(o.material)?o.material:o.material?[o.material]:[])){mats.add(mat);for(const v of Object.values(mat))if(v?.isTexture)textures.add(v)}});for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const t of textures)t.dispose();for(const s of shadows)s.dispose?.();scene.clear();return {geometries:geos.size,materials:mats.size,textures:textures.size,shadows:shadows.size}}
