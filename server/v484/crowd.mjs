// V48.4 candidate: local browser presentation only. Historical engine/proofs unchanged.
// Independent patch so comparisons can use exactly the same V48.3 HTML.
export function patchV484Crowd(html){
 const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
 if(start<0||end<=start)throw Error('V48.4 renderer missing');
 let source=html.slice(start,end);
 const rep=(a,b)=>{if(source.split(a).length!==2)throw Error('V48.4 crowd anchor '+a.slice(0,100));source=source.replace(a,()=>b);};
 const marker=' function person(g,x,y,z,u,t,i,detail,energy,heading=0,run=false,shirtOverride=null){';
 rep(marker,' const v484=('+crowdRuntime.toString()+')();\n'+marker);
 rep('const dx=Math.sin(heading),dz=Math.cos(heading),stride=run?Math.sin(phase)*.24:0,stance=(hash(i,11)-.5)*.11;',
     'if(!run&&g.r.layer===3&&v484.person(g,x,y,z,s,c,i,phase,mode,energy,heading,bob)){g.v440Stats.people++;g.v440Stats.draws++;return;}\n  const dx=Math.sin(heading),dz=Math.cos(heading),stride=run?Math.sin(phase)*.24:0,stance=(hash(i,11)-.5)*.11;');
 rep('this.v440Batch=budget.instanced?v483Commands:null;',
     'this.v440Batch=budget.instanced?v483Commands:null;v484.begin(this,camera);');
 rep('try{flushCrowd(this,camera);}finally{this.v483Commands.length=0;this.v440Batch=null;}r.layer=4;',
     'try{flushCrowd(this,camera);}finally{this.v483Commands.length=0;this.v440Batch=null;}r.layer=4;');
 rep('for(const a of transparent)a[9]=','v484.flush(game);for(const a of transparent)a[9]=');
 rep('}r.v440Instance=null;',
     '}r.v440Instance=null;r.v484Dispose?.();this.v484Lod=null;this.v484SpriteState=null;');
 return html.slice(0,start)+source+html.slice(end);
}

