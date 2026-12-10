// Actual server integration, entirely isolated from public user tables.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import pg from 'pg';
import {compileLegacyEconomy} from '../server/v42/economy.mjs';
import {compileReplayEngine} from '../server/v42/replay.mjs';
import {attachTraceRecorder,resetControls} from '../server/v42/trace.mjs';
import {bindDeployReadiness} from './deploy-readiness.mjs';
const deploy=process.argv.includes('--deploy');
if(deploy&&process.env.V42_ENABLED!=='1'){console.log('V42 app gate not enabled');process.exit(0);}
if((!deploy&&process.env.V42_TEST_ISOLATED!=='1')||!process.env.DATABASE_URL)throw Error('Explicit isolated test mode required');
const schema='legacy_v40_test_'+randomBytes(12).toString('hex'),connectionString=process.env.DATABASE_URL;
const admin=new pg.Pool({connectionString,max:1,connectionTimeoutMillis:5000,query_timeout:10000});
let pool,child,readiness,created=false,base,seasonNow=null,pickNow=null;
const secret=randomBytes(32).toString('hex'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let stage='startup';const timer=setTimeout(()=>{console.error('V42 integration deadline at '+stage);child?.kill('SIGKILL');process.exit(1);},!deploy&&process.env.V475_FULL_MATCHES==='1'?1200000:480000);
const step=s=>{stage=s;console.log('V42 app: '+s);};
async function start(){
 let port=0,dead=false,buffer='';
 child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,NODE_ENV:'test',PORT:'0',V40_ENABLED:'1',V40_PREFLIGHT:'0',V42_ENABLED:'1',V40_TEST_SCHEMA:schema,V46_TEST_NOW:seasonNow===null?'':String(seasonNow),V462_TEST_NOW:pickNow===null?'':String(pickNow),LEGACY_RELEASE_SECRET:secret,LEGACY_RELEASE_CODE:'fixture-only'},stdio:['ignore','pipe','pipe']});
 child.on('exit',()=>dead=true);child.on('error',()=>dead=true);child.stderr.on('data',d=>{console.error('V42 test child stderr: '+(String(d).match(/\b(?:TypeError|SyntaxError|ReferenceError|RangeError|Error|EADDRINUSE|ERR_[A-Z_]+)\b/)?.[0]||'unknown'));});
 child.stdout.on('data',d=>{buffer+=d;let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);try{const e=JSON.parse(line);if(e.event==='server_listening')port=e.port;if(['migration_ready','migration_error','v40_ready','v42_market_ready'].includes(e.event))console.log('V42 child: '+e.event+' '+(e.code||''));}catch{}}});
 // Free Render CPU can need >25s to compile and initialize the isolated app,
 // especially immediately after a replay worker has stopped. Keep all readiness
 // assertions, but separate bounded port and health deadlines on deployment.
 const started=Date.now(),until=started+(deploy?90000:25000);
 while(!port&&Date.now()<until&&!dead)await sleep(50);assert(port&&!dead,'isolated app port (elapsed '+(Date.now()-started)+'ms, exited '+dead+')');
 base='http://127.0.0.1:'+port;
 if(deploy)console.log('V42 isolated app port ready in '+(Date.now()-started)+'ms');
 const healthUntil=deploy?Date.now()+45000:until;
 while(Date.now()<healthUntil&&!dead){try{const r=await fetch(base+'/health',{signal:AbortSignal.timeout(2000)});if(r.ok){const h=await r.json();assert.equal(h.version,'V46.2');assert.equal(h.database,true);return;}}catch(e){if(e.name==='AssertionError')throw e;}await sleep(100);}
 throw Error('V42 app health did not become ready');
}
async function stop(){if(!child)return;const p=child;child=null;if(p.exitCode!==null||p.signalCode!==null)return;p.kill('SIGTERM');await Promise.race([once(p,'exit'),sleep(5000)]);if(p.exitCode===null&&p.signalCode===null){p.kill('SIGKILL');await Promise.race([once(p,'exit'),sleep(1000)]);}}
async function reg(name){
 const password=randomBytes(18).toString('hex');
 const r=await fetch(base+'/register',{method:'POST',headers:{Origin:base},body:new URLSearchParams({name,password}),redirect:'manual'});
 assert.equal(r.status,303);const cookie=r.headers.get('set-cookie').split(';')[0],id=(await pool.query('SELECT id FROM legacy_users WHERE name=$1',[name])).rows[0].id;return {id,cookie,name,password};
}
async function req(a,route,params=null,expected=200){
 const init={headers:{Cookie:a.cookie,Origin:base},signal:AbortSignal.timeout(90000)};
 if(params!==null){init.method='POST';init.headers['Content-Type']='application/json';init.body=JSON.stringify({...params,...(route==='match-start'?{engineVersion:'48.8.1'}:{}),op:params.op||randomUUID()});}
 const res=await fetch(base+'/api/v42/'+route,init),data=await res.json();assert.equal(res.status,expected,route+': '+JSON.stringify(data).slice(0,200));return data;
}
async function save(a,view,state,expected){
 const r=await fetch(base+'/api/save',{method:'PUT',headers:{Cookie:a.cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({revision:view.revision,operationId:randomUUID(),state})});assert.equal(r.status,expected);return r.json();
}
try{
 if(deploy)readiness=await bindDeployReadiness(Number(process.env.PORT||3000),'0.0.0.0');
 if(deploy){step('read-only existing database compatibility');await admin.query('SELECT user_id,state,revision FROM public.legacy_clubs LIMIT 0');const v=(await admin.query("SELECT current_setting('server_version_num') AS version")).rows[0];assert(Number(v.version)>=160000,'PostgreSQL 16 or newer required');console.log('V42 existing database: legacy club columns accessible; PostgreSQL compatible');}
 await admin.query('CREATE SCHEMA "'+schema+'"');created=true;pool=new pg.Pool({connectionString,options:'-c search_path='+schema,max:2,connectionTimeoutMillis:5000,query_timeout:10000});assert.equal((await pool.query('SELECT current_schema() AS name')).rows[0].name,schema);
 step('start real application with additive migrations');await start();
 const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),economy=compileLegacyEconomy(original);
 const a=await reg('LegacyFixture'),b=await reg('BuyerFixture');
 if(!deploy&&process.argv.includes('--upgrade487')){
  await (await import('./test-v487-upgrade.mjs')).testUpgrade487({pool,a,b,req,economy,stop,start});
 }else if(!deploy&&process.argv.includes('--cosmetics')){
  await (await import('./test-v486-app.mjs')).testCosmeticsApp({base,a,b,pool,req,stop,start,getBase:()=>base});
 }else if(!deploy&&process.argv.includes('--spectator')){
  await (await import('./test-v481-app.mjs')).testSpectatorApp({base,reg,req,pool,accounts:[a,b]});
 }else if(!deploy&&process.argv.includes('--netcode-load')){
  await (await import('./test-v475-concurrent.mjs')).testConcurrent({base,reg,req,pool});
 }else if(!deploy&&process.argv.includes('--netcode-receipt')){
  const accounts=[a,b],before=await Promise.all(accounts.map(user=>req(user,'club')));
  const mode=process.env.V475_MODE||'rivals';
  if(mode==='playoffs'){
   const {CompetitiveStore}=await import('../server/v40/store.mjs');
   const config=JSON.parse(readFileSync(new URL('../server/v40/config.json',import.meta.url)));
   const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const value=await fn(c);await c.query('COMMIT');return value;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
   const store=new CompetitiveStore({pool,tx,config});
   for(const user of accounts){
    await store.dashboard(user.id);
    await pool.query("UPDATE legacy_v40_profiles SET progress=jsonb_set(progress,'{qualification}',$2::jsonb) WHERE user_id=$1",[user.id,String(config.champions.entryPoints)]);
    await store.enter(user.id);
   }
  }
  await (await import('./test-v475-browsers.mjs')).runBrowsers(base,accounts,mode);
  const receipts=(await pool.query("SELECT p.user_id AS home_id,m.economy_receipt FROM legacy_v40_matches m JOIN legacy_v40_participants p ON p.match_id=m.id AND p.side=0 WHERE m.status='finished'")).rows;
  const full=process.env.V475_FULL_MATCHES==='1';
  assert.equal(receipts.length,full?2:1);
  for(let i=0;i<2;i++){
   let total=0;
   for(const row of receipts){
    const receipt=row.economy_receipt,side=row.home_id===accounts[i].id?0:1;
    assert(receipt.rewards[side].total>0);
    if(mode!=='friendly')assert.equal(receipt.progress[side].mode,mode);
    assert(receipt.season[side]&&Number.isFinite(receipt.season[side].xp));
    if(mode==='rivals'&&full)assert.equal(receipt.season[side].matchXp,50,'regular match XP without cap');
    total+=receipt.rewards[side].total;
   }
   const after=await req(accounts[i],'club');
   assert.equal(after.state.coins-before[i].state.coins,total,'both completed matches credited exactly once');
  }
  if(full)console.log('V48.8 two regular-duration browser Rivals results and aggregate PostgreSQL rewards verified');
  console.log('V47.5 browser result, both coin deltas and mode-specific receipt verified:',mode);
 }else if(!deploy&&process.argv.includes('--menu-only')){await req(b,'club');const {testMenuPolishBrowser}=await import('./test-v4663-browser.mjs');await testMenuPolishBrowser({base,buyer:b});console.log('V4663 focused isolated browser suite passed');}else{
 const old=economy.prepare(null),star=economy.catalog.players.find(p=>p.ovr>=90&&p.rarity!=='pro');assert(star);
 old.cards.push({id:'old-high-rated',playerId:star.id,type:star.type||'common',tradeable:true,games:7,goals:4,assists:1});old.coins=20000000;
 const buyer=economy.prepare(null);buyer.coins=20000000;
 await pool.query('UPDATE legacy_clubs SET state=$2::jsonb WHERE user_id=$1',[a.id,JSON.stringify(old)]);
 await pool.query('UPDATE legacy_clubs SET state=$2::jsonb WHERE user_id=$1',[b.id,JSON.stringify(buyer)]);
 step('actual delivered V42 HTML and assets');const page=await fetch(base+'/game',{headers:{Cookie:a.cookie}});assert.equal(page.status,200);const pageHtml=await page.text();assert(pageHtml.includes('LEGACY 27 V46.2 — ULTIMATE CLUB'));assert(pageHtml.includes('/v42/host-client.mjs'));for(const name of ['client.mjs','host-client.mjs','client.css','trace.mjs','rules.mjs','config.json'])assert.equal((await fetch(base+'/v42/'+name)).status,200);
 step('legacy migration and metadata save protection');
 let av=await req(a,'club'),bv=await req(b,'club');assert.equal(av.state.cards.length,old.cards.length);assert.deepEqual(av.state.squad,old.squad);assert.equal(av.state.coins,old.coins);assert.equal(av.state.cards.find(c=>c.id==='old-high-rated').goals,4);
 assert.equal(new Set([...av.state.cards,...bv.state.cards].map(c=>c.instanceId)).size,av.state.cards.length+bv.state.cards.length);
 await save(a,av,{...av.state,coins:av.state.coins+999999},409);await save(a,av,{...av.state,cards:[...av.state.cards,{...av.state.cards[0],id:'forged'}]},409);
 await save(a,av,{...av.state,clubName:'Fixture United'},200);av=await req(a,'club');assert.equal(av.state.clubName,'Fixture United');
 step('server pack rules and shared offline market');
 const beforePack=av.state.coins,packOp=randomUUID(),pack=await req(a,'economy',{action:'pack',args:{packId:'bronze'},op:packOp});assert.equal(pack.draw.cards.length,3);assert.deepEqual((await req(a,'economy',{action:'pack',args:{packId:'bronze'},op:packOp})).draw,pack.draw);
 av=await req(a,'club');assert.equal(av.state.coins,beforePack-400);
 const odds=await req(a,'pack-odds');assert.equal(odds.packs.length,6);assert(odds.icon.available&&odds.hero.available);assert(Array.isArray(odds.totw));const active=odds.totw.some(e=>e.status==='active');assert(odds.packs.filter(p=>p.rating).every(p=>p.available===active));
 await req(a,'economy',{action:'pack',args:{packId:'legends'}},409);for(const [id,cost,count] of [['gold',5000,3],['premium',7500,5]]){const before=await req(a,'club');const opened=await req(a,'economy',{action:'pack',args:{packId:id}},active?200:409);const after=await req(a,'club');assert.equal(after.state.coins,before.state.coins-(active?cost:0));if(active){assert.equal(opened.draw.cards.length,count);assert.equal(after.state.cards.length,before.state.cards.length+count);}}
 if(!deploy){
  for(const [id,price,count,rare] of [['premium-bronze',750,5,2],['silver',2500,3,1],['premium-silver',3750,5,2]]){
   const before=await req(a,'club'),op=randomUUID(),args={action:'pack',args:{packId:id},op};const [x,y]=await Promise.all([req(a,'economy',args),req(a,'economy',args)]);assert.deepEqual(x.draw,y.draw);assert.equal(x.draw.cards.length,count);assert(x.draw.cards.filter(c=>c.type==='rare').length>=rare);const after=await req(a,'club');assert.equal(after.state.coins,before.state.coins-price);assert.equal(after.state.cards.length,before.state.cards.length+count);
  }
  const fixture=await reg('V45Concurrency');await pool.query("UPDATE legacy_clubs SET state=$2::jsonb WHERE user_id=$1",[fixture.id,JSON.stringify({...economy.prepare(null),coins:400})]);
  const before=await req(fixture,'club'),p1=req(fixture,'economy',{action:'pack',args:{packId:'bronze'}}).then(x=>x.draw).catch(()=>null),p2=req(fixture,'economy',{action:'pack',args:{packId:'bronze'}}).then(x=>x.draw).catch(()=>null),wins=(await Promise.all([p1,p2])).filter(Boolean);assert.equal(wins.length,1);const after=await req(fixture,'club');assert.equal(after.state.coins,0);assert.equal(after.state.cards.length,before.state.cards.length+3);
  const c=wins[0].cards.find(x=>x.type==='rare');const beforeSell=await req(fixture,'club'),op=randomUUID(),sold=await req(fixture,'quicksell',{id:c.id,op});assert.equal(sold.price,30);assert.equal((await req(fixture,'quicksell',{id:c.id,op})).price,30);await req(fixture,'quicksell',{id:c.id},409);assert.equal((await req(fixture,'club')).state.coins,beforeSell.state.coins+30);
  console.log('V45 real HTTP concurrent pack purchase, insufficient coins, replayed operation, blocked gold/legends and rare quicksell passed');
 }
 av=await req(a,'club');
 const offline=await req(b,'offline');assert.equal(offline.count,20);assert.equal(offline.nextRotationAt,(offline.cycle+1)*300000);const repeated=await req(b,'offline?name=unlikely-no-match&page=9');assert.equal(repeated.count,20);if(repeated.cycle===offline.cycle)assert.deepEqual(repeated.rows,offline.rows);const item=offline.rows[0];await req(b,'offline-buy',{cycle:offline.cycle,playerId:item.playerId});await req(b,'offline-buy',{cycle:offline.cycle,playerId:item.playerId},409);
 step('real HTTP listing, locking, bid and concurrent buy');
 const inv=await req(a,'inventory'),card=inv.cards.find(c=>c.id==='old-high-rated');assert(card);const startPrice=card.priceLimits.min,buyPrice=Math.min(card.priceLimits.max,startPrice+500);
 const listing=await req(a,'list',{cardId:card.id,start:startPrice,buy:buyPrice,hours:1});
 const lockView=await req(a,'club');assert(lockView.locked.includes(card.id));
 await save(a,lockView,{...lockView.state,squad:[card.id,...lockView.state.squad.slice(1)]},409);
 await req(a,'quicksell',{id:card.id},409);
 const found=await req(b,'search?playerId='+encodeURIComponent(star.id));assert.equal(found.count,1);
 await req(b,'bid',{id:listing.id,amount:startPrice});assert.equal((await req(b,'candidates')).rows[0].own_status,'highest');
 if(!deploy&&process.env.V43_BROWSER_TEST==='1'){step('V43.1 real Chromium UI acceptance');const {testHotfixBrowser}=await import('./test-v43-browser.mjs');await testHotfixBrowser({base,seller:a,buyer:b,expectedPrice:buyPrice});}
 const bBefore=await req(b,'club'),sBefore=await req(a,'club');const [p,q]=await Promise.all([req(b,'buy',{id:listing.id}).then(x=>[200,x]).catch(()=>[409]),req(b,'buy',{id:listing.id}).then(x=>[200,x]).catch(()=>[409])]);assert.equal([p,q].filter(x=>x[0]===200).length,1);
 av=await req(a,'club');bv=await req(b,'club');assert.equal(av.state.coins,sBefore.state.coins+Math.floor(buyPrice*.95));assert.equal(bv.state.coins,bBefore.state.coins+startPrice-buyPrice);assert(bv.state.cards.some(c=>c.instanceId===card.instanceId));assert(!av.state.cards.some(c=>c.id===card.id));
 step('V43.2 authenticated operation reconciliation and match tickets after market actions');
 const closedOp=randomUUID(),closed=await req(b,'reconcile',{op:closedOp});assert.equal(closed.status,'cancelled');assert.equal((await req(b,'reconcile',{op:closedOp})).status,'cancelled');await req(b,'match-start',{op:closedOp,mode:'friendly'},409);
 const committedOp=randomUUID(),setup=await req(b,'economy',{op:committedOp,action:'sb-setup'});const committed=await req(b,'reconcile',{op:committedOp});assert.equal(committed.status,'committed');assert.equal((await req(a,'reconcile',{op:committedOp})).status,'cancelled');
 const sbClub=await req(b,'club'),opponent=sbClub.state.squadBattles.opponents[0];assert(opponent);
 const squadTicket=await req(b,'match-start',{mode:'squad',club:opponent});assert.equal(squadTicket.battle.club,opponent);
 const owned= (await req(b,'inventory')).cards.find(x=>x.id!==card.id&&x.tradeable);assert(owned);
 const sellOp=randomUUID();const sold=await req(b,'quicksell',{op:sellOp,id:owned.id});assert.deepEqual((await req(b,'reconcile',{op:sellOp})).receipt,Object.fromEntries(Object.entries(sold).filter(([k])=>k!=='serverNow')));
 const postSell=await req(b,'match-start',{mode:'friendly'});assert(postSell.id);
 const raceOp=randomUUID();const [raceWrite,raceResolution]=await Promise.all([req(b,'match-start',{op:raceOp,mode:'friendly'}).catch(()=>null),req(b,'reconcile',{op:raceOp})]);assert(['committed','cancelled'].includes(raceResolution.status));if(raceWrite)assert.equal(raceResolution.status,'committed');else assert.equal(raceResolution.status,'cancelled');
 console.log('V43.2 atomic committed/cancelled recovery, owner isolation, delayed request rejection, concurrent reconciliation, Squad Battles and post-sale match start passed');
 step('real match ticket and deterministic full match reward');
 const t=await req(b,'match-start',{mode:'friendly'}),make=compileReplayEngine(original,t.engineVersion);
 let g,local;g=make(t.options,t.seed,{onFoul:()=>resetControls(g),onHalf:()=>resetControls(g),onEnd:r=>{resetControls(g);local=r;}});
 g.paused=false;const recorder=attachTraceRecorder(g),chunks=[];let checkpointOffset=0;
 for(let i=0;i<60000&&!g.ended;i++){if(g.onHalf){g.continueHalf();continue;}if(g.restart?.team===0)g.action(g.restart.type==='penalty'?'shoot':'pass',.6);else if(i%100===0)g.action('through',.6,'up');g.stick={x:i%120<60?.6:-.3,z:.15};g.tick(1/60);if(!g.ended&&i%900===899){const ch=recorder.checkpoint(checkpointOffset);if(ch?.events.length){chunks.push(ch);checkpointOffset+=ch.events.length;}}}
 assert(g.ended,'normal full match completed');const trace=recorder.finish();
 await pool.query("UPDATE legacy_v42_match_proofs SET started_at=clock_timestamp()-$2*interval '1 second' WHERE id=$1",[t.id,Math.ceil(trace.ticks/60)+3]);
 let checkpoints=0;for(const ch of chunks){const ack=await req(b,'match-checkpoint',{id:t.id,offset:ch.offset,trace:{ticks:ch.ticks,events:ch.events}});assert(ack.accepted,'checkpoint rejected '+JSON.stringify(ack));checkpoints++;}const prior=await req(b,'club'),finishStarted=performance.now(),receipt=await req(b,'match-finish',{id:t.id,trace,score:[999,0]});console.log('V4661 isolated HTTP final receipt '+JSON.stringify({ms:Math.round(performance.now()-finishStarted),checkpoints,bytes:Buffer.byteLength(JSON.stringify(receipt)),deploy}));assert.deepEqual(receipt.score,local.score);
 const [x,y]=local.score,expected=(x>y?450:x===y?350:250)+Math.min(125,x*25);assert.equal(receipt.coinsAward,expected);assert.equal(receipt.reward.total,expected);assert.equal(receipt.reward.goalBonus,Math.min(125,x*25));assert.equal((await req(b,'club')).state.coins,prior.state.coins+expected);
 const repeat=await req(b,'match-finish',{id:t.id,trace});assert.deepEqual({...repeat,serverNow:0},{...receipt,serverNow:0});assert.equal((await req(b,'club')).state.coins,prior.state.coins+expected);
 step('actual app restart, expiry and persistence');
 const c=(await req(a,'inventory')).cards[0];assert(c);const pending=await req(a,'list',{cardId:c.id,start:c.priceLimits.min,buy:Math.min(c.priceLimits.max,c.priceLimits.min+500),hours:1});
 await stop();await pool.query("UPDATE legacy_v42_auctions SET ends_at=clock_timestamp()-interval '1 second' WHERE id=$1",[pending.id]);await start();
 assert((await req(a,'transfers?category=expired')).rows.some(x=>x.id===pending.id));assert((await req(a,'inventory')).cards.some(x=>x.id===c.id));
 assert((await req(b,'club')).state.cards.some(x=>x.instanceId===card.instanceId));
 if(!deploy){
  step('V45.1 new card ownership and market fixture');
  const seller=await reg('V451Seller'),buyer=await reg('V451Buyer'),special=economy.catalog.players.filter(p=>p.id.startsWith('V451'));
  assert.equal(special.length,41);
  const own=economy.prepare(null),other=economy.prepare(null);own.coins=200000;other.coins=2000000;
  own.cards.push(...special.map(p=>({id:randomUUID(),playerId:p.id,type:p.type,tradeable:true,games:0,goals:0,assists:0})));
  await pool.query('UPDATE legacy_clubs SET state=$2::jsonb WHERE user_id=$1',[seller.id,JSON.stringify(own)]);
  await pool.query('UPDATE legacy_clubs SET state=$2::jsonb WHERE user_id=$1',[buyer.id,JSON.stringify(other)]);
  const before=await req(seller,'club');assert.equal(before.state.cards.filter(c=>c.playerId.startsWith('V451')).length,41);
  const inventory=await req(seller,'inventory');assert.equal(inventory.cards.filter(c=>c.playerId.startsWith('V451')).length,41);
  for(const pid of ['V451I_KLOSE','V451H_SRNA']){
   const p=economy.catalog.byId.get(pid),card=inventory.cards.find(c=>c.playerId===pid),start=card.priceLimits.min,buy=Math.min(card.priceLimits.max,start+500);
   const auction=await req(seller,'list',{cardId:card.id,start,buy,hours:1});
   const query=new URLSearchParams({playerId:pid,type:p.rarity,nation:p.nation,league:p.league,minRating:String(p.ovr),maxRating:String(p.ovr)});
   const offers=await req(buyer,'search?'+query);assert.equal(offers.count,1);
   await req(buyer,'buy',{id:auction.id});const acquired=(await req(buyer,'inventory')).cards.find(c=>c.instanceId===card.instanceId);assert(acquired);
   const beforeCoins=(await req(buyer,'club')).state.coins,sale=await req(buyer,'quicksell',{id:acquired.id});assert(sale.price>0);if(p.rarity==='icon')assert.equal(sale.price,5000);
   assert.equal((await req(buyer,'club')).state.coins,beforeCoins+sale.price);await req(buyer,'quicksell',{id:acquired.id},409);
  }
  await stop();await start();const after=await req(seller,'club');assert.equal(after.state.cards.filter(c=>c.playerId.startsWith('V451')).length,39);assert.deepEqual(after.state.squad,before.state.squad);
  console.log('V45.1 real isolated HTTP/PostgreSQL ownership, Icon/Hero auctions, league/nation/rating filters, quicksell, restart and preserved squad passed');
  const totwSeller=await reg('V461Seller'),totwBuyer=await reg('V461Buyer'),totw=economy.catalog.players.filter(p=>p.totwNumber===1),owned=economy.prepare(null),funded=economy.prepare(null);assert.equal(totw.length,11);funded.coins=20000000;owned.cards.push(...totw.map(p=>({id:randomUUID(),playerId:p.id,type:'totw',tradeable:true,games:0,goals:0,assists:0})));owned.cards.push({id:randomUUID(),playerId:totw[0].id,type:'totw',tradeable:false,games:0,goals:0,assists:0});await pool.query('UPDATE legacy_clubs SET state=$2::jsonb WHERE user_id=$1',[totwSeller.id,JSON.stringify(owned)]);await pool.query('UPDATE legacy_clubs SET state=$2::jsonb WHERE user_id=$1',[totwBuyer.id,JSON.stringify(funded)]);
  const tv=await req(totwSeller,'club'),ti=await req(totwSeller,'inventory');assert.equal(tv.state.cards.filter(c=>c.type==='totw').length,12);const t=totw[0],tc=ti.cards.find(c=>c.playerId===t.id&&c.tradeable),nt=tv.state.cards.find(c=>c.playerId===t.id&&!c.tradeable);assert(tc&&nt);assert(!ti.cards.some(c=>c.id===nt.id));await req(totwSeller,'quicksell',{id:nt.id},409);const ts=tc.priceLimits.min,tb=Math.min(tc.priceLimits.max,ts+500),ta=await req(totwSeller,'list',{cardId:tc.id,start:ts,buy:tb,hours:1});const tq=new URLSearchParams({playerId:t.id,type:'totw',nation:t.nation,league:t.league,club:t.club,minRating:String(t.ovr),maxRating:String(t.ovr)});assert.equal((await req(totwBuyer,'search?'+tq)).count,1);await req(totwBuyer,'buy',{id:ta.id});const ac=(await req(totwBuyer,'inventory')).cards.find(c=>c.instanceId===tc.instanceId);assert(ac);assert.equal((await req(totwBuyer,'quicksell',{id:ac.id})).price,2500);await req(totwBuyer,'quicksell',{id:ac.id},409);await stop();await start();const persist=await req(totwSeller,'club');assert.equal(persist.state.cards.filter(c=>c.type==='totw').length,11);assert.deepEqual(persist.state.squad,tv.state.squad);console.log('V46.1 isolated TOTW ownership, market filters, tradeability, quicksell, restart passed');
 }
 step('V43.5 actual leaderboard data and persistence after restart');
 const third=await reg('PendingFixture');const {testLeaderboards}=await import('./test-v435-integration.mjs');await testLeaderboards({pool,a,b,c:third,base,original,buyPrice,req,save});
 if(!deploy){const {testV45Rewards}=await import('./test-v45-integration.mjs');await testV45Rewards({pool,original,a,b,third,req});}
 step('V43.6 isolated customization and synchronized kit selection');const {testCustomization}=await import('./test-v436-integration.mjs');await testCustomization({base,a,b,pool,req,stop,start,getBase:()=>base});
 if(!deploy){step('V46.5.2 verified lineup matrix and real matchmaking');const {testLineups}=await import('./test-v4652-lineups.mjs');await testLineups({pool,original,req,reg,save,base});}
 if(!deploy){const {testSeason46}=await import('./test-v46-integration.mjs');await testSeason46({pool,req,reg,economy,startAt:async now=>{await stop();seasonNow=now;await start();}});}
 if(!deploy){const {testPicks462}=await import('./test-v462-integration.mjs');await testPicks462({pool,req,reg,getBase:()=>base,startAt:async now=>{await stop();pickNow=now;await start();}});}
 console.log('V42 actual HTTP/PostgreSQL app integration passed: migration, save guard, economy, auctions, verified full match, process restart, expiry');
 }
}finally{
 await stop();await pool?.end();if(created){await admin.query('DROP SCHEMA "'+schema+'" CASCADE');console.log('V42 isolated application test schema removed');}await admin.end();await readiness?.close();clearTimeout(timer);
}
// Successful deployment checks must hand off to the production process even
// if Node's HTTP/WebSocket client libraries retain idle handles. Only reached
// after every assertion and all isolated DB/child/readiness cleanup succeeded.
if(deploy){
 await new Promise(resolve=>process.stdout.write('V42 deploy verification complete; starting production server\n',resolve));
 process.exit(0);
}
