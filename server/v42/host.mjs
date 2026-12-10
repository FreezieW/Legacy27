import {upgrade81} from '../v487/upgrade.mjs';
import {buyCosmetic} from '../v486/store.mjs';
import {randomUUID,randomBytes,createHmac} from 'node:crypto';
import {ReplayQueue} from './replay-queue.mjs';
import {clubPatch,repairPlayed,missingPlayed} from './settlement-patch.mjs';
import {verifyOwnedLineup,LineupError} from '../v40/roster.mjs';
import {MarketStore} from './store.mjs';
import {compileLegacyEconomy,persistEconomyDelta,identifyEarnedPacks} from './economy.mjs';
import {initializeInventory,assertEconomySnapshot} from './ownership.mjs';
import {MAX_EVENTS,MAX_TICKS} from './trace.mjs';
import {matchReward,competitiveMatchReward} from './economy-config.mjs';
import {seasonAction,seasonView,recordSeasonMatch} from '../v46/store.mjs';
import {pickView,redeemPick} from '../v462/picks.mjs';
import {friendlyEligible,noReward} from './friendly-rewards.mjs';
export const MATCH_ENGINE_VERSION='48.8.1';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fail=m=>{throw Error(m);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const allowedSettings={minutes:[2,4,6,8],difficulty:[1,2,3,4,5,6,7],autoSwitch:[true,false],volume:[true,false],zoom:[1.6,1.9,2.05,2.25,2.45],mode:['buttons','combined'],quality:['low','medium','high'],sensitivity:[75,100,125]};
export function metadataSave(before,requested,locked,catalog){
 if(!before||!requested||typeof requested.clubName!=='string'||requested.clubName.length>100||!Object.hasOwn(catalog.formations,requested.formation))fail('Invalid club metadata');
 const next=structuredClone(requested),old=structuredClone(before);
 // Only a real lineup change may increment the original club-change objective.
 const changes=(requested.squad||[]).filter((id,i)=>id!==before.squad[i]).length;
 const proposed=Number(next.activity?.clubChanges||0),prior=Number(old.activity?.clubChanges||0);
 if(!Number.isSafeInteger(proposed)||proposed<prior)fail('Invalid club activity');
 next.activity={...next.activity,clubChanges:prior};old.activity={...old.activity,clubChanges:prior};
 if(next.squadBattles&&old.squadBattles){const n=next.squadBattles.selected;if(!Number.isInteger(n)||n<0||n>=Math.max(1,old.squadBattles.opponents.length))fail('Invalid opponent selection');next.squadBattles={...next.squadBattles,selected:old.squadBattles.selected};}
 assertEconomySnapshot(old,next,locked);
 const priorById=new Map(before.cards.map(c=>[c.id,c]));
 for(const card of requested.cards){const p=priorById.get(card.id);for(const k of ['games','goals','assists'])if((card[k]||0)!==(p[k]||0))fail('Card statistics require server result');}
 const settings={...before.settings};for(const [k,values] of Object.entries(allowedSettings))if(requested.settings?.[k]!==undefined){if(!values.includes(requested.settings[k])&&requested.settings[k]!==before.settings?.[k])fail('Invalid setting');settings[k]=requested.settings[k];}
 const drafts={};for(const [k,v] of Object.entries(requested.sbcDrafts||{})){if(!/^(neymar|coutinho|starterRoad|bronzeTrade|silverTrade)-[0-3]$/.test(k)||!Array.isArray(v)||v.length>11||v.some(x=>x!==null&&(!priorById.has(x)||locked.has(x))))fail('Invalid SBC draft');drafts[k]=v;}
 // Build output from the authoritative object, not from arbitrary new client keys.
 const result={...before,clubName:requested.clubName,formation:requested.formation,squad:requested.squad,settings,sbcDrafts:drafts,activity:{...before.activity,clubChanges:prior+changes}};
 if(before.squadBattles&&requested.squadBattles)result.squadBattles={...before.squadBattles,selected:requested.squadBattles.selected};
 return result;
}
const playerKeys=['id','first','last','pos','ovr','stats','skills','weakFoot','foot','height','weight','skin','hair','shirt','boot','model','nation','club','league','rarity','type','matchChemistry','matchChemistryFactor'];
const compact=p=>Object.fromEntries(playerKeys.filter(k=>p[k]!==undefined).map(k=>[k,p[k]]));
export class MarketHost extends MarketStore{
 constructor({pool,tx,source,config,secret,authority,log=()=>{},seasonClock=Date.now,pickClock=Date.now,workerUrl=new URL('./replay-worker.mjs',import.meta.url)}){
  const economy=compileLegacyEconomy(source);
  super({pool,tx,catalog:economy.catalog,config,secret,authority});Object.assign(this,{economy,log,workerUrl,seasonClock,pickClock});this.replayQueue=new ReplayQueue(workerUrl,log);this.completing=new Map();this.proofRecoveryBusy=false;this.proofRecoveryTimer=null;this.expiryTimer=null;this.expiryGeneration=0;this.closed=false;
 }
 async ensureClub(user){
  // Already-initialized clubs do not need a global write lock or a full state transfer.
  const quick=(await this.pool.query("SELECT i.user_id IS NOT NULL AS initialized,NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(c.state->'unopened')='array' THEN c.state->'unopened' ELSE '[]'::jsonb END) p WHERE coalesce(p->>'instanceId','')='') AS packs_ready FROM legacy_clubs c LEFT JOIN legacy_v42_initialized i ON i.user_id=c.user_id WHERE c.user_id=$1",[user])).rows[0];
  if(quick?.initialized&&quick.packs_ready)return true;
  return this.tx(async c=>{
   await this.lock(c);
   const row=(await c.query('SELECT state,revision FROM legacy_clubs WHERE user_id=$1 FOR UPDATE',[user])).rows[0];if(!row)fail('Club unavailable');
   const exists=(await c.query('SELECT 1 FROM legacy_v42_initialized WHERE user_id=$1',[user])).rowCount;
   if(!exists){const state=this.economy.prepare(row.state);await c.query('UPDATE legacy_clubs SET state=$2::jsonb WHERE user_id=$1',[user,JSON.stringify(state)]);await initializeInventory(c,user,this.catalog);}else if(identifyEarnedPacks(row.state)){await c.query('UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1',[user,JSON.stringify(row.state)]);}
   return true;
  });
 }
 async repairBattle(c,user,state){
  const missing=missingPlayed(state);if(!missing.length)return state;
  const sb=state.squadBattles,from=new Date(Number(sb.week)-300000);if(!Number.isFinite(from.getTime()))return state;
  const rows=(await c.query("SELECT id,battle,jsonb_build_object('score',receipt->'score','matchAward',receipt->'matchAward') AS receipt,submitted_at,started_at FROM legacy_v42_match_proofs WHERE user_id=$1 AND mode='squad' AND status='finished' AND receipt IS NOT NULL AND COALESCE(submitted_at,started_at)>=$2 AND battle->>'club'=ANY($3::text[]) ORDER BY started_at DESC LIMIT 200",[user,from.toISOString(),[...new Set(missing.map(h=>h.club))]])).rows;
  const repaired=repairPlayed(state,rows),remaining=missingPlayed(repaired).length;this.log('v4661_historical_repair',{restored:missing.length-remaining,unresolved:remaining});return repaired;
 }
 async clubView(user){
  await this.ensureClub(user);
  const quick=(await this.pool.query("SELECT state,revision,ARRAY(SELECT card_id FROM legacy_v42_auctions WHERE seller=$1 AND status='active') AS locked FROM legacy_clubs WHERE user_id=$1",[user])).rows[0];if(!quick)fail('Club unavailable');
  const needsAlias=s=>Array.isArray(s?.squad)&&s.squad.some(id=>id!==null&&!s.cards.some(card=>card.id===id));
  if(!needsAlias(quick.state)&&missingPlayed(quick.state).length===0)return {state:quick.state,revision:Number(quick.revision),locked:quick.locked};
  return this.tx(async c=>{await this.lock(c);const row=(await c.query('SELECT state,revision FROM legacy_clubs WHERE user_id=$1 FOR UPDATE',[user])).rows[0];const locked=await this.locked(c,user);let next=await this.repairBattle(c,user,row.state);
   // Repair only unambiguous aliases, and only if all eleven are owned and valid.
   // Incomplete/ambiguous clubs remain untouched so the editor can be used.
   if(Array.isArray(next?.squad)&&next.squad.some(id=>id!==null&&!next.cards.some(card=>card.id===id))){
    try{next=await verifyOwnedLineup(c,user,{DATA:this.catalog},next,locked);}catch(e){if(!(e instanceof LineupError))throw e;}
   }
   if(next!==row.state){const fixed=(await c.query('UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1 RETURNING revision',[user,JSON.stringify(next)])).rows[0];row.revision=fixed.revision;this.log('v4661_club_repaired',{played:next.squadBattles?.played?.length||0});}
   return {state:next,revision:Number(row.revision),locked:[...locked]};});
 }
 async saveMetadata(c,user,before,requested){return metadataSave(before,requested,await this.locked(c,user),this.catalog);}
 async pickView(user){return pickView(this,user,this.pickClock());}
 async seasonView(user){return seasonView(this,user,this.seasonClock());}
 async economyAction(user,op,action,args={}){
  return this.operation(user,op,['economy',action,args],async c=>{
   const clubs=await this.clubs(c,[user]),before=clubs.get(user),locked=await this.locked(c,user);
   if(action==='upgrade487-81')return upgrade81(this,c,user,args,clubs,before,locked);
   if(action==='cosmetic486-buy')return buyCosmetic(this,c,user,clubs,args?.id);
   if(action==='pick462-redeem')return redeemPick(this,c,user,args,clubs,before,locked);
   if(action==='season46-claim'||action==='season46-sbc')return seasonAction(this,c,user,action,args,clubs,before,locked,this.seasonClock());
   const result=this.economy.command(await this.repairBattle(c,user,before),action,args,locked);
   if(!same(before,result.state)){await persistEconomyDelta(c,user,before,result.state,locked);clubs.set(user,result.state);await this.persist(c,clubs);}
   return {message:result.message,draw:result.draw};
  });
 }
 async matchStart(user,op,mode,club){
  return this.operation(user,op,['match-start',mode,club??null],async c=>{
   const clubs=await this.clubs(c,[user]),before=clubs.get(user),locked=await this.locked(c,user);
   const s=await verifyOwnedLineup(c,user,{DATA:this.catalog},await this.repairBattle(c,user,before),locked);
   if(!allowedSettings.minutes.includes(s.settings.minutes)||!allowedSettings.difficulty.includes(s.settings.difficulty))fail('Invalid match settings');
   const r=this.economy.matchOptions(s,{mode,club},locked),id=randomUUID(),seed=randomBytes(4).readUInt32LE();
   const opts={...r.options,home:r.options.home.map(compact),away:r.options.away.map(compact)};
   const bench=[...new Map(s.cards.filter(x=>!locked.has(x.id)&&this.catalog.byId.has(x.playerId)).map(x=>[x.playerId,compact(this.catalog.byId.get(x.playerId))])).values()];
   // Submitted evidence must be settled, not abandoned by a second tab or match start.
   const pending=(await c.query("SELECT id FROM legacy_v42_match_proofs WHERE user_id=$1 AND status='active' AND submitted_trace IS NOT NULL FOR UPDATE",[user])).rows[0];
   if(pending)fail('Match reward processing; retry saved trace');
   await c.query("UPDATE legacy_v42_match_proofs SET status='abandoned' WHERE user_id=$1 AND status='active' AND submitted_trace IS NULL",[user]);
   const row=(await c.query('INSERT INTO legacy_v42_match_proofs(id,user_id,mode,seed,options,bench,battle,squad,engine_version) VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9) RETURNING started_at',[id,user,mode,seed,JSON.stringify(opts),JSON.stringify(bench),JSON.stringify(r.battle?{...r.battle,week:r.state.squadBattles.week,round:r.state.squadBattles.round}:null),JSON.stringify(s.squad),MATCH_ENGINE_VERSION])).rows[0];
   const changed=!same(before,r.state);const revision=Number((await c.query(changed?'UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1 RETURNING revision':'SELECT revision FROM legacy_clubs WHERE user_id=$1',changed?[user,JSON.stringify(r.state)]:[user])).rows[0].revision);
   return {id,seed,options:opts,clubVersion:revision,clubPatch:changed?clubPatch(before,r.state,revision,locked):null,battle:r.battle?{...r.battle,week:r.state.squadBattles.week,round:r.state.squadBattles.round}:null,engineVersion:MATCH_ENGINE_VERSION,startedAt:row.started_at.toISOString()};
  });
 }
 replayData(ticket,trace,elapsed){return {key:ticket.id,options:ticket.options,seed:Number(ticket.seed),trace,bench:ticket.bench,elapsed,version:ticket.engine_version,startedAt:new Date(ticket.started_at).getTime()};}
 async replay(ticket,trace,elapsed){return this.replayQueue.submit(this.replayData(ticket,trace,elapsed));}
 async checkpoint(user,id,offset,trace){
  if(!uuid.test(id||'')||!Number.isInteger(offset)||offset<0||offset>MAX_EVENTS||!trace||!Array.isArray(trace.events)||!Number.isInteger(trace.ticks)||trace.ticks<1||trace.ticks>MAX_TICKS||offset+trace.events.length>MAX_EVENTS)return {accepted:false};
  if(this.replayQueue.busy)return {accepted:false,busy:true};
  const ticket=(await this.pool.query("SELECT id,options,seed,bench,engine_version,started_at,extract(epoch FROM clock_timestamp()-started_at)*1000 AS elapsed FROM legacy_v42_match_proofs WHERE id=$1 AND user_id=$2 AND status='active' AND submitted_trace IS NULL AND expires_at>clock_timestamp()",[id,user])).rows[0];
  if(!ticket||trace.ticks*1000/60>Number(ticket.elapsed)+2000)return {accepted:false};
  return this.replayQueue.submit({...this.replayData(ticket,trace,Number(ticket.elapsed)),kind:'checkpoint',offset},true);
 }
 async matchStatus(user,id){
  if(id==null){
   const row=(await this.pool.query("SELECT id FROM legacy_v42_match_proofs WHERE user_id=$1 AND status='active' AND submitted_trace IS NOT NULL",[user])).rows[0];
   return row?{status:'processing',id:row.id}:{status:'clear'};
  }
  if(!uuid.test(id||''))fail('Unknown match proof');
  const row=(await this.pool.query("SELECT status,receipt,submitted_at,verification_error,engine_version,expires_at>clock_timestamp() AS open FROM legacy_v42_match_proofs WHERE id=$1 AND user_id=$2",[id,user])).rows[0];
  if(!row)return {status:'unknown'};
  if(row.receipt)return {status:'finished',receipt:row.receipt};
  return {status:row.status==='active'&&row.submitted_at?'processing':row.status==='active'&&!row.open&&row.engine_version!==null?'expired':row.status,error:row.verification_error||null};
 }
 async matchFinish(user,id,trace){
  if(!uuid.test(id||''))fail('Unknown match proof');
  const journalStart=performance.now();
  const ticket=await this.tx(async c=>{
   const row=(await c.query("SELECT *,extract(epoch FROM clock_timestamp()-started_at)*1000 AS elapsed,expires_at>clock_timestamp() AS open FROM legacy_v42_match_proofs WHERE id=$1 AND user_id=$2 FOR UPDATE",[id,user])).rows[0];
   if(!row)fail('Unknown match proof');if(row.receipt)return row;
   if(row.status==='review')fail('Match proof could not be verified');
   if(row.status!=='active'||(!row.open&&!row.submitted_trace&&row.engine_version!==null))fail('Match proof expired or abandoned');
   if(!row.submitted_trace){
    if(!trace||!Array.isArray(trace.events)||trace.events.length>MAX_EVENTS||!Number.isInteger(trace.ticks)||trace.ticks>MAX_TICKS||trace.ticks<1)fail('Invalid match trace');
    if(trace.ticks*1000/60>Math.min(Number(row.elapsed),new Date(row.expires_at).getTime()-new Date(row.started_at).getTime())+2000)fail('Invalid match trace length or elapsed time');
    const saved=(await c.query("UPDATE legacy_v42_match_proofs SET submitted_trace=$2::jsonb,submitted_at=clock_timestamp(),verification_error=NULL WHERE id=$1 RETURNING submitted_at",[id,JSON.stringify(trace)])).rows[0];
    row.submitted_trace=trace;row.submitted_at=saved.submitted_at;
   }
   return row;
  });
  if(ticket.receipt)return ticket.receipt;
  this.log('v4661_journal',{mode:ticket.mode,ms:Math.round(performance.now()-journalStart)});
  return this.completeSubmitted(ticket);
 }
 async completeSubmitted(ticket){
  if(this.completing.has(ticket.id))return this.completing.get(ticket.id);
  const task=this.completeSubmittedOnce(ticket);this.completing.set(ticket.id,task);
  try{return await task;}finally{if(this.completing.get(ticket.id)===task)this.completing.delete(ticket.id);}
 }
 async completeSubmittedOnce(ticket){
  const totalStart=performance.now();let replayMs=0;
  const {id,user_id:user}=ticket;
  if(ticket.receipt)return ticket.receipt;
  const elapsed=Math.min(new Date(ticket.submitted_at).getTime(),new Date(ticket.expires_at).getTime())-new Date(ticket.started_at).getTime();
  let proof=ticket.verified_result;
  if(!proof){
   try{const start=performance.now();proof=await this.replay(ticket,ticket.submitted_trace,Math.max(0,elapsed));replayMs=performance.now()-start;}
   catch(e){
    const reason=String(e.message||'');
    const invalid=new Set(['Invalid trace controls','Invalid trace action','Invalid post-match trace','Invalid tick batch','Unexpected paused or finished simulation','Invalid action phase','Invalid half transition','Invalid replay skip','Invalid substitution','Unknown trace event','Match did not complete','Invalid match trace length or elapsed time']);
    if(invalid.has(reason)){
     const resolved=await this.tx(async c=>{await this.lock(c);const row=(await c.query("SELECT status,receipt,verified_result FROM legacy_v42_match_proofs WHERE id=$1 AND user_id=$2 FOR UPDATE",[id,user])).rows[0];if(row?.receipt)return row.receipt;if(row?.status==='active'&&!row.verified_result)await c.query("UPDATE legacy_v42_match_proofs SET status='review',verification_error=$2 WHERE id=$1",[id,reason]);return null;});
     if(resolved)return resolved;
     this.log('v4652_proof_review',{reason});fail('Match proof could not be verified');
    }
    this.log('v4652_proof_retry',{reason:/busy/.test(reason)?'busy':/timed out/.test(reason)?'timeout':'verifier_unavailable'});
    throw e;
   }
   // A successful verifier result is server-generated, durable and never
   // overwritten by an HTTP client. Retry transient settlement errors without re-simulating.
   await this.pool.query("UPDATE legacy_v42_match_proofs SET verified_result=$2::jsonb WHERE id=$1 AND status='active' AND verified_result IS NULL",[id,JSON.stringify(proof)]);
  }
  const settleStart=performance.now();let queries=0;
  const receipt=await this.tx(async raw=>{
   const c={query:(...args)=>{queries++;return raw.query(...args);}};
   await this.lock(c);
   const row=(await c.query("SELECT * FROM legacy_v42_match_proofs WHERE id=$1 AND user_id=$2 FOR UPDATE",[id,user])).rows[0];
   if(!row)fail('Unknown match proof');if(row.receipt)return row.receipt;if(row.status!=='active'||!row.submitted_trace||!row.verified_result)fail('Match proof expired or abandoned');
   proof=row.verified_result;
   const clubs=await this.clubs(c,[user]),before=clubs.get(user),locked=await this.locked(c,user);
   // Original result formula, with the result supplied only by the headless verifier.
   const input={...await this.repairBattle(c,user,before),squad:row.squad};
   const reward=row.mode==='friendly'&&!await friendlyEligible(c,user,id)?noReward('Matchbelohnung bereits registriert'):row.mode==='squad'&&['46.5.3','46.6.2','46.6.5','47.0','47.2','47.3','48.0','48.2','48.3'].includes(row.engine_version)?competitiveMatchReward(proof.result.score):matchReward(proof.result.score);
   const r=this.economy.settleVerified(input,{mode:row.mode,result:proof.result,battle:row.battle,reward},locked);
   r.state.squad=before.squad;
   for(const id of proof.scorers){const card=r.state.cards.find(x=>x.playerId===id);if(card&&!locked.has(card.id))card.goals=(card.goals||0)+1;}
   // Original match games increments must not modify a newly listed card.
   for(const card of r.state.cards)if(locked.has(card.id)){const old=before.cards.find(x=>x.id===card.id);Object.assign(card,old);}
   if(row.mode==='squad'&&r.matchAward&&r.state.squadBattles?.history?.length){
    const sb=r.state.squadBattles,h=sb.history[0];h.matchId=id;h.week=sb.week;
    r.matchAward={...r.matchAward,matchId:id,club:row.battle?.club,week:sb.week,round:h.round};
   }
   await persistEconomyDelta(c,user,before,r.state,locked);
   const rev=Number((await c.query('UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1 RETURNING revision',[user,JSON.stringify(r.state)])).rows[0].revision);
   const [a,b]=proof.result.score,season=await recordSeasonMatch(c,user,{id,mode:row.mode,regular:true,result:a>b?'win':a===b?'draw':'loss',goals:a,against:b,stats:proof.seasonStats?.[0],startedAt:new Date(row.started_at).getTime()},this.seasonClock());
   const receipt=JSON.parse(JSON.stringify({score:proof.result.score,reward,coinsAward:r.coinsAward,xpAward:r.xpAward,matchAward:r.matchAward,season,clubPatch:clubPatch(before,r.state,rev,locked),verifiedStats:proof.result}));
   await c.query("UPDATE legacy_v42_match_proofs SET status='finished',receipt=$2::jsonb,submitted_trace=NULL,verified_result=NULL,verification_error=NULL WHERE id=$1",[id,JSON.stringify(receipt)]);return receipt;
  });
  this.log('v4661_settlement',{mode:ticket.mode,replayMs:Math.round(replayMs),transactionMs:Math.round(performance.now()-settleStart),totalMs:Math.round(performance.now()-totalStart),queries});return receipt;
 }
 async recoverSubmitted(){
  if(this.closed||this.proofRecoveryBusy)return;
  this.proofRecoveryBusy=true;
  try{
   const ticket=(await this.pool.query("SELECT * FROM legacy_v42_match_proofs WHERE status='active' AND submitted_trace IS NOT NULL ORDER BY recovery_attempted_at NULLS FIRST,submitted_at LIMIT 1")).rows[0];
   if(ticket)try{await this.pool.query('UPDATE legacy_v42_match_proofs SET recovery_attempted_at=clock_timestamp() WHERE id=$1',[ticket.id]);await this.completeSubmitted(ticket);this.log('v4652_proof_recovered');}catch(e){this.log('v4652_recovery_retry',{kind:e.name==='Error'?'Error':'other'});}
  }catch(e){this.log('v4652_recovery_unavailable',{code:e.code||'unknown'});}finally{this.proofRecoveryBusy=false;}
 }
 async startProofRecovery(){
  const rows=(await this.pool.query("SELECT mode,status,receipt IS NOT NULL AS has_receipt,submitted_trace IS NOT NULL AS submitted,count(*)::int AS matches FROM legacy_v42_match_proofs GROUP BY 1,2,3,4")).rows;
  this.log('v4652_proof_audit',{rows});
  const audit=(await this.pool.query("SELECT count(*)::int AS finished_without_award FROM legacy_v42_match_proofs WHERE mode='squad' AND status='finished' AND (receipt IS NULL OR receipt->'matchAward' IS NULL OR receipt->'matchAward'='null'::jsonb)")).rows[0];this.log('v4661_historical_audit',audit);
  if(!this.proofRecoveryTimer){this.proofRecoveryTimer=setInterval(()=>void this.recoverSubmitted(),5000);this.proofRecoveryTimer.unref();}
  void this.recoverSubmitted();
 }
 async list(...args){const result=await super.list(...args);void this.scheduleExpiry();return result;}
 async scheduleExpiry(){
  if(this.closed)return;const generation=++this.expiryGeneration;clearTimeout(this.expiryTimer);this.expiryTimer=null;
  try{
   const row=(await this.pool.query("SELECT min(ends_at) AS due FROM legacy_v42_auctions WHERE status='active'")).rows[0];
   if(row?.due&&!this.closed&&generation===this.expiryGeneration){const delay=Math.max(50,Math.min(60000,new Date(row.due).getTime()-Date.now()+50));this.expiryTimer=setTimeout(()=>void this.sweep(),delay);this.expiryTimer.unref();}
  }catch(e){this.log('v42_expiry_schedule_error',{code:e.code||'unknown'});if(!this.closed&&generation===this.expiryGeneration){this.expiryTimer=setTimeout(()=>void this.sweep(),15000);this.expiryTimer.unref();}}
 }
 async sweep(){if(this.closed)return;try{for(let i=0;i<5;i++)if(await this.expireBatch(20)<20)break;}catch(e){this.log('v42_expiry_error',{code:e.code||'unknown'});}finally{await this.scheduleExpiry();}}
 close(){this.closed=true;this.replayQueue.close();clearTimeout(this.expiryTimer);clearInterval(this.proofRecoveryTimer);}
}
export function deriveMarketSecret(secret){if(typeof secret!=='string'||secret.length<32)fail('Persistent release secret required');return createHmac('sha256',secret).update('LEGACY27/V42/offline-market/v1').digest('hex');}
