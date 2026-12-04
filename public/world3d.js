import {bodyProfile,poseFor} from './animation.js';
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
// Original articulated bone rigs with shared instanced mesh parts.
// No external models or licenses required. Geometry resolution follows graphics tier.
export function createPlayers(T,world,cards=[]){
 const {scene,cfg}=world,seg=Math.max(6,cfg.segments),batches={},roots=[];
 const mat=new T.MeshStandardMaterial({roughness:.83});
 const clothMat=new T.MeshStandardMaterial({roughness:.94});
 const uv=new Uint8Array(32*32*4);for(let y=0;y<32;y++)for(let x=0;x<32;x++){const i=(y*32+x)*4,v=242-((x+y)%3===0?10:0);uv[i]=uv[i+1]=uv[i+2]=v;uv[i+3]=255}const tex=new T.DataTexture(uv,32,32,T.RGBAFormat);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;clothMat.map=tex;
 const sphere=(x,y,z,segments=seg)=>new T.SphereGeometry(1,segments,Math.max(5,Math.round(segments*.72))).scale(x,y,z);
 const lathe=(points,depth=1)=>new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),seg).scale(1,1,depth);
 const spec={
 torso:[lathe([[.13,-.25],[.18,-.21],[.19,-.10],[.235,.11],[.23,.20],[.145,.25]],.65),22,clothMat],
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
 for(const [k,[g,count,material]] of Object.entries(spec)){const b=new T.InstancedMesh(g,material||mat,count);b.instanceMatrix.setUsage(T.DynamicDrawUsage);b.castShadow=cfg.shadow>0&&['torso','head','thigh','calf','shoe'].includes(k);b.receiveShadow=cfg.shadow>0;b.frustumCulled=false;scene.add(b);batches[k]=b}
 const jersey=[0x31a7e8,0xe64b64],pants=[0x173b57,0x561f38],keepers=[0xe9c548,0x56d685],sock=[0x2d99ca,0xd64660];
 const zero=new T.Matrix4().makeScale(0,0,0);
 function bone(parent,x,y,z){const o=new T.Bone();o.position.set(x,y,z);parent.add(o);return o}
 function part(r,k,index,parent,x,y,z,color,sx=1,sy=1,sz=1){const o=new T.Object3D();o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);batches[k].setColorAt(index,new T.Color(color));r.parts.push({k,index,o});return o}
 for(let i=0;i<22;i++){
  const t=+(i>=11),n=i%11,b=bodyProfile(t===0?cards[n]:null,i),root=new T.Group();scene.add(root);root.scale.set(b.build*b.scale,b.scale,b.scale);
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
 for(const b of Object.values(batches))if(b.instanceColor)b.instanceColor.needsUpdate=true;
 function update(states,sign,dt,reset=false,match=null,camera=null){
  const m=match||{time:0,ball:{owner:null},players:states,phase:'play'};
  for(const p of states){const r=roots[p.id],pose=poseFor(p,m),x=(p.x-52.5)*sign,z=(p.y-34)*sign;
   r.root.position.set(x,0,z);r.root.rotation.y=pose.heading+(sign<0?Math.PI:0);
   r.pelvis.position.y=.92+pose.lift-pose.drop;r.pelvis.rotation.set(pose.lean,pose.twist,pose.roll);r.spine.rotation.set(-pose.lean*.27,pose.twist*.35,-pose.roll*.24);r.head.rotation.x=pose.neck;
   for(let j=0;j<2;j++){const leg=r.legs[j],arm=r.arms[j];leg.hip.rotation.set(pose.hip[j],0,pose.hipZ[j]);leg.knee.rotation.x=pose.knee[j];leg.ankle.rotation.x=pose.ankle[j];arm.shoulder.rotation.set(pose.arm[j],0,pose.armZ[j]);arm.elbow.rotation.x=pose.elbow[j]}
   // Contact-frame IK: solve a two-bone sagittal leg pose against the recorded ball position.
   const ev=p.anim?.action,age=ev?m.time-ev.start:Infinity;
   if(ev&&age>=0&&age<.13&&['shoot','power','finesse','lob','low','pass','through','highThrough','cross','goalKick','volley'].includes(ev.kind)){
    const blend=Math.max(0,1-age/.13),dist=Math.hypot(ev.contact.x-p.x,ev.contact.y-p.y)/r.body.scale,dy=(ev.contact.z-.11)/r.body.scale-(r.pelvis.position.y-.10),dz=Math.min(.68,dist-.07),len=Math.max(.08,Math.min(.699,Math.hypot(dy,dz))),theta=Math.atan2(dz,-dy),bend=2*Math.acos(Math.min(1,len/.7));
    const leg=r.legs[1];leg.hip.rotation.x=leg.hip.rotation.x*(1-blend)+(-theta-bend*.5)*blend;leg.knee.rotation.x=leg.knee.rotation.x*(1-blend)+bend*blend;leg.ankle.rotation.x=-(leg.hip.rotation.x+leg.knee.rotation.x)*.5;
   }
   r.root.updateMatrixWorld(true);
   const distance=camera?Math.hypot(camera.position.x-x,camera.position.y-1,camera.position.z-z):0,showDetail=seg>=8&&(distance<(seg>=14?48:32)||m.phase==='celebration'&&m.goal?.scorer===p.id);
   for(const part of r.parts)batches[part.k].setMatrixAt(part.index,detail.has(part.k)&&!showDetail?zero:part.o.matrixWorld)
  }for(const b of Object.values(batches))b.instanceMatrix.needsUpdate=true;
 }
 return {roots,batches,update};
}
