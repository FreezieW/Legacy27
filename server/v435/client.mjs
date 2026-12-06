const names={rivals:'DIVISION RIVALS',champions:'LEGACY CHAMPIONS',value:'VEREINSWERT',squad:'MANNSCHAFTSRATING',profit:'TRANSFERPROFIT',wins:'ONLINE-SIEGE',goals:'TORE'};
const historical=new Set(['profit','wins','goals']);
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const n=x=>Number(x??0).toLocaleString('de-DE',{maximumFractionDigits:2});
const btn=(label,attr,val,active=false)=>'<button type="button" '+attr+'="'+esc(val)+'" aria-pressed="'+active+'" class="'+(active?'active':'')+'">'+esc(label)+'</button>';
function badge(text){return '<span class="lb-shield">'+esc(text)+'</span>';}
function data(r,c){
 if(!r.available)return ['Noch nicht verfügbar','—','—'];
 if(c==='rivals')return [badge(r.division===0?'ELITE':r.division)+' '+(r.division===0?'Skill '+n(r.progress):'Etappe '+n(r.stage)+' · CP '+n(r.checkpoint)),n(r.wins)+' / '+n(r.draws)+' / '+n(r.losses),n(r.rate)+' %'];
 if(c==='champions')return [badge(r.championRank||'Q')+' '+['Qualifikation','Play-offs','Finals'][r.phase]+' · '+n(r.points)+' P',n(r.wins)+' / '+n(r.losses),n(r.games)];
 if(c==='value')return [n(r.value)+' Coins'+(r.unknown?'*':''),n(r.count),r.best?esc(r.best.name)+' · '+n(r.best.value):'—'];
 if(c==='squad')return [n(r.rating)+' OVR',n(r.chemistry)+'/100','Startelf'];
 if(c==='profit')return [n(r.profit)+' Coins',n(r.income),n(r.spend)];
 if(c==='wins')return [n(r.wins),n(r.draws)+' / '+n(r.losses),n(r.rate)+' %'];
 return [n(r.goals),n(r.regularGames),n(r.average)];
}
const headers={rivals:['Division / Fortschritt','S / U / N','Siegquote'],champions:['Rang / Punkte','S / N','Spiele'],value:['Kartenwert','Karten','Wertvollste Karte'],squad:['Rating','Chemie','Kader'],profit:['Nettoprofit','Einnahmen','Ausgaben'],wins:['Siege','U / N','Siegquote'],goals:['Tore','Reguläre Spiele','Tore / Spiel']};
const status={online:'Online',offline:'Offline',playing:'Im Match'};
function row(r,c,own=false){
 if(!r)return '<p>Deine Platzierung ist noch nicht verfügbar.</p>';
 const cells=data(r,c);
 return '<div class="lb-row '+(r.self?'lb-self ':'')+(!own&&r.rank&&r.rank<=3?'lb-top-'+r.rank:'')+'"><b class="lb-rank">'+(r.rank??'—')+'</b><div class="lb-person"><span class="lb-emblem">27</span><div><strong>'+esc(r.club)+'</strong><small>'+esc(r.username)+(r.self?' · DU':'')+(r.status?' · <span class="lb-status '+esc(r.status)+'">'+esc(status[r.status]||'Offline')+'</span>':'')+'</small></div></div>'+cells.map((v,i)=>'<div class="lb-stat"><small>'+esc(headers[c][i])+'</small>'+v+'</div>').join('')+'</div>';
}
let mounted=null;
function mount(){
 const root=document.getElementById('v435-root');if(!root||root===mounted?.root)return;
 mounted?.dispose();
 let category='rivals',scope='global',period='all',page=0,result=null,error='',busy=false,serial=0,controller=null,disposed=false;
 function render(){
  if(disposed||!root.isConnected)return;
  root.innerHTML='<section class="lb-screen"><header><div><small>LEGACY 27 / VEREIN</small><h1>BESTENLISTEN</h1></div><button data-page="club" class="lb-back">ZURÜCK</button></header><nav class="lb-scopes" aria-label="Bestenlistengruppe">'+btn('GLOBAL','data-lb-scope','global',scope==='global')+btn('FREUNDE','data-lb-scope','friends',scope==='friends')+'</nav><nav class="lb-categories" aria-label="Bestenlisten-Kategorien">'+Object.entries(names).map(([k,v])=>btn(v,'data-lb-category',k,k===category)).join('')+'</nav><div class="lb-period">'+(historical.has(category)?btn('ALL-TIME','data-lb-period','all',period==='all')+btn('AKTUELLE WOCHE','data-lb-period','week',period==='week'):category==='rivals'?'Aktuelle Division · Ergebnisse dieser Woche':category==='champions'?'Aktueller Champions-Wettbewerb':'Aktueller Vereinsstand')+'<span>'+esc(result?result.total+' registrierte Spieler · '+(category==='champions'?result.weekend:result.week):'')+'</span></div><section class="lb-own"><h2>DEINE PLATZIERUNG</h2>'+row(result?.own,category,true)+'</section><div role="status" class="lb-message">'+esc(error||(busy&&!result?'Bestenliste wird geladen …':''))+'</div><div class="lb-list">'+(result?.rows.map(r=>row(r,category)).join('')||(!busy?'Keine Einträge vorhanden.':''))+'</div><div class="lb-pagination"><button data-lb-page="prev" '+(!result||result.page<=0?'disabled':'')+'>‹ ZURÜCK</button><span>SEITE '+(result?result.page+1:1)+' / '+(result?.pages||1)+'</span><button data-lb-page="next" '+(!result||result.page+1>=result.pages?'disabled':'')+'>WEITER ›</button></div><footer>Automatische Aktualisierung · Serverdaten, maximal 30 Sekunden verzögert.'+(category==='goals'?' Tore nur aus eindeutig regulär beendeten Partien seit V43.5. Alte Ergebnisse ohne Abschlussart werden nicht als Tore gewertet.':category==='value'?' * Unbekannte ältere Karten sind nicht bewertbar. Nur serverseitig registrierte Bestände zählen.':category==='wins'||category==='rivals'?' Offizielle kompetitive Ergebnisse einschließlich gewerteter Aufgaben; keine Freundschaftsspiele.':'')+(historical.has(category)?' Die globale Season ist noch nicht aktiv; die gemeinsame Wettbewerbswoche dient als aktueller Zeitraum.':'')+'</footer></section>';
 }
 async function load(reset=false){
  if(disposed||!root.isConnected)return;
  if(reset){controller?.abort();result=null;page=0;}
  else if(busy)return;
  const id=++serial;controller=new AbortController();busy=true;error='';render();
  try{
   const q=new URLSearchParams({category,scope,period,page:String(page)});
   const r=await fetch('/api/v435/leaderboards?'+q,{credentials:'same-origin',signal:controller.signal});
   if(!r.ok)throw Error('Bestenliste derzeit nicht verfügbar.');
   const v=await r.json();if(id!==serial||disposed)return;result=v;page=v.page;
  }catch(e){if(id===serial&&!disposed&&e.name!=='AbortError')error=e.message;}
  finally{if(id===serial&&!disposed){busy=false;render();}}
 }
 function click(e){
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.lbScope){scope=b.dataset.lbScope;void load(true);}
  else if(b.dataset.lbCategory){category=b.dataset.lbCategory;void load(true);}
  else if(b.dataset.lbPeriod){period=b.dataset.lbPeriod;void load(true);}
  else if(b.dataset.lbPage&&result&&!busy){page=Math.max(0,Math.min(result.pages-1,page+(b.dataset.lbPage==='next'?1:-1)));void load();}
 }
 root.addEventListener('click',click);
 const timer=setInterval(()=>{if(!root.isConnected){dispose();return;}if(!document.hidden)void load();},30000);
 const visible=()=>{if(!document.hidden&&root.isConnected)void load();};document.addEventListener('visibilitychange',visible);
 function dispose(){disposed=true;controller?.abort();clearInterval(timer);root.removeEventListener('click',click);document.removeEventListener('visibilitychange',visible);}
 mounted={root,dispose};void load(true);
}
window.LegacyLeaderboards={mount};mount();
