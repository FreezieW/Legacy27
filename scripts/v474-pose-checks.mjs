// Runs in Chromium with the same renderer and match instance used for the snapshots.
export function checkPlayerPoses(){
  const g=window.__testGraphics,r=g.r;
  const labels=[], original=r.draw;
  let draws=0;
  r.draw=function(name,x,y,z,w,h,d,...rest){
    if(![x,y,z,w,h,d].every(Number.isFinite))throw Error('Non-finite player transform: '+name);
    draws++;return original.call(this,name,x,y,z,w,h,d,...rest);
  };
  const phases=[.01,.26,.51,.76,.99];
  const check=(name,index,setup)=>{
    const p={...g.players[index],info:{...g.players[index].info}};
    g.restart=null;g.celebrationTimer=0;g.ended=false;
    for(const t of phases){
      setup(p,t);const snapshot=JSON.stringify([p,g.ball]),start=draws;
      r.begin({x:p.x+.5,y:1.04,z:p.z-2.85},{x:p.x,y:.92,z:p.z});
      g.renderPlayer(p,index);r.flush?.();
      if((!r.gl&&draws-start<10)||snapshot!==JSON.stringify([p,g.ball]))throw Error(name+' renderer contract');
    }
    labels.push(name);
  };
  try{
    for(const [name,vx,vz] of [['idle',0,0],['walk',0,1.3],['run',0,5],['sprint',0,9],['retreat',0,-4],['shuffle',4,0]]){
      check(name,9,(p,t)=>{p.x+=vx*.015;p.z+=vz*.015;p.vx=vx;p.vz=vz;p.face=t*Math.PI;});
    }
    for(const kind of ['step-over','body-feint','drag-back','roulette','heel-to-heel','ball-roll'])check(kind,9,(p,t)=>{p.skill={kind,time:t,duration:1,dir:-1};});
    for(const kind of ['header','volley','bicycle','lowDriven'])check(kind,9,(p,t)=>{p.v41Pose={kind,elapsed:t,duration:1};});
    for(const kind of ['normal','power','finesse','lowDriven','lob','pass','through','cross'])check('release '+kind,9,(p,t)=>{
      g.ball.owner=t<.26?9:null;g.ball.from=9;g.ball.vy=kind==='cross'?4:0;
      g.ball.shotPhysics=['pass','through','cross'].includes(kind)?null:{variant:kind};g.ball.passTravel={through:kind==='through'};
    });
    check('slide',9,(p,t)=>{p.slide={elapsed:t,duration:1,dx:1,dz:0};});
    check('standing tackle',9,(p,t)=>{p.standTackle={elapsed:t,duration:1};});
    check('stumble',9,(p,t)=>{p.stumbleTimer=.55*(1-t);});
    for(const height of ['low','high'])for(const dir of [-1,1])check('save '+height+' '+dir,0,(p,t)=>{p.diveTimer=1-t;p.diveTotal=1;p.diveDirection=dir;p.diveHeight=height;p.face=Math.PI/2;});
    check('keeper jump and catch',0,(p,t)=>{p.v465JumpY=Math.sin(t*Math.PI)*.65;g.ball.owner=t>.5?0:null;});
    for(const kind of ['throwin','freekick','penalty','goalkick','kickoff','corner'])check(kind,9,(p,t)=>{g.restart=t<.76?{type:kind,index:9}:null;g.ball.owner=null;g.ball.from=9;g.shotCharging=t;});
    for(const style of [0,1,2])check('celebration '+style,9,(p,t)=>{g.celebrationTimer=3-t*3;g.goalStyle=style;g.lastGoalTeam=p.team;g.lastGoalScorer=9;});
    for(const name of ['winner','loser','caution','dismissal'])check(name,9,(p,t)=>{g.ended=name==='winner'||name==='loser';g.score=name==='winner'?[1,0]:[0,1];p.card=name==='caution'?'yellow':name==='dismissal'?'red':null;});
  }finally{r.draw=original;}
  return labels;
}
