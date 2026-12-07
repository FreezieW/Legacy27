// Standalone market screen; the authenticated host supplies original card renderer and account synchronization.
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const fmt=v=>v==null||v===''?'–':Number(v).toLocaleString('de-DE')+' ◉';
const num=v=>Number(v)||0;
const statuses={watching:'Beobachtet',highest:'Höchstbietender',outbid:'Überboten',won:'Auktion gewonnen',lost:'Auktion verloren',expired:'Angebot abgelaufen',bought_by_other:'Durch einen anderen Spieler gekauft',active:'Aktiv',sold:'Verkauft',cancelled:'Abgebrochen'};
const fields=[['name','Spielername','text'],['quality','Kartenqualität',[['bronze','Bronze'],['silver','Silber'],['gold','Gold'],['special','Spezial']]],['type','Kartentyp',[['standard','Standard'],['totw','TOTW'],['icon','Icon'],['hero','Hero'],['promo','Promo']]],['position','Position','pos'],['nation','Nationalität','nation'],['league','Liga','league'],['club','Verein','club'],['minRating','Min. Rating','number'],['maxRating','Max. Rating','number'],['minBid','Min. Startgebot','number'],['maxBid','Max. Startgebot','number'],['minBuy','Min. Sofortkauf','number'],['maxBuy','Max. Sofortkauf','number']];
const opt=(v,t,selected=false)=>'<option value="'+esc(v)+'"'+(selected?' selected':'')+'>'+esc(t)+'</option>';
const btn=(a,t,attrs='')=>'<button type="button" data-action42="'+esc(a)+'" '+attrs+'>'+esc(t)+'</button>';
const tile=(a,k,t,d)=>'<button type="button" class="m42-tile" data-action42="'+esc(a)+'"><small>'+esc(k)+'</small><strong>'+esc(t)+'</strong><span>'+esc(d)+'</span></button>';
export function filtersMarkup(mode,f,catalog){
 if(mode!=='online')return '';
 return '<div class="m42-filters">'+fields.filter(([k])=>mode==='online'||!['minBid','maxBid'].includes(k)).map(([k,t,type])=>{
  let input;
  if(type==='text'||type==='number')input='<input data-filter42="'+k+'" aria-label="'+esc(t)+'" type="'+type+'" '+(type==='number'?'min="0" step="1" inputmode="numeric"':'maxlength="120"')+' value="'+esc(f[k]||'')+'" placeholder="Alle">';
  else{const options=Array.isArray(type)?type:[...new Set(catalog.map(p=>p[type]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de')).map(v=>[v,v]);input='<select data-filter42="'+k+'" aria-label="'+esc(t)+'">'+opt('','Alle',!f[k])+options.map(([v,t])=>opt(v,t,f[k]===v)).join('')+'</select>';}
  return '<div class="m42-filter"><div class="m42-filter-head"><b>'+esc(t)+'</b>'+btn('clear:'+k,'×','aria-label="'+esc(t)+' zurücksetzen"')+'</div>'+input+'</div>';
 }).join('')+'</div>';
}
const pid=r=>r?.player_id||r?.playerId||r?.card?.playerId;
const key=r=>String(r?.id||pid(r)||'');
const info=(k,v)=>'<div><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>';
const remaining=(date,offset)=>{if(!date)return '–';const n=Math.max(0,Math.ceil((new Date(date).getTime()-Date.now()-offset)/1000));return (n>=3600?Math.floor(n/3600)+' h ':'')+String(Math.floor(n%3600/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');};
export function cardsMarkup(rows,selected,card,player){
 return '<div class="m42-strip" role="listbox" aria-label="Spielerkarten" tabindex="0">'+rows.map((r,i)=>{
  const p=player(pid(r)),markup=p?card(pid(r),'normal'):'';return '<button type="button" role="option" aria-selected="'+(i===selected)+'" aria-label="'+esc((p?.first||'')+' '+(p?.last||pid(r))+' '+(p?.ovr||''))+'" class="m42-card '+(i===selected?'selected':'')+'" data-action42="select:'+i+'">'+ (markup||'<span class="m42-card-unavailable">Spielerkarte nicht verfügbar</span>') +(p?'<span class="m42-card-meta"><span>'+esc(p.nation||'')+'</span><span>'+esc(p.club||'')+'</span></span>':'')+'<small>'+esc(r.bought?'Verkauft':fmt(r.buy_price??r.buyPrice??''))+'</small></button>';
 }).join('')+'</div>';
}
export function createMarketApi({fetcher=globalThis.fetch,flush,refreshClub,base='/api/v42/'}){
 if(typeof flush!=='function'||typeof refreshClub!=='function')throw Error('Authoritative synchronization required');
 async function request(route,params={},write=false){
  if(write)await flush();
  const options={credentials:'same-origin',signal:AbortSignal.timeout(15000)};
  let url=base+route;
  if(write){options.method='POST';options.headers={'Content-Type':'application/json'};options.body=JSON.stringify({...params,op:params.op||crypto.randomUUID()});}
  else url+='?'+new URLSearchParams(Object.entries(params).filter(([,v])=>v!==undefined&&v!==null&&v!==''));
  const r=await fetcher(url,options),data=await r.json();if(!r.ok)throw Error(data.error||'Transfermarkt nicht erreichbar');
  if(write)await refreshClub();return data;
 }
 return {get:(route,p)=>request(route,p,false),post:(route,p)=>request(route,p,true)};
}
export function mountMarket(root,{api,card,player,catalog,onBack=()=>{}}){
 if(!root||!api||typeof card!=='function'||typeof player!=='function'||!Array.isArray(catalog))throw Error('Missing market host');
 const size=20,s={mode:'online',section:'home',filters:{},sort:'price',page:0,category:'active',data:{rows:[],count:0},selected:0,notice:'',readFailures:0,busy:false,details:false,offset:0,inventory:[],query:'',listing:null,coins:null,disposed:false,nextRefresh:0,queuedNav:null};
 root.classList.add('m42');
 const current=()=>s.data.rows?.[s.selected];
 const nav=()=>'<div class="m42-nav">'+(s.mode==='offline'?btn('home','‹ Märkte'):s.section==='onlineHome'?btn('home','‹ Märkte'):s.section==='inventory'?btn('transfers','‹ Transferliste'):s.section==='results'?btn('filters','‹ Transfersuche'):btn('online-home','‹ Online-Transfermarkt'))+'</div>';
 const pager=count=>'<div class="m42-pager">'+btn('prev','‹ Vorherige Seite',s.page<=0?'disabled':'')+'<b>SEITE '+(s.page+1)+' / '+Math.max(1,Math.ceil(count/size))+'</b>'+btn('next','Nächste Seite ›',(s.page+1)*size>=count?'disabled':'')+'</div>';
 const sorting=()=>'<label>Sortierung <select data-sort42>'+[['price','Preis aufsteigend'],['priceDesc','Preis absteigend'],['rating','Rating'],...(s.mode==='online'?[['time','Verbleibende Zeit']]:[])].map(([v,t])=>opt(v,t,s.sort===v)).join('')+'</select></label>';
 const details=r=>{const p=player(pid(r));if(!s.details||!p)return '';return '<div class="m42-details"><h3>'+esc((p.first||'')+' '+p.last)+'</h3><div class="m42-info">'+[['Rating',p.ovr],['Position',p.pos],['Nationalität',p.nation],['Liga',p.league],['Verein',p.club],...Object.entries(p.stats||{})].map(([k,v])=>info(k,v)).join('')+'</div>'+btn('details','Details schließen')+'</div>';};
 function actions(r){
  if(!r)return '';
  let a='';
  if(s.mode==='offline')a=btn('offline-buy','Sofort kaufen','class="m42-primary" '+(r.bought?'disabled':''));
  else if(s.section==='transfers'){
   if(r.status==='active'&&!num(r.high_bid))a=btn('cancel','Angebot abbrechen');
   if(['expired','cancelled'].includes(r.status))a=btn('relist','Erneut anbieten','class="m42-primary"')+btn('hide','Entfernen');
   if(r.status==='sold')a=btn('hide','Aus Liste entfernen');
  }else{
   const active=!r.status||r.status==='active',high=num(r.high_bid),min=high?high+Math.max(50,Math.ceil(high*.01/50)*50):num(r.start_price);
   if(active&&!r.own)a='<input id="m42-bid" class="m42-bid" type="number" inputmode="numeric" min="'+min+'" value="'+min+'" max="'+(num(r.buy_price)-1)+'" aria-label="Gebot">'+btn('bid','Gebot abgeben',min>=num(r.buy_price)?'disabled':'')+btn('buy','Sofort kaufen','class="m42-primary"');
   a+=s.section==='candidates'?btn('unwatch','Beobachtung entfernen'):active&&!r.own?btn('watch','Beobachten'):'';
  }
  return '<div class="m42-actions">'+a+(s.mode==='online'?btn('compare','Preisvergleich'):'')+btn('details','Spielerdetails')+'</div>';
 }
 function results(){
  const rows=s.data.rows||[],r=current(),heading=s.mode==='offline'?'OFFLINE-TRANSFERMARKT':s.section==='transfers'?'TRANSFERLISTE':s.section==='candidates'?'KANDIDATENLISTE':'LIVE-SUCHERGEBNISSE';
  const cats=s.section==='transfers'?'<div class="m42-nav">'+btn('inventory','Spieler anbieten','class="m42-primary"')+[['active','Aktive Angebote'],['sold','Verkaufte Spieler'],['expired','Abgelaufene Angebote']].map(([v,t])=>btn('category:'+v,t,'aria-pressed="'+(s.category===v)+'"')).join('')+'</div>':'';
  let i='';
  if(r)i=s.mode==='offline'?info('Fester Kaufpreis',fmt(r.buyPrice))+info('Angebot',r.bought?'Verkauft':'Verfügbar'):info('Startgebot',fmt(r.start_price))+info('Aktuelles Gebot',num(r.high_bid)?fmt(r.high_bid):'–')+info('Sofortkaufpreis',fmt(r.buy_price))+info('Verbleibende Zeit',r.status&&r.status!=='active'?'Beendet':remaining(r.ends_at,s.offset))+info('Gebotsstatus',statuses[r.own_status||r.status]||'–')+info('Eigenes Gebot',num(r.last_bid)?fmt(r.last_bid):'–')+info('Anzahl Gebote',r.bid_count||0)+(r.status==='sold'?info('Verkaufspreis',fmt(r.sale_price))+(r.seller_net!=null?info('Nettoerlös',fmt(r.seller_net)):'')+info('Verkaufszeit',new Date(r.settled_at).toLocaleString('de-DE')):'');
  if(s.mode==='offline')return nav()+'<h2>'+heading+'</h2><div class="m42-rotation"><span>20 Angebote pro Rotation</span><strong>Neue Angebote in <span data-rotation42>'+remaining(s.data.nextRotationAt,s.offset)+'</span></strong></div><div class="m42-results">'+(rows.length?cardsMarkup(rows,s.selected,card,player)+'<div class="m42-offline-purchase"><h3>'+esc((player(pid(r))?.first||'')+' '+(player(pid(r))?.last||''))+'</h3><div class="m42-info">'+i+'</div>'+actions(r)+details(r)+'</div>':'<div class="m42-empty">Angebote werden geladen …</div>')+'</div>';
  return nav()+'<h2>'+heading+'</h2>'+cats+'<div class="m42-nav">'+(s.section==='results'?sorting():'')+btn('refresh','Aktualisieren')+'<small>'+num(s.data.count)+' Angebote</small></div><div class="m42-results">'+(rows.length?cardsMarkup(rows,s.selected,card,player)+'<div class="m42-info">'+i+'</div>'+actions(r)+details(r):'<div class="m42-empty">Keine Angebote gefunden.</div>')+pager(num(s.data.count))+'</div>';
 }
 const visibleInventory=()=>s.inventory.filter(c=>{const p=player(c.playerId);return !s.query||((p?.first||'')+' '+(p?.last||'')+' '+(p?.club||'')).toLowerCase().includes(s.query.toLowerCase());}).sort((a,b)=>num(player(b.playerId)?.ovr)-num(player(a.playerId)?.ovr));
 function inventoryView(){
  const all=visibleInventory(),rows=all.slice(s.page*size,(s.page+1)*size),idx=rows.findIndex(x=>x.id===s.listing?.id),c=s.listing,p=c&&player(c.playerId),b=c?.priceLimits;
  const buy=b?Math.min(b.max,Math.max(b.min+1,Math.ceil(b.min*1.25))):0;
  return nav()+'<h2>SPIELER ANBIETEN</h2><p>'+all.length+' verfügbare Karten · '+fmt(s.coins)+' · Startelf, gesperrte und untauschbare Karten sind ausgeschlossen.</p><input data-inventory42 aria-label="Vereinsinventar durchsuchen" placeholder="Spieler oder Verein suchen" value="'+esc(s.query)+'">'+(rows.length?cardsMarkup(rows,idx,card,player):'<p class="m42-empty">Keine verfügbaren Karten. Entferne den Spieler zuerst aus deiner Mannschaft.</p>')+pager(all.length)+(c&&b?'<h3>'+esc((p?.first||'')+' '+p?.last)+'</h3><small>Preisgrenzen: '+fmt(b.min)+' – '+fmt(b.max)+'</small><div class="m42-listform"><label>Startgebot<input id="m42-start" type="number" min="'+b.min+'" max="'+(b.max-1)+'" value="'+b.min+'"></label><label>Sofortkauf<input id="m42-buy" type="number" min="'+(b.min+1)+'" max="'+b.max+'" value="'+buy+'"></label><label>Angebotsdauer<select id="m42-hours">'+[1,3,6,12,24,48,72].map(v=>opt(v,v+' Stunden',v===24)).join('')+'</select></label><div><small>Nettoerlös (95 %)</small><b id="m42-net">'+fmt(Math.floor(buy*.95))+'</b></div>'+btn('list','Spieler anbieten','class="m42-primary"')+'</div>':'');
 }
 function render(){
  if(s.disposed)return;let body;
  if(s.section==='home')body='<div class="m42-nav">'+btn('back','‹ Hauptmenü')+'</div><h2>TRANSFERMARKT</h2><p>Ein Verein. Zwei Märkte.</p><div class="m42-tiles">'+tile('online-home','SPIELERGEFÜHRT','ONLINE-TRANSFERMARKT','Auktionen, Angebote und Kandidaten')+tile('offline-home','SYSTEMANGEBOTE','OFFLINE-TRANSFERMARKT','Feste Preise · neue Angebote alle fünf Minuten')+'</div>';
  else if(s.section==='onlineHome')body='<div class="m42-overview-back">'+btn('home','‹ Märkte')+'</div><h2>ONLINE-TRANSFERMARKT</h2><div class="m42-tiles m42-online-tiles">'+tile('filters','TRANSFERSUCHE','TRANSFERMARKT','Spieler suchen, bieten und kaufen')+tile('transfers','DEINE AUKTIONEN','TRANSFERLISTE','Spieler anbieten und Angebote verwalten')+tile('candidates','DEINE FAVORITEN','KANDIDATENLISTE','Gebote und beobachtete Spieler')+'</div>';
  else if(s.section==='filters')body=nav()+'<h2>TRANSFERSUCHE</h2>'+filtersMarkup(s.mode,s.filters,catalog)+'<div class="m42-actions">'+btn('search','Suche starten','class="m42-primary"')+btn('reset','Alle Filter zurücksetzen')+sorting()+'</div>';
  else body=s.section==='inventory'?inventoryView():results();
  const oldScroll=root.querySelector('.m42-strip')?.scrollLeft||0;
  root.innerHTML=(s.notice?'<div role="status" class="m42-message">'+esc(s.notice)+'</div>':'')+body;
  const strip=root.querySelector('.m42-strip');if(strip)strip.scrollLeft=oldScroll;
 }
 async function load(){
  const route=s.section==='results'?(s.mode==='online'?'search':'offline'):s.section==='transfers'?'transfers':'candidates',old=key(current());
  const data=await api.get(route,s.mode==='offline'?{}:s.section==='results'?{...s.filters,page:s.page,sort:s.sort}:{page:s.page,category:s.category});
  if(s.disposed||!root.isConnected)return;s.readFailures=0;s.data=data;s.offset=Number(data.serverNow||Date.now())-Date.now();s.selected=Math.max(0,(data.rows||[]).findIndex(r=>key(r)===old));render();
 }
 async function inventory(){const d=await api.get('inventory');s.inventory=d.cards||[];s.coins=d.coins;s.page=0;s.listing=null;s.section='inventory';render();}
 const handle=async (a,background=false)=>{
  if(s.disposed)return;if(s.busy){if(!background&&['home','online-home','filters','back','transfers','candidates','offline-home','inventory'].includes(a))s.queuedNav=a;return;}s.busy=true;const previousNotice=s.notice;s.notice='';
  try{
   const r=current();
   if(a==='offline-home'){s.mode='offline';s.section='results';s.filters={};s.sort='price';s.page=0;s.details=false;s.data={rows:[],count:0};s.selected=0;render();await load();}
   else if(a==='home'||a==='online-home'||a==='filters'){s.section=a==='home'?'home':a==='online-home'?'onlineHome':'filters';if(a==='online-home'||a==='offline-home'){s.mode=a==='online-home'?'online':'offline';s.filters={};s.sort='price';}s.page=0;s.details=false;render();}
   else if(a==='back'){dispose();onBack();}
   else if(a==='reset'){s.filters={};render();}
   else if(a.startsWith('clear:')){delete s.filters[a.slice(6)];if(a==='clear:name')delete s.filters.playerId;render();}
   else if(['search','transfers','candidates'].includes(a)){s.section=a==='search'?'results':a;s.page=0;s.details=false;s.selected=0;s.data={rows:[],count:0};render();await load();}
   else if(a.startsWith('category:')){s.category=a.slice(9);s.page=0;await load();}
   else if(a==='inventory')await inventory();
   else if(a==='refresh')await load();
   else if(a==='prev'||a==='next'){s.page=Math.max(0,s.page+(a==='next'?1:-1));s.selected=0;s.details=false;if(s.section==='inventory'){s.listing=null;render();}else await load();}
   else if(a.startsWith('select:')){const i=Number(a.slice(7));if(s.section==='inventory')s.listing=visibleInventory()[s.page*size+i]||null;else{s.selected=i;s.details=false;}render();root.querySelector('[data-action42="select:'+i+'"]')?.scrollIntoView?.({block:'nearest',inline:'center'});}
   else if(a==='details'){s.details=!s.details;render();}
   else if(a==='compare'&&r){s.mode='online';s.section='results';s.filters={playerId:pid(r)};s.sort='price';s.page=0;s.details=false;await load();}
   else if(a==='relist'&&r){const id=r.card_id;await inventory();s.listing=s.inventory.find(c=>c.id===id)||null;if(!s.listing)s.notice='Diese Karteninstanz ist nicht verfügbar.';render();}
   else if(a==='list'&&s.listing){const val=id=>Number(root.querySelector('#'+id)?.value);await api.post('list',{cardId:s.listing.id,start:val('m42-start'),buy:val('m42-buy'),hours:val('m42-hours')});s.notice='Angebot erstellt.';s.section='transfers';s.category='active';s.page=0;await load();}
   else if(r&&['bid','buy','cancel','watch','unwatch','hide','offline-buy'].includes(a)){
    if((a==='buy'||a==='offline-buy')&&!globalThis.confirm('Diese Karte jetzt für '+fmt(r.buy_price??r.buyPrice)+' kaufen?'))return;
    if(a==='bid')await api.post('bid',{id:r.id,amount:Number(root.querySelector('#m42-bid')?.value)});
    else if(a==='offline-buy')await api.post(a,{cycle:s.data.cycle,playerId:r.playerId});
    else if(a==='watch'||a==='unwatch')await api.post('watch',{id:r.id,watching:a==='watch'});
    else await api.post(a,{id:r.id});
    s.notice='Aktion erfolgreich.';await load();
   }
  }catch(e){if(s.disposed||!root.isConnected)return;if(background){s.readFailures++;s.notice=s.readFailures<2?previousNotice:'Angebote konnten nicht aktualisiert werden. Die letzte bestätigte Ansicht bleibt sichtbar.';}else{s.notice=e.message||'Aktion fehlgeschlagen';}render();}finally{s.busy=false;const next=s.queuedNav;s.queuedNav=null;if(next&&!s.disposed&&root.isConnected)void handle(next);}
 };
 const click=e=>{const b=e.target.closest?.('[data-action42]');if(!b||!root.contains(b)||b.disabled)return;e.preventDefault();e.stopPropagation();void handle(b.dataset.action42);};
 const input=e=>{const el=e.target;if(el.dataset?.filter42){s.filters[el.dataset.filter42]=el.value;if(el.dataset.filter42==='name')delete s.filters.playerId;}if(el.matches?.('#m42-buy')){const n=root.querySelector('#m42-net');if(n)n.textContent=fmt(Math.floor(num(el.value)*.95));}if(el.hasAttribute?.('data-inventory42')){s.query=el.value;s.page=0;s.listing=null;const pos=el.selectionStart;render();const n=root.querySelector('[data-inventory42]');n?.focus();n?.setSelectionRange(pos,pos);}};
 const change=e=>{if(e.target.hasAttribute?.('data-sort42')){s.sort=e.target.value;s.page=0;if(s.section==='results')void handle('refresh');}};
 const keyboard=e=>{if(!e.target.closest?.('.m42-strip')||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();e.stopPropagation();const items=[...root.querySelectorAll('.m42-strip [data-action42]')],old=items.indexOf(e.target.closest?.('[data-action42]')),i=Math.min(items.length-1,Math.max(0,(old<0?s.selected:old)+(e.key==='ArrowRight'?1:-1)));if(i>=0)void handle('select:'+i).then(()=>root.querySelector('[data-action42="select:'+i+'"]')?.focus());};
 root.addEventListener('click',click);root.addEventListener('input',input);root.addEventListener('change',change);root.addEventListener('keydown',keyboard);
 const updateOffline=()=>{if(s.mode!=='offline'||s.section!=='results')return;const el=root.querySelector('[data-rotation42]');if(el)el.textContent=remaining(s.data.nextRotationAt,s.offset);if(document.hidden||s.busy)return;const due=!s.data.nextRotationAt||Date.now()+s.offset>=s.data.nextRotationAt;if(due&&Date.now()>=s.nextRefresh){s.nextRefresh=Date.now()+4000;void handle('refresh',true);}};
 const clock=setInterval(()=>{if(!root.isConnected){dispose();return;}updateOffline();},500);
 const visibility=()=>{if(!document.hidden)updateOffline();};document.addEventListener('visibilitychange',visibility);
 const timer=setInterval(()=>{if(!root.isConnected){dispose();return;}if(s.mode==='offline'||document.hidden||s.busy||!['results','transfers','candidates'].includes(s.section)||root.contains(document.activeElement)&&['INPUT','SELECT'].includes(document.activeElement?.tagName))return;void handle('refresh',true);},10000);
 function dispose(){if(s.disposed)return;s.disposed=true;clearInterval(timer);clearInterval(clock);document.removeEventListener('visibilitychange',visibility);root.removeEventListener('click',click);root.removeEventListener('input',input);root.removeEventListener('change',change);root.removeEventListener('keydown',keyboard);}
 render();return {dispose};
}
