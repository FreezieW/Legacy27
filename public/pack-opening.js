import {el,add,button,card} from './menu-components.js';
export function revealStyle(c){
 const kind=c.variant==='icon'?'icon':c.variant==='totw'?'totw':c.tier==='bronze'?'bronze':c.tier==='silver'?'silver':c.rating>=90?'extended':c.rating>=86?'walkout':c.rating>=83?'boards':'gold',walkout=kind==='icon'||kind==='extended'||kind==='walkout'||kind==='totw'&&c.rating>=86,boards=walkout||kind==='boards'||kind==='totw';
 const legendary=kind==='icon'&&c.rating>=92,color={bronze:0xc08651,silver:0xc4d8ec,gold:0xe6b84a,boards:0xf8ce61,walkout:0xffd77b,extended:0xffe6a3,totw:0xe5b94c,icon:0xfff0cc}[kind];
 return {kind,color,walkout,boards,legendary,reveal:boards?5.3:3.1,duration:legendary?10:kind==='extended'?9:walkout?8:boards?6.6:4.7}
}
const nationFlags={ESP:'🇪🇸',BRA:'🇧🇷',GER:'🇩🇪',ITA:'🇮🇹',SRB:'🇷🇸',NGA:'🇳🇬',FRA:'🇫🇷',POR:'🇵🇹',DEN:'🇩🇰',JPN:'🇯🇵'};
function insignia(kind,c){const badge=el('div','pack-insignia '+kind);if(kind==='nation')badge.textContent=nationFlags[c.nation]||c.nation;else if(kind==='club')badge.textContent=c.variant==='icon'?'★':c.club.split(/\s+/).slice(0,3).map(w=>w[0]).join('');return badge}
export function packSound(prefs={}){
 let ctx=null;const C=window.AudioContext||window.webkitAudioContext;if(!prefs.muted&&C)try{ctx=new C();void ctx.resume().catch(()=>{})}catch{}
 const volume=(prefs.master??.75)*(prefs.effects??.8);
 return {play(phase){if(!ctx||ctx.state==='closed'||volume<=0)return;try{const now=ctx.currentTime,notes=phase==='reveal'?[196,294,392,587]:phase==='fireworks'?[82,123,246]:phase==='doors'?[65,98]:phase==='start'?[110,165]:[220,330];notes.forEach((f,i)=>{const o=ctx.createOscillator(),g=ctx.createGain(),t=now+i*.09;o.type=phase==='fireworks'?'triangle':'sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*1.1,t+.22);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(Math.max(.001,volume*.09),t+.045);g.gain.exponentialRampToValueAtTime(.001,t+.42);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.44);o.onended=()=>{o.disconnect();g.disconnect()}})}catch{}},close(){if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{})}}
}
export function openingOverlay(opening,{quality='high',sound,onEnd}){
 const best=opening.best,style=revealStyle(best),overlay=el('div','pack-cinema '+style.kind),canvas=el('canvas','pack-canvas'),stage=el('div','pack-fallback'),caption=el('div','pack-reveal-caption','LEGACY 27'),final=el('div','pack-reveal-card'),skip=button('ÜBERSPRINGEN »',()=>finish(true),'pack-skip'),title=el('div','pack-cinema-brand','LEGACY 27 / PACK OPENING');final.hidden=true;
 stage.append(el('div','pack-portal'),el('div','pack-door left'),el('div','pack-door right'));overlay.append(stage,canvas,title,caption,final,skip);document.body.append(overlay);
 let done=false,frame=0,scene=null,phase='',start=performance.now();const set=(key,label)=>{if(phase!==key){phase=key;caption.replaceChildren();if(key==='nation'||key==='club')caption.append(insignia(key,best));caption.append(el('span','',label));sound?.play(key)}};
 function finish(notify){if(done)return;done=true;cancelAnimationFrame(frame);scene?.dispose();sound?.close();overlay.remove();if(notify)onEnd()}
 sound?.play('start');
 void import('./pack-cinematic.js').then(m=>{if(done)return;try{scene=m.tunnel(canvas,best,quality,style);overlay.classList.add('webgl')}catch{canvas.hidden=true}}).catch(()=>{canvas.hidden=true});
 function tick(now){if(done)return;const t=(now-start)/1000;if(t>=style.duration){finish(true);return}if(scene)try{scene.draw(t)}catch{scene.dispose();scene=null;overlay.classList.remove('webgl');canvas.hidden=true}
 overlay.classList.toggle('opened',t>=2);
 if(t<1.6)set('start','LEGACY 27');else if(t<2.8)set('doors','');else if(style.boards&&t<3.65)set('nation',best.nation);else if(style.boards&&t<4.4)set('position',best.position);else if(style.boards&&t<style.reveal)set('club',best.variant==='icon'?'LEGACY ICONS':best.club);else{set('reveal',style.legendary?'LEGENDARY ICON':style.kind==='totw'?'TEAM OF THE WEEK':style.kind==='icon'?'ICON':style.walkout?'WALKOUT':'PACK REVEAL');if(final.hidden){final.hidden=false;final.append(card(best));if(style.walkout)sound?.play('fireworks')}}
 frame=requestAnimationFrame(tick)}
 frame=requestAnimationFrame(tick);return ()=>finish(false)
}
