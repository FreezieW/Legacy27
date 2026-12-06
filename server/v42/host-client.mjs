import {mountMarket} from './client.mjs';
import {seededRandom,attachTraceRecorder} from './trace.mjs';
import {quicksellValue} from './rules.mjs';
const host=window.LegacyV42Host;
if(!window.__legacyV42Enabled||!host)throw Error('Missing V42 account host');
const config=await fetch('/v42/config.json',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Market config unavailable');return r.json();});
const pendingKey='legacy27-v42-op:'+window.__legacyV42User,proofKey='legacy27-v42-proof:'+window.__legacyV42User;
let pending=null,proof=null,working=false,market=null,marketRoot=null,lastRevision=null,lastLocks='',refreshing=null,recoveryTask=null;
try{pending=JSON.parse(sessionStorage.getItem(pendingKey)||'null');}catch{}
try{proof=JSON.parse(localStorage.getItem(proofKey)||'null');}catch{}
function persistPending(v){pending=v;try{if(v)sessionStorage.setItem(pendingKey,JSON.stringify(v));else sessionStorage.removeItem(pendingKey);}catch{}}
function persistProof(v){proof=v;try{if(v)localStorage.setItem(proofKey,JSON.stringify(v));else localStorage.removeItem(proofKey);}catch{if(v)host.toast('Matchnachweis konnte nur im aktuellen Tab zwischengespeichert werden.');}}
async function read(route,params={}){
 const q=new URLSearchParams(Object.entries(params).filter(([,v])=>v!==undefined&&v!==null&&v!==''));
 const r=await fetch('/api/v42/'+route+'?'+q,{credentials:'same-origin',signal:AbortSignal.timeout(15000)}),data=await r.json();if(!r.ok)throw Error(data.error||'Server nicht erreichbar');return data;
}
async function refresh(){
 if(refreshing)return refreshing;
 const request=(async()=>{const d=await window.__legacyV42Refresh();lastRevision=d.revision;lastLocks=JSON.stringify(d.locked);return d;})();
 refreshing=request;try{return await request;}finally{if(refreshing===request)refreshing=null;}
}
async function writeRaw(route,body,timeout=20000){
 const r=await fetch('/api/v42/'+route,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
 let data;try{data=await r.json();}catch{throw Error('Antwort nicht bestätigt. Bitte dieselbe Aktion erneut versuchen.');}
 if(!r.ok){const e=Error(data.error||'Aktion fehlgeschlagen');e.status=r.status;throw e;}return data;
}
// A lost response is not evidence that a write failed. The authenticated server
// returns its durable receipt or atomically prevents the old operation from executing.
async function reconcilePending(){
 if(!pending)return null;
 const old=pending;
 const status=await writeRaw('reconcile',{op:old.op});
 if(!['committed','cancelled'].includes(status.status))throw Error('Serverbestätigung unvollständig.');
 if(status.status==='committed')persistPending({...old,receipt:status.receipt});
 await refresh();persistPending(null);
 return status;
}
async function post(route,params={}){
 if(recoveryTask)await recoveryTask;
 if(working)throw Error('Eine Serveraktion läuft gerade. Bitte versuche es erneut.');working=true;
 try{
  if(refreshing)await refreshing.catch(()=>{});
  await window.__legacyV40Flush();
  const fingerprint=JSON.stringify([route,params]);
  if(pending){
   const same=pending.fingerprint===fingerprint,status=await reconcilePending();
   if(same&&status.status==='committed')return status.receipt;
   if(status.status==='cancelled')host.toast('Vorherige Aktion nicht ausgeführt. Du kannst fortfahren.');
  }
  persistPending({route,params,fingerprint,op:crypto.randomUUID()});
  try{
   const result=await writeRaw(route,{...params,op:pending.op});
   persistPending({...pending,receipt:result});
   // Do not turn a committed transaction into a failed action when a refresh raced.
   await refresh();persistPending(null);return result;
  }catch(e){
   // Even a rejected HTTP response can follow a committed request on retry.
   // Always check the operation journal before clearing the pending ID.
   try{
    const status=await reconcilePending();
    if(status.status==='committed')return status.receipt;
   }catch{throw Error('Aktion noch nicht bestätigt. Dein Spielstand bleibt gesichert.');}
   throw e;
  }
 }finally{working=false;}
}
async function retryPending(){
 if(!pending||working)return;
 working=true;
 try{if(refreshing)await refreshing.catch(()=>{});await window.__legacyV40Flush();const status=await reconcilePending();if(status)host.toast(status.status==='committed'?'Ausstehende Aktion bestätigt.':'Unterbrochene Aktion wurde sicher beendet.');}
 catch(e){/* Keep the exact pending ID; a genuine connectivity failure is handled by the next explicit action. */}
 finally{working=false;}
}
async function finishProof(game=null,result=null){
 if(!proof||working)return null;working=true;
 try{
  if(refreshing)await refreshing.catch(()=>{});await window.__legacyV40Flush();const p=proof;
  const r=await writeRaw('match-finish',{id:p.id,trace:p.trace,op:p.op},90000);
  await refresh();persistProof(null);
  if(game&&result){host.finishUI(game,result,r);if(r.score.join(':')!==result.score.join(':'))host.toast('Servergeprüftes Ergebnis: '+r.score.join(' : '));else host.toast('Matchbelohnung bestätigt.');}
  else host.toast('Ausstehende Matchbelohnung gutgeschrieben.');
  return r;
 }catch(e){if(e.status===409&&['Unknown match proof','Match proof expired or abandoned'].includes(e.message)){try{localStorage.setItem(proofKey+':recovery:'+proof.id,JSON.stringify(proof));await refresh();persistProof(null);host.toast('Das frühere Match ist serverseitig beendet. Ein neues Match ist möglich.');return {terminal:true};}catch{}}host.toast('Matchbelohnung noch nicht bestätigt. Der Nachweis bleibt gespeichert: '+e.message);return null;}
 finally{working=false;}
}
// A failed ancillary club refresh must not be reported as a failed market read.
const api={get:async(route,params)=>{const data=await read(route,params);if(!working)void refresh().catch(()=>{});return data;},post};
function mount(){
 const root=document.getElementById('v42-market-root');if(!root)return;if(root===marketRoot)return;
 market?.dispose();marketRoot=root;market=mountMarket(root,{api,card:host.card,player:host.player,catalog:host.catalog(),onBack:host.back});
}
window.LegacyV42={
 mount,post,prepare:async()=>{if(recoveryTask)await recoveryTask;if(working)throw Error('Eine Serveraktion läuft gerade. Bitte versuche es erneut.');working=true;try{if(refreshing)await refreshing.catch(()=>{});await window.__legacyV40Flush();if(pending)await reconcilePending();}finally{working=false;}},economy:(action,args)=>post('economy',{action,args}),quicksell:(p,card)=>quicksellValue(p,config,card),packOdds:()=>read('pack-odds'),season46:()=>read('season'),picks462:()=>read('picks'),
 seed:seed=>{window.__legacyV42Random=seededRandom(seed);},
 startMatch:async(mode,club)=>{
  if(recoveryTask)await recoveryTask;
  if(proof){if(!await finishProof())throw Error('Bitte bestätige zuerst die ausstehende Matchbelohnung.');}
  return post('match-start',{mode,club:club??null});
 },
 attachTrace:(game,ticket)=>{game.__legacyV42Trace=attachTraceRecorder(game);},
 finishMatch:async(game,ticket,result)=>{
  try{
   const trace=game.__legacyV42Trace.finish();persistProof({id:ticket.id,trace,op:crypto.randomUUID()});
   host.toast('Matchbelohnung wird auf dem Server geprüft …');await finishProof(game,result);
  }catch(e){host.toast(e.message||'Matchnachweis nicht verfügbar');}
 }
};
// Pending operations keep their original idempotency key and retry automatically.
let retryAfter=0;
function recoverPending(){
 if(recoveryTask||working||host.inMatch()||document.hidden||Date.now()<retryAfter||(!pending&&!proof))return;
 retryAfter=Date.now()+30000;
 const task=proof?finishProof():retryPending();recoveryTask=task;void task.finally(()=>{if(recoveryTask===task)recoveryTask=null;});
}
mount();
void refresh().catch(()=>{});void recoverPending();
if(pending||proof)host.toast('Eine ausstehende Aktion wird automatisch erneut geprüft.');
addEventListener('online',()=>{retryAfter=0;void recoverPending();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void recoverPending();});
setInterval(()=>void recoverPending(),15000);
setInterval(()=>{
 if(document.hidden||working||host.inMatch()||['transfers','communityMarket'].includes(host.view())||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 const before=lastRevision,locks=lastLocks;void refresh().then(d=>{if(before!==null&&(before!==d.revision||locks!==JSON.stringify(d.locked))&&!host.inMatch()&&['club','squad','inventory','shop'].includes(host.view()))host.render();}).catch(()=>{});
},30000);
