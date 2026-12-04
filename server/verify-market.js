// Real PostgreSQL verification in an isolated, randomly named schema. No live
// account or inventory rows are read or changed. Every test transaction uses
// SET LOCAL search_path, including simultaneous buyer attempts.
import assert from 'node:assert/strict';import {randomUUID,randomBytes} from 'node:crypto';import {schema,market,expire,lockEconomy,wallet,rotation} from './market.js';import {socialSchema,social} from './social.js';
export async function verifyMarket(pool){
 const name='v11_check_'+randomBytes(8).toString('hex'),q='"'+name+'"';let created=false;
 const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');await c.query('SET LOCAL search_path TO '+q);const v=await fn(c);await c.query('COMMIT');return v}catch(e){try{await c.query('ROLLBACK')}catch{}throw e}finally{c.release()}};
 const users=Array.from({length:3},()=>randomUUID()),[seller,a,b]=users,ids=Array.from({length:4},()=>randomUUID());
 const call=(id,action,data={},request=randomUUID())=>tx(c=>market(c,id,{action,...data,request}));
 const balance=id=>tx(async c=>(await c.query("SELECT (state->>'coins')::int AS coins FROM mode_profiles WHERE owner=$1",[id])).rows[0].coins);
 const owner=id=>tx(async c=>(await c.query('SELECT owner FROM cards WHERE id=$1',[id])).rows[0].owner);
 const list=async (id,price=800)=>{await call(seller,'listCard',{id,start:100,buyout:price,hours:1});return (await call(seller,'list')).offers.find(o=>o.card.id===id&&o.status==='active')};
 try{
  await pool.query('CREATE SCHEMA '+q);created=true;
  await tx(async c=>{await c.query("CREATE TABLE accounts(id uuid PRIMARY KEY,username text NOT NULL); CREATE TABLE cards(id uuid PRIMARY KEY,owner uuid NOT NULL REFERENCES accounts(id),data jsonb NOT NULL); CREATE TABLE squads(owner uuid PRIMARY KEY REFERENCES accounts(id),slots jsonb NOT NULL); CREATE TABLE mode_profiles(owner uuid PRIMARY KEY REFERENCES accounts(id),state jsonb NOT NULL);");await c.query(schema);await c.query(socialSchema);
   for(let i=0;i<users.length;i++){await c.query('INSERT INTO accounts VALUES($1,$2)',[users[i],'Verify'+i]);await c.query('INSERT INTO squads VALUES($1,$2)',[users[i],'[]']);await c.query('INSERT INTO mode_profiles VALUES($1,$2)',[users[i],JSON.stringify(wallet(null,'Verify'+i))])}
   for(const id of ids){const card={...rotation().offers[0].card,id};await c.query('INSERT INTO cards VALUES($1,$2,$3)',[id,seller,JSON.stringify(card)])}
  });
  const first=await list(ids[0]);await assert.rejects(call(seller,'bid',{id:first.id,amount:200}));await assert.rejects(call(seller,'listCard',{id:ids[0],start:100,buyout:800,hours:1}));
  await call(a,'bid',{id:first.id,amount:200});assert.equal(await balance(a),4800);
  await call(b,'bid',{id:first.id,amount:300});assert.equal(await balance(a),5000);assert.equal(await balance(b),4700);
  assert.equal((await call(a,'watch')).offers[0].ownBid,200);assert.equal((await call(a,'watch')).offers[0].highest,false);
  const request=randomUUID();await call(a,'buy',{id:first.id},request);await call(a,'buy',{id:first.id},request);
  assert.equal(await owner(ids[0]),a);assert.equal(await balance(a),4200);assert.equal(await balance(b),5000);assert.equal(await balance(seller),5760);await assert.rejects(call(b,'buy',{id:first.id}));
  const second=await list(ids[1],500),out=await Promise.allSettled([call(a,'buy',{id:second.id}),call(b,'buy',{id:second.id})]);assert.equal(out.filter(x=>x.status==='fulfilled').length,1);assert.equal(out.filter(x=>x.status==='rejected').length,1);assert.equal(await balance(seller),6235);assert.ok([a,b].includes(await owner(ids[1])));
  const third=await list(ids[2]);await call(b,'bid',{id:third.id,amount:350});
  const fourth=await list(ids[3]);await tx(c=>c.query("UPDATE market_listings SET ends_at=now()-interval '1 second' WHERE id=ANY($1::uuid[])",[[third.id,fourth.id]]));await tx(async c=>{await lockEconomy(c);assert.equal(await expire(c),2)});assert.equal(await owner(ids[2]),b);assert.equal(await owner(ids[3]),seller);assert.equal(await balance(seller),6567);assert.equal((await call(seller,'list')).offers.find(o=>o.id===fourth.id).status,'expired');
  const offers=await call(a,'offline'),cheap=[...offers.offers].sort((a,b)=>a.buyout-b.buyout)[0],before=await balance(a);await call(a,'offlineBuy',{id:cheap.id});assert.equal(await balance(a),before-cheap.buyout);await assert.rejects(call(a,'offlineBuy',{id:cheap.id}));assert.equal((await call(a,'offline')).offers.find(o=>o.id===cheap.id).bought,true);
  const search=await tx(c=>social(c,a,{action:'search',term:'Verify'}));assert.equal(search.users.length,2);await tx(c=>social(c,a,{action:'request',id:b}));await assert.rejects(tx(c=>social(c,a,{action:'accept',id:b})));await tx(c=>social(c,b,{action:'accept',id:a}));assert.equal((await tx(c=>social(c,a,{action:'list'}))).users[0].status,'friends');await tx(c=>social(c,a,{action:'remove',id:b}));assert.equal((await tx(c=>social(c,b,{action:'list'}))).users.length,0);
  const totals=await tx(async c=>(await c.query("SELECT (SELECT sum((state->>'coins')::int) FROM mode_profiles)::int AS coins,(SELECT count(*)::int FROM cards) AS cards,(SELECT count(*)::int FROM market_listings WHERE status='active') AS active")).rows[0]);assert.equal(totals.coins,15000-cheap.buyout-83);assert.equal(totals.cards,5);assert.equal(totals.active,0);
  console.log('V11 PostgreSQL verification PASS: escrow, overbid refund, idempotency, concurrent purchase, auction settlement, offline rotation, social requests, total coins/cards');
 }finally{if(created)await pool.query('DROP SCHEMA '+q+' CASCADE')}
}
