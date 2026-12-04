// Authoritative celebration phase. No match clock, ball or replay mutation.
import {movePlayer,runSpeed,clearVelocity} from './balance.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function celebrationStyle(m,p){const nearLine=Math.min(p.y,68-p.y)<7,nearEnd=Math.min(p.x,105-p.x)<7,near=m.players.filter(q=>q.t===p.t&&q.id!==p.id&&!q.sentOff&&Math.hypot(q.x-p.x,q.y-p.y)<4).length;if(nearLine&&nearEnd)return 0;if(near>=2)return 4;if(nearLine)return 1;if(Math.hypot(p.velocity?.x||0,p.velocity?.y||0)>4)return 3;return (m.score[0]+m.score[1])%3}
export function celebrationStep(m,dt,input){
 const g=m.goal,p=m.players[g.celebrator??g.scorer],human=g.team===0||!!m.online;
 if(g.animationAt==null){const dx=human?clamp(input.moveX||0,-1,1):(g.team?-1:1)*.35,dy=human?clamp(input.moveY||0,-1,1):Math.sign(34-p.y)*.18;
 movePlayer(p,dx,dy,runSpeed(p,!!input.sprint,false),dt);p.x=clamp(p.x,1,104);p.y=clamp(p.y,1,67);
 if(input.celebrate||input.action==='celebrate'||m.phaseTime>=4.5||!human&&m.phaseTime>=1.1){g.celebration=m.celebrationChoice??celebrationStyle(m,p);g.animationAt=m.phaseTime;clearVelocity(p)}
 }else if(g.celebration===3&&m.phaseTime-g.animationAt<.5){const h=p.anim.heading;p.x=clamp(p.x+Math.sin(h)*1.5*dt,1,104);p.y=clamp(p.y+Math.cos(h)*1.5*dt,1,67)}
 const followers=m.players.filter(q=>q.t===g.team&&q.id!==p.id&&q.n!==0&&!q.sentOff).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y)).slice(0,5);
 for(let i=0;i<followers.length;i++){const q=followers[i],angle=i*2.399+1.1,tx=clamp(p.x+Math.cos(angle)*2.1,1,104),ty=clamp(p.y+Math.sin(angle)*2.1,1,67),d=Math.hypot(tx-q.x,ty-q.y);movePlayer(q,(tx-q.x)/(d||1)*Math.min(1,d/.8),(ty-q.y)/(d||1)*Math.min(1,d/.8),runSpeed(q,d>5,false,true),dt);q.x=clamp(q.x,1,104);q.y=clamp(q.y,1,67)}
 return !!input.skip||m.phaseTime>=6||g.animationAt!=null&&m.phaseTime-g.animationAt>=1.5;
}
