// Three normal-duration games on one browser page. Render samples during each
// match and exercise disposal before constructing the next match renderer.
export function playSeries(roster){
  const results=[];
  for(let n=0;n<3;n++){
    const old=document.querySelector('#pitch'),canvas=old.cloneNode();old.replaceWith(canvas);
    const g=new window.LegacyMatch(canvas,{home:roster.slice(0,11),away:roster.slice(11),quality:'medium',formation:'4-3-3',minutes:2},{});
    g.v440IntroDone=true;g.v440Intro=null;g.paused=false;
    let frames=0,ticks=0;
    for(;ticks<(2*g.halfSeconds+180)*60&&!g.ended;ticks++){
      if(g.onHalf){g.continueHalf();g.paused=false;g.v440IntroDone=true;g.v440Intro=null;}
      if(g.goalFlow?.phase==='replay')g.skipGoalReplay();
      if(g.restart?.team===0&&g.restart.elapsed>1)g.action('pass',.6,'');
      if(!g.restart&&!g.goalFlow&&ticks%55===0&&g.ball.owner!==null&&g.players[g.ball.owner]?.team===0){
        g.action(ticks%110?'pass':'shoot',.65,'');
      }
      g.tick(1/60);
      if(ticks%180===0){g.render();frames++;}
    }
    if(!g.ended)throw Error('Browser series did not reach full time on match '+(n+1));
    results.push({match:n+1,ticks,frames,score:g.score.slice(),heap:performance.memory?.usedJSHeapSize});
    g.stop();g.v471DisposeRenderer?.();
    if(g.r.gl&&Object.keys(g.r.meshes).length)throw Error('Renderer resources survived disposal');
  }
  return results;
}
