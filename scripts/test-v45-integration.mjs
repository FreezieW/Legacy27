import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CompetitiveStore} from '../server/v40/store.mjs';
import {friendlyEligible} from '../server/v42/friendly-rewards.mjs';
import {matchReward,competitiveMatchReward} from '../server/v42/economy-config.mjs';
import {randomUUID} from 'node:crypto';
export async function testV45Rewards({pool,a,b,third,req}){
 assert(/^legacy_v40_test_[a-f0-9]{24}$/.test((await pool.query('SELECT current_schema() AS name')).rows[0].name));
 const config=JSON.parse(readFileSync(new URL('../server/v40/config.json',import.meta.url),'utf8'));
 const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
 const store=new CompetitiveStore({pool,tx,config,economyRewards:true});
 const coins=async user=>(await req(user,'club')).state.coins;
 const settle=async (mode,score,options={})=>{const m=await store.begin([a.id,b.id],mode);return {id:m.id,result:await store.settle(m.id,score,options)};};
 let before=[await coins(a),await coins(b)];const m=await settle('rivals',[5,2]);assert.deepEqual(m.result.rewards,[competitiveMatchReward([5,2],true,0),competitiveMatchReward([5,2],true,1)]);assert.equal(await coins(a),before[0]+2100);assert.equal(await coins(b),before[1]+950);
 const dupe=await store.settle(m.id,[0,99]);assert(dupe.duplicate);assert.deepEqual(dupe.rewards,m.result.rewards);assert.equal(await coins(a),before[0]+2100);
 const old=await store.begin([a.id,b.id],'rivals');await pool.query('UPDATE legacy_v40_matches SET reward_version=NULL WHERE id=$1',[old.id]);const legacy=await store.settle(old.id,[1,0]);assert.deepEqual(legacy.rewards,[matchReward([1,0],true,0),matchReward([1,0],true,1)]);before=[await coins(a),await coins(b)];const abandoned=await settle('rivals',[0,0],{abandon:true});assert(abandoned.result.rewards.every(r=>r.total===0));const quit=await settle('rivals',[0,0],{forfeit:a.id});assert(quit.result.rewards.every(r=>r.total===0));assert.equal(await coins(a),before[0]);assert.equal(await coins(b),before[1]);
 const one=await settle('friendly',[1,0]);assert.equal(one.result.rewards[0].total,625);assert.equal(one.result.rewards[1].total,350);const second=await settle('friendly',[1,0]);assert(second.result.rewards.every(r=>r.total===0));
 const counter=async user=>Number((await pool.query("SELECT count(*)::int AS n FROM legacy_v45_friendly_rewards WHERE user_id=$1 AND day=(clock_timestamp() AT TIME ZONE 'UTC')::date",[user])).rows[0].n);
 let n=await counter(a.id);await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(270042)');for(;n<12;n++)assert(await friendlyEligible(c,a.id,randomUUID()));const id=randomUUID();assert(await friendlyEligible(c,a.id,id));assert.equal(await friendlyEligible(c,a.id,id),false);});assert.equal(await counter(a.id),13);
 const capped=await settle('friendly',[3,1]);assert.equal(capped.result.rewards[0].total,0);
 await req(third,'club');const newOpponent=await store.begin([a.id,third.id],'friendly'),prior=await coins(a);const award=await store.settle(newOpponent.id,[1,0]);assert.equal(award.rewards[0].total,625);assert.equal(await coins(a),prior+625);
 console.log('V45 isolated PostgreSQL online reward receipts, duplicate score protection, abandon/forfeit no coins, same-opponent anti-farming and unlimited distinct/verified friendly rewards passed');
}
