// Server-side observation only: no changes to simulation, randomness or input.
export function observeMatch(game,opts){
 const sides=[0,1].map(side=>({starters:((side===0?opts.home:opts.away)||[]).map(p=>identity(p)),goals:[],assists:[],tackles:[],saves:0}));
 let lastPass=null,serial=0;const keeperCounts=[0,0];const id=()=>++serial,actor=i=>{const p=game.players[i];return p?identity(p.info):null;};
 function identity(p){return {id:p.id,nation:p.nation,club:p.club,pos:p.pos};}
 const origReceive=game.receiveBall;
 game.receiveBall=function(index){const b=this.ball,from=b.from,team=b.passFromTeam,oldOwner=b.owner,p=this.players[index];const passer=actor(from),recipient=actor(index);const r=origReceive.call(this,index);
 if(this.ball.owner===index&&p){if(team===p.team&&from!==index&&passer&&recipient&&this.players[from]?.team===p.team)lastPass={team,passer,recipient:recipient.id};else if(oldOwner!==index)lastPass=null;}
 return r;};
 const oldKeepers=game.resolveKeepers;if(typeof oldKeepers==='function')game.resolveKeepers=function(...args){const before=[...(this.saves||[0,0])],r=oldKeepers.apply(this,args);for(let i=0;i<2;i++){const diff=(this.saves?.[i]||0)-before[i];if(diff>0){lastPass=null;if(!this.__v46PenaltyShootout)keeperCounts[i]+=diff;}}return r;};
 const oldTick=game.tick;if(typeof oldTick==='function')game.tick=function(...args){const r=oldTick.apply(this,args);if(lastPass&&this.ball?.owner!==null&&this.players?.[this.ball.owner]?.team!==lastPass.team)lastPass=null;return r;};
 const cb=game.callbacks||(game.callbacks={}),oldGoal=cb.onGoal,oldTackle=cb.onTackle,oldRestart=cb.onRestart;
 cb.onGoal=function(team,score,scorer,...args){const p=game.players[scorer],a=actor(scorer),shot=game.lastShotData;if(!game.__v46PenaltyShootout&&p?.team===team&&a){const g={id:id(),actor:a,variant:shot?.team===team&&shot.player===scorer?shot.variant:null};sides[team].goals.push(g);if(lastPass?.team===team&&lastPass.recipient===a.id&&lastPass.passer.id!==a.id)sides[team].assists.push({id:id(),actor:lastPass.passer,goal:g.id});}lastPass=null;return oldGoal?.(team,score,scorer,...args);};
 cb.onTackle=function(team,kind,...args){const i=game.lastTouchPlayer,a=actor(i);if(!game.__v46PenaltyShootout&&kind==='ball'&&a&&game.players[i]?.team===team){sides[team].tackles.push({id:id(),actor:a});lastPass=null;}return oldTackle?.(team,kind,...args);};
 cb.onRestart=function(...args){lastPass=null;return oldRestart?.(...args);};
 return {snapshot(){return sides.map((s,i)=>({...s,saves:keeperCounts[i]}));}};
}
