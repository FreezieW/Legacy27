import assert from 'node:assert/strict';
import http from 'node:http';
import {bindDeployReadiness} from './deploy-readiness.mjs';
const gate=await bindDeployReadiness(0,'127.0.0.1');
const request=(path,method='GET')=>new Promise((resolve,reject)=>{
 const req=http.request({hostname:'127.0.0.1',port:gate.port,path,method,timeout:3000},res=>{
   let body='';res.on('data',d=>body+=d);res.on('end',()=>resolve({status:res.statusCode,body,headers:res.headers}));
 });
 req.on('error',reject);req.on('timeout',()=>req.destroy(Error('timeout')));req.end();
});
try{
 for(const [path,method] of [['/health','GET'],['/health/live','GET'],['/','GET'],['/release/status','GET'],['/game','GET'],['/offline','GET'],['/api/save','PUT'],['/release/unlock','POST']]){
   const r=await request(path,method);assert.equal(r.status,503);assert.equal(r.body,'Deployment verification in progress');assert.equal(r.headers['cache-control'],'no-store');
 }
 await new Promise((resolve,reject)=>{
   const req=http.request({hostname:'127.0.0.1',port:gate.port,path:'/v40/ws',headers:{Connection:'Upgrade',Upgrade:'websocket'},timeout:3000});
   req.on('upgrade',(_r,socket)=>{socket.destroy();reject(Error('Unexpected upgrade'));});
   req.on('response',res=>{res.resume();reject(Error('Unexpected upgrade response'));});
   req.on('error',e=>e.code==='ECONNRESET'?resolve():reject(e));req.on('timeout',()=>req.destroy(Error('timeout')));req.end();
 });
}finally{await gate.close();}
const next=await bindDeployReadiness(gate.port,'127.0.0.1');await next.close();
console.log('Deployment readiness regression passed: all routes 503, upgrade rejected, port reusable after close');
