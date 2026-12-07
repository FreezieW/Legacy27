// Browser acceptance in the existing isolated CI application, never against live user accounts.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {TOTW_RELEASES,totwStatus} from '../server/v461/totw.mjs';
import {freshSeason,viewSeason} from '../server/v46/progress.mjs';
import {start as seasonStart} from '../server/v46/config.mjs';
import {rendererSource,fixtures} from './test-v434-cards.mjs';
export async function testHotfixBrowser({base,seller,buyer,expectedPrice}){
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const errors=[];
 async function pageFor(account,viewport){
  const context=await browser.newContext({viewport});
  const sep=account.cookie.indexOf('=');
  await context.addCookies([{name:account.cookie.slice(0,sep),value:account.cookie.slice(sep+1),url:base}]);
  const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e.message).slice(0,200)));
  await page.goto(base+'/game',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.LegacyV42&&!!window.LegacyV42Host);
  return {page,context};
 }
 const market=page=>page.locator('.v36-bottom-item[data-page="transfers"]').first().click();
 const action=(page,id)=>page.locator('[data-action42="'+id+'"]').first().click();
 async function cards(page,count){
  await page.waitForFunction(n=>document.querySelectorAll('.m42-strip .player-card').length===n,count);
  const data=await page.locator('.m42-strip .player-card').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n),parent=n.closest('.m42-card');return {w:r.width,h:r.height,display:s.display,visibility:s.visibility,opacity:s.opacity,ratio:r.width/r.height,rating:n.querySelector('.card-rating')?.textContent,name:n.querySelector('.card-name')?.textContent,pos:n.querySelector('.card-pos')?.textContent,flag:!!n.querySelector('.card-flag'),portrait:!!n.querySelector('.card-avatar img,.avatar-figure'),stats:n.querySelectorAll('.card-stats span').length,club:parent?.querySelector('.m42-card-meta')?.textContent};}));
  assert.equal(data.length,count);for(const d of data){assert(d.w>=120&&d.h>=160,JSON.stringify(d));assert(d.display!=='none'&&d.visibility==='visible'&&Number(d.opacity)>0);assert(d.ratio>.56&&d.ratio<.60);assert(d.rating&&d.name&&d.pos&&d.flag&&d.portrait&&d.stats===6&&d.club);}
  assert.equal(await page.locator('#legacy-server-bar').count(),0);
 }
 try{
  for(const viewport of [{width:390,height:844},{width:820,height:1180},{width:1440,height:900}]){
   const {page,context}=await pageFor(buyer,viewport);
   // All twelve designs use clones of real catalog data in a disposable browser-only gallery.
   // No test player, rarity or card instance is ever written to PostgreSQL.
   const checks=await page.evaluate(async({source,fixtures,width})=>{
    const host=window.LegacyV42Host,players=host.catalog(),field=players.find(p=>p.rarity==='gold'&&p.pos!=='TW'),keeper=players.find(p=>p.pos==='TW');
    const cardHTML=new Function('escapeHtml',source+'\nreturn cardHTML;')(s=>String(s??'').replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x])));
    const gallery=document.createElement('div');gallery.id='v434-test-gallery';Object.assign(gallery.style,{position:'fixed',inset:'0',overflow:'auto',zIndex:'9999',background:'#102029',display:'flex',flexWrap:'wrap',alignContent:'start',gap:'8px',padding:'8px'});
    document.body.append(gallery);
    const testWidth=width<500?142:width<1000?166:192;
    const clone=(p,row)=>({...p,rarity:row[1],type:row[2],league:row[3]});
    gallery.innerHTML=fixtures.map(row=>cardHTML(clone(field,row))).join('')+cardHTML(clone(keeper,fixtures[6]))+cardHTML({...field,last:'Ein außergewöhnlich langer Spielername'})+host.card('ICON006','normal')+host.card('PROTIJAM','normal')+host.card('PROFERRARI','normal');
    for(const node of gallery.children){node.style.width=testWidth+'px';node.style.flex='0 0 '+testWidth+'px';}
    for(const im of gallery.querySelectorAll('img')){im.loading='eager';await im.decode();}
    const results=Array.from(gallery.children).map(n=>{
     const image=n.querySelector('img'),mosaic=n.querySelector('.card-mosaic'),stats=n.querySelector('.card-stats'),name=n.querySelector('.card-name'),rating=n.querySelector('.card-rating'),avatar=n.querySelector('.card-avatar'),r=n.getBoundingClientRect(),ar=avatar.getBoundingClientRect(),nr=name.getBoundingClientRect(),sr=stats.getBoundingClientRect(),rr=rating.getBoundingClientRect();
     const canvas=document.createElement('canvas');canvas.width=120;canvas.height=120;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,120,120);const pixels=ctx.getImageData(0,0,120,120).data;
     let clear=0,solid=0;for(let i=3;i<pixels.length;i+=4){if(pixels[i]===0)clear++;if(pixels[i]===255)solid++;}
     return {art:n.dataset.cardArt,ratio:r.width/r.height,material:getComputedStyle(mosaic).backgroundImage,alpha:clear,solid,kind:image.dataset.photoKind,imageBackground:getComputedStyle(image).backgroundColor,avatarShadow:getComputedStyle(avatar).filter,animation:getComputedStyle(n,'::after').animationName,values:[...stats.querySelectorAll('span')].map(e=>[e.querySelector('i').textContent,e.querySelector('b').textContent]),name:name.textContent,fit:name.scrollHeight<=name.clientHeight+1,overlap:ar.left<rr.right-1||ar.bottom>nr.top+1||nr.bottom>sr.top+1};
    });
    const assetChecks=await Promise.all(fixtures.map(async row=>{const r=await fetch('/v434/'+row[0]+'.svg');const t=await r.text();return r.ok&&r.headers.get('content-type').includes('svg')&&t.includes('<clipPath')&&t.includes('id="grain"');}));
    const start=performance.now();const list=document.createElement('div');list.style.display='grid';list.style.gridTemplateColumns='repeat(4,120px)';list.innerHTML=players.slice(0,200).map(p=>cardHTML(p,{size:'small'})).join('');gallery.append(list);const elapsed=performance.now()-start;const large=list.querySelectorAll('.player-card').length;
    gallery.remove();return {results,assetChecks,elapsed,large,keeper:keeper.stats,field:field.stats};
   },{source:rendererSource,fixtures,width:viewport.width});
   assert(checks.assetChecks.every(Boolean));assert.equal(checks.results.length,17);
   for(let i=0;i<12;i++){const c=checks.results[i];assert.equal(c.art,fixtures[i][0]);assert(c.material.includes('/v434/'+c.art+'.svg'));for(const [k,v] of c.values)assert.equal(Number(v),checks.field[k]);}
   for(const c of checks.results){assert(c.ratio>.56&&c.ratio<.60,JSON.stringify(c));assert(c.alpha>250&&c.solid>250,JSON.stringify(c));assert.equal(c.imageBackground,'rgba(0, 0, 0, 0)');assert.equal(c.avatarShadow,'none');assert.equal(c.animation,'none');assert(c.fit&&!c.overlap,JSON.stringify(c));assert.equal(c.values.length,6);}
   for(const [k,v] of checks.results[12].values)assert.equal(Number(v),checks.keeper[k]);
   assert.equal(checks.results[14].name,'Henry');assert.equal(checks.results[14].art,'icon');assert.equal(checks.results[15].kind,'exact');assert.equal(checks.results[16].kind,'exact');
   assert.equal(checks.large,200);assert(checks.elapsed<4000,'200-card rendering budget');
   console.log('V43.4 12 templates, GK, Henry, two original photo alpha masks, 200-card render and geometry passed '+viewport.width+'x'+viewport.height);


   const matchMenus=await page.evaluate(async()=>{
    const ui=window.LegacyV465UI,root=document.createElement('div'),overlay=document.createElement('div');root.style.cssText='position:fixed;inset:0;z-index:9999;background:#152237;display:flex;align-items:center;justify-content:center';overlay.id='match-overlay';overlay.style.cssText='position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:100%';root.append(overlay);document.body.append(root);
    const real=window.LegacyV42Host.catalog().find(p=>p.rarity==='gold'),players=Array.from({length:22},(_,i)=>({team:i<11?0:1,index:i%11,info:{...real,last:'Player '+i},homeX:-48+(i%11)*8,homeZ:(i%4-1.5)*15,x:0,z:0}));
    const game={players,score:[2,1],opts:{formation:'4-3-3',minutes:2,zoom:2.05},ended:false,running:false,ball:{},cameraX:0,cameraZ:0,render(){},applyReplayFrame(){replayCalls++;}};
    const data={score:[2,1],possession:[60,40],passes:[21,20],successfulPasses:[18,15],shots:[7,3],fouls:[1,0],saves:[1,4],v465MatchStats:{shotsOnTarget:[4,2],tackles:[3,2],interceptions:[1,2],corners:[2,1],offsides:[0,1]},playerMetrics:players.map(()=>({goals:0,completedPasses:2})),highlights:[{kind:'save',minute:42,scorerName:'Fixture',duration:.04,frames:[{},{},{}]}]};
    let audio=true,action=null,replayCalls=0;const c={game,names:['OWN CLUB','OTHER CLUB'],kind:'halftime',mode:'RIVALS',time:'45:00 +2',data,online:true,halfStatus:{remainingMs:30000,ready:[false,false]},audio:{get:()=>audio,set:v=>audio=v},action:a=>action=a};
    const click=a=>overlay.querySelector('[data-v465-action="'+a+'"]').click();const geometry=()=>{const p=overlay.querySelector('.v465'),r=p.getBoundingClientRect();return {width:r.width,height:r.height,scroll:p.scrollHeight,client:p.clientHeight,overflow:p.scrollWidth-p.clientWidth};};
    try{ui.render(overlay,c);const half=geometry(),count=overlay.querySelectorAll('.v465-pos').length;click('facts');const facts=overlay.textContent.includes('Schüsse aufs Tor')&&overlay.textContent.includes('Abseits');ui.updateReady(overlay,{remainingMs:12000,ready:[true,false]});click('overview');const ready=overlay.querySelector('[data-v465-action="continue"]').disabled&&overlay.textContent.includes('12 s');click('settings');click('audio');click('zoom:1');const settings=!audio&&game.opts.zoom>2.05;click('overview');click('quit');const quit=action==='quit';
     game.ended=true;ui.render(overlay,{...c,kind:'end',online:false,halfStatus:null,rewards:{'Match-Coins':150,'Season-XP':50}});const end=geometry(),result=overlay.textContent.includes('SIEG')&&overlay.textContent.includes('FORTFAHREN');click('rewards');const rewards=overlay.textContent.includes('150')&&overlay.textContent.includes('50');click('overview');click('players');const perf=overlay.querySelectorAll('.v465-rating').length;click('overview');click('highlights');click('clip:0');await new Promise(r=>setTimeout(r,160));const replay=replayCalls>0&&overlay.textContent.includes('SPIELHIGHLIGHTS');return {half,end,count,facts,ready,settings,quit,result,rewards,perf,replay};
    }finally{root.remove();}
   });
   assert.equal(matchMenus.count,11);assert.equal(matchMenus.perf,22);for(const key of ['facts','ready','settings','quit','result','rewards','replay'])assert(matchMenus[key],key+' '+JSON.stringify(matchMenus));
   for(const g of [matchMenus.half,matchMenus.end]){assert(g.width<=viewport.width+1&&g.height<=viewport.height+1);assert(g.overflow<4,JSON.stringify(g));}
   console.log('V46.5 actual shared menu DOM, responsive geometry, readiness, settings, receipt and replay navigation passed '+viewport.width+'x'+viewport.height);

   let requests=0;
   // Shorten the first displayed deadline only; the server's real five-minute cycle is unchanged.
   await page.route(/\/api\/v42\/offline(?:\?|$)/,async route=>{
    const response=await route.fetch(),data=await response.json();requests++;
    if(requests===1)data.nextRotationAt=data.serverNow+1500;
    await route.fulfill({response,json:data});
   });
   await page.waitForFunction(()=>!!window.LegacyV40);
   await page.locator('#v40-connect').waitFor({state:'visible'});
   await page.locator('#v40-connect').click();
   await page.locator('#v433-connect-panel .v40-social-tabs').waitFor();
   assert.equal(await page.locator('#v40-tabs [data-v40-action="tab"]').count(),0);
   assert.equal(await page.locator('.v433-layout').count(),0);assert.equal(await page.locator('.v40-panel').count(),3);assert.equal(await page.locator('#v433-rivals-screen').isVisible(),false);assert.equal(await page.locator('#v433-champions-screen').isVisible(),false);
   await page.locator('.v40-backdrop:not([hidden]) [data-v40-close]').click();
   await page.locator('.v36-home-tabs [data-page="play"]').click();
   const rivalsTile=page.locator('[data-match="v40-rivals"]'),champsTile=page.locator('[data-match="v40-champions"]');
   await rivalsTile.click();
   assert.equal(await page.locator('#v433-connect-screen').isVisible(),false);assert.equal(await page.locator('#v433-champions-screen').isVisible(),false);assert.equal(await page.locator('#v40-connect').isVisible(),false);assert.equal(await page.locator('#v433-connect-panel .v40-content').innerHTML(),'');
   await page.locator('#v433-rivals-panel .v433-layout').waitFor();
   assert.equal(await page.locator('.v433-stage h1').innerText(),'DIVISION 10 PROGRESS');
   assert.equal(await page.locator('.v433-ring b').innerText(),'0/3');
   assert((await page.locator('.v433-reward strong').innerText()).includes('300'));
   assert.equal(await page.locator('.v433-stop').count(),7);
   assert.equal(await page.locator('.v433-current').count(),1);
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('#v433-rivals-panel .v40-countdown')).every(x=>x.textContent!=='—'));
   assert.equal(await page.locator('#v40-tabs [data-v40-action="tab"]').count(),0);
   assert.equal(await page.locator('.v40-social-tabs').count(),0);
   assert(await page.locator('[data-v40-action="queue"][data-mode="rivals"]').isEnabled());
   const geometry=await page.locator('.v433-layout').evaluate(n=>{const l=n.querySelector('.v433-left').getBoundingClientRect(),r=n.querySelector('.v433-stage').getBoundingClientRect();return {left:l.width,right:r.width,stack:r.top>=l.bottom-1};});
   assert(geometry.left>100&&geometry.right>200);
   assert.equal(geometry.stack,viewport.width<=620);
   await page.locator('.v40-backdrop:not([hidden]) [data-v40-close]').click();
   await champsTile.click();
   assert.equal(await page.locator('#v433-connect-screen').isVisible(),false);assert.equal(await page.locator('#v433-rivals-screen').isVisible(),false);assert.equal(await page.locator('#v433-rivals-panel .v40-content').innerHTML(),'');
   await page.locator('#v433-champions-panel .v433-layout').waitFor();
   assert.equal(await page.locator('.v433-stage h1').innerText(),'CHAMPIONS QUALIFICATION');
   assert.equal(await page.locator('[data-v40-action="enter"]').isEnabled(),false);
   assert((await page.locator('.v433-champ-score').innerText()).includes('1.250'));
   assert.equal(await page.locator('.v433-stop').count(),2);
   assert.equal(await page.locator('.v40-social-tabs').count(),0);
   await page.locator('.v40-backdrop:not([hidden]) [data-v40-close]').click();
   await page.locator('[data-page="home"]').first().click();
   await page.locator('.v36-home-tabs [data-page="club"]').click();await page.waitForFunction(()=>!!window.LegacyCustomization);assert.equal(await page.locator('.c436-pitch .player-card').count(),11);assert.equal(await page.locator('[data-c436-tile]').count(),5);
   async function clubTile(id){const b=page.locator('[data-c436-tile="'+id+'"]');await b.click();if(await b.count())await b.click();}
   await clubTile('squad');await page.locator('.builder-screen').waitFor();await page.locator('.builder-controls [data-page="club"]').click();
   await clubTile('stadium');await page.locator('[data-c436-setkit="midnight"]').waitFor();await page.locator('[data-c436-tab="ultras"]').click();await page.locator('[data-c436-ultra="banner"]').waitFor();assert.equal(await page.locator('[data-c436-event]').count(),16);assert((await page.locator('.c436-ultra-notice').innerText()).includes('V44.0'));
   await page.locator('[data-c436-tab="celebrations"]').click();assert.equal(await page.locator('[data-c436-celebration]').count(),3);await page.locator('[data-c436-tab="kits"]').click();assert.equal(await page.locator('[data-c436-setkit]').count(),8);await page.locator('.c436-surface header [data-page="club"]').click();
   await clubTile('playerstats');await page.locator('.c436-stat-row').first().waitFor();await page.locator('[data-c436-sort="goals"]').click();await page.locator('.c436-surface header [data-page="club"]').click();
   await clubTile('settings');await page.locator('[data-account-logout]').waitFor();await page.locator('#legacy-home-back').click();await page.locator('.v36-home-tabs [data-page="club"]').click();
   await clubTile('leaderboards');await page.locator('.lb-own .lb-self').waitFor();
   for(const category of ['rivals','champions','value','squad','profit','wins','goals']){await page.locator('[data-lb-category="'+category+'"]').click();await page.locator('.lb-own .lb-self').waitFor();assert(await page.locator('.lb-list .lb-row').count()>=1);}
   await page.locator('[data-lb-scope="friends"]').click();await page.locator('.lb-own .lb-self').waitFor();assert.equal(await page.locator('.lb-list .lb-row').count(),1);
   await page.locator('[data-lb-period="week"]').click();await page.locator('.lb-own .lb-self').waitFor();
   await page.locator('.lb-back').click();await page.locator('#legacy-home-back').click();
   console.log('V43.6 club hub, actual cards, all five submenus, kits, celebration and ultras UI passed '+viewport.width+'x'+viewport.height);
   {
    await page.locator('.v36-home-tabs [data-page="play"]').click();
    await page.evaluate(()=>{const orig=window.LegacyMatch.prototype.renderPlayer;window.LegacyMatch.prototype.renderPlayer=function(...args){if(this.players&&this.opts?.visualKits){window.__fixtureVisual={ids:this.opts.visualKits.map(x=>x.name),celebrations:this.opts.visualCelebrations,time:this.seconds};window.__fixtureOffsideGame=this;}return orig.apply(this,args);};});
    await page.locator('[data-match="training"]').first().click();await page.locator('#c436-kit-selection').waitFor();assert.equal(await page.locator('[data-c436-model]').count(),2);await page.locator('[data-c436-choose="ivory"]').click();await page.locator('#c436-kit-selection').waitFor({state:'detached',timeout:12000});
    await page.waitForFunction(()=>window.__fixtureVisual?.time>0,{},{timeout:20000});assert.equal(await page.evaluate(()=>window.__fixtureVisual.ids[0]),'Ivory Classic');
    const decision=await page.evaluate(()=>{
     const g=window.__fixtureOffsideGame;g.paused=true;g.restart=null;g.goalFlow=null;g.active=9;
     for(const p of g.players){p.x=p.team===0?-20:20;p.z=(p.index-5)*4+12;p.vx=p.vz=0;}
     Object.assign(g.players[9],{x:10,z:0});Object.assign(g.players[8],{x:32,z:0});Object.assign(g.players[11],{x:55,z:0});Object.assign(g.players[12],{x:30,z:14});
     Object.assign(g.ball,{owner:9,from:9,x:10,z:0,y:.23,lock:0,vx:0,vz:0,vy:0});g.lastTouchTeam=0;g.lastTouchPlayer=9;
     const pick=g.pickPassTarget;g.pickPassTarget=()=>g.players[8];g.kickPass(false,.6,'');g.pickPassTarget=pick;
     g.players[8].x=34;Object.assign(g.ball,{owner:null,x:33.4,z:0,y:.23,lock:0});g.moveBall(1/60);
     const draw=g.r.draw,lines=[];g.r.draw=function(mesh,x,y,z,sx,sy,sz,...args){if(mesh==='cube'&&Math.abs(sx-.13)<.001&&(Math.abs(y-.065)<.001||Math.abs(y-.075)<.001))lines.push(x);return draw.call(this,mesh,x,y,z,sx,sy,sz,...args);};
     g.render();g.r.draw=draw;return {line:g.v438Replay?.lineX,attacker:g.v438Replay?.attackerX,spot:g.restart?.x,lines:[...new Set(lines)],score:[...g.score]};
    });
    assert.equal(decision.line,30);assert.equal(decision.attacker,32);assert.equal(decision.spot,34);assert.deepEqual(decision.lines,[30,32]);assert.deepEqual(decision.score,[0,0]);
    await page.locator('#v438-offside').waitFor({state:'visible'});assert((await page.locator('#v438-offside').textContent()).includes('ABSEITS'));
    const afterDecision=await page.evaluate(()=>{const g=window.__fixtureOffsideGame;for(let i=0;i<150;i++)g.tick(1/60);g.render();return {indirect:g.restart?.indirect,replay:g.v438Replay,spot:g.restart?.x};});
    assert.deepEqual(afterDecision,{indirect:true,replay:null,spot:34});await page.locator('#v438-offside').waitFor({state:'hidden'});assert((await page.locator('#setpiece-hint').textContent()).includes('INDIREKTER FREISTOSS'));
    console.log('V43.8 Chromium actual training engine: frozen 3D kick positions, both drawn lines, ABSEITS overlay and indirect restart passed');
    const cinematic=await page.evaluate(()=>{
     const g=window.__fixtureOffsideGame;g.half=2;g.seconds=g.halfSeconds*2+g.halfSeconds/45;g.v439Clock=null;g.v439ClockPacket();g.v439Clock.lost=4*g.halfSeconds/45;g.v439Clock.added=4;g.v439Clock.announced=true;
     g.restart=null;g.goalFlow=null;g.v438Replay=null;g.v438Phase=null;g.active=9;g.lastTouchTeam=0;g.lastTouchPlayer=9;
     for(const p of g.players){p.x=p.team===0?-20:40;p.z=(p.index-5)*4+12;p.vx=p.vz=0;}
     Object.assign(g.players[9],{x:28,z:2,face:Math.PI/2});Object.assign(g.players[11],{x:57,z:0});
     Object.assign(g.ball,{owner:9,from:9,x:28,z:2,y:.23,lock:0,vx:0,vz:0,vy:0,shotPhysics:null,v41Flight:null,v41Loose:null});
     g.releaseShot(9,.65,'lowDriven');g.updateHUD();g.render();
     const first=g.ball.x;g.ball.x+=1;const authoritative=g.ball.x;g.render();if(g.ball.x!==authoritative||!(g.v439Visual.frame.ball.x>first&&g.v439Visual.frame.ball.x<authoritative))throw Error('visual interpolation changed authoritative state');

     const normal={x:30,y:28,z:26},target={x:28,y:.25,z:2};let view;for(let i=0;i<60;i++)view=g.v439View(normal,target);
     return {rate:g.v439Rate(),kind:g.v439Drama?.variant,label:g.v439TimeLabel(),camera:view.cam,normal};
    });
    assert.equal(cinematic.rate,.3);assert.equal(cinematic.kind,'lowDriven');assert(cinematic.label.startsWith('90:00 +4'));assert.notDeepEqual(cinematic.camera,cinematic.normal);
    await page.locator('#v439-drama.active').waitFor({state:'visible'});assert((await page.locator('#match-time').textContent()).includes('90:00 +4'));
    const afterDrama=await page.evaluate(()=>{const g=window.__fixtureOffsideGame;Object.assign(g.ball,{x:61,z:0,y:.3,owner:null});g.checkGoalAndOut();g.render();const cam={x:30,y:28,z:26},target={x:28,y:.25,z:2};let view;for(let i=0;i<300;i++)view=g.v439View(cam,target);return {rate:g.v439Rate(),score:g.score,view,cam,target};});
    assert.equal(afterDrama.rate,1);assert.deepEqual(afterDrama.score,[1,0]);assert.deepEqual(afterDrama.view,{cam:afterDrama.cam,target:afterDrama.target});
    await page.locator('#v439-drama.active').waitFor({state:'detached'});console.log('V43.9 Chromium live 3D render, added-time HUD, vignette, camera transition and final goal passed');
    const limbs=await page.evaluate(()=>{
     const g=window.__fixtureOffsideGame;const f=g.goalFlow;if(f?.phase!=='limbs')throw Error('late confirmed winner did not trigger');
     const time=g.seconds,positions=JSON.stringify(g.players.map(p=>[p.x,p.z])),ball=JSON.stringify(g.ball);f.elapsed=8.2;window.__legacyV440Volume=()=>true;g.render();
     const smoke=document.querySelector('#v440-stadium-overlay .v464-smoke');if(!smoke||smoke.hidden||!g.v464SmokeParticles.length)throw Error('Missing soft smoke canvas');
     const audio={supported:!!(window.AudioContext||window.webkitAudioContext),initialized:!!g.v440Audio,level:g.v440AudioState?.level??0,damped:g.v440AudioState?.damped??false};const stats={...g.v440Stats},title=document.querySelector('#v440-stadium-overlay .v440-title').textContent,score=[...g.score];
     if(JSON.stringify(g.players.map(p=>[p.x,p.z]))!==positions||JSON.stringify(g.ball)!==ball)throw Error('visual actors changed game state');
     for(let i=0;i<108;i++)g.tick(1/60);g.render();if(g.v464SmokeParticles.length||!smoke.hidden)throw Error('Smoke not cleared after limbs');
     const bannerChecks=[];for(const x of [-50,0,50])for(const z of [-20,20]){g.cameraX=x;g.cameraZ=z;g.render();bannerChecks.push([...document.querySelectorAll('.v440-banner')].every(b=>b.hidden)&&g.v440BannerPoints.length===0);}
     if(!bannerChecks.every(Boolean))throw Error('Live gameplay banner overlay not hidden');
     return {stats,title,score,audio,phase:g.goalFlow?.phase??null,time:g.seconds,expectedTime:time,remaining:g.v440Stats.fans};
    });
    assert(limbs.stats.fans>0&&limbs.stats.drawCalls<850&&limbs.stats.people>limbs.stats.fans&&limbs.stats.particles<=160);if(limbs.audio.supported){assert(limbs.audio.initialized&&limbs.audio.level>0&&!limbs.audio.damped);}assert(limbs.stats.flags>0&&limbs.stats.pyro>0&&limbs.stats.smoke>0);assert(limbs.title.includes('ABSOLUTE LIMBS'));assert.deepEqual(limbs.score,[1,0]);assert.equal(limbs.phase,null);assert.equal(limbs.time,limbs.expectedTime);assert.equal(limbs.remaining,0);console.log('V46.4 Chromium human crowd, soft smoke, banner-free live camera positions, untouched ceremony and cleanup '+viewport.width+'x'+viewport.height);


    page.once('dialog',d=>d.accept());await page.locator('#match-home-v37').click();await page.locator('.v36-home-tabs').waitFor();console.log('V43.6 real Chromium training match auto-start and selected rendered kit passed');
   }
   console.log('V43.5 all seven leaderboard views, own rank, friends and period selection passed '+viewport.width+'x'+viewport.height);
   console.log('V43.3 competitive menus viewport passed '+viewport.width+'x'+viewport.height);
   await market(page);await action(page,'offline-home');await cards(page,20);
   assert.equal(await page.locator('[data-filter42]').count(),0);assert.equal(await page.locator('[data-action42="refresh"]').count(),0);
   assert.equal(await page.locator('[data-rotation42]').count(),1);assert.equal(await page.locator('[data-action42="offline-buy"]').count(),1);
   await page.waitForFunction(()=>document.querySelector('[data-rotation42]')?.textContent!=='00:00'&&document.querySelector('[data-rotation42]')?.textContent!=='00:01'&&document.querySelector('[data-rotation42]')?.textContent!=='00:02',null,{timeout:12000});
   assert(requests>=2,'automatic boundary refresh');
   await action(page,'select:1');assert.equal(await page.locator('[data-action42="select:1"]').getAttribute('aria-selected'),'true');
   await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.LegacyV42);
   await market(page);await action(page,'offline-home');await cards(page,20);
   await action(page,'home');await action(page,'online-home');await action(page,'filters');assert.equal(await page.locator('[data-filter42]').count(),13);await action(page,'search');await cards(page,1);
   assert((await page.locator('.m42-info').innerText()).includes(Number(expectedPrice).toLocaleString('de-DE')));
   await action(page,'filters');await action(page,'online-home');await action(page,'candidates');await page.getByRole('heading',{name:'KANDIDATENLISTE',exact:true}).waitFor();await cards(page,1);
   await action(page,'online-home');await action(page,'home');await page.getByRole('heading',{name:'TRANSFERMARKT',exact:true}).waitFor();await action(page,'back');
   await page.locator('.v36-totw[data-page="news"]').click();await page.locator('[data-news-open="V45.1"]').first().waitFor();
   if(viewport.width===1440){
    const cards451=await page.evaluate(async()=>{const h=window.LegacyV42Host,players=h.catalog().filter(p=>p.id.startsWith('V451')),gallery=document.createElement('div');Object.assign(gallery.style,{position:'fixed',inset:'0',overflow:'auto',zIndex:'9999',background:'#102029',display:'flex',flexWrap:'wrap'});document.body.append(gallery);
     gallery.innerHTML=players.map(p=>h.card(p.id,'small')).join('');const rows=[];
     for(const [i,node] of [...gallery.children].entries()){const img=node.querySelector('img');img.loading='eager';await img.decode();const canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,100,100);const px=ctx.getImageData(0,0,100,100).data;let transparent=0,solid=0;for(let j=3;j<px.length;j+=4){if(px[j]===0)transparent++;if(px[j]===255)solid++;}rows.push({id:players[i].id,art:node.dataset.cardArt,expected:players[i].rarity,transparent,solid,kind:img.dataset.photoKind});}
     gallery.remove();return rows;});
    assert.equal(cards451.length,41);assert(cards451.every(x=>x.art===x.expected&&x.kind==='pixel'&&x.transparent>0&&x.solid>0));console.log('V45.1 all 41 actual catalog portraits decoded with transparent pixels and existing Icon/Hero art in Chromium');
   }await page.locator('[data-news-open="V45"]').first().waitFor();await page.locator('[data-news-open="V44.0"]').first().waitFor();await page.locator('[data-news-open="V43.9"]').first().waitFor();await page.locator('[data-news-open="V43.8"]').first().waitFor();await page.locator('[data-news-open="V43.7"]').first().waitFor();await page.locator('[data-news-open="V43.6"]').first().waitFor();await page.locator('[data-news-open="V43.5"]').first().waitFor();await page.locator('[data-news-open="V43.4"]').first().waitFor();await page.locator('[data-news-open="V43.3.1"]').first().waitFor();await page.locator('[data-news-open="V43.3"]').first().waitFor();await page.locator('[data-news-open="V43.2"]').first().waitFor();await page.locator('[data-news-open="V43.1"]').first().waitFor();await page.locator('[data-news-open="V42"]').first().waitFor();
   await page.locator('[data-news-open="V43.1"]').first().click();assert((await page.locator('.v37-news-article').innerText()).includes('TRANSFER MARKET & UI HOTFIX'));
   await page.locator('.v37-news-body [data-page="home"]').click();await page.locator('.v36-bottom-item[data-page="shop"]').first().click();await page.locator('[data-shop-tab="store"]').click();await page.waitForFunction(()=>window.__v45Odds?.packs?.length===6);assert.equal(await page.locator('[data-pack-buy]').count(),6);assert.equal(await page.locator('[data-pack-buy="legends"]').count(),0);const goldActive=await page.evaluate(()=>window.__v45Odds.packs.find(p=>p.id==='gold').available);if(!goldActive){assert(await page.locator('[data-pack-buy="gold"]').isDisabled());assert(await page.locator('[data-pack-buy="premium"]').isDisabled());}await page.locator('[data-v45-odds="gold"]').click();await page.locator('#modal-root h2').waitFor();assert.equal((await page.locator('#modal-root').innerText()).includes('KAUF GESPERRT'),!goldActive);assert((await page.locator('#modal-root').innerText()).includes('TOTW'));await page.locator('#modal-root [data-close="yes"]').last().click();if(viewport.width===1440){await page.locator('[data-pack-buy="bronze"]').click();await page.locator('#pack-cinema').waitFor();await page.locator('#pack-cinema').waitFor({state:'detached',timeout:20000});assert.equal(await page.locator('.pack-reveal').count(),3);assert((await page.locator('.pack-reveal').first().innerText()).includes('Schnellverkauf'));await page.locator('#modal-root [data-close="yes"]').last().click();}await page.locator('#legacy-home-back').click();await page.locator('.v36-home-foot [data-page="settings"]').click();await page.locator('[data-account-logout]').waitFor();
   await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/save')&&r.status()===200,{timeout:15000}),page.locator('[data-setting="volume"]').selectOption('false')]);
   await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.LegacyV42);await page.locator('.v36-home-foot [data-page="settings"]').click();assert.equal(await page.locator('[data-setting="volume"]').inputValue(),'false');
   if(viewport.width===1440){await page.locator('[data-account-logout]').click();await page.waitForURL(base+'/');const login=page.locator('form[action="/login"]');await login.locator('[name="name"]').fill(buyer.name);await login.locator('[name="password"]').fill(buyer.password);await login.locator('button').click();await page.waitForURL(base+'/game');await page.waitForFunction(()=>!!window.LegacyV42);const cookies=await context.cookies(base),session=cookies.find(c=>c.name===buyer.cookie.split('=')[0]);assert(session);buyer.cookie=session.name+'='+session.value;await page.locator('.v36-home-foot [data-page="settings"]').click();assert.equal(await page.locator('[data-setting="volume"]').inputValue(),'false');}
   await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/save')&&r.status()===200,{timeout:15000}),page.locator('[data-setting="volume"]').selectOption('true')]);
   await context.close();
   // Only the browser response clock is overridden; no live clocks, accounts or packs are modified.
   const preview=await pageFor(buyer,viewport),event=TOTW_RELEASES[0],release=Date.parse(event.releaseAt);
   await preview.page.route('**/api/v42/pack-odds*',async route=>{const response=await route.fetch();const json=await response.json();await route.fulfill({response,json:{...json,serverNow:release,totw:totwStatus(release)}});});
   await preview.page.locator('.v36-totw[data-page="news"]').click();
   await preview.page.locator('[data-news-open="TOTW-1"]').first().click();
   assert.equal(await preview.page.locator('.v461-player .player-card[data-card-art="totw"]').count(),11);
   assert.deepEqual(await preview.page.locator('.v461-row').evaluateAll(rows=>rows.map(r=>r.querySelectorAll('.v461-player').length)),[3,3,4,1]);
   assert((await preview.page.locator('[data-v461-countdown]').innerText()).includes('T'));
   await preview.page.locator('.v461-player').first().click();
   await preview.page.locator('#modal-root .v461-detail .player-card').waitFor();
   await preview.context.close();console.log('V46.1 isolated TOTW presentation passed '+viewport.width+'x'+viewport.height);
   const season=await pageFor(buyer,viewport),fixture=freshSeason();fixture.xp=5000;
   await season.page.route('**/api/v42/season**',async route=>{await route.fulfill({json:viewSeason(fixture,seasonStart)});});
   await season.page.evaluate(()=>window.__legacyV46.refresh(true));await season.page.locator('.v36-season-chip').click();await season.page.locator('.s46-levels').waitFor();
   assert.equal(await season.page.locator('.s46-level').count(),5);
   await season.page.locator('[data-s46-level="5"]').click();await season.page.locator('.s46-preview [data-card-art="forgotten"]').waitFor();await season.page.locator('[data-s46-model]').waitFor();
   for(let i=0;i<5;i++){await season.page.locator('[data-s46-page="1"]').click();assert.equal(await season.page.locator('.s46-level').count(),5);}
   assert(await season.page.locator('[data-s46-level="30"]').count()===1);
   await season.page.locator('[data-s46-tab="objectives"]').click();await season.page.locator('.s46-task').first().waitFor();
   assert.equal(await season.page.locator('[data-s46-group]').count(),4);
   await season.context.close();console.log('V46 isolated five-level season pass, 3D preview, six pages and objectives passed '+viewport.width+'x'+viewport.height);
   console.log('V43.1 browser viewport passed '+viewport.width+'x'+viewport.height);
  }
  // V46.6.3 presentation-only controlled season payloads; no writes to real season state.
  for(const viewport of [{width:390,height:844},{width:844,height:390},{width:1180,height:820},{width:1440,height:900}]){
   const {page,context}=await pageFor(buyer,viewport);
   const fixture=freshSeason(),now=Date.parse('2026-12-10T20:00:00+01:00');fixture.xp=5200;
   const payload=viewSeason(fixture,now),daily=payload.groups.find(g=>g.id==='daily'),weekly=payload.groups.find(g=>g.id==='weekly');
   daily.tasks[0].count=1;daily.tasks[1].count=daily.tasks[1].target;daily.tasks[1].done=true;daily.tasks[1].claimed=true;
   const milestone=payload.groups.find(g=>g.id==='milestones');milestone.tasks[0].count=milestone.tasks[0].target;milestone.tasks[0].done=true;
   let reads=0,claimCalls=0,clubReads=0;
   await page.route(/\/api\/v42\/season(?:\?|$)/,route=>{reads++;return route.fulfill({json:payload});});
   await page.route(/\/api\/v42\/club(?:\?|$)/,route=>{clubReads++;return route.continue();});
   // Simulate claim response locally; no DB writes here. Real claims tested in test-v46-integration.
   await page.evaluate(()=>window.__legacyV46.refresh(true));
   await page.waitForFunction(()=>window.__legacyV46.info()?.xp===5200);
   const noOverflow=async()=>{const d=await page.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert(d.scroll<=d.w+2,JSON.stringify(d));};
   await page.locator('.v36-bottom-item[data-page="objectives"]').click();
   await page.locator('.s46-task').first().waitFor();
   assert.deepEqual(await page.locator('[data-s46-tab]').evaluateAll(x=>x.map(n=>n.dataset.s46Tab)),['pass','objectives','milestones','basics']);
   assert.equal(await page.locator('[data-s46-tab="objectives"]').getAttribute('class'),'active');
   assert((await page.locator('.s46-task-list').innerText()).includes('IN BEARBEITUNG'));
   assert((await page.locator('.s46-task-list').innerText()).includes('BELOHNUNG EINGELÖST'));
   assert((await page.locator('.s46-task-list').innerText()).includes('NICHT BEGONNEN'));
   await page.locator('[data-s46-group="'+weekly.key+'"]').click();assert.equal(await page.locator('.s46-task').count(),5);
   const reward=await page.locator('.s46-reward-art .s46-pack').boundingBox();assert(reward.width<=106&&reward.height<=160,JSON.stringify(reward));assert((await page.locator('.s46-objective-reward').innerText()).includes('500 XP'));
   const karius=payload.groups.find(g=>g.title==='Loris Karius');await page.locator('[data-s46-group="'+karius.key+'"]').click();
   const card=await page.locator('.s46-reward-art .player-card').boundingBox();assert(card.width<=133&&card.width/card.height>.55&&card.width/card.height<.61,JSON.stringify(card));
   await noOverflow();
   await page.locator('[data-s46-tab="pass"]').click();await page.locator('.s46-levels').waitFor();
   assert.equal(await page.locator('[data-s46-tab="pass"]').getAttribute('class'),'active');assert.equal(await page.locator('.s46-level').count(),5);
   assert((await page.locator('#v4663-season-title').innerText()).includes('FORGOTTEN BALLERS'));
   const clocks=await page.evaluate(()=>[document.getElementById('lb-season-days').textContent,document.querySelector('.s46-summary [data-s46-clock]').textContent]);assert.equal(clocks[0],clocks[1]);
   await page.locator('[data-s46-tab="milestones"]').click();assert.equal(await page.locator('.s46-task').count(),9);assert.equal(await page.locator('.s46-task [data-s46-claim-task]:enabled').count(),1);
   await page.locator('[data-s46-tab="basics"]').click();assert((await page.locator('.s46').innerText()).includes('500 Match-XP'));
   assert(clubReads===0,'tab switches do not reload club');
   await page.locator('#legacy-home-back').click();await page.locator('.v36-bottom-item[data-page="sbc"]').click();await page.locator('.sbc38-overview').waitFor();assert.equal(await page.locator('[data-s46-tab]').count(),0);assert.equal(await page.locator('[data-s46-sbc]').count(),1);await noOverflow();
   await page.locator('[data-s46-sbc]').first().click();await page.locator('[data-s46-segment]').first().waitFor();await page.locator('[data-s46-sbc-back]').click();await page.locator('.sbc38-overview').waitFor();await page.locator('#legacy-home-back').click();
   await page.locator('.v36-bottom-item[data-page="squad"]').click();assert.equal(await page.locator('[data-squad-slot]').count(),11);assert.equal(await page.locator('.c436-club').count(),0);await page.locator('#legacy-home-back').click();
   await market(page);await action(page,'online-home');assert.equal(await page.locator('.m42-online-tiles .m42-tile').count(),3);assert.equal(await page.locator('.m42-nav').count(),0);
   const fits=await page.locator('.m42-online-tiles .m42-tile strong').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),p=n.closest('button').getBoundingClientRect();return r.left>=p.left&&r.right<=p.right+1&&n.scrollWidth<=n.clientWidth+1;}));assert(fits.every(Boolean));
   await noOverflow();await action(page,'filters');assert.equal(await page.locator('[data-filter42]').count(),13);await action(page,'online-home');await action(page,'transfers');await page.getByRole('heading',{name:'TRANSFERLISTE',exact:true}).waitFor();await action(page,'online-home');await action(page,'candidates');await page.getByRole('heading',{name:'KANDIDATENLISTE',exact:true}).waitFor();await action(page,'online-home');await action(page,'home');await action(page,'back');await page.locator('.v36-home').waitFor();
   console.log('V4663 menu paths, objective states, compact rewards, server countdown, market headings and no page overflow '+viewport.width+'x'+viewport.height+' seasonReads='+reads);
   await context.close();
  }
  // A real committed write with a deliberately lost HTTP response must not be executed twice.
  const recovery=await pageFor(buyer,{width:1280,height:800}),rp=recovery.page;
  // The actual market can succeed even when a separate club refresh fails.
  let clubFailures=0;
  await rp.route(/\/api\/v42\/club(?:\?|$)/,async route=>{if(clubFailures++===0)return route.fulfill({status:503,json:{error:'Serveraktion derzeit nicht verfügbar'}});await route.continue();});
  await market(rp);await action(rp,'offline-home');await cards(rp,20);await rp.waitForTimeout(500);assert.equal(await rp.locator('.m42-message').count(),0);
  await action(rp,'home');await action(rp,'online-home');await action(rp,'filters');await action(rp,'search');await cards(rp,1);
  assert.equal(await rp.locator('.m42-message').count(),0);assert.equal(clubFailures,0,'market reads must not trigger redundant full club refreshes');
  // Explicitly exercise the unavailable club endpoint while the independent market is healthy.
  const failedRefresh=await rp.evaluate(()=>fetch('/api/v42/club').then(r=>r.status));assert.equal(failedRefresh,503);assert.equal(clubFailures,1);assert.equal(await rp.locator('.m42-message').count(),0);await rp.unroute(/\/api\/v42\/club(?:\?|$)/);
  await action(rp,'filters');await action(rp,'online-home');await action(rp,'home');await action(rp,'back');
  const before=await rp.evaluate(()=>fetch('/api/v42/club').then(r=>r.json()));
  const available=await rp.evaluate(()=>fetch('/api/v42/inventory').then(r=>r.json()));const victim=available.cards[0];assert(victim);
  let interrupted=false;
  await rp.route('**/api/v42/quicksell',async route=>{if(interrupted)return route.continue();interrupted=true;const res=await route.fetch();assert.equal(res.status(),200);await route.abort('failed');});
  const result=await rp.evaluate(id=>window.LegacyV42.post('quicksell',{id}),victim.id);assert(interrupted);assert(result);
  const after=await rp.evaluate(()=>fetch('/api/v42/club').then(r=>r.json()));assert.equal(after.state.cards.length,before.state.cards.length-1);assert(after.state.coins>before.state.coins);
  await rp.unroute('**/api/v42/quicksell');
  // Simulate an old V43.1 pending operation whose request never reached the server.
  const old=await rp.evaluate(()=>{const op=crypto.randomUUID();sessionStorage.setItem('legacy27-v42-op:'+window.__legacyV42User,JSON.stringify({route:'economy',params:{action:'sb-setup',args:{}},fingerprint:JSON.stringify(['economy',{action:'sb-setup',args:{}}]),op}));return op;});
  await rp.reload({waitUntil:'domcontentloaded'});await rp.waitForFunction(()=>!!window.LegacyV42);
  await rp.waitForFunction(()=>!sessionStorage.getItem('legacy27-v42-op:'+window.__legacyV42User));
  const setup=await rp.evaluate(()=>window.LegacyV42.economy('sb-setup',{}));assert(setup);
  const state=await rp.evaluate(()=>fetch('/api/v42/club').then(r=>r.json()));const opponent=state.state.squadBattles.opponents[0];assert(opponent);
  const tickets=await rp.evaluate(async club=>[await window.LegacyV42.startMatch('squad',club),await window.LegacyV42.startMatch('friendly',null),await window.LegacyV42.startMatch('friendly',null)],opponent);assert.equal(new Set(tickets.map(t=>t.id)).size,3);
  assert.equal(await rp.evaluate(op=>fetch('/api/v42/reconcile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op})}).then(r=>r.json()).then(x=>x.status),old),'cancelled');
  await recovery.context.close();
  console.log('V43.2 Chromium lost response, stale pending reload, post-sale and repeated match tickets passed');
  const {page,context}=await pageFor(seller,{width:1280,height:800});await market(page);await action(page,'online-home');await action(page,'transfers');await cards(page,1);await context.close();
  assert.deepEqual(errors,[],'browser page errors');
  console.log('V43.1 Chromium browser acceptance passed: card geometry, market navigation, rotation refresh, news, auto-save, reload, logout, candidates and transfer list');
 }finally{await browser.close();}
}
