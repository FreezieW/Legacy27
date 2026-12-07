import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {chromium} from 'playwright';
import {createReleaseGate,RELEASE_AT} from '../server/release-gate.mjs';
let time=RELEASE_AT-121000;
const code=randomBytes(8).toString('hex'),secret=randomBytes(32).toString('hex');
const gate=createReleaseGate({clock:()=>time,code,secret,secure:false});
const server=http.createServer(async(req,res)=>{if(!await gate.handle(req,res,new URL(req.url,'http://localhost').pathname)){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><h1 id="game">GAME</h1>');}});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try {
 for(const [width,height] of [[390,844],[820,1180],[1440,900],[874,402]]){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:width===820?'reduce':'no-preference'});try{
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Wall clock is deliberately wrong; performance.now and trusted server timestamps remain valid.
 await page.addInitScript(()=>{Date.now=()=>9999999999999;});
 for(const t of [121,120,119,60,11,10,9,1]){
 time=RELEASE_AT-t*1000;
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 const expected=t>120?'normal':t>10?'final':'ten';
 await page.waitForFunction(p=>document.body.dataset.phase===p,expected);
 if(t>120){assert(await page.locator('#clock').isVisible());assert(!(await page.locator('#final-number').isVisible()));}
 else{assert.equal(await page.locator('#final-number').textContent(),String(t));assert(!(await page.locator('#clock').isVisible()));const r=await page.locator('#final-number').boundingBox();assert(Math.abs(r.x+r.width/2-width/2)<2);assert(Math.abs(r.y+r.height/2-height/2)<2);assert(r.x>=-1&&r.x+r.width<=width+1);}
 assert(await page.locator('#access').isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 time=RELEASE_AT-9000;await page.goto(base+'/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.body.dataset.phase==='ten');
 // Simulate an interrupted request, then reconnect after deadline.
 await page.route('**/release/status',route=>route.abort());time=RELEASE_AT;await page.waitForTimeout(2100);assert(!(await page.locator('#game').count()));
 await page.unroute('**/release/status');await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await page.waitForFunction(()=>document.body.dataset.phase==='zero');assert.equal(await page.locator('#final-number').textContent(),'0');
 await page.locator('#finale').waitFor({state:'visible'});await page.waitForFunction(()=>document.getElementById('final-text')?.textContent==='THE LEGACY BEGINS NOW.');
 await page.waitForFunction(()=>document.getElementById('final-text')?.textContent==='LEGACY 27 IS LIVE.');
 await page.locator('#game').waitFor({timeout:8000});await page.reload();assert(await page.locator('#game').isVisible());assert.equal(await page.locator('#final-number').count(),0);
 assert.deepEqual(errors,[]);console.log('V46.3 actual browser phases, exact centering, wrong device time, reconnect, zero finale, navigation and reload passed '+width+'x'+height);
 }finally{await context.close();}
 }
 time=RELEASE_AT-3600000;const page=await browser.newPage();await page.goto(base+'/');await page.locator('#code').fill(code);await page.locator('#access button').click();await page.locator('#game').waitFor();await page.reload();assert(await page.locator('#game').isVisible());await page.close();
 console.log('V46.3 browser code bypass and persistent authenticated gate passed');
}finally{await browser.close();server.closeAllConnections();server.close();await once(server,'close');}
