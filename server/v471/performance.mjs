import {patchSquadBattleRanks} from './ranks.mjs';
// V47.1 browser-only optimizations. No changes to the fixed-step simulation,
// movement, collision, AI, rendering resolution, materials, geometry or draw order.
export function patchV471Render(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V47.1 renderer anchor: '+a.slice(0,100));source=source.replace(a,()=>b);};
 replace('const Mat={', 'function v471Matrix(out,a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p){const v=out||new Float32Array(16);v[0]=a;v[1]=b;v[2]=c;v[3]=d;v[4]=e;v[5]=f;v[6]=g;v[7]=h;v[8]=i;v[9]=j;v[10]=k;v[11]=l;v[12]=m;v[13]=n;v[14]=o;v[15]=p;return v;}\nconst Mat={');
 replace('model(x,y,z,sx=1,sy=1,sz=1,rot=0){','model(x,y,z,sx=1,sy=1,sz=1,rot=0,out){');
 replace('return new Float32Array([xx*sx,xy*sx,xz*sx,0,yx*sy,yy*sy,yz*sy,0,zx*sz,zy*sz,zz*sz,0,x,y,z,1]);','return v471Matrix(out,xx*sx,xy*sx,xz*sx,0,yx*sy,yy*sy,yz*sy,0,zx*sz,zy*sz,zz*sz,0,x,y,z,1);');
 replace('return new Float32Array([c*sx,0,-s*sx,0,0,sy,0,0,s*sz,0,c*sz,0,x,y,z,1]);','return v471Matrix(out,c*sx,0,-s*sx,0,0,sy,0,0,s*sz,0,c*sz,0,x,y,z,1);');
 // GL consumes the matrix synchronously. Canvas may retain its own matrix.
 replace('const model=Mat.model(x,y,z,sx,sy,sz,rot),mvp=Mat.multiply(this.pv,model,this.v4664Mvp','const model=Mat.model(x,y,z,sx,sy,sz,rot,this.v471Model||(this.v471Model=new Float32Array(16))),mvp=Mat.multiply(this.pv,model,this.v4664Mvp');
 replace('this.gl.viewport(0,0,w,h);this.proj=Mat.perspective(47*PI/180,w/h,.4,410);','this.gl.viewport(0,0,w,h);if(this.v471Width!==w||this.v471Height!==h){this.proj=Mat.perspective(47*PI/180,w/h,.4,410);this.v471Width=w;this.v471Height=h;}');
 replace('this.proj=Mat.perspective(47*PI/180,w/h,.4,410);this.w=w;this.h=h;','if(this.w!==w||this.h!==h||!this.proj)this.proj=Mat.perspective(47*PI/180,w/h,.4,410);this.w=w;this.h=h;');
 // Keep the turf texture and Canvas pattern alive for post-match highlights.
 replace('if(r?.gl&&r.v4664Texture){r.gl.deleteTexture(r.v4664Texture);r.v4664Texture=null;}if(r)r.v4664Pattern=null;','/* Released by v471DisposeRenderer only when the match is discarded. */');
 // Free GPU allocations only when the UI discards the match, NOT on stop()
 // (online match-end highlights still need the renderer).
 replace('window.LegacyMatch=MatchGame;',String.raw`
 MatchGame.prototype.v471DisposeRenderer=function(){
  const r=this.r;if(!r||r.v471Disposed)return;r.v471Disposed=true;
  const g=r.gl;if(g){const buffers=new Set();for(const mesh of Object.values(r.meshes||{}))for(const k of ['pos','norm','idx'])if(mesh[k])buffers.add(mesh[k]);
   for(const b of buffers)g.deleteBuffer(b);if(r.prog){for(const sh of g.getAttachedShaders(r.prog)||[]){g.detachShader(r.prog,sh);g.deleteShader(sh);}g.deleteProgram(r.prog);}
   if(r.v4664Texture)g.deleteTexture(r.v4664Texture);r.v4664Texture=null;r.meshes={};}
  if(r.commands)r.commands.length=0;r.v4664Pattern=null;
 };
 window.LegacyMatch=MatchGame;`);
 return source;
}
export function patchV471Html(html){
 const replace=(a,b,count=1)=>{if(html.split(a).length!==count+1)throw Error('V47.1 UI anchor: '+a.slice(0,100));html=html.split(a).join(b);};
 const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
 if(start<0||end<=start)throw Error('Missing V47 browser engine');
 html=html.slice(0,start)+patchV471Render(html.slice(start,end))+html.slice(end);
 // Do not write to the DOM on every frame during ordinary play. All transitions
 // and the existing 65 ms visible information refresh remain unchanged.
 replace("controls47.hidden=!(playing&&(free||def));info47.hidden=!(playing&&(free||pen||def));root.classList.toggle('v47-defend-penalty',playing&&def);root.classList.toggle('v47-standard-active',playing&&!!mode);",
 "const cHidden=!(playing&&(free||def)),iHidden=!(playing&&(free||pen||def)),dActive=playing&&def,sActive=playing&&!!mode;if(controls47.hidden!==cHidden)controls47.hidden=cHidden;if(info47.hidden!==iHidden)info47.hidden=iHidden;if(root.classList.contains('v47-defend-penalty')!==dActive)root.classList.toggle('v47-defend-penalty',dActive);if(root.classList.contains('v47-standard-active')!==sActive)root.classList.toggle('v47-standard-active',sActive);");
 replace("hud47.hidden=!g.v439Clock?.lastAttack||g.ended||g.onHalf||!!g.goalFlow;const now=performance.now();","const lastHidden=!g.v439Clock?.lastAttack||g.ended||g.onHalf||!!g.goalFlow;if(hud47.hidden!==lastHidden)hud47.hidden=lastHidden;if(lastHidden&&iHidden)return;const now=performance.now();");
 replace("byId('v47-joy-caption').textContent=def?'HECHTEN':'TREFFPUNKT';if(info47.hidden)return;ball47.hidden=!free;","if(info47.hidden)return;const caption=byId('v47-joy-caption'),captionText=def?'HECHTEN':'TREFFPUNKT';if(caption.textContent!==captionText)caption.textContent=captionText;if(ball47.hidden===free)ball47.hidden=!free;");
 // These are the two original match-discard paths, not pause/end/highlight.
 replace('game.stop();game=null;','game.stop();game.v471DisposeRenderer?.();game=null;',2);
 return patchSquadBattleRanks(html).replace('</head>','<meta name="legacy-release" content="47.1"></head>');
}
