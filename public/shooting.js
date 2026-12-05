// V15.5 canonical open-play finishing, contact and shot preparation.
// Field units metres, seconds. No client, renderer or database dependencies.
import {shotProfile,R} from './rules.js';
import {GOAL,forecast} from './balance.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const unit=(x,y)=>{const d=Math.hypot(x,y)||1;return [x/d,y/d]};
export const shotDelay=k=>k==='power'?.19:k==='finesse'?.12:k==='lob'?.10:.08;
export function shotAttributes(p,c){const a=c?.attributes||{},foot=String(c?.preferredFoot??c?.foot??'').toLowerCase();p.finishing=Number.isFinite(a.finishing)?clamp(a.finishing,1,99):p.shot;p.longShots=Number.isFinite(a.longShots)?clamp(a.longShots,1,99):p.shot;p.headingSkill=Number.isFinite(a.headingAccuracy)?clamp(a.headingAccuracy,1,99):clamp(p.shot*.65+(p.physical??65)*.35,1,99);p.preferredFoot=/^(left|links|l)$/.test(foot)?-1:/^(right|rechts|r)$/.test(foot)?1:0;}
export function directKind(p,b){const h=p.body?.height??180,reach=clamp(h/100+.28,1.8,2.38);if(b.z>1.32&&b.z<=reach)return 'header';if(b.z>.57&&b.z<=1.32)return 'volley';if(b.z>.18&&b.z<=.57)return 'halfVolley';if(b.z<=.18)return 'firstTime';return null}
export function directContact(p,b,prev){if(p.sentOff||p.slide||p.recovery||p.n===0||b.lock>0)return null;const dx=b.x-prev.x,dy=b.y-prev.y,t=clamp(((p.x-prev.x)*dx+(p.y-prev.y)*dy)/(dx*dx+dy*dy||1),0,1),point={x:prev.x+dx*t,y:prev.y+dy*t,z:Math.max(R,prev.z+(b.z-prev.z)*t),vx:b.vx,vy:b.vy,vz:b.vz};const kind=directKind(p,point);if(!kind)return null;const reach=(kind==='header'?.73:kind==='volley'?.88:1.04)*(p.body?.reach||1);if(dist(p,point)>reach)return null;return {kind,point,t}}
export function canAnticipate(m,p){if(m.ball.owner!==null)return false;if(m.receive?.id===p.id)return true;for(const t of [0,.15,.3,.5]){const f=forecast(m,t);if(f.z<2.4&&dist(f,p)<.85+t*6)return true}return false}
export function shotSolution(m,p,kind,dir,power){const b=m.ball,gx=p.t?0:105,s=p.t?-1:1,depth=Math.max(.35,Math.abs(gx-b.x)),distance=Math.hypot(depth,34-b.y),[gxdir,gydir]=unit(gx-b.x,34-b.y),angle=Math.abs(b.y-34),skill=clamp((distance>18?p.longShots:p.finishing)??p.shot??65,1,99)/100,header=kind==='header',volley=kind==='volley'||kind==='halfVolley'||kind==='firstTime',q=clamp(power,0,1),profile=shotProfile(header?'header':volley?'volley':kind,q,distance,header?(p.headingSkill??p.shot):p.shot),v=p.velocity||{x:0,y:0},pace=Math.hypot(v.x,v.y),heading=p.anim?.heading??s*Math.PI/2,alignment=clamp(Math.sin(heading)*gxdir+Math.cos(heading)*gydir,-1,1);
 const pressure=m.players.filter(e=>e.t!==p.t&&!e.sentOff&&e.n!==0&&dist(e,p)<4).reduce((a,e)=>a+(1-dist(e,p)/4),0),keeper=m.players.find(e=>e.t!==p.t&&e.n===0&&!e.sentOff),advanced=keeper?Math.abs(keeper.x-gx):2,foot=p.preferredFoot||0,weak=foot&&foot*(dir[1]||0)*s<-.35?.24:0;
 const lateral=clamp(dir[1]||0,-1,1),far=angle>2?-Math.sign(b.y-34):Math.sign(lateral)||s,aim=kind==='finesse'&&Math.abs(lateral)<.12?far*.86:lateral,baseSpread=({shoot:.78,power:1.22,finesse:.61,low:.75,lob:1.05,header:1.15,volley:1.18,halfVolley:.98,firstTime:.87})[kind]||.9;
 const spread=baseSpread*(1.45-skill)*(1+pressure*.85+(1-alignment)*.54+pace*.035+angle*.012+Math.max(0,distance-15)*.086+Math.max(0,q-.82)*3+weak)*(kind==='power'?1+(1-alignment)*.40:1);
 const random=m.random||Math.random,error=(random()*2-1)*spread,verticalError=(random()*2-1)*spread*(.29+Math.max(0,distance-18)*.032);
 let targetY=34+aim*3.12+error,speed=profile.speed*(.94+.06*Math.max(0,alignment));if(header)speed*=.76+.18*((p.headingSkill??65)/100);if(kind==='halfVolley')speed*=.91;if(kind==='firstTime')speed*=.88;
 // Finishes retain the existing speed scale. Height is solved at the goal plane
 // rather than using a fixed launch angle that sails over from 25 metres.
 let vz=profile.vz,spin=0,flight=depth/Math.max(4,speed),targetZ;
 if(kind==='low'){vz=.1+q*.5;spin=0;}else if(kind==='lob'){targetZ=advanced>3?1.65:2.05;const desired=clamp((targetZ-b.z+4.905*flight*flight)/Math.max(.09,flight),2.6,13);vz=clamp(Math.max(desired,4.0+q*3.8),2.6,13);if(advanced>3&&depth>7){speed*=.75;flight=depth/speed;vz=clamp((1.65-b.z+4.905*flight*flight)/flight,4.4,13)}if(q>.85)vz+=1.8*(q-.85)/.15;}
 else {targetZ=kind==='header'?.65+q*.75:kind==='finesse'?.95+q*.72:.48+q*1.35;targetZ+=verticalError+Math.max(0,q-.83)*3+Math.max(0,distance-33)*.035;const t=flight*1.025;vz=clamp((targetZ-Math.max(R,b.z)+4.905*t*t)/Math.max(.08,t),header?-5:-1,15);if(kind==='finesse'){spin=far*(5.2+skill*4.8);}}
 // Compensate the integrated curved trajectory, not its final direction.
 let curve=spin*flight*flight*.47;let [dx,dy]=unit(s*depth,targetY-b.y-curve);
 for(let i=0;i<3;i++){flight=depth/Math.max(4,Math.abs(dx*speed));curve=spin*flight*flight*.47;[dx,dy]=unit(s*depth,targetY-b.y-curve)}
 if(kind!=='low'&&kind!=='lob'){const t=flight*1.025;vz=clamp((targetZ-Math.max(R,b.z)+4.905*t*t)/Math.max(.08,t),header?-5:-1,15)}
 return {dx,dy,speed,vz,spin,spread,alignment,pressure,foot:foot||1,targetY,targetZ,flight}
}

// A defender can beat a requested header only if also physically able to reach the same ball.
export function aerialContest(m,p,contact,b,prev){if(contact.kind!=='header')return null;const rank=(q,c)=>((q.body?.height??180)-180)*.012+(q.physical??65)*.008+(q.headingSkill??65)*.004-dist(q,c.point)*1.6;const defenders=m.players.filter(q=>q.t!==p.t&&q.n!==0&&!q.sentOff).map(q=>({q,c:directContact(q,b,prev)})).filter(a=>a.c?.kind==='header').sort((a,b)=>rank(b.q,b.c)-rank(a.q,a.c));const d=defenders[0];return d&&rank(d.q,d.c)>rank(p,contact)+.12?d:null}
