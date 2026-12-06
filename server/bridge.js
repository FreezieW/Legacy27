(() => {
'use strict';
const boot=window.__legacyBoot;delete window.__legacyBoot;
if(!boot)return;
if(boot.market){window.__legacyV42Enabled=true;window.__legacyV42User=boot.id;window.__legacyV42Locked=new Set(boot.locked||[]);}
const KEY='legacy27-save-v1',cacheKey='legacy27-pending-v39:'+boot.id;
const get=Storage.prototype.getItem,set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
let revision=boot.revision,current=boot.state===null?null:JSON.stringify(boot.state),pending=null,inflight=null,conflict=false,busy=false,timer=null,delay=750,cacheFailed=false,status='Server-Spielstand geladen',stopping=false,logoutPending=false;
let cached=null;
try{cached=JSON.parse(get.call(localStorage,cacheKey)||'null');}catch{}
if(cached&&typeof cached==='object'){
 if(cached.inflight){inflight=cached.inflight;pending=cached.pending||null;revision=inflight.revision;current=JSON.stringify(pending||inflight.state);status='Ausstehende Speicherung';}
 else if(cached.pending){pending=cached.pending;revision=cached.revision;current=JSON.stringify(pending);if(revision!==boot.revision){conflict=true;status='Speicherkonflikt – bitte exportieren';}else status='Ausstehende Speicherung';}
}
function persist(){try{if(pending||inflight)set.call(localStorage,cacheKey,JSON.stringify({revision,pending,inflight}));else remove.call(localStorage,cacheKey);cacheFailed=false;}catch{cacheFailed=true;}paint();}
function paint(){const el=document.getElementById('legacy-server-status');if(el)el.textContent=status+(cacheFailed?' · lokaler Puffer voll':'');}
function schedule(ms=delay){if(timer!==null||busy||conflict||stopping)return;timer=setTimeout(()=>{timer=null;void flush();},ms);}
async function flush(){
 if(busy||conflict||stopping||(!pending&&!inflight))return false;
 busy=true;
 if(!inflight){inflight={revision,operationId:crypto.randomUUID(),state:pending};pending=null;}
 persist();status='Speichere auf Server …';paint();
 try{
  const res=await fetch('/api/save',{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(inflight),signal:AbortSignal.timeout(15000)});
  if(res.status===409){conflict=true;status='Speicherkonflikt – bitte exportieren';return false;}
  if(res.status===401){conflict=true;status='Anmeldung abgelaufen – bitte exportieren';return false;}
  if(res.status===400||res.status===413){conflict=true;status='Spielstand abgelehnt – bitte exportieren';return false;}
  if(!res.ok)throw new Error('Temporary server error');
  const data=await res.json();
  if(!Number.isSafeInteger(data.revision)||data.revision!==inflight.revision+1||data.revision<boot.revision){conflict=true;status='Speicherkonflikt – bitte exportieren';return false;}
  revision=data.revision;inflight=null;delay=750;if(boot.market&&data.state&&!pending){current=JSON.stringify(data.state);window.LegacyV42Host?.applyState(data.state);}status=pending?'Weitere Änderungen ausstehend':'Auf Server gespeichert';return true;
 }catch{status='Server offline – Speicherung ausstehend';delay=Math.min(delay*2,30000);return false;}
 finally{busy=false;persist();if(!conflict&&(pending||inflight))schedule(delay);}
}
Storage.prototype.getItem=function(key){if(this===localStorage&&String(key)===KEY)return current;return get.call(this,key);};
Storage.prototype.setItem=function(key,value){if(this!==localStorage||String(key)!==KEY)return set.call(this,key,value);const str=String(value);if(str===current)return;const next=JSON.parse(str);current=str;pending=next;status='Änderungen ausstehend';persist();schedule();};
// V40 can claim a server grant only after flushing pending V39 state.
window.__legacyV40Flush=async()=>{if(timer!==null){clearTimeout(timer);timer=null;}while(busy)await new Promise(r=>setTimeout(r,50));for(let i=0;i<8&&(pending||inflight)&&!conflict;i++){if(timer!==null){clearTimeout(timer);timer=null;}if(!await flush())break;}if(conflict||pending||inflight)throw Error('Spielstand ist noch nicht sicher gespeichert.');return revision;};
// Market commands own their inventory and balance changes; never send a stale snapshot over a server transaction.
window.__legacyV42Refresh=async()=>{
 if(!boot.market)throw Error('Market account required');
 await window.__legacyV40Flush();
 const r=await fetch('/api/v42/club',{credentials:'same-origin',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Vereinsdaten nicht erreichbar');const d=await r.json();
 if(!Number.isSafeInteger(d.revision)||d.revision<revision||!d.state||!Array.isArray(d.locked))throw Error('Ungültiger Vereinsstand');
 if(busy||pending||inflight||conflict)throw Error('Neue lokale Änderungen bitte zuerst speichern.');
 revision=d.revision;current=JSON.stringify(d.state);window.__legacyV42Locked=new Set(d.locked);status='Auf Server gespeichert';persist();window.LegacyV42Host?.applyState(d.state);return d;
};
function exportState(){if(!current)return;const url=URL.createObjectURL(new Blob([current],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='LEGACY27-V39-Spielstand.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function recoverServerState(){
 if(!boot.market||!conflict||busy)return;
 if(!confirm('Der Server-Spielstand bleibt unverändert. Lokale Änderungen werden zuerst exportiert und zusätzlich als lokale Sicherung behalten. Anschließend den aktuellen Server-Spielstand laden?'))return;
 try{
  const backupKey=cacheKey+':recovery:'+Date.now();
  set.call(localStorage,backupKey,JSON.stringify({revision,current,pending,inflight}));
  exportState();
  const r=await fetch('/api/v42/club',{credentials:'same-origin',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Server nicht erreichbar');
  const d=await r.json();if(!Number.isSafeInteger(d.revision)||!d.state||!Array.isArray(d.locked))throw Error('Ungültiger Server-Spielstand');
  if(timer!==null){clearTimeout(timer);timer=null;}
  revision=d.revision;current=JSON.stringify(d.state);pending=null;inflight=null;conflict=false;window.__legacyV42Locked=new Set(d.locked);status='Server-Spielstand geladen; lokale Sicherung behalten';persist();window.LegacyV42Host?.applyState(d.state);window.LegacyV42Host?.render();
 }catch{alert('Wiederherstellung nicht möglich. Die lokalen Änderungen bleiben erhalten.');}
}
async function logout(){
 if(logoutPending)return;logoutPending=true;
 try{
  if(timer!==null){clearTimeout(timer);timer=null;}
  while(busy)await new Promise(r=>setTimeout(r,150));
  for(let i=0;i<5&&(pending||inflight)&&!conflict;i++){if(timer!==null){clearTimeout(timer);timer=null;}if(!await flush())break;}
  if(conflict||pending||inflight){alert('Der Spielstand ist noch nicht sicher auf dem Server. Bitte exportiere ihn oder versuche es erneut.');return;}
  stopping=true;const res=await fetch('/logout',{method:'POST',credentials:'same-origin',redirect:'follow'});if(!res.ok){stopping=false;throw new Error('Logout failed');}location.assign('/');
 }catch{alert('Abmeldung nicht möglich. Bitte versuche es erneut.');}finally{logoutPending=false;}
}
addEventListener('online',()=>{delay=750;schedule(0);});
addEventListener('beforeunload',event=>{if(pending||inflight){event.preventDefault();event.returnValue='';}});
addEventListener('DOMContentLoaded',()=>{
 const bar=document.createElement('div');bar.id='legacy-server-bar';Object.assign(bar.style,{position:'fixed',bottom:'8px',right:'8px',zIndex:'35',display:'flex',gap:'8px',alignItems:'center',padding:'8px',background:'#071723ed',border:'1px solid #456479',color:'#f4f9fb',font:'12px system-ui',maxWidth:'95vw',flexWrap:'wrap'});
 const statusEl=document.createElement('span');statusEl.id='legacy-server-status';bar.append(statusEl);
 for(const [label,action] of [['Speichern',()=>{if(timer!==null){clearTimeout(timer);timer=null;}void flush();}],['Export',exportState],...(boot.market?[['Konflikt lösen',()=>void recoverServerState()]]:[]),['Abmelden',()=>void logout()]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.className='button-dark';b.style.padding='5px 8px';b.style.fontSize='12px';b.addEventListener('click',action);bar.append(b);}
 document.body.append(bar);paint();
 const match=document.getElementById('match-root');const update=()=>{bar.style.display=match&&!match.classList.contains('hidden')?'none':'flex';};if(match)new MutationObserver(update).observe(match,{attributes:true,attributeFilter:['class']});update();
 if(pending||inflight)schedule(0);
});
})();
