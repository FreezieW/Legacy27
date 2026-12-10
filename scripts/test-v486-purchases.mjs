import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import pg from 'pg';
import {OFFERS,requiredOffers} from '../server/v486/catalog.mjs';
import {buyCosmetic,assertOwnedConfig,owned} from '../server/v486/store.mjs';
import {defaults} from '../server/v436/rules.mjs';
import {MarketStore} from '../server/v42/store.mjs';
const schema='legacy_v486_test_'+randomUUID().replaceAll('-','');
if(process.env.V42_TEST_ISOLATED!=='1'||!process.env.DATABASE_URL)throw Error('Isolated DATABASE_URL required');
const admin=new pg.Pool({connectionString:process.env.DATABASE_URL});
await admin.query('CREATE SCHEMA '+schema);
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,options:'-c search_path='+schema,max:4});
const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
try{
 await pool.query('CREATE TABLE legacy_users(id uuid PRIMARY KEY); CREATE TABLE legacy_clubs(user_id uuid PRIMARY KEY REFERENCES legacy_users(id),state jsonb,revision bigint DEFAULT 1,updated_at timestamptz DEFAULT now()); CREATE TABLE legacy_v42_operations(user_id uuid,operation_id uuid,request_hash text,response jsonb,PRIMARY KEY(user_id,operation_id))');
 await pool.query(readFileSync(new URL('../server/v486/schema.sql',import.meta.url),'utf8'));
 const store=new MarketStore({pool,tx,catalog:{},config:{},secret:'fixture-only-not-a-production-secret-486',authority:async c=>assert.equal((await c.query('SELECT current_schema() AS name')).rows[0].name,schema)});
 const user=randomUUID(),other=randomUUID();
 for(const [id,coins] of [[user,37500],[other,4999]]){await pool.query('INSERT INTO legacy_users VALUES($1)',[id]);await pool.query('INSERT INTO legacy_clubs(user_id,state) VALUES($1,$2)',[id,JSON.stringify({coins,cards:[],squad:[]})]);}
 const buy=(u,id,op=randomUUID())=>store.operation(u,op,['economy','cosmetic486-buy',{id}],async c=>buyCosmetic(store,c,u,await store.clubs(c,[u]),id));
 const balance=async id=>(await pool.query('SELECT state FROM legacy_clubs WHERE user_id=$1',[id])).rows[0].state.coins;
 assert.equal(Object.keys(OFFERS).length,6);
 const cfg=defaults();cfg.kits.home='community-midnight';cfg.celebration=3;
 assert.deepEqual(requiredOffers(cfg),['community-midnight','griddy']);
 await assert.rejects(assertOwnedConfig(pool,user,cfg),{status:403});
 await assert.rejects(buy(other,'community-midnight'),{status:409});assert.equal(await balance(other),4999);
 await assert.rejects(buy(user,'fake'),{status:400});assert.equal(await balance(user),37500);
 const op=randomUUID();const first=await buy(user,'community-midnight',op);assert.equal(first.charged,5000);assert.deepEqual(await buy(user,'community-midnight',op),first);
 const concurrent=await Promise.all([buy(user,'griddy'),buy(user,'griddy'),buy(user,'griddy')]);assert.equal(concurrent.reduce((n,r)=>n+r.charged,0),7500);
 await assertOwnedConfig(pool,user,cfg);await assert.rejects(assertOwnedConfig(pool,other,cfg),{status:403});
 for(const id of Object.keys(OFFERS).filter(id=>!['community-midnight','griddy'].includes(id)))await buy(user,id);
 assert.equal(await balance(user),0);assert.equal((await owned(pool,user)).length,6);assert.deepEqual(await owned(pool,other),[]);
 assert.equal((await buy(user,'waka-waka')).charged,0);assert.equal(await balance(user),0);
 console.log('V48.6 isolated PostgreSQL: all six prices, atomic debit, concurrency, receipt retry, ownership and insufficient funds passed');
}finally{await pool.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}
