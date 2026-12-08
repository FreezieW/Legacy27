// Fixed 22-player camera for comparing animation cost on the same Chromium backend.
export async function measureSquads(){
  const g=window.__testGraphics,r=g.r;
  const players=g.players.map((p,i)=>({...p,x:(i%6-2.5)*1.6,z:(Math.floor(i/6)-1.5)*1.5,face:.15,vx:.2,vz:3}));
  const intervals=[],work=[],start=performance.now();let prev=start;
  for(let f=0;f<80;f++){
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const t=performance.now();r.begin({x:0,y:7,z:13},{x:0,y:.8,z:0});
    for(let i=0;i<players.length;i++){
      const p=players[i];p.z+=.012;p.anim+=.13;
      g.renderPlayer(p,i);
    }
    r.flush?.();r.gl?.finish();
    if(f>=12){intervals.push(t-prev);work.push(performance.now()-t);}
    prev=t;
  }
  const q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)*p)];
  return {players:players.length,frames:intervals.length,fps:1000*intervals.length/intervals.reduce((x,y)=>x+y,0),frameP95:q(intervals,.95),drawP95:q(work,.95)};
}
