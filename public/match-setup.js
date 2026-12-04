export const tacticalRole=position=>({GK:'GK',LB:'FB',RB:'FB',CB:'CB',CDM:'DM',CM:'CM',CAM:'AM',LM:'WG',RM:'WG',LW:'WG',RW:'WG',CF:'ST',ST:'ST'})[position];
import {FORMATIONS} from './modes.js';import {bodyProfile,newMotion} from './animation.js';import {intelligence} from './tactics.js';
// Pre-kickoff setup only: the V9 simulation and control code remain unchanged.
export function configureMatch(m,cards,options={}){
 const opp=options.opponent,formations=[options.formation,opp?.formation];
 for(const p of m.players){const f=FORMATIONS[formations[p.t]];if(f){const [x,y]=f.xy[p.n];p.tacticalRole=tacticalRole(f.positions[p.n]);if(f.positions[p.n]==='CM'&&p.n===5)p.tacticalRole='DM';p.homeX=p.t?105-x:x;p.homeY=p.t?68-y:y;p.x=p.homeX;p.y=p.homeY}
  if(p.t===1&&opp?.cards?.[p.n]){const c=opp.cards[p.n];p.pace=c.stats.PAC;p.shot=c.stats.SHO;p.pass=c.stats.PAS;p.def=c.stats.DEF;p.dribble=c.stats.DRI??65;p.physical=c.stats.PHY??65;p.gk=c.stats.GK??c.stats.DEF;p.body=bodyProfile(c,p.id);p.brain=intelligence(p,c)}
  p.anim=newMotion(p);
 }
 m.players[9].x=51.5;m.players[9].y=34;m.ball.x=52.5;m.ball.y=34;m.replayBuffer.clear();
 return m;
}
