// Real integration gate. Only disposable data in a newly created, randomly named schema.
// Never run test accounts, fake match results or reward tests in public.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {bindDeployReadiness} from './deploy-readiness.mjs';
import pg from 'pg';
import WebSocket from 'ws';
import {originalCatalog} from '../server/v40/roster.mjs';
import {CompetitiveStore} from '../server/v40/store.mjs';
import * as R from '../server/v40/competitive.mjs';
const {Pool}=pg;
const connectionString=process.env.DATABASE_URL;
if(process.env.V40_PREFLIGHT!=='1'){console.log('V40 real integration gate skipped (not requested)');process.exit(0);}
if(!connectionString)throw Error('V40 integration requires DATABASE_URL');
const schema='legacy_v40_test_'+randomBytes(12).toString('hex');
const admin=new Pool({connectionString,max:1,connectionTimeoutMillis:5000,statement_timeout:8000,query_timeout:10000});
let pool,child,readiness,created=false;
// A deployment is never allowed to wait indefinitely or continue after a failed gate.
const deploy=process.argv.includes('--deploy');
// Free Render instances may take more than 30s to compile the application.
// Keep strict bounded startup and overall deadlines; never bypass assertions.
const watchdog=setTimeout(()=>{console.error('V40 INTEGRATION DEADLINE at '+stage);child?.kill('SIGKILL');process.exit(1);},process.env.V475_FULL_MATCHES==='1'?1200000:process.env.V475_MATRIX==='1'?420000:deploy?360000:180000);
const sockets=new Set();
let stage='create isolated schema';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function tx(fn){const c=await pool.connect();try{await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
function step(name){stage=name;console.log('V40 integration: '+name);}
// Each disposable preflight request uses a fresh HTTP connection; no retries of account writes.
function isolatedFetch(url,options={}){const headers=new Headers(options.headers);headers.set('Connection','close');return fetch(url,{...options,headers});}
async function waitFor(fn,ms=15000){const until=Date.now()+ms;while(Date.now()<until){const v=await fn();if(v)return v;await delay(35);}throw Error('Timed out: '+stage);}
function socketClient(url,cookie,origin){
 const ws=new WebSocket(url,{headers:{Cookie:cookie,Origin:origin}});sockets.add(ws);
 const inbox=[];ws.on('message',x=>{const m=JSON.parse(x.toString());inbox.push(m);if(m.type==='hello')ws.send(JSON.stringify({type:'parity'}));if(m.type==='match')setTimeout(()=>{if(ws.readyState===1)ws.send(JSON.stringify({type:'ready'}));},100);});ws.on('error',()=>{});
 return {ws,inbox,send:m=>ws.send(JSON.stringify(m)),take:async(type,p=()=>true)=>waitFor(()=>{const i=inbox.findIndex(m=>m.type===type&&p(m));return i<0?null:inbox.splice(i,1)[0];}),close:()=>ws.terminate()};
}
checks:try{
 if(deploy){
   readiness=await bindDeployReadiness(Number(process.env.PORT||3000),'0.0.0.0');
   console.log('V40 deploy readiness port bound; HTTP 503 until integration completes');
 }
 await admin.query('CREATE SCHEMA "'+schema+'"');created=true;
 pool=new Pool({connectionString,options:'-c search_path='+schema,max:4,connectionTimeoutMillis:5000,statement_timeout:8000,query_timeout:10000});
 assert.equal((await pool.query('SELECT current_schema() AS name')).rows[0].name,schema);
 const cfg=JSON.parse(await readFile(new URL('../server/v40/config.json',import.meta.url),'utf8'));
 const source=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const catalog=originalCatalog(source),cards=catalog.DATA.starter;
 const saved={version:2,clubName:'Integration fixture',coins:1000,xp:0,cards,squad:cards.slice(0,11).map(x=>x.id),formation:'4-3-3',settings:{},matches:0,wins:0,draws:0,losses:0,goals:0,conceded:0};
 step('start actual application in isolated schema');
 let port=0,childError=false;
 console.log('V40 isolated application: launching Node child on loopback');
 const probe=process.env.V483_CONTACT_PROBE==='1'&&!deploy?['--import','./scripts/diag-contact-probe.mjs']:[];
 child=spawn(process.execPath,[...probe,'server/index.mjs'],{env:{...process.env,NODE_ENV:'test',PORT:'0',V40_ENABLED:'1',V40_PREFLIGHT:'0',V42_ENABLED:'0',V40_TEST_SCHEMA:schema},stdio:['ignore','pipe','pipe']});
 child.on('spawn',()=>console.log('V40 isolated application: child spawned'));
 child.on('exit',(code,signal)=>{childError=true;console.log('V40 isolated application: child exit code='+code+' signal='+signal);});
 child.on('error',e=>{childError=true;console.error('V40 isolated application: spawn error '+(e.code||'unknown'));});
 let buffer='';child.stdout.on('data',data=>{buffer+=data;let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);try{const e=JSON.parse(line);if(e.event==='server_listening'){port=e.port;console.log('V40 isolated application: loopback port ready');}if(e.event==='migration_ready'||e.event==='v40_ready')console.log('V40 isolated application event: '+e.event);if(e.event==='migration_error'||e.event==='v40_engine_error'||e.event==='v40_settlement_retry')console.log('V40 isolated application event: '+e.event+' '+(e.code||''));}catch{}}});
 // Report error classes/codes without dumping environment variables, credentials or stack payloads.
 child.stderr.on('data',data=>{const message=data.toString();const kind=message.match(/\b(?:TypeError|SyntaxError|ReferenceError|RangeError|Error|EADDRINUSE|EACCES|ECONNREFUSED|ERR_[A-Z_]+)\b/)?.[0]||'unknown';console.error('V40 isolated application stderr: '+kind);});
 const started=Date.now();
 await waitFor(()=>{if(childError)throw Error('Isolated application exited');return port;},deploy?90000:15000);
 console.log('V40 isolated application port ready in '+(Date.now()-started)+'ms');
 step('isolated application health and database migration');
 const base='http://127.0.0.1:'+port,wsURL='ws://127.0.0.1:'+port+'/v40/ws';
 await waitFor(async()=>{try{const r=await isolatedFetch(base+'/health',{signal:AbortSignal.timeout(2000)});if(!r.ok)return false;const h=await r.json();return h.database&&h.version==='V41';}catch{return false;}},deploy?45000:15000);
 step('verify shared V41 offline response');
 assert.equal(await (await isolatedFetch(base+'/offline',{signal:AbortSignal.timeout(deploy?30000:10000)})).text(),(await import('../server/v434/presentation.mjs')).decorateCards((await import('../server/v41/gameplay.mjs')).gameplayV41Html((await import('../server/match-start-fix.mjs')).repairMatchStart(source),'48.8.1')),'offline exact shared V41 HTML with V43.4 visual adapter');
 const accounts=[];
 step('real registration, save, authentication, news and assets');
 for(let i=0;i<6;i++){
   const name='Fixture'+i, password=randomBytes(18).toString('hex');
   step('real registration fixture '+i);
   const reg=await isolatedFetch(base+'/register',{method:'POST',headers:{Origin:base},body:new URLSearchParams({name,password}),redirect:'manual'});
   assert.equal(reg.status,303);const cookie=reg.headers.get('set-cookie').split(';')[0];
   step('real save fixture '+i);
   const resp=await isolatedFetch(base+'/api/save',{method:'PUT',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({revision:0,operationId:randomUUID(),state:saved})});assert.equal(resp.status,200);
   const id=(await pool.query('SELECT id FROM legacy_users WHERE name=$1',[name])).rows[0].id;
   accounts.push({id,cookie,name});
 }
 step('real authenticated game and assets');
 if(process.env.V475_BROWSERS==='1'){
  await (await import('./test-v475-browsers.mjs')).runBrowsers(base,accounts.slice(0,2));
  if(process.env.V475_FULL_MATCHES==='1'){
   assert.equal(Number((await pool.query('SELECT count(*) FROM legacy_v40_participants WHERE active')).rows[0].count),0);
   break checks;
  }
 }
 const game=await isolatedFetch(base+'/game',{headers:{Cookie:accounts[0].cookie}});assert.equal(game.status,200);assert((await game.text()).includes('/v40/client.js'));
 for(const path of ['client.js','client.css','news.svg','parity.js'])assert.equal((await isolatedFetch(base+'/v40/'+path)).status,200);
 const unauth=new WebSocket(wsURL,{headers:{Origin:base}});sockets.add(unauth);
 assert.equal(await new Promise(resolve=>{unauth.on('unexpected-response',(_,r)=>{r.resume();resolve(r.statusCode);});unauth.on('error',()=>{});setTimeout(()=>resolve(0),5000).unref();}),401);
 const badOrigin=new WebSocket(wsURL,{headers:{Origin:'https://invalid.example',Cookie:accounts[0].cookie}});sockets.add(badOrigin);
 assert.equal(await new Promise(resolve=>{badOrigin.on('unexpected-response',(_,r)=>{r.resume();resolve(r.statusCode);});badOrigin.on('error',()=>{});setTimeout(()=>resolve(0),5000).unref();}),403);
 const cs=accounts.slice(0,4).map(a=>socketClient(wsURL,a.cookie,base));
 for(let i=0;i<4;i++){const hello=await cs[i].take('hello');assert.equal(hello.id,accounts[i].id);await cs[i].take('social');}
 step('real friend requests, search, accepted friendship and live presence');
 cs[0].send({type:'search',name:'Fixture1'});assert.equal((await cs[0].take('search')).results[0].id,accounts[1].id);
 cs[0].send({type:'friend',target:accounts[1].id,action:'request'});await cs[0].take('social',m=>m.friends.some(f=>f.state==='pending'));await cs[1].take('social',m=>m.friends.some(f=>f.state==='pending'));
 cs[1].send({type:'friend',target:accounts[0].id,action:'accept'});await cs[1].take('social',m=>m.friends.some(f=>f.state==='accepted'));await cs[0].take('social',m=>m.friends.some(f=>f.state==='accepted'));
 assert.equal((await cs[0].take('presence',m=>m.friends.some(f=>f.live.status==='online'))).friends[0].live.status,'online');
 step('real WebSocket invitation, match, input, forged result, reconnect, result');
 cs[0].send({type:'invite',target:accounts[1].id});const invitation=(await cs[1].take('social',m=>m.invites.length>0)).invites[0];await cs[0].take('social',m=>m.invites.length>0);
 cs[1].send({type:'inviteResponse',id:invitation.id,action:'accept'});
 const f0=(await cs[0].take('match')).room,f1=(await cs[1].take('match')).room;assert.equal(f0.id,f1.id);assert.notEqual(f0.side,f1.side);
 const home=cs[f0.side===0?0:1],away=cs[f0.side===0?1:0];
 assert(f0.waiting&&f1.waiting,'synchronized original intro gate');await home.take('snapshot',m=>!m.data.waiting);await delay(60);
 home.send({type:'controls',x:0,z:.6,keys:0,sprint:false,second:false,charge:0});home.send({type:'action',action:'pass',power:.6});away.send({type:'controls',x:-1.3,z:0,keys:1,sprint:true,second:true,charge:0});away.send({type:'action',action:'second',power:.5});
 const ss=(await home.take('snapshot',m=>m.data.time>0)).data;
 // After the opening kickoff, request a high pass repeatedly only until actual airborne state appears.
 const highUntil=Date.now()+6500;let loftSnapshot=null;
 while(Date.now()<highUntil&&!loftSnapshot){const last=home.inbox.filter(m=>m.type==='snapshot').at(-1)?.data;if(last?.ball?.owner!==null&&last?.ball?.owner!==undefined){const c=last.ball.owner<11?home:away;c.send({type:'action',action:'pass',power:.6,swipe:'up'});}await delay(200);loftSnapshot=home.inbox.find(m=>m.type==='snapshot'&&m.data.ball.v41Flight&&m.data.ball.y>1.0)?.data;}
 assert(loftSnapshot,'actual websocket aerial flight');const awayLoft=(await away.take('snapshot',m=>m.data.seq===loftSnapshot.seq)).data;assert.deepEqual(awayLoft,loftSnapshot);
 const other=(await away.take('snapshot',m=>m.data.seq===ss.seq)).data;assert.deepEqual(other,ss);assert.equal(ss.players.length,22);
 away.send({type:'result',score:[999,0]});assert.equal((await away.take('error')).message,'Unsupported request');
 cs[1].close();await delay(200);cs[1]=socketClient(wsURL,accounts[1].cookie,base);
 assert.equal((await cs[1].take('hello')).resume,f0.id);assert.equal((await cs[1].take('match')).room.id,f0.id);
 cs[1].send({type:'forfeit'});await cs[0].take('result');await cs[1].take('result');
 assert.equal((await pool.query('SELECT status FROM legacy_v40_matches WHERE id=$1',[f0.id])).rows[0].status,'finished');
 // Wait for post-match dashboard/social refreshes before new requests.
 await delay(250);
 for(const c of cs)c.inbox.splice(0,c.inbox.length);
 step('real matchmaking, simultaneous rooms, settlement and cleanup');
 for(let i=0;i<4;i++)cs[i].send({type:'queue',mode:'rivals'});
 const rooms=await Promise.all(cs.map(c=>c.take('match')));assert.equal(new Set(rooms.map(x=>x.room.id)).size,2);
 for(const id of new Set(rooms.map(x=>x.room.id))){
   const indexes=rooms.map((m,i)=>m.room.id===id?i:-1).filter(i=>i>=0);
   const a=cs[indexes[0]],b=cs[indexes[1]];
   const s=(await a.take('snapshot')).data;assert.deepEqual((await b.take('snapshot',m=>m.data.seq===s.seq)).data,s);
   a.send({type:'forfeit'});a.send({type:'forfeit'});await a.take('result');await b.take('result');
 }
 assert.equal(Number((await pool.query('SELECT count(*) FROM legacy_v40_participants WHERE active')).rows[0].count),0);
 step('real complete shortened WebSocket match, normal final whistle');
 await delay(250);
 for(const c of cs)c.inbox.splice(0,c.inbox.length);
 cs[0].send({type:'invite',target:accounts[1].id});const nextInvite=(await cs[1].take('social',m=>m.invites.length>0)).invites[0];await cs[0].take('social',m=>m.invites.length>0);
 cs[1].send({type:'inviteResponse',id:nextInvite.id,action:'accept'});
 const full=await Promise.all([cs[0].take('match'),cs[1].take('match')]);
 const fullId=full[0].room.id;assert.equal(fullId,full[1].room.id);
 const until=Date.now()+25000;let lastAction=0,sawHalf=false,sawRunning=false;
 while(Date.now()<until&&!cs[0].inbox.some(m=>m.type==='result')){
   const last=cs[0].inbox.filter(m=>m.type==='snapshot').at(-1)?.data;
   if(last){if(last.onHalf){assert(last.halfStatus&&last.halfStatus.remainingMs<=30000);for(const client of cs.slice(0,2))client.send({type:'half-ready'});}if(last.half===2)sawHalf=true;if(last.time>0)sawRunning=true;if(last.restart&&Date.now()-lastAction>350){const side=last.restart.team,client=cs[full[0].room.side===side?0:1];client.send({type:'action',action:last.restart.type==='penalty'?'shoot':'pass',power:.6});lastAction=Date.now();}}
   await delay(80);
 }
 const finalA=(await cs[0].take('result')).data,finalB=(await cs[1].take('result')).data;assert.deepEqual(finalA,finalB);assert(!finalA.abandon&&sawHalf&&sawRunning);assert.equal((await pool.query('SELECT status FROM legacy_v40_matches WHERE id=$1',[fullId])).rows[0].status,'finished');
 for(const c of cs)c.close();
 step('PostgreSQL progression, checkpoints, claims, Champions qualification, ranks');
 let now=Date.parse('2026-12-05T12:00:00Z');const store=new CompetitiveStore({pool,tx,config:cfg,clock:()=>now});
 // The live-clock WebSocket phase may already have written the simulated
 // reset week. Reserve two fresh accounts for the independent clock fixture.
 const [a,b]=accounts.slice(4,6).map(x=>x.id);
 assert.equal(Number((await pool.query('SELECT count(*) FROM legacy_v40_weeks WHERE user_id=ANY($1::uuid[])',[[a,b]])).rows[0].count),0,'clock fixture must start without earlier WebSocket progress');
 // Real SQL transactions on disposable accounts, with controlled authoritative outcomes.
 step('isolated DB: dashboard and duplicate settlement');await store.dashboard(a);await store.dashboard(b);
 let match=await store.begin([a,b],'rivals');
 const duplicate=await Promise.all([store.settle(match.id,[2,0]),store.settle(match.id,[2,0])]);assert.equal(duplicate.filter(x=>x.duplicate).length,1);
 for(let i=0;i<6;i++){match=await store.begin([a,b],'rivals');await store.settle(match.id,[1,0]);}
 let da=await store.dashboard(a);assert(da.week.wins>=7&&da.profile.division<10);
 const before=da.profile;match=await store.begin([a,b],'rivals');await store.settle(match.id,[0,1]);da=await store.dashboard(a);assert(da.profile.stage>=before.checkpoint);
 step('isolated DB: week reset and concurrent reward claim');now=Date.parse('2026-12-10T12:00:00Z');da=await store.dashboard(a);assert.equal(da.week.wins,0,'fresh weekly wins after configured Thursday reset');
 const reward=da.rewards.find(r=>r.kind==='rivals');assert(reward&&reward.tier==='upgrade');
 const revision=Number((await pool.query('SELECT revision FROM legacy_clubs WHERE user_id=$1',[a])).rows[0].revision);
 const coinsBefore=(await pool.query('SELECT state FROM legacy_clubs WHERE user_id=$1',[a])).rows[0].state.coins;
 const claims=await Promise.all([store.claim(a,reward.kind,reward.period,revision),store.claim(a,reward.kind,reward.period,revision)]);assert.equal(claims.filter(x=>x.duplicate).length,1);
 const club=(await pool.query('SELECT revision,state FROM legacy_clubs WHERE user_id=$1',[a])).rows[0];assert.equal(club.state.coins,coinsBefore+reward.coins);assert.deepEqual(club.state.cards,saved.cards);
 // Qualification fixture points are written only in the isolated schema.
 for(const id of [a,b])await pool.query("UPDATE legacy_v40_profiles SET progress=jsonb_set(progress,'{qualification}',to_jsonb($2::integer)) WHERE user_id=$1",[id,cfg.champions.entryPoints]);
 step('isolated DB: Champions play-offs');await store.enter(a);await store.enter(b);
 for(let i=0;i<10;i++){match=await store.begin([a,b],'playoffs');await store.settle(match.id,i<5?[1,0]:[0,1]);}
 da=await store.dashboard(a);assert(R.qualified(da.entry,cfg));assert.equal(da.entry.playoffs.points,25);
 await assert.rejects(()=>store.begin([a,b],'finals'));
 step('isolated DB: Champions finals and persistence');now=Date.parse('2026-12-11T12:00:00Z');
 for(let i=0;i<20;i++){match=await store.begin([a,b],'finals');await store.settle(match.id,i===0?[0,0]:i<18?[1,0]:[0,1],i===0?{shootout:[5,4]}:{});}
 da=await store.dashboard(a);assert.equal(da.entry.finals.points,74);assert.equal(da.rank.name,'II');assert(da.rewards.some(r=>r.kind==='finals'&&r.coins===7000));
 await assert.rejects(()=>store.begin([a,b],'finals'));
 const freshStore=new CompetitiveStore({pool,tx,config:cfg,clock:()=>now});assert.equal((await freshStore.dashboard(a)).entry.finals.points,74);
 assert.equal(Number((await pool.query('SELECT count(*) FROM legacy_v40_participants WHERE active')).rows[0].count),0);
 step('all real PostgreSQL and WebSocket integration checks passed');
}catch(e){console.error('V40 INTEGRATION FAILED at '+stage+': '+String(e.message).replace(/postgres(?:ql)?:\/\/\S+/gi,'[redacted]').slice(0,250));const code=e.cause?.code||e.code;if(typeof code==='string'&&/^[A-Z0-9_]+$/.test(code))console.error('V40 integration error code: '+code);process.exitCode=1;}
finally{
 for(const ws of sockets)try{ws.terminate();}catch{}
 if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(4000)]);if(child.exitCode===null){child.kill('SIGKILL');await Promise.race([once(child,'exit'),delay(1000)]);}}
 await pool?.end();
 if(created){await admin.query('DROP SCHEMA "'+schema+'" CASCADE');console.log('V40 isolated test schema removed');}
 try{await admin.end();}finally{await readiness?.close();clearTimeout(watchdog);}
}
