// World coordinates: x runs from left goal to right, y across the pitch, z above grass.
export const W=105,H=68;const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);const norm=(x,y)=>{const d=Math.hypot(x,y)||1;return [x/d,y/d]};const base=[[5,34],[20,10],[18,26],[18,42],[20,58],[39,22],[39,46],[55,34],[65,11],[71,34],[65,57]];
export class Match{constructor(cards=[],duration=240){this.duration=duration;this.time=0;this.score=[0,0];this.half=1;this.finished=false;this.pause=0;this.event='Anstoß';this.players=Array.from({length:22},(_,i)=>{const t=+(i>=11),n=i%11,[x,y]=base[n];return {id:i,t,n,x:t?W-x:x,y:t?H-y:y,homeX:t?W-x:x,homeY:t?H-y:y,pace:cards[n]?.stats?.PAC||65,shot:cards[n]?.stats?.SHO||65,pass:cards[n]?.stats?.PAS||65,def:cards[n]?.stats?.DEF||65,number:n+1}});this.active=9;this.ball={x:W/2,y:H/2,z:0,vx:0,vy:0,vz:0,owner:9,lock:0};this.players[9].x=W/2-1;this.players[9].y=H/2;this.cool=0;this.aiCool=0;this.dir=[1,0];this.lastTeam=0;this.receive=null;this.slideTime=0;this.random=Math.random;}
 reset(team){for(const p of this.players){p.x=p.homeX;p.y=p.homeY}const i=team*11+9;this.players[i].x=W/2+(team?1:-1);this.players[i].y=H/2;Object.assign(this.ball,{x:W/2,y:H/2,z:0,vx:0,vy:0,vz:0,owner:i,lock:0});this.active=9;this.pause=1;this.lastTeam=team;this.receive=null;this.slideTime=0;this.ball.spin=0;}
 switch(){const a=this.players.filter(p=>p.t===0&&p.id!==this.active).sort((a,b)=>distance(a,this.ball)-distance(b,this.ball));this.active=a[0].id;}

