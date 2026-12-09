// Runtime-only matchmaking and presence. Account IDs originate from authenticated sessions.
const MODES=new Set(['rivals','playoffs','finals','friendly']);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function validateInput(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid input');
  if(value.type==='controls'){
    if(!Number.isFinite(value.x)||!Number.isFinite(value.z)||!Number.isInteger(value.keys)||value.keys<0||value.keys>15||typeof value.sprint!=='boolean'||typeof value.second!=='boolean'||!Number.isFinite(value.charge))throw Error('Invalid original controls');
    const x=clamp(value.x,-1.7,1.7),z=clamp(value.z,-1.7,1.7),n=Math.max(1,Math.hypot(x,z)/1.7);
    let extra={};if(value.secondary!==undefined){const q=value.secondary;if(!q||typeof q.active!=='boolean'||!Number.isFinite(q.x)||!Number.isFinite(q.z))throw Error('Invalid secondary controls');const a=clamp(q.x,-1,1),b=clamp(q.z,-1,1),m=Math.max(1,Math.hypot(a,b));extra={secondary:{x:a/m,z:b/m,active:q.active}};}return {type:'controls',x:x/n,z:z/n,keys:value.keys,sprint:value.sprint,second:value.second,charge:clamp(value.charge,0,1),...extra};
  }
  if(value.type==='move'){
    if(!Number.isFinite(value.x)||!Number.isFinite(value.z)||typeof value.sprint!=='boolean')throw Error('Invalid move');
    const x=clamp(value.x,-1,1),z=clamp(value.z,-1,1),n=Math.max(1,Math.hypot(x,z));
    return {type:'move',x:x/n,z:z/n,sprint:value.sprint,second:value.second===true};
  }
  if(value.type==='action'){
    if(!['pass','through','shoot','switch','tackle','slide','skill','second','sprint'].includes(value.action)||!Number.isFinite(value.power)||!['','up','down','left','right'].includes(value.swipe??''))throw Error('Invalid action');
    return {type:'action',action:value.action,power:clamp(value.power,0,1),swipe:value.swipe??''};
  }
  throw Error('Unsupported input');
}
export class MatchRegistry{
  constructor(config,clock=()=>Date.now()){
    this.config=config;this.clock=clock;this.queue=new Map();this.presence=new Map();this.activity=new Map();this.matches=new Map();this.byAccount=new Map();
  }
  heartbeat(id){this.presence.set(id,this.clock());}
  status(id){
    const matchId=this.byAccount.get(id),m=this.matches.get(matchId);
    if(m){const side=m.users.indexOf(id);return {status:'playing',mode:m.mode,score:[m.score[side],m.score[1-side]],minute:m.minute};}
    const last=this.presence.get(id),local=this.activity.get(id);
    if(last!==undefined&&this.clock()-last<=this.config.presenceTimeoutMs&&local)return {status:'playing',...local};
    return {status:last!==undefined&&this.clock()-last<=this.config.presenceTimeoutMs?'online':'offline'};
  }
  setActivity(id,value){if(value===null){this.activity.delete(id);return;}if(!value||!['squad','draft','training','offlineFriendly'].includes(value.mode)||!Array.isArray(value.score)||value.score.length!==2||value.score.some(n=>!Number.isSafeInteger(n)||n<0||n>1000)||!Number.isFinite(value.minute)||value.minute<0||value.minute>90)throw Error('Invalid local activity');this.activity.set(id,{mode:value.mode,score:[...value.score],minute:value.minute});}
  enqueue(id,mode,division){
    if(!MODES.has(mode)||mode==='friendly'||!Number.isInteger(division)||division<0||division>10)throw Error('Invalid queue');
    if(this.byAccount.has(id)||this.activity.has(id))throw Error('Already playing');
    if(this.queue.size>=this.config.maxQueued&&!this.queue.has(id))throw Error('Queue full');
    this.heartbeat(id);this.queue.set(id,{id,mode,division,since:this.clock()});
  }
  cancel(id){return this.queue.delete(id);}
  sweep(){
    const now=this.clock();for(const [id,q] of this.queue)if(now-q.since>=this.config.queueTimeoutMs||this.status(id).status!=='online')this.queue.delete(id);
    for(const [id,t] of this.presence)if(now-t>this.config.presenceTimeoutMs&&!this.byAccount.has(id)){this.presence.delete(id);this.activity.delete(id);}
  }
  nextPair(){
    this.sweep();if(this.matches.size>=this.config.maxMatches)return null;
    const all=[...this.queue.values()].sort((a,b)=>a.since-b.since);
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
      const a=all[i],b=all[j];if(a.mode!==b.mode||a.id===b.id)continue;
      const tolerance=Math.min(10,1+Math.floor((this.clock()-Math.min(a.since,b.since))/15000));
      if(a.mode==='rivals'&&Math.abs(a.division-b.division)>tolerance)continue;
      return {users:[a.id,b.id],mode:a.mode};
    }
    return null;
  }
  begin(id,users,mode){
    if(!MODES.has(mode)||users.length!==2||users[0]===users[1]||users.some(u=>this.byAccount.has(u))||this.matches.has(id)||this.matches.size>=this.config.maxMatches)throw Error('Invalid match');
    const match={id,users:[...users],mode,score:[0,0],minute:0,disconnected:new Map()};
    for(const u of users){this.cancel(u);this.byAccount.set(u,id);}
    this.matches.set(id,match);return match;
  }
  update(id,score,minute){
    const m=this.matches.get(id);if(!m)return false;
    if(!Array.isArray(score)||score.length!==2||score.some(n=>!Number.isSafeInteger(n)||n<0)||!Number.isFinite(minute)||minute<0||minute>120)throw Error('Invalid authoritative snapshot');
    m.score=[...score];m.minute=minute;return true;
  }
  disconnect(user){
    this.cancel(user);this.presence.delete(user);this.activity.delete(user);
    const m=this.matches.get(this.byAccount.get(user));if(m&&!m.disconnected.has(user))m.disconnected.set(user,this.clock());
  }
  reconnect(user){this.heartbeat(user);const m=this.matches.get(this.byAccount.get(user));if(m)m.disconnected.delete(user);return m?.id??null;}
  expired(){
    const now=this.clock(),out=[];
    for(const m of this.matches.values())if(m.disconnected.size&&[...m.disconnected.values()].some(t=>now-t>=this.config.disconnectGraceMs)){
      out.push({id:m.id,forfeit:m.disconnected.size===2?null:[...m.disconnected.keys()][0]});
    }
    return out;
  }
  finish(id){
    const m=this.matches.get(id);if(!m)return false;
    for(const u of m.users)this.byAccount.delete(u);this.matches.delete(id);return true;
  }
}
