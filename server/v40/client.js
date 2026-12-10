(function clientMain(){
 'use strict';
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=v=>Number(v||0).toLocaleString('de-DE');
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const modeName=m=>({rivals:'Division Rivals',playoffs:'Champions Play-offs',finals:'Champions Finals',friendly:'Online-Freundschaftsspiel',squad:'Squad Battles',draft:'Offline-Draft',training:'Trainingsarena',offlineFriendly:'Offline-Freundschaftsspiel'}[m]||'Match');
 const S={ws:null,connected:false,id:null,name:'',config:null,dash:null,friends:[],invites:[],recent:[],search:[],query:'',tab:'rivals',socialTab:'friends',open:false,queue:false,preparing:false,match:null,notice:'',reconnect:1000,retry:null,claiming:false,serverOffset:null,spectatorAllowed:false,spectatorDemand:null,spectatorCount:0};
 // Separate mounted surfaces; the shared socket is transport only.
 const root=document.createElement('div');root.id='v40-ui';root.innerHTML=`<button id="v40-connect" aria-label="LEGACY CONNECT"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="7" r="3.2"/><path d="M3 20v-3a7 7 0 0 1 14 0v3M17 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/></svg><b id="v40-count">0</b><span id="v40-badge"></span></button><button id="v40-alert" hidden></button>`;
 const titles={rivals:'DIVISION RIVALS',champions:'LEGACY CHAMPIONS',connect:'LEGACY CONNECT'};
 const surfaces={};
 for(const mode of Object.keys(titles)){
  const backdrop=document.createElement('div');backdrop.id='v433-'+mode+'-screen';backdrop.className='v40-backdrop';backdrop.hidden=true;
  const panel=document.createElement('section');panel.id='v433-'+mode+'-panel';panel.className='v40-panel';panel.dataset.mode=mode;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','v433-'+mode+'-title');
  panel.innerHTML=`<div class="v40-head"><div><small>LEGACY 27 · V43.6</small><h2 id="v433-${mode}-title">${titles[mode]}</h2></div><button data-v40-close aria-label="Schließen">×</button></div><div class="v40-message" role="status"></div><main class="v40-content"></main>`;
  backdrop.append(panel);root.append(backdrop);
  surfaces[mode]={backdrop,panel,content:panel.querySelector('.v40-content'),message:panel.querySelector('.v40-message')};
 }
 const privacy=document.createElement('label');privacy.id='v481-privacy-setting';privacy.hidden=true;privacy.innerHTML='<input type="checkbox" data-v481-permission> <span>Freunden das Zuschauen erlauben</span>';root.append(privacy);document.body.append(root);
 const privacyKey=()=> 'legacy27-spectator:'+S.id;
 function spectatorPreference(allowed){S.spectatorAllowed=!!allowed;try{localStorage.setItem(privacyKey(),String(S.spectatorAllowed));}catch{}send({type:'spectator-preference',allowed:S.spectatorAllowed});privacy.querySelector('input').checked=S.spectatorAllowed;if(S.open&&S.tab==='connect')render();}
 function spectatorCount(count){S.spectatorCount=Math.max(0,Math.min(4,Number(count)||0));const root=document.getElementById('match-root');if(!root)return;let n=document.getElementById('v481-viewers');if(!n){n=document.createElement('span');n.id='v481-viewers';root.append(n);}n.hidden=!S.spectatorCount;n.textContent='Zuschauer: '+S.spectatorCount;}
 const homeView=()=>!window.LegacyV42Host?.view||window.LegacyV42Host.view()==='home';
 function syncFriendButton(){ $('v40-connect').hidden=!!S.match||!!window.LegacyV40Local?.inMatch()||S.open||!homeView();privacy.hidden=!S.connected||S.open||!!S.match||window.LegacyV42Host?.view?.()!=='settings';privacy.querySelector('input').checked=S.spectatorAllowed; }
 function hideSurfaces(){for(const v of Object.values(surfaces)){v.backdrop.hidden=true;v.content.replaceChildren();v.message.textContent='';}syncFriendButton();}
 function matchMenu(mode){return mode==='rivals'?'rivals':mode==='friendly'?'connect':'champions';}
 function send(data,force=false){if(!S.connected||S.ws?.readyState!==1){notice('Online-Verbindung wird hergestellt.');return false;}if(data.type==='controls'&&!force&&S.ws.bufferedAmount>2048)return false;S.ws.send(JSON.stringify(data));return true;}
 function notice(s){S.notice=String(s||'');if(S.open)surfaces[S.tab].message.textContent=S.notice;}
 function open(tab='rivals',socialTab){
  if(S.match)return;
  if(!['rivals','champions','connect'].includes(tab)||S.queue||S.preparing||S.claiming)return;S.tab=tab;if(socialTab)S.socialTab=socialTab;S.open=true;hideSurfaces();surfaces[tab].backdrop.hidden=false;syncFriendButton();render();
  if(S.connected)send({type:tab==='connect'?'social':'dashboard'});
 }
 function close(){if(S.queue||S.preparing||S.claiming)return;S.open=false;hideSurfaces();}
 function showStatus(live){
  if(!live||live.status==='offline')return 'OFFLINE';
  if(live.status==='playing')return 'IM SPIEL – '+(live.names?live.names.join(' – ')+' · ':'')+modeName(live.mode)+' – '+(live.score||[0,0]).join(':')+' – '+Math.floor(live.minute||0)+'. Minute';
  return 'ONLINE – Hauptmenü';
 }
 function statusClass(live){return live?.status==='playing'?'playing':live?.status==='online'?'online':'offline';}
 function refreshPresence(){
  const friends=S.friends.filter(f=>f.state==='accepted'),online=friends.filter(f=>f.live?.status!=='offline'&&f.live?.status).length;
  $('v40-count').textContent=String(online);
  const incoming=S.friends.filter(f=>f.state==='pending'&&f.requester!==S.id).length+S.invites.filter(i=>i.recipient===S.id).length;
  $('v40-badge').textContent=incoming?String(incoming):'';
  const invite=S.invites.find(i=>i.recipient===S.id);
  $('v40-alert').hidden=true;$('v40-connect').title=invite?'Spieleinladung von '+invite.sender_name:'LEGACY CONNECT';
  $('v40-alert').textContent=invite?'Spieleinladung von '+invite.sender_name+' – öffnen':'';
  for(const node of root.querySelectorAll('[data-v40-live]')){const f=S.friends.find(x=>x.id===node.dataset.v40Live);node.className='v40-live '+statusClass(f?.live);node.textContent=showStatus(f?.live);}
  for(const node of root.querySelectorAll('[data-v481-watch]')){const f=S.friends.find(x=>x.id===node.dataset.target);node.hidden=!f?.live?.watchable;}
 }
 function connect(){
  if(S.ws&&S.ws.readyState<2)return;
  const protocol=location.protocol==='https:'?'wss:':'ws:';
  const socket=new WebSocket(protocol+'//'+location.host+'/v40/ws');S.ws=socket;
  socket.onmessage=e=>{if(S.ws!==socket)return;let m;try{m=JSON.parse(e.data);}catch{return;}handle(m);};
  socket.onclose=e=>{if(S.ws!==socket)return;S.spectatorDemand=null;spectatorCount(0);S.connected=false;S.queue=false;S.preparing=false;S.claiming=false;notice('Verbindung getrennt – Wiederverbindung läuft.');if(S.match){S.match.replica?.connection(false);resetInputs();}if(S.open)render();clearTimeout(S.retry);if(e.code===1000&&e.reason==='New connection'){notice('Online-Verbindung ist in einem anderen Tab aktiv. Lade diese Seite neu, um sie zu übernehmen.');return;}S.retry=setTimeout(connect,S.reconnect);S.reconnect=Math.min(10000,S.reconnect*2);};
  socket.onerror=()=>{};
 }
 function handle(m){
  switch(m.type){
   case 'hello':S.connected=true;S.reconnect=1000;S.id=m.id;S.name=m.name;S.config=m.config;send({type:'parity',netVersion:window.LegacyParity?.unpack?1:0});notice('');try{S.spectatorAllowed=localStorage.getItem(privacyKey())==='true';}catch{S.spectatorAllowed=false;}send({type:'spectator-preference',allowed:S.spectatorAllowed});if(S.match?.room.spectator){stopMatch();open('connect','friends');notice('Zuschauerverbindung getrennt. Du kannst erneut beitreten.');}if(S.match&&!m.resume){const mode=matchMenu(S.match.room.mode);stopMatch();if(mode!=='connect')open(mode);else close();notice('Das vorherige Match ist beendet. Prüfe deinen Fortschritt.');}send({type:'dashboard'});if(S.open)render();break;
   case 'pong':if(Number.isFinite(m.stamp)&&S.match?.replica)S.match.replica.noteRTT?.(performance.now()-m.stamp);break;
   case 'dashboard':if(Number.isFinite(m.serverNow))S.serverOffset=m.serverNow-Date.now();S.dash=m.data;if(S.open&&S.tab!=='connect'&&!S.claiming)render();else updateCountdowns();break;
   case 'social':S.friends=m.friends||[];S.invites=m.invites||[];S.recent=m.recent||[];refreshPresence();if(S.open&&S.tab==='connect')render();break;
   case 'presence':for(const p of m.friends||[]){const f=S.friends.find(x=>x.id===p.id);if(f)f.live=p.live;}refreshPresence();break;
   case 'search':S.search=m.results||[];if(S.open&&S.tab==='connect')render();break;
   case 'queue':S.queue=!!m.active;S.preparing=false;if(m.timeout)notice('Kein Gegner gefunden. Suche erneut.');if(S.open)render();break;
   case 'spectator-preference':S.spectatorAllowed=m.allowed===true;break;
   case 'spectator-start':if(!S.match&&!window.LegacyV40Local?.inMatch()){startMatch({...m.room,spectator:true});spectatorCount(m.count);}else send({type:'spectator-leave'});break;
   case 'spectator-frame':if(S.match?.room.spectator&&S.match.room.id===m.id)applySnapshot(window.LegacyParity.unpack(m.data));break;
   case 'spectator-end':if(S.match?.room.spectator&&S.match.room.id===m.id)showResult(m.data);break;
   case 'spectator-closed':if(S.match?.room.spectator){stopMatch();open('connect','friends');notice(m.reason);}break;
   case 'spectator-count':spectatorCount(m.count);break;
   case 'spectator-demand':if(m.active){S.spectatorDemand={id:m.id,mode:m.mode,source:null};publishSpectator();}else S.spectatorDemand=null;break;
   case 'match':S.queue=false;S.preparing=false;startMatch(m.room);break;
   case 'kit-update':if(S.match?.room.id===m.matchId&&S.match.room.kitPending){S.match.room.kit=m.kit;window.LegacyCustomization?.onlineUpdate(m.kit);}break;
   case 'kit-final':if(S.match?.room.id===m.matchId){const room={...S.match.room,kit:m.kit,kitPending:false,waiting:false};window.LegacyCustomization?.closeSelection();S.match=null;startMatch(room);}break;
   case 'snapshot':applySnapshot(window.LegacyParity?.unpack?.(m.data)??m.data);break;
   case 'result':showResult(m.data);break;
   case 'claimed':S.claiming=false;location.reload();break;
   case 'error':S.preparing=false;S.claiming=false;notice(m.message);if(S.open)render();break;
  }
 }
 const btn=(label,action,attrs='',cls='')=>`<button class="v40-btn ${cls}" data-v40-action="${action}" ${attrs}>${esc(label)}</button>`;
 const deadline=(time)=>`<span class="v40-countdown" data-deadline="${Number(time)}">—</span>`;
 function grants(){const list=(S.dash?.rewards||[]).filter(r=>S.tab==='rivals'?r.kind==='rivals':r.kind==='playoffs'||r.kind==='finals');return `<section class="v40-card"><h3>BELOHNUNGEN ABHOLEN</h3>${list.length?list.map(r=>`<div class="v40-row"><span>${esc(modeName(r.kind))} · ${esc(r.period)} · ${fmt(r.coins)} Coins</span>${btn('Abholen','claim',`data-kind="${esc(r.kind)}" data-period="${esc(r.period)}"`)}</div>`).join(''):'<p>Keine ausstehenden Belohnungen.</p>'}</section>`;}
 function shield(label,division=0,kind='rivals'){
 const colors=['#212737','#671e2e','#722b35','#7b3b33','#784c29','#5f4531','#4a5667','#35545c','#414c65','#4f4641','#51453c'];
 const fill=kind==='champions'?'#6c222e':colors[division]||colors[0],rim=division>6&&kind==='rivals'?'#cfbd9d':'#efd18a';
 return `<svg class="v433-shield" viewBox="0 0 100 116" role="img" aria-label="${esc(label)}"><path d="M50 4 91 19 88 68 Q83 94 50 112 17 94 12 68L9 19Z" fill="#141619" stroke="${rim}" stroke-width="4"/><path d="M50 12 83 25 80 67 Q75 88 50 103 25 88 20 67L17 25Z" fill="${fill}" stroke="${rim}" stroke-width="1.5"/><path d="M23 32 77 32M30 80 70 80" stroke="${rim}" stroke-width="1.4" opacity=".8"/><path d="M50 16 54 23 62 24 56 29 57 34 50 30 43 34 44 29 38 24 46 23Z" fill="${rim}"/><text x="50" y="69" fill="#fff3d3" text-anchor="middle" font-family="Arial Narrow, sans-serif" font-size="${String(label).length>3?19:31}" font-weight="900">${esc(label)}</text><path d="M38 85 50 93 62 85" fill="none" stroke="${rim}" stroke-width="2"/></svg>`;
}
 function coinReward(coins,label){
 return `<div class="v433-reward"><div class="v433-coin-art" aria-hidden="true"><span>27</span><i></i><b>27</b></div><div><small>${esc(label)}</small><strong>${fmt(coins)} <em>COINS</em></strong></div></div>`;
}
 function track(nodes,value,max){
 const pct=clamp(value/Math.max(1,max)*100,0,100);
 return `<div class="v433-track" style="--progress:${pct}%"><div class="v433-rail"><i></i><b class="v433-current" style="left:${pct}%" aria-label="Aktueller Fortschritt"></b>${nodes.map(x=>`<div class="v433-stop ${x.at<=value?'reached':''}" style="left:${clamp(x.at/Math.max(1,max)*100,0,100)}%"><span>${x.badge||''}</span><small>${esc(x.label)}</small></div>`).join('')}</div></div>`;
}
 function rivals(){
 const d=S.dash,c=S.config?.rivals;if(!d||!c)return '<p>Serverfortschritt wird geladen.</p>';
 const p=d.profile,w=d.week,elite=p.division===0,n=elite?0:c.stages[10-p.division],wins=c.weeklyWins,rewards=c.weeklyCoins[10-w.bestDivision],tier=w.wins>=wins[1]?1:w.wins>=wins[0]?0:-1,target=tier===-1?wins[0]:wins[1],reward=rewards[tier===-1?0:1];
 const season=window.LegacyV42Host?.season?.();
 const seasonBlock=season?`<div class="v433-season"><h3>SEASON 1 · FORGOTTEN BALLERS</h3><small>Vereins-Season · Level ${fmt(season.level)}/30</small><strong>${fmt(season.xp)} XP</strong>${shield('★',4)}<small>Season endet in <span data-s46-clock="${season.endsAt}">${window.__legacyV46?.remaining(season.endsAt)||deadline(season.endsAt)}</span></small></div>`:'<div class="v433-season"><h3>RIVALS-WOCHE</h3><small>Wochenreset in ${deadline(d.period.nextReset)}</small></div>';
 const nodes=elite?[]:Array.from({length:n+1},(_,x)=>({at:x,label:x===n?'AUFSTIEG':x===0?'START':x%c.checkpointEvery===0?'CHECKPOINT':'',badge:x===0?shield(p.division,p.division):x===n?shield(p.division===1?'ELITE':p.division-1,p.division-1):x%c.checkpointEvery===0?'<i class="v433-check">◆</i>':'<i class="v433-dot"></i>'}));
 return `<div class="v433-layout rivals"><aside class="v433-left">${btn('PLAY RIVALS','queue','data-mode="rivals"','v433-play')}${shield(elite?'ELITE':p.division,p.division)}${seasonBlock}</aside><section class="v433-stage"><div class="v433-watermark" aria-hidden="true">L27</div><h1>${elite?'ELITE DIVISION':'DIVISION '+p.division} PROGRESS</h1><div class="v433-main">${coinReward(reward,tier===1?'WOCHENBELOHNUNG ERREICHT':tier===0?'NÄCHSTE WOCHENBELOHNUNG':'WOCHENBELOHNUNG')}<div class="v433-stats"><h2>${tier===1?'UPGRADE':tier===0?'BASIS':'DIVISION '+(elite?'ELITE':p.division)}</h2><p>WÖCHENTLICHE BELOHNUNG</p><div class="v433-winrow"><div class="v433-ring" style="--ring:${clamp(w.wins/target*100,0,100)}%"><small>SIEGE</small><b>${w.wins}/${target}</b></div><div><strong>${tier===1?'Maximale Wochenstufe erreicht':'Noch '+Math.max(0,target-w.wins)+' Siege bis zur Belohnung'}</strong><p>Auszahlung in ${deadline(d.period.nextReset)}</p></div></div><small>Basis: ${fmt(rewards[0])} · Upgrade: ${fmt(rewards[1])} Coins</small></div></div><div class="v433-progress-caption"><span>${elite?'SKILL RATING '+fmt(p.rating):'ETAPPE '+p.stage+'/'+n+' · CHECKPOINT '+p.checkpoint}</span><span>${p.streak} SIEGE IN FOLGE${p.streak>=c.streakMultiplierFrom?' · 2× FORTSCHRITT':''}</span></div>${elite?`<div class="v433-elite">${shield('ELITE',0)} <strong>${fmt(p.rating)}</strong><small>SKILL RATING</small></div>`:track(nodes,p.stage,n)}<small class="v433-footnote">${fmt(p.qualification)} / ${fmt(S.config.champions.entryPoints)} Champions-Qualifikationspunkte</small></section></div>${grants()}`;
}
 function champions(){
 const d=S.dash,c=S.config?.champions;if(!d||!c)return '<p>Serverfortschritt wird geladen.</p>';
 const e=d.entry,p=e.playoffs,f=e.finals,period=d.period,qualified=e.entered&&p.finished&&p.points>=c.playoffs.qualificationScore;
 const phase=!e.entered?'qualification':qualified?'finals':'playoffs',final=phase==='finals',qual=phase==='qualification',cfg=final?c.finals:c.playoffs;
 const value=qual?d.profile.qualification:final?f.points:p.points;
 const nodes=qual?[{at:0,label:'START',badge:shield('Q',0,'champions')},{at:c.entryPoints,label:'PLAY-OFFS',badge:shield('✓',0,'champions')}]:final?[{at:0,label:'START',badge:'<i class="v433-dot"></i>'},...[...c.finals.ranks].reverse().map(r=>({at:r.points,label:r.points+' P',badge:shield(r.name,0,'champions'),coins:r.coins,name:r.name}))]:[{at:0,label:'START',badge:shield('III',0,'champions'),coins:c.playoffs.rewardCoins[0]},{at:12,label:'12 P',badge:shield('II',0,'champions'),coins:c.playoffs.rewardCoins[1]},{at:c.playoffs.qualificationScore,label:c.playoffs.qualificationScore+' P',badge:shield('I',0,'champions'),coins:c.playoffs.rewardCoins[2]}];
 const next=nodes.find(x=>x.at>value),current=[...nodes].reverse().find(x=>x.at<=value),max=nodes.at(-1).at;
 const remaining=qual?null:Math.max(0,cfg.games-(final?f.games:p.games));
 const label=qual?'CHAMPIONS QUALIFICATION':final?'CHAMPIONS FINALS':'CHAMPIONS PLAY-OFFS';
 const canFinal=qualified&&period.finalsOpen&&!f.finished&&remaining>0;
 const play=qual?btn('PLAY LEGACY CHAMPIONS','enter',value<c.entryPoints?'disabled':'','v433-play'):btn('PLAY LEGACY CHAMPIONS','queue',`data-mode="${final?'finals':'playoffs'}" ${(final?!canFinal:p.finished||!remaining)?'disabled':''}`,'v433-play');
 const earned=qual?null:final?d.rank?.coins:current?.coins;
 return `<div class="v433-layout champions"><aside class="v433-left">${play}${shield(final?d.rank?.name||'—':qual?'Q':p.points>=c.playoffs.qualificationScore?'I':p.points>=12?'II':'III',0,'champions')}<div class="v433-season"><h3>${qual?'QUALIFIKATION':qualified?'FINALS QUALIFIZIERT':p.finished?'NICHT QUALIFIZIERT':'PLAY-OFFS'}</h3>${remaining===null?`<strong>${fmt(value)}/${fmt(c.entryPoints)}</strong><small>Qualifikationspunkte</small>`:`<strong>${remaining}</strong><small>Spiele verbleibend</small>`}<small>${period.finalsOpen?'Wettbewerbsende':'Finals beginnen'} in ${deadline(period.finalsOpen?period.finalsEnd:period.finalsStart)}</small></div></aside><section class="v433-stage"><div class="v433-watermark" aria-hidden="true">L27</div><div class="v433-heading"><h1>${label}</h1><small>${period.finalsOpen?'FINALS ENDEN':'FINALS BEGINNEN'} · ${deadline(period.finalsOpen?period.finalsEnd:period.finalsStart)}</small></div><p class="v433-intro">${qual?'Sammle Qualifikationspunkte in Division Rivals.':final?'Spiele um höhere Ränge und die tatsächlichen Coin-Belohnungen.':'Sammle Punkte für höhere Belohnungen und einen Platz in den Finals.'}</p><div class="v433-main"><div class="v433-champ-score">${shield(final?d.rank?.name||'—':qual?'Q':p.points>=c.playoffs.qualificationScore?'I':p.points>=12?'II':'III',0,'champions')}<div><strong>${fmt(value)}${next?'/'+fmt(next.at):''}</strong><small>${next?fmt(Math.max(0,next.at-value))+' Punkte bis zur nächsten Stufe':'Höchste Stufe erreicht'}</small>${qual?'':`<strong>${remaining}</strong><small>Spiele verbleibend · ${final?f.wins:p.wins} S / ${final?f.losses:p.losses} N</small>`}</div></div>${qual?'<div class="v433-stats"><h2>PLAY-OFFS</h2><p>Teilnahme nach Erreichen der Qualifikationspunkte.</p></div>':coinReward(next?.coins??earned??0,next?'NÄCHSTE BELOHNUNG':'ERREICHTE BELOHNUNG')}</div>${track(nodes,value,max)}<div class="v433-progress-caption"><span>${qual?'QUALIFIKATIONSFORTSCHRITT':final?'RANG '+(d.rank?.name||'—'):'PLAY-OFF-FORTSCHRITT'}</span><span>${earned!==null?'Aktuell '+fmt(earned??0)+' Coins':''}</span></div>${e.entered&&!p.finished&&p.points>=c.playoffs.qualificationScore?btn('Play-offs abschließen','finishPlayoffs'):''}</section></div>${grants()}`;
}
 function person(f,actions){return `<div class="v40-person"><div class="v40-avatar">${esc(f.name?.slice(0,1).toUpperCase()||'?')}</div><div class="v40-person-text"><b>${esc(f.name)}</b>${f.state==='accepted'?`<small data-v40-live="${esc(f.id)}" class="v40-live ${statusClass(f.live)}">${esc(showStatus(f.live))}</small>`:''}</div><div class="v40-actions">${actions}</div></div>`;}
 function social(){
  const tabs=[['friends','Freunde'],['requests','Anfragen'],['search','Spielersuche'],['invites','Einladungen'],['recent','Kürzlich getroffen']];
  let content='';
  const fbtn=(f,action,label)=>btn(label,'friend',`data-target="${esc(f.id)}" data-operation="${action}"`);
  if(S.socialTab==='friends')content=S.friends.filter(f=>f.state==='accepted').map(f=>person(f,btn('ZUSCHAUEN','spectate',`data-v481-watch data-target="${esc(f.id)}" ${f.live?.watchable?'':'hidden'}`,'primary')+btn('Einladen','invite',`data-target="${esc(f.id)}"`)+fbtn(f,'remove','Entfernen'))).join('')||'<p>Noch keine Freunde.</p>';
  if(S.socialTab==='requests')content=S.friends.filter(f=>f.state==='pending').map(f=>person(f,f.requester===S.id?fbtn(f,'cancel','Zurückziehen'):fbtn(f,'accept','Annehmen')+fbtn(f,'decline','Ablehnen'))).join('')||'<p>Keine offenen Anfragen.</p>';
  if(S.socialTab==='search')content=`<form id="v40-search-form"><input id="v40-search" value="${esc(S.query)}" placeholder="Benutzername (mind. 3 Zeichen)" minlength="3" maxlength="22" required><button class="v40-btn primary" type="submit">Suchen</button></form>${S.search.map(f=>person(f,S.friends.some(x=>x.id===f.id)?'<small>Bereits hinzugefügt / angefragt</small>':fbtn(f,'request','Hinzufügen'))).join('')}`;
  if(S.socialTab==='recent')content=S.recent.map(f=>person(f,S.friends.some(x=>x.id===f.id)?'<small>Bereits hinzugefügt / angefragt</small>':fbtn(f,'request','Hinzufügen'))).join('')||'<p>Noch keine kürzlich getroffenen Spieler.</p>';
  if(S.socialTab==='invites')content=S.invites.map(i=>`<div class="v40-row"><span>${i.recipient===S.id?'Von '+esc(i.sender_name):'An '+esc(i.recipient_name)} · ${deadline(Date.parse(i.expires_at))}</span><div>${i.recipient===S.id?btn('Annehmen','inviteResponse',`data-invite="${esc(i.id)}" data-operation="accept"`,'primary')+btn('Ablehnen','inviteResponse',`data-invite="${esc(i.id)}" data-operation="decline"`):btn('Zurückziehen','inviteResponse',`data-invite="${esc(i.id)}" data-operation="cancel"`)}</div></div>`).join('')||'<p>Keine offenen Spieleinladungen.</p>';
  return `<section class="v40-hero connect"><small>DEIN NETZWERK · LIVE</small><h1>LEGACY CONNECT</h1><p>${S.friends.filter(f=>f.state==='accepted').length} Freunde · ${$('v40-count').textContent} online</p></section><section class="v40-card"><label><input type="checkbox" data-v481-permission ${S.spectatorAllowed?'checked':''}> Freunden das Zuschauen erlauben</label><small> Online müssen beide Spieler zustimmen. Übertragung 8 Sekunden verzögert.</small></section><nav class="v40-social-tabs">${tabs.map(([k,label])=>btn(label,'socialTab',`data-tab="${k}"`,S.socialTab===k?'primary':'')).join('')}</nav><section class="v40-card">${content}</section>`;
 }
 function render(){
  if(!S.open)return;const content=surfaces[S.tab].content;
  if(!S.connected){content.innerHTML='<section class="v40-card"><h3>ONLINE-VERBINDUNG</h3><p>Der Server ist noch nicht verbunden. Verbindung wird automatisch wiederhergestellt.</p></section>';notice(S.notice);return;}
  if(S.queue||S.preparing){content.innerHTML=`<section class="v40-searching"><div class="v40-spinner"></div><h1>${S.preparing?'SPIELSTAND WIRD GESPEICHERT':'GEGNER WIRD GESUCHT'}</h1><p>Nur echte Spieler – keine künstlichen Gegner.</p>${btn('Suche abbrechen','cancel')}</section>`;}
  else content.innerHTML=S.tab==='rivals'?rivals():S.tab==='champions'?champions():social();
  notice(S.notice);updateCountdowns();
 }
 function updateCountdowns(){for(const el of root.querySelectorAll('[data-deadline]')){if(S.serverOffset===null){el.textContent='—';continue;}const left=Math.max(0,Math.floor((Number(el.dataset.deadline)-(Date.now()+S.serverOffset))/1000));const d=Math.floor(left/86400),h=Math.floor(left/3600)%24,m=Math.floor(left/60)%60,s=left%60;el.textContent=(d?d+' T ':'')+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');}}
 let preparation=0;
 async function prepare(action){
  if(window.LegacyV40Local?.inMatch())return notice('Beende zuerst dein Offline-Match.');
  if(S.preparing||S.claiming)return;
  const token=++preparation;S.preparing=true;render();
  try{await window.LegacyV42?.prepare();window.LegacyV40Local?.save();let revision=await window.__legacyV40Flush();if(window.__legacyV42Enabled){const latest=await window.__legacyV42Refresh();revision=latest.revision;}if(token!==preparation)return;S.preparing=false;await action(revision);}
  catch(e){S.preparing=false;notice(e.message||'Deine Mannschaft konnte noch nicht vollständig gespeichert werden.');render();}
 }
 root.addEventListener('input',e=>{if(e.target.id==='v40-search')S.query=e.target.value;});
 root.addEventListener('submit',e=>{if(e.target.id==='v40-search-form'){e.preventDefault();S.query=$('v40-search').value;send({type:'search',name:S.query});}});
 root.addEventListener('click',e=>{
  if(e.target.closest('#v40-connect')){if(!homeView()||S.open||S.match)return;return open('connect',S.invites.some(i=>i.recipient===S.id)?'invites':'friends');}
  if(e.target.closest('#v40-alert'))return;
  if(e.target.closest('[data-v40-close]')||e.target.classList.contains('v40-backdrop'))return close();
  const b=e.target.closest('[data-v40-action]');if(!b||b.disabled)return;
  if(!S.open||!surfaces[S.tab].content.contains(b))return;
  const a=b.dataset.v40Action;const socialAction=['socialTab','friend','invite','inviteResponse','spectate'].includes(a);const competitiveAction=['queue','enter','finishPlayoffs','claim'].includes(a);if((socialAction&&S.tab!=='connect')||(competitiveAction&&S.tab==='connect'))return;notice('');
  if(a==='tab')return;
  if(a==='socialTab'){S.socialTab=b.dataset.tab;render();return;}
  if(a==='cancel'){preparation++;S.preparing=false;S.queue=false;send({type:'cancel'});render();return;}
  if(a==='queue'){void prepare(revision=>{S.queue=send({type:'queue',mode:b.dataset.mode,revision});render();});return;}
  if(a==='enter'||a==='finishPlayoffs')return send({type:a});
  if(a==='spectate'){if(S.queue||S.preparing||S.match||window.LegacyV40Local?.inMatch())return;return send({type:'spectator-join',target:b.dataset.target});}
  if(a==='friend')return send({type:'friend',target:b.dataset.target,action:b.dataset.operation});
  if(a==='invite'){void prepare(revision=>{send({type:'invite',target:b.dataset.target,revision});render();});return;}
  if(a==='inviteResponse'){
   const packet={type:'inviteResponse',id:b.dataset.invite,action:b.dataset.operation};
   if(packet.action==='accept')void prepare(revision=>{send({...packet,revision});render();});else send(packet);return;
  }
  if(a==='claim'){void prepare(revision=>{S.claiming=send({type:'claim',kind:b.dataset.kind,period:b.dataset.period,revision});notice('Belohnung wird auf dem Server verbucht …');render();});}
 });
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-match="v40-rivals"],[data-match="v40-champions"]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();open(b.dataset.match==='v40-champions'?'champions':'rivals');},true);
 document.addEventListener('keydown',e=>{const b=e.target.closest?.('[data-match="v40-rivals"],[data-match="v40-champions"]');if(b&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();open(b.dataset.match==='v40-champions'?'champions':'rivals');}},true);
 function resetInputs(){S.match?.replica?.reset();}
 function startMatch(room){
  if(S.match?.room.id===room.id&&S.match.replica){S.match.room=room;S.match.replica.connection(true);return;}
  if(room.kitPending){if(S.match?.room.id===room.id){S.match.room=room;window.LegacyCustomization?.onlineUpdate(room.kit);return;}stopMatch();S.open=false;hideSurfaces();S.match={room,replica:null,ended:false};syncFriendButton();const open=()=>{if(S.match?.room.id===room.id&&S.match.room.kitPending)window.LegacyCustomization?.online(S.match.room,id=>send({type:'kit',matchId:room.id,id}));};if(window.LegacyCustomization)open();else window.addEventListener('legacy-customization-ready',open,{once:true});return;}
  if(room.kit&&!window.LegacyCustomization){S.match={room,replica:null,ended:false};window.addEventListener('legacy-customization-ready',()=>{if(S.match?.room.id===room.id)startMatch(room);},{once:true});return;}
  stopMatch();S.open=false;hideSurfaces();$('v40-connect').hidden=true;$('v40-alert').hidden=true;
  const m={room,replica:null,ended:false};S.match=m;
  const own=room.squads[room.side],opponent=room.squads[1-room.side];
  const returnMenu=()=>{if(room.spectator){send({type:'spectator-leave'});stopMatch();open('connect','friends');return;}stopMatch();const mode=matchMenu(room.mode);if(mode==='connect')close();else open(mode);};
  const online={home:own.players,away:opponent.players,kitChoice:room.kit?window.LegacyCustomization?.visual(room.kit,room.side):null,formation:own.formation,minutes:room.minutes||2,waiting:!!room.waiting,opponentName:room.names[1-room.side],label:modeName(room.mode).toUpperCase(),
   attach(scene,ui){m.replica=window.LegacyParity.createReplica(scene,room,room.spectator?()=>false:send,{...ui,returnMenu});},
   half(){m.replica?.half();},result(data){m.replica?.finish(data);}
  };
  try{const game=window.LegacyV40Local.start(online);if(!game||!m.replica)throw Error('Originales Match konnte nicht gestartet werden');}
  catch(e){if(room.spectator)send({type:'spectator-leave'});notice(e.message);console.error(e);m.replica?.dispose();window.LegacyV40Local?.stop();S.match=null;const mode=matchMenu(room.mode);if(mode==='connect')close();else open(mode);syncFriendButton();}
 }
 function applySnapshot(s){S.match?.replica?.apply(s);}
 function showResult(data){if(!S.match||S.match.ended)return;S.match.ended=true;if(!S.match.replica){const mode=matchMenu(S.match.room.mode);stopMatch();if(mode==='connect')close();else open(mode);notice('Match beendet.');return;}S.match.replica.finish(data);}
 function stopMatch(){const m=S.match;S.match=null;spectatorCount(0);if(m?.room?.kitPending)window.LegacyCustomization?.closeSelection();if(m){m.replica?.dispose();window.LegacyV40Local?.stop();}syncFriendButton();refreshPresence();}
 window.LegacyV40={open:mode=>{if(mode==='rivals'||mode==='champions')open(mode);},syncFriendButton,busy:()=>!!S.match||S.queue||S.preparing||S.claiming||S.invites.some(i=>i.sender===S.id)};
 root.addEventListener('change',e=>{if(e.target.matches('[data-v481-permission]'))spectatorPreference(e.target.checked);});
 const kitIds={'Ocean Blue':'ocean','Crimson Away':'crimson','Ivory Classic':'ivory','Midnight Gold':'midnight','Emerald Stripes':'emerald','Amber Heritage':'amber','Violet Storm':'violet','Sky Classic':'sky','Midnight Legacy':'community-midnight','Neon Legacy':'community-neon','Street Legacy':'community-street'};
 const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o?.[k]!==undefined).map(k=>[k,o[k]]));
 function publishSpectator(){
  const demand=S.spectatorDemand;if(!demand||!S.connected||!S.spectatorAllowed||S.ws.bufferedAmount>4096)return;
  const src=window.LegacyV40Local?.spectatorSource?.(),g=src?.game;
  if(!g||src.mode!==demand.mode||demand.source&&demand.source!==g){if(demand.source)send({type:'spectator-end',id:demand.id,score:[...demand.source.score]});S.spectatorDemand=null;return;}
  if(!demand.source){demand.source=g;const opts=g.opts,selected=opts.visualKits?.map(k=>kitIds[k.name]);const kit=selected?.every(Boolean)&&opts.visualCelebrations&&opts.visualUltras?{selected,celebrations:opts.visualCelebrations,ultras:opts.visualUltras}:null;send({type:'spectator-meta',id:demand.id,room:{names:src.names,minutes:opts.minutes||2,squads:[0,1].map(t=>({formation:t?opts.awayFormation||opts.formation:opts.formation,players:g.players.slice(t*11,t*11+11).map(p=>({id:p.info.id}))})),kit}});}
  if(g.ended){send({type:'spectator-end',id:demand.id,score:[...g.score]});S.spectatorDemand=null;return;}
  const b=g.ball,technique=b.owner===null?(b.shotPhysics?.v47Technique||b.shotPhysics?.variant||b.v41Flight?.kind||(b.passTravel?.through?'through':null)):null;
  const frame={time:g.seconds,maxTime:g.halfSeconds*2,score:[...g.score],half:g.half,phase:'regulation',onHalf:g.onHalf,paused:g.paused,stadium:g.v440Packet(),addedTime:g.v439ClockPacket(),drama:g.v439DramaPacket(),offside:g.v438ReplayPacket(),ball:{...pick(g.v438VisualBall(),['x','y','z','vx','vy','vz','spin','owner','from','v41Flight','v41Loose','v41Rotation']),technique,held:(b.owner===0||b.owner===11)&&g.keeperHold>0,lock:b.lock||0,saveBlockedBy:Number.isInteger(b.saveBlockedBy)?b.saveBlockedBy:null},players:g.players.map((p,i)=>pick(g.v438VisualPlayer(i),['x','z','vx','vz','face','anim','stamina','card','diveTimer','diveDirection','diveTotal','diveHeight','slide','standTackle','stumbleTimer','skill','skillOffsetX','skillOffsetZ','wallJump','keeperThreat','v41Pose','v465JumpY','skillCooldown'])),restart:g.restart?pick(g.restart,['type','team','index','x','z','elapsed','indirect']):null,goalFlow:g.goalFlow?pick(g.goalFlow,['phase','team','scorer','metres','elapsed','duration','minute','id','x','z']):null,celebrationTimer:g.celebrationTimer,lastGoalScorer:g.lastGoalScorer,lastGoalTeam:g.lastGoalTeam,goalStyle:g.goalStyle,cameraX:g.cameraX,cameraZ:g.cameraZ,replayTeam:g.replayData?.team??null,replay:g.replayData?pick(g.replayData,['team','scorer','metres','speedKmh','simChance','variant','duration']):null,setpieceFlightCam:g.setpieceFlightCam?pick(g.setpieceFlightCam,['type','team','x','z','remaining']):null,penaltyFlight:g.penaltyFlight?pick(g.penaltyFlight,['defender','remaining']):null,goalNetTarget:g.goalNetTarget,finesseTrail:g.finesseTrail};
  send({type:'spectator-state',id:demand.id,data:frame});
 }
 setInterval(()=>{if(S.spectatorDemand)try{publishSpectator();}catch(e){S.spectatorDemand=null;}},100);
 setInterval(()=>{if(S.connected){const activity=window.LegacyV40Local?.activity();if(activity){send({type:'activity',activity:{...activity,mode:activity.mode==='friendly'?'offlineFriendly':activity.mode}});}else send({type:'activity',activity:null});}},3000);
 setInterval(()=>{if(S.match&&!S.match.ended)S.match.replica?.poll();},35);
 setInterval(()=>{if(S.connected&&S.match&&!S.match.ended)send({type:'ping',stamp:performance.now()});},3000);
 setInterval(()=>{updateCountdowns();const prev=S.invites.length;S.invites=S.invites.filter(i=>Date.parse(i.expires_at)>Date.now());if(prev!==S.invites.length){refreshPresence();if(S.open&&S.tab==='connect'&&!S.queue&&!S.preparing)render();}syncFriendButton();if(S.open&&S.tab!=='connect'&&S.dash&&!S.queue&&!S.preparing&&!S.claiming&&Date.now()+(S.serverOffset??0)>=Math.min(S.dash.period.nextReset,S.dash.period.finalsOpen?S.dash.period.finalsEnd:S.dash.period.finalsStart)){send({type:'dashboard'});S.dash=null;}},1000);
 connect();
})();
