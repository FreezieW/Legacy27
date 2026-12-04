import {runSpeed} from './balance.js';
import {blend} from './net-state.js';
export function connectLive(onEvent){
 let ws=null,closed=false,retry=null,delay=500;const listeners=new Set();
 const emit=d=>{onEvent(d);for(const cb of listeners)cb(d)};
 function open(){if(closed||typeof window.WebSocket==='undefined')return;ws=new window.WebSocket((window.location.protocol==='https:'?'wss:':'ws:')+'//'+window.location.host+'/live');ws.onopen=()=>{delay=500;emit({type:'connected'})};ws.onmessage=e=>{try{emit(JSON.parse(e.data))}catch(err){console.error('Live message:',err.message)}};ws.onerror=()=>{};ws.onclose=e=>{if(closed||e.code===4001)return;emit({type:'disconnected'});retry=setTimeout(open,delay);delay=Math.min(3000,delay*1.5)}}
 open();return {send(d){if(ws?.readyState===1){ws.send(JSON.stringify(d));return true}return false},listen(cb){listeners.add(cb);return ()=>listeners.delete(cb)},close(){closed=true;clearTimeout(retry);ws?.close();listeners.clear()}}
}
export function remoteMatch(live,info,first){
 let last=first,current=first,received=performance.now(),message='',ended=false,lastInput={},lastInputAt=0,predicted=null;
 const sync=live.listen(d=>{if(d.type==='snapshot'&&d.id===info.id){last=current;current=d;received=performance.now();message=''}if(d.type==='connection'||d.type==='disconnected')message=d.message||'Verbindung unterbrochen';if(d.type==='result'&&d.id===info.id)ended=true;if(d.type==='error')message=d.message});
 const send=input=>{lastInput=input;lastInputAt=performance.now();return live.send({type:'input',id:info.id,input})};
 return {send,read(now=performance.now()){const a=last?.state,b=current?.state;if(!b)return null;const t=Math.max(0,Math.min(1,(now-received)/66.7)),s=blend(a,b,t);let display=current.display?blend(last?.display,current.display,t):s;if(!current.display&&s.phase==='play'&&!message){const p=s.players[s.active],x=lastInput.moveX||0,y=lastInput.moveY||0,age=Math.max(0,Math.min(.075,(now-received)/1000+.035)),valid=now-lastInputAt<180&&!p.sentOff&&Math.hypot(x,y)>.01;const speed=runSpeed(p,!!lastInput.sprint,s.ball.owner===p.id);const target={x:p.x+(valid?x*speed*age:0),y:p.y+(valid?y*speed*age:0)};if(!predicted||predicted.id!==p.id||predicted.half!==s.half||Math.hypot(predicted.x-target.x,predicted.y-target.y)>1.2)predicted={...target,id:p.id,half:s.half};else{predicted.x+=(target.x-predicted.x)*.55;predicted.y+=(target.y-predicted.y)*.55}display={...s,players:s.players.map(q=>q.id===p.id?{...q,x:Math.max(0,Math.min(105,predicted.x)),y:Math.max(0,Math.min(68,predicted.y))}:q)}}else predicted=null;return {...s,event:message||s.event,finished:ended||s.finished,display}},close:sync,leave(){live.send({type:'leave',id:info.id})}}
}
