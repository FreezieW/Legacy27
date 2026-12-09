import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as G from '../server/v40/gateway.mjs';
import * as A from '../server/v40/authority.mjs';
import * as C from '../server/v40/roster.mjs';
import * as R from '../server/v40/competitive.mjs';
async function test(G,A,C,R,source,config,assert){
 const catalog=C.originalCatalog(source),make=A.compileOnlineEngine(source),starter=catalog.DATA.starter;
 const saved={cards:starter,squad:starter.slice(0,11).map(x=>x.id),formation:'4-3-3'};
 const ids=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004'];
 let n=0,settled=0,now=100000;
 const store={friends:async()=>[],invites:async()=>[],recent:async()=>[],dashboard:async()=>({profile:R.newProfile(config),entry:R.newChampions(),period:R.periods(Date.parse('2026-12-05T12:00:00Z'),config)}),begin:async(users,mode)=>({id:'m'+(++n),users,mode,clubs:users.map(id=>({id,name:'Player'+id.at(-1),state:saved}))}),settle:async(id,score,options)=>{settled++;return {score,options};}};
 class Socket{
  constructor(){this.readyState=1;this.bufferedAmount=0;this.events=new Map();this.messages=[];}
  on(type,fn){this.events.set(type,fn);}
  send(raw){this.messages.push(JSON.parse(raw));}
  close(){this.readyState=3;this.events.get('close')?.();}
  receive(data){this.events.get('message')?.(JSON.stringify(data));}
  latest(type){return this.messages.filter(x=>x.type===type).at(-1);}
 }
 const g=new G.CompetitiveGateway({store,make,catalog,config,clock:()=>now,minutes:.04});
 const sockets=ids.map(id=>{const s=new Socket();g.connect({id,name:id},s);return s;});
 async function drain(){for(let i=0;i<60;i++)await Promise.resolve();}
 for(const s of sockets)s.receive({type:'queue',mode:'rivals'});
 await drain();await g.pump();await drain();
 assert(g.rooms.size===2,'two simultaneous matches with four accounts');
 const first=sockets[0].latest('match'),second=sockets[1].latest('match');assert(first.room.id===second.room.id&&first.room.side!==second.room.side,'same room, different sides');
 const room=g.rooms.get(first.room.id),home=sockets[first.room.side===0?0:1],away=sockets[first.room.side===0?1:0];
 home.receive({type:'action',action:'pass',power:.6});away.receive({type:'move',x:-1,z:0,sprint:false});
 for(let i=0;i<12;i++)g.tick();
 const a=home.latest('snapshot').data,b=away.latest('snapshot').data;
 assert(a.seq===b.seq&&JSON.stringify(a.score)===JSON.stringify(b.score)&&a.time===b.time,'identical authoritative snapshots');
 const controls={type:'controls',x:1,z:0,keys:0,second:false,sprint:true,charge:0,inputSeq:1,matchId:room.record.id};
 home.receive(controls);
 home.receive({...controls,x:-1});
 home.receive({...controls,x:-1,inputSeq:2,matchId:'old-room'});
 assert(room.authority.game.controllers[0].stick.x===1,'duplicate and old-room controls ignored');
 home.receive({...controls,x:0,sprint:false,inputSeq:3});
 g.snapshot(room);
 assert(home.latest('snapshot').data.inputAck[0]===3&&room.authority.game.controllers[0].stick.x===0,'release acknowledged');
 away.receive({type:'result',score:[999,0]});await drain();assert(away.latest('error').message==='Unsupported request','forged result rejected');
 const disconnectedId=room.record.users[1];away.close();now+=5000;await g.sweep();assert(g.rooms.has(room.record.id),'grace interval');
 const reconnected=new Socket();g.connect({id:disconnectedId,name:'Return'},reconnected);assert(reconnected.latest('match').room.id===room.record.id,'reconnect resumes same match');
 reconnected.receive({type:'forfeit'});reconnected.receive({type:'forfeit'});await drain();
 assert(settled===1&&g.rooms.size===1,'one settlement and cleanup after duplicate forfeit');
 assert(home.latest('result').data.options.forfeit===disconnectedId,'server result delivered');
 g.close();
}

await test(G,A,C,R,readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),JSON.parse(readFileSync(new URL('../server/v40/config.json',import.meta.url),'utf8')),assert);
console.log('V40 gateway integration passed (four mock sockets, two original-engine matches, reconnect and duplicate forfeit; not actual network)');
