import {Match} from './engine.js';
import {screenInput} from './camera.js';
import {controls,InputState} from './controls.js';
const keys={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',KeyJ:'pass',KeyK:'through',KeyL:'shoot',ShiftLeft:'sprint',ShiftRight:'sprint',Space:'tackle',KeyQ:'switch',KeyE:'slide',Digit1:'lob',Digit2:'power',Digit3:'low',Digit4:'finesse',Digit5:'cross',Digit6:'highThrough'};
export async function mountMatch(root,cards,quality,exit,cameraMode='standard'){
 root.innerHTML='<div class="match-shell v2-match"><div class="match-hud"><strong id="score">LEG 0 : 0 CPU</strong><span id="clock">0′</span><button id="pause" aria-label="Pause">Ⅱ</button></div><div class="v2-arena"><canvas class="v3-field" aria-label="Dreidimensionales Fußballspielfeld"></canvas><canvas class="v3-radar" aria-label="Minimap"></canvas><span class="v3-player-name"></span><div class="v3-pause" hidden><div><h2>Pause</h2><button id="resume" class="primary">Fortsetzen</button><button id="exit">Match beenden</button></div></div><div class="v2-controls"><div class="v2-stick" aria-label="Bewegungsstick"><span class="v2-knob"></span></div><button class="v2-action v2-shoot" data-role="shoot"></button><button class="v2-action v2-through" data-role="through"></button><button class="v2-action v2-pass" data-role="pass"></button><button class="v2-action v2-sprint" data-role="sprint"></button></div></div><div class="v2-bottom"><span id="matchEvent" role="status"></span><small>WASD / Pfeile · J Pass · K Steil · L Schuss · Shift Sprint · Space Tackle · Q Wechsel · E Grätsche · 1–6 Varianten</small></div></div>';
 const shell=root.querySelector('.v2-match'),canvas=root.querySelector('.v3-field'),m=new Match(cards),state=new InputState(),held=new Set(),keyActions=[];
 const stick=root.querySelector('.v2-stick'),knob=root.querySelector('.v2-knob'),buttons=[...root.querySelectorAll('.v2-action')],score=root.querySelector('#score'),clock=root.querySelector('#clock'),event=root.querySelector('#matchEvent'),end=root.querySelector('#exit'),pause=root.querySelector('#pause'),pausePanel=root.querySelector('.v3-pause');
 let visual;try{const {createRenderer}=await import('./renderer.js');visual=createRenderer(canvas,root.querySelector('.v3-radar'),root.querySelector('.v3-player-name'),cards,quality,cameraMode)}catch(e){if(!shell.isConnected)return ()=>{};root.replaceChildren();const message=document.createElement('p');message.textContent='3D-Engine konnte nicht gestartet werden: '+e.message;const back=document.createElement('button');back.textContent='Zurück zum Menü';back.onclick=exit;root.append(message,back);return ()=>{}}
 if(!shell.isConnected){visual.dispose();return ()=>{}}
 let frame=0,last=null,acc=0,stopped=false,mode='',paused=false;
 document.body.classList.add('v2-playing');
 const listeners=[];const on=(el,type,fn,opts)=>{el.addEventListener(type,fn,opts);listeners.push(()=>el.removeEventListener(type,fn,opts))};
 function resize(){visual.resize()}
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
 on(window,'keydown',e=>{if(e.code==='Escape'){e.preventDefault();setPause(!paused);return}const k=keys[e.code];if(!k||paused)return;e.preventDefault();held.add(k);if(!e.repeat&&!['up','down','left','right','sprint'].includes(k))keyActions.push(k)});
 on(window,'keyup',e=>held.delete(keys[e.code]));
 function clear(){held.clear();keyActions.length=0;state.clear();paintStick();for(const b of buttons){b.classList.remove('held');b.dataset.dir=''}}
 on(window,'blur',clear);on(document,'visibilitychange',()=>{if(document.hidden)clear()});on(window,'resize',resize);
 on(shell,'contextmenu',e=>e.preventDefault());on(shell,'gesturestart',e=>e.preventDefault(),{passive:false});on(shell,'touchmove',e=>e.preventDefault(),{passive:false});
 function setPause(value){if(m.finished)return;paused=value;pausePanel.hidden=!value;clear();acc=0;last=null;pause.textContent=value?'▶':'Ⅱ'}
 pause.onclick=()=>setPause(!paused);root.querySelector('#resume').onclick=()=>setPause(false);on(canvas,'legacy-render-error',e=>{setPause(true);event.textContent=e.detail;root.querySelector('#resume').disabled=true});
 function input(){const x=state.move[0]+Number(held.has('right'))-Number(held.has('left')),y=state.move[1]+Number(held.has('down'))-Number(held.has('up')),len=Math.max(1,Math.hypot(x,y));return {...screenInput(x/len,y/len,m.half),sprint:held.has('sprint')||state.sprints.size>0,action:state.next(m.controlsMode())||keyActions.shift()||null}}
 function loop(t){if(stopped)return;if(last===null)last=t;const dt=Math.min(.1,(t-last)/1000);last=t;if(!paused){acc+=dt;while(acc>=1/60){m.step(1/60,input());acc-=1/60}sync();visual.draw(m,dt,t);score.textContent='LEG '+m.score.join(' : ')+' CPU';clock.textContent=m.minutes+'′ | H'+m.half;event.textContent=m.event}if(m.finished){clear();paused=true;pausePanel.hidden=false;pausePanel.querySelector('h2').textContent='Abpfiff';root.querySelector('#resume').hidden=true;end.textContent='Zurück zum Menü'}else frame=requestAnimationFrame(loop)}
 function cleanup(){if(stopped)return;stopped=true;cancelAnimationFrame(frame);clear();listeners.forEach(f=>f());visual.dispose();document.body.classList.remove('v2-playing')}
 end.onclick=()=>{cleanup();exit()};resize();sync();frame=requestAnimationFrame(loop);return cleanup;
}