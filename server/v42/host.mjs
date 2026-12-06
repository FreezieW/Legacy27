import {randomUUID,randomBytes,createHmac} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {MarketStore} from './store.mjs';
import {compileLegacyEconomy,persistEconomyDelta,identifyEarnedPacks} from './economy.mjs';
import {initializeInventory,assertEconomySnapshot} from './ownership.mjs';
import {MAX_EVENTS,MAX_TICKS} from './trace.mjs';
import {matchReward} from './economy-config.mjs';
import {seasonAction,seasonView,recordSeasonMatch} from '../v46/store.mjs';
import {pickView,redeemPick} from '../v462/picks.mjs';
import {friendlyEligible,noReward} from './friendly-rewards.mjs';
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
  super({pool,tx,catalog:economy.catalog,config,secret,authority});Object.assign(this,{economy,log,workerUrl,seasonClock,pickClock});this.verifying=false;this.expiryTimer=null;this.expiryGeneration=0;this.closed=false;
 }
 async ensureClub(user){
  return this.tx(async c=>{
   await this.lock(c);
   const row=(await c.query('SELECT state,revision FROM legacy_clubs WHERE user_id=$1 FOR UPDATE',[user])).rows[0];if(!row)fail('Club unavailable');
   const exists=(await c.query('SELECT 1 FROM legacy_v42_initialized WHERE user_id=$1',[user])).rowCount;
   if(!exists){const state=this.economy.prepare(row.state);await c.query('UPDATE legacy_clubs SET state=$2::jsonb WHERE user_id=$1',[user,JSON.stringify(state)]);await initializeInventory(c,user,this.catalog);}else if(identifyEarnedPacks(row.state)){await c.query('UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1',[user,JSON.stringify(row.state)]);}
   return true;
  });
 }
 async clubView(user){
  await this.ensureClub(user);
  return this.tx(async c=>{await this.lock(c);const row=(await c.query('SELECT state,revision FROM legacy_clubs WHERE user_id=$1 FOR UPDATE',[user])).rows[0];return {state:row.state,revision:Number(row.revision),locked:[...await this.locked(c,user)]};});
 }
 async saveMetadata(c,user,before,requested){return metadataSave(before,requested,await this.locked(c,user),this.catalog);}
 async pickView(user){return pickView(this,user,this.pickClock());}
 async seasonView(user){return seasonView(this,user,this.seasonClock());}
 async economyAction(user,op,action,args={}){
  return this.operation(user,op,['economy',action,args],async c=>{
   const clubs=await this.clubs(c,[user]),before=clubs.get(user),locked=await this.locked(c,user);
   if(action==='pick462-redeem')return redeemPick(this,c,user,args,clubs,before,locked);
   if(action==='season46-claim'||action==='season46-sbc')return seasonAction(this,c,user,action,args,clubs,before,locked,this.seasonClock());
   const result=this.economy.command(before,action,args,locked);
   await persistEconomyDelta(c,user,before,result.state,locked);
   clubs.set(user,result.state);await this.persist(c,clubs);
   return {message:result.message,draw:result.draw};
  });
 }
 async matchStart(user,op,mode,club){
  return this.operation(user,op,['match-start',mode,club??null],async c=>{
   const clubs=await this.clubs(c,[user]),s=clubs.get(user),locked=await this.locked(c,user);
   if(!allowedSettings.minutes.includes(s.settings.minutes)||!allowedSettings.difficulty.includes(s.settings.difficulty))fail('Invalid match settings');
   const r=this.economy.matchOptions(s,{mode,club},locked),id=randomUUID(),seed=randomBytes(4).readUInt32LE();
   const opts={...r.options,home:r.options.home.map(compact),away:r.options.away.map(compact)};
   const bench=[...new Map(s.cards.filter(x=>!locked.has(x.id)&&this.catalog.byId.has(x.playerId)).map(x=>[x.playerId,compact(this.catalog.byId.get(x.playerId))])).values()];
   await c.query("UPDATE legacy_v42_match_proofs SET status='abandoned' WHERE user_id=$1 AND status='active'",[user]);
   const row=(await c.query('INSERT INTO legacy_v42_match_proofs(id,user_id,mode,seed,options,bench,battle,squad) VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb) RETURNING started_at',[id,user,mode,seed,JSON.stringify(opts),JSON.stringify(bench),JSON.stringify(r.battle),JSON.stringify(s.squad)])).rows[0];
   if(!same(s,r.state)){clubs.set(user,r.state);await this.persist(c,clubs);}
   return {id,seed,options:opts,battle:r.battle,startedAt:row.started_at.toISOString()};
  });
 }
 async replay(ticket,trace,elapsed){
  if(this.verifying)fail('Match verification busy; retry the saved trace');
  this.verifying=true;
  let worker,timer;
  try{return await new Promise((resolve,reject)=>{
   worker=new Worker(this.workerUrl,{workerData:{options:ticket.options,seed:Number(ticket.seed),trace,bench:ticket.bench,elapsed},resourceLimits:{maxOldGenerationSizeMb:128}});
   timer=setTimeout(()=>reject(Error('Match verification timed out; retry saved trace')),60000);
   worker.once('message',m=>m.ok?resolve(m.value):reject(Error(m.error||'Match verification failed')));
   worker.once('error',()=>reject(Error('Match verifier failed; retry saved trace')));
   worker.once('exit',code=>{if(code!==0)reject(Error('Match verifier exited; retry saved trace'));});
  });}finally{clearTimeout(timer);await worker?.terminate().catch(()=>{});this.verifying=false;}
 }
 async matchFinish(user,id,trace){
  if(!uuid.test(id||'')||!trace||!Array.isArray(trace.events)||trace.events.length>MAX_EVENTS||!Number.isInteger(trace.ticks)||trace.ticks>MAX_TICKS||trace.ticks<1)fail('Invalid match trace');
  const ticket=(await this.pool.query("SELECT *,extract(epoch FROM clock_timestamp()-started_at)*1000 AS elapsed,expires_at>clock_timestamp() AS open FROM legacy_v42_match_proofs WHERE id=$1 AND user_id=$2",[id,user])).rows[0];
  if(!ticket)fail('Unknown match proof');if(ticket.status==='finished')return ticket.receipt;if(ticket.status!=='active'||!ticket.open)fail('Match proof expired or abandoned');
  const proof=await this.replay(ticket,trace,Number(ticket.elapsed));
  return this.tx(async c=>{
   await this.lock(c);
   const row=(await c.query("SELECT *,expires_at>clock_timestamp() AS open FROM legacy_v42_match_proofs WHERE id=$1 AND user_id=$2 FOR UPDATE",[id,user])).rows[0];
   if(!row)fail('Unknown match proof');if(row.status==='finished')return row.receipt;if(row.status!=='active'||!row.open)fail('Match proof expired or abandoned');
   const clubs=await this.clubs(c,[user]),before=clubs.get(user),locked=await this.locked(c,user);
   // Original result formula, with the result supplied only by the headless verifier.
   const input={...before,squad:row.squad};
   const reward=row.mode==='friendly'&&!await friendlyEligible(c,user,id)?noReward('Tageslimit Freundschaftsspiele erreicht'):matchReward(proof.result.score);
   const r=this.economy.settleVerified(input,{mode:row.mode,result:proof.result,battle:row.battle,reward},locked);
   r.state.squad=before.squad;
   for(const id of proof.scorers){const card=r.state.cards.find(x=>x.playerId===id);if(card&&!locked.has(card.id))card.goals=(card.goals||0)+1;}
   // Original match games increments must not modify a newly listed card.
   for(const card of r.state.cards)if(locked.has(card.id)){const old=before.cards.find(x=>x.id===card.id);Object.assign(card,old);}
   await persistEconomyDelta(c,user,before,r.state,locked);clubs.set(user,r.state);await this.persist(c,clubs);
   const [a,b]=proof.result.score,season=await recordSeasonMatch(c,user,{id,mode:row.mode,regular:true,result:a>b?'win':a===b?'draw':'loss',goals:a,against:b,stats:proof.seasonStats?.[0],startedAt:new Date(row.started_at).getTime()},this.seasonClock());
   const receipt={score:proof.result.score,reward,coinsAward:r.coinsAward,xpAward:r.xpAward,matchAward:r.matchAward,season};
   await c.query("UPDATE legacy_v42_match_proofs SET status='finished',receipt=$2::jsonb WHERE id=$1",[id,JSON.stringify(receipt)]);return receipt;
  });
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
 close(){this.closed=true;clearTimeout(this.expiryTimer);}
}
export function deriveMarketSecret(secret){if(typeof secret!=='string'||secret.length<32)fail('Persistent release secret required');return createHmac('sha256',secret).update('LEGACY27/V42/offline-market/v1').digest('hex');}
