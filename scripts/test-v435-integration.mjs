import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLeaderboards,categories} from '../server/v435/service.mjs';
import {originalCatalog} from '../server/v40/roster.mjs';
import {CompetitiveStore} from '../server/v40/store.mjs';
import {quote} from '../server/v42/rules.mjs';
import {newProfile} from '../server/v40/competitive.mjs';

export async function testLeaderboards({pool,a,b,c,base,original,buyPrice,req,save}){
 assert(/^legacy_v40_test_[a-f0-9]{24}$/.test((await pool.query('SELECT current_schema() AS name')).rows[0].name));
 const config=JSON.parse(readFileSync(new URL('../server/v40/config.json',import.meta.url),'utf8')),marketConfig=JSON.parse(readFileSync(new URL('../server/v42/config.json',import.meta.url),'utf8')),catalog=originalCatalog(original);
 let now=Date.now();
 const tx=async fn=>{const conn=await pool.connect();try{await conn.query('BEGIN');const r=await fn(conn);await conn.query('COMMIT');return r;}catch(e){await conn.query('ROLLBACK');throw e;}finally{conn.release();}};
 const store=new CompetitiveStore({pool,tx,config,clock:()=>now}),lb=createLeaderboards({pool,catalog,marketConfig,config,clock:()=>now,presence:id=>id===b.id?'playing':'offline'});
 const read=(user,category,scope='global',period='all',page=0)=>lb.read(user,new URLSearchParams({category,scope,period,page:String(page)}));
 const tick=()=>{now+=31000;};
 const endpoint=base+'/api/v435/leaderboards';
 assert.equal((await fetch(endpoint)).status,401);
 assert.equal((await fetch(endpoint+'?category=bad',{headers:{Cookie:a.cookie}})).status,400);
 for(const category of categories){const r=await fetch(endpoint+'?category='+category,{headers:{Cookie:a.cookie}});assert.equal(r.status,200);const d=await r.json();assert(d.own?.self);assert.equal(d.category,category);assert(!JSON.stringify(d).includes('password_hash'));assert(!JSON.stringify(d).includes('token_hash'));assert(!('id' in d.own));}
 let ar=(await read(a.id,'profit')).own,br=(await read(b.id,'profit')).own;
 assert.equal(ar.income,Math.floor(buyPrice*.95));assert.equal(ar.profit,ar.income);assert.equal(br.spend,buyPrice);assert.equal(br.profit,-buyPrice);
 const values=(await read(b.id,'value')).own,club=(await req(b,'club')).state;
 assert.equal(values.count,club.cards.length);assert.equal(values.value,club.cards.reduce((sum,c)=>sum+quote(catalog.DATA.byId.get(c.playerId),marketConfig),0));
 const s=(await read(b.id,'squad')).own,team=club.squad.map(id=>catalog.DATA.byId.get(club.cards.find(c=>c.id===id).playerId));
 assert.equal(s.rating,Math.round(team.reduce((a,p)=>a+p.ovr,0)/11));assert.equal(s.chemistry,catalog.chemistry.chemistryDetails(team,club.formation).total);
 const snap=await req(b,'club'),formation=Object.keys(catalog.DATA.formations).find(x=>x!==snap.state.formation);
 await save(b,snap,{...snap.state,formation},200);tick();assert.equal((await read(b.id,'squad')).own.chemistry,catalog.chemistry.chemistryDetails(team,formation).total);
 await store.friend(a.id,b.id,'request');await store.friend(b.id,a.id,'accept');
 await store.friend(a.id,c.id,'request');
 const friends=await read(a.id,'profit','friends');assert.equal(friends.total,2);assert(friends.rows.some(r=>r.username===b.name&&r.status==='playing'));assert(!friends.rows.some(r=>r.username===c.name));
 const start=await read(a.id,'wins');
 const regular=await store.begin([a.id,b.id],'rivals');assert(!(await store.settle(regular.id,[3,1])).duplicate);assert((await store.settle(regular.id,[99,0])).duplicate);
 const draw=await store.begin([a.id,b.id],'rivals');await store.settle(draw.id,[2,2]);
 const friendly=await store.begin([a.id,b.id],'friendly');await store.settle(friendly.id,[20,0]);
 const forfeited=await store.begin([a.id,b.id],'rivals');await store.settle(forfeited.id,[0,0],{forfeit:b.id});
 const abandoned=await store.begin([a.id,b.id],'rivals');await store.settle(abandoned.id,[30,0],{abandon:true});
 const legacy=await store.begin([a.id,b.id],'rivals');await store.settle(legacy.id,[4,0]);await pool.query('UPDATE legacy_v40_matches SET completion_kind=NULL WHERE id=$1',[legacy.id]);
 assert.equal((await read(a.id,'wins')).own.wins,start.own.wins,'cache remains consistent until expiry');tick();
 const wins=(await read(a.id,'wins')).own,goals=(await read(a.id,'goals')).own,rivals=(await read(a.id,'rivals')).own;
 assert.equal(wins.wins,3);assert.equal(wins.draws,1);assert.equal(wins.games,4);assert.equal(wins.rate,75);assert.equal(goals.goals,5);assert.equal(goals.regularGames,2);assert.equal(goals.average,2.5);assert.equal(goals.historicalUnknown,1);assert.equal(rivals.wins,3);
 assert.equal((await read(a.id,'wins','global','week')).own.wins,3);
 for(const user of [a,b])await pool.query('UPDATE legacy_v40_profiles SET progress=jsonb_set(progress,$2,to_jsonb($3::int)) WHERE user_id=$1',[user.id,['qualification'],config.champions.entryPoints]);
 await store.enter(a.id);await store.enter(b.id);
 const playoffs=await store.begin([a.id,b.id],'playoffs');await store.settle(playoffs.id,[1,0]);tick();
 const champs=(await read(a.id,'champions')).own;assert.equal(champs.phase,1);assert.equal(champs.points,4);assert.equal(champs.games,1);assert.equal(champs.wins,1);
 const profit=(await read(a.id,'profit')).own;assert.equal(profit.income,Math.floor(buyPrice*.95));
 // A large set of disposable registered identities demonstrates actual DB paging;
 // all are removed with the isolated test schema, never inserted into production.
 await pool.query("INSERT INTO legacy_users(id,name,name_key,salt,password_hash) SELECT gen_random_uuid(),'RankFixture'||n,'rankfixture'||n,'fixture','fixture' FROM generate_series(1,105) n");
 tick();const far=await read(b.id,'profit','global','all',4);assert.equal(far.rows.length,20);assert(far.own.rank>100);assert.equal(far.pages,5);assert(far.own.self);
 assert.equal((await read(a.id,'profit','friends')).total,2);
 console.log('V43.5 PostgreSQL all seven categories, sale net, real settlements, historical goals exclusion, squad changes, cache, accepted friends and own rank outside top 100 passed');
}
