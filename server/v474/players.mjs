// Serialized into the match renderer closure. The server simulation never installs this rig.
function installFootballers() {
  const visual = new WeakMap();
  const palette = new Map();
  function pigment(hex) {
    if (!palette.has(hex)) palette.set(hex, color(hex));
    return palette.get(hex);
  }
  // Section diameters sampled from ankle to calf, waist to shoulder, chin to crown.
  const shapes = {
    jersey: [[0,.78,.85],[.12,.84,.91],[.46,.9,1],[.78,1,.97],[.91,.96,.83],[1,.49,.64]],
    shorts: [[0,.93,.87],[.15,1,1],[.77,.91,.98],[1,.86,.88]],
    thigh: [[0,.61,.68],[.14,.73,.75],[.56,1,1],[.88,.97,.94],[1,.76,.8]],
    calf: [[0,.48,.56],[.28,.6,.71],[.63,1,1],[.84,.94,.88],[1,.7,.76]],
    arm: [[0,.59,.65],[.28,.76,.8],[.74,1,1],[1,.78,.83]],
    scalp: [[0,.89,.92],[.34,1,1],[.73,.91,.93],[1,.52,.62]],
    shoe: [[0,.9,.98],[.26,1,1],[.58,.96,.93],[1,.62,.55]],
    face: [[0,.44,.55],[.13,.77,.84],[.38,.95,.97],[.68,1,1],[.88,.86,.91],[1,.36,.49]]
  };
  function profile(rows) {
    const p=[],n=[],idx=[], sides=10;
    for(let j=0;j<rows.length;j++){
      const [y,w,d]=rows[j], lower=rows[Math.max(j-1,0)], upper=rows[Math.min(j+1,rows.length-1)];
      for(let k=0;k<sides;k++){
        const angle=k*2*Math.PI/sides,c=Math.cos(angle),s=Math.sin(angle);
        p.push(.5*w*c,y-.5,.5*d*s);
        const ny=-.5*((upper[1]-lower[1])*c*c+(upper[2]-lower[2])*s*s)/(upper[0]-lower[0]);
        const l=Math.hypot(c,ny,s); n.push(c/l,ny/l,s/l);
        if(j){const a=(j-1)*sides+k,b=(j-1)*sides+(k+1)%sides;idx.push(a,a+sides,b,b,a+sides,b+sides);}
      }
    }
    for(let k=1;k<sides-1;k++){const last=(rows.length-1)*sides;idx.push(0,k,k+1,last,last+k+1,last+k);}
    return {p,n,idx};
  }
  // One reusable print mesh per visible shirt, including the lettering on a curved back.
  const prints=new WeakMap();
  function shirtPrint(r,label,number){
    let cache=prints.get(r);
    if(!cache){cache=new Map();prints.set(r,cache);}
    const key=label+'|'+number;
    if(cache.has(key))return cache.get(key);
    const canvas=document.createElement('canvas');canvas.width=80;canvas.height=48;
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.textAlign='center';
    ctx.font='bold 10px sans-serif';ctx.fillText(label.slice(0,20),40,10,75);
    ctx.font='bold 33px sans-serif';ctx.fillText(String(number),40,42,55);
    const pixels=ctx.getImageData(0,0,80,48).data,p=[],n=[],idx=[];
    for(let y=0;y<48;y++)for(let x=0;x<80;){
      if(pixels[(y*80+x)*4+3]<100){x++;continue;}
      const start=x++;while(x<80&&pixels[(y*80+x)*4+3]>=100)x++;
      const base=p.length/3;
      for(const [u,v] of [[start,y],[x,y],[x,y+1],[start,y+1]]){
        const xx=(40-u)/80;
        p.push(xx,.5-v/48,.16*xx*xx);n.push(0,0,-1);
      }
      idx.push(base,base+2,base+1,base,base+3,base+2);
    }
    const value={canvas,mesh:'v474print'+(r.v474PrintSerial=(r.v474PrintSerial||0)+1)};
    if(r.gl)r.meshes[value.mesh]=r.makeMesh({p,n,idx});
    if(cache.size>=32){
      const oldest=cache.keys().next().value,entry=cache.get(oldest);
      if(r.gl){const m=r.meshes[entry.mesh];for(const k of ['pos','norm','idx'])r.gl.deleteBuffer(m[k]);delete r.meshes[entry.mesh];}
      cache.delete(oldest);
    }
    cache.set(key,value);return value;
  }
  // Combine rigid body sections into one indexed draw. Vertices select a joint matrix.
  function createSkinBatch(r) {
    const gl=r.gl, capacity=36;
    if(gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS)<capacity*5+5)return null;
    const vs='attribute vec3 position,normal;attribute float joint;uniform mat4 camera,matrix[36];uniform vec4 tint[36];varying vec3 shade;void main(){int j=int(joint);mat4 m=matrix[j];vec4 world=m*vec4(position,1.);vec3 n=normalize(mat3(m)*normal);float light=.78+.22*max(0.,dot(n,normalize(vec3(-.5,1.,.8))));shade=mix(tint[j].rgb*light,vec3(.38,.47,.51),.10*clamp(length(world.xyz-vec3(0.,45.,75.))/250.,0.,.38));gl_Position=camera*world;}';
    const fs='precision mediump float;varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.);}';
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return null;}
    const pos=gl.getAttribLocation(program,'position'),norm=gl.getAttribLocation(program,'normal'),joint=gl.getAttribLocation(program,'joint');
    const matrix=gl.getUniformLocation(program,'matrix[0]'),tint=gl.getUniformLocation(program,'tint[0]'),camera=gl.getUniformLocation(program,'camera');
    const matrices=new Float32Array(16*capacity),colors=new Float32Array(4*capacity);
    const slots=Array.from({length:capacity},(_,j)=>matrices.subarray(j*16,j*16+16));
    const geometry=Object.fromEntries(Object.entries(shapes).map(([k,rows])=>[k,profile(rows)]));
    geometry.sphere=sphereGeo(5,8);geometry.round=cubeGeo();
    const cache=new Map(),sequence=[];let count=0;
    function build(){
      const vertices=[],indices=[];
      for(let j=0;j<count;j++){
        const src=geometry[sequence[j]],offset=vertices.length/7;
        for(let i=0;i<src.p.length;i+=3)vertices.push(src.p[i],src.p[i+1],src.p[i+2],src.n[i],src.n[i+1],src.n[i+2],j);
        for(const i of src.idx)indices.push(offset+i);
      }
      const buf=gl.createBuffer(),idx=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,idx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);return {buf,idx,length:indices.length};
    }
    function flush(){
      if(!count)return;
      const key=sequence.join('|');let layout=cache.get(key);
      if(!layout){
        if(cache.size>=32){const first=cache.keys().next().value,old=cache.get(first);gl.deleteBuffer(old.buf);gl.deleteBuffer(old.idx);cache.delete(first);}
        layout=build();cache.set(key,layout);
      }
      gl.useProgram(program);gl.uniformMatrix4fv(camera,false,r.pv);gl.uniformMatrix4fv(matrix,false,matrices);gl.uniform4fv(tint,colors);
      gl.bindBuffer(gl.ARRAY_BUFFER,layout.buf);
      for(const [attr,size,offset] of [[pos,3,0],[norm,3,12],[joint,1,24]]){
        gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,size,gl.FLOAT,false,28,offset);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,layout.idx);gl.depthMask(true);gl.drawElements(gl.TRIANGLES,layout.length,gl.UNSIGNED_SHORT,0);
      gl.disableVertexAttribArray(joint);gl.useProgram(r.prog);r.v4664BoundMesh=null;count=0;sequence.length=0;
    }
    return {draw(name,x,y,z,w,h,d,c,rot){
      if(!geometry[name]){flush();r.draw(name,x,y,z,w,h,d,c,rot);return;}
      if(count===capacity)flush();sequence[count]=name;
      Mat.model(x,y,z,w,h,d,rot,slots[count]);colors.set(c,count*4);count++;
    },flush,dispose(){for(const v of cache.values()){gl.deleteBuffer(v.buf);gl.deleteBuffer(v.idx);}gl.deleteProgram(program);cache.clear();}};
  }
  const drawBall=MatchGame.prototype.renderBall;
  MatchGame.prototype.renderBall=function(){
    const b=this.ball,held=b?.owner,p=Number.isInteger(held)?this.players?.[held]:null;
    const throwing=this.restart?.type==='throwin',taker=throwing?this.players[this.restart.index]:null;
    if(!taker&&!(p?.index===0&&(this.keeperHold>0||this.v474Held)))return drawBall.call(this);
    const q=taker||p,h=clamp(Number(q.info?.height||180)/180,.84,1.16);
    const offset=taker?.07:.23, y=(taker?1.82:1.13)*h+(q.v465JumpY||0);
    this.r.layer=4;
    this.r.draw(this.r.gl?'football':'sphere',q.x+Math.sin(q.face)*offset,y,q.z+Math.cos(q.face)*offset,.224,.224,.224,pigment('#f3f8f5'),q.face);
  };
  MatchGame.prototype.renderPlayer=function renderFootballer(p,i){
    const r=this.r, info=p.info||{}, model=info.model||{}, keeper=p.index===0;
    // Conservative projected bounds include dives, overhead kicks and the selection marker.
    const pv=r.pv;
    if(pv&&this.players){
      const w=pv[3]*p.x+pv[7]+pv[11]*p.z+pv[15];
      const margin=3.5*(1+Math.abs(pv[0])+Math.abs(pv[4])+Math.abs(pv[8])+Math.abs(pv[5]));
      if(w < -margin || Math.abs(pv[0]*p.x+pv[4]+pv[8]*p.z+pv[12])>w+margin ||
        Math.abs(pv[1]*p.x+pv[5]+pv[9]*p.z+pv[13])>w+margin)return;
    }
    if(r.gl&&!r.meshes.jersey)for(const [name,rows] of Object.entries(shapes))r.meshes[name]=r.makeMesh(profile(rows));
    if(r.gl&&r.playerBatch===undefined)r.playerBatch=createSkinBatch(r);
    const batch=r.playerBatch,draw=batch?batch.draw:r.draw.bind(r);
    const kit=(keeper?this.opts?.keeperKits:this.opts?.visualKits)?.[p.team];
    const shirt=pigment(kit?.main||(keeper?(p.team?'#42c79e':'#e3b64c'):(p.team?'#d74251':'#176acb')));
    const shorts=pigment(kit?.shorts||(keeper?'#1a3146':p.team?'#262c47':'#e9ecef'));
    const socks=pigment(kit?.socks||(keeper?'#e3e4e9':p.team?'#c72439':'#eef9ff'));
    const skin=pigment(info.skin||'#d59f75'),hair=pigment(info.hair||'#241c17'),boot=pigment(info.boot||'#172330');
    const h=clamp(Number(info.height||180)/180,.84,1.16);
    const width=clamp((model.torsoW||1)*(model.body==='strong'?1.09:model.body==='slim'?.92:1)*(info.weight?Math.sqrt(info.weight/(76*h*h)):1),.83,1.2);
    const now=performance.now()/1000, speed=Math.hypot(p.vx||0,p.vz||0);
    const visualKey=this.players?.[i]||p;
    let st=visual.get(visualKey);
    if(!st){st={x:p.x,z:p.z,phase:0,run:0,time:now,owner:false,kick:0,turn:0,face:p.face};visual.set(visualKey,st);}
    const dt=clamp(now-st.time,0,.08),blend=1-Math.exp(-dt*17),travel=Math.hypot(p.x-st.x,p.z-st.z);
    st.phase+=Math.min(travel,dt*14)*Math.PI/(.56+.042*Math.min(speed,10));
    st.run+=(clamp(speed/7,0,1)-st.run)*blend;
    const turn=Math.atan2(Math.sin(p.face-st.face),Math.cos(p.face-st.face));
    st.turn+=(clamp((speed>.2?turn:0)/Math.max(.015,dt)*.055,-.33,.33)-st.turn)*blend;
    const b=this.ball, owns=b?.owner===i;
    const restart=this.restart?.index===i?this.restart.type:null;
    const incoming=b&&b.owner===null&&Math.hypot(p.x-b.x,p.z-b.z)<1.9;
    if(incoming){st.contactX=b.x;st.contactZ=b.z;st.contactY=b.y;}
    const recentFlight=b?.owner===null&&b?.from===i&&b.lock>0;
    const dribbleTouch=b?.v41Loose?.index===i;
    const release=!dribbleTouch&&!owns&&!restart&&b?.from===i&&(st.owner||st.restart||(recentFlight&&!st.flight));
    st.flight=recentFlight;
    if(owns&&!st.owner){st.receive=.24;st.receiveHeight=b?.y||0;}
    st.receive=Math.max(0,(st.receive||0)-dt);
    const receive=st.receive/.24;
    const parry=b?.saveBlockedBy===i&&b?.from===i&&!owns&&b.lock>0;
    const punch=keeper&&parry?clamp(b.lock/.23,0,1):0;
    const ready=owns&&i===this.active?clamp(Number(this.shotCharging)||0,0,1):0;
    if(release){st.kick=1;
      st.releaseSpeed=Math.hypot(b.vx||0,b.vz||0);
      st.releaseAngle=Math.atan2((b.vx||0)*Math.cos(p.face)-(b.vz||0)*Math.sin(p.face),(b.vx||0)*Math.sin(p.face)+(b.vz||0)*Math.cos(p.face));
st.kind=this.v474Technique||b.shotPhysics?.v47Technique||b.shotPhysics?.variant||b.v41Flight?.kind||st.restart||(keeper&&st.owner&&b.vy>2?'distribution':b.vy>3?'cross':b.passTravel?.through?'through':'pass');
      st.kickSide=/^(links|left)$/i.test(info.foot||'')?-1:1;}
    else st.kick=Math.max(0,st.kick-dt*3.6);
    st.restart=restart;st.owner=owns;st.x=p.x;st.z=p.z;st.time=now;st.face=p.face;
    const pose=p.v41Pose,arc=v=>Math.sin(Math.PI*clamp(v,0,1)),aerial=pose?arc(pose.elapsed/pose.duration):0;
    const slideTarget=p.slide?arc(p.slide.elapsed/p.slide.duration):0;
    const diveTarget=keeper&&p.diveTimer>0?arc(1-p.diveTimer/(p.diveTotal||.88)):0;
    const slide=st.slide=slideTarget||Math.max(0,(st.slide||0)-dt*5);
    const dive=st.dive=diveTarget||Math.max(0,(st.dive||0)-dt*5);
    const celebration=this.celebrationTimer>0&&p.team===this.lastGoalTeam,style=this.opts?.visualCelebrations?.[p.team]??this.goalStyle;
    const throwIn=this.restart?.index===i&&this.restart?.type==='throwin';
    const cheer=celebration?Math.sin((3.15-this.celebrationTimer)*7):0;
    // Render-only dances. They never write the canonical player, timer, RNG or ball.
    const dance=celebration&&!keeper&&p.index===this.lastGoalScorer%11&&[3,4,5].includes(style)&&this.goalFlow?.phase!=='limbs';
    const danceAge=dance?clamp(3.15-this.celebrationTimer,0,3.15):0;
    const envelope=dance?clamp(danceAge/.22,0,1)*clamp((3.15-danceAge)/.30,0,1):0;
    const beat=danceAge*Math.PI*2*(style===3?2.45:style===4?2.05:1.75),pulse=Math.sin(beat),bounce=Math.abs(pulse);
    const danceForward=dance&&style===3?.65*danceAge*envelope:0,danceSide=dance&&style===5?.16*pulse*envelope:0;
    const ended=this.ended&&this.score,won=ended&&this.score[p.team]>this.score[1-p.team];
    const disappointed=(ended&&this.score[p.team]<this.score[1-p.team])||(this.celebrationTimer>0&&!celebration);
    if(this.restart?.type==='goalkick'&&!st.wasGoalKick&&st.wasShooter)st.miss=1;
    st.wasGoalKick=this.restart?.type==='goalkick';
    if(b?.shotPhysics)st.wasShooter=b.from===i;
    if(owns)st.wasShooter=false;
    st.miss=Math.max(0,(st.miss||0)-dt);
    if(this.v440Reaction?.kind==='miss'&&this.v440Reaction.team===p.team&&st.wasShooter)st.miss=clamp(1-this.v440Reaction.elapsed/2.1,0,1);
    const booking=p.card&&p.card!==st.card;st.card=p.card;
    st.protest=booking?.9:Math.max(0,(st.protest||0)-dt);
    const charge=restart?clamp(Number(this.shotCharging)||0,0,1):ready;
    const aimTurn=st.kick*clamp(st.releaseAngle||0,-.8,.8)*.21+st.kick*(st.kind==='outside'?-.31:st.kind==='inside'?.29:st.kind==='finesse'?.34:st.kind==='power'?-.24:st.kind==='cross'?.23:.09);
    const yaw=p.face+aimTurn+(celebration&&style===1?(3.15-this.celebrationTimer)*2:0);
    const sn=Math.sin(yaw),cs=Math.cos(yaw),stride=st.run,wave=Math.sin(st.phase);
    const direction=speed>.05?clamp(((p.vx||0)*sn+(p.vz||0)*cs)/speed,-1,1):1;
    const lateral=speed>.05?clamp(((p.vx||0)*cs-(p.vz||0)*sn)/speed,-1,1):0;
    const skill=p.skill,feint=skill?arc(skill.time/skill.duration)*(skill.dir||1):0;
    const kick=st.kick, header=pose?.kind==='header'?aerial:0,bike=pose?.kind==='bicycle'?aerial:0;
    const lean=.12*stride+ready*.15+receive*.06+.08*header+.1*disappointed-.9*slide-1.42*bike+.15*(p.stumbleTimer>0);
    const roll=(celebration?cheer*.045:0)+st.turn+.15*feint+dive*1.48*(p.diveDirection||1)*(-sn||1);
    const cp=Math.cos(lean),sp=Math.sin(lean),cr=Math.cos(roll),sr=Math.sin(roll);
    const shield=owns&&this.v4665Shielded&&this.players?.some(q=>q.team!==p.team&&Math.hypot(q.x-p.x,q.z-p.z)<1.9&&this.v4665Shielded(q,p,b))?1:0;
    const crouch=.065*envelope+.04*st.miss+.045*shield+(keeper?.12:0)+.16*(p.stumbleTimer>0?arc(p.stumbleTimer/.55):0)+.45*slide+.5*dive;
    const lift=(dive&&p.diveHeight==='high'?.39*dive:0)+(p.v465JumpY||0)+(p.wallJump>0?.16:0)+aerial*(header?.34:bike?.48:.1)+(celebration&&style===0?Math.abs(cheer)*.13:0)+envelope*bounce*(style===4?.16:.085);
    function point(x,y,z){
      // Move the entire head and its attachments together through contact and recovery.
      if(y>1.49&&Math.abs(x)<.14)z+=header*.072*clamp((y-1.49)/.1,0,1);
      const dy=y-.89,ry=dy*cp-z*sp,rz=z*cp+dy*sp,rx=x*cr+ry*sr;
      return [p.x+h*(cs*(rx+danceSide)+sn*(rz+danceForward)),h*(.89+ry*cr-x*sr-crouch+lift),p.z+h*(-sn*(rx+danceSide)+cs*(rz+danceForward))];
    }
    const mesh=name=>r.gl?name:(shapes[name]?'sphere':name);
    function blob(name,x,y,z,w,height,d,col){
      const q=point(x,y,z);draw(mesh(name),q[0],q[1],q[2],w*h,height*h,d*h,col,yaw);
    }
    function limb(name,a,b,w,d,col){
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
      if(!r.gl&&shapes[name]){
        const A=r.project(r.pv,...a),B=r.project(r.pv,...b);
        if(!A||!B)return;
        const cam=r.camera,depth=Math.hypot(cam.x-(a[0]+b[0])/2,cam.y-(a[1]+b[1])/2,cam.z-(a[2]+b[2])/2);
        const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
        const rightX=r.pv[0],rightZ=r.pv[8],length=Math.hypot(rightX,rightZ)||1;
        const M=r.project(r.pv,...mid),E=r.project(r.pv,mid[0]+w*h*.5*rightX/length,mid[1],mid[2]+w*h*.5*rightZ/length);
        if(!M||!E)return;
        const radius=Math.max(.4,Math.hypot(E.x-M.x,E.y-M.y)),screenLen=Math.hypot(B.x-A.x,B.y-A.y)||1;
        const px=(B.y-A.y)/screenLen*radius,py=(A.x-B.x)/screenLen*radius,rows=shapes[name];
        const fill=r.tint(col,.96);
        r.commands.push({layer:r.layer,depth,fn:ctx=>{
          ctx.beginPath();
          for(const sign of [1,-1])for(let j=0;j<rows.length;j++){
            const [t,width]=rows[sign===1?j:rows.length-1-j],x=A.x+(B.x-A.x)*t+sign*width*px,y=A.y+(B.y-A.y)*t+sign*width*py;
            if(sign===1&&!j)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          }
          ctx.closePath();ctx.fillStyle=fill;ctx.fill();
        }});
        return;
      }
      draw(mesh(name),(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,w*h,Math.hypot(dx,dy,dz)+.022*h,d*h,col,{axis:[dx,dy,dz],yaw});
    }
    r.layer=4;this.v4664Shadow?.(p.x,p.z,.8,.36,yaw);
    const breath=.009*Math.sin(now*2+p.index),chest=1.43+breath;
    limb('jersey',point(0,.98,0),point(0,chest,0),.43*width,.27,shirt);
    limb('shorts',point(0,.82,0),point(0,1.01,0),.34*width,.25,shorts);
    const trim=pigment(kit?.secondary||'#e4e7e8');
    if(kit?.pattern&&kit.pattern!=='solid')for(const side of [-1,1]){
      const bands=kit.pattern==='stripe'?1:3;
      for(let band=0;band<bands;band++){const t=band-(bands-1)/2;blob('round',t*.081,1.2+t*.095,side*.13,.09,bands===1?.36:.14,.014,trim);}
    }
    blob('sphere',0,1.44,.006,.18,.061,.17,trim);
    limb('arm',point(0,1.43,0),point(0,1.54,0),.108,.12,skin);
    const head=1.64+breath-.025*st.miss;
    const headWidth=clamp(model.headScale||1,.9,1.12)*(model.body==='strong'?1.035:model.body==='slim'?.965:1);
    limb('face',point(0,head-.117,.008),point(0,head+.134,.014),.177*headWidth,.202,skin);
    if(model.hairStyle==='long'||model.hairStyle==='bun')blob('sphere',0,head+.015,-.088,.145,.12,.088,hair);
    if(model.hairStyle==='curly')for(const side of [-1,1])blob('sphere',side*.063,head+.088,-.005,.074,.089,.147,hair);
    const crop=model.hairStyle==='buzz'?.046:model.hairStyle==='curly'?.095:.073;
    limb('scalp',point(0,head+.085,-.006),point(0,head+.085+crop,-.015),.194*headWidth,.218,hair);
    const close=!this.players||Math.hypot((r.camera?.x||0)-p.x,(r.camera?.z||0)-p.z)<10;
    if(close){
      const seam=pigment(kit?.secondary||'#dadada');
      for(const side of [-1,1]){
        blob('round',side*.054,1.416,.077,.072,.022,.025,seam);
        if(keeper)blob('sphere',side*.22,1.25,0,.088,.088,.095,shirt);
      }
      const back=point(0,1.235,-.139),cam=r.camera;
      if(cam&&(cam.x-p.x)*sn+(cam.z-p.z)*cs<0){
        const print=shirtPrint(r,String(info.last||info.name||'').toUpperCase(),info.shirtNumber||info.number||p.index+1);
        if(r.gl)draw(print.mesh,...back,.265*h,.208*h,.22*h,pigment(shirt[0]+shirt[1]+shirt[2]>2?'#172130':'#ffffff'),yaw);
        else {
          const screen=r.project(r.pv,...back),top=r.project(r.pv,back[0],back[1]+.208*h,back[2]);
          if(screen&&top){const height=Math.abs(top.y-screen.y);r.commands.push({layer:r.layer,depth:Math.hypot(cam.x-back[0],cam.y-back[1],cam.z-back[2])-.02,fn:ctx=>ctx.drawImage(print.canvas,screen.x-height*.64,screen.y-height*.5,height*1.28,height)});}
        }
      }
      for(const side of [-1,1]){
        blob('sphere',side*.086,head,-.003,.034,.057,.032,skin);
        blob('sphere',side*.036,head+.019,.096,.022,.008,.009,hair);
        blob('sphere',side*.036,head+.035,.091,.032,.007,.01,hair);
      }
      blob('sphere',0,head-.002,.104,.03,.046,.026,skin);
      blob('sphere',0,head-.049,.104,.052,.009,.014,pigment('#834f45'));
      if((model.beard&&model.beard!=='none')||info.beard===true)blob('sphere',0,head-.074,.025,.146,.069,.151,hair);
    }
    for(const side of [-1,1]){
      const step=side*wave, swing=step*stride,kicking=side===(st.kickSide||1);
      const throwing=(st.kind==='throwin'||st.kind==='distribution')&&kick>0;
      const follow=kicking&&!throwing?(kick*(st.kind==='power'?.9:st.kind==='finesse'?.64:st.kind==='lowDriven'?.32:st.kind==='chip'||st.kind==='lob'?.28:st.kind==='cross'||st.kind==='corner'?.68:st.kind==='pass'?clamp((st.releaseSpeed||15)/45,.26,.7):st.kind==='through'?.55:.48)+aerial*(header?0:.65)):0;
      const reach=slide*(kicking?.68:-.29)+(p.standTackle&&kicking?.38:0);
      const skillPhase=skill?clamp(skill.time/skill.duration,0,1):0;
      const sweep=kicking&&skill?({'ball-roll':feint*.23,'step-over':Math.sin(skillPhase*2*Math.PI)*.2,'roulette':-.13*feint,'drag-back':.09*feint,'body-feint':-.08*feint}[skill.kind]||0):0;
      const drag=kicking&&skill?(skill.kind==='drag-back'?-.26*feint:skill.kind==='heel-to-heel'?.24*Math.sin(skillPhase*2*Math.PI):0):0;
      const ballSide=b?Math.sign((b.x-p.x)*cs-(b.z-p.z)*sn):0;
      const touchFoot=ballSide||Math.sign(Math.cos(st.phase))||1;
      const touch=(owns||dribbleTouch)&&side===touchFoot?.09*(.5+.5*Math.cos(st.phase*2)):0;
      const hip=point(side*.099*width,.89,0);
      const knee=point(side*(.10+Math.abs(lateral)*.035),.50+.1*Math.max(0,swing)+follow*.19,.043+swing*.15*direction+follow*.42+reach*.56);
      const footSet=charge*(kicking?-.05:.065);
      const ankleX=side*(footSet+.025*shield)+(kicking&&st.kind==='finesse'?kick*.16:0)+side*.115+swing*lateral*.22+sweep;
      const ankleZ=swing*.34*direction+reach+follow*.69+touch+drag-(kicking?charge*.31:0)+(kicking?receive*.12:0);
      const ankleY=.09+(kicking?receive*Math.min(.35,st.receiveHeight||0)*.35:0)+crouch*(1-slide)*(1-dive)+Math.max(0,side*Math.cos(st.phase))*stride*.16+follow*.31;
      const danceStep=side*pulse;
      const ankle=point(ankleX+envelope*(style===4?side*(.04+.26*Math.max(0,danceStep)):style===5?side*.09+.06*pulse:side*.015),ankleY+envelope*Math.max(0,danceStep)*(style===4?.10:.12),ankleZ+envelope*(style===3?.23*danceStep:style===4?-.025: .055*danceStep));
      const footKey=side<0?'leftPlant':'rightPlant';
      const stance=side*Math.cos(st.phase)<0&&stride>.06&&!kick&&!skill&&!aerial&&!dive&&!slide&&!p.standTackle&&!celebration;
      if(stance){
        const plant=st[footKey]||(st[footKey]=[ankle[0],ankle[2]]);
        const dx=plant[0]-ankle[0],dz=plant[1]-ankle[2],amount=Math.min(1,.22*h/(Math.hypot(dx,dz)||1));
        ankle[0]+=dx*amount;ankle[2]+=dz*amount;
        ankle[1]=.082*h;
      }else st[footKey]=null;
      ankle[1]=Math.max(.075*h,ankle[1]);
      if(slide>.1){knee[1]=Math.max(.104*h,knee[1]);}
      // Bend the knee towards the player's facing direction while the boot is planted.
      if(!slide&&!bike&&!dive){
        const dx=ankle[0]-hip[0],dy=ankle[1]-hip[1],dz=ankle[2]-hip[2],len=Math.hypot(dx,dy,dz)||1;
        const along=(sn*dx+cs*dz)/len;
        const fx=sn-along*dx/len,fy=-along*dy/len,fz=cs-along*dz/len;
        const bend=Math.sqrt(Math.max(.0005,(.415*h)**2-(len*.5)**2))/(Math.hypot(fx,fy,fz)||1);
        knee[0]=hip[0]+dx*.5+fx*bend;knee[1]=hip[1]+dy*.5+fy*bend;knee[2]=hip[2]+dz*.5+fz*bend;
      }
      const hem=[knee[0]*.5+hip[0]*.5,knee[1]*.5+hip[1]*.5,knee[2]*.5+hip[2]*.5];
      limb('thigh',knee,hem,.137*width,.15,skin);
      limb('shorts',hem,hip,.163*width,.183,shorts);
      limb('calf',ankle,knee,.108*width,.129,socks);
      draw(mesh('shoe'),ankle[0]+sn*.057*h,ankle[1]-.027*h,ankle[2]+cs*.057*h,.113*h,.091*h,.245*h,boot,yaw);
      const swingArm=-side*wave*stride;
      const raise=throwIn?.85:throwing?kick*.8:won?.63:celebration?(style===2&&side<0?.12:.69+.1*cheer):st.protest*.35+st.miss*.23+(keeper?(p.keeperThreat?.24:.16):0);
      const releaseArm=kick*(st.kind==='power'?.22:.07)*side;
      const readyArm=charge*.15*side;

      const shoulder=point(side*.187*width,chest-.024,0);
      const elbow=point(side*(.233*width+raise*.22+Math.abs(releaseArm)+Math.abs(readyArm)),1.18+raise*.48+header*.18,.02+swingArm*.16+releaseArm-readyArm);
      const catching=keeper&&(owns||p.v465JumpY>0||punch>0);
      const hand=point(side*(catching?.105:.223+raise*.35+dive*.12),.992+raise+dive*(p.diveHeight==='high'?.68:.36)+(catching?.25:0)+punch*.36,.082+swingArm*.22+stride*.068-.12*shield+(catching?.17:0));
      if(dance){
        const mix=(a,b)=>{for(let k=0;k<3;k++)a[k]+=(b[k]-a[k])*envelope;};
        let eh,hh;
        if(style===3){
          const eyes=Math.pow(Math.max(0,Math.sin(danceAge*Math.PI*2*.83)),3),swing=side*pulse;
          eh=point(side*(.29-.07*eyes),1.18+.31*eyes,.03+.09*swing+.07*eyes);
          hh=point(side*(.22-.14*eyes),1.06+.55*eyes,.11+.13*swing+.09*eyes);
        }else if(style===4){
          eh=side===1?point(.29,1.48,.10):point(-.32,1.10,.02);
          hh=side===1?point(.035,1.71,.135):point(-.34,.93,.12+.07*pulse);
        }else{
          eh=point(side*.23,1.16+.04*pulse,.12);
          hh=point(side*.034+.085*pulse,1.29+.08*Math.cos(beat),.23);
        }
        mix(elbow,eh);mix(hand,hh);
      }
      if(keeper&&(dive||punch)&&Number.isFinite(st.contactX)){
        const tx=st.contactX-hand[0],ty=st.contactY-hand[1],tz=st.contactZ-hand[2];
        const weight=Math.min(.83,.27/Math.max(.01,Math.hypot(tx,ty,tz)))*(dive||punch);
        const dominant=side===(p.diveDirection||1)?1:.48;
        hand[0]+=tx*weight*dominant;hand[1]+=ty*weight*dominant;hand[2]+=tz*weight*dominant;
        for(let axis=0;axis<3;axis++)elbow[axis]=elbow[axis]*(1-weight)+(.48*hand[axis]+.52*shoulder[axis])*weight;
      }
      if(dive||throwIn){
        // Keep the forearm connected when reaching laterally or overhead.
        for(let axis=0;axis<3;axis++)elbow[axis]=.48*shoulder[axis]+.52*hand[axis];
        elbow[0]+=side*.055*cs;elbow[2]-=side*.055*sn;
      }
      limb('arm',elbow,shoulder,.122,.129,shirt);
      limb('arm',hand,elbow,.083,.086,skin);
      if(keeper&&close){
        const wrist=hand.map((v,k)=>v*.82+elbow[k]*.18);
        limb('arm',hand,wrist,.114,.117,shorts);
        draw('sphere',hand[0]+side*.044*h,hand[1]+.014*h,hand[2]+.025*h,.048*h,.075*h,.052*h,trim,yaw);
      }
      draw('sphere',...hand,(keeper?.122:.075)*h,(keeper?.154:.101)*h,.084*h,keeper?trim:skin,yaw);
      // The procedural rig has no finger bones; two short segments form the L.
      if(dance&&style===4&&side===1&&envelope>.55){
        const a=point(.035,1.72,.15),b=point(.035,1.80,.15),c=point(-.035,1.72,.15);
        limb('arm',a,b,.025,.025,skin);limb('arm',a,c,.025,.025,skin);
      }
    }
    batch?.flush();
    if(i===this.active){
      r.draw('cyl',p.x,.035,p.z,1.1,.018,1.1,pigment('#4af3df'));
      r.draw('cube',p.x,2.2,p.z,.24,.11,.24,pigment('#4af3df'),Math.PI/4);
    }
  };
}
export function installPlayerPresentation(html){
  const anchor='// Shared V41 mechanics, independent of online controller layout.';
  if(html.split(anchor).length!==2)throw Error('Missing match renderer export');
  return html.replace('r.v471Disposed=true;', 'r.v471Disposed=true;r.playerBatch?.dispose();r.playerBatch=null;').replace('</head>','<meta name="legacy-player-presentation" content="47.4"></head>').replace(anchor,()=> '('+installFootballers.toString()+')();\n'+anchor);
}
