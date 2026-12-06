import assert from 'node:assert/strict';
import WebSocket from 'ws';
import {defaults,validateConfig,KITS,contrasts,situations} from '../server/v436/rules.mjs';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function socket(base,a){
 const ws=new WebSocket(base.replace(/^http/,'ws')+'/v40/ws',{headers:{Cookie:a.cookie,Origin:base}}),inbox=[];
 ws.on('message',x=>{const m=JSON.parse(x.toString());inbox.push(m);if(m.type==='hello')ws.send(JSON.stringify({type:'parity'}));});ws.on('error',()=>{});
 await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
 async function take(type,predicate=()=>true,timeout=16000){const end=Date.now()+timeout;while(Date.now()<end){const i=inbox.findIndex(m=>m.type===type&&predicate(m));if(i>=0)return inbox.splice(i,1)[0];await delay(20);}throw Error('V43.6 missing socket '+type);}
 const send=m=>ws.send(JSON.stringify(m));await take('hello');return {ws,take,send,inbox};
}
export async function testCustomization({base,a,b,pool,req,stop,start,getBase}){
 assert(/^legacy_v40_test_[a-f0-9]{24}$/.test((await pool.query('SELECT current_schema() AS name')).rows[0].name));
 const url=()=>getBase()+'/api/v436/customization';
 const read=async user=>{const r=await fetch(url(),{headers:{Cookie:user.cookie}});assert.equal(r.status,200);return r.json();};
 const put=async(user,config,revision,expected=200,origin=getBase())=>{const r=await fetch(url(),{method:'PUT',headers:{Cookie:user.cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({config,revision})});assert.equal(r.status,expected);return r.json();};
 assert.equal((await fetch(url())).status,401);
 const oldA=await read(a),oldB=await read(b),clubBefore=await req(a,'club');
 const cfg=defaults();cfg.kits={home:'midnight',away:'amber',third:'ivory'};cfg.celebration=2;cfg.ultras={...cfg.ultras,primary:'#123456',secondary:'#fedcba',pyroColor:'#cafe00',smokeColor:'#aabbcc',flags:'checkered',banner:'FIXTURE ULTRAS',choreography:'mosaic',intensity:35};
 for(const [k,fields] of Object.entries(situations))for(const x of fields)cfg.ultras.events[k][x]=false;
 await put(a,{...cfg,celebration:99},oldA.revision,400);await put(a,cfg,oldA.revision,403,'https://foreign.example');
 const saved=await put(a,cfg,oldA.revision);assert.deepEqual(saved.config,validateConfig(cfg));await put(a,cfg,oldA.revision,409);assert.deepEqual(await read(b),oldB);
 const clubAfter=await req(a,'club');assert.deepEqual(clubAfter.state,clubBefore.state);assert.equal(clubAfter.revision,clubBefore.revision);
 const stats=await fetch(getBase()+'/api/v436/player-stats',{headers:{Cookie:a.cookie}}).then(r=>r.json());assert.equal(stats.rows.length,clubAfter.state.cards.length);for(const r of stats.rows){const card=clubAfter.state.cards.find(c=>c.id===r.cardId);assert(card);assert.equal(r.playerId,card.playerId);assert.equal(r.games,card.games??null);assert.equal(r.goals,card.goals??null);}
 await stop();await start();assert.deepEqual(await read(a),saved);assert.deepEqual(await read(b),oldB);
 const other=defaults();other.kits={home:'midnight',away:'ivory',third:'crimson'};other.celebration=1;await put(b,other,oldB.revision);
 const cs=await Promise.all([socket(getBase(),a),socket(getBase(),b)]);
 try{
  for(const s of cs)s.send({type:'queue',mode:'rivals'});
  const rooms=await Promise.all(cs.map(s=>s.take('match'))),id=rooms[0].room.id;assert.equal(rooms[1].room.id,id);assert(rooms.every(m=>m.room.kitPending&&m.room.waiting));assert.equal(rooms[0].room.kit.deadline,rooms[1].room.kit.deadline);assert(rooms[0].room.kit.deadline-rooms[0].room.kit.serverNow<=5000);assert(rooms[0].room.kit.deadline-rooms[0].room.kit.serverNow>4500);
  // Both pick the same kit. No ready packet can bypass the server countdown.
  for(const s of cs){s.send({type:'ready'});s.send({type:'kit',matchId:id,id:'midnight'});}
  const updates=await Promise.all(cs.map(s=>s.take('kit-update',m=>m.kit.desired.every(x=>x==='midnight'))));assert.deepEqual(updates[0].kit.selected,updates[1].kit.selected);assert(contrasts(...updates[0].kit.selected.map(x=>KITS[x])));
  assert(!cs[0].inbox.some(m=>m.type==='snapshot'&&!m.data.waiting));
  const final=await Promise.all(cs.map(s=>s.take('kit-final')));assert.deepEqual(final[0].kit,final[1].kit);assert(final[0].kit.serverNow>=final[0].kit.deadline);assert.equal(final[0].kit.selected.length,2);assert.deepEqual(final[0].kit.ultras,rooms[0].room.side===0?[cfg.ultras,other.ultras]:[other.ultras,cfg.ultras]);
  const started=await cs[0].take('snapshot',m=>!m.data.waiting&&m.data.time>0);assert(started.data.time>0);
  const pre=[(await req(a,'club')).state.coins,(await req(b,'club')).state.coins];for(const s of cs)s.send({type:'kit',matchId:id,id:'ivory'});cs[0].send({type:'forfeit'});const quit=await cs[0].take('result');assert(quit.data.rewards.every(r=>r.total===0));assert.deepEqual([(await req(a,'club')).state.coins,(await req(b,'club')).state.coins],pre);
  assert.equal((await pool.query('SELECT status FROM legacy_v40_matches WHERE id=$1',[id])).rows[0].status,'finished');
  for(const s of cs)s.send({type:'queue',mode:'rivals'});
  const idle=await Promise.all(cs.map(s=>s.take('match')));assert(idle.every(m=>m.room.kitPending));const auto=await Promise.all(cs.map(s=>s.take('kit-final')));assert.deepEqual(auto[0].kit.selected,auto[1].kit.selected);assert(auto[0].kit.serverNow>=auto[0].kit.deadline);cs[0].send({type:'forfeit'});await cs[0].take('result');
 }finally{for(const s of cs)s.ws.close();}
 console.log('V43.6 isolated PostgreSQL customization, ownership stats, account isolation, stale revision, persistence across restart and synchronized real WebSocket kit countdown including inactivity passed');
}