function crowdRuntime(){
 const W=2048,H=1024,TW=64,TH=96,STRIDE=12,MAX=8192;
 let atlas=null;
 const idx=(variant,view,mode,frame)=>(((variant*4+view)*5+mode)*4+frame);
 // Original procedural shaded human sprites. Green chroma identifies only
 // fabric, so individual club colors do not require duplicated textures.
 function makeAtlas(){
  if(atlas)return atlas;
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('V48.4 sprite canvas unavailable');
  const tones=['#d9a77f','#925f43','#efc49e','#b8815b'],hair=['#30251e','#1b1918','#806044','#43342e'];
  for(let v=0;v<4;v++)for(let view=0;view<4;view++)for(let mode=0;mode<5;mode++)for(let frame=0;frame<4;frame++){
   const k=idx(v,view,mode,frame),ox=k%32*TW,oy=Math.floor(k/32)*TH;
   ctx.save();ctx.translate(ox+32,oy);if(view===3)ctx.scale(-1,1);
   const p=frame*Math.PI/2,profile=view===1||view===3,back=view===2,seat=mode===4,body=profile?.70:1;
   const shift=profile?3:0,jump=mode===0?Math.abs(Math.sin(p))*5:0;
   ctx.translate(shift, -jump+(seat?12:0));
   const width=(11+v%3*1.5)*body,hip=seat?61:65,skin=tones[v];
   function ellipse(x,y,rx,ry,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();}
   function line(points,w,fill){ctx.strokeStyle=fill;ctx.lineWidth=w;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(...points[0]);for(const pt of points.slice(1))ctx.lineTo(...pt);ctx.stroke();}
   function fabric(x,y,w){const gr=ctx.createLinearGradient(x-w,y,x+w,y+8);gr.addColorStop(0,'#006800');gr.addColorStop(.42,'#00dc00');gr.addColorStop(.75,'#00af00');gr.addColorStop(1,'#007700');return gr;}
   const legY=seat?74:88,legW=5+v%2;
   for(const a of [-1,1]){
    const x=a*width*.43;
    line([[x,hip-3],[x+(seat?a*5:0),hip+8],[x+a*1.6,legY-4]],legW+2,v%2?'#37424b':'#27313e');
    line([[x+a*1.6,legY-4],[x+a*1.6+(profile?5:2),legY-3]],5,'#20272d');
   }
   for(const a of [-1,1]){
    const shoulder=[a*width,37],elbow=[a*(width+4),50],hand=[a*(width+2),61];
    if(mode===0||mode===1){const lift=.5+.5*Math.sin(p+a*.8);elbow[1]=43-lift*15;hand[0]=a*(width+5+lift*3);hand[1]=49-lift*29;}
    if(mode===2){elbow[0]=a*(width+6);elbow[1]=46;hand[0]=a*(4+Math.abs(Math.sin(p))*6);hand[1]=38+Math.sin(p)*2;}
    line([shoulder,elbow],6,fabric(shoulder[0],36,6));line([elbow,hand],4.6,skin);ellipse(hand[0],hand[1],2.7,3,skin);
   }
   ctx.fillStyle=fabric(0,34,width);ctx.beginPath();ctx.moveTo(-width,32);ctx.quadraticCurveTo(0,27,width,32);ctx.lineTo(width*.78,hip);ctx.quadraticCurveTo(0,hip+3,-width*.78,hip);ctx.closePath();ctx.fill();
   // Collar and small fabric folds, not team logos.
   line([[-3,32],[0,35],[3,32]],1.5,'#29343b');
   line([[-width*.65,hip-3],[width*.62,hip-3]],1,'#006300');
   ellipse(0,29,3.8,5,skin);
   const headW=(v===2?7.4:6.6)*body,headY=20;
   const face=ctx.createLinearGradient(-headW,headY-7,headW,headY+8);
   face.addColorStop(0,back?hair[v]:'#ad795a');face.addColorStop(.48,back?hair[v]:skin);face.addColorStop(1,back?hair[v]:skin);
   ellipse(0,headY,headW,9.3,face);
   if(!back){ellipse(-headW*.96,21,1.3,2.4,skin);if(!profile)ellipse(headW*.96,21,1.3,2.4,skin);}
   ctx.fillStyle=hair[v];ctx.beginPath();ctx.ellipse(0,headY-3,headW+.4,v===1?4.7:6.5,0,Math.PI,Math.PI*2);ctx.lineTo(headW*.8,headY-2);ctx.quadraticCurveTo(0,headY-6,-headW*.9,headY-1);ctx.closePath();ctx.fill();
   if(!back){ellipse(profile?3:-2.2,headY+.3,.7,.65,'#352a25');if(!profile)ellipse(2.2,headY+.3,.7,.65,'#352a25');line([[profile?2:-2,headY+4],[profile?5:2,headY+4]],.65,'#85513c');}
   ctx.restore();
  }
  atlas=canvas;return canvas;
 }
 function state(r){
  if(r.v484Sprite)return r.v484Sprite;if(r.v484Failed||!r.gl)return null;
  const gl=r.gl,ext=gl.getExtension('ANGLE_instanced_arrays');if(!ext)return null;
  let vs,fs,program,quad,buffer,texture;
  const oldActive=gl.getParameter(gl.ACTIVE_TEXTURE);
  gl.activeTexture(gl.TEXTURE0);const oldTexture=gl.getParameter(gl.TEXTURE_BINDING_2D);
  try{
   function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(msg);}return s;}
   vs=shader(gl.VERTEX_SHADER,'attribute vec2 corner;attribute vec4 origin;attribute vec4 axisCell;attribute vec4 tint;uniform mat4 pv;varying vec2 uv;varying vec3 col;void main(){vec3 p=origin.xyz+vec3(axisCell.x*corner.x*origin.w,corner.y*axisCell.z,axisCell.y*corner.x*origin.w);gl_Position=pv*vec4(p,1.);float id=axisCell.w;vec2 cell=vec2(mod(id,32.)*64.,floor(id/32.)*96.);uv=(cell+vec2((corner.x+.5)*62.+1.,(1.-corner.y)*94.+1.))/vec2(2048.,1024.);col=tint.rgb;}');
   fs=shader(gl.FRAGMENT_SHADER,'precision mediump float;uniform sampler2D atlas;varying vec2 uv;varying vec3 col;void main(){vec4 a=texture2D(atlas,uv);if(a.a<.48)discard;float mask=step(.17,a.g-max(a.r,a.b));vec3 rgb=mix(a.rgb,col*(.42+.70*a.g),mask);gl_FragColor=vec4(rgb,1.);}');
   program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   const loc=Object.fromEntries(['corner','origin','axisCell','tint'].map(n=>[n,gl.getAttribLocation(program,n)]));if(Object.values(loc).some(n=>n<0))throw Error('V48.4 attributes');
   quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-.5,0,.5,0,.5,1,-.5,0,.5,1,-.5,1]),gl.STATIC_DRAW);
   buffer=gl.createBuffer();texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,makeAtlas());
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   r.v484Dispose=()=>dispose(r);return r.v484Sprite={cull:gl.isEnabled(gl.CULL_FACE),ext,program,quad,buffer,texture,loc,pv:gl.getUniformLocation(program,'pv'),sampler:gl.getUniformLocation(program,'atlas'),values:new Float32Array(MAX*STRIDE),count:0};
  }catch(e){if(program)gl.deleteProgram(program);if(quad)gl.deleteBuffer(quad);if(buffer)gl.deleteBuffer(buffer);if(texture)gl.deleteTexture(texture);r.v484Failed=true;console.warn('V48.4 sprite fallback',e);return null;}
  finally{if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);gl.bindTexture(gl.TEXTURE_2D,oldTexture);gl.activeTexture(oldActive);r.v4664BoundMesh=null;}
 }
 function begin(g,camera){
  g.v484Camera=camera;g.v484SpriteState=null;
  g.v440Stats.spritePeople=0;g.v440Stats.spriteTriangles=0;g.v440Stats.spriteAtlasBytes=0;
  if(g.software||!g.r.gl)return;
  const s=state(g.r);if(s){s.count=0;g.v484SpriteState=s;g.v440Stats.spriteAtlasBytes=W*H*4;}
 }
 function person(g,x,y,z,size,c,i,phase,mode,energy,heading,bob){
  const s=g.v484SpriteState,camera=g.v484Camera,m=g.r.pv;
  if(!s||!camera||!m||s.count>=MAX)return false;
  const depth=m[3]*x+m[7]*(y+size)+m[11]*z+m[15];
  if(depth<=.2)return false;
  const dx=camera.x-x,dz=camera.z-z,len=Math.hypot(dx,dz)||1;
  const height=g.canvas.height||g.r.h||360,px=Math.abs(m[5])*height*size/depth;
  // Hysteresis by stable stand slot avoids repeated 2D/3D switching.
  const lod=g.v484Lod||(g.v484Lod=new Map()),was=lod.get(i)||false,near=px>(was?46:58)||len<7;
  if(lod.size>10000)lod.clear();if(near){lod.set(i,true);return false;}lod.delete(i);
  const a=Math.atan2(dx,dz)-heading,view=((Math.round(a/(Math.PI/2))%4)+4)%4;
  const frame=((Math.floor((phase*(.65+.35*energy))*2/Math.PI)%4)+4)%4;
  const cell=idx(Math.abs(i)%4,view,mode,frame),n=s.count++*STRIDE,v=s.values;
  v[n]=x;v[n+1]=y+bob*.35;v[n+2]=z;v[n+3]=size*1.27;
  v[n+4]=dz/len;v[n+5]=-dx/len;v[n+6]=size*1.90;v[n+7]=cell;
  v[n+8]=c[0];v[n+9]=c[1];v[n+10]=c[2];v[n+11]=1;
  g.v440Stats.spritePeople++;g.v440Stats.spriteTriangles+=2;return true;
 }
 function flush(g){
  const s=g.v484SpriteState;if(!s||!s.count)return;const r=g.r,gl=r.gl,{ext,loc}=s;
  // The existing opaque crowd pass has just restored r.prog and depth writes.
  // Use a dedicated texture unit, not synchronous getParameter calls per frame.
  gl.activeTexture(gl.TEXTURE1);const cull=s.cull;
  try{
   gl.useProgram(s.program);gl.uniformMatrix4fv(s.pv,false,r.pv);gl.uniform1i(s.sampler,1);gl.bindTexture(gl.TEXTURE_2D,s.texture);gl.depthMask(true);gl.disable(gl.CULL_FACE);
   function attr(name,size,stride,offset,div){const a=loc[name];gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,size,gl.FLOAT,false,stride,offset);ext.vertexAttribDivisorANGLE(a,div);}
   gl.bindBuffer(gl.ARRAY_BUFFER,s.quad);attr('corner',2,0,0,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,s.buffer);gl.bufferData(gl.ARRAY_BUFFER,s.values.subarray(0,s.count*STRIDE),gl.DYNAMIC_DRAW);
   attr('origin',4,48,0,1);attr('axisCell',4,48,16,1);attr('tint',4,48,32,1);
   ext.drawArraysInstancedANGLE(gl.TRIANGLES,0,6,s.count);g.v440Stats.batches++;
  }finally{
   for(const a of Object.values(loc)){ext.vertexAttribDivisorANGLE(a,0);gl.disableVertexAttribArray(a);}
   if(cull)gl.enable(gl.CULL_FACE);gl.depthMask(true);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.useProgram(r.prog);r.v4664BoundMesh=null;
  }
 }
 function dispose(r){const s=r.v484Sprite;if(!s)return;const gl=r.gl;gl.deleteBuffer(s.quad);gl.deleteBuffer(s.buffer);gl.deleteTexture(s.texture);gl.deleteProgram(s.program);r.v484Sprite=null;r.v484Dispose=null;}
 return {begin,person,flush,dispose};
}
