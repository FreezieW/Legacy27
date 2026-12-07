// V44.0: deterministic ceremony state, local stadium geometry/audio, no gameplay actors.
export function patchV440Engine(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('V44.0 engine anchor mismatch: '+a.slice(0,120));source=source.replace(a,()=>b);};
 replace("this.callbacks.onGoal?.(team,[...this.score],scorer,metres);","this.v440ConfirmedGoal(team,scorer,metres);this.callbacks.onGoal?.(team,[...this.score],scorer,metres);");
 replace("const cinematic=this.v439View(cam,target);this.r.begin(cinematic.cam,cinematic.target);","const cinematic=this.v440View(this.v439View(cam,target));this.r.begin(cinematic.cam,cinematic.target);");
 replace("this.renderPitch();if(offside)","this.renderPitch();this.v440Crowd(cinematic.cam);if(offside)");
 replace("this.drawMinimap();this.r.flush?.();}","this.drawMinimap();this.r.flush?.();this.v440Labels();}");
 replace("window.LegacyMatch=MatchGame;",METHODS+'\nwindow.LegacyMatch=MatchGame;');
 return source;
}
const METHODS=String.raw`// Visual procedures have their own hash; never consume the gameplay RNG.
{
 const proto=MatchGame.prototype,old={};
 for(const k of ['tick','action','takeRestart','finishGoalReplay','checkGoalAndOut','render','renderPlayer','stop'])old[k]=proto[k];
 const LIMBS=10,INTRO=2.6,EPS=1e-8;
 const hash=(i,s=0)=>{let n=Math.imul(i+1,0x45d9f3b)^Math.imul(s+37,0x27d4eb2d);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;};
 const fallback=t=>({primary:t?'#c52840':'#176acb',secondary:'#f3f0e2',pyroColor:t?'#ff8b38':'#c52840',smokeColor:t?'#e57c73':'#8ed5ef',flags:'club',banner:t?'AWAY END':'LEGACY 27',choreography:'stripes',intensity:70,events:{before:{flags:true,choreography:true,smoke:true,pyro:true},goal:{cheer:true,flags:true,pyro:true,smoke:true},late:{intense:true,choreography:true,volume:true,pyro:true,smoke:true},during:{flags:true,blocks:true,support:true}}});
 const cfg=(g,t)=>g.opts?.visualUltras?.[t]||fallback(t);
 const side=t=>t===0?-1:1;
 const isLimbs=g=>g.goalFlow?.phase==='limbs';
 const initial=g=>!g.v440IntroDone&&g.half===1&&g.seconds<EPS&&g.halfSeconds>=60&&g.restart?.type==='kickoff'&&!g.onlineShootout;
 function ensureIntro(g){if(!g.v440Intro&&initial(g))g.v440Intro={elapsed:0,duration:INTRO};return g.v440Intro;}
 proto.v440Packet=function(){return {intro:this.v440Intro?{...this.v440Intro}:null,reaction:this.v440Reaction?{...this.v440Reaction}:null};};
 proto.v440ConfirmedGoal=function(team,scorer,metres){
  const minute=this.seconds/this.halfSeconds*45;
  this.v440Reaction={id:this.v440ReactionId=(this.v440ReactionId||0)+1,team,kind:'goal',elapsed:0,duration:9.5};
  // This method is called only inside the existing confirmed-goal branch, after
  // score/player-stat accounting. No additional goal or reward is produced.
  if(!this.onlineShootout&&this.half===2&&minute+EPS>=89&&this.score[team]===this.score[1-team]+1){
   const p=this.players[scorer],label=minute>=90?'90+'+Math.max(1,Math.floor(minute-90+EPS)): '90';
   this.goalFlow={phase:'limbs',elapsed:0,duration:LIMBS,team,scorer,metres,minute:label,id:this.v440Reaction.id,x:p?.x??-side(team)*40,z:p?.z??0};
   this.celebrationTimer=0;this.v440Reaction.kind='limbs';this.v440Reaction.duration=LIMBS;
  }
 };
 proto.tick=function(dt){
  if(this.ended||this.onHalf)return;
  const intro=ensureIntro(this);if(intro){intro.elapsed+=dt;if(intro.elapsed+EPS>=intro.duration){this.v440Intro=null;this.v440IntroDone=true;this.updateHUD();}return;}
  if(isLimbs(this)){
   const f=this.goalFlow;f.elapsed+=dt;if(this.v440Reaction)this.v440Reaction.elapsed=f.elapsed;
   // Exactly ten simulation ticks-seconds of ceremony; no match-clock/loss-ledger
   // advancement, no player movement, no input, no physics or additional stats.
   if(f.elapsed+EPS>=f.duration)this.finishGoalReplay();
   return;
  }
  const r=this.v440Reaction;if(r){r.elapsed+=dt;if(r.elapsed+EPS>=r.duration)this.v440Reaction=null;}
  const saves=this.saves[0]+this.saves[1],shot=this.v439Shot,priorRestart=this.restart;
  const out=old.tick.call(this,dt);
  if(!this.goalFlow&&!this.v438Replay&&shot&&(this.saves[0]+this.saves[1]>saves||(!priorRestart&&this.restart?.type==='goalkick'))){
   this.v440Reaction={id:this.v440ReactionId=(this.v440ReactionId||0)+1,kind:'miss',team:shot.team,elapsed:0,duration:2.1};
  }
  return out;
 };
 for(const k of ['action','takeRestart'])proto[k]=function(...args){if(ensureIntro(this)||isLimbs(this))return;return old[k].apply(this,args);};
 proto.finishGoalReplay=function(...args){const was=isLimbs(this);const result=old.finishGoalReplay.apply(this,args);if(was){this.v440Reaction=null;this.v440Visual=null;this.v440Cam=null;this.v464SmokeParticles=[];const smoke=document.getElementById?.('v440-stadium-overlay')?.querySelector?.('.v464-smoke');if(smoke){smoke.hidden=true;smoke.getContext('2d')?.clearRect(0,0,smoke.width,smoke.height);}}return result;};
 proto.v440Mood=function(team){
  const u=cfg(this,team),f=this.goalFlow,r=this.v440Reaction,initial=!!this.v440Intro;
  const goal=f?.team===team||r?.kind==='goal'&&r.team===team,late=isLimbs(this)&&f.team===team,against=!!f&&f.team!==team;
  const b=this.ball,d=-side(team)*b.x,attack=d>30&&Math.abs(b.z)<25&&!this.restart&&!f;
  const miss=r?.kind==='miss'&&r.team===team;
  const e=late?u.events.late:initial?u.events.before:goal?u.events.goal:u.events.during;
  const strength=u.intensity/100;
  const energy=against?.12:miss?.19:late?(e.intense?1:.60):goal?(e.cheer?1:.32):initial?.80:attack?.67:.35;
  const effectAge=initial?this.v440Intro.elapsed:late?f.elapsed:r?.team===team&&r.kind==='goal'?r.elapsed:10,effectLife=initial?INTRO:late?LIMBS:9.5;
  return {u,initial,goal,late,against,attack,miss,effectAge,effectLife,energy:energy*strength,
   flags:strength>0&&u.flags!=='none'&&(late?u.events.goal.flags:!!e.flags),blocks:initial||goal||late||u.events.during.blocks,
   choreo:u.choreography!=='none'&&(initial||late)&&!!e.choreography,
   pyro:strength>0&&!!(initial||goal||late)&&!!e.pyro,smoke:strength>0&&!!(initial||goal||late)&&!!e.smoke,
   support:late?!!e.volume:goal?!!e.cheer:initial||!!u.events.during.support};
 };
 // Bounded LOD budgets for the existing immediate-mode WebGL / Canvas world renderer.
 proto.v440Budget=function(){const instanced=!!(!this.software&&this.r.gl&&instancer(this.r));if(!instanced)return {rows:2,cols:10,sideRows:2,sideCols:12,flags:3,smoke:4,fans:20,detail:0,instanced:false};if(this.opts?.quality==='low'||this.v440Perf?.reduced)return {rows:2,cols:32,sideRows:2,sideCols:34,flags:4,smoke:5,fans:28,detail:0,instanced:true};return this.opts?.quality==='high'?{rows:4,cols:64,sideRows:3,sideCols:64,flags:7,smoke:9,fans:76,detail:2,instanced:true}:{rows:3,cols:48,sideRows:3,sideCols:48,flags:5,smoke:7,fans:42,detail:1,instanced:true};};
 const draw=(g,mesh,x,y,z,sx,sy,sz,c,rot=0)=>{const a=[mesh,x,y,z,sx,sy,sz,c,rot];if(g.v440Batch)g.v440Batch.push(a);else g.r.draw(...a);g.v440Stats.draws++;};
 // ANGLE_instanced_arrays can reuse the renderer's three primitive meshes,
 // while its original program, bindings and shader stay unchanged.
 function instancer(r){
  if(r.v440Instance!==undefined)return r.v440Instance;
  const g=r.gl;if(!g?.getExtension)return r.v440Instance=null;
  const ext=g.getExtension('ANGLE_instanced_arrays');if(!ext)return r.v440Instance=null;
  let p=null,vs=null,fs=null,buffer=null;
  try{
   const compile=(type,source)=>{const sh=g.createShader(type);g.shaderSource(sh,source);g.compileShader(sh);if(!g.getShaderParameter(sh,g.COMPILE_STATUS)){g.deleteShader(sh);throw Error('crowd shader');}return sh;};
   vs=compile(g.VERTEX_SHADER,'attribute vec3 aPos,aNorm,iPosition,iScale;attribute vec4 iColor;attribute float iAngle;uniform mat4 uPV;varying vec3 vNormal;varying vec4 vColor;varying float vFog;void main(){float c=cos(iAngle),s=sin(iAngle);vec3 p=aPos*iScale,n=aNorm*iScale;vec3 w=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z)+iPosition;vNormal=normalize(vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z));gl_Position=uPV*vec4(w,1.0);vColor=iColor;vFog=clamp(length(w-vec3(0.,45.,75.))/250.,0.,.38);}');
   fs=compile(g.FRAGMENT_SHADER,'precision mediump float;varying vec3 vNormal;varying vec4 vColor;varying float vFog;void main(){float light=.62+.38*max(0.,dot(normalize(vNormal),normalize(vec3(-.5,1.,.8))));gl_FragColor=vec4(mix(vColor.rgb*light,vec3(.06,.11,.17),vFog),vColor.a);}');
   p=g.createProgram();g.attachShader(p,vs);g.attachShader(p,fs);g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error('crowd program');
   const loc=Object.fromEntries(['aPos','aNorm','iPosition','iScale','iColor','iAngle'].map(k=>[k,g.getAttribLocation(p,k)]));if(Object.values(loc).some(x=>x<0))throw Error('crowd attributes');
   buffer=g.createBuffer();return r.v440Instance={ext,p,loc,buffer,pv:g.getUniformLocation(p,'uPV')};
  }catch{if(p)g.deleteProgram(p);if(buffer)g.deleteBuffer(buffer);return r.v440Instance=null;}
  finally{if(vs)g.deleteShader(vs);if(fs)g.deleteShader(fs);}
 }
 function flushCrowd(game,camera){
  const r=game.r,commands=game.v440Batch;game.v440Batch=null;if(!commands)return;
  const state=instancer(r);if(!state){for(const a of commands)r.draw(...a);game.v440Stats.drawCalls=commands.length;return;}
  const g=r.gl,{ext,p,loc,buffer,pv}=state,transparent=commands.filter(a=>a[7][3]!==1);
  let completed=false;
  try{
   g.useProgram(p);g.uniformMatrix4fv(pv,false,r.pv);g.depthMask(true);
   const attrs=(name,size,stride,offset,div)=>{const i=loc[name];g.enableVertexAttribArray(i);g.vertexAttribPointer(i,size,g.FLOAT,false,stride,offset);ext.vertexAttribDivisorANGLE(i,div);};
   for(const mesh of ['cube','sphere','cyl']){
    const list=commands.filter(a=>a[0]===mesh&&a[7][3]===1),m=r.meshes[mesh];if(!list.length||!m)continue;
    const values=new Float32Array(list.length*11);let n=0;for(const a of list){values.set([a[1],a[2],a[3],a[4],a[5],a[6],...a[7],a[8]],n);n+=11;}
    g.bindBuffer(g.ARRAY_BUFFER,m.pos);attrs('aPos',3,0,0,0);g.bindBuffer(g.ARRAY_BUFFER,m.norm);attrs('aNorm',3,0,0,0);
    g.bindBuffer(g.ARRAY_BUFFER,buffer);g.bufferData(g.ARRAY_BUFFER,values,g.DYNAMIC_DRAW);attrs('iPosition',3,44,0,1);attrs('iScale',3,44,12,1);attrs('iColor',4,44,24,1);attrs('iAngle',1,44,40,1);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,m.idx);ext.drawElementsInstancedANGLE(g.TRIANGLES,m.num,g.UNSIGNED_SHORT,0,list.length);game.v440Stats.batches++;
   }
   completed=true;
  }catch{r.v440Instance=null;try{g.deleteProgram(p);g.deleteBuffer(buffer);}catch{}}
  finally{for(const i of Object.values(loc)){try{ext.vertexAttribDivisorANGLE(i,0);g.disableVertexAttribArray(i);}catch{}}g.useProgram(r.prog);}
  if(!completed){for(const a of commands)r.draw(...a);game.v440Stats.drawCalls=commands.length;return;}
  transparent.sort((a,b)=>Math.hypot(b[1]-camera.x,b[2]-camera.y,b[3]-camera.z)-Math.hypot(a[1]-camera.x,a[2]-camera.y,a[3]-camera.z));for(const a of transparent)r.draw(...a);game.v440Stats.drawCalls=game.v440Stats.batches+transparent.length;
 }
 const rgba=(c,a=1)=>color(c,a);
 function flag(g,x,y,z,u,phase,size,heading=0){
  const p=phase,turn=heading+Math.sin(p)*.42,dx=Math.sin(turn),dz=Math.cos(turn),w=size*1.12,h=size*.64;
  draw(g,'cyl',x,y+size*.60,z,.055,size*1.8,.055,rgba('#bac5c9'));
  const sections=u.flags==='club'?2:4;
  for(let j=0;j<sections;j++){
   const k=(j+.5)/sections,wx=x+dx*k*w,wz=z+dz*k*w,wy=y+size*1.22+Math.sin(p+j*.7)*.10*size;
   const shade=j%2===0?u.primary:u.secondary;
   draw(g,'cube',wx,wy,wz,.055,h,w/sections+.04,rgba(shade),turn);
   if(u.flags==='checkered')draw(g,'cube',wx,wy+h*.25,wz,.066,h*.48,w/sections+.04,rgba(j%2?u.primary:u.secondary),turn);
  }
  g.v440Stats.flags++;
 }
 // Render-only soft smoke: bounded, deterministic emitter particles; no simulation RNG.
 function flare(g,x,y,z,m,t,i,cap){
  const u=m.u,r=.85+.15*Math.sin(t*21+i*3),age=clamp((m.effectAge-hash(i,8)*.45)/Math.max(1,m.effectLife),0,1),fade=clamp((1-age)*3.1,0,1);
  if(m.pyro&&fade>.015){draw(g,'sphere',x,y+.23,z,.24*r,.38*r,.24*r,rgba('#fff2c3',fade));draw(g,'sphere',x,y+.12,z,.54*r,.66*r,.54*r,rgba(u.pyroColor,.84*fade));g.v440Stats.pyro++;}
  // Every active flare produces smoke, including when a separate smoke-only effect is off.
  if((m.pyro||m.smoke)&&fade>.015){
   const list=g.v464SmokeParticles,max=g.software?80:160,life=3.0,amount=g.software?3:5;
   for(let j=0;j<amount&&list.length<max;j++){
    const seed=i*31+j,offset=j===0?0:j*life/amount+hash(seed,14)*.18,elapsed=m.effectAge-offset;if(elapsed<0)continue;
    const a=elapsed%life,k=a/life,drift=(.45+hash(seed,21)*.45)*a;
    list.push({x:x-.45*drift,y:y+.24+a*1.35,z:z+drift+Math.sin(k*3+seed)*k*.55,size:.20+k*1.65,color:rgba(u.smokeColor,.19*(1-k)*fade)});
   }
   if(m.pyro&&list.length<max)list.push({x,y:y+.10,z,size:.85,color:rgba(u.pyroColor,.16*fade)});
   g.v440Stats.smoke++;
  }
 }
 function person(g,x,y,z,u,t,i,detail,energy,heading=0,run=false,shirtOverride=null){
  const size=.82+hash(i,29)*.30,phase=t*(run?8:3.1+hash(i,30)*2.2)+hash(i,21)*6.28,mode=i%5;
  const bob=(run?.14:mode===0?.32:.08)*energy*Math.abs(Math.sin(phase)),s=size,c=rgba(shirtOverride||(hash(i,7)<.68?u.primary:hash(i,13)<.7?u.secondary:'#263445')),skin=rgba(['#dba77d','#8f6045','#f0c49f','#b17c58'][i%4]);
  const dx=Math.sin(heading),dz=Math.cos(heading),stride=run?Math.sin(phase)*.24:0,stance=(hash(i,11)-.5)*.11;
  const at=(side,forward)=>({x:x+(dz*side+dx*forward)*s,z:z+(-dx*side+dz*forward)*s});
  draw(g,'cube',x,y+1.00*s+bob,z,.48*s,.63*s,.29*s,c,heading);
  draw(g,'sphere',x,y+1.47*s+bob,z,.32*s,.37*s,.33*s,skin);
  for(const a of [-1,1]){
   const foot=at(a*(.13+stance),stride*a);
   draw(g,'cube',foot.x,y+.34*s+bob,foot.z,.18*s,.68*s,.22*s,rgba(i%3?'#293540':'#4a515e'),heading);
   const lift=mode===0||mode===1?Math.max(0,Math.sin(phase+a*.5))*energy:mode===2?(.5+.5*Math.sin(phase*1.3))*energy:0;
   const arm=at(a*(.31+lift*.07),mode===2?.18+Math.abs(Math.sin(phase))*.12:0);
   draw(g,'cube',arm.x,y+(1.02+lift*.49)*s+bob,arm.z,.15*s,(.45+lift*.14)*s,.16*s,mode===2?skin:c,heading);
  }
  g.v440Stats.people++;
 }
 // Projection-based soft particles, clipped by the match container. A single
 // low-resolution canvas is reused; no per-particle DOM nodes or geometry.
 function smokeOverlay(g,el){
  let canvas=el.querySelector('.v464-smoke');
  const list=g.v464SmokeParticles||[],matrix=g.r.pv,w=g.canvas.clientWidth,h=g.canvas.clientHeight;
  if(!list.length||!matrix||!w||!h){if(canvas){canvas.hidden=true;canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);}return;}
  if(!canvas){canvas=document.createElement('canvas');canvas.className='v464-smoke';canvas.setAttribute('aria-hidden','true');canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1';el.prepend(canvas);}
  canvas.hidden=false;const scale=Math.min(1,720/w),cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
  if(canvas.width!==cw)canvas.width=cw;if(canvas.height!==ch)canvas.height=ch;
  const ctx=canvas.getContext('2d');if(!ctx)return;ctx.clearRect(0,0,cw,ch);
  const projected=[];
  for(const p of list){const {x,y,z}=p,q=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];if(q<.5)continue;
   const sx=(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])/q,sy=(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])/q;
   const radius=clamp(p.size*ch*1.05/q,1,Math.min(cw,ch)*.20);if(Math.abs(sx)>1.3||Math.abs(sy)>1.3)continue;
   projected.push({x:(sx+1)*cw/2,y:(1-sy)*ch/2,radius,q,color:p.color});
  }
  projected.sort((a,b)=>b.q-a.q);
  for(const p of projected){const [r,g,b,a]=p.color.map((v,i)=>i===3?v:Math.round(v*255)),gradient=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,p.radius);gradient.addColorStop(0,'rgba('+[r,g,b,a].join(',')+')');gradient.addColorStop(.5,'rgba('+[r,g,b,a*.52].join(',')+')');gradient.addColorStop(1,'rgba('+[r,g,b,0].join(',')+')');ctx.fillStyle=gradient;ctx.fillRect(p.x-p.radius,p.y-p.radius,p.radius*2,p.radius*2);}
 }
 proto.v440Crowd=function(camera){
  // Headless authority/trace never renders. Renderer owns the entire effect.
  const budget=this.v440Budget(),f=isLimbs(this)?this.goalFlow:null,intro=this.v440Intro,now=performance.now()/1000;
  const t=f?f.elapsed:intro?intro.elapsed:now;
  this.v440Stats={draws:0,batches:0,flags:0,pyro:0,smoke:0,fans:0,blocks:0,choreography:0,people:0,particles:0};this.v464SmokeParticles=[];this.v440BannerPoints=[];this.v440Batch=budget.instanced?[]:null;
  const r=this.r;r.layer=3;
  if(f&&this.software&&camera.y<17){r.layer=1;for(let x=Math.max(-FIELD_X,Math.floor((camera.x-27)/6)*6);x<Math.min(FIELD_X,camera.x+27);x+=6)for(let z=-FIELD_Z;z<FIELD_Z;z+=7){const sx=Math.min(6,FIELD_X-x),sz=Math.min(7,FIELD_Z-z);draw(this,'cube',x+sx/2,-.008,z+sz/2,sx,.02,sz,rgba(Math.floor((x+FIELD_X)/7.5)%2?'#146141':'#166747'));}r.layer=3;}
  for(let team=0;team<2;team++){
   const m=this.v440Mood(team),u=m.u,s=side(team),distance=Math.abs(camera.x-s*(FIELD_X+12)),near=distance<78||!!f||!!intro;
   const cols=near?budget.cols:Math.max(6,Math.floor(budget.cols*.62)),rows=near?budget.rows:Math.max(1,budget.rows-1);
   if(m.blocks)for(let row=0;row<rows;row++)for(let j=0;j<cols;j++){
    const i=team*10000+row*cols+j,z=-47+(j+.5)*94/cols+(hash(i,3)-.5)*.22,x=s*(FIELD_X+(row<3?8.3+row*3.1:17.5)),y=row<3?7.5:11.5;
    let c=hash(i,team)<.66?u.primary:u.secondary;
    if(m.choreo){if(u.choreography==='stripes')c=j%4<2?u.primary:u.secondary;else if(u.choreography==='mosaic')c=(j+row)%2?u.primary:u.secondary;else c=Math.abs(j-(cols-1)/2)<cols*.26?u.secondary:u.primary;this.v440Stats.choreography++;}
    person(this,x,y,z,u,t,i,budget.detail,m.energy,-s*PI/2,false,c);this.v440Stats.blocks++;
   }
   // The former camera-facing HTML banners are hidden during live play.
   // Cinematic banner board sits flush against the front end-stand wall.
   if(u.banner&&(intro||f&&f.elapsed<1.6)){draw(this,'cube',s*(FIELD_X+6.94),4.1,0,.12,1.35,Math.min(31,Math.max(9,u.banner.length*.85)),rgba(u.primary));this.v440BannerPoints.push({team,x:s*(FIELD_X+6.86),y:4.1,z:0,text:u.banner,color:u.secondary,bg:u.primary});}
   if(m.flags){const n=near?Math.max(1,Math.round(budget.flags*(.4+u.intensity/100*.6))):2;for(let i=0;i<n;i++)flag(this,s*(FIELD_X+10+(i%2)*2),8.2,-28+(i+.5)*56/n,u,t*(2+4*m.energy)+i*1.4,i%3===0?3.5:2.0,s*PI/2);}
   const n=Math.min(budget.smoke,Math.ceil(budget.smoke*(.4+.6*u.intensity/100)));if(m.pyro||m.smoke)for(let i=0;i<n;i++)flare(this,s*(FIELD_X+9+(i%2)*2.8),8.9,-28+(i+.5)*56/n,m,t,i,n);
  }
  // Side terraces: reusable silhouettes follow the existing three stand levels.
  for(const edge of [-1,1])for(let row=0;row<budget.sideRows;row++){const m=this.v440Mood(edge<0?0:1),u=m.u;if(!m.blocks)continue;const n=budget.sideCols;for(let j=0;j<n;j++){const i=30000+(edge+1)*10000+row*n+j,x=-FIELD_X+(j+.5)*PITCH.length/n,z=edge*(FIELD_Z+7+row*6),y=[5.1,8.6,12.8][row];person(this,x,y,z,u,t,i,budget.detail,m.energy,edge<0?0:PI);this.v440Stats.blocks++;}}
  if(f){
   const m=this.v440Mood(f.team),u=m.u,s=side(f.team),count=Math.round(budget.fans*(.65+.35*u.intensity/100)*(m.u.events.late.intense?1:.7));
   r.layer=4;
   // Local-only procedural paths from different entry points, distinct start
   // times and targets. Never create an entry in this.players or physics state.
   for(let i=0;i<count;i++){
    const seed=f.id*137+i,p0=hash(seed,1),p1=hash(seed,2),p2=hash(seed,3),p3=hash(seed,4),p4=hash(seed,5);
    const wait=.65+p0*2.2,run=clamp((f.elapsed-wait)/(3.0+p1*3.2),0,1);if(f.elapsed<wait)continue;
    const cluster=i%4===0,entryX=cluster?clamp(f.x+(p2-.5)*22,-FIELD_X+2,FIELD_X-2):s*(FIELD_X+3),entryZ=cluster?(i%2?1:-1)*(FIELD_Z+1):(p2-.5)*68;
    const tx=cluster?clamp(f.x+(p3-.5)*8,-FIELD_X+2,FIELD_X-2):(p3-.5)*104,tz=cluster?clamp(f.z+(p4-.5)*8,-FIELD_Z+2,FIELD_Z-2):(p4-.5)*69;
    const ease=run*run*(3-2*run),bend=Math.sin(run*PI)*(p1-.5)*10;
    const x=lerp(entryX,tx,ease),z=lerp(entryZ,tz,ease)+bend,heading=Math.atan2(tx-entryX,tz-entryZ+.01);
    const close=Math.hypot(x-camera.x,z-camera.z)<23,detail=close?budget.detail:0;
    person(this,x,0,z,u,t,seed,detail,m.energy,heading,run<.98);this.v440Stats.fans++;
    if(m.flags&&i%9===0)flag(this,x,0,z,u,t*6+i,1.25,heading);
    if(i%13===0&&(m.pyro||m.smoke))flare(this,x,1.4,z,m,t,i+100,budget.smoke);
   }
  }
  this.v440Stats.particles=this.v464SmokeParticles.length;this.v440Stats.drawCalls=this.v440Stats.draws;flushCrowd(this,camera);r.layer=4;
 };
 proto.v440View=function(view){
  const f=isLimbs(this)?this.goalFlow:null,intro=this.v440Intro,now=performance.now();
  if(!f&&!intro){this.v440Cam=null;return view;}
  let cam,target,key;
  if(intro){
   const t=intro.elapsed/intro.duration,s=t<.5?-1:1,k=t<.5?t*2:(t-.5)*2;
   cam={x:s*(33+15*k),y:15+6*k,z:24-8*k};target={x:s*(FIELD_X+9),y:8.5,z:-8+16*k};key='intro-'+s;
  }else{
   const t=f.elapsed,s=side(f.team),x=clamp(f.x,-FIELD_X+7,FIELD_X-7),z=clamp(f.z,-FIELD_Z+8,FIELD_Z-8),osc=Math.sin(t*9)*.065;
   if(t<1.6){cam={x:s*38,y:13,z:24-t*4};target={x:s*(FIELD_X+11),y:9,z:0};key='curve';}
   else if(t<3.4){cam={x:x+7+osc,y:3.3,z:z+9};target={x,y:1.35,z};key='scorer';}
   else if(t<5.4){cam={x:lerp(s*48,s*12,(t-3.4)/2),y:3.7+osc,z:18};target={x:s*15,y:1.5,z:-5};key='pitch';}
   else if(t<7.4){cam={x:20*Math.sin(t*.7),y:10,z:36};target={x:s*27,y:2,z:0};key='side';}
   else{cam={x:s*8,y:49+(t-7.4)*3,z:66};target={x:0,y:2,z:0};key='wide';}
  }
  const prev=this.v440Cam,dt=prev?clamp((now-prev.at)/1000,1/240,.065):1/60;
  const w=prev&&prev.key===key?1-Math.exp(-dt*9):1;
  const mix=(a,b)=>({x:lerp(a.x,b.x,w),y:lerp(a.y,b.y,w),z:lerp(a.z,b.z,w)});
  const result={cam:prev?mix(prev.cam,cam):cam,target:prev?mix(prev.target,target):target};
  this.v440Cam={...result,at:now,key};return result;
 };
 // Existing player mesh/kit, purely visual jubilation poses around scorer.
 proto.renderPlayer=function(p,i){
  const f=isLimbs(this)?this.goalFlow:null;if(!f||p.team!==f.team)return old.renderPlayer.call(this,p,i);
  const a=f.elapsed,j=i%11,angle=j*2.39996,near=i===f.scorer;
  const targetX=near?f.x:clamp(f.x+Math.cos(angle)*(2.1+j*.35),-FIELD_X+2,FIELD_X-2),targetZ=near?f.z:clamp(f.z+Math.sin(angle)*(2.1+j*.35),-FIELD_Z+2,FIELD_Z-2);
  const k=clamp((a-.8)/(2.3+j*.1),0,1),copy={...p,x:lerp(p.x,targetX,k),z:lerp(p.z,targetZ,k),face:near?p.face:Math.atan2(f.x-targetX,f.z-targetZ),vx:0,vz:0,anim:a*5+j,v41Pose:null,slide:null,standTackle:null,diveTimer:0,skill:null};
  const timer=this.celebrationTimer,scorer=this.lastGoalScorer;
  try{this.celebrationTimer=1.8+(Math.sin(a*4+j)*.5);this.lastGoalScorer=i;return old.renderPlayer.call(this,copy,i);}
  finally{this.celebrationTimer=timer;this.lastGoalScorer=scorer;}
 };
 function dom(g){
  const root=document.getElementById?.('match-root');if(!root?.appendChild||!document.createElement)return null;
  let el=document.getElementById('v440-stadium-overlay');
  if(!el){el=document.createElement('div');el.id='v440-stadium-overlay';el.innerHTML='<div class="v440-banner" data-team="0"></div><div class="v440-banner" data-team="1"></div><div class="v440-title" hidden><small>LEGACY 27 / MATCHDAY</small><strong></strong><span></span></div>';root.appendChild(el);}
  return el;
 }
 proto.v440Labels=function(){
  const el=dom(this);if(!el)return;const f=isLimbs(this)?this.goalFlow:null,intro=this.v440Intro;
  const title=el.querySelector('.v440-title');title.hidden=!(intro||f&&f.elapsed>=7.4);
  if(!title.hidden){title.querySelector('strong').textContent=f?'ABSOLUTE LIMBS':'THE STADIUM IS ALIVE';const p=f?this.players[f.scorer]:null;title.querySelector('span').textContent=f?((p?.info?.last||'SPIELER')+' · '+f.minute+"′ · "+this.score.join(' : ')):'LEGACY 27 · MATCHDAY';}
  smokeOverlay(this,el);
  const matrix=this.r.pv,w=this.canvas.clientWidth,h=this.canvas.clientHeight;
  for(const b of el.querySelectorAll('.v440-banner')){
   const p=this.v440BannerPoints?.find(x=>x.team===Number(b.dataset.team));if(!(intro||f&&f.elapsed<1.6)||!p||!matrix){b.hidden=true;continue;}
   const q=matrix[3]*p.x+matrix[7]*p.y+matrix[11]*p.z+matrix[15],x=(matrix[0]*p.x+matrix[4]*p.y+matrix[8]*p.z+matrix[12])/q,y=(matrix[1]*p.x+matrix[5]*p.y+matrix[9]*p.z+matrix[13])/q;
   b.hidden=!(q>0&&Math.abs(x)<.90&&Math.abs(y)<.88);if(!b.hidden){b.textContent=p.text;b.style.left=((x+1)*w/2)+'px';b.style.top=((1-y)*h/2)+'px';b.style.color=p.color;b.style.background=p.bg;b.style.fontSize=clamp(480/q,7,17)+'px';}
  }
 };
 // Local synthesized audio, no licensed recordings or simulation RNG.
 function audio(g){
  if(typeof window.__legacyV440Volume!=='function'||!window.__legacyV440Volume()){if(g.v440Audio)g.v440Audio.master.gain.setTargetAtTime(0,g.v440Audio.ctx.currentTime,.12);return;}
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  let a=g.v440Audio;
  if(!a){try{
   const ctx=new C(),master=ctx.createGain(),gain=ctx.createGain(),filter=ctx.createBiquadFilter(),noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),samples=noise.getChannelData(0);master.gain.value=1;master.connect(ctx.destination);let q=0;
   for(let i=0;i<samples.length;i++){q=.93*q+.07*(hash(i,19)*2-1);samples[i]=q*3.1;}
   const loop=ctx.createBufferSource();loop.buffer=noise;loop.loop=true;filter.type='lowpass';filter.frequency.value=1800;gain.gain.value=0;loop.connect(filter);filter.connect(gain);gain.connect(master);const delay=ctx.createDelay(.7),echo=ctx.createGain(),feedback=ctx.createGain();delay.delayTime.value=.19;echo.gain.value=.18;feedback.gain.value=.22;gain.connect(delay);delay.connect(echo);echo.connect(master);delay.connect(feedback);feedback.connect(delay);
   const chant=ctx.createOscillator(),chantGain=ctx.createGain(),lfo=ctx.createOscillator(),lfoGain=ctx.createGain();chant.type='triangle';chant.frequency.value=116;chantGain.gain.value=.028;lfo.frequency.value=1.65;lfoGain.gain.value=.018;lfo.connect(lfoGain);lfoGain.connect(chantGain.gain);chant.connect(chantGain);chantGain.connect(filter);const flags=ctx.createBiquadFilter(),flagGain=ctx.createGain(),flagLfo=ctx.createOscillator(),flutter=ctx.createGain();flags.type='highpass';flags.frequency.value=1700;flagGain.gain.value=.001;flutter.gain.value=.001;flagLfo.frequency.value=3.1;loop.connect(flags);flags.connect(flagGain);flagGain.connect(master);flagLfo.connect(flutter);flutter.connect(flagGain.gain);flagLfo.start();loop.start();chant.start();lfo.start();
   const resume=()=>{if(ctx.state==='suspended')void ctx.resume().catch(()=>{});};window.addEventListener?.('pointerdown',resume);resume();
   a=g.v440Audio={ctx,master,gain,filter,loop,chant,lfo,flagGain,flagLfo,flutter,resume,noise,lastReaction:null};
  }catch{return;}}
  const moods=[g.v440Mood(0),g.v440Mood(1)],f=isLimbs(g)?g.goalFlow:null,r=g.v440Reaction;
  const peak=Math.max(...moods.map(m=>m.support?m.energy:0)),miss=moods.some(m=>m.miss),damp=g.v439Drama?.rate===.3;
  const level=(.025+peak*.14)*(damp?.20:miss?.45:1)*(g.paused&&!g.__legacyOnline&&!f&&!g.v440Intro? .40:1);
  a.master.gain.setTargetAtTime(1,a.ctx.currentTime,.08);a.gain.gain.setTargetAtTime(peak>0?level:0,a.ctx.currentTime,.08);const flagLevel=Math.max(...moods.map(m=>m.flags?m.energy:0))*(damp?.2:1)*.025;a.flagGain.gain.setTargetAtTime(flagLevel,a.ctx.currentTime,.10);a.flutter.gain.setTargetAtTime(flagLevel*.45,a.ctx.currentTime,.10);g.v440AudioState={level:peak>0?level:0,damped:damp,flagLevel};a.filter.frequency.setTargetAtTime(damp?480:miss?950:2000+peak*1000,a.ctx.currentTime,.12);
  if(r&&a.lastReaction!==r.id){a.lastReaction=r.id;const m=moods[r.team];if(m?.support||m?.pyro){try{const burst=a.ctx.createBufferSource(),amp=a.ctx.createGain();burst.buffer=a.noise;burst.connect(amp);amp.connect(a.master);amp.gain.setValueAtTime(m.pyro?.38:.23,a.ctx.currentTime);amp.gain.exponentialRampToValueAtTime(.001,a.ctx.currentTime+1.6);burst.start();burst.stop(a.ctx.currentTime+1.7);}catch{}}}
 }
 proto.render=function(...args){
  const now=performance.now(),p=this.v440Perf||(this.v440Perf={at:now,mean:16.7,slow:0,fast:0,reduced:false}),dt=now-p.at;p.at=now;
  if(dt>0&&dt<300){p.mean=lerp(p.mean,dt,.045);if(p.mean>39){p.slow++;p.fast=0;}else if(p.mean<23){p.fast++;p.slow=0;}else{p.slow=0;p.fast=0;}if(p.slow>40)p.reduced=true;if(p.fast>100)p.reduced=false;}
  const out=old.render.apply(this,args);audio(this);return out;
 };
 proto.stop=function(...args){
  const el=document.getElementById?.('v440-stadium-overlay');el?.remove?.();const a=this.v440Audio;if(a){window.removeEventListener?.('pointerdown',a.resume);void a.ctx.close().catch(()=>{});this.v440Audio=null;}
  const inst=this.r?.v440Instance;if(inst&&this.r.gl){try{this.r.gl.deleteBuffer(inst.buffer);this.r.gl.deleteProgram(inst.p);}catch{}this.r.v440Instance=undefined;}this.v440Cam=null;this.v440Visual=null;this.v440Perf=null;this.v440AudioState=null;this.v440Batch=null;this.v440Stats=null;this.v440BannerPoints=[];this.v464SmokeParticles=[];return old.stop.apply(this,args);
 };
}
`;
export function patchV440UI(html){
 const replace=(a,b)=>{if(html.split(a).length!==2)throw Error('V44.0 UI anchor mismatch: '+a.slice(0,100));html=html.replace(a,()=>b);};
 replace("showGoalLowerThird(team,scorerName,metres);","if(game?.goalFlow?.phase!=='limbs')showGoalLowerThird(team,scorerName,metres);");
 replace("onUpdate(data){byId('match-time')","onUpdate(data){window.__legacyV440Volume=()=>!!state.settings.volume;byId('match-time')");
 replace('</head>','<style>#v440-stadium-overlay{position:absolute;inset:0;pointer-events:none;z-index:16;overflow:hidden}#v440-stadium-overlay [hidden]{display:none!important}.v440-banner{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font-weight:900;letter-spacing:.07em;padding:2px 6px;border:1px solid #ffffff35;text-shadow:0 1px 3px #000}.v440-title{position:absolute;left:50%;bottom:16%;transform:translateX(-50%);text-align:center;min-width:230px;padding:14px 28px;background:linear-gradient(100deg,#070e17e8,#172638f5,#070e17e8);color:#fff;border-block:1px solid #cbb16b;box-shadow:0 8px 40px #0008}.v440-title small,.v440-title span{display:block;letter-spacing:.13em;font-size:clamp(9px,1.6vw,15px)}.v440-title strong{display:block;font-size:clamp(24px,6vw,54px);line-height:1.2;font-style:italic;letter-spacing:-.03em;color:#e8cf93;white-space:nowrap}</style></head>');
 return html;
}
