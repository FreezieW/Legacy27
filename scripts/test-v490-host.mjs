import assert from 'node:assert/strict';
import {hostConfig,localHostAllowed,authAddress} from '../server/v490/host.mjs';
import {cmpVersion} from '../hosting/releases.mjs';
const hosted=hostConfig({NODE_ENV:'production'});assert.equal(hosted.origin,'https://legacy27.onrender.com');assert.equal(hosted.bind,'0.0.0.0');
const stub=process.send;process.send=()=>{};
try{
 const env={LEGACY_SELF_HOST:'1',NODE_ENV:'production',V40_ENABLED:'1',V42_ENABLED:'1',DATABASE_URL:'postgresql://test:test@127.0.0.1:55432/test',LEGACY_RELEASE_SECRET:'fixture-secret-012345678901234567',PORT:'3000'};
 const local=hostConfig(env);assert.equal(local.bind,'127.0.0.1');assert.equal(local.secure,false);
 const pub=hostConfig({...env,LEGACY_PUBLIC_ORIGIN:'https://example.test',LEGACY_PROXY:'caddy'});
 assert.equal(pub.secure,true);assert.equal(pub.origin,'https://example.test');
 assert(!localHostAllowed({headers:{host:'attacker.test'}},pub));assert(localHostAllowed({headers:{host:'example.test'}},pub));
 assert.equal(authAddress({headers:{'x-forwarded-for':'1.1.1.1','x-legacy-client-ip':'192.0.2.1'},socket:{remoteAddress:'127.0.0.1'}},pub),'192.0.2.1');
 assert.equal(authAddress({headers:{'x-legacy-client-ip':'192.0.2.1'},socket:{remoteAddress:'192.0.2.99'}},pub),'192.0.2.99');
 for(const patch of [{DATABASE_URL:'postgresql://test:test@example.test/db'},{LEGACY_PUBLIC_ORIGIN:'http://example.test',LEGACY_PROXY:'caddy'},{LEGACY_PUBLIC_ORIGIN:'https://example.test',LEGACY_PROXY:'none'},{LEGACY_PUBLIC_ORIGIN:'https://example.test/path',LEGACY_PROXY:'cloudflare'},{V42_ENABLED:'0'}])assert.throws(()=>hostConfig({...env,...patch}));
}finally{if(stub===undefined)delete process.send;else process.send=stub;}
assert(cmpVersion('49.1.0','49.0.9')>0);assert(cmpVersion('49.0.0','49.0.0')===0);
console.log('V49.0 pure host configuration, secure origin, address validation and version comparisons passed');
