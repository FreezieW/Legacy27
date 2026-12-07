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
function paint(){
 if(!document.body)return;
 const existing=document.getElementById('legacy-save-notice');
 const problem=conflict||cacheFailed||status.startsWith('Server offline');
 if(!problem){existing?.remove();return;}
 const message=conflict?'Dein Spielstand konnte nicht synchronisiert werden. Deine lokalen Änderungen werden gesichert.':cacheFailed?'Deine Änderungen konnten noch nicht lokal gesichert werden. Bitte lasse das Spiel geöffnet.':'Verbindung unterbrochen. Deine Änderungen werden erneut gespeichert.';
 const notice=existing||document.createElement('aside');notice.id='legacy-save-notice';notice.setAttribute('role','status');
 Object.assign(notice.style,{position:'fixed',bottom:'12px',left:'12px',zIndex:'90',maxWidth:'min(440px,calc(100vw - 24px))',padding:'12px',border:'1px solid #53697a',borderRadius:'6px',background:'#102532',color:'#f4f9fb',font:'14px system-ui',boxSizing:'border-box'});
 if(notice.dataset.message!==message){notice.dataset.message=message;notice.textContent=message;
  if(conflict&&boot.market){const b=document.createElement('button');b.type='button';b.className='button-dark';b.textContent='Spielstand wiederherstellen';b.style.marginTop='8px';b.addEventListener('click',()=>void recoverServerState());notice.append(document.createElement('br'),b);}
 }
 if(!existing)document.body.append(notice);
}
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
// Apply the exact committed server delta only against its exact base revision.
window.__legacyV4661RevisionMatches=value=>!busy&&!pending&&!inflight&&!conflict&&Number.isSafeInteger(value)&&revision===value;
window.__legacyV4661ApplyPatch=patch=>{
 if(!boot.market||!patch||busy||pending||inflight||conflict||patch.baseRevision!==revision||patch.revision!==revision+1||!patch.fields||!Array.isArray(patch.cards)||!Array.isArray(patch.locked))return false;
 try{
  const next=JSON.parse(current),byId=new Map(patch.cards.map(c=>[c.id,c]));
  if(byId.size!==patch.cards.length||patch.cards.some(c=>!next.cards.some(old=>old.id===c.id&&old.playerId===c.playerId))||Object.hasOwn(patch.fields,'cards'))return false;
  Object.assign(next,patch.fields);next.cards=next.cards.map(c=>byId.get(c.id)||c);
  if(timer!==null){clearTimeout(timer);timer=null;}
  revision=patch.revision;current=JSON.stringify(next);window.__legacyV42Locked=new Set(patch.locked);status='Auf Server gespeichert';persist();window.LegacyV42Host?.applyState(next);return true;
 }catch{return false;}
};
// A confirmed match reward changes server-owned inventory/coins/statistics.
 // Rebase an old local metadata snapshot on the server copy; preserve the
 // full old snapshot in recovery storage and copy ONLY permitted metadata.
window.__legacyV42RewardRefresh=async()=>{
 if(!boot.market)throw Error('Market account required');
 if(timer!==null){clearTimeout(timer);timer=null;}
 while(busy)await new Promise(r=>setTimeout(r,50));
 busy=true;
 try{
  const r=await fetch('/api/v42/club',{credentials:'same-origin',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Vereinsdaten nicht erreichbar');
  const d=await r.json();if(!Number.isSafeInteger(d.revision)||!d.state||!Array.isArray(d.locked))throw Error('Ungültiger Vereinsstand');
  const local=pending||inflight?.state;
  if(local){
   // Do not automatically overwrite changed lineup/settings in another tab.
   // Preserve the exact pending metadata and old operation ID as a local backup.
   set.call(localStorage,cacheKey+':reward-recovery:'+Date.now(),JSON.stringify({revision,current,pending,inflight}));
  }
  const next=structuredClone(d.state);
  if(local){
   const cards=new Set(next.cards.map(c=>c.id)),locked=new Set(d.locked);
   if(Array.isArray(local.squad)&&local.squad.length===11&&local.squad.every(id=>id===null||cards.has(id)&&!locked.has(id)))next.squad=local.squad;
   if(typeof local.formation==='string')next.formation=local.formation;
   if(typeof local.clubName==='string'&&local.clubName.length<=100)next.clubName=local.clubName;
   next.settings={...next.settings,...Object.fromEntries(['minutes','difficulty','autoSwitch','volume','zoom','mode','quality','sensitivity'].filter(k=>local.settings?.[k]!==undefined).map(k=>[k,local.settings[k]]))};
   // Don't copy coins, cards, packs, XP, match history or objective counters.
   if(local.squadBattles?.selected>=0&&local.squadBattles.selected<(next.squadBattles?.opponents?.length||0))next.squadBattles.selected=local.squadBattles.selected;
  }
  revision=d.revision;current=JSON.stringify(next);pending=JSON.stringify(next)===JSON.stringify(d.state)?null:next;inflight=null;conflict=false;window.__legacyV42Locked=new Set(d.locked);status=pending?'Lokale Einstellungen werden gespeichert':'Auf Server gespeichert';persist();window.LegacyV42Host?.applyState(next);
  return d;
 }finally{busy=false;if(pending&&!conflict)schedule(0);}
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
 document.addEventListener('click',event=>{const b=event.target.closest?.('[data-account-logout]');if(!b)return;event.preventDefault();event.stopPropagation();void logout();});
 paint();if(pending||inflight)schedule(0);
});
})();
