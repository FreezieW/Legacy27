import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {createReleaseGate,RELEASE_AT} from '../server/release-gate.mjs';
assert.equal(new Date(RELEASE_AT).toISOString(),'2026-12-07T10:20:00.000Z');
let time=RELEASE_AT-86400000;
const code=randomBytes(8).toString('hex'),secret=randomBytes(32).toString('hex');
let gate=createReleaseGate({clock:()=>time,code,secret,secure:false});
const server=http.createServer(async(req,res)=>{if(!await gate.handle(req,res,new URL(req.url,'http://localhost').pathname)){res.writeHead(200);res.end('GAME');}});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
const get=(p,headers={})=>fetch(base+p,{headers,redirect:'manual'});
const post=(value,headers={})=>fetch(base+'/release/unlock',{method:'POST',body:new URLSearchParams({code:value}),headers,redirect:'manual'});
try{
 const page=await get('/');assert.equal(page.status,200);const markup=await page.text();assert(markup.includes('THE GAME FELL.')&&markup.includes('THE LEGACY NEVER DIED.')&&markup.includes('DECEMBER 7, 2026'));assert(!markup.includes(code)&&!markup.includes(secret));assert(markup.includes('@media(max-width:780px)')&&markup.includes('viewport-fit=cover'));assert(markup.includes('performance.now()'));assert(markup.includes('11:20 CET')&&markup.includes('A NEW ERA BEGINS.')&&markup.includes('prefers-reduced-motion')&&markup.includes('5200'));assert(!markup.includes('Date.now()'));new Function(markup.match(/<script>([\s\S]*?)<\/script>/)[1]);
 for(const path of ['/game','/offline','/account'])assert((await (await get(path)).text()).includes('THE GAME FELL.'));
 for(const path of ['/bridge.js','/v40/client.js','/api/save','/v40/ws'])assert.equal((await get(path)).status,423);
 assert.equal((await fetch(base+'/api/save',{method:'PUT',body:'{}'})).status,423);
 assert.equal((await fetch(base+'/login',{method:'POST',body:'name=x'})).status,423);
 assert.equal(await (await get('/health')).text(),'GAME');
 const status=await (await get('/release/status')).json();assert.deepEqual(status,{now:time,releaseAt:RELEASE_AT,allowed:false});
 const wrong=await post('incorrect');assert.equal(wrong.status,401);assert((await wrong.text()).includes('Zugangscode ungültig.'));
 const rejected=await post(code,{Origin:'https://foreign.example'});assert.equal(rejected.status,403);assert((await rejected.text()).includes('THE GAME FELL.'));assert.equal(rejected.headers.get('set-cookie'),null);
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
 // Reproduce navigation POST with Origin:null and reverse-proxy Host mismatch.
 const official='https://legacy27.onrender.com',proxyHost='internal-render:10000';
 gate=createReleaseGate({clock:()=>time,code,secret,secure:true,publicOrigin:official});
 const proxyPost=(value,headers={})=>post(value,{Host:proxyHost,...headers});
 const landing=await get('/');assert.equal(landing.headers.get('referrer-policy'),'same-origin');
 const nullOrigin=await proxyPost(code,{Origin:'null','Sec-Fetch-Site':'same-origin'});
 assert.equal(nullOrigin.status,403);assert((await nullOrigin.text()).includes('THE GAME FELL.'));assert.equal(nullOrigin.headers.get('set-cookie'),null);
 for(const origin of ['https://foreign.example','http://legacy27.onrender.com','https://legacy27.onrender.com.attacker.example','https://internal-render:10000','https://legacy27.onrender.com/']){
  const denied=await proxyPost(code,{Origin:origin,'X-Forwarded-Host':'legacy27.onrender.com','X-Forwarded-Proto':'https'});
  assert.equal(denied.status,403);assert.equal(denied.headers.get('set-cookie'),null);
 }
 const cross=await proxyPost(code,{Origin:official,'Sec-Fetch-Site':'cross-site'});assert.equal(cross.status,403);
 assert.equal((await proxyPost(code)).status,403);
 const bad=await proxyPost('wrong',{Origin:official,'Sec-Fetch-Site':'same-origin'});assert.equal(bad.status,401);assert((await bad.text()).includes('Zugangscode ungültig.'));
 const ok=await proxyPost(code,{Origin:official,'Sec-Fetch-Site':'same-origin','X-Forwarded-Proto':'http'});assert.equal(ok.status,303);assert.equal(ok.headers.get('location'),'/');
 const releaseCookie=ok.headers.get('set-cookie');assert(releaseCookie.startsWith('__Host-legacy27-release=')&&releaseCookie.includes('; Secure')&&releaseCookie.includes('HttpOnly')&&releaseCookie.includes('SameSite=Strict'));
 assert.equal(await (await get('/game',{Cookie:releaseCookie.split(';')[0]})).text(),'GAME');
 const fallback=await proxyPost(code,{Referer:official+'/'});assert.equal(fallback.status,303);
 const unsupported=await fetch(base+'/release/unlock',{method:'POST',headers:{Origin:official,'Content-Type':'text/plain'},body:'bad',redirect:'manual'});
 assert.equal(unsupported.status,415);assert((await unsupported.text()).includes('THE GAME FELL.'));
 console.log('V40.2.1 proxy and CSRF regression: public origin accepted independently of proxy Host; null, forged and cross-site origins rejected; HTML errors and secure session cookie verified');
 // The actual deadline is fixed; only the injected test clock advances.
 for(const seconds of [121,120,119,60,11,10,9,1]){time=RELEASE_AT-seconds*1000;const status=await (await get('/release/status')).json();assert.deepEqual(status,{now:time,releaseAt:RELEASE_AT,allowed:false});assert.equal((await get('/api/save')).status,423);assert((await (await get('/')).text()).includes('11:20 CET'));}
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
