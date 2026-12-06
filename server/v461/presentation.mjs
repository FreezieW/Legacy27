// Account-only News and shop time refresh; no gameplay or card art replacement.
function installTotwNews(){
 let v461Events=[],v461Last=0,v461Busy=false,v461Server=0,v461Start=0;
 function v461Countdown(end){const remaining=Math.max(0,Date.parse(end)-(v461Server+Math.max(0,performance.now()-v461Start)));if(!remaining)return 'PACKVERFÜGBARKEIT BEENDET';const s=Math.ceil(remaining/1000);return Math.floor(s/86400)+'T '+String(Math.floor(s/3600)%24).padStart(2,'0')+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
 function v461RefreshOdds(force=false){
  if(v461Busy||!window.LegacyV42||(!force&&performance.now()-v461Last<15000&&v461Last))return;
  v461Last=performance.now();v461Busy=true;
  void window.LegacyV42.packOdds().then(d=>{
   if(!Number.isFinite(d.serverNow)||!Array.isArray(d.totw))return;
   const before=JSON.stringify([v461Events,window.__v45Odds?.packs.map(p=>[p.id,p.available])]);
   v461Events=d.totw;v461Server=d.serverNow;v461Start=performance.now();window.__v45Odds=d;
   for(const e of v461Events){if(!NEWS_ARCHIVE.some(n=>n.id===e.id))NEWS_ARCHIVE.unshift({id:e.id,title:e.news.title,description:e.news.description,category:'TEAM OF THE WEEK',items:[],images:[]});}
   if(['news','shop'].includes(view)&&before!==JSON.stringify([v461Events,d.packs.map(p=>[p.id,p.available])]))render();
  }).catch(()=>{if(view==='shop'&&window.__v45Odds){window.__v45Odds=null;render();}}).finally(()=>{v461Busy=false;});
 }
 function v461Article(event){
  const cards=(indices)=>indices.map(i=>{const p=pById(event.playerIds[i]);return p?'<button type="button" class="v461-player" data-v461-card="'+escapeHtml(p.id)+'" aria-label="'+escapeHtml(name(p))+'">'+cardHTML(p,{size:'small'})+'</button>':'';}).join('');
  return '<section class="v37-news-page"><div class="v37-news-toolbar"><button class="v37-news-back" data-news-back="yes">← ALLE UPDATES</button><span>LEGACY 27 · TEAM OF THE WEEK</span></div><div class="v461-event"><div class="v461-event-heading"><span>LEGACY 27 · 4-3-3</span><h1>TEAM OF THE WEEK '+Number(event.number)+'</h1><p>'+escapeHtml(event.news.description)+'</p><strong data-v461-countdown="'+escapeHtml(event.expiresAt)+'">'+(event.status==='archived'?'ARCHIVIERT':v461Countdown(event.expiresAt))+'</strong></div><div class="v461-pitch"><div class="v461-row">'+cards([10,9,8])+'</div><div class="v461-row">'+cards([5,6,7])+'</div><div class="v461-row">'+cards([4,3,2,1])+'</div><div class="v461-row">'+cards([0])+'</div></div><p class="v461-foot">Karte auswählen, um die vollständigen Attribute anzuzeigen.</p></div></section>';
 }
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-v461-card]');if(!b)return;e.preventDefault();e.stopPropagation();const p=pById(b.dataset.v461Card);if(!p||!v461Events.some(t=>t.playerIds.includes(p.id)))return;modal('<h2>'+escapeHtml(name(p))+' · TOTW '+Number(p.totwNumber)+'</h2><div class="v461-detail">'+cardHTML(p)+'</div><p>'+escapeHtml(p.club)+' · '+escapeHtml(p.league)+' · '+escapeHtml(p.nation)+'</p><p>'+Object.entries(p.stats).filter(([k])=>p.pos==='TW'?['DIV','HAN','KIC','REF','SPD','POS'].includes(k):['PAC','SHO','PAS','DRI','DEF','PHY'].includes(k)).map(([k,v])=>escapeHtml(k)+': '+Number(v)).join(' · ')+'</p><button class="button-primary" data-close="yes">SCHLIESSEN</button>');});
 setInterval(()=>{if(!['news','shop'].includes(view))return;v461RefreshOdds();if(view==='news')for(const el of document.querySelectorAll('[data-v461-countdown]')){const event=v461Events.find(x=>x.expiresAt===el.dataset.v461Countdown);if(event)el.textContent=event.status==='archived'?'ARCHIVIERT':v461Countdown(event.expiresAt);}},1000);
 // Both page functions share the existing account-authoritative fetch.
 window.__legacyV461News={refresh:v461RefreshOdds,article:id=>{const e=v461Events.find(x=>x.id===id);return e?v461Article(e):null;}};
}
export function decorateTotwNews(html){
 const replace=(a,b)=>{if(html.split(a).length!==2)throw Error('V46.1 news anchor mismatch: '+a.slice(0,80));html=html.replace(a,()=>b);};
 replace('</head>',"<style>.v461-event{position:relative;overflow:hidden;border:1px solid #ac8b43;border-radius:20px;background:radial-gradient(ellipse at 50% 5%,#ae8b3c55,transparent 55%),repeating-linear-gradient(175deg,#29251a 0 3px,#141414 3px 12px,#111 12px 19px);color:#f5dc8e;padding:clamp(8px,2vw,24px);text-align:center}.v461-event-heading{position:relative;background:linear-gradient(180deg,#0c0c0ce0,#1f190fe0);padding:16px;border-radius:12px}.v461-event-heading h1{font-size:clamp(24px,5vw,46px);margin:8px 0;font-weight:900;letter-spacing:.04em}.v461-event-heading p{color:#e0d9c6;font-size:clamp(12px,2vw,16px)}.v461-event-heading strong{display:inline-block;background:#111;border:1px solid #bca05e;border-radius:8px;padding:8px 14px;font-variant-numeric:tabular-nums}.v461-pitch{max-width:760px;margin:12px auto;padding:10px 0;background:repeating-linear-gradient(0deg,#172e21,#172e21 8%,#203c29 8%,#203c29 16%);border:1px solid #f6e5ad55;border-radius:8px;box-shadow:inset 0 0 50px #0008}.v461-row{display:flex;align-items:center;justify-content:center;gap:clamp(2px,1.5vw,16px);margin:5px auto;min-width:0}.v461-player{display:block;width:min(22%,136px);min-width:0;background:none;border:0;padding:0;cursor:pointer;line-height:0;color:inherit}.v461-player:focus-visible{outline:2px solid #ffe6a1;border-radius:6px}.v461-player .player-card[data-card-art]{width:100%!important;max-width:none!important;margin:auto}.v461-foot{color:#e3dac6;font-size:12px}.v461-detail{width:160px;margin:auto}.v461-detail .player-card{width:100%!important}</style></head>");
 replace('function newsPage(){',installTotwNews.toString()+'\ninstallTotwNews();\nfunction newsPage(){window.__legacyV461News.refresh();const totwArticle=window.__legacyV461News.article(newsOpenVersion);if(totwArticle)return totwArticle;');
 const a=html.indexOf('function shopPage(){if(window.LegacyV42&&!window.__v45OddsLoading)'),b=html.indexOf('});}',a);
 if(a<0||b<0)throw Error('V46.1 shop refresh anchor mismatch');
 html=html.slice(0,a)+'function shopPage(){window.__legacyV461News.refresh();'+html.slice(b+4);
 return html;
}
