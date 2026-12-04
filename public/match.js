import {Match} from './engine.js';
import {render} from './renderer.js';
import {controls,InputState} from './controls.js';
const keys={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',KeyJ:'pass',KeyK:'through',KeyL:'shoot',ShiftLeft:'sprint',ShiftRight:'sprint',Space:'tackle',KeyQ:'switch',KeyE:'slide',Digit1:'lob',Digit2:'power',Digit3:'low',Digit4:'finesse',Digit5:'cross',Digit6:'highThrough'};
export function mountMatch(root,cards,quality,exit){
 root.innerHTML='<div class="match-shell v2-match"><div class="match-hud"><strong id="score">LEG 0 : 0 CPU</strong><span id="clock">0′</span><button id="exit">Beenden</button></div><div class="v2-arena"><canvas aria-label="Fußballspielfeld"></canvas><div class="v2-controls"><div class="v2-stick" aria-label="Bewegungsstick"><span class="v2-knob"></span></div><button class="v2-action v2-shoot" data-role="shoot"></button><button class="v2-action v2-through" data-role="through"></button><button class="v2-action v2-pass" data-role="pass"></button><button class="v2-action v2-sprint" data-role="sprint"></button></div></div><div class="v2-bottom"><span id="matchEvent" role="status"></span><small>WASD / Pfeile · J Pass · K Steil · L Schuss · Shift Sprint · Space Tackle · Q Wechsel · E Grätsche · 1–6 Varianten</small></div></div>';
 const shell=root.querySelector('.v2-match'),canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d',{alpha:false}),m=new Match(cards),state=new InputState(),held=new Set(),keyActions=[];
 const stick=root.querySelector('.v2-stick'),knob=root.querySelector('.v2-knob'),buttons=[...root.querySelectorAll('.v2-action')],score=root.querySelector('#score'),clock=root.querySelector('#clock'),event=root.querySelector('#matchEvent'),end=root.querySelector('#exit');
 let frame=0,last=null,acc=0,stopped=false,mode='';
 document.body.classList.add('v2-playing');
 const listeners=[];const on=(el,type,fn,opts)=>{el.addEventListener(type,fn,opts);listeners.push(()=>el.removeEventListener(type,fn,opts))};
 function resize(){const r=canvas.getBoundingClientRect(),d=quality==='low'?1:Math.min(devicePixelRatio||1,1.6);canvas.width=Math.max(320,Math.round(r.width*d));canvas.height=Math.round(canvas.width*9/16)}
 function sync(){const next=m.controlsMode();if(next===mode)return;mode=next;for(const btn of buttons){const c=controls[mode][btn.dataset.role];btn.replaceChildren();const text=document.createElement('span');text.className='v2-label';text.textContent=c.label;btn.append(text);btn.setAttribute('aria-label',c.label);for(const d of c.dirs){const a=document.createElement('span');a.className='v2-arrow '+d;btn.append(a)}btn.dataset.dir='';btn.classList.toggle('held',btn.dataset.role==='sprint'&&state.sprints.size>0)}}
 function paintStick(){const r=stick.clientWidth*.3;knob.style.transform='translate('+state.move[0]*r+'px,'+state.move[1]*r+'px)'}
 function moveStick(e){const r=stick.getBoundingClientRect();state.moveStick(e.pointerId,e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2,r.width*.34);paintStick()}
 on(stick,'pointerdown',e=>{e.preventDefault();if(!state.startStick(e.pointerId))return;stick.setPointerCapture(e.pointerId);moveStick(e)});
 on(stick,'pointermove',e=>{if(state.stick===e.pointerId)moveStick(e)});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])on(stick,ev,e=>{state.endStick(e.pointerId);paintStick()});
 for(const btn of buttons){
  on(btn,'pointerdown',e=>{e.preventDefault();if(!state.begin(e.pointerId,btn.dataset.role,mode,e.clientX,e.clientY,Math.max(14,btn.clientWidth*.23)))return;btn.setPointerCapture(e.pointerId);btn.classList.add('held')});
  on(btn,'pointermove',e=>{const g=state.update(e.pointerId,e.clientX,e.clientY);if(g&&g.mode===mode)btn.dataset.dir=g.dir==='tap'?'':g.dir});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])on(btn,ev,e=>{if(ev==='pointerup')state.update(e.pointerId,e.clientX,e.clientY);const g=state.end(e.pointerId,m.controlsMode(),ev!=='pointerup');if(g){btn.classList.remove('held');btn.dataset.dir=''}});
  on(btn,'click',e=>{if(e.detail===0&&btn.dataset.role!=='sprint'){const id=-1;if(state.begin(id,btn.dataset.role,mode,0,0,20))state.end(id,mode)}});
 }
 on(window,'keydown',e=>{const k=keys[e.code];if(!k)return;e.preventDefault();held.add(k);if(!e.repeat&&!['up','down','left','right','sprint'].includes(k))keyActions.push(k)});
 on(window,'keyup',e=>held.delete(keys[e.code]));
 function clear(){held.clear();keyActions.length=0;state.clear();paintStick();for(const b of buttons){b.classList.remove('held');b.dataset.dir=''}}
 on(window,'blur',clear);on(document,'visibilitychange',()=>{if(document.hidden)clear()});on(window,'resize',resize);
 on(shell,'contextmenu',e=>e.preventDefault());on(shell,'gesturestart',e=>e.preventDefault(),{passive:false});on(shell,'touchmove',e=>e.preventDefault(),{passive:false});
 function input(){const x=state.move[0]+Number(held.has('right'))-Number(held.has('left')),y=state.move[1]+Number(held.has('down'))-Number(held.has('up')),len=Math.max(1,Math.hypot(x,y));return {moveX:x/len,moveY:y/len,sprint:held.has('sprint')||state.sprints.size>0,action:state.next(m.controlsMode())||keyActions.shift()||null}}
 function loop(t){if(stopped)return;if(last===null)last=t;acc+=Math.min(.1,(t-last)/1000);last=t;while(acc>=1/60){m.step(1/60,input());acc-=1/60}sync();render(ctx,m,quality);score.textContent='LEG '+m.score.join(' : ')+' CPU';clock.textContent=m.minutes+'′ | H'+m.half;event.textContent=m.event;if(!m.finished)frame=requestAnimationFrame(loop);else{clear();end.textContent='Zurück zum Menü'}}
 function cleanup(){if(stopped)return;stopped=true;cancelAnimationFrame(frame);clear();listeners.forEach(f=>f());document.body.classList.remove('v2-playing')}
 end.onclick=()=>{cleanup();exit()};resize();sync();frame=requestAnimationFrame(loop);return cleanup;
}