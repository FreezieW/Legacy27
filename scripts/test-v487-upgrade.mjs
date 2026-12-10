import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {kind} from '../server/v42/economy-config.mjs';
import {registerMint} from '../server/v42/ownership.mjs';
export async function testUpgrade487({pool,a,b,req,economy,stop,start}){
 assert(/^legacy_v40_test_[a-f0-9]{24}$/.test((await pool.query('SELECT current_schema() AS name')).rows[0].name));
 const before=await req(a,'club');await req(b,'club');
 const gold=economy.catalog.players.filter(p=>kind(p)==='standard'&&p.rarity==='gold'&&p.ovr>=75);
 const silver=economy.catalog.players.find(p=>p.rarity==='silver'&&kind(p)==='standard'),bronze=economy.catalog.players.find(p=>p.rarity==='bronze'&&kind(p)==='standard');
 assert(gold.length>=9&&silver&&bronze);
 const state=structuredClone(before.state),cards=[];
 const c=await pool.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(270042)');
  for(const [i,p] of [...gold.slice(0,9),silver,bronze].entries()){const id=randomUUID(),card={id,instanceId:id,playerId:p.id,type:i%2?'rare':'common',tradeable:i%2===0,games:0,goals:0,assists:0};cards.push(card);state.cards.push(card);await registerMint(c,a.id,card);}
  await c.query('UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1 WHERE user_id=$1',[a.id,JSON.stringify(state)]);await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 const ids=cards.map(c=>c.id),submit=(ids,expected=200,op=randomUUID(),user=a,extras={})=>req(user,'economy',{action:'upgrade487-81',args:{ids,...extras},op},expected);
 await submit(ids.slice(0,2),409);await submit([ids[0],ids[0],ids[1]],409);await submit([ids[0],ids[1],ids[9]],409);await submit([ids[0],ids[1],ids[10]],409);await submit([ids[0],ids[1],randomUUID()],409);await submit(ids.slice(0,3),409,randomUUID(),b);
 assert.equal((await req(a,'club')).state.cards.length,state.cards.length);
 const op=randomUUID(),first=await submit(ids.slice(0,3),200,op,a,{rating:99,price:0,playerId:'forged'});
 const retry=await submit(ids.slice(0,3),200,op,a,{rating:99,price:0,playerId:'forged'});assert.deepEqual(first.reward,retry.reward);
 await submit(ids.slice(0,3),409);
 const race=await Promise.allSettled([submit(ids.slice(3,6)),submit(ids.slice(3,6))]);assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
 // Independent duplicate operations may race in either order; inspect state,
 // rather than assuming which HTTP promise acquired the transaction lock.
 const view=await req(a,'club');assert(ids.slice(3,6).every(id=>!view.state.cards.some(c=>c.id===id)));
 const last=await submit(ids.slice(6,9));
 const after=await req(a,'club'),newPacks=after.state.unopened.filter(p=>!state.unopened.some(o=>o.instanceId===p.instanceId));
 assert.equal(newPacks.length,3);assert.equal(after.state.cards.length,state.cards.length-9);
 assert(after.state.cards.every(c=>state.cards.some(o=>o.id===c.id)),'no immediate card reward');
 assert.equal(after.state.coins,state.coins);assert.deepEqual(after.state.squad,state.squad);
 assert(newPacks.every(p=>p.min===81&&p.count===1&&p.seasonReward===true&&!p.tradeable&&p.type==='upgrade81'));
 assert(newPacks.some(p=>p.instanceId===first.reward.instanceId)&&newPacks.some(p=>p.instanceId===last.reward.instanceId));
 assert(ids.slice(0,9).every(id=>!after.state.cards.some(c=>c.id===id)));
 const retired=await pool.query('SELECT count(*)::int AS n FROM legacy_v42_instances WHERE owner_id=$1 AND instance_id=ANY($2::uuid[]) AND retired_at IS NOT NULL',[a.id,ids.slice(0,9)]);assert.equal(retired.rows[0].n,9);
 await stop();await start();const reloaded=await req(a,'club');assert.deepEqual(reloaded.state.cards,after.state.cards);assert.deepEqual(reloaded.state.unopened,after.state.unopened);assert.equal(reloaded.state.coins,after.state.coins);
 const packIds=newPacks.map(p=>p.instanceId);
 for(const id of packIds){
  const before=await req(a,'club'),index=before.state.unopened.findIndex(p=>p.instanceId===id),op=randomUUID(),args={earnedIndex:index,earnedId:id};
  assert(index>=0);const r=await req(a,'economy',{action:'pack',args,op});assert.equal(r.draw.cards.length,1);const card=r.draw.cards[0];assert(!card.tradeable&&economy.catalog.byId.get(card.playerId).ovr>=81&&kind(economy.catalog.byId.get(card.playerId))==='standard');
  const retry=await req(a,'economy',{action:'pack',args,op});assert.deepEqual(retry.draw,r.draw);
  await req(a,'economy',{action:'pack',args,op:randomUUID()},409);
 }
 const opened=await req(a,'club');assert.equal(opened.state.cards.length,state.cards.length-6);assert.equal(opened.state.unopened.length,state.unopened.length);assert.equal(opened.state.coins,state.coins);
 const pack=economy.packEngine;const histogram={};for(let i=0;i<10000;i++){const [r]=pack.earned({count:1,min:81,rarity:'gold',seasonReward:true,rare:1});assert(r.player.ovr>=81&&kind(r.player)==='standard');histogram[r.player.ovr]=(histogram[r.player.ovr]||0)+1;}
 console.log('V48.7 upgrade real HTTP/PostgreSQL: three completions, duplicate/retry, invalid gold/foreign/forged requests, nine retired instances, exact three unopened rewards, restart persistence and idempotent opening; 10k existing weighted reward samples '+JSON.stringify(histogram));
}
