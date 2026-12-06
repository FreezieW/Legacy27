import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {createReleaseGate,RELEASE_AT} from '../server/release-gate.mjs';
assert.equal(new Date(RELEASE_AT).toISOString(),'2026-12-07T08:35:00.000Z');
let time=RELEASE_AT-86400000;
const code=randomBytes(8).toString('hex'),secret=randomBytes(32).toString('hex');
let gate=createReleaseGate({clock:()=>time,code,secret,secure:false});
const server=http.createServer(async(req,res)=>{if(!await gate.handle(req,res,new URL(req.url,'http://localhost').pathname)){res.writeHead(200);res.end('GAME');}});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
const get=(p,headers={})=>fetch(base+p,{headers,redirect:'manual'});
const post=(value,headers={})=>fetch(base+'/release/unlock',{method:'POST',body:new URLSearchParams({code:value}),headers,redirect:'manual'});
try{
 const page=await get('/');assert.equal(page.status,200);const markup=await page.text();assert(markup.includes('THE GAME FELL.')&&markup.includes('THE LEGACY NEVER DIED.')&&markup.includes('DECEMBER 7, 2026'));assert(!markup.includes(code)&&!markup.includes(secret));assert(markup.includes('@media(max-width:780px)')&&markup.includes('viewport-fit=cover'));assert(markup.includes('performance.now()'));assert(!markup.includes('Date.now()'));new Function(markup.match(/<script>([\s\S]*?)<\/script>/)[1]);
 for(const path of ['/game','/offline','/account'])assert((await (await get(path)).text()).includes('THE GAME FELL.'));
 for(const path of ['/bridge.js','/v40/client.js','/api/save','/v40/ws'])assert.equal((await get(path)).status,423);
 assert.equal((await fetch(base+'/api/save',{method:'PUT',body:'{}'})).status,423);
 assert.equal((await fetch(base+'/login',{method:'POST',body:'name=x'})).status,423);
 assert.equal(await (await get('/health')).text(),'GAME');
 const status=await (await get('/release/status')).json();assert.deepEqual(status,{now:time,releaseAt:RELEASE_AT,allowed:false});
 assert.equal((await post('incorrect')).status,401);
 assert.equal((await post(code,{Origin:'https://foreign.example'})).status,403);
 assert.equal((await get('/?time=2099-01-01',{Cookie:'legacy27-release=forged','X-Client-Time':'9999999999999'})).status,200);
 assert.equal((await (await get('/release/status',{'X-Client-Time':'9999999999999'})).json()).allowed,false);
 const unlocked=await post(code);assert.equal(unlocked.status,303);const setCookie=unlocked.headers.get('set-cookie');assert(setCookie.includes('HttpOnly')&&setCookie.includes('SameSite=Strict')&&!/Max-Age|Expires/i.test(setCookie));const cookie=setCookie.split(';')[0];
 assert.equal(await (await get('/game',{Cookie:cookie})).text(),'GAME');
 assert.equal(await (await get('/offline',{Cookie:cookie})).text(),'GAME');
 assert.equal((await get('/api/save',{Cookie:cookie})).status,200);
 assert.equal((await get('/api/save')).status,423);
 assert.equal((await get('/api/save',{Cookie:cookie.slice(0,-1)+(cookie.endsWith('0')?'1':'0')})).status,423);
 gate=createReleaseGate({clock:()=>time,code,secret,secure:false});
 assert.equal(await (await get('/game',{Cookie:cookie})).text(),'GAME');
 assert.equal((await get('/api/save')).status,423);
 const secureGate=createReleaseGate({clock:()=>time,code,secret,secure:true});assert(!secureGate.authorized({headers:{cookie}}));
 // The actual deadline is fixed; only the injected test clock advances.
 time=RELEASE_AT-1;assert.equal((await get('/api/save')).status,423);
 time=RELEASE_AT;assert.equal(await (await get('/game')).text(),'GAME');assert.equal((await (await get('/release/status')).json()).allowed,true);
 gate=createReleaseGate({clock:()=>time,code,secret,secure:false});assert.equal(await (await get('/')).text(),'GAME');assert.equal((await post('incorrect')).status,303);
 // Verify rate limiter and fail-closed missing secrets before release.
 time=RELEASE_AT-1000;gate=createReleaseGate({clock:()=>time,code,secret,secure:false});
 for(let i=0;i<5;i++)assert.equal((await post('bad')).status,401);
 assert.equal((await post(code)).status,429);
 gate=createReleaseGate({clock:()=>time,code,secure:false});assert.equal((await post(code)).status,401);
 time=RELEASE_AT+1;assert.equal(await (await get('/')).text(),'GAME');
 console.log('V40.2 release gate HTTP tests passed: fixed CET deadline, cookie/reload/restart, unauthorized paths, wrong/right fixture code, tampering, automatic release, rate limit, missing secret and responsive markup (not a browser test)');
}finally{server.closeAllConnections();server.close();await once(server,'close');}
