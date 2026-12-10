import {OFFERS} from '/v486/catalog.mjs';
import {KITS,celebrations,slots,situations,defaults,validateConfig,contrasts,makeSelection,choose,selectionPacket} from './rules.mjs';
(function clientMain(){
 const host=window.LegacyV42Host;
 const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const clone=x=>JSON.parse(JSON.stringify(x));
 const labels={home:'HEIMTRIKOT',away:'AUSWÄRTSTRIKOT',third:'AUSWEICHTRIKOT'};
 const modeLabels={rivals:'DIVISION RIVALS',playoffs:'CHAMPIONS PLAY-OFFS',finals:'CHAMPIONS FINALS',friendly:'FREUNDSCHAFTSSPIEL',squad:'SQUAD BATTLES',training:'TRAININGSARENA',draft:'DRAFT'};
 const eventLabels={before:'VOR DEM ANPFIFF',goal:'BEI EIGENEN TOREN',late:'BEI SPÄTEN SIEGTREFFERN',during:'WÄHREND DES MATCHES',flags:'Fahnenschwenken',choreography:'Choreografie',smoke:'Farbiger Rauch',pyro:'Pyrotechnik',cheer:'Jubelnde Fankurve',intense:'Intensive Reaktion',volume:'Erhöhte Lautstärke',blocks:'Aktive Fanblöcke',support:'Unterstützung'};
 let ownedCosmetics=new Set();
 let config=defaults(),revision=0,loaded=false,loading=null,writing=false,dirty=false,saveError='',saveConflict=false;
 let mounted=null,stadiumTab='kits',kitSlot='home',statsSort='games',statsPage=0,statsRows=null,statsError='';
 let selection=null,starting=false,previewToken=0;
 function notice(t){const el=document.querySelector('[data-c436-save-status]');if(el)el.textContent=t;}
 async function api(path,init={}){const r=await fetch('/api/v436/'+path,{credentials:'same-origin',...init});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'Server nicht verfügbar'),{status:r.status});return data;}
 async function ensure(force=false){if(!force&&loaded)return config;if(loading)return loading;loading=api('customization').then(d=>{config=validateConfig(d.config);revision=d.revision;ownedCosmetics=new Set(d.owned||[]);loaded=true;return config;}).finally(()=>{loading=null;});return loading;}
 async function flush(){
  if(writing||!dirty||saveConflict)return;writing=true;notice('Wird gespeichert …');
  try{while(dirty){dirty=false;const requested=clone(config);try{const d=await api('customization',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({config:requested,revision})});revision=d.revision;saveError='';}catch(e){dirty=true;saveConflict=e.status===409;saveError=e.message;break;}}}
  finally{writing=false;notice(saveError?'Nicht gespeichert · '+saveError:dirty?'Änderungen ausstehend':'Auf Server gespeichert');const retry=document.querySelector('[data-c436-retry]');if(retry)retry.hidden=!saveError;}
 }
 function update(mut){const c=clone(config);mut(c);config=validateConfig(c);dirty=true;saveError='';void flush();}
 addEventListener('online',()=>{if(dirty&&!saveConflict)void flush();});
 function shirt(id){const k=KITS[id];if(!k)return '<span class="c436-no-kit">—</span>';if(k.cosmetic)return `<img class="c436-shirt" alt="${esc(k.name)}" src="/v486/assets/${k.cosmetic}-front-v1.webp">`;
  const motif=k.pattern==='stripe'?`<path d="M37 18H47V76H37ZM54 18H64V76H54Z" fill="${k.secondary}" opacity=".95"/>`:k.pattern==='diagonal'?`<path d="M27 29 73 58V70L27 41Z" fill="${k.secondary}"/>`:'';
  return `<svg class="c436-shirt" viewBox="0 0 100 94" aria-hidden="true"><path d="M32 9 44 14Q50 21 56 14L68 9 91 23 80 46 73 40V78H27V40L20 46 9 23Z" fill="${k.main}" stroke="#e9f3ff50" stroke-width="2"/>${motif}<path d="M32 9 44 14Q50 22 56 14L68 9" fill="none" stroke="${k.secondary}" stroke-width="4"/><path d="M10 24 20 46M90 24 80 46M27 76H73" stroke="${k.secondary}" stroke-width="3"/><path d="M30 43V73H70" fill="none" stroke="#fff" stroke-opacity=".14"/><text x="50" y="52" text-anchor="middle" fill="${k.secondary}" font-weight="900" font-size="12">27</text></svg>`;
 }
 function model(canvas,player,id,style=null,elapsed=0,back=false){if(!canvas||!KITS[id])return;try{const info=player||host?.catalog().find(p=>p.pos!=='TW');window.LegacyKitModel(canvas,info,KITS[id],style,elapsed,back);if(KITS[id].cosmetic&&canvas.dataset.photoReady!==id){canvas.dataset.photoReady=id;void window.LegacyCosmeticImages?.([id]).then(()=>{if(canvas.isConnected&&canvas.dataset.photoReady===id)window.LegacyKitModel(canvas,info,KITS[id],style,elapsed,back);});}}catch(e){canvas.hidden=true;canvas.parentElement?.classList.add('c436-model-fallback');}}
 function visual(packet,side=0){const ids=[...packet.selected],kits=ids.map(id=>KITS[id]),keepers=[];for(let i=0;i<2;i++){const choice=Object.values(KITS).find(k=>!k.cosmetic&&kits.every(v=>contrasts(k,v))&&keepers.every(v=>contrasts(k,v)));keepers.push(choice||KITS[i?'amber':'emerald']);}return {kits:side?[kits[1],kits[0]]:kits,keepers:side?[keepers[1],keepers[0]]:keepers,celebrations:side?[packet.celebrations[1],packet.celebrations[0]]:packet.celebrations,ids:side?[ids[1],ids[0]]:ids,ultras:side?[packet.ultras?.[1]||defaults().ultras,packet.ultras?.[0]||defaults().ultras]:packet.ultras||[defaults().ultras,defaults().ultras]};}
 function closeSelection(){const s=selection;if(!s)return;selection=null;clearInterval(s.timer);s.el.remove();for(const [el,old] of s.inert||[])el.inert=old;document.body.style.overflow=s.overflow;starting=false;}
 function createSelection({mode,names,players,side=0,packet,onChoose,onEnd,online=false}){
  if(selection)closeSelection();const el=document.createElement('section');el.id='c436-kit-selection';el.className='c436-match-select';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Trikotauswahl');
  const overflow=document.body.style.overflow;document.body.style.overflow='hidden';document.body.appendChild(el);
  const inert=['app','v40-ui','match-root'].map(id=>document.getElementById(id)).filter(Boolean).map(el=>[el,el.inert]);for(const [el] of inert)el.inert=true;const s={el,mode,names,players,side,packet,onChoose,onEnd,online,overflow,inert,offset:packet.serverNow-Date.now(),timer:null,ended:false};
  selection=s;
  void window.LegacyCosmeticImages?.(Object.values(packet.choices[0]).concat(Object.values(packet.choices[1])));
  el.innerHTML=`<div class="c436-match-stage"><header><small>LEGACY 27 / MATCHDAY</small><h1>${esc(modeLabels[mode]||mode)}</h1><div class="c436-clock"><b data-c436-clock>5</b><span>SEKUNDEN</span></div></header><div class="c436-match-layout"><div class="c436-model"><canvas data-c436-model="0"></canvas><div data-c436-fallback="0"></div><strong>${esc(names[0])}</strong></div><div class="c436-match-kits"><div class="c436-match-kitbox own"><small>DEIN TRIKOT</small><h2 data-c436-selected-label="0"></h2><div data-c436-choices></div><p data-c436-selected-name="0"></p></div><div class="c436-match-kitbox"><small>GEGNER</small><h2 data-c436-selected-label="1"></h2><div data-c436-opponent></div><p data-c436-selected-name="1"></p></div></div><div class="c436-model"><canvas data-c436-model="1"></canvas><div data-c436-fallback="1"></div><strong>${esc(names[1])}</strong></div></div><p class="c436-match-note" data-c436-kit-note></p><footer>Das Spiel beginnt automatisch. Bei Farbkonflikten wird ein geeignetes Trikot gewählt.</footer></div>`;
  el.addEventListener('click',e=>{const b=e.target.closest('[data-c436-choose]');if(!b||selection!==s||s.ended||Date.now()+s.offset>=s.packet.deadline)return;s.onChoose(b.dataset.c436Choose);});
  function tick(){if(selection!==s)return;const ms=Math.max(0,s.packet.deadline-(Date.now()+s.offset));el.querySelector('[data-c436-clock]').textContent=String(Math.ceil(ms/1000));if(ms<=0&&!s.ended){s.ended=true;for(const b of el.querySelectorAll('button'))b.disabled=true;if(!s.online){const v=visual(s.packet,s.side);closeSelection();s.onEnd(v);}else el.querySelector('[data-c436-kit-note]').textContent='Trikotauswahl abgeschlossen · Match wird gestartet';}}
  s.timer=setInterval(tick,100);refreshSelection();tick();
 }
 function refreshSelection(){
  const s=selection;if(!s)return;const {packet,side,el}=s,ordered=side?[packet.selected[1],packet.selected[0]]:packet.selected,own=packet.choices[side],other=packet.choices[1-side];
  const label=(slots,id)=>labels[Object.keys(slots).find(k=>slots[k]===id)]||'ERSATZTRIKOT';
  for(let i=0;i<2;i++){el.querySelector('[data-c436-selected-label="'+i+'"]').textContent=label(i===0?own:other,ordered[i]);el.querySelector('[data-c436-selected-name="'+i+'"]').textContent=KITS[ordered[i]].name;el.querySelector('[data-c436-fallback="'+i+'"]').innerHTML=shirt(ordered[i]);model(el.querySelector('[data-c436-model="'+i+'"]'),s.players[i],ordered[i]);}
  el.querySelector('[data-c436-choices]').innerHTML=Object.entries(own).filter(([,id])=>id).map(([k,id])=>`<button data-c436-choose="${id}" aria-label="${esc(labels[k]+' '+KITS[id].name)}" aria-pressed="${ordered[0]===id}" class="${ordered[0]===id?'active':''}" ${s.ended?'disabled':''}>${shirt(id)}<small>${esc(labels[k])}</small></button>`).join('');
  el.querySelector('[data-c436-opponent]').innerHTML=shirt(ordered[1]);
  const desired=packet.desired?.[side];el.querySelector('[data-c436-kit-note]').textContent=desired&&desired!==ordered[0]?'Farbkonflikt · ein kontrastreiches Ersatztrikot wird verwendet.':'Trikots sind ausreichend unterscheidbar.';
 }
 async function offline({mode,names,players}){
  if(starting||selection)throw Error('Trikotauswahl läuft bereits');starting=true;
  let cfg;try{cfg=await ensure();}catch(e){cfg=config;host?.toast('Personalisierung derzeit nicht abrufbar; zuletzt geladene Trikots werden verwendet.');}
  const guest=defaults(),kit=KITS[guest.kits.away];guest.ultras.primary=kit.main;guest.ultras.secondary=kit.secondary;guest.ultras.pyroColor='#ff7538';guest.ultras.smokeColor='#e3a9a5';guest.ultras.banner=String(names[1]||'GASTTEAM').replace(/[\u0000-\u001f\u007f]/g,'').slice(0,32);const choice=makeSelection([clone(cfg),guest],Date.now());
  return new Promise(resolve=>createSelection({mode,names,players,packet:selectionPacket(choice,Date.now()),onChoose:id=>{if(choose(choice,0,id,Date.now())){selection.packet=selectionPacket(choice,Date.now());refreshSelection();}},onEnd:resolve}));
 }
 function online(room,send){const s=room.side;createSelection({mode:room.mode,names:[room.names[s],room.names[1-s]],players:[room.squads[s].players[9],room.squads[1-s].players[9]],side:s,packet:room.kit,onChoose:send,online:true});}
 function onlineUpdate(packet){if(!selection?.online)return;selection.packet=packet;selection.offset=packet.serverNow-Date.now();refreshSelection();}
 const subtitles={squad:['MANNSCHAFT','Deine Startelf, Formation, Chemie und Spielerwechsel.'],stadium:['STADION','Heim- und Auswärtstrikots, Torjubel und Fankurve.'],playerstats:['SPIELERSTATISTIKEN','Gespeicherte Einsätze und Tore deiner Vereinskarten.'],leaderboards:['BESTENLISTEN','Sieben globale Ranglisten und deine Freunde.'],settings:['EINSTELLUNGEN','Steuerung, Grafik, Spieloptionen und Account.']};
 function mountClub(root){
  let active='squad';
  function select(id){if(!subtitles[id])return;active=id;root.querySelector('[data-c436-open]').dataset.c436Open=id;for(const b of root.querySelectorAll('[data-c436-tile]')){b.classList.toggle('active',b.dataset.c436Tile===id);b.setAttribute('aria-pressed',String(b.dataset.c436Tile===id));}root.querySelector('#c436-team').hidden=id!=='squad';root.querySelector('#c436-pitch').hidden=id!=='squad';const other=root.querySelector('#c436-other');other.hidden=id==='squad';if(id!=='squad'){other.innerHTML=`<small>LEGACY 27 / VEREIN</small><h1>${esc(subtitles[id][0])}</h1><p>${esc(subtitles[id][1])}</p>${id==='stadium'?`<div class="c436-hub-kits">${shirt(config.kits.home)}${shirt(config.kits.away)}${shirt(config.kits.third)}</div>`:id==='leaderboards'?'<div class="c436-podium"><span>2</span><strong>1</strong><span>3</span></div>':id==='playerstats'?'<div class="c436-preview-symbol">Σ</div>':'<div class="c436-preview-symbol">⚙</div>'}<small>ÖFFNEN ›</small>`;}}
  root.addEventListener('pointerover',e=>{const b=e.target.closest('[data-c436-tile]');if(b&&e.pointerType==='mouse')select(b.dataset.c436Tile);});
  root.addEventListener('focusin',e=>{const b=e.target.closest('[data-c436-tile]');if(b&&b.matches(':focus-visible'))select(b.dataset.c436Tile);});
  root.addEventListener('click',e=>{const b=e.target.closest('[data-c436-tile],[data-c436-open]');if(!b)return;const id=b.dataset.c436Tile||b.dataset.c436Open;if(b.dataset.c436Open||active===id)host.navigate(id);else select(id);});
  void ensure().then(()=>{if(root.isConnected&&active==='stadium')select(active);}).catch(()=>{});
 }
 function option(value,label,current){return `<option value="${esc(value)}" ${value===current?'selected':''}>${esc(label)}</option>`;}
 function stadiumContent(){
  const u=config.ultras;
  if(stadiumTab==='kits')return `<div class="c436-stadium-layout"><aside class="c436-stadium-preview"><small>VEREINSTRIKOT / ${esc(labels[kitSlot])}</small><canvas id="c436-stadium-model"></canvas><div>${shirt(config.kits[kitSlot])}</div><h2>${esc(KITS[config.kits[kitSlot]]?.name||'Kein Ausweichtrikot')}</h2></aside><div><div class="c436-subtabs">${Object.entries(labels).map(([k,v])=>`<button data-c436-slot="${k}" class="${k===kitSlot?'active':''}">${v}</button>`).join('')}</div><div class="c436-kit-grid">${Object.entries(KITS).filter(([id,k])=>!k.cosmetic||ownedCosmetics.has(id)).map(([id,k])=>`<button data-c436-setkit="${id}" class="${config.kits[kitSlot]===id?'active':''}">${shirt(id)}<strong>${esc(k.name)}</strong><small>${esc({solid:'Klassisch',stripe:'Streifen',diagonal:'Diagonal'}[k.pattern])}</small></button>`).join('')}${kitSlot==='third'?'<button data-c436-setkit="none">Kein Ausweichtrikot</button>':''}</div><p>Wählst du ein bereits genutztes Trikot, werden die beiden Plätze getauscht.</p></div></div>`;
  if(stadiumTab==='celebrations')return `<div class="c436-stadium-layout"><aside class="c436-stadium-preview"><small>STANDARDTORJUBEL</small><canvas id="c436-stadium-model"></canvas><h2>${esc(celebrations[config.celebration])}</h2><button data-c436-animate>ANIMATION ABSPIELEN</button></aside><div class="c436-celebs">${Object.entries(celebrations).filter(([id])=>Number(id)<3||ownedCosmetics.has(['griddy','take-the-l','waka-waka'][Number(id)-3])).map(([id,name])=>`<button data-c436-celebration="${id}" class="${Number(id)===config.celebration?'active':''}"><span>${['↑','↻','★','♪','L','♫'][Number(id)]}</span><strong>${esc(name)}</strong><small>${Number(id)===config.celebration?'AUSGEWÄHLT':'AUSWÄHLEN'}</small></button>`).join('')}</div></div>`;
  const colors=[['primary','Hauptfarbe'],['secondary','Nebenfarbe'],['pyroColor','Pyrotechnikfarbe'],['smokeColor','Rauchfarbe']];
  return `<div class="c436-ultra-notice"><b>V44.0 · ULTRAS & ABSOLUTE LIMBS</b><p>Deine Einstellungen steuern die animierte Fankurve im Match. Wähle die Effekte für Anpfiff, Tore und späte Führungstreffer separat.</p></div><div class="c436-ultra-preview" style="--u1:${u.primary};--u2:${u.secondary};--pyro:${u.pyroColor};--smoke:${u.smokeColor};--intensity:${u.intensity/100}" data-flags="${u.flags}" data-choreo="${u.choreography}" data-pyro="${u.events.before.pyro}" data-smoke="${u.events.before.smoke}"><div class="v440-preview-stands">${Array.from({length:24},(_,i)=>`<i style="--i:${i}"></i>`).join("")}</div><div class="v440-preview-smoke"></div><div class="v440-preview-pyro"></div><span>${esc(u.banner)}</span><small>${esc(u.flags)} · ${esc(u.choreography)} · Intensität ${u.intensity}%</small></div><div class="c436-ultra-controls">${colors.map(([k,v])=>`<label>${v}<input type="color" data-c436-ultra="${k}" value="${u[k]}"></label>`).join('')}<label>Fahnen / Flaggen<select data-c436-ultra="flags">${[['club','Vereinsfarben'],['stripes','Streifen'],['checkered','Schachbrett'],['none','Keine']].map(([k,v])=>option(k,v,u.flags)).join('')}</select></label><label>Choreografie<select data-c436-ultra="choreography">${[['stripes','Streifen'],['mosaic','Mosaik'],['crest','Vereinsmotiv'],['none','Keine']].map(([k,v])=>option(k,v,u.choreography)).join('')}</select></label><label>Fanbanner<input data-c436-ultra="banner" maxlength="32" value="${esc(u.banner)}"></label><label>Intensität (${u.intensity}%)<input type="range" min="0" max="100" step="5" data-c436-ultra="intensity" value="${u.intensity}"></label></div><div class="c436-events">${Object.entries(situations).map(([k,fields])=>`<section><h3>${eventLabels[k]}</h3>${fields.map(x=>`<label><input type="checkbox" data-c436-event="${k}:${x}" ${u.events[k][x]?'checked':''}>${eventLabels[x]}</label>`).join('')}</section>`).join('')}</div>`;
 }
 function renderStadium(root){
  previewToken++;
  root.innerHTML=`<section class="c436-surface"><header><div><small>LEGACY 27 / VEREIN</small><h1>STADION</h1></div><button data-page="club">ZURÜCK</button></header><nav class="c436-subtabs">${[['kits','TRIKOTS'],['celebrations','TORJUBEL'],['ultras','ULTRAS']].map(([k,v])=>`<button data-c436-tab="${k}" class="${stadiumTab===k?'active':''}">${v}</button>`).join('')}</nav><div class="c436-save"><span data-c436-save-status>${esc(saveError?'Nicht gespeichert · '+saveError:writing?'Wird gespeichert …':loaded?'Auf Server gespeichert':'Lade Einstellungen …')}</span><button data-c436-retry ${saveError?'':'hidden'}>ERNEUT PRÜFEN</button></div>${loaded?stadiumContent():'<p>Personalisierung wird geladen …</p>'}</section>`;
  const canvas=root.querySelector('#c436-stadium-model'),id=stadiumTab==='kits'?config.kits[kitSlot]:config.kits.home;if(canvas&&id)model(canvas,host?.clubPreview()?.players?.[9]||host?.clubPreview()?.players?.[1],id);
 }
 function animate(root){const canvas=root.querySelector('#c436-stadium-model');if(!canvas)return;const token=++previewToken,t0=performance.now();let last=0;const step=t=>{if(token!==previewToken||!canvas.isConnected)return;if(t-last>=40){last=t;model(canvas,host?.clubPreview()?.players?.[9],config.kits.home,config.celebration,(t-t0)/1000);}if(t-t0<3000)requestAnimationFrame(step);else model(canvas,host?.clubPreview()?.players?.[9],config.kits.home);};requestAnimationFrame(step);}
 function mountStadium(root){
  renderStadium(root);
  root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;try{
   if(b.dataset.c436Tab){stadiumTab=b.dataset.c436Tab;renderStadium(root);}
   else if(b.dataset.c436Slot){kitSlot=b.dataset.c436Slot;renderStadium(root);}
   else if(b.dataset.c436Setkit&&loaded){const id=b.dataset.c436Setkit==='none'?null:b.dataset.c436Setkit;update(c=>{const old=c.kits[kitSlot],other=Object.keys(c.kits).find(k=>k!==kitSlot&&id&&c.kits[k]===id);if(other){if(old===null&&other!=='third')throw Error('Wähle für dieses Trikot zuerst eine andere Variante.');c.kits[other]=old;}c.kits[kitSlot]=id;});renderStadium(root);}
   else if(b.dataset.c436Celebration!==undefined&&loaded){update(c=>{c.celebration=Number(b.dataset.c436Celebration);});renderStadium(root);animate(root);}
   else if(b.hasAttribute('data-c436-animate'))animate(root);
   else if(b.hasAttribute('data-c436-retry')){if(saveConflict||!loaded){dirty=false;saveConflict=false;saveError='';void ensure(true).then(()=>renderStadium(root)).catch(e=>{saveError=e.message;renderStadium(root);});}else void flush();}
  }catch(e){host.toast(e.message);}});
  root.addEventListener('change',e=>{const t=e.target;if(!loaded)return;try{if(t.dataset.c436Ultra){const key=t.dataset.c436Ultra;update(c=>{c.ultras[key]=key==='intensity'?Number(t.value):t.value;});renderStadium(root);}else if(t.dataset.c436Event){const [k,v]=t.dataset.c436Event.split(':');update(c=>{c.ultras.events[k][v]=t.checked;});renderStadium(root);}}catch(e){host.toast(e.message);}});
  void ensure().then(()=>{if(root.isConnected)renderStadium(root);}).catch(e=>{saveError=e.message;if(root.isConnected)renderStadium(root);});
 }
 function renderStats(root){
  const rows=statsRows?[...statsRows].sort((a,b)=>statsSort==='name'?a.name.localeCompare(b.name):(b[statsSort]??-1)-(a[statsSort]??-1)||b.rating-a.rating||a.cardId.localeCompare(b.cardId)):[];
  const pages=Math.max(1,Math.ceil(rows.length/30));statsPage=Math.min(statsPage,pages-1);
  const stat=v=>v===null||v===undefined?'—':Number(v).toLocaleString('de-DE');
  root.innerHTML=`<section class="c436-surface"><header><div><small>LEGACY 27 / VEREIN</small><h1>SPIELERSTATISTIKEN</h1></div><button data-page="club">ZURÜCK</button></header><div class="c436-subtabs">${[['games','EINSÄTZE'],['goals','TORE'],['assists','VORLAGEN'],['rating','RATING'],['name','NAME']].map(([k,v])=>`<button data-c436-sort="${k}" class="${statsSort===k?'active':''}">${v}</button>`).join('')}</div><div class="c436-stats-list">${statsError?esc(statsError):statsRows?rows.slice(statsPage*30,(statsPage+1)*30).map(r=>`<div class="c436-stat-row"><strong>${esc(r.name)} <small>${r.rating} OVR</small></strong><span><small>Einsätze</small>${stat(r.games)}</span><span><small>Tore</small>${stat(r.goals)}</span><span><small>Vorlagen*</small>${r.assists>0?stat(r.assists):'—'}</span></div>`).join('')||'Keine registrierten Karten vorhanden.':'Statistiken werden geladen …'}</div><div class="c436-subtabs c436-pager"><button data-c436-statpage="-1" ${statsPage===0?'disabled':''}>‹ ZURÜCK</button><span>SEITE ${statsPage+1} / ${pages}</span><button data-c436-statpage="1" ${statsPage+1>=pages?'disabled':''}>WEITER ›</button></div><p>Gespeicherte Werte pro Karteninstanz. * Vorlagen, gelbe und rote Karten sowie vollständige Online-Spielerstatistiken wurden bisher nicht zuverlässig als Einzelereignisse erfasst. Ältere importierte Werte haben keine nachprüfbare Ereignishistorie.</p></section>`;
 }
 function mountStats(root){statsRows=null;statsError='';statsPage=0;renderStats(root);root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.c436Sort){statsSort=b.dataset.c436Sort;statsPage=0;renderStats(root);}else if(b.dataset.c436Statpage){statsPage=Math.max(0,statsPage+Number(b.dataset.c436Statpage));renderStats(root);}});void api('player-stats').then(d=>{statsRows=d.rows;if(root.isConnected)renderStats(root);}).catch(e=>{statsError=e.message;if(root.isConnected)renderStats(root);});}
 let shopRoot=null,shopTab='kit',shopBusy=false,shopGeneration=0,shopSelected=null,shopOpen=false;
 function shopMount(root){
  if(!root||root===shopRoot)return;shopRoot=root;
  let loadedOffers=false,err='';
  function draw(){
   if(!root.isConnected)return;
   const gen=++shopGeneration,items=Object.entries(OFFERS).filter(([,o])=>o.kind===shopTab);
   root.innerHTML='<header class="v486-shop-header"><div><small>LEGACY 27 / COMMUNITY COLLECTION</small><h2>COMMUNITY COSMETICS</h2><p>Dauerhaft verfügbar · nur LEGACY-Coins · nicht handelbar</p></div><button data-v486-toggle aria-expanded="'+shopOpen+'">'+(shopOpen?'SCHLIESSEN':'KOSMETIK ÖFFNEN')+'</button></header>'+
    '<nav class="c436-subtabs"><button data-v486-tab="kit" class="'+(shopOpen&&shopTab==='kit'?'active':'')+'">TRIKOTS</button><button data-v486-tab="celebration" class="'+(shopOpen&&shopTab==='celebration'?'active':'')+'">TORJUBEL</button></nav>'+
    (shopOpen?'<div class="v486-offers">'+items.map(([id,o])=>{
     const has=ownedCosmetics.has(id),selected=shopSelected===id;
     const visual=o.kind==='kit'?'<div class="v486-kit-views"><figure><canvas data-v486-front="'+id+'" width="200" height="240"></canvas><figcaption>VORNE</figcaption></figure><figure><canvas data-v486-back="'+id+'" width="200" height="240"></canvas><figcaption>HINTEN</figcaption></figure></div>':selected?'<canvas class="v486-dance-preview" width="360" height="240" data-v486-dance="'+id+'"></canvas>':'<button class="v486-preview-button" data-v486-preview="'+id+'">▶ ANIMATION ANSEHEN</button>';
     return '<article class="v486-offer"><small>'+ (o.kind==='kit'?'COMMUNITY KIT':'COMMUNITY CELEBRATION')+'</small><h3>'+esc(o.name)+'</h3>'+visual+'<strong class="v486-price">'+o.price.toLocaleString('de-DE')+' COINS</strong><small>'+ (loadedOffers?(has?'BESITZT':'NICHT IM BESITZ'):'BESITZ WIRD GEPRÜFT')+'</small><button data-v486-buy="'+id+'" '+(!loadedOffers||shopBusy?'disabled':'')+'>'+(has?'ZUR AUSRÜSTUNG':'KAUFEN')+'</button></article>';
    }).join('')+'</div>':'')+'<p class="v486-status" role="status">'+esc(err)+'</p>';
   if(!shopOpen)return;
   const player=host?.clubPreview()?.players?.[9]||host?.catalog().find(p=>p.pos!=='TW');
   for(const [id,o] of items){
    if(o.kind==='kit'){
     const front=root.querySelector('[data-v486-front="'+id+'"]'),back=root.querySelector('[data-v486-back="'+id+'"]');
     model(front,player,id);model(back,player,id,null,0,true);
    }else if(shopSelected===id){
     const canvas=root.querySelector('[data-v486-dance="'+id+'"]'),t0=performance.now();let last=-100;
     const tick=t=>{if(gen!==shopGeneration||!canvas?.isConnected)return;const elapsed=(t-t0)/1000;if(t-last>=40){last=t;model(canvas,player,'ocean',o.celebration,Math.max(0,elapsed));}if(elapsed<3.12)requestAnimationFrame(tick);else model(canvas,player,'ocean');};
     requestAnimationFrame(tick);
    }
   }
  }
  async function load(){try{const d=await api('customization');ownedCosmetics=new Set(d.owned||[]);loadedOffers=true;err='';}catch(e){err=e.message;}draw();}
  root.addEventListener('click',async e=>{
   const b=e.target.closest('button');if(!b||shopBusy)return;
   if(b.hasAttribute('data-v486-toggle')){shopOpen=!shopOpen;shopSelected=null;draw();return;}
   if(b.dataset.v486Tab){shopTab=b.dataset.v486Tab;shopOpen=true;shopSelected=null;draw();return;}
   if(b.dataset.v486Preview){shopSelected=b.dataset.v486Preview;draw();return;}
   const id=b.dataset.v486Buy,o=Object.hasOwn(OFFERS,id)?OFFERS[id]:null;if(!o||!loadedOffers)return;
   if(ownedCosmetics.has(id)){window.LegacyCustomization.openEquipment(o.kind);return;}
   if(!window.confirm(o.name+' für '+o.price.toLocaleString('de-DE')+' LEGACY-Coins kaufen?'))return;
   shopBusy=true;err='Kauf wird geprüft …';draw();
   try{
    if(!window.LegacyV42)throw Error('Shop lädt noch.');
    const receipt=await window.LegacyV42.economy('cosmetic486-buy',{id});
    if(receipt?.owned!==true)throw Error('Kauf noch nicht bestätigt.');
    ownedCosmetics.add(id);err=receipt.message||'Freigeschaltet';host?.toast(err);
   }catch(e){err=e.message;host?.toast(err);}
   finally{shopBusy=false;await load();}
  });
  draw();void load();
 }

 function mount(){shopMount(document.getElementById('v486-shop'));const root=document.querySelector('.c436-club,#v436-stadium,#v436-stats');if(!root||root===mounted)return;mounted=root;if(root.id==='v436-stadium')mountStadium(root);else if(root.id==='v436-stats')mountStats(root);else mountClub(root);}
 window.LegacyCustomization={mount,offline,online,onlineUpdate,closeSelection,visual,busy:()=>starting||!!selection,ready:()=>ensure(),refresh:()=>ensure(true),owned:()=>[...ownedCosmetics],openEquipment:kind=>{stadiumTab=kind==='kit'?'kits':'celebrations';host.navigate('stadium');}};
 mount();dispatchEvent(new Event('legacy-customization-ready'));void ensure().catch(()=>{});
})();
