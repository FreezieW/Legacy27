// Isolated PostgreSQL + actual deterministic gameplay + real verification worker.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import pg from 'pg';
import {MarketHost} from '../server/v42/host.mjs';
import {compileReplayEngine} from '../server/v42/replay.mjs';
import {attachTraceRecorder,resetControls} from '../server/v42/trace.mjs';
import {initializeSeason} from '../server/v46/store.mjs';
if(process.env.V42_TEST_ISOLATED!=='1'||!process.env.DATABASE_URL)throw Error('Explicit isolated test mode required');
const schema='legacy_v42_test_'+randomBytes(12).toString('hex');
const admin=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});
let pool,host;
const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const read=p=>readFileSync(new URL('../server/'+p,import.meta.url),'utf8');
try{
 await admin.query('CREATE SCHEMA "'+schema+'"');
 pool=new pg.Pool({connectionString:process.env.DATABASE_URL,options:'-c search_path='+schema,max:3});
 const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');assert.equal((await c.query('SELECT current_schema() AS name')).rows[0].name,schema);const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
 for(const p of ['schema.sql','v40/schema.sql','v42/schema.sql','v42/ownership.sql','v42/match-proofs.sql','v42/v45.sql','v46/schema.sql'])await pool.query(read(p));
 await tx(initializeSeason);
 const config=JSON.parse(read('v42/config.json')),secret=randomBytes(32).toString('hex');
 const build=()=>new MarketHost({pool,tx,source:original,config,secret,authority:async()=>true,log:(event,data)=>console.log(event,data||'')});
 host=build();
 const user=randomUUID(),other=randomUUID();
 for(const id of [user,other]){await pool.query('INSERT INTO legacy_users(id,name,name_key,salt,password_hash) VALUES($1,$2,$2,$3,$3)',[id,id,'fixture']);await pool.query('INSERT INTO legacy_clubs(user_id,state) VALUES($1,$2::jsonb)',[id,JSON.stringify(host.economy.prepare(null))]);await host.ensureClub(id);}
 const view=async()=> (await host.clubView(user)).state;
 const make=compileReplayEngine(original,'46.5.3');
 const simulate=(t,m=make)=>{let g,result;g=m(t.options,t.seed,{onFoul:()=>resetControls(g),onHalf:()=>resetControls(g),onEnd:r=>{resetControls(g);result=r;}});g.paused=false;const recorder=attachTraceRecorder(g);
 for(let i=0;i<60000&&!g.ended;i++){if(g.onHalf){g.continueHalf();continue;}if(g.restart?.team===0)g.action(g.restart.type==='penalty'?'shoot':'pass',.6);else if(i%100===0)g.action('through',.6,'up');g.stick={x:i%120<60?.6:-.3,z:.15};g.tick(1/60);}
 assert(g.ended,'normal full match completed');return {trace:recorder.finish(),score:result.score};};
 async function ticket(){await host.economyAction(user,randomUUID(),'sb-setup');let s=await view();let club=s.squadBattles.opponents.find(c=>!s.squadBattles.played.includes(c));if(!club){await host.economyAction(user,randomUUID(),'sb-refresh');s=await view();club=s.squadBattles.opponents[0];}return host.matchStart(user,randomUUID(),'squad',club);}
 const backdate=(id,trace)=>pool.query("UPDATE legacy_v42_match_proofs SET started_at=clock_timestamp()-$2*interval '1 second' WHERE id=$1",[id,Math.ceil(trace.ticks/60)+3]);
 const outcomes={win:0,draw:0,loss:0};let last;
 for(let i=0;i<20;i++){const t=await ticket(),before=await view(),{trace,score}=simulate(t);await backdate(t.id,trace);
  let receipt;
  if(i===2){const replay=host.replay;host.replay=async()=>{throw Error('fixture transient verifier outage');};await assert.rejects(host.matchFinish(user,t.id,trace),/fixture transient/);host.replay=replay;assert.equal((await host.matchStatus(user,t.id)).status,'processing');assert.equal((await view()).coins,before.coins);await assert.rejects(host.matchStart(user,randomUUID(),'friendly',null),/processing/);host.close();host=build();await host.recoverSubmitted();receipt=(await host.matchStatus(user,t.id)).receipt;}
  else if(i===4){const settle=host.economy.settleVerified;host.economy.settleVerified=()=>{throw Error('fixture settlement outage');};await assert.rejects(host.matchFinish(user,t.id,trace),/fixture settlement/);host.economy.settleVerified=settle;assert.equal((await view()).coins,before.coins);assert((await pool.query('SELECT verified_result FROM legacy_v42_match_proofs WHERE id=$1',[t.id])).rows[0].verified_result);host.close();host=build();await host.recoverSubmitted();receipt=(await host.matchStatus(user,t.id)).receipt;}
  else receipt=await host.matchFinish(user,t.id,trace);
  assert(receipt,'durable receipt');assert.deepEqual(receipt.score,score);assert.equal(receipt.reward.total,(score[0]>score[1]?1400:score[0]===score[1]?900:600)+Math.min(500,score[0]*100)+(score[0]>score[1]&&score[1]===0?200:0));const after=await view();assert.equal(after.coins,before.coins+receipt.coinsAward);assert.equal(after.squadBattles.points,before.squadBattles.points+receipt.matchAward.total);assert.deepEqual(await host.matchFinish(user,t.id,null),receipt);assert.equal((await view()).coins,after.coins);assert.equal((await host.matchStatus(other,t.id)).status,'unknown');assert.equal((await host.matchStatus(user,null)).status,'clear');outcomes[score[0]>score[1]?'win':score[0]===score[1]?'draw':'loss']++;last=t;console.log('V46.5.2 squad full match',i+1,score,receipt.coinsAward);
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
