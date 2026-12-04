// Synthesized original audio; no samples, network or server computation.
import {STADIUMS,clamp} from './stadium.js';
export const DEFAULT_AUDIO={master:.75,crowd:.65,effects:.8,muted:false};
export function audioSettings(v={}){return {master:clamp(Number.isFinite(v.master)?v.master:DEFAULT_AUDIO.master,0,1),crowd:clamp(Number.isFinite(v.crowd)?v.crowd:DEFAULT_AUDIO.crowd,0,1),effects:clamp(Number.isFinite(v.effects)?v.effects:DEFAULT_AUDIO.effects,0,1),muted:v.muted===true}}
export function readAudio(storage){try{return audioSettings(JSON.parse(storage.getItem('legacy_audio')||'{}')||{})}catch{return {...DEFAULT_AUDIO}}}
export function audioEvents(prev,m){const out=[];if(!prev)return out;
 if(m.phase==='celebration'&&prev.phase!=='celebration')out.push('goal','net','whistle');
 if(['goalKick','corner','throw','kickoff','card','freeKick','indirect','penalty','offsideReplay'].includes(m.phase)&&prev.phase!==m.phase)out.push('whistle');
 if(m.phase==='goalKick'&&prev.phase!==m.phase&&prev.shot)out.push('miss');
 if(m.finished&&!prev.finished||m.half!==prev.half)out.push('whistle');
 if(m.phase==='play'&&m.lastShot&&m.lastShot!==prev.shot)out.push('shot');
 else if(m.phase==='play'&&prev.owner!==null&&m.ball.owner===null)out.push('kick');
 if(m.phase==='play'&&m.event==='Torwart wehrt ab'&&prev.event!==m.event)out.push('save');
 if(m.phase==='play'&&prev.owner===null&&m.ball.owner!==null&&m.players[m.ball.owner]?.n===0&&prev.shot)out.push('save');
 // Goal frame sound requires a real physics event; do not infer hits from near misses.
 if(m.event!==prev.event&&/Pfosten|Latte/.test(m.event||''))out.push('post');
 return [...new Set(out)];
}
export function audioSnapshot(m){return {phase:m.phase,owner:m.ball.owner,shot:m.lastShot,event:m.event,half:m.half,finished:m.finished}}
export function createAudio(stadium,prefs,context){
 const p=audioSettings(prefs),size=STADIUMS[stadium]?.noise||1;let ctx=context,master,crowd,fx,loop,buffer,prev=null,closed=false,level=.2,started=false;
 function start(){if(closed||p.muted||started)return;if(!ctx){const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)return;try{ctx=new C()}catch{return}}started=true;try{
  master=ctx.createGain();crowd=ctx.createGain();fx=ctx.createGain();master.gain.value=p.master;fx.gain.value=p.effects;crowd.gain.value=.12*p.crowd*size;master.connect(ctx.destination);crowd.connect(master);fx.connect(master);
  buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*3),ctx.sampleRate);const data=buffer.getChannelData(0);let n=0,seed=617;for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;n=.91*n+.09*(seed/2147483648-1);data[i]=n*.9}
  loop=ctx.createBufferSource();loop.buffer=buffer;loop.loop=true;const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=820;f.Q.value=.55;loop.connect(f);f.connect(crowd);loop.start();ctx.resume()?.catch?.(()=>{});
 }catch{dispose()}}
 function sound(name){if(!started||closed||!ctx||ctx.state!=='running')return;const now=ctx.currentTime,noise=['goal','net','miss','save','shot','kick'].includes(name);
 const cfg={goal:[2.3,.57,750],net:[.23,.23,1450],miss:[.85,.29,450],save:[.65,.32,620],shot:[.14,.42,150],kick:[.09,.24,210],whistle:[.23,.12,2450],post:[.26,.28,950]}[name];if(!cfg)return;const [duration,volume,hz]=cfg,g=ctx.createGain();g.gain.setValueAtTime(.001,now);g.gain.linearRampToValueAtTime(volume,now+.025);g.gain.exponentialRampToValueAtTime(.001,now+duration);g.connect(name==='goal'||name==='miss'||name==='save'?crowd:fx);
 let source;if(noise){source=ctx.createBufferSource();source.buffer=buffer;const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=hz;f.Q.value=name==='net'?1.5:.7;source.connect(f);f.connect(g);source.onended=()=>{source.disconnect();f.disconnect();g.disconnect()}}else{source=ctx.createOscillator();source.type=name==='post'?'triangle':'sine';source.frequency.setValueAtTime(hz,now);source.frequency.exponentialRampToValueAtTime(hz*.85,now+duration);source.connect(g);source.onended=()=>{source.disconnect();g.disconnect()}}source.start(now);source.stop(now+duration+.01)
 }
 function update(m,dt){if(closed)return;for(const name of audioEvents(prev,m))sound(name);prev=audioSnapshot(m);if(!started||closed)return;const b=m.ball,target=m.phase==='celebration'?.9:.24+Math.max(0,18-Math.min(b.x,105-b.x))/18*.3;level+=(target-level)*Math.min(1,dt*3);crowd.gain.setTargetAtTime(level*p.crowd*size,ctx.currentTime,.12)}
 function pause(v){if(started&&!closed){master.gain.setTargetAtTime(v?0:p.master,ctx.currentTime,.08);if(!v)ctx.resume()?.catch?.(()=>{})}}
 function dispose(){if(closed)return;closed=true;try{loop?.stop();loop?.disconnect();master?.disconnect();crowd?.disconnect();fx?.disconnect();ctx?.close()?.catch?.(()=>{})}catch{}}
 return {start,update,pause,dispose,sound};
}
