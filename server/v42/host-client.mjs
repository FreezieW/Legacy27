import {mountMarket} from './client.mjs';
import {seededRandom,attachTraceRecorder} from './trace.mjs';
import {quicksellValue} from './rules.mjs';
const host=window.LegacyV42Host;
if(!window.__legacyV42Enabled||!host)throw Error('Missing V42 account host');
const config=await fetch('/v42/config.json',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Market config unavailable');return r.json();});
const pendingKey='legacy27-v42-op:'+window.__legacyV42User,proofKey='legacy27-v42-proof:'+window.__legacyV42User;
let pending=null,proof=null,working=false,market=null,marketRoot=null,lastRevision=null,lastLocks='';
try{pending=JSON.parse(sessionStorage.getItem(pendingKey)||'null');}catch{}
try{proof=JSON.parse(localStorage.getItem(proofKey)||'null');}catch{}
function persistPending(v){pending=v;try{if(v)sessionStorage.setItem(pendingKey,JSON.stringify(v));else sessionStorage.removeItem(pendingKey);}catch{}}
function persistProof(v){proof=v;try{if(v)localStorage.setItem(proofKey,JSON.stringify(v));else localStorage.removeItem(proofKey);}catch{if(v)host.toast('Matchnachweis konnte nur im aktuellen Tab zwischengespeichert werden.');}}
async function read(route,params={}){
 const q=new URLSearchParams(Object.entries(params).filter(([,v])=>v!==undefined&&v!==null&&v!==''));
 const r=await fetch('/api/v42/'+route+'?'+q,{credentials:'same-origin',signal:AbortSignal.timeout(15000)}),data=await r.json();if(!r.ok)throw Error(data.error||'Server nicht erreichbar');return data;
}
async function refresh(){const d=await window.__legacyV42Refresh();lastRevision=d.revision;lastLocks=JSON.stringify(d.locked);return d;}
async function writeRaw(route,body,timeout=20000){
 const r=await fetch('/api/v42/'+route,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
 let data;try{data=await r.json();}catch{throw Error('Antwort nicht bestätigt. Bitte dieselbe Aktion erneut versuchen.');}
 if(!r.ok){const e=Error(data.error||'Aktion fehlgeschlagen');e.status=r.status;throw e;}return data;
}
async function post(route,params={}){
 if(working)throw Error('Bitte warte auf die laufende Serveraktion.');working=true;
 try{
  await window.__legacyV40Flush();
  const fingerprint=JSON.stringify([route,params]);
  if(pending&&pending.fingerprint!==fingerprint){
   if(pending.receipt){await refresh();persistPending(null);}
   else throw Error('Eine vorherige Aktion ist noch nicht bestätigt. Nutze „Aktion erneut prüfen“.');
  }
  if(!pending)persistPending({route,params,fingerprint,op:crypto.randomUUID()});
  let result=pending.receipt;
  if(!result){
   try{result=await writeRaw(route,{...params,op:pending.op});}
   catch(e){if(e.status>=400&&e.status<500&&e.status!==429)persistPending(null);throw e;}
   persistPending({...pending,receipt:result});
  }
  await refresh();persistPending(null);return result;
 }finally{working=false;}
}
async function retryPending(){
 if(!pending)return;
 const p=pending;try{await post(p.route,p.params);host.toast('Ausstehende Serveraktion bestätigt.');if(!host.inMatch())host.render();}catch(e){host.toast(e.message);}
}
async function finishProof(game=null,result=null){
 if(!proof||working)return null;working=true;
 try{
  await window.__legacyV40Flush();const p=proof;
  const r=await writeRaw('match-finish',{id:p.id,trace:p.trace,op:p.op},90000);
  await refresh();persistProof(null);
  if(game&&result){host.finishUI(game,result,r);if(r.score.join(':')!==result.score.join(':'))host.toast('Servergeprüftes Ergebnis: '+r.score.join(' : '));else host.toast('Matchbelohnung bestätigt.');}
  else host.toast('Ausstehende Matchbelohnung gutgeschrieben.');
  return r;
 }catch(e){host.toast('Matchnachweis gespeichert. Erneut prüfen: '+e.message);return null;}
 finally{working=false;}
}
const api={get:async(route,params)=>{await refresh();return read(route,params);},post};
function mount(){
 const root=document.getElementById('v42-market-root');if(!root)return;if(root===marketRoot)return;
 market?.dispose();marketRoot=root;market=mountMarket(root,{api,card:host.card,player:host.player,catalog:host.catalog(),onBack:host.back});
}
window.LegacyV42={
 mount,post,economy:(action,args)=>post('economy',{action,args}),quicksell:p=>quicksellValue(p,config),
 seed:seed=>{window.__legacyV42Random=seededRandom(seed);},
 startMatch:async(mode,club)=>{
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
function addRecoveryButtons(){
 const bar=document.getElementById('legacy-server-bar');if(!bar||bar.querySelector('[data-v42-recover]'))return;
 const b=document.createElement('button');b.type='button';b.dataset.v42Recover='1';b.textContent='Aktion erneut prüfen';b.className='button-dark';b.addEventListener('click',()=>{if(proof)void finishProof();else if(pending)void retryPending();else void refresh().then(()=>host.toast('Vereinsstand aktuell')).catch(e=>host.toast(e.message));});bar.append(b);
}
addRecoveryButtons();document.addEventListener('DOMContentLoaded',addRecoveryButtons,{once:true});mount();
void refresh().catch(e=>host.toast(e.message));
if(pending)host.toast('Eine Serveraktion wartet auf Bestätigung. Nutze „Aktion erneut prüfen“.');
if(proof)host.toast('Eine Matchbelohnung wartet auf Bestätigung. Nutze „Aktion erneut prüfen“.');
setInterval(()=>{
 if(document.hidden||working||host.inMatch()||['transfers','communityMarket'].includes(host.view())||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 const before=lastRevision,locks=lastLocks;void refresh().then(d=>{if(before!==null&&(before!==d.revision||locks!==JSON.stringify(d.locked))&&!host.inMatch()&&['club','inventory','shop'].includes(host.view()))host.render();}).catch(()=>{});
},30000);
