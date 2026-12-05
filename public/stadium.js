// Original procedural stadium assets. Capacity is the fictional venue capacity,
// not the number of individually rendered spectators.
export const STADIUMS=Object.freeze({
 legacy:{name:'Legacy Arena',capacity:65000,rows:18,ends:18,offset:8,roof:true,closed:true,seat:0x263e50,accent:0x92b65c,noise:1},
 riverside:{name:'Riverside Stadium',capacity:30000,rows:11,ends:7,offset:5,roof:true,closed:false,seat:0x304c64,accent:0x89b2ca,noise:.76},
 community:{name:'Community Park',capacity:8000,rows:4,ends:2,offset:4,roof:false,closed:false,seat:0x58675f,accent:0xb8aa78,noise:.43}
});
export const TIMES=Object.freeze({
 afternoon:{name:'Nachmittag',sky:0xa7c1d2,fog:0xa7c1d2,hemi:0xe8eff4,ground:0x76816d,ambient:1.32,sun:0xfff4e7,intensity:1.48,pos:[-46,68,31],flood:.08},
 sunset:{name:'Sonnenuntergang',sky:0xd19a81,fog:0xc9a18f,hemi:0xe9b9a2,ground:0x63736b,ambient:1.28,sun:0xffd0a6,intensity:1.60,pos:[-65,24,-30],flood:.22},
 night:{name:'Abendspiel',sky:0x172b43,fog:0x26384c,hemi:0xaec8ef,ground:0x536860,ambient:1.05,sun:0xe4eeff,intensity:.85,pos:[-25,55,18],flood:1.75}
});
export const DETAIL={low:{crowd:.18,rate:2,grass:128,roof:0},medium:{crowd:.42,rate:4,grass:512,roof:1},high:{crowd:.75,rate:8,grass:1024,roof:1},ultra:{crowd:1,rate:15,grass:2048,roof:2}};
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function venueOptions(stadium,time){return {stadium:Object.hasOwn(STADIUMS,stadium)?stadium:'legacy',time:Object.hasOwn(TIMES,time)?time:'afternoon'}}
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
export function grassTexture(T,quality){
 const size=(DETAIL[quality]||DETAIL.high).grass,data=new Uint8Array(size*size*4),random=rng(276);
 // Separate row/column trigonometric and wear terms: same texture, no millions of repeated transcendental operations.
 const col=new Float64Array(size*9);for(let x=0;x<size;x++){const u=x/(size-1),X=(u-.5)*105,i=x*9;col[i]=(Math.floor(u*14)%2-.5)*3.2*Math.min(1,Math.abs(Math.sin(u*14*Math.PI))*8);col[i+1]=Math.sin(u*27);col[i+2]=Math.cos(u*27);col[i+3]=Math.sin(u*65);col[i+4]=Math.cos(u*65);col[i+5]=Math.sin(X*1.6);col[i+6]=Math.cos(X*1.6);col[i+7]=Math.exp(-((X/8)**2));col[i+8]=Math.exp(-(((Math.abs(X)-48)/5)**2))}
 for(let y=0;y<size;y++){const v=y/(size-1),Z=(v-.5)*68,a=Math.sin(v*18),b=Math.cos(v*18),c=Math.sin(-v*38),d=Math.cos(v*38),e=Math.sin(Z*.83),f=Math.cos(Z*.83),w0=.32*Math.exp(-((Z/7)**2)),w1=.60*Math.exp(-((Z/8)**2)),w2=.14*Math.exp(-(((Math.abs(Z)-33)/1.8)**2));for(let x=0;x<size;x++){const j=x*9,mow=col[j],noise=(random()-.5)*5.5+(col[j+1]*b+col[j+2]*a)*1.4+(col[j+3]*d+col[j+4]*c)*.9+(col[j+5]*f+col[j+6]*e)*.6,wear=col[j+7]*w0+col[j+8]*w1+w2,i=(y*size+x)*4;data[i]=clamp(65+mow+noise+wear*13,0,255);data[i+1]=clamp(105+mow+noise-wear*6,0,255);data[i+2]=clamp(48+mow*.7+noise+wear*5,0,255);data[i+3]=255}}
 const tex=new T.DataTexture(data,size,size,T.RGBAFormat);tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.anisotropy=quality==='ultra'?8:quality==='high'?4:1;tex.needsUpdate=true;return tex;
}
export function crowdMood(m){if(m.phase==='celebration')return m.goal?.team===0?1:.7;if(m.phase==='replay')return .62;if(m.phase==='intro'||m.phase==='halftime'||m.phase==='outro')return .48;const b=m.ball;return clamp(.22+(Math.max(0,22-Math.min(b.x,105-b.x))/22)*.33+(Math.hypot(b.vx||0,b.vy||0)>20?.18:0)+(/Torwart wehrt ab/.test(m.event||'')?.19:0),.15,.85)}
// Conservative camera-side cutaway: every stadium structure is outside the playable rectangle.
// A segment from an interior camera to a point on the pitch cannot cross an exterior side.
// Use a small safety margin so geometry does not pop in at the touchline.
export function cameraCutaway(position,previous=0){if(!position)return 0;return (position.z>=(previous&1?31.5:33)?1:0)|(position.z<=-(previous&2?31.5:33)?2:0)|(position.x>=(previous&4?50:51.5)?4:0)|(position.x<=-(previous&8?50:51.5)?8:0)}
const sideMask=(axis,side)=>axis==='z'?(side>0?1:2):(side>0?4:8);
export function createStadium(T,scene,quality,stadium,time,cfg){
 const chosen=venueOptions(stadium,time),s=STADIUMS[chosen.stadium],t=TIMES[chosen.time],detail=DETAIL[quality]||DETAIL.high,random=rng(6291);
 scene.background=new T.Color(t.sky);scene.fog=new T.Fog(t.fog,115,280);
 const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.88,...extra}),concrete=mat(0x69767a),seat=mat(s.seat),roofMat=mat(0x8c999d,{side:T.DoubleSide}),steel=mat(0x414d53),glass=mat(0x344c50,{roughness:.35});
 function box(w,h,d,x,y,z,material,cast=false){const a=new T.Mesh(new T.BoxGeometry(w,h,d),material);a.position.set(x,y,z);a.castShadow=cast&&cfg.shadow>0;a.receiveShadow=true;scene.add(a);return a}
 const standGroups=[],spectators=[],flags=[],boards=[],occluders=[],root=new T.Object3D();
 const mark=(mesh,mask,decorative=false)=>{occluders.push({mesh,mask,decorative});return mesh};let hiddenMask=0,visual={density:1,crowdHz:Infinity,stadiumDetail:true,headDetail:true,effects:true},profileDirty=false;
 // Near stands intentionally stay beyond the touchline and behind the normal camera.
 for(const side of [-1,1])for(const axis of ['z','x']){
  const rows=axis==='z'?s.rows:s.ends,span=axis==='z'?116:78,start=axis==='z'?34+s.offset:52.5+s.offset,step=1.12,rise=.65;
  if(!rows)continue;
  const tier=new T.InstancedMesh(new T.BoxGeometry(axis==='z'?span:step,.78,axis==='z'?step:span),seat,rows);
  for(let i=0;i<rows;i++){const out=side*(start+i*step);root.position.set(axis==='z'?0:out,i*rise+.39,axis==='z'?out:0);root.rotation.set(0,0,0);root.scale.set(1,1,1);root.updateMatrix();tier.setMatrixAt(i,root.matrix);tier.setColorAt(i,new T.Color(i%4===0?0xc2c8c0:0xffffff));
   const count=Math.floor(span/.72*detail.crowd);for(let k=0;k<count;k++){const along=-span/2+1+(k+.5)*(span-2)/count+(random()-.5)*.24;if(Math.abs(along%18)<.8)continue;const col=[0x304b60,0xe0e4db,0x44634e,0x922f3b,0x4b4d51,0xc0ad76][Math.floor(random()*6)];spectators.push({x:axis==='z'?along:out,y:i*rise+.83,z:axis==='z'?out:along,col,mask:sideMask(axis,side),phase:random()*6.28,dir:axis==='z'?(side>0?Math.PI:0):side>0?-Math.PI/2:Math.PI/2})}
  }tier.receiveShadow=true;scene.add(tier);standGroups.push(tier);mark(tier,sideMask(axis,side));
  const outer=side*(start+rows*step);const wall=box(axis==='z'?span:1.2,rows*rise+1,axis==='z'?1.2:span,axis==='z'?0:outer,rows*rise*.5,axis==='z'?outer:0,concrete,true);mark(wall,sideMask(axis,side));
  // Roof positioned on the outer portion, not above playable grass.
  if(s.roof&&detail.roof&&(axis==='z'||s.closed)){const depth=rows*step*.67,mid=side*(start+rows*step-depth*.5),h=rows*rise+4.4;const roof=box(axis==='z'?span+2:depth,.45,axis==='z'?depth:span+2,axis==='z'?0:mid,h,axis==='z'?mid:0,roofMat,true);mark(roof,sideMask(axis,side),true);
   const posts=Math.ceil(span/16);for(let i=0;i<posts;i++){const along=-span/2+4+i*(span-8)/Math.max(1,posts-1);mark(box(.35,h,.35,axis==='z'?along:outer,h/2,axis==='z'?outer:along,steel,true),sideMask(axis,side),true)}}
 }
 if(s.closed){for(const x of [-1,1])for(const z of [-1,1]){const xx=x*(52.5+s.offset+s.ends*.56),zz=z*(34+s.offset+s.rows*.56);const mask=sideMask('x',x)|sideMask('z',z);mark(box(s.ends*1.12,s.rows*.65+1,s.rows*1.12,xx,s.rows*.325,zz,concrete,true),mask);if(detail.roof)mark(box(s.ends*1.15,.45,s.rows*.9,xx,s.rows*.65+4.4,zz,roofMat,true),mask,true)}}
 // Two tiny shared crowd meshes. Group animation is CPU-throttled.
 const flat=quality==='low',crowdMat=flat?new T.MeshBasicMaterial({color:0xffffff}):mat(0xffffff),skinMat=flat?new T.MeshBasicMaterial({color:0xd0a384}):mat(0xd0a384),body=new T.InstancedMesh(new T.BoxGeometry(.37,.45,.26),crowdMat,spectators.length),heads=new T.InstancedMesh(flat?new T.BoxGeometry(.18,.19,.18):new T.SphereGeometry(.115,5,4),skinMat,spectators.length);
 body.instanceMatrix.setUsage(T.DynamicDrawUsage);heads.instanceMatrix.setUsage(T.DynamicDrawUsage);
 const crowdColor=new T.Color();
 // Write directly to existing GPU instance arrays: shared body/head rotation, no per-spectator Object3D composition or redundant matrix copy.
 const bodyArray=body.instanceMatrix.array,headArray=heads.instanceMatrix.array;
 const crowdCounts={};for(let i=0;i<spectators.length;i++){const a=spectators[i];a.sample=(Math.imul(i+1,2654435761)>>>0)/4294967296;a.cos=Math.cos(a.dir);a.sin=Math.sin(a.dir);a.skin=[0xffffff,0xc69478,0x9c6f55,0xd3a88a][i%4];crowdCounts[a.mask]=(crowdCounts[a.mask]||0)+1}let visibleCrowd=[];body.frustumCulled=heads.frustumCulled=false;
 function crowdUpdate(elapsed,mood,rebuild=false){if(rebuild){visibleCrowd=spectators.filter(a=>!(a.mask&hiddenMask)&&a.sample<visual.density);body.count=heads.count=visibleCrowd.length;for(let i=0;i<visibleCrowd.length;i++){const a=visibleCrowd[i];body.setColorAt(i,crowdColor.setHex(a.col));heads.setColorAt(i,crowdColor.setHex(a.skin))}for(const mesh of [body,heads])if(mesh.instanceColor){mesh.instanceColor.clearUpdateRanges?.();mesh.instanceColor.addUpdateRange?.(0,mesh.count*3);mesh.instanceColor.needsUpdate=true}}const animated=Math.min(detail.rate,visual.crowdHz)>2,freq=elapsed*(mood>.65?5.8:2.2);for(let i=0;i<visibleCrowd.length;i++){const a=visibleCrowd[i],j=i*16,wave=animated?Math.sin(freq+a.phase):0,bob=Math.max(0,wave)*mood*.2,lean=wave*.07*mood,c=a.cos,d=a.sin,e=Math.cos(lean),s=Math.sin(lean);bodyArray[j]=c*e;bodyArray[j+1]=s;bodyArray[j+2]=-d*e;bodyArray[j+3]=0;bodyArray[j+4]=-c*s;bodyArray[j+5]=e;bodyArray[j+6]=d*s;bodyArray[j+7]=0;bodyArray[j+8]=d;bodyArray[j+9]=0;bodyArray[j+10]=c;bodyArray[j+11]=0;bodyArray[j+12]=a.x;bodyArray[j+13]=a.y+.22+bob;bodyArray[j+14]=a.z;bodyArray[j+15]=1;for(let k=0;k<16;k++)headArray[j+k]=bodyArray[j+k];headArray[j+13]=a.y+.56+bob}for(const mesh of [body,heads]){mesh.instanceMatrix.clearUpdateRanges?.();mesh.instanceMatrix.addUpdateRange?.(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true}}
 crowdUpdate(0,0,true);scene.add(body,heads);
 // LED graphics generated in memory: original text on Canvas, procedural fallback for node tests.
 function ledTexture(){if(typeof document==='undefined'){const d=new Uint8Array([34,74,63,255,194,225,129,255]);const tex=new T.DataTexture(d,2,1);tex.wrapS=T.RepeatWrapping;tex.needsUpdate=true;return tex}const c=document.createElement('canvas');c.width=1024;c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#153e34';ctx.fillRect(0,0,1024,64);ctx.fillStyle='#d8fb52';ctx.font='bold 34px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('LEGACY 27  /  BUILD YOUR LEGACY  /  LEGACY 27',512,32);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=T.RepeatWrapping;return tex}
 const led=ledTexture(),ledMat=new T.MeshBasicMaterial({map:led,side:T.DoubleSide});
 for(const z of [-37.1,37.1]){const b=new T.Mesh(new T.PlaneGeometry(112,.85),ledMat);b.position.set(0,.53,z);b.rotation.y=z>0?Math.PI:0;scene.add(b);boards.push(b);mark(b,sideMask('z',Math.sign(z)))}
 for(const x of [-56,56]){const b=new T.Mesh(new T.PlaneGeometry(69,.85),ledMat);b.position.set(x,.53,0);b.rotation.y=x>0?-Math.PI/2:Math.PI/2;scene.add(b);boards.push(b);mark(b,sideMask('x',Math.sign(x)))}
 // Flags, dugouts, tunnel and light towers.
 const pole=mat(0xe4e7e1),flagmat=mat(s.accent,{side:T.DoubleSide});
 for(const x of [-52.5,52.5])for(const z of [-34,34]){box(.045,1.5,.045,x,.75,z,pole);const f=new T.Mesh(new T.PlaneGeometry(.45,.32,5,2),flagmat);f.position.set(x+.225,1.3,z);scene.add(f);flags.push({mesh:f,base:Array.from(f.geometry.attributes.position.array)})}
 for(const x of [-13,13]){mark(box(8,.17,2.1,x,2.1,-38.5,glass),2);mark(box(8,1.8,.12,x,.9,-39.55,glass),2);for(let j=0;j<7;j++)mark(box(.75,.55,.65,x-3+j, .37,-38.7,seat),2,true)}
 mark(box(6,3,.8,0,1.5,-(34+s.offset+s.rows*1.12+.6),steel),2);mark(box(4.5,2.5,.85,0,1.25,-(34+s.offset+s.rows*1.12),mat(0x121d22)),2);
 for(const side of [-1,1]){const f=new T.Mesh(new T.PlaneGeometry(9,1.15),new T.MeshBasicMaterial({map:led,side:T.DoubleSide}));f.position.set(side*21,s.rows*.35+1,-(34+s.offset+2));scene.add(f);mark(f,2);for(let j=0;j<3;j++){const x=side*20+j*3,z=-(34+s.offset+4),h=2.2+s.rows*.35;mark(box(.055,2.4,.055,x,h,z,pole),2,true);const fanFlag=new T.Mesh(new T.PlaneGeometry(1.25,.78,6,3),flagmat);fanFlag.position.set(x+.625,h+.8,z);scene.add(fanFlag);mark(fanFlag,2,true);flags.push({mesh:fanFlag,base:Array.from(fanFlag.geometry.attributes.position.array)})}}
 const lightPanel=new T.MeshBasicMaterial({color:chosen.time==='night'?0xe0edff:0xc4d0d5});
 for(const x of [-62,62])for(const z of [-45,45]){const h=s.closed?25:s.roof?20:15;const mask=sideMask('x',Math.sign(x))|sideMask('z',Math.sign(z));mark(box(.46,h,.46,x,h/2,z,steel,true),mask);mark(box(5.2,1.2,.7,x,h,z,steel),mask);mark(box(4.8,.83,.76,x,h,z,lightPanel),mask);if(t.flood>.1&&(quality!=='low'&&quality!=='medium'||x*z>0)){const light=new T.DirectionalLight(0xdbe8ff,t.flood*(quality==='low'||quality==='medium'?.62:.31));light.position.set(x,h,z);scene.add(light)}}
 const hemi=new T.HemisphereLight(t.hemi,t.ground,t.ambient);scene.add(hemi);
 const sun=new T.DirectionalLight(t.sun,t.intensity);sun.position.set(...t.pos);scene.add(sun);sun.castShadow=cfg.shadow>0;sun.shadow.mapSize.set(cfg.shadow||512,cfg.shadow||512);Object.assign(sun.shadow.camera,{left:-75,right:75,top:65,bottom:-65,near:1,far:180});sun.shadow.bias=-.00012;sun.shadow.normalBias=.018;sun.shadow.radius=3;sun.shadow.intensity=.76;
 // Batch identical static materials/masks using one unit box. Preserve cutaway per side.
 const groups=new Map();for(const o of occluders){const a=o.mesh;if(a.isInstancedMesh||a.geometry?.type!=='BoxGeometry')continue;const key=[a.material.uuid,o.mask,+o.decorative,+a.castShadow,+a.receiveShadow].join('/');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o)}let savedDrawCandidates=0,unitBox=null;const scaleMatrix=new T.Matrix4(),instanceMatrix=new T.Matrix4();for(const group of groups.values()){if(group.length<2)continue;const first=group[0],a=first.mesh;unitBox??=new T.BoxGeometry(1,1,1);const batch=new T.InstancedMesh(unitBox,a.material,group.length);batch.castShadow=a.castShadow;batch.receiveShadow=a.receiveShadow;for(let i=0;i<group.length;i++){const item=group[i],m=item.mesh,g=m.geometry.parameters;m.updateMatrix();scaleMatrix.makeScale(g.width,g.height,g.depth);instanceMatrix.multiplyMatrices(m.matrix,scaleMatrix);batch.setMatrixAt(i,instanceMatrix);scene.remove(m);m.geometry.dispose();occluders.splice(occluders.indexOf(item),1)}batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();scene.add(batch);occluders.push({mesh:batch,mask:first.mask,decorative:first.decorative,originalDraws:group.length});savedDrawCandidates+=group.length-1}
 let last=-Infinity,mood=.2;
 function setRenderProfile(next){visual={...visual,...next};heads.visible=visual.headDetail;profileDirty=true;}

 function update(m,elapsed,dt,camera=null){const nextMask=cameraCutaway(camera?.position,hiddenMask),changed=nextMask!==hiddenMask||profileDirty;if(changed){hiddenMask=nextMask;profileDirty=false;for(const o of occluders)o.mesh.visible=!(o.mask&hiddenMask)&&(visual.stadiumDetail||!o.decorative)}mood+=(crowdMood(m)-mood)*Math.min(1,dt*3);const rate=Math.min(detail.rate,visual.crowdHz);if(changed||elapsed-last>=1/Math.max(1,rate)){last=elapsed;if(changed||rate>2)crowdUpdate(elapsed,mood,changed);if(visual.effects)led.offset.x=(elapsed*.055)%1;if(visual.effects)for(const f of flags){const a=f.mesh.geometry.attributes.position;for(let i=0;i<a.count;i++){const x=f.base[i*3];a.setZ(i,Math.sin(elapsed*3+x*9)*.055*Math.max(0,x/f.mesh.geometry.parameters.width+.5))}a.needsUpdate=true}}return changed}
 return {stadium:chosen.stadium,time:chosen.time,capacity:s.capacity,spectatorCount:spectators.length,crowdCounts,body,heads,standGroups,flags,boards,sun,occluders,savedDrawCandidates,setRenderProfile,update};
}
