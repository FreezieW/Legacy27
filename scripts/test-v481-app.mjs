import assert from 'node:assert/strict';
import WebSocket from 'ws';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import {defaults} from '../server/v436/rules.mjs';
export async function testSpectatorApp({base,reg,req,pool,accounts}){
 assert.equal(new URL(base).hostname,'127.0.0.1');
 const [a,b]=accounts,view=await reg('SpectatorFixture'),view2=await reg('SpectatorTwo'),stranger=await reg('SpectatorOther');
 const all=[a,b,view,view2,stranger];for(const u of all)await req(u,'club');
 const cosmeticTest=process.env.V486_COSMETICS==='1';
 const paidKits=['community-midnight','community-neon','community-street'];
 if(cosmeticTest){
  assert(/^legacy_v40_test_[a-f0-9]{24}$/.test((await pool.query('SELECT current_schema() AS name')).rows[0].name));
  await pool.query("UPDATE legacy_clubs SET state=jsonb_set(state,'{coins}',to_jsonb(22500::integer)),revision=revision+1 WHERE user_id=$1",[a.id]);
  for(const id of [...paidKits,'griddy'])assert((await req(a,'economy',{action:'cosmetic486-buy',args:{id}})).owned);
  const config=defaults();config.kits={home:paidKits[0],away:paidKits[1],third:paidKits[2]};config.celebration=3;
  const response=await fetch(base+'/api/v436/customization',{method:'PUT',headers:{Cookie:a.cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({config,revision:0})});assert.equal(response.status,200,await response.clone().text());
 }
 const before=(await req(view,'club')).state;
 const peers=[],errors=[];
 const until=async(predicate,label,ms=35000)=>{const end=Date.now()+ms;while(!await predicate()){if(Date.now()>end)throw Error('Timeout '+label);await delay(60);}};
 function connect(account){
  const ws=new WebSocket(base.replace('http:','ws:')+'/v40/ws',{headers:{Origin:base,Cookie:account.cookie}}),p={account,ws,messages:[],arrivals:[],sizes:[],frames:0,match:null};
  p.send=m=>ws.send(JSON.stringify(m));p.last=type=>p.messages.findLast(m=>m.type===type);peers.push(p);
  ws.on('message',raw=>{const m=JSON.parse(raw);p.messages.push(m);if(p.messages.length>3000)p.messages.shift();
   if(m.type==='hello')p.send({type:'parity',netVersion:1});
   if(m.type==='match'){p.match=m.room;p.send({type:'ready'});}
   if(m.type==='snapshot'&&!m.data.waiting){p.arrivals.push(performance.now());p.sizes.push(raw.length);if(m.data.onHalf&&!p.half){p.half=true;p.send({type:'half-ready'});}if(!m.data.onHalf)p.half=false;
    if(m.data.restart?.team===p.match?.side&&performance.now()-(p.action||0)>500){p.action=performance.now();p.send({type:'action',action:'pass',power:.6});}}
   if(m.type==='spectator-frame')p.frames++;
  });return p;
 }
 let browser;
 try{
  const pa=connect(a),pb=connect(b),pv=connect(view2),px=connect(stranger);
  await until(()=>peers.every(p=>p.last('social')),'authenticated sockets');
  for(const p of [pa,pb])p.send({type:'spectator-preference',allowed:true});
  // Real friendship requests and acceptance; no direct SQL bypass.
  pa.send({type:'friend',target:view.id,action:'request'});
  pa.send({type:'ping'});
  await until(()=>pa.last('social')?.friends.some(f=>f.id===view.id&&f.state==='pending'),'friend request one');
  pa.send({type:'friend',target:view2.id,action:'request'});
  await until(()=>pv.last('social')?.friends.some(f=>f.id===a.id&&f.state==='pending'),'friend request two');
  pv.send({type:'friend',target:a.id,action:'accept'});
  await until(()=>pv.last('social')?.friends.some(f=>f.id===a.id&&f.state==='accepted'),'friend acceptance two');
  browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
  const page=await browser.newPage({viewport:{width:844,height:390}});page.on('pageerror',e=>errors.push(e.message));
  await page.context().addCookies([{name:view.cookie.split('=')[0],value:view.cookie.slice(view.cookie.indexOf('=')+1),url:base}]);
  await page.addInitScript(()=>{const W=window.WebSocket;window.lab={messages:[],sent:[]};window.WebSocket=class extends W{constructor(...a){super(...a);lab.socket=this;this.addEventListener('message',e=>{const m=JSON.parse(e.data);lab.messages.push(m);if(lab.messages.length>1500)lab.messages.shift();});}send(raw){lab.sent.push(JSON.parse(raw));return super.send(raw);}};});
  await page.goto(base+'/game');await page.waitForFunction(()=>window.lab.messages.some(m=>m.type==='social'));
  if(await page.locator('#boot-skip').isVisible())await page.locator('#boot-skip').click();
  await page.locator('#legacy-boot').waitFor({state:'detached'});
  await page.evaluate(id=>lab.socket.send(JSON.stringify({type:'friend',target:id,action:'accept'})),a.id);
  await page.waitForFunction(id=>lab.messages.findLast(m=>m.type==='social')?.friends.some(f=>f.id===id&&f.state==='accepted'),a.id);
  await page.evaluate(()=>{const original=LegacyParity.createReplica;LegacyParity.createReplica=function(...args){const replica=original(...args);lab.replica=replica;lab.scene=args[0];return replica;};});
  pa.send({type:'queue',mode:'rivals'});pb.send({type:'queue',mode:'rivals'});
  await until(()=>pa.last('snapshot')&&!pa.last('snapshot').data.waiting&&pb.last('snapshot')&&!pb.last('snapshot').data.waiting,'active players');
  if(cosmeticTest){const k=pa.last('kit-final')?.kit;assert(k&&paidKits.includes(k.selected[pa.match.side])&&k.celebrations[pa.match.side]===3);assert.deepEqual(pb.last('kit-final')?.kit,k);}
  const metrics=[];
  async function sample(n){for(const p of [pa,pb]){p.arrivals.length=0;p.sizes.length=0;p.send({type:'controls',x:.6,z:.1,keys:0,sprint:true,second:false,charge:0});}
   const rtts=[];for(let i=0;i<5;i++){const stamp=performance.now();pa.send({type:'ping',stamp});await until(()=>pa.last('pong')?.stamp===stamp,'ping',2000);rtts.push(performance.now()-stamp);await delay(600);}
   const gaps=[pa,pb].flatMap(p=>p.arrivals.slice(1).map((t,i)=>t-p.arrivals[i])).sort((x,y)=>x-y),bytes=[...pa.sizes,...pb.sizes];assert(gaps.length>30);
   metrics.push({viewers:n,arrivalP95:gaps[Math.floor(gaps.length*.95)],arrivalP99:gaps[Math.floor(gaps.length*.99)],snapshots:bytes.length,meanPlayerBytes:bytes.reduce((a,b)=>a+b,0)/bytes.length,pingPollUpperMs:Math.max(...rtts)});}
  await sample(0);
  px.send({type:'spectator-join',target:a.id});await until(()=>px.last('error'),'unauthorized viewer');
  assert(!px.last('spectator-start'));
  await page.locator('#v40-connect').click();
  const watch=page.locator('[data-v481-watch][data-target="'+a.id+'"]');await watch.waitFor({state:'visible',timeout:30000});
  await watch.click();await page.waitForFunction(()=>lab.scene&&lab.messages.some(m=>m.type==='spectator-start'));
  if(cosmeticTest){const k=await page.evaluate(()=>lab.messages.find(m=>m.type==='spectator-start').room.kit);assert(paidKits.includes(k.selected[pa.match.side]));assert.equal(k.celebrations[pa.match.side],3);}
  assert(await page.locator('#match-root.v481-spectator').isVisible());assert(!(await page.locator('#joystick').isVisible()));assert.equal(await page.locator('#action-grid .act:visible').count(),0);
  await page.waitForFunction(()=>lab.messages.some(m=>m.type==='spectator-frame'),null,{timeout:30000});
  const beforeActions=await page.evaluate(()=>lab.sent.filter(m=>['action','controls','ready','forfeit','half-ready','skipReplay'].includes(m.type)).length);
  await page.evaluate(()=>{lab.scene.action('shoot',1);lab.scene.continueHalf();lab.replica.poll();lab.scene.pause();});
  assert.equal(await page.evaluate(()=>lab.sent.filter(m=>['action','controls','ready','forfeit','half-ready','skipReplay'].includes(m.type)).length),beforeActions);
  await sample(1);
  pv.send({type:'spectator-join',target:a.id});await until(()=>pv.last('spectator-start')&&pa.last('spectator-count')?.count===2,'second viewer');await until(()=>pv.frames>0,'delayed second viewer');
  await sample(2);
  // A forged participant message cannot forfeit, finish, or move another match.
  for(const type of ['forfeit','action','controls','ready','half-ready'])pv.send({type,matchId:pa.match.id,action:'shoot',power:1});
  await delay(350);assert(!pa.last('result'));
  await page.locator('#match-home-v37').click();await page.locator('#v433-connect-screen').waitFor({state:'visible'});await until(()=>pa.last('spectator-count')?.count===1,'viewer leave');
  await watch.click();await page.waitForFunction(()=>document.querySelector('#match-root.v481-spectator')&&!document.querySelector('#match-root').classList.contains('hidden'));
  await until(()=>pa.last('spectator-count')?.count===2,'rejoin');
  pa.send({type:'forfeit'});await until(()=>pa.last('result')&&pb.last('result'),'actual participants settled');
  await page.waitForFunction(()=>lab.messages.some(m=>m.type==='spectator-end'),null,{timeout:35000});
  await page.locator('#match-overlay').getByText('ZURÜCK ZU LEGACY CONNECT').click();
  const after=(await req(view,'club')).state;
  for(const key of ['coins','xp','matches','wins','draws','losses','goals'])assert.equal(after[key],before[key],key+' changed for spectator');
  assert.equal(Number((await pool.query('SELECT count(*) FROM legacy_v40_participants WHERE user_id=$1',[view.id])).rows[0].count),0);
  // Real offline source: start Squad Battles through its existing UI, then
  // request the stream from a connected confirmed friend. No synthetic engine.
  const host=await browser.newPage({viewport:{width:844,height:390}});host.on('pageerror',e=>errors.push(e.message));
  await host.context().addCookies([{name:a.cookie.split('=')[0],value:a.cookie.slice(a.cookie.indexOf('=')+1),url:base}]);
  await host.addInitScript(()=>{const W=window.WebSocket;window.lab={messages:[],sent:[]};window.WebSocket=class extends W{constructor(...a){super(...a);lab.socket=this;this.addEventListener('message',e=>lab.messages.push(JSON.parse(e.data)));}send(raw){lab.sent.push(JSON.parse(raw));return super.send(raw);}};});
  await host.goto(base+'/game');await host.waitForFunction(()=>window.lab.messages.some(m=>m.type==='social'));
  if(await host.locator('#boot-skip').isVisible())await host.locator('#boot-skip').click();
  await host.locator('#legacy-boot').waitFor({state:'detached'});
  await host.locator('[data-page="settings"]:visible').first().click();
  await host.locator('#v481-privacy-setting').waitFor({state:'visible'});
  await host.locator('#v481-privacy-setting input').check();
  await host.waitForFunction(()=>lab.messages.some(m=>m.type==='spectator-preference'&&m.allowed===true));
  await host.evaluate(()=>window.LegacyV42Host.back());
  await host.locator('[data-page="play"]:visible').first().click();
  await host.locator('[data-page="squadBattles"]:visible').first().click();
  await host.locator('[data-sb-play]:visible').first().click();
  await host.waitForFunction(()=>window.LegacyV40Local?.spectatorSource()?.mode==='squad',null,{timeout:35000});
  await until(()=>pv.last('presence')?.friends.some(f=>f.id===a.id&&f.live?.watchable&&f.live.mode==='squad'),'offline presence');
  assert.equal(await host.evaluate(()=>lab.sent.filter(m=>m.type==='spectator-state').length),0);
  pv.messages.length=0;pv.frames=0;pv.send({type:'spectator-join',target:a.id});
  await until(()=>pv.last('spectator-start')?.room.mode==='squad','actual Squad Battles metadata');
  if(cosmeticTest){const k=pv.last('spectator-start').room.kit;assert(k&&paidKits.includes(k.selected[0]));assert.equal(k.celebrations[0],3);console.log('V48.6 purchased cosmetic kit and celebration IDs verified in real online and offline spectator streams');}
  await until(()=>pv.frames>0,'actual Squad Battles frames');
  const bytes=pv.messages.filter(m=>m.type==='spectator-frame').map(m=>Buffer.byteLength(JSON.stringify(m)));
  assert(bytes.length>0&&bytes.every(x=>x<24000));
  pv.send({type:'spectator-leave'});await host.waitForFunction(()=>lab.messages.some(m=>m.type==='spectator-demand'&&m.active===false));
  const sent=await host.evaluate(()=>lab.sent.filter(m=>m.type==='spectator-state').length);await delay(400);
  assert.equal(await host.evaluate(()=>lab.sent.filter(m=>m.type==='spectator-state').length),sent);
  console.log('V48.1 actual offline Squad Battles source, privacy settings and demand-stop passed, first frame bytes '+bytes[0]);
  assert.deepEqual(errors,[]);
  console.log('V48.1 authenticated spectator browser '+JSON.stringify(metrics));
 }finally{if(browser)await browser.close();for(const p of peers)p.ws.terminate();}
}
