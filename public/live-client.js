import {blend} from './net-state.js';
export function connectLive(onEvent){
 let ws=null,closed=false,retry=null,delay=500;const listeners=new Set();
 const emit=d=>{onEvent(d);for(const cb of listeners)cb(d)};
 function open(){if(closed||typeof window.WebSocket==='undefined')return;ws=new window.WebSocket((window.location.protocol==='https:'?'wss:':'ws:')+'//'+window.location.host+'/live');ws.onopen=()=>{delay=500;emit({type:'connected'})};ws.onmessage=e=>{try{emit(JSON.parse(e.data))}catch(err){console.error('Live message:',err.message)}};ws.onerror=()=>{};ws.onclose=e=>{if(closed||e.code===4001)return;emit({type:'disconnected'});retry=setTimeout(open,delay);delay=Math.min(3000,delay*1.5)}}
 open();return {send(d){if(ws?.readyState===1){ws.send(JSON.stringify(d));return true}return false},listen(cb){listeners.add(cb);return ()=>listeners.delete(cb)},close(){closed=true;clearTimeout(retry);ws?.close();listeners.clear()}}
}
export function remoteMatch(live,info,first){
 let last=first,current=first,received=performance.now(),message='',ended=false;
 const sync=live.listen(d=>{if(d.type==='snapshot'&&d.id===info.id){last=current;current=d;received=performance.now();message=''}if(d.type==='connection'||d.type==='disconnected')message=d.message||'Verbindung unterbrochen';if(d.type==='result'&&d.id===info.id)ended=true;if(d.type==='error')message=d.message});
 const send=input=>live.send({type:'input',id:info.id,input});
 return {send,read(now=performance.now()){const a=last?.state,b=current?.state;if(!b)return null;const t=Math.max(0,Math.min(1,(now-received)/66.7)),s=blend(a,b,t),display=blend(last?.display,current.display,t);return {...s,event:message||s.event,finished:ended||s.finished,display}},close:sync,leave(){live.send({type:'leave',id:info.id})}}
}
