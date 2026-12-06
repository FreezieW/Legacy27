(function clientMain(){
 'use strict';
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=v=>Number(v||0).toLocaleString('de-DE');
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const modeName=m=>({rivals:'Division Rivals',playoffs:'Champions Play-offs',finals:'Champions Finals',friendly:'Online-Freundschaftsspiel',squad:'Squad Battles',training:'Trainingsarena',offlineFriendly:'Offline-Freundschaftsspiel'}[m]||'Match');
 const S={ws:null,connected:false,id:null,name:'',config:null,dash:null,friends:[],invites:[],recent:[],search:[],query:'',tab:'rivals',socialTab:'friends',open:false,queue:false,preparing:false,match:null,notice:'',reconnect:1000,retry:null,claiming:false};
 const root=document.createElement('div');root.id='v40-ui';root.innerHTML=`<button id="v40-connect" aria-label="LEGACY CONNECT"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="7" r="3.2"/><path d="M3 20v-3a7 7 0 0 1 14 0v3M17 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/></svg><b id="v40-count">0</b><span id="v40-badge"></span></button><button id="v40-alert" hidden></button><div id="v40-backdrop" hidden><section id="v40-panel" role="dialog" aria-modal="true"><div class="v40-head"><div><small>LEGACY 27 · V40</small><h2>THE COMPETITIVE ERA</h2></div><button data-v40-close aria-label="Schließen">×</button></div><nav id="v40-tabs"></nav><div id="v40-message"></div><main id="v40-content"></main></section></div>`;
 document.body.append(root);
 function send(data){if(!S.connected||S.ws?.readyState!==1){notice('Online-Verbindung wird hergestellt.');return false;}S.ws.send(JSON.stringify(data));return true;}
 function notice(s){S.notice=String(s||'');if($('v40-message'))$('v40-message').textContent=S.notice;}
 function open(tab='rivals',socialTab){
  if(S.match)return;
  S.tab=tab;if(socialTab)S.socialTab=socialTab;S.open=true;$('v40-backdrop').hidden=false;render();
  if(S.connected)send({type:tab==='connect'?'social':'dashboard'});
 }
 function close(){if(S.queue||S.preparing||S.claiming)return;S.open=false;$('v40-backdrop').hidden=true;}
 function showStatus(live){
  if(!live||live.status==='offline')return 'OFFLINE';
  if(live.status==='playing')return 'IM SPIEL – '+modeName(live.mode)+' – '+(live.score||[0,0]).join(':')+' – '+Math.floor(live.minute||0)+'. Minute';
  return 'ONLINE – Hauptmenü';
 }
 function statusClass(live){return live?.status==='playing'?'playing':live?.status==='online'?'online':'offline';}
 function refreshPresence(){
  const friends=S.friends.filter(f=>f.state==='accepted'),online=friends.filter(f=>f.live?.status!=='offline'&&f.live?.status).length;
  $('v40-count').textContent=String(online);
  const incoming=S.friends.filter(f=>f.state==='pending'&&f.requester!==S.id).length+S.invites.filter(i=>i.recipient===S.id).length;
  $('v40-badge').textContent=incoming?String(incoming):'';
  const invite=S.invites.find(i=>i.recipient===S.id);
  $('v40-alert').hidden=!invite||!!S.match||!!window.LegacyV40Local?.inMatch();
  $('v40-alert').textContent=invite?'Spieleinladung von '+invite.sender_name+' – öffnen':'';
  for(const node of root.querySelectorAll('[data-v40-live]')){const f=S.friends.find(x=>x.id===node.dataset.v40Live);node.className='v40-live '+statusClass(f?.live);node.textContent=showStatus(f?.live);}
 }
 function connect(){
  if(S.ws&&S.ws.readyState<2)return;
  const protocol=location.protocol==='https:'?'wss:':'ws:';
  const socket=new WebSocket(protocol+'//'+location.host+'/v40/ws');S.ws=socket;
  socket.onmessage=e=>{if(S.ws!==socket)return;let m;try{m=JSON.parse(e.data);}catch{return;}handle(m);};
  socket.onclose=e=>{if(S.ws!==socket)return;S.connected=false;S.queue=false;S.preparing=false;S.claiming=false;notice('Verbindung getrennt – Wiederverbindung läuft.');if(S.match){$('v40-match-banner').textContent='VERBINDUNG GETRENNT · WIEDERVERBINDUNG';resetInputs();}if(S.open)render();clearTimeout(S.retry);if(e.code===1000&&e.reason==='New connection'){notice('Online-Verbindung ist in einem anderen Tab aktiv. Lade diese Seite neu, um sie zu übernehmen.');return;}S.retry=setTimeout(connect,S.reconnect);S.reconnect=Math.min(10000,S.reconnect*2);};
  socket.onerror=()=>{};
 }
 function handle(m){
  switch(m.type){
   case 'hello':S.connected=true;S.reconnect=1000;S.id=m.id;S.name=m.name;S.config=m.config;notice('');if(S.match&&!m.resume){stopMatch();open('rivals');notice('Das vorherige Match ist beendet. Prüfe deinen Fortschritt.');}send({type:'dashboard'});if(S.open)render();break;
   case 'dashboard':S.dash=m.data;if(S.open&&!S.claiming)render();break;
   case 'social':S.friends=m.friends||[];S.invites=m.invites||[];S.recent=m.recent||[];refreshPresence();if(S.open&&S.tab==='connect')render();break;
   case 'presence':for(const p of m.friends||[]){const f=S.friends.find(x=>x.id===p.id);if(f)f.live=p.live;}refreshPresence();break;
   case 'search':S.search=m.results||[];if(S.open&&S.tab==='connect')render();break;
   case 'queue':S.queue=!!m.active;S.preparing=false;if(m.timeout)notice('Kein Gegner gefunden. Suche erneut.');if(S.open)render();break;
   case 'match':S.queue=false;S.preparing=false;startMatch(m.room);break;
   case 'snapshot':applySnapshot(m.data);break;
   case 'result':showResult(m.data);break;
   case 'claimed':S.claiming=false;location.reload();break;
   case 'error':S.preparing=false;S.claiming=false;notice(m.message);if(S.open)render();break;
  }
 }
 const btn=(label,action,attrs='',cls='')=>`<button class="v40-btn ${cls}" data-v40-action="${action}" ${attrs}>${esc(label)}</button>`;
 const deadline=(time)=>`<span class="v40-countdown" data-deadline="${Number(time)}">—</span>`;
 function grants(){const list=S.dash?.rewards||[];return `<section class="v40-card"><h3>BELOHNUNGEN ABHOLEN</h3>${list.length?list.map(r=>`<div class="v40-row"><span>${esc(modeName(r.kind))} · ${esc(r.period)} · ${fmt(r.coins)} Coins</span>${btn('Abholen','claim',`data-kind="${esc(r.kind)}" data-period="${esc(r.period)}"`)}</div>`).join(''):'<p>Keine ausstehenden Belohnungen.</p>'}</section>`;}
 function rivals(){
  const d=S.dash,c=S.config?.rivals;if(!d||!c)return '<p>Serverfortschritt wird geladen.</p>';
  const p=d.profile,w=d.week,elite=p.division===0,i=10-p.division,n=elite?0:c.stages[i];
  const track=elite?`<div class="v40-rating">${fmt(p.rating)} <small>SKILL RATING</small></div>`:`<div class="v40-track">${Array.from({length:n+1},(_,x)=>`<span class="${x<=p.stage?'done':''} ${x% c.checkpointEvery===0?'checkpoint':''} ${x===p.stage?'current':''}">${x===n?'↑':x%c.checkpointEvery===0?'◆':'•'}</span>`).join('')}</div><small>Etappe ${p.stage}/${n} · Checkpoint ${p.checkpoint} · ${p.streak} Siege in Folge</small>`;
  const rewards=c.weeklyCoins[10-w.bestDivision];
  return `<section class="v40-hero rivals"><small>RIVALS · WÖCHENTLICHER WETTBEWERB</small><h1>${elite?'ELITE DIVISION':'DIVISION '+p.division}</h1>${track}<div class="v40-hero-footer">${btn('Gegner suchen','queue','data-mode="rivals"','primary')}<span>Champions-Punkte <b>${fmt(p.qualification)} / ${fmt(S.config.champions.entryPoints)}</b></span></div></section><div class="v40-grid"><section class="v40-card"><h3>WOCHENSIEGE</h3><div class="v40-big">${w.wins}<small>/ 7</small></div><div class="v40-progress"><i style="width:${clamp(w.wins/7*100,0,100)}%"></i></div><p>3 Siege: ${fmt(rewards[0])} Coins · 7 Siege: ${fmt(rewards[1])} Coins</p><p>${d.weeklyPreview?'Erreichte Stufe: '+esc(d.weeklyPreview.tier==='upgrade'?'Verbessert':'Basis'):'Noch keine Wochenbelohnung'}</p></section><section class="v40-card"><h3>NÄCHSTER RESET</h3>${deadline(d.period.nextReset)}<p>Donnerstag · Wochenfortschritt</p><p>Checkpoint-Schutz verhindert Rückschritte unter den letzten sicheren Punkt.</p></section></div>${grants()}`;
 }
 function champions(){
  const d=S.dash,c=S.config?.champions;if(!d||!c)return '<p>Serverfortschritt wird geladen.</p>';
  const e=d.entry,p=e.playoffs,f=e.finals,qualified=e.entered&&p.finished&&p.points>=c.playoffs.qualificationScore,period=d.period;
  const next=[...c.finals.ranks].reverse().find(x=>x.points>f.points);
  const rank=d.rank, canFinal=qualified&&period.finalsOpen&&!f.finished;
  return `<section class="v40-hero champions"><small>LEGACY CHAMPIONS · WEEKEND LEAGUE</small><h1>${qualified?'FINALS QUALIFIZIERT':e.entered?'CHAMPIONS PLAY-OFFS':'DER WEG ZU DEN FINALS'}</h1><p>${fmt(d.profile.qualification)} / ${fmt(c.entryPoints)} Qualifikationspunkte</p><div class="v40-progress"><i style="width:${clamp(d.profile.qualification/c.entryPoints*100,0,100)}%"></i></div>${!e.entered?btn('Für Play-offs anmelden','enter',d.profile.qualification<c.entryPoints?'disabled':'','primary'):''}<div class="v40-hero-footer"><span>${period.finalsOpen?'FINALS ENDEN IN':'FINALS BEGINNEN IN'} ${deadline(period.finalsOpen?period.finalsEnd:period.finalsStart)}</span></div></section><div class="v40-grid"><section class="v40-card"><h3>PLAY-OFFS</h3><div class="v40-big">${p.points}<small> / ${c.playoffs.qualificationScore} Punkte</small></div><p>${p.wins} S · ${p.losses} N · ${c.playoffs.games-p.games} Spiele übrig</p><p>4 Punkte pro Sieg, 1 pro Niederlage. ${p.finished?(qualified?'Qualifiziert':'Nicht qualifiziert'):'20 Punkte für die Finals.'}</p>${e.entered&&!p.finished?btn('Play-off Gegner suchen','queue','data-mode="playoffs"'):''}${e.entered&&!p.finished&&p.points>=c.playoffs.qualificationScore?btn('Play-offs abschließen','finishPlayoffs'):''}<p>Belohnung: ${c.playoffs.rewardCoins.map(fmt).join(' / ')} Coins</p></section><section class="v40-card"><h3>FINALS</h3><div class="v40-big">${rank?'RANG '+esc(rank.name):'—'}<small> · ${f.points} Punkte</small></div><p>${f.wins} S · ${f.losses} N · ${c.finals.games-f.games} Spiele übrig</p><p>${next?'Nächster Rang '+esc(next.name)+' bei '+next.points+' Punkten':'Höchster Rang erreicht'}</p>${next?`<div class="v40-progress"><i style="width:${clamp(f.points/next.points*100,0,100)}%"></i></div>`:''}${btn('Finals Gegner suchen','queue',`data-mode="finals" ${canFinal?'':'disabled'}`,'primary')}</section></div><section class="v40-card"><h3>RÄNGE UND BELOHNUNGEN</h3><div class="v40-rank-grid">${c.finals.ranks.map(r=>`<div class="${rank?.name===r.name?'selected':''}"><b>RANG ${esc(r.name)}</b><span>${r.points} P · ${fmt(r.coins)} Coins</span></div>`).join('')}</div></section>${grants()}`;
 }
 function person(f,actions){return `<div class="v40-person"><div class="v40-avatar">${esc(f.name?.slice(0,1).toUpperCase()||'?')}</div><div class="v40-person-text"><b>${esc(f.name)}</b>${f.state==='accepted'?`<small data-v40-live="${esc(f.id)}" class="v40-live ${statusClass(f.live)}">${esc(showStatus(f.live))}</small>`:''}</div><div class="v40-actions">${actions}</div></div>`;}
 function social(){
  const tabs=[['friends','Freunde'],['requests','Anfragen'],['search','Spielersuche'],['invites','Einladungen'],['recent','Kürzlich getroffen']];
  let content='';
  const fbtn=(f,action,label)=>btn(label,'friend',`data-target="${esc(f.id)}" data-operation="${action}"`);
  if(S.socialTab==='friends')content=S.friends.filter(f=>f.state==='accepted').map(f=>person(f,btn('Einladen','invite',`data-target="${esc(f.id)}"`)+fbtn(f,'remove','Entfernen'))).join('')||'<p>Noch keine Freunde.</p>';
  if(S.socialTab==='requests')content=S.friends.filter(f=>f.state==='pending').map(f=>person(f,f.requester===S.id?fbtn(f,'cancel','Zurückziehen'):fbtn(f,'accept','Annehmen')+fbtn(f,'decline','Ablehnen'))).join('')||'<p>Keine offenen Anfragen.</p>';
  if(S.socialTab==='search')content=`<form id="v40-search-form"><input id="v40-search" value="${esc(S.query)}" placeholder="Benutzername (mind. 3 Zeichen)" minlength="3" maxlength="22" required><button class="v40-btn primary" type="submit">Suchen</button></form>${S.search.map(f=>person(f,S.friends.some(x=>x.id===f.id)?'<small>Bereits hinzugefügt / angefragt</small>':fbtn(f,'request','Hinzufügen'))).join('')}`;
  if(S.socialTab==='recent')content=S.recent.map(f=>person(f,S.friends.some(x=>x.id===f.id)?'<small>Bereits hinzugefügt / angefragt</small>':fbtn(f,'request','Hinzufügen'))).join('')||'<p>Noch keine kürzlich getroffenen Spieler.</p>';
  if(S.socialTab==='invites')content=S.invites.map(i=>`<div class="v40-row"><span>${i.recipient===S.id?'Von '+esc(i.sender_name):'An '+esc(i.recipient_name)} · ${deadline(Date.parse(i.expires_at))}</span><div>${i.recipient===S.id?btn('Annehmen','inviteResponse',`data-invite="${esc(i.id)}" data-operation="accept"`,'primary')+btn('Ablehnen','inviteResponse',`data-invite="${esc(i.id)}" data-operation="decline"`):btn('Zurückziehen','inviteResponse',`data-invite="${esc(i.id)}" data-operation="cancel"`)}</div></div>`).join('')||'<p>Keine offenen Spieleinladungen.</p>';
  return `<section class="v40-hero connect"><small>DEIN NETZWERK · LIVE</small><h1>LEGACY CONNECT</h1><p>${S.friends.filter(f=>f.state==='accepted').length} Freunde · ${$('v40-count').textContent} online</p></section><nav class="v40-social-tabs">${tabs.map(([k,label])=>btn(label,'socialTab',`data-tab="${k}"`,S.socialTab===k?'primary':'')).join('')}</nav><section class="v40-card">${content}</section>`;
 }
 function render(){
  $('v40-tabs').innerHTML=[['rivals','DIVISION RIVALS'],['champions','LEGACY CHAMPIONS'],['connect','LEGACY CONNECT']].map(([k,label])=>btn(label,'tab',`data-tab="${k}"`,S.tab===k?'primary':'')).join('');
  if(!S.connected){$('v40-content').innerHTML='<section class="v40-card"><h3>ONLINE-VERBINDUNG</h3><p>Der Server ist noch nicht verbunden. Verbindung wird automatisch wiederhergestellt.</p></section>';notice(S.notice);return;}
  if(S.queue||S.preparing){$('v40-content').innerHTML=`<section class="v40-searching"><div class="v40-spinner"></div><h1>${S.preparing?'SPIELSTAND WIRD GESPEICHERT':'GEGNER WIRD GESUCHT'}</h1><p>Nur echte Spieler – keine künstlichen Gegner.</p>${btn('Suche abbrechen','cancel')}</section>`;}
  else $('v40-content').innerHTML=S.tab==='rivals'?rivals():S.tab==='champions'?champions():social();
  notice(S.notice);updateCountdowns();
 }
 function updateCountdowns(){for(const el of root.querySelectorAll('[data-deadline]')){const left=Math.max(0,Math.floor((Number(el.dataset.deadline)-Date.now())/1000));const d=Math.floor(left/86400),h=Math.floor(left/3600)%24,m=Math.floor(left/60)%60,s=left%60;el.textContent=(d?d+' T ':'')+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');}}
 let preparation=0;
 async function prepare(action){
  if(window.LegacyV40Local?.inMatch())return notice('Beende zuerst dein Offline-Match.');
  if(S.preparing||S.claiming)return;
  const token=++preparation;S.preparing=true;render();
  try{window.LegacyV40Local?.save();const revision=await window.__legacyV40Flush();if(token!==preparation)return;S.preparing=false;await action(revision);}
  catch(e){S.preparing=false;notice(e.message||'Speichern fehlgeschlagen');render();}
 }
 root.addEventListener('input',e=>{if(e.target.id==='v40-search')S.query=e.target.value;});
 root.addEventListener('submit',e=>{if(e.target.id==='v40-search-form'){e.preventDefault();S.query=$('v40-search').value;send({type:'search',name:S.query});}});
 root.addEventListener('click',e=>{
  if(e.target.closest('#v40-connect'))return open('connect','friends');
  if(e.target.closest('#v40-alert'))return open('connect','invites');
  if(e.target.closest('[data-v40-close]')||e.target.id==='v40-backdrop')return close();
  const b=e.target.closest('[data-v40-action]');if(!b||b.disabled)return;
  const a=b.dataset.v40Action;notice('');
  if(a==='tab'){if(!S.queue&&!S.preparing&&!S.claiming){S.tab=b.dataset.tab;render();send({type:S.tab==='connect'?'social':'dashboard'});}return;}
  if(a==='socialTab'){S.socialTab=b.dataset.tab;render();return;}
  if(a==='cancel'){preparation++;S.preparing=false;S.queue=false;send({type:'cancel'});render();return;}
  if(a==='queue'){void prepare(()=>{S.queue=send({type:'queue',mode:b.dataset.mode});render();});return;}
  if(a==='enter'||a==='finishPlayoffs')return send({type:a});
  if(a==='friend')return send({type:'friend',target:b.dataset.target,action:b.dataset.operation});
  if(a==='invite'){void prepare(()=>{send({type:'invite',target:b.dataset.target});render();});return;}
  if(a==='inviteResponse'){
   const packet={type:'inviteResponse',id:b.dataset.invite,action:b.dataset.operation};
   if(packet.action==='accept')void prepare(()=>{send(packet);render();});else send(packet);return;
  }
  if(a==='claim'){void prepare(revision=>{S.claiming=send({type:'claim',kind:b.dataset.kind,period:b.dataset.period,revision});notice('Belohnung wird auf dem Server verbucht …');render();});}
 });
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-v40-open],[data-match="v40-rivals"],[data-match="v40-champions"],[data-page="online"]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();open(b.dataset.match==='v40-champions'?'champions':b.dataset.v40Open||'rivals');},true);
 function resetInputs(){if(!S.match)return;const m=S.match;m.input={x:0,z:0,sprint:false,second:false};m.keys.clear();m.pointers.clear();m.joy=null;m.shotStart=null;const knob=$('v40-knob');if(knob)knob.style.transform='';sendMove();}
 function sendMove(){if(S.match&&S.connected&&!S.match.ended){const now=performance.now();if(now-(S.match.lastMove||0)<35)return;S.match.lastMove=now;send({type:'move',...S.match.input});}}
 function action(act,power=.55,swipe=''){if(S.match&&!S.match.ended)send({type:'action',action:act,power,swipe});}
 function matchMarkup(room){return `<section id="v40-match" class="match-root"><canvas id="v40-canvas"></canvas><div class="match-vignette"></div><div class="match-top"><div id="v40-clock" class="hud-clock">00:00</div><div class="hud-score"><span>${esc(room.names[0])}</span><b id="v40-score">0 - 0</b><span>${esc(room.names[1])}</span></div><div class="hud-pill">${esc(modeName(room.mode))}</div></div><button id="v40-forfeit" class="match-home-v37">MATCH AUFGEBEN</button><div id="v40-match-banner">VERBINDUNG · LIVE</div><div class="player-indicator"><div class="player-ring">◈</div><div><strong id="v40-active">SPIELER</strong><div class="stamina-track"><div id="v40-stamina"></div></div></div></div><canvas id="v40-minimap" width="180" height="122"></canvas><div id="v40-joy" class="joystick"><div class="joystick-ring"><div id="v40-knob" class="joystick-knob"></div></div></div><div id="v40-actions" class="action-grid"><button class="act act-pass" data-act="pass">PASS</button><button class="act act-through" data-act="through">THROUGH</button><button class="act act-shoot" data-act="shoot">SHOOT</button><button class="act act-sprint" data-act="sprint">SPRINT<br><span>&amp; SKILL</span></button></div><div id="v40-power" class="power-wrap hidden"><strong>SCHUSSKRAFT</strong><div class="power-track"><div id="v40-power-fill"></div></div></div><div class="match-help">WASD / PFEILE · J PASS · K STEILPASS · L SCHUSS · U WECHSEL · M TACKLE · N GRÄTSCHE</div></section>`;}
 function startMatch(room){
  if(S.match?.room.id===room.id){S.match.room=room;$('v40-match-banner').textContent='VERBINDUNG WIEDERHERGESTELLT';return;}
  stopMatch();S.open=false;$('v40-backdrop').hidden=true;
  const holder=document.createElement('div');holder.innerHTML=matchMarkup(room);document.body.append(holder.firstElementChild);
  document.body.style.overflow='hidden';$('v40-connect').hidden=true;$('v40-alert').hidden=true;
  const m={room,scene:null,input:{x:0,z:0,sprint:false,second:false},keys:new Set(),pointers:new Map(),joy:null,shotStart:null,lastSeq:0,ended:false};
  S.match=m;
  try{
   const settings=window.LegacyV40Local?.settings()||{};
   const scene=new window.LegacyMatch($('v40-canvas'),{...settings,home:room.squads[0].players,away:room.squads[1].players,formation:room.squads[0].formation,minutes:2},{});
   scene.tick=()=>{};scene.paused=true;scene.minimap=$('v40-minimap');scene.mctx=scene.minimap.getContext('2d');m.scene=scene;
   const renderOriginal=scene.render.bind(scene);scene.render=()=>{try{if(m.shotStart!==null){$('v40-power-fill').style.width=clamp((performance.now()-m.shotStart)/1100*100,0,100)+'%';}renderOriginal();}catch(e){scene.stop();$('v40-match-banner').textContent='Rendererfehler: '+e.message;}};
   scene.start();
  }catch(e){$('v40-match-banner').textContent='Renderer konnte nicht starten: '+e.message;console.error(e);}
  bindControls(m);
  $('v40-forfeit').onclick=()=>{if(confirm('Online-Match wirklich aufgeben?'))send({type:'forfeit'});};
 }
 function applySnapshot(s){
  const m=S.match;if(!m?.scene||!s||s.seq<=m.lastSeq||!Array.isArray(s.players)||s.players.length!==22)return;m.lastSeq=s.seq;
  const g=m.scene;g.seconds=s.time;g.score=s.score;Object.assign(g.ball,s.ball);for(let i=0;i<22;i++)Object.assign(g.players[i],s.players[i]);
  g.active=s.active[m.room.side];g.restart=s.restart;g.goalFlow=s.goalFlow;g.celebrationTimer=s.celebrationTimer;g.lastGoalScorer=s.lastGoalScorer;g.lastGoalTeam=s.lastGoalTeam;g.goalStyle=s.goalStyle;g.replayData=s.replayTeam==null?null:{team:s.replayTeam};g.setpieceFlightCam=s.setpieceFlightCam;g.goalNetTarget=s.goalNetTarget;g.finesseTrail=s.finesseTrail||[];
  g.cameraX=Number.isFinite(s.cameraX)?s.cameraX:g.cameraX;g.cameraZ=Number.isFinite(s.cameraZ)?s.cameraZ:g.cameraZ;
  const minute=Math.max(0,Math.min(120,s.time/s.maxTime*90));$('v40-clock').textContent=String(Math.floor(minute)).padStart(2,'0')+':'+String(Math.floor((minute%1)*60)).padStart(2,'0');
  $('v40-score').textContent=s.score.join(' - ')+(s.shootout?' ('+s.shootout.score.join(':')+')':'');
  const p=g.players[g.active];$('v40-active').textContent=p?.info?.last?.toUpperCase()||'SPIELER';$('v40-stamina').style.width=clamp((p?.stamina||1)*100,0,100)+'%';
  let banner=s.shootout?'ELFMETERSCHIESSEN · '+(s.shootout.turn===m.room.side?'DEIN SCHUSS':'GEGNER'):s.goalFlow?'TOR · '+s.score.join(' : '):s.restart?(s.restart.team===m.room.side?'DEIN ':'GEGNER · ')+({kickoff:'ANSTOSS',penalty:'ELFMETER',freekick:'FREISTOSS',corner:'ECKE',throwin:'EINWURF',goalkick:'ABSTOSS'}[s.restart.type]||'STANDARD'):s.paused?'HALBZEIT':s.phase?.startsWith('extra')?'VERLÄNGERUNG':'LIVE · SERVER';
  $('v40-match-banner').textContent=banner;
  const own=s.restart?s.restart.team===m.room.side:g.ball.owner!==null&&g.players[g.ball.owner]?.team===m.room.side;
  const actions=$('v40-actions');if(actions.dataset.attack!==String(own)&&m.pointers.size===0){actions.dataset.attack=String(own);const list=own?[['pass','PASS','pass'],['through','THROUGH','through'],['shoot','SHOOT','shoot'],['sprint','SPRINT & SKILL','sprint']]:[['tackle','TACKLE','pass'],['switch','SWITCH','through'],['slide','SLIDE','shoot'],['second','2. VERTEIDIGER','sprint']];actions.innerHTML=list.map(([a,l,k])=>`<button class="act act-${k}" data-act="${a}">${l}</button>`).join('');}
 }
 function swipeFor(a,dx,dy){if(a==='shoot'){if(Math.abs(dx)>Math.abs(dy))return dx<-24?'left':'';return dy<-24?'up':dy>24?'down':'';}return Math.hypot(dx,dy)>30?(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy<0?'up':'down'):'';}
 function bindControls(m){
  const joy=$('v40-joy'),knob=$('v40-knob'),grid=$('v40-actions');
  const update=e=>{const r=joy.getBoundingClientRect(),max=Math.max(15,r.width*.38),dx=e.clientX-r.left-r.width/2,dz=e.clientY-r.top-r.height/2,n=Math.max(max,Math.hypot(dx,dz));m.input.x=dx/n;m.input.z=dz/n;knob.style.transform='translate('+m.input.x*max+'px,'+m.input.z*max+'px)';sendMove();};
  joy.onpointerdown=e=>{m.joy=e.pointerId;joy.setPointerCapture(e.pointerId);update(e);e.preventDefault();};
  joy.onpointermove=e=>{if(m.joy===e.pointerId)update(e);};
  const release=e=>{if(m.joy!==e.pointerId)return;m.joy=null;m.input.x=m.input.z=0;knob.style.transform='';sendMove();};
  joy.onpointerup=joy.onpointercancel=joy.onlostpointercapture=release;
  grid.onpointerdown=e=>{const b=e.target.closest('[data-act]');if(!b||m.ended)return;const a=b.dataset.act;b.setPointerCapture(e.pointerId);m.pointers.set(e.pointerId,{a,b,x:e.clientX,y:e.clientY,t:performance.now()});b.classList.add('pressed');if(a==='sprint')m.input.sprint=true;else if(a==='second')m.input.second=true;else if(a==='shoot'){m.shotStart=performance.now();$('v40-power').classList.remove('hidden');}else if(['tackle','slide','switch'].includes(a))action(a);sendMove();e.preventDefault();};
  const end=e=>{const o=m.pointers.get(e.pointerId);if(!o)return;m.pointers.delete(e.pointerId);o.b.classList.remove('pressed');const duration=performance.now()-o.t,swipe=swipeFor(o.a,e.clientX-o.x,e.clientY-o.y),valid=e.type==='pointerup';if(valid&&['shoot','pass','through'].includes(o.a))action(o.a,clamp(duration/(o.a==='shoot'?1100:1250),.16,1),swipe);if(o.a==='sprint'){m.input.sprint=false;if(valid&&(duration<260||swipe))action('skill',.5,swipe);}if(o.a==='second')m.input.second=false;if(o.a==='shoot'){m.shotStart=null;$('v40-power').classList.add('hidden');}sendMove();};
  grid.onpointerup=grid.onpointercancel=grid.onlostpointercapture=end;
 }
 function keyboardMove(m){const k=m.keys;m.input.x=(k.has('KeyD')||k.has('ArrowRight')?1:0)-(k.has('KeyA')||k.has('ArrowLeft')?1:0);m.input.z=(k.has('KeyS')||k.has('ArrowDown')?1:0)-(k.has('KeyW')||k.has('ArrowUp')?1:0);m.input.sprint=k.has('ShiftLeft')||k.has('ShiftRight');sendMove();}
 window.addEventListener('keydown',e=>{const m=S.match;if(!m||m.ended||e.target?.matches?.('input,textarea'))return;m.keys.add(e.code);keyboardMove(m);if(!e.repeat){const a={KeyJ:'pass',KeyK:'through',KeyU:'switch',KeyM:'tackle',KeyN:'slide',KeyI:'skill'}[e.code];if(a)action(a,.55,a==='skill'?'right':'');if(e.code==='KeyL'){m.shotStart=performance.now();$('v40-power').classList.remove('hidden');}}if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();},true);
 window.addEventListener('keyup',e=>{const m=S.match;if(!m)return;m.keys.delete(e.code);keyboardMove(m);if(e.code==='KeyL'&&m.shotStart!==null){action('shoot',clamp((performance.now()-m.shotStart)/1100,.16,1));m.shotStart=null;$('v40-power').classList.add('hidden');}},true);
 window.addEventListener('blur',resetInputs);document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInputs();});
 function showResult(data){
  const m=S.match;if(!m||m.ended)return;m.ended=true;m.scene?.stop();resetInputs();
  const end=document.createElement('div');end.className='v40-result';end.innerHTML=`<section class="v40-card"><small>LEGACY 27 · ONLINE</small><h1>${data.abandon?'MATCH ABGEBROCHEN':'ABPFIFF'}</h1><div class="v40-big">${esc((data.score||m.scene?.score||[0,0]).join(' : '))}</div>${data.shootout?'<p>Elfmeterschießen: '+esc(data.shootout.join(':'))+'</p>':''}<p>${data.abandon?'Keine kompetitive Wertung.':'Ergebnis serverseitig verarbeitet.'}</p><button class="v40-btn primary" id="v40-return">ZUM MENÜ</button></section>`;$('v40-match').append(end);$('v40-return').onclick=()=>{stopMatch();open(m.room.mode==='rivals'?'rivals':m.room.mode==='friendly'?'connect':'champions');};
 }
 function stopMatch(){S.match?.scene?.stop();S.match=null;$('v40-match')?.remove();document.body.style.overflow='';$('v40-connect').hidden=false;refreshPresence();}
 window.LegacyV40={open,busy:()=>!!S.match||S.queue||S.preparing||S.claiming||S.invites.some(i=>i.sender===S.id)};
 setInterval(()=>{if(S.connected){const activity=window.LegacyV40Local?.activity();if(activity){send({type:'activity',activity:{...activity,mode:activity.mode==='friendly'?'offlineFriendly':activity.mode}});}else send({type:'activity',activity:null});}},3000);
 setInterval(()=>{if(S.match&&!S.match.ended)sendMove();},80);
 setInterval(()=>{updateCountdowns();const prev=S.invites.length;S.invites=S.invites.filter(i=>Date.parse(i.expires_at)>Date.now());if(prev!==S.invites.length){refreshPresence();if(S.open&&S.tab==='connect'&&!S.queue&&!S.preparing)render();}const offline=window.LegacyV40Local?.inMatch();$('v40-connect').hidden=!!S.match||!!offline;if(S.open&&S.dash&&!S.queue&&!S.preparing&&!S.claiming&&Date.now()>=S.dash.period.nextReset){send({type:'dashboard'});S.dash=null;}},1000);
 connect();
})();
