(function clientMain(){
 'use strict';
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=v=>Number(v||0).toLocaleString('de-DE');
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const modeName=m=>({rivals:'Division Rivals',playoffs:'Champions Play-offs',finals:'Champions Finals',friendly:'Online-Freundschaftsspiel',squad:'Squad Battles',training:'Trainingsarena',offlineFriendly:'Offline-Freundschaftsspiel'}[m]||'Match');
 const S={ws:null,connected:false,id:null,name:'',config:null,dash:null,friends:[],invites:[],recent:[],search:[],query:'',tab:'rivals',socialTab:'friends',open:false,queue:false,preparing:false,match:null,notice:'',reconnect:1000,retry:null,claiming:false};
 const root=document.createElement('div');root.id='v40-ui';root.innerHTML=`<button id="v40-connect" aria-label="LEGACY CONNECT"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="7" r="3.2"/><path d="M3 20v-3a7 7 0 0 1 14 0v3M17 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/></svg><b id="v40-count">0</b><span id="v40-badge"></span></button><button id="v40-alert" hidden></button><div id="v40-backdrop" hidden><section id="v40-panel" role="dialog" aria-modal="true"><div class="v40-head"><div><small>LEGACY 27 · V40.1</small><h2>THE COMPETITIVE ERA</h2></div><button data-v40-close aria-label="Schließen">×</button></div><nav id="v40-tabs"></nav><div id="v40-message"></div><main id="v40-content"></main></section></div>`;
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
  socket.onclose=e=>{if(S.ws!==socket)return;S.connected=false;S.queue=false;S.preparing=false;S.claiming=false;notice('Verbindung getrennt – Wiederverbindung läuft.');if(S.match){S.match.replica?.connection(false);resetInputs();}if(S.open)render();clearTimeout(S.retry);if(e.code===1000&&e.reason==='New connection'){notice('Online-Verbindung ist in einem anderen Tab aktiv. Lade diese Seite neu, um sie zu übernehmen.');return;}S.retry=setTimeout(connect,S.reconnect);S.reconnect=Math.min(10000,S.reconnect*2);};
  socket.onerror=()=>{};
 }
 function handle(m){
  switch(m.type){
   case 'hello':S.connected=true;S.reconnect=1000;S.id=m.id;S.name=m.name;S.config=m.config;send({type:'parity'});notice('');if(S.match&&!m.resume){stopMatch();open('rivals');notice('Das vorherige Match ist beendet. Prüfe deinen Fortschritt.');}send({type:'dashboard'});if(S.open)render();break;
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
  try{await window.LegacyV42?.prepare();window.LegacyV40Local?.save();const revision=await window.__legacyV40Flush();if(token!==preparation)return;S.preparing=false;await action(revision);}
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
 function resetInputs(){S.match?.replica?.reset();}
 function startMatch(room){
  if(S.match?.room.id===room.id){S.match.room=room;S.match.replica?.connection(true);return;}
  stopMatch();S.open=false;$('v40-backdrop').hidden=true;$('v40-connect').hidden=true;$('v40-alert').hidden=true;
  const m={room,replica:null,ended:false};S.match=m;
  const own=room.squads[room.side],opponent=room.squads[1-room.side];
  const returnMenu=()=>{stopMatch();open(room.mode==='rivals'?'rivals':room.mode==='friendly'?'connect':'champions');};
  const online={home:own.players,away:opponent.players,formation:own.formation,minutes:room.minutes||2,waiting:!!room.waiting,opponentName:room.names[1-room.side],label:modeName(room.mode).toUpperCase(),
   attach(scene,ui){m.replica=window.LegacyParity.createReplica(scene,room,send,{...ui,returnMenu});},
   half(){m.replica?.half();},result(data){m.replica?.finish(data);}
  };
  try{const game=window.LegacyV40Local.start(online);if(!game||!m.replica)throw Error('Originales Match konnte nicht gestartet werden');}
  catch(e){notice(e.message);console.error(e);m.replica?.dispose();window.LegacyV40Local?.stop();S.match=null;$('v40-connect').hidden=false;open('rivals');}
 }
 function applySnapshot(s){S.match?.replica?.apply(s);}
 function showResult(data){if(!S.match||S.match.ended)return;S.match.ended=true;S.match.replica?.finish(data);}
 function stopMatch(){const m=S.match;S.match=null;if(m){m.replica?.dispose();window.LegacyV40Local?.stop();}$('v40-connect').hidden=false;refreshPresence();}
 window.LegacyV40={open,busy:()=>!!S.match||S.queue||S.preparing||S.claiming||S.invites.some(i=>i.sender===S.id)};
 setInterval(()=>{if(S.connected){const activity=window.LegacyV40Local?.activity();if(activity){send({type:'activity',activity:{...activity,mode:activity.mode==='friendly'?'offlineFriendly':activity.mode}});}else send({type:'activity',activity:null});}},3000);
 setInterval(()=>{if(S.match&&!S.match.ended)S.match.replica?.poll();},35);
 setInterval(()=>{updateCountdowns();const prev=S.invites.length;S.invites=S.invites.filter(i=>Date.parse(i.expires_at)>Date.now());if(prev!==S.invites.length){refreshPresence();if(S.open&&S.tab==='connect'&&!S.queue&&!S.preparing)render();}const offline=window.LegacyV40Local?.inMatch();$('v40-connect').hidden=!!S.match||!!offline;if(S.open&&S.dash&&!S.queue&&!S.preparing&&!S.claiming&&Date.now()>=S.dash.period.nextReset){send({type:'dashboard'});S.dash=null;}},1000);
 connect();
})();