 controlsMode(){return (this.ball.owner===null?this.lastTeam:this.players[this.ball.owner].t)===0?'offense':'defense';}
 kick(p,kind,dir){
  const b=this.ball;if(b.owner!==p.id)return;let [dx,dy]=dir;let speed=16,z=.1,spin=0;this.receive=null;this.lastTeam=p.t;
  if(['shoot','lob','power','low','finesse'].includes(kind)){
   const sign=p.t?-1:1,dist=Math.max(1,p.t?p.x:W-p.x),pressure=this.players.filter(q=>q.t!==p.t&&distance(q,p)<4).length;
   const lateral=clamp(dy*2.8,-2.8,2.8),angle=Math.abs(p.y-H/2)/34,skill=p.shot/100;
   const keeper=this.players[p.t?0:11],advanced=(p.t?keeper.x:W-keeper.x)>4;
   const cfg={shoot:[25+p.shot*.075,2.2,0,.8],lob:[18+p.shot*.045,clamp(4.5+dist*.09,4.7,10),0,1.15],power:[32+p.shot*.08,2.7,0,1.65],low:[28+p.shot*.06,.12,0,.85],finesse:[23+p.shot*.06,2.8,(lateral>=0?1:-1)*3.2,.65]}[kind];
   let spread=cfg[3]*(1.4-skill)*(1+pressure*.45+angle*.6);
   if(kind==='lob')spread*=advanced?.65:1.55;
   if(kind==='low'&&dist>23)spread*=1.6;
   if(kind==='finesse'&&dist<8)spread*=1.4;
   if(kind==='power'&&dist>18)spread*=.85;
   const targetY=H/2+lateral+(this.random()*2-1)*spread,flight=dist/cfg[0];
   [dx,dy]=norm(sign*dist,targetY-p.y-cfg[2]*flight*flight*.32);
   speed=cfg[0];z=cfg[1];spin=cfg[2];
   this.event={shoot:'Normaler Schuss',lob:'Lupfer',power:'Powershot',low:'Low Driven Shot',finesse:'Finesse Shot'}[kind];
  }else if(['pass','through','cross','highThrough'].includes(kind)){
   const high=kind==='cross'||kind==='highThrough',through=kind==='through'||kind==='highThrough',sign=p.t?-1:1;
   const mates=this.players.filter(q=>q.t===p.t&&q.id!==p.id&&q.n!==0);
   const candidates=mates.map(q=>{const [a,c]=norm(q.x-p.x,q.y-p.y);const forward=(q.x-p.x)*sign;const openness=this.players.filter(e=>e.t!==p.t&&distance(e,q)<4).length;return {q,score:(a*dx+c*dy)*22-distance(q,p)*.18+(through?forward*.45:0)-openness*1.5+(high&&kind==='cross'&&Math.abs(q.y-H/2)<20?2:0)}}).sort((a,b)=>b.score-a.score);
   const q=candidates[0]?.q;if(!q)return;const lead=through?(high?9:6):high?1.8:0,runX=through?sign*lead:0,runY=through?clamp((q.y-q.homeY)*.45,-4,4):0;
   const tx=clamp(q.x+runX+(high&&!through?sign*lead:0),2,W-2),ty=clamp(q.y+runY,2,H-2),d=Math.hypot(tx-p.x,ty-p.y);
   [dx,dy]=norm(tx-p.x,ty-p.y);speed=clamp(d*(high?1.1:1.65),high?12:10,high?25:29)+p.pass*.025;z=high?clamp(d/speed*4.9,3.8,10):.12;
   this.receive={id:q.id,x:tx,y:ty};if(p.t===0)this.active=q.id;
   this.event={pass:'Pass',through:'Steilpass',cross:'Flanke / hoher Pass',highThrough:'Hoher Steilpass'}[kind];
  }else return;
  Object.assign(b,{owner:null,vx:dx*speed,vy:dy*speed,vz:z,spin,lock:.24,z:.15});
 }
 step(dt,input={}){if(this.finished)return;if(this.pause>0){this.pause-=dt;return}this.time+=dt;this.cool=Math.max(0,this.cool-dt);this.aiCool=Math.max(0,this.aiCool-dt);if(this.time>=this.duration){this.finished=true;this.event='Abpfiff';return}if(this.half===1&&this.time>=this.duration/2){this.half=2;this.event='Halbzeit – Seiten bleiben gleich';this.reset(1);return}const b=this.ball;if(input.switch&&this.cool===0){this.switch();this.cool=.24}const p=this.players[this.active];let dx=input.moveX??((input.right?1:0)-(input.left?1:0)),dy=input.moveY??((input.down?1:0)-(input.up?1:0));
 const defense=this.controlsMode()==='defense';this.slideTime=Math.max(0,this.slideTime-dt);
 const action=input.action||(input.shoot?'shoot':input.through?'through':input.pass?'pass':input.tackle?'tackle':null);
 if(input.sprint&&defense&&Math.hypot(dx,dy)<.08){[dx,dy]=norm(b.x-p.x,b.y-p.y);if(distance(p,b)<1.1){dx=0;dy=0}}
 if(!defense&&this.receive?.id===p.id&&b.owner===null&&Math.hypot(dx,dy)<.08){const d=distance(p,this.receive);if(d>.6){[dx,dy]=norm(this.receive.x-p.x,this.receive.y-p.y);dx*=.85;dy*=.85}}
 const magnitude=Math.min(1,Math.hypot(dx,dy));if(magnitude>.001){[dx,dy]=norm(dx,dy);this.dir=[dx,dy];const speed=(5.4+p.pace*.025)*magnitude*(input.sprint?1.32:1)*(this.slideTime>0?.4:1);p.x+=dx*speed*dt;p.y+=dy*speed*dt;}
 if(this.cool===0){
  if(action==='switch'){this.switch();this.cool=.24;}
  else if(['shoot','lob','power','low','finesse','pass','through','cross','highThrough'].includes(action)&&b.owner===p.id){this.kick(p,action,this.dir);this.cool=.28;}
  else if((action==='tackle'||action==='slide')&&b.owner!==null&&this.players[b.owner].t!==0){
   const owner=this.players[b.owner],d=distance(p,owner);
   if(action==='slide'&&d<4){const [sx,sy]=norm(owner.x-p.x,owner.y-p.y);p.x+=sx*Math.min(1.3,d);p.y+=sy*Math.min(1.3,d);this.slideTime=.42;}
   if(distance(p,owner)<(action==='slide'?2.35:2.1)){b.owner=p.id;b.lock=0;this.lastTeam=0;this.receive=null;this.aiCool=.9;this.event=action==='slide'?'Grätsche gewonnen':'Tackle gewonnen';}else this.event=action==='slide'?'Grätsche verfehlt':'Tackle verfehlt';
   this.cool=action==='slide'?.65:.45;
  }else if(input.sprint&&defense&&b.owner!==null&&this.players[b.owner].t===1&&distance(p,this.players[b.owner])<1.05){b.owner=p.id;this.lastTeam=0;this.receive=null;this.aiCool=.75;this.cool=.4;this.event='Ball gewonnen';}
 }

 const nearest=[0,1].map(t=>this.players.filter(q=>q.t===t&&q.n!==0&&q.id!==this.active).sort((a,c)=>distance(a,b)-distance(c,b))[0]?.id);for(const q of this.players){if(q.id===this.active)continue;let tx=q.homeX,ty=q.homeY;if(q.n===0){tx=q.t?W-2.8:2.8;ty=clamp(b.y, H/2-4,H/2+4);if(Math.abs(b.x-tx)<9&&Math.abs(b.y-H/2)<10){tx=clamp(b.x,q.t?W-9:1,q.t?W-1:9);ty=b.y;}}else if(q.id===b.owner){tx=q.t?7:W-7;ty=H/2;}else if(this.receive?.id===q.id&&b.owner===null){tx=this.receive.x;ty=this.receive.y;}else if(q.id===nearest[q.t]&&(b.owner===null||this.players[b.owner].t!==q.t)){tx=b.x;ty=b.y;}else{tx=clamp(q.homeX+(b.x-W/2)*.34,4,W-4);ty=clamp(q.homeY+(b.y-H/2)*.16,3,H-3);}const dist=Math.hypot(tx-q.x,ty-q.y);const [ux,uy]=norm(tx-q.x,ty-q.y);const speed=q.n===0?6.6:5.1+q.pace*.016;const move=Math.min(dist,speed*dt);q.x+=ux*move;q.y+=uy*move;}
 for(const q of this.players){q.x=clamp(q.x,1,W-1);q.y=clamp(q.y,1,H-1)}
 if(b.owner!==null){const o=this.players[b.owner];b.x=o.x+(o.t?-.65:.65);b.y=o.y;b.z=.15;b.vx=0;b.vy=0;b.spin=0;this.lastTeam=o.t;this.receive=null;if(o.t===1&&this.aiCool===0){const goalDist=o.x;if(goalDist<24&&o.n!==0){this.kick(o,'shoot',[-1,0]);this.aiCool=1.2;}else if(o.n===0||this.players.some(q=>q.t===0&&distance(q,o)<3)){this.kick(o,'pass',[-1,0]);this.aiCool=1.2;}}if(b.owner!==null&&o.t===0&&this.aiCool===0){const enemy=this.players.find(q=>q.t===1&&q.n!==0&&distance(q,o)<1.1);if(enemy){b.owner=enemy.id;this.aiCool=1.5;}}}else{b.vy+=(b.spin||0)*dt;b.spin=(b.spin||0)*Math.pow(.82,dt);b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.vz-=9.81*dt;if(b.z<0){b.z=0;b.vz=Math.abs(b.vz)>.7?-b.vz*.35:0;}const friction=Math.pow(b.z>.05?.94:.54,dt);b.vx*=friction;b.vy*=friction;b.lock-=dt;if(b.x<0||b.x>W){if(Math.abs(b.y-H/2)<3.66&&b.z<2.44){const t=b.x>W?0:1;this.score[t]++;this.event='TOR!';this.reset(1-t);return;}b.x=clamp(b.x,1,W-1);b.vx*=-.35;}if(b.y<0||b.y>H){b.y=clamp(b.y,1,H-1);b.vy*=-.35;}if(b.lock<=0&&b.z<1.6){const closest=this.players.filter(q=>distance(q,b)<(q.n===0?1.45:1.05)).sort((a,c)=>distance(a,b)-distance(c,b))[0];if(closest){b.owner=closest.id;this.lastTeam=closest.t;this.receive=null;if(closest.t===0)this.active=closest.id;}}}}
 get minutes(){return Math.min(90,Math.floor(this.time/this.duration*90));}}