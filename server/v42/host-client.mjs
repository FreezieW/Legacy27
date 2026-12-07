import {mountMarket} from './client.mjs';
import {seededRandom,attachTraceRecorder} from './trace.mjs';
import {quicksellValue} from './rules.mjs';
const host=window.LegacyV42Host;
if(!window.__legacyV42Enabled||!host)throw Error('Missing V42 account host');
const config=await fetch('/v42/config.json',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Market config unavailable');return r.json();});
const pendingKey='legacy27-v42-op:'+window.__legacyV42User,proofKey='legacy27-v42-proof:'+window.__legacyV42User;
let pending=null,proof=null,working=false,market=null,marketRoot=null,lastRevision=null,lastLocks='',refreshing=null,recoveryTask=null,proofTask=null,needsRewardRefresh=false,liveSettlement=null;
try{pending=JSON.parse(sessionStorage.getItem(pendingKey)||'null');}catch{}
try{proof=JSON.parse(localStorage.getItem(proofKey)||'null');}catch{}
function persistPending(v){pending=v;try{if(v)sessionStorage.setItem(pendingKey,JSON.stringify(v));else sessionStorage.removeItem(pendingKey);}catch{}}
function persistProof(v){
 const old=proof;proof=v;
 try{if(v)localStorage.setItem(proofKey,JSON.stringify(v));else{const stored=JSON.parse(localStorage.getItem(proofKey)||'null');if(!stored||stored.id===old?.id)localStorage.removeItem(proofKey);}}
 catch{if(v)host.toast('Matchnachweis konnte nur im aktuellen Tab zwischengespeichert werden.');}
}
function adoptProof(){try{const saved=JSON.parse(localStorage.getItem(proofKey)||'null');if(saved&&!proof)proof=saved;}catch{}}
function archiveProof(p){try{localStorage.setItem(proofKey+':recovery:'+p.id,JSON.stringify(p));}catch{}if(proof?.id===p.id)persistProof(null);}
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
 if(proofTask)await proofTask;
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
   if(route==='match-start'&&(window.__legacyV4661ApplyPatch?.(result.clubPatch)===true||window.__legacyV4661RevisionMatches?.(result.clubVersion)===true)){lastRevision=result.clubVersion;if(result.clubPatch)lastLocks=JSON.stringify(result.clubPatch.locked);}else await refresh();persistPending(null);return result;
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
// Match settlement is independent of unrelated metadata saves and menu lifetime.
 // Its durable receipt, not a subsequent club refresh, determines success.
async function finishProof(game=null,result=null,fresh=false){
 adoptProof();
 if(proofTask)return proofTask;
 if(!proof)return {clear:true};
 const p=proof;
 const task=(async()=>{
  async function confirmed(r){
   if(proof?.id===p.id)persistProof(null);
   if(liveSettlement?.id===p.id)liveSettlement=null;
   const applied=window.__legacyV4661ApplyPatch?.(r.clubPatch)===true;
   needsRewardRefresh=!applied;
   if(applied){lastRevision=r.clubPatch.revision;lastLocks=JSON.stringify(r.clubPatch.locked);}
   else{try{const d=await window.__legacyV42RewardRefresh?.();needsRewardRefresh=!d;if(d){lastRevision=d.revision;lastLocks=JSON.stringify(d.locked);}}catch{/* retain confirmed receipt; next start refreshes */}}
   let shown=false;if(game&&result){try{shown=host.finishUI(game,result,r)===true;}catch{}}
   host.toast('Matchbelohnung bestätigt.');
   if(!host.inMatch()&&!shown)try{host.render();}catch{}
   return r;
  }
  async function status(){
   const state=await read('match-status',{id:p.id});
   if(state.status==='finished'&&state.receipt)return confirmed(state.receipt);
   if(['review','expired','abandoned','unknown'].includes(state.status)){
    archiveProof(p);if(liveSettlement?.id===p.id)liveSettlement=null;host.toast(state.status==='review'?'Spielnachweis konnte nicht eindeutig geprüft werden. Er bleibt gesichert; ein neues Match ist möglich.':'Das frühere Match ist serverseitig beendet. Der Nachweis bleibt gesichert.');
    return {terminal:true};
   }
   return null;
  }
  try{
   if(!fresh){const resolved=await status();if(resolved)return resolved;}
   const r=await writeRaw('match-finish',{id:p.id,trace:p.trace,op:p.op},90000);
   return confirmed(r);
  }catch(e){
   try{const resolved=await status();if(resolved)return resolved;}catch{}
   host.toast('Matchbelohnung wird automatisch erneut geprüft. Bei Bedarf erneut auf SPIELEN tippen.');return null;
  }
 })();
 proofTask=task;
 try{return await task;}finally{if(proofTask===task)proofTask=null;}
}
// A failed ancillary club refresh must not be reported as a failed market read.
const api={get:(route,params)=>read(route,params),post};
function mount(){
 const root=document.getElementById('v42-market-root');if(!root)return;if(root===marketRoot)return;
 market?.dispose();marketRoot=root;market=mountMarket(root,{api,card:host.card,player:host.player,catalog:host.catalog(),onBack:host.back});
}
window.LegacyV42={
 mount,post,prepare:async()=>{if(recoveryTask)await recoveryTask;if(proofTask)await proofTask;if(working)throw Error('Eine Serveraktion läuft gerade. Bitte versuche es erneut.');working=true;try{if(refreshing)await refreshing.catch(()=>{});await window.__legacyV40Flush();if(pending)await reconcilePending();}finally{working=false;}},economy:(action,args)=>post('economy',{action,args}),quicksell:(p,card)=>quicksellValue(p,config,card),packOdds:()=>read('pack-odds'),season46:()=>read('season'),picks462:()=>read('picks'),
 seed:seed=>{window.__legacyV42Random=seededRandom(seed);},
 startMatch:async(mode,club)=>{
  if(recoveryTask)await recoveryTask;
  if(needsRewardRefresh){const d=await window.__legacyV42RewardRefresh?.();if(!d)throw Error('Vereinsfortschritt wird synchronisiert.');needsRewardRefresh=false;}
  adoptProof();if(proofTask)await proofTask;
  if(proof&&!await finishProof())throw Error('Matchbelohnung wird noch automatisch geprüft. Bitte versuche den Matchstart erneut.');
  return post('match-start',{mode,club:club??null,engineVersion:'46.5.3'});
 },
 attachTrace:(game,ticket)=>{
  const rec=game.__legacyV42Trace=attachTraceRecorder(game);let offset=0,pendingChunk=null,sending=false,disabled=false;
  const timer=setInterval(async()=>{
   if(game.ended||!game.running){clearInterval(timer);return;}if(sending||disabled||document.hidden)return;
   const chunk=pendingChunk||rec.checkpoint(offset);if(!chunk?.events.length)return;
   pendingChunk=chunk;sending=true;
   try{const reply=await writeRaw('match-checkpoint',{id:ticket.id,op:crypto.randomUUID(),offset:chunk.offset,trace:{events:chunk.events,ticks:chunk.ticks}},20000);
    if(reply.accepted&&reply.offset===chunk.offset+chunk.events.length){offset=reply.offset;pendingChunk=null;}else if(!reply.busy)disabled=true;
   }catch{/* retry same immutable chunk; full final trace remains available */}
   finally{sending=false;}
  },5000);
  game.__v4661StopCheckpoint=()=>clearInterval(timer);
 },
 finishMatch:async(game,ticket,result)=>{
  try{
   game.__v4661StopCheckpoint?.();const trace=game.__legacyV42Trace.finish();persistProof({id:ticket.id,trace,op:crypto.randomUUID()});
   liveSettlement={id:ticket.id,game,result};host.toast('Matchbelohnung wird auf dem Server geprüft …');return await finishProof(game,result,true);
  }catch(e){host.toast(e.message||'Matchnachweis nicht verfügbar');return null;}
 }
};
// Pending operations keep their original idempotency key and retry automatically.
let retryAfter=0;
function recoverPending(){
 adoptProof();if(recoveryTask||proofTask||working||host.inMatch()||document.hidden||Date.now()<retryAfter||(!pending&&!proof))return;
 retryAfter=Date.now()+5000;
 const task=proof?finishProof(liveSettlement?.game,liveSettlement?.result):retryPending();recoveryTask=task;void task.finally(()=>{if(recoveryTask===task)recoveryTask=null;});
}
mount();
void refresh().catch(()=>{});void recoverPending();
if(pending||proof)host.toast('Eine ausstehende Aktion wird automatisch erneut geprüft.');
addEventListener('online',()=>{retryAfter=0;void recoverPending();});
addEventListener('storage',e=>{if(e.key===proofKey){adoptProof();retryAfter=0;void recoverPending();}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void recoverPending();});
setInterval(()=>void recoverPending(),5000);
setInterval(()=>{
 if(document.hidden||working||proofTask||host.inMatch()||['transfers','communityMarket'].includes(host.view())||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 const before=lastRevision,locks=lastLocks;void refresh().then(d=>{if(before!==null&&(before!==d.revision||locks!==JSON.stringify(d.locked))&&!host.inMatch()&&['club','squad','inventory','shop'].includes(host.view()))host.render();}).catch(()=>{});
},60000);
