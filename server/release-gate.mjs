import {createHmac,randomBytes,createHash,timingSafeEqual} from 'node:crypto';

// Absolute Berlin winter time: 07 December 2026 09:35 CET = 08:35 UTC.
export const RELEASE_AT=Date.parse('2026-12-07T08:35:00Z');
const digest=s=>createHash('sha256').update(s).digest();
const equals=(a,b)=>timingSafeEqual(digest(a),digest(b));
const page=String.raw`<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>LEGACY 27 — The Comeback</title>
<style>
[hidden]{display:none!important}*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#242527;color:#f4f4f2;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;min-height:100vh;min-height:100svh;display:flex;flex-direction:column;padding:clamp(22px,5vw,76px);padding-bottom:max(24px,env(safe-area-inset-bottom));background-image:radial-gradient(ellipse at 30% 42%,#353638 0,transparent 58%)}
header{display:flex;align-items:center;gap:14px}.logo{font-size:clamp(24px,4vw,48px);font-weight:950;letter-spacing:-.07em;font-style:italic;line-height:1}.logo b{color:#d5ff3e}.edition{font-size:10px;letter-spacing:.18em;color:#a8aaab;text-transform:uppercase;border-left:1px solid #67686b;padding-left:14px}
main{flex:1;display:grid;align-content:center;gap:clamp(26px,5vw,72px);max-width:1440px;width:100%;margin:auto;padding:36px 0}.eyebrow{font-weight:700;letter-spacing:.23em;font-size:clamp(10px,1vw,13px);color:#d5ff3e;display:flex;gap:9px;align-items:center}.eyebrow:before{content:"";height:7px;width:7px;border-radius:50%;background:#d5ff3e}
.hero{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:clamp(24px,4.2vw,70px);align-items:center}.clock{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(6px,1.2vw,20px);font-variant-numeric:tabular-nums}.unit{border-top:1px solid #737476;padding-top:12px;min-width:0}.digits{display:block;font-weight:850;font-size:clamp(30px,5.3vw,82px);letter-spacing:-.065em;line-height:1.04}.unit small{display:block;font-size:clamp(8px,.9vw,12px);letter-spacing:.14em;color:#aaa;line-height:2}.slogan{border-left:1px solid #656668;padding-left:clamp(20px,4vw,64px)}h1{font-size:clamp(32px,4.7vw,72px);line-height:.98;letter-spacing:-.06em;font-weight:950;margin:0;text-transform:uppercase}h1 span{display:block;color:#b8b9b8;margin-top:.18em}.date{font-weight:750;letter-spacing:.13em;font-size:clamp(10px,1.2vw,16px);line-height:1.5;margin:26px 0 0}.zone{font-size:12px;color:#a9aaab;margin:8px 0 0}.rule{height:1px;background:#535456}
footer{display:flex;justify-content:space-between;align-items:flex-end;gap:14px;flex-wrap:wrap;color:#a5a6a7;font-size:11px;letter-spacing:.12em}.access{display:flex;flex-direction:column;gap:7px}.access label{font-size:10px;letter-spacing:.14em}.fields{display:flex;gap:6px}input,button{font:inherit;font-size:16px;min-height:42px;border:1px solid #68696b;border-radius:3px;color:#fff;background:#2c2d30;padding:8px 12px}input{width:min(190px,57vw)}button{cursor:pointer;background:#414244;font-size:13px;font-weight:750}button:hover,button:focus-visible{border-color:#d5ff3e}input:focus-visible{outline:2px solid #d5ff3e;outline-offset:2px}.error{color:#ffb5a8;letter-spacing:normal;font-size:12px;min-height:1em;margin:0}
@media(max-width:780px){main{gap:28px}.hero{grid-template-columns:1fr;gap:32px}.slogan{border-left:0;padding-left:0}.digits{font-size:clamp(38px,11vw,76px)}h1{font-size:clamp(36px,8.5vw,64px)}.date{margin-top:16px}.edition{font-size:9px}}
@media(max-height:500px) and (min-width:781px){body{padding:18px 32px}main{padding:18px 0;gap:16px}h1{font-size:38px}.digits{font-size:48px}.date{margin-top:12px}}
</style></head><body>
<header><div class="logo">LEGACY <b>27</b></div><div class="edition">THE COMEBACK<br>V40.2.1</div></header>
<main><div class="eyebrow">THE RETURN IS COMING</div><div class="hero"><section class="clock" aria-label="Countdown bis zur Veröffentlichung" role="timer">
<div class="unit"><span class="digits" id="days">--</span><small>TAGE</small></div><div class="unit"><span class="digits" id="hours">--</span><small>STUNDEN</small></div><div class="unit"><span class="digits" id="minutes">--</span><small>MINUTEN</small></div><div class="unit"><span class="digits" id="seconds">--</span><small>SEKUNDEN</small></div>
</section><section class="slogan"><h1>THE GAME FELL.<span>THE LEGACY NEVER DIED.</span></h1><p class="date">THE COMEBACK – DECEMBER 7, 2026</p><p class="zone">09:35 Uhr · Europe/Berlin</p></section></div><div class="rule"></div></main>
<footer><span>LEGACY 27 / EST. 2026</span><form class="access" id="access" action="/release/unlock" method="post"><label for="code">ZUGANGSCODE</label><div class="fields"><input id="code" name="code" type="password" maxlength="64" required autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="•••"><button type="submit">OK</button></div><p id="error" class="error" role="status">__ERROR__</p></form></footer>
<script>
(()=>{'use strict';const by=id=>document.getElementById(id);let base=__SERVER_NOW__,end=__RELEASE_AT__,anchor=performance.now(),pending=false,last=anchor,done=false,lastTry=-Infinity;
const pad=n=>String(n).padStart(2,'0');
function render(){const t=Math.max(0,Math.ceil((end-base-(performance.now()-anchor))/1000));by('days').textContent=pad(Math.floor(t/86400));by('hours').textContent=pad(Math.floor(t/3600)%24);by('minutes').textContent=pad(Math.floor(t/60)%60);by('seconds').textContent=pad(t%60);return t;}
async function sync(){if(pending||done||performance.now()-lastTry<750)return;pending=true;lastTry=performance.now();try{const r=await fetch('/release/status',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error();const v=await r.json();base=v.now;end=v.releaseAt;anchor=performance.now();last=anchor;render();if(v.allowed){done=true;by('access').hidden=true;location.replace('/');}}catch{}finally{pending=false;}}
render();setInterval(()=>{const t=render();if(t===0||performance.now()-last>=10000)void sync();},250);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sync();});void sync();
})();
</script></body></html>`;
export function createReleaseGate({clock=Date.now,code='',secret='',secure=true,disabled=false,publicOrigin=null}={}){
 const name=secure?'__Host-legacy27-release':'legacy27-release';
 const configured=typeof code==='string'&&code.length>0&&typeof secret==='string'&&/^[a-f0-9]{64}$/i.test(secret);
 const mac=v=>createHmac('sha256',Buffer.from(secret,'hex')).update('legacy27-release-v1:'+v).digest('hex');
 const issue=()=>{const v=randomBytes(32).toString('hex');return name+'='+v+'.'+mac(v)+'; Path=/; HttpOnly; SameSite=Strict'+(secure?'; Secure':'');};
 function authorized(req){
  if(disabled||clock()>=RELEASE_AT)return true;
  if(!configured)return false;
  const token=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';
  if(!/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token))return false;
  const [v,sig]=token.split('.');return equals(mac(v),sig);
 }
 // Rate limits are bounded, per client and global, independent of submitted code.
 const attempts=new Map();let total=0,windowEnd=0;
 function rate(req){const now=clock();if(now>=windowEnd){windowEnd=now+60000;total=0;attempts.clear();}
  const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',').at(-1).trim().slice(0,100);
  const count=attempts.get(ip)||0;if(count>=5||total>=60)return false;attempts.set(ip,count+1);total++;return true;
 }
 function screen(res,status=200,error=''){const html=page.replace('__SERVER_NOW__',String(clock())).replace('__RELEASE_AT__',String(RELEASE_AT)).replace('__ERROR__',error);
  res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});res.end(html);}
 function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
 function redirect(res,token){res.writeHead(303,{'Location':'/','Cache-Control':'no-store, private',...(token?{'Set-Cookie':token}:{})});res.end();}
 // Production origin is a fixed, trusted external URL, not a client-controlled proxy header.
 function originOK(req){
  const site=req.headers['sec-fetch-site'],origin=req.headers.origin;
  if(site==='cross-site')return false;
  const expected=publicOrigin||((secure?'https:':'http:')+'//'+req.headers.host);
  if(origin!==undefined)return typeof origin==='string'&&origin===expected;
  // Older same-origin browsers may omit Origin. Require corroboration in production.
  if(!publicOrigin)return true;
  if(site==='same-origin')return true;
  try{return typeof req.headers.referer==='string'&&new URL(req.headers.referer).origin===expected;}catch{return false;}
 }
 async function handle(req,res,path){
  const method=req.method;
  if(method==='GET'&&(path==='/health'||path==='/health/live'))return false;
  if(path==='/release/status'&&method==='GET'){json(res,200,{now:clock(),releaseAt:RELEASE_AT,allowed:authorized(req)});return true;}
  if(path==='/release/unlock'&&method==='POST'){
   if(!originOK(req)){screen(res,403,'Anfrage konnte nicht bestätigt werden. Bitte versuche es erneut oder lade die Website neu.');return true;}
   if(authorized(req)){redirect(res);return true;}
   if(!rate(req)){screen(res,429,'Zu viele Versuche. Bitte später erneut versuchen.');return true;}
   if(!String(req.headers['content-type']||'').startsWith('application/x-www-form-urlencoded')){screen(res,415,'Ungültige Anfrage. Bitte versuche es erneut.');return true;}
   let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>1024){screen(res,413,'Eingabe zu lang. Bitte versuche es erneut.');return true;}chunks.push(chunk);}
   const supplied=new URLSearchParams(Buffer.concat(chunks).toString('utf8')).get('code')||'';
   if(clock()>=RELEASE_AT){redirect(res);return true;}
   if(configured&&supplied.length<=64&&equals(code,supplied.trim())){redirect(res,issue());return true;}
   screen(res,401,'Zugangscode ungültig.');return true;
  }
  if(authorized(req))return false;
  if(method==='GET'&&(['/', '/game','/offline','/account','/login','/register'].includes(path)||String(req.headers.accept||'').includes('text/html'))){screen(res);return true;}
  json(res,423,{error:'Release-Sperre aktiv',releaseAt:RELEASE_AT});return true;
 }
 return {authorized,handle,configured};
}
