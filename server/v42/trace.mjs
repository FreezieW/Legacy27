// Shared deterministic input trace protocol. No changes to physics or gameplay rules.
const actions=new Set(['pass','through','shoot','switch','second','slide','tackle','skill','sprint']);
const swipes=new Set(['','up','down','left','right']);
const keys=[['ArrowLeft','KeyA'],['ArrowRight','KeyD'],['ArrowUp','KeyW'],['ArrowDown','KeyS'],['ShiftLeft','ShiftRight']];
export const MAX_TICKS=120000,MAX_EVENTS=45000;
export function seededRandom(seed){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Invalid match seed');
 let x=seed>>>0;
 return ()=>{x=(x+0x6d2b79f5)>>>0;let t=x;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
export function controlsOf(game){
 const bit=keys.reduce((n,group,i)=>n|(group.some(k=>game.keys?.[k])?1<<i:0),0);
 const base=[Number(game.stick?.x)||0,Number(game.stick?.z)||0,bit,!!game.sprint,!!game.secondDefender,Number(game.shotCharging)||0,Number.isFinite(game.shotAimZ)?game.shotAimZ:null];if(game.v47Enabled)base.push(Number(game.v47Stick?.x)||0,Number(game.v47Stick?.z)||0,!!game.v47Stick?.active);return base;
}
const num=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
export function applyControls(g,c){
 if(!Array.isArray(c)||!(c.length===7||g.v47Enabled&&c.length===10)||!num(c[0],-1.71,1.71)||!num(c[1],-1.71,1.71)||!Number.isInteger(c[2])||c[2]<0||c[2]>31||typeof c[3]!=='boolean'||typeof c[4]!=='boolean'||!num(c[5],0,1)||!(c[6]===null||num(c[6],-1.71,1.71)))throw Error('Invalid trace controls');
 g.stick={x:c[0],z:c[1]};g.keys=Object.fromEntries(keys.map((k,i)=>[k[0],!!(c[2]&(1<<i))]));g.sprint=c[3];g.secondDefender=c[4];g.shotCharging=c[5];g.shotAimZ=c[6];if(g.v47Enabled){if(c.length===10&&(!num(c[7],-1,1)||!num(c[8],-1,1)||typeof c[9]!=='boolean'||Math.hypot(c[7],c[8])>1.001))throw Error('Invalid secondary trace controls');g.v47Stick={x:c[7]||0,z:c[8]||0,active:!!c[9]};}
}
export function resetControls(g){applyControls(g,[0,0,0,false,false,0,null]);}
export function assertAction(a,p,s){if(!actions.has(a)||!num(p,0,1)||!swipes.has(s))throw Error('Invalid trace action');}
export function attachTraceRecorder(game){
 const events=[];let ticks=0,inside=0,broken=false,sealed=0;
 const push=e=>{if(events.length>=MAX_EVENTS){broken=true;return;}events.push(e);};
 const tick=game.tick.bind(game),action=game.action.bind(game),half=game.continueHalf.bind(game),skip=game.skipGoalReplay.bind(game);
 game.tick=dt=>{
  if(game.ended)return tick(dt);
  if(Math.abs(dt-1/60)>1e-10||++ticks>MAX_TICKS)broken=true;
  const c=controlsOf(game),last=events.at(-1);
  if(events.length>sealed&&last?.[0]==='t'&&JSON.stringify(last[2])===JSON.stringify(c))last[1]++;else push(['t',1,c]);
  inside++;try{return tick(dt);}finally{inside--;}
 };
 game.action=(a,p=.5,s='')=>{
  if(!inside&&!game.paused&&!game.ended)push(['a',a,p,s,controlsOf(game)]);
  inside++;try{return action(a,p,s);}finally{inside--;}
 };
 game.continueHalf=()=>{if(!inside&&game.onHalf&&!game.ended)push(['h']);return half();};
 game.skipGoalReplay=()=>{if(!inside&&game.goalFlow?.phase==='replay')push(['r']);return skip();};
 return {checkpoint:(offset=0)=>{if(broken||!Number.isInteger(offset)||offset<0||offset>events.length)return null;sealed=events.length;return {offset,events:structuredClone(events.slice(offset)),ticks};},substitution:(slot,id)=>push(['s',slot,id]),finish:()=>{if(broken||!game.ended)throw Error('Incomplete or oversized match trace');return {events:structuredClone(events),ticks};}};
}
