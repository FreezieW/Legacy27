import assert from 'node:assert/strict';
import WebSocket from 'ws';
import {setTimeout as delay} from 'node:timers/promises';

export async function testConcurrent({base,reg,req,pool}){
 assert.equal(new URL(base).hostname,'127.0.0.1');
 assert.equal(process.env.V475_FULL_MATCHES,'1','Use regulation time so no halftime falls inside the sampling window');
 const peers=[];
 const until=async predicate=>{
  const end=Date.now()+25000;
  while(!predicate()){if(Date.now()>end)throw Error('Concurrent fixture timed out');await delay(60);}
 };
 try{
  for(let i=0;i<8;i++){
   const account=await reg('LoadFixture'+i);
   await req(account,'club');
   const ws=new WebSocket(base.replace('http:','ws:')+'/v40/ws',{headers:{Origin:base,Cookie:account.cookie}});
   const send=m=>ws.send(JSON.stringify(m));
   const peer={account,ws,send,hello:false,ready:false,result:false,match:null,arrivals:[]};
   peers.push(peer);
   ws.on('message',raw=>{
    const m=JSON.parse(raw);
    if(m.type==='hello'){peer.hello=true;send({type:'parity',netVersion:1});}
    if(m.type==='match'){peer.match=m.room;send({type:'ready'});}
    if(m.type==='snapshot'&&!m.data.waiting){
     peer.ready=true;
     if(m.data.restart?.team===peer.match?.side&&performance.now()-(peer.action||0)>500){
      peer.action=performance.now();send({type:'action',action:'pass',power:.6});
     }
     peer.arrivals.push(performance.now());
    }
    if(m.type==='result')peer.result=true;
   });
  }
  await until(()=>peers.every(p=>p.hello));
  for(let count=1;count<=4;count++){
   const active=peers.slice(0,count*2);
   for(const p of active){p.ready=false;p.result=false;p.arrivals=[];p.match=null;p.send({type:'queue',mode:'rivals'});}
   await until(()=>active.every(p=>p.ready));
   assert.equal(new Set(active.map(p=>p.match.id)).size,count);
   for(const p of active){
    p.arrivals.length=0;
    p.send({type:'controls',x:.8,z:.3,keys:0,sprint:true,second:false,charge:0});
   }
   const http=[];
   for(let i=0;i<6;i++){
    const start=performance.now();
    await Promise.all([req(active[0].account,'club'),req(active[1].account,'offline')]);
    http.push(performance.now()-start);await delay(1000);
   }
   const gaps=active.flatMap(p=>p.arrivals.slice(1).map((t,i)=>t-p.arrivals[i])).sort((a,b)=>a-b);
   assert(active.every(p=>p.arrivals.length>30));
   for(const p of active.filter(p=>p.match.side===0))p.send({type:'forfeit'});
   await until(()=>active.every(p=>p.result));await delay(250);
   assert.equal(Number((await pool.query('SELECT count(*) FROM legacy_v40_participants WHERE active')).rows[0].count),0);
   console.log('V47.5 concurrent '+JSON.stringify({rooms:count,snapshots:active.map(p=>p.arrivals.length),gapP95:gaps[Math.floor(.95*gaps.length)],gapP99:gaps[Math.floor(.99*gaps.length)],maxGap:gaps.at(-1),menuMarketMaxMs:Math.max(...http)}));
  }
 }finally{for(const p of peers)p.ws.terminate();}
}
