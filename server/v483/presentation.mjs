// V48.3 browser-only improvements. Identical mesh geometry, colors, visible
// crowd counts, animation equations, renderer quality and simulation timing.
export function patchV483Html(html){
 const replace=(a,b)=>{if(html.split(a).length!==2)throw Error('V48.3 UI anchor '+a.slice(0,120));html=html.replace(a,()=>b);};
 // The V47.4 fixed 36-joint shader requires 185 uniform vectors. On devices
 // exposing 128 vectors the existing path unnecessarily falls back to one
 // draw per body part. Chunk the same meshes/joints at the real GL limit.
 replace("const gl=r.gl, capacity=36;\n    if(gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS)<capacity*5+5)return null;","const gl=r.gl,capacity=Math.min(36,Math.floor((gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS)-5)/5));\n    if(capacity<8)return null;");
 replace("uniform mat4 camera,matrix[36];uniform vec4 tint[36];","uniform mat4 camera,matrix['+capacity+'];uniform vec4 tint['+capacity+'];");
 // Preserve every command, but reuse the bounded dynamic rows instead of
 // allocating thousands of arrays every visible-stand frame.
 replace("const a=[mesh,x,y,z,sx,sy,sz,c,rot];if(g.v440Batch)g.v440Batch.push(a);else g.r.draw(...a);g.v440Stats.draws++;","if(g.v440Batch){const n=g.v483RowAt++,pool=g.v483Rows;let a=n<20000?pool[n]:null;if(!a){a=new Array(9);if(n<20000)pool[n]=a;}a.length=9;a[0]=mesh;a[1]=x;a[2]=y;a[3]=z;a[4]=sx;a[5]=sy;a[6]=sz;a[7]=c;a[8]=rot;g.v440Batch.push(a);}else g.r.draw(mesh,x,y,z,sx,sy,sz,c,rot);g.v440Stats.draws++;");
 replace("this.v440Batch=budget.instanced?[]:null;","this.v483RowAt=0;this.v483Rows ||= [];const v483Commands=this.v483Commands||(this.v483Commands=[]);v483Commands.length=0;this.v440Batch=budget.instanced?v483Commands:null;");
 replace("flushCrowd(this,camera);r.layer=4;","try{flushCrowd(this,camera);}finally{this.v483Commands.length=0;this.v440Batch=null;}r.layer=4;");
 // Static terrace geometry depends solely on the four visibility bits.
 // Cache existing geometry without changing any dimensions or visibility.
 replace("r.v471Disposed=true;r.playerBatch?.dispose();r.playerBatch=null;","r.v471Disposed=true;r.playerBatch?.dispose();r.playerBatch=null;this.v483Rows=null;this.v483Commands=null;this.v483Stands=null;const crowd=r.v440Instance;if(crowd&&r.gl){r.gl.deleteBuffer(crowd.buffer);r.gl.deleteProgram(crowd.p);}r.v440Instance=null;");
 replace("this.v440Batch=null;this.v440Stats=null;","this.v440Batch=null;this.v483Rows=null;this.v483Commands=null;this.v483Stands=null;this.v440Stats=null;");
 // Clear the reusable bucket lists even on a driver error/fallback.
 replace("if(!completed){for(const a of commands)r.draw(...a);game.v440Stats.drawCalls=commands.length;return;}","if(!completed){for(const a of commands)r.draw(...a);game.v440Stats.drawCalls=commands.length;for(const list of Object.values(buckets))list.length=0;return;}");
 const marker='window.LegacyMatch=MatchGame;';
 replace(marker,'('+renderRuntime.toString()+')();\n'+marker);
 // Squad Battles local UI: one immutable monotonic wall-time deadline,
 // scoped to the current halftime context. Never touch the replay's
 // deterministic simulation time; continue action is already recorded.
 replace("if(overlay.__v465Context!==c){overlay.__v465Context=c;overlay.__v465HalfStatus=c.halfStatus||null;}","if(overlay.__v465Context!==c){clearTimeout(overlay.__v483Half?.timer);overlay.__v483Half=null;overlay.__v465Context=c;overlay.__v465HalfStatus=c.halfStatus||null;if(c.kind==='halftime'&&!c.online&&c.mode==='SQUAD BATTLES'){const state=overlay.__v483Half={deadline:performance.now()+10000,timer:null,done:false};overlay.__v465HalfStatus={remainingMs:10000,ready:[false,false],offline:true};const poll=()=>{if(state.done||overlay.__v483Half!==state||!overlay.isConnected||!c.game.onHalf||c.game.ended||overlay.classList.contains('hidden')){state.done=true;return;}const left=Math.max(0,state.deadline-performance.now());updateReady(overlay,{remainingMs:left,ready:[false,false],offline:true});if(left<=0){state.done=true;c.action('continue');return;}state.timer=setTimeout(poll,Math.min(100,left));};state.timer=setTimeout(poll,100);}}");
 replace("(c.online&&!end?'':'hidden')","((c.online||c.mode==='SQUAD BATTLES')&&!end?'':'hidden')");
 replace("if(a==='continue'||a==='quit'){c.action(a);return;}","if(a==='continue'||a==='quit'){if(a==='continue'&&overlay.__v483Half){const s=overlay.__v483Half;if(s.done)return;s.done=true;clearTimeout(s.timer);}c.action(a);return;}");
 replace("e.textContent=Math.ceil(Math.max(0,s.remainingMs)/1000)+' s · DU: '+(s.ready[0]?'BEREIT':'WARTEST')+' · GEGNER: '+(s.ready[1]?'BEREIT':'WARTEST');","const label=Math.ceil(Math.max(0,s.remainingMs)/1000)+' s'+(s.offline?' · AUTOMATISCHE FORTSETZUNG':' · DU: '+(s.ready[0]?'BEREIT':'WARTEST')+' · GEGNER: '+(s.ready[1]?'BEREIT':'WARTEST'));if(e.textContent!==label)e.textContent=label;");
 return html;
}
function renderRuntime(){
 const proto=MatchGame.prototype,old=proto.v4664Stadium;
 proto.v4664Stadium=function(batch=null){
  if(!batch)return old.call(this,batch);
  let mask=0;for(const kind of ['side','end'])for(const sign of [-1,1])mask=mask*2+ +this.v4664StandVisible(kind,sign);
  const cache=this.v483Stands||(this.v483Stands=new Map());let geometry=cache.get(mask);
  if(!geometry){geometry=[];old.call(this,geometry);cache.set(mask,geometry);}
  for(const a of geometry)batch.push(a);
 };
}
