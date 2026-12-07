import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {freshSeason,viewSeason} from '../server/v46/progress.mjs';
export async function testMenuPolishBrowser({base,buyer}){
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});const errors=[];
 async function pageFor(account,viewport){const context=await browser.newContext({viewport});const sep=account.cookie.indexOf('=');await context.addCookies([{name:account.cookie.slice(0,sep),value:account.cookie.slice(sep+1),url:base}]);const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e.message).slice(0,200)));await page.goto(base+'/game',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.LegacyV42&&!!window.LegacyV42Host);return {page,context};}
 const market=page=>page.locator('.v36-bottom-item[data-page="transfers"]').first().click();const action=(page,id)=>page.locator('[data-action42="'+id+'"]').first().click();
 try{
  // V46.6.3 presentation-only controlled season payloads; no writes to real season state.
  for(const viewport of [{width:390,height:844},{width:844,height:390},{width:1180,height:820},{width:1440,height:900}]){
   const {page,context}=await pageFor(buyer,viewport);
   const fixture=freshSeason(),now=Date.parse('2026-12-10T20:00:00+01:00');fixture.xp=5200;
   const payload=viewSeason(fixture,now),daily=payload.groups.find(g=>g.id==='daily'),weekly=payload.groups.find(g=>g.id==='weekly');
   daily.tasks[0].count=1;daily.tasks[1].count=daily.tasks[1].target;daily.tasks[1].done=true;daily.tasks[1].claimed=true;
   const milestone=payload.groups.find(g=>g.id==='milestones');milestone.tasks[0].count=milestone.tasks[0].target;milestone.tasks[0].done=true;
   let reads=0,clubReads=0;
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

 assert.deepEqual(errors,[],'menu page errors');
 }finally{await browser.close();}
}
