// Isolated PostgreSQL + actual deterministic gameplay + real verification worker.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Worker} from 'node:worker_threads';
import {competitiveMatchReward} from '../server/v42/economy-config.mjs';
import pg from 'pg';
import {MarketHost} from '../server/v42/host.mjs';
import {compileReplayEngine} from '../server/v42/replay.mjs';
import {attachTraceRecorder,resetControls} from '../server/v42/trace.mjs';
import {initializeSeason} from '../server/v46/store.mjs';
if(process.env.V42_TEST_ISOLATED!=='1'||!process.env.DATABASE_URL)throw Error('Explicit isolated test mode required');
const schema='legacy_v42_test_'+randomBytes(12).toString('hex');
const admin=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});
let pool,host;const recovery=process.argv.includes('--v4661'),measurements=[],events=[];
const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const read=p=>readFileSync(new URL('../server/'+p,import.meta.url),'utf8');
try{
 await admin.query('CREATE SCHEMA "'+schema+'"');
 pool=new pg.Pool({connectionString:process.env.DATABASE_URL,options:'-c search_path='+schema,max:3});
 const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');assert.equal((await c.query('SELECT current_schema() AS name')).rows[0].name,schema);const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
 for(const p of ['schema.sql','v40/schema.sql','v42/schema.sql','v42/ownership.sql','v42/match-proofs.sql','v42/v45.sql','v46/schema.sql'])await pool.query(read(p));
 await tx(initializeSeason);
 const config=JSON.parse(read('v42/config.json')),secret=randomBytes(32).toString('hex');
 const build=()=>new MarketHost({pool,tx,source:original,config,secret,authority:async()=>true,log:(event,data)=>{if(recovery)events.push({event,...data});if(event!=='v4661_verify'||data.kind!=='checkpoint')console.log(event,data||'');}});
 host=build();
 const user=randomUUID(),other=randomUUID();
 for(const id of [user,other]){await pool.query('INSERT INTO legacy_users(id,name,name_key,salt,password_hash) VALUES($1,$2,$2,$3,$3)',[id,id,'fixture']);await pool.query('INSERT INTO legacy_clubs(user_id,state) VALUES($1,$2::jsonb)',[id,JSON.stringify(host.economy.prepare(null))]);await host.ensureClub(id);}
 const view=async()=> (await host.clubView(user)).state;
 const make=compileReplayEngine(original,'46.5.3');
 const simulate=(t,m=make)=>{let g,result;g=m(t.options,t.seed,{onFoul:()=>resetControls(g),onHalf:()=>resetControls(g),onEnd:r=>{resetControls(g);result=r;}});g.paused=false;const recorder=attachTraceRecorder(g),chunks=[];let offset=0;
 for(let i=0;i<60000&&!g.ended;i++){if(g.onHalf){g.continueHalf();continue;}if(g.restart?.team===0)g.action(g.restart.type==='penalty'?'shoot':'pass',.6);else if(i%100===0)g.action('through',.6,'up');g.stick={x:i%120<60?.6:-.3,z:.15};g.tick(1/60);if(recovery&&!g.ended&&i%300===299){const c=recorder.checkpoint(offset);if(c?.events.length){chunks.push(c);offset+=c.events.length;}}}
 assert(g.ended,'normal full match completed');return {trace:recorder.finish(),score:result.score,chunks};};
 async function ticket(who=user){await host.economyAction(who,randomUUID(),'sb-setup');let s=(await host.clubView(who)).state;let club=s.squadBattles.opponents.find(c=>!s.squadBattles.played.includes(c));if(!club){await host.economyAction(who,randomUUID(),'sb-refresh');s=(await host.clubView(who)).state;club=s.squadBattles.opponents[0];}return host.matchStart(who,randomUUID(),'squad',club);}
 const backdate=(id,trace)=>pool.query("UPDATE legacy_v42_match_proofs SET started_at=clock_timestamp()-$2*interval '1 second' WHERE id=$1",[id,Math.ceil(trace.ticks/60)+3]);
 const outcomes={win:0,draw:0,loss:0};let last;
 for(let i=0;i<20;i++){const t=await ticket(),before=await view(),{trace,score,chunks}=simulate(t);await backdate(t.id,trace);
  let receipt,baselineMs=null,baseline=null,checkpointCount=0;const startEvents=events.length;
  if(recovery){const ticket=(await pool.query('SELECT * FROM legacy_v42_match_proofs WHERE id=$1',[t.id])).rows[0];const started=performance.now();const w=new Worker(new URL('../server/v42/replay-worker.mjs',import.meta.url),{workerData:host.replayData(ticket,trace,trace.ticks*1000/60+3000),resourceLimits:{maxOldGenerationSizeMb:128}});try{const m=await new Promise((resolve,reject)=>{w.once('message',resolve);w.once('error',reject);});assert(m.ok,m.error);baseline=m.value;baselineMs=performance.now()-started;}finally{await w.terminate();}
   if(![2,4,6].includes(i))for(const chunk of chunks){let c=chunk;if(i===5&&chunk.offset===0){c=structuredClone(chunk);const event=c.events.find(e=>e[0]==='t');event[2][0]=.9;}const reply=await host.checkpoint(user,t.id,c.offset,{events:c.events,ticks:c.ticks});if(i===5&&!reply.accepted)break;assert(reply.accepted,'checkpoint rejected '+JSON.stringify(reply));assert.equal(reply.offset,c.offset+c.events.length);checkpointCount++;}
   if(i===6)host.replayQueue.dispose();
  }
  const finishStarted=performance.now();
  if(i===2){const replay=host.replay;host.replay=async()=>{throw Error('fixture transient verifier outage');};await assert.rejects(host.matchFinish(user,t.id,trace),/fixture transient/);host.replay=replay;assert.equal((await host.matchStatus(user,t.id)).status,'processing');assert.equal((await view()).coins,before.coins);await assert.rejects(host.matchStart(user,randomUUID(),'friendly',null),/processing/);host.close();host=build();await host.recoverSubmitted();receipt=(await host.matchStatus(user,t.id)).receipt;}
  else if(i===4){const settle=host.economy.settleVerified;host.economy.settleVerified=()=>{throw Error('fixture settlement outage');};await assert.rejects(host.matchFinish(user,t.id,trace),/fixture settlement/);host.economy.settleVerified=settle;assert.equal((await view()).coins,before.coins);assert((await pool.query('SELECT verified_result FROM legacy_v42_match_proofs WHERE id=$1',[t.id])).rows[0].verified_result);host.close();host=build();await host.recoverSubmitted();receipt=(await host.matchStatus(user,t.id)).receipt;}
  else if(recovery&&i===0){const rs=await Promise.all([host.matchFinish(user,t.id,trace),host.matchFinish(user,t.id,trace)]);assert.deepEqual(rs[0],rs[1]);receipt=rs[0];}
  else receipt=await host.matchFinish(user,t.id,trace);
  const finalMs=performance.now()-finishStarted;
  assert(receipt,'durable receipt');assert.deepEqual(receipt.score,score);assert.equal(receipt.reward.total,(score[0]>score[1]?1400:score[0]===score[1]?900:600)+Math.min(500,score[0]*100)+(score[0]>score[1]&&score[1]===0?200:0));const after=await view();assert.equal(after.coins,before.coins+receipt.coinsAward);assert.equal(after.squadBattles.points,before.squadBattles.points+receipt.matchAward.total);assert(after.squadBattles.played.includes(t.battle.club));assert.equal(after.squadBattles.history[0].matchId,t.id);assert.deepEqual(after.squadBattles.history[0].score,score);assert.equal(after.matches,before.matches+1);assert.equal(after.wins,before.wins+Number(score[0]>score[1]));assert.equal(after.losses,before.losses+Number(score[0]<score[1]));assert.equal(after.draws,before.draws+Number(score[0]===score[1]));assert.deepEqual(await host.matchFinish(user,t.id,null),receipt);assert.equal((await view()).coins,after.coins);assert.equal((await host.matchStatus(other,t.id)).status,'unknown');assert.equal((await host.matchStatus(user,null)).status,'clear');outcomes[score[0]>score[1]?'win':score[0]===score[1]?'draw':'loss']++;last=t;console.log('V46.5.2 squad full match',i+1,score,receipt.coinsAward);
  if(recovery){
   assert.deepEqual(receipt.verifiedStats,JSON.parse(JSON.stringify(baseline.result)));assert.deepEqual(receipt.score,baseline.result.score);
   assert(receipt.clubPatch);const delta=receipt.clubPatch,byId=new Map(delta.cards.map(c=>[c.id,c]));const rebuilt={...before,...delta.fields,cards:before.cards.map(c=>byId.get(c.id)||c)};assert.deepEqual(rebuilt,after);
   const logs=events.slice(startEvents),ver=logs.filter(l=>l.event==='v4661_verify'&&l.kind==='final').at(-1),settle=logs.filter(l=>l.event==='v4661_settlement').at(-1),journal=logs.filter(l=>l.event==='v4661_journal').at(-1);
   if(![2,4,5,6].includes(i)){assert(ver?.checkpoint,'expected incremental path');assert(checkpointCount>0);}
   const season=(await pool.query('SELECT state FROM legacy_v46_progress WHERE user_id=$1',[user])).rows[0]?.state;
   assert(season?.processed?.[t.id],'season result persisted atomically');
   assert.equal(after.cards.filter(c=>before.squad.includes(c.id)).reduce((n,c)=>n+c.games,0)-before.cards.filter(c=>before.squad.includes(c.id)).reduce((n,c)=>n+c.games,0),11);
   const row={i:i+1,score,baselineWorkerMs:Math.round(baselineMs),finalMs:Math.round(finalMs),checkpointCount,usedCheckpoint:!!ver?.checkpoint,queueMs:ver?.queueMs,workerMs:ver?.workerMs,transactionMs:settle?.transactionMs,queries:settle?.queries,journalMs:journal?.ms,rssMiB:ver?.rssMiB};measurements.push(row);console.log('V4661 settlement measurement '+JSON.stringify(row));
   await assert.rejects(host.matchStart(user,randomUUID(),'squad',t.battle.club),/Invalid economy action/);
   if(i===7){const broken=structuredClone(after);broken.squadBattles.played=broken.squadBattles.played.filter(x=>x!==t.battle.club);await pool.query('UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1 WHERE user_id=$1',[user,JSON.stringify(broken)]);const repaired=await view();assert(repaired.squadBattles.played.includes(t.battle.club));assert.equal(repaired.coins,after.coins);assert.equal(repaired.squadBattles.points,after.squadBattles.points);}
  }
 }
 if(recovery){const fast=measurements.filter(x=>x.usedCheckpoint),pct=(arr,p)=>arr.slice().sort((a,b)=>a-b)[Math.ceil(arr.length*p)-1];const summary={count:measurements.length,fast:fast.length,baselineWorkerMedianMs:pct(fast.map(x=>x.baselineWorkerMs),.5),finalMedianMs:pct(fast.map(x=>x.finalMs),.5),finalP95Ms:pct(fast.map(x=>x.finalMs),.95),transactionMedianMs:pct(fast.map(x=>x.transactionMs),.5),queryMedian:pct(fast.map(x=>x.queries),.5),outcomes};assert.equal(measurements.length,20);assert(fast.length>=16);assert(summary.finalMedianMs<summary.baselineWorkerMedianMs,'incremental settlement faster than cold full replay');assert(summary.finalP95Ms<=2000,'isolated warmed settlement target');console.log('V4661 performance summary '+JSON.stringify(summary));}
 if(recovery){
  // Two real independent match traces finish concurrently. No shared account or production data.
  const ta=await ticket(user),tb=await ticket(other),a=simulate(ta),b=simulate(tb),beforeA=await view(),beforeB=(await host.clubView(other)).state;
  await backdate(ta.id,a.trace);await backdate(tb.id,b.trace);
  const started=performance.now(),[ra,rb]=await Promise.all([host.matchFinish(user,ta.id,a.trace),host.matchFinish(other,tb.id,b.trace)]);
  assert.deepEqual(ra.score,a.score);assert.deepEqual(rb.score,b.score);assert.equal((await view()).coins,beforeA.coins+ra.coinsAward);assert.equal((await host.clubView(other)).state.coins,beforeB.coins+rb.coinsAward);
  console.log('V4661 concurrent real match settlements '+JSON.stringify({count:2,ms:Math.round(performance.now()-started)}));last=ta;
  // Explicit trusted-verifier fixture: exercise the winning settlement branch,
  // not a claim that the input bot scored a real win.
  const win=await ticket(user),beforeWin=await view(),actor=win.options.home[9],stats={starters:win.options.home.map(p=>({id:p.id,nation:p.nation,club:p.club,pos:p.pos})),goals:[{id:1,actor,variant:'normal'},{id:2,actor,variant:'normal'},{id:3,actor,variant:'normal'}],assists:[],tackles:[],saves:2};
  const verified={result:{score:[3,0]},scorers:[actor.id,actor.id,actor.id],ticks:300,seasonStats:[stats,{}]};
  await pool.query("UPDATE legacy_v42_match_proofs SET submitted_trace=$2::jsonb,submitted_at=clock_timestamp(),verified_result=$3::jsonb WHERE id=$1",[win.id,JSON.stringify({ticks:300,events:[['t',300,[0,0,0,false,false,0,null]]]}),JSON.stringify(verified)]);
  const wr=await host.matchFinish(user,win.id,null),afterWin=await view();assert.deepEqual(wr.score,[3,0]);assert.equal(wr.coinsAward,1900);assert.equal(afterWin.wins,beforeWin.wins+1);assert.equal(afterWin.coins,beforeWin.coins+1900);assert(afterWin.squadBattles.played.includes(win.battle.club));assert.equal(afterWin.squadBattles.points,beforeWin.squadBattles.points+wr.matchAward.total);assert.deepEqual(await host.matchFinish(user,win.id,null),wr);last=win;
  console.log('V4661 isolated trusted winning settlement fixture passed, no actual gameplay win asserted');
 }
 const before=await view();await pool.query("UPDATE legacy_v42_match_proofs SET status='active' WHERE id=$1",[last.id]);await pool.query(read('v42/match-proofs.sql'));assert.equal((await host.matchStatus(user,last.id)).status,'finished');assert.equal((await view()).coins,before.coins);
 const historical=await ticket(),older=simulate(historical,compileReplayEngine(original,'46.5')),prior=await view();
 await pool.query("UPDATE legacy_v42_match_proofs SET engine_version=NULL,started_at='2026-12-07 10:25:00+00',expires_at='2026-12-07 10:51:00+00' WHERE id=$1",[historical.id]);
 assert.equal((await host.matchStatus(user,historical.id)).status,'active');
 const historicalReceipt=await host.matchFinish(user,historical.id,older.trace);assert.deepEqual(historicalReceipt.score,older.score);assert.equal((await view()).coins,prior.coins+historicalReceipt.coinsAward);
 const afterHistory=await view();
 const bad=await ticket();await assert.rejects(host.matchFinish(user,bad.id,{ticks:1,events:[['invalid']]}),/could not be verified/);assert.equal((await host.matchStatus(user,bad.id)).status,'review');assert.equal((await view()).coins,afterHistory.coins);assert((await ticket()).id);
 console.log('V46.5.2 20 consecutive full squad matches; receipts, retry, restart, duplicate, foreign ID, invalid proof, contradictory receipt status passed',outcomes);
}finally{host?.close();await pool?.end();await admin.query('DROP SCHEMA IF EXISTS "'+schema+'" CASCADE');await admin.end();}
