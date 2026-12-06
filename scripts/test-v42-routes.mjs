import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {createMarketRouter} from '../server/v42/routes.mjs';
const user=randomUUID(),op=randomUUID(),origin='https://legacy27.onrender.com',calls=[];
const store={search:async(...a)=>{calls.push(['search',...a]);return {rows:[],count:0,page:0};},bid:async(...a)=>{calls.push(['bid',...a]);return {status:'highest'};}};
const handler=createMarketRouter({store,authenticate:async req=>req.headers.cookie==='fixture-session'?user:null,publicOrigin:origin});
const server=http.createServer(async(req,res)=>{if(!await handler(req,res)){res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/api/v42/';
try{
 const get=(path,headers={})=>fetch(base+path,{headers});
 const post=(path,b,headers={})=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(b)});
 assert.equal((await get('search')).status,401);
 assert.equal((await post('bid',{op,id:randomUUID(),amount:1000},{cookie:'fixture-session',origin:'https://invalid.example'})).status,403);
 assert.equal((await post('bid',{op,id:randomUUID(),amount:1000},{cookie:'fixture-session',origin,'Sec-Fetch-Site':'cross-site'})).status,403);
 assert.equal((await get('search?quality=gold',{cookie:'fixture-session'})).status,200);
 assert.equal(calls[0][1].quality,'gold');assert.equal(calls[0][4],user);
 const id=randomUUID();assert.equal((await post('bid',{op,id,amount:1000,userId:randomUUID()},{cookie:'fixture-session',origin})).status,200);
 assert.deepEqual(calls[1],['bid',user,op,id,1000]);
 assert.equal((await post('bid',{id,amount:1000},{cookie:'fixture-session',origin})).status,409);
 assert.equal((await get('missing',{cookie:'fixture-session'})).status,404);
 console.log('V42 route tests passed: authentication, same-origin writes, identity binding, invalid requests');
}finally{await new Promise(r=>server.close(r));}
