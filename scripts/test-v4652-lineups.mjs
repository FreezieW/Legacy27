// Real isolated HTTP/SQL/WS acceptance for V46.5.2 lineup rules.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import WebSocket from 'ws';
import {originalCatalog,resolveLineup,rosterFromState} from '../server/v40/roster.mjs';
import {CompetitiveStore} from '../server/v40/store.mjs';
import {newChampions} from '../server/v40/competitive.mjs';
import {registerMint} from '../server/v42/ownership.mjs';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function socket(base,a){
 const ws=new WebSocket(base.replace(/^http/,'ws')+'/v40/ws',{headers:{Cookie:a.cookie,Origin:base}}),inbox=[];
 ws.on('message',x=>inbox.push(JSON.parse(x.toString())));ws.on('error',()=>{});
 await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
 const send=m=>ws.send(JSON.stringify(m));
 async function take(type,predicate=()=>true){const end=Date.now()+20000;while(Date.now()<end){const i=inbox.findIndex(m=>m.type===type&&predicate(m));if(i>=0)return inbox.splice(i,1)[0];await delay(20);}throw Error('Missing lineup socket '+type+' '+JSON.stringify(inbox.filter(m=>m.type==='error')));}
 await take('hello');return {ws,send,take};
}
export async function testLineups({pool,original,req,reg,save,base}){
 assert(/^legacy_v40_test_[a-f0-9]{24}$/.test((await pool.query('SELECT current_schema() AS name')).rows[0].name));
 const catalog=originalCatalog(original),D=catalog.DATA,config=JSON.parse(readFileSync(new URL('../server/v40/config.json',import.meta.url),'utf8'));
 const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
 const store=new CompetitiveStore({pool,tx,config,catalog,economyRewards:true,clock:()=>Date.parse('2026-12-05T12:00:00Z')});
 const a=await reg('LineupFixtureA'),b=await reg('LineupFixtureB');await req(a,'club');await req(b,'club');
 const pick=(fn,n=11)=>{const a=D.players.filter(fn);assert(a.length>0);return Array.from({length:n},(_,i)=>a[i%a.length]);};
 const groups={bronze:pick(p=>p.rarity==='bronze'),silver:pick(p=>p.rarity==='silver'),gold:pick(p=>p.rarity==='gold'),icon:pick(p=>p.rarity==='icon'),hero:pick(p=>p.rarity==='hero'),totw:pick(p=>p.totwNumber===1),forgotten:pick(p=>p.id.startsWith('V46FB_')),founding:pick(p=>p.id.startsWith('V462')&&p.rarity!=='gold')};
 const cards={};
 const before=await req(a,'club');
 await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(270042)');const row=(await c.query('SELECT state FROM legacy_clubs WHERE user_id=$1 FOR UPDATE',[a.id])).rows[0];for(const [kind,players] of Object.entries(groups)){cards[kind]=[];for(const p of players){const id=randomUUID(),card={id,instanceId:id,playerId:p.id,type:p.type||'common',tradeable:!['founding','forgotten'].includes(kind),games:0,goals:0,assists:0};await registerMint(c,a.id,card);row.state.cards.push(card);cards[kind].push(card);}}await c.query('UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1 WHERE user_id=$1',[a.id,JSON.stringify(row.state)]);});
 const forms=Object.keys(D.formations);
 const mixed=[...Object.values(cards).map(xs=>xs[0]),...cards.founding.slice(1,4)];assert.equal(mixed.length,11);
 // Distinct instances of identical player ID and an outfield goalkeeper are
 // already accepted by the existing club builder and offline economy.
 const teams=[...Object.entries(cards),['mixed',mixed]];
 async function setTeam(team,formation){const v=await req(a,'club');await save(a,v,{...v.state,squad:team.map(c=>c.id),formation},200);return req(a,'club');}
 async function match(mode,expected){const record=await store.begin([a.id,b.id],mode);try{const roster=rosterFromState(catalog,record.clubs[0].state);assert.deepEqual(roster.players.map(p=>p.id),expected.map(c=>c.playerId));assert.equal(roster.players.length,11);}finally{await store.settle(record.id,[0,0],{abandon:true});}}
 for(const [kind,team] of teams){const v=await setTeam(team,forms[teams.findIndex(x=>x[0]===kind)%forms.length]);await store.prepareLineup(a.id,v.revision);await match('rivals',team);const off=await req(a,'match-start',{mode:'friendly'});assert.deepEqual(off.options.home.map(p=>p.id),team.map(c=>c.playerId));console.log('V46.5.2 accepted lineup',kind,v.state.formation);}
 for(const formation of forms){await setTeam(mixed,formation);await match('rivals',mixed);}
 await match('friendly',mixed);
 const period=store.period();for(const id of [a.id,b.id]){const e=newChampions();e.entered=true;await pool.query('INSERT INTO legacy_v40_champions(user_id,weekend_key,progress) VALUES($1,$2,$3::jsonb) ON CONFLICT(user_id,weekend_key) DO UPDATE SET progress=EXCLUDED.progress',[id,period.championsKey,JSON.stringify(e)]);}
 await match('playoffs',mixed);
 for(const id of [a.id,b.id]){const e=newChampions();e.entered=true;e.playoffs={games:10,wins:5,losses:5,points:25,finished:true};await pool.query('UPDATE legacy_v40_champions SET progress=$3::jsonb WHERE user_id=$1 AND weekend_key=$2',[id,period.championsKey,JSON.stringify(e)]);}
 assert(period.finalsOpen);await match('finals',mixed);
 const sb=await req(a,'economy',{action:'sb-setup'}),club=(await req(a,'club')).state.squadBattles.opponents[0];const ticket=await req(a,'match-start',{mode:'squad',club});assert.deepEqual(ticket.options.home.map(p=>p.id),mixed.map(c=>c.playerId));
 // Real legacy repair: a unique catalog alias, no replacement card or inventory change.
 const current=await req(a,'club'),alias=[...current.state.squad],target=mixed.find(c=>current.state.cards.filter(x=>x.playerId===c.playerId).length===1);assert(target);alias[alias.indexOf(target.id)]=target.playerId;
 const setRaw=async squad=>pool.query('UPDATE legacy_clubs SET state=jsonb_set(state,\'{squad}\',$2::jsonb),revision=revision+1 WHERE user_id=$1',[a.id,JSON.stringify(squad)]);
 await setRaw(alias);const fixed=await req(a,'club');assert.deepEqual(fixed.state.squad,current.state.squad);assert.deepEqual(fixed.state.cards,current.state.cards);assert.equal(fixed.state.coins,current.state.coins);await match('rivals',mixed);
 const valid=[...fixed.state.squad],bads=[['incomplete',[null,...valid.slice(1)]],['duplicate',[valid[1],...valid.slice(1)]],['missing',[randomUUID(),...valid.slice(1)]]];
 for(const [reason,squad] of bads){await setRaw(squad);await assert.rejects(store.prepareLineup(a.id),e=>e.reason===reason);await assert.rejects(store.begin([a.id,b.id],'rivals'),e=>e.reason===reason);await req(a,'match-start',{mode:'friendly'},409);}
 await setRaw(valid);
 await assert.rejects(store.prepareLineup(a.id,Number.MAX_SAFE_INTEGER),e=>e.reason==='sync');
 // Tampered attributes are ignored in the canonical roster; forged ownership rejected.
 const fake={...fixed.state,cards:fixed.state.cards.map(c=>({...c,stats:{PAC:999},ovr:999}))};assert.deepEqual(rosterFromState(catalog,fake),rosterFromState(catalog,fixed.state));
 await pool.query('UPDATE legacy_v42_instances SET retired_at=clock_timestamp() WHERE instance_id=$1',[mixed[0].instanceId]);await assert.rejects(store.prepareLineup(a.id),e=>e.reason==='ownership');await pool.query('UPDATE legacy_v42_instances SET retired_at=NULL WHERE instance_id=$1',[mixed[0].instanceId]);
 // Real newly purchased card, then immediately saved in the starting eleven.
 const offer=(await req(a,'offline')).rows[0];await pool.query("UPDATE legacy_clubs SET state=jsonb_set(state,'{coins}','20000000'::jsonb),revision=revision+1 WHERE user_id=$1",[a.id]);
 const market=await req(a,'offline');const first=market.rows[0];await req(a,'offline-buy',{cycle:market.cycle,playerId:first.playerId});const after=await req(a,'club'),newCard=after.state.cards.find(c=>!fixed.state.cards.some(x=>x.id===c.id));assert(newCard);const recent=[newCard,...mixed.slice(1)];const saved=await setTeam(recent,forms.at(-1));await match('rivals',recent);
 const sockets=await Promise.all([socket(base,a),socket(base,b)]);try{
  await setRaw([null,...saved.state.squad.slice(1)]);sockets[0].send({type:'queue',mode:'rivals'});const invalid=await sockets[0].take('error');assert.match(invalid.message,/weniger als elf/);
  await setRaw(saved.state.squad);sockets[0].send({type:'queue',mode:'rivals',revision:saved.revision});sockets[1].send({type:'queue',mode:'rivals'});
  const rooms=await Promise.all(sockets.map(s=>s.take('match')));assert.equal(rooms[0].room.id,rooms[1].room.id);assert.deepEqual(rooms[0].room.squads[rooms[0].room.side].players.map(p=>p.id),recent.map(c=>c.playerId));
  sockets[0].send({type:'forfeit'});await sockets[0].take('result');
 }finally{for(const s of sockets)s.ws.close();}
 console.log('V46.5.2 lineup acceptance: all quality/promo groups, all formations, out-of-position, duplicate catalog IDs, untradeable, repaired aliases, real purchased card, invalid states, actual authenticated Rivals WebSocket, Champions and offline tickets passed');
}
