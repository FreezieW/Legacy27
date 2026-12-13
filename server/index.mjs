import http from 'node:http';
import {hostConfig,localHostAllowed,authAddress,attachLocalControl,INFRA_VERSION} from './v490/host.mjs';
import {readFile} from 'node:fs/promises';
import {randomBytes,randomUUID,scrypt as scryptCb,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import pg from 'pg';
import {repairMatchStart} from './match-start-fix.mjs';
import {installCompetitive} from './v40/websocket.mjs';
import {decorateV40,decorateParity} from './v40/presentation.mjs';
import {gameplayV41Html} from './v41/gameplay.mjs';
import {createReleaseGate,RELEASE_AT} from './release-gate.mjs';
import {decorateV42} from './v42/presentation.mjs';
import {decorateCards} from './v434/presentation.mjs';
import {cardAssets} from './v434/designs.mjs';
const cardCSS=await readFile(new URL('./v434/cards.css',import.meta.url));
import {MarketHost,deriveMarketSecret} from './v42/host.mjs';
import {createMarketRouter} from './v42/routes.mjs';
import {createLeaderboards} from './v435/service.mjs';
import {createCustomization} from './v436/service.mjs';
import {initializeSeason} from './v46/store.mjs';
import {grantFounding} from './v462/picks.mjs';
const pickSchema=await readFile(new URL('./v462/schema.sql',import.meta.url),'utf8');
const seasonSchema=await readFile(new URL('./v46/schema.sql',import.meta.url),'utf8');
const customizationSchema=await readFile(new URL('./v436/schema.sql',import.meta.url),'utf8');
const cosmeticsSchema=await readFile(new URL('./v486/schema.sql',import.meta.url),'utf8');
const cosmeticCatalog=await readFile(new URL('./v486/catalog.mjs',import.meta.url));
const cosmeticShop=await readFile(new URL('./v486/shop.mjs',import.meta.url));
const cosmeticCSS=await readFile(new URL('./v486/shop.css',import.meta.url));
const cosmeticTextures=Object.fromEntries(await Promise.all(['community-midnight','community-neon','community-street'].map(async id=>[id+'-front-v1.webp',await readFile(new URL('./v486/assets/'+id+'-front-v1.webp',import.meta.url))])));
const customizationAssets=Object.fromEntries(await Promise.all(['client.mjs','client.css','rules.mjs'].map(async name=>[name,await readFile(new URL('./v436/'+name,import.meta.url))])));
import {originalCatalog} from './v40/roster.mjs';
const leaderboardConfig=JSON.parse(await readFile(new URL('./v40/config.json',import.meta.url),'utf8'));
const leaderboardAssets=Object.fromEntries(await Promise.all(['client.mjs','client.css'].map(async name=>[name,await readFile(new URL('./v435/'+name,import.meta.url))])));
const {Pool}=pg;
const scrypt=promisify(scryptCb);
const original=await readFile(new URL('../public/index.html',import.meta.url));
const checksum='bd8bef011952cdfc348526d386e64e4a931fefbc6ef48ade444f72706bfdcf4e';
if(createHash('sha256').update(original).digest('hex')!==checksum)throw new Error('Original verification failed');
const basePlayable=repairMatchStart(original.toString('utf8'));
const playable=decorateCards(gameplayV41Html(basePlayable,'48.8.1'));
const bridge=await readFile(new URL('./bridge.js',import.meta.url));
const schema=await readFile(new URL('./schema.sql',import.meta.url),'utf8');
const competitiveSchema=await readFile(new URL('./v40/schema.sql',import.meta.url),'utf8');
const databaseURL=process.env.DATABASE_URL;
const testSchema=process.env.V40_TEST_SCHEMA;
if(testSchema&&(!/^legacy_v40_test_[a-f0-9]{24}$/.test(testSchema)||process.env.NODE_ENV!=='test'))throw Error('Invalid isolated test configuration');
const seasonTestNow=process.env.V46_TEST_NOW;if(seasonTestNow&&(!testSchema||process.env.NODE_ENV!=='test'||!Number.isSafeInteger(Number(seasonTestNow))))throw Error('Invalid isolated season clock');
const seasonClock=seasonTestNow?()=>Number(seasonTestNow):Date.now;
const pickTestNow=process.env.V462_TEST_NOW;if(pickTestNow&&(!testSchema||process.env.NODE_ENV!=='test'||!Number.isSafeInteger(Number(pickTestNow))))throw Error('Invalid isolated pick clock');
const pickClock=pickTestNow?()=>Number(pickTestNow):Date.now;
const competitiveEnabled=process.env.V40_ENABLED==='1'&&!!databaseURL;
const marketEnabled=process.env.V42_ENABLED==='1'&&!!databaseURL;if(process.env.V42_ENABLED==='1'&&!competitiveEnabled)throw Error('V42 requires existing competitive database configuration');
const marketSchema=marketEnabled?(await Promise.all(['schema.sql','ownership.sql','match-proofs.sql','v45.sql'].map(name=>readFile(new URL('./v42/'+name,import.meta.url),'utf8')))).join('\n'):'';
const marketConfig=marketEnabled?JSON.parse(await readFile(new URL('./v42/config.json',import.meta.url),'utf8')):null;
const marketAssets=marketEnabled?Object.fromEntries(await Promise.all(['client.mjs','host-client.mjs','client.css','trace.mjs','rules.mjs','config.json','economy-config.mjs'].map(async name=>[name,await readFile(new URL('./v42/'+name,import.meta.url))]))):{};
const v40Html=competitiveEnabled?gameplayV41Html(decorateParity(decorateV40(basePlayable)),'48.8.1'):null;
const v42Html=marketEnabled?decorateV42(v40Html):null;
const competitiveCardHtml=competitiveEnabled&&!marketEnabled?decorateCards(v40Html):null;
const v40Assets=competitiveEnabled?Object.fromEntries(await Promise.all(['client.js','client.css','news.svg','parity.js'].map(async name=>[name,await readFile(new URL('./v40/'+name,import.meta.url))]))):{};
const pool=databaseURL?new Pool({connectionString:databaseURL,max:5,idleTimeoutMillis:30000,connectionTimeoutMillis:5000,statement_timeout:8000,query_timeout:10000,application_name:competitiveEnabled?'legacy27-v40':'legacy27-v39',...(testSchema?{options:'-c search_path='+testSchema}:{})}):null;
const log=(event,detail={})=>console.log(JSON.stringify({time:new Date().toISOString(),event,...detail}));
pool?.on('error',e=>log('db_idle_error',{code:e.code||'unknown'}));
let migrated=false, migrating=null, closing=false;
async function tx(fn){const c=await pool.connect();try{await c.query('BEGIN');const value=await fn(c);await c.query('COMMIT');return value;}catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}}
async function ready(){if(!pool||closing)return false;if(migrated)return true;if(!migrating)migrating=tx(async c=>{if(testSchema&&(await c.query('SELECT current_schema() AS name')).rows[0].name!==testSchema)throw Error('Isolated schema guard failed');await c.query('SELECT pg_advisory_xact_lock(270039)');await c.query(schema);if(competitiveEnabled)await c.query(competitiveSchema);if(marketEnabled){await c.query(marketSchema);await c.query(customizationSchema);await c.query(cosmeticsSchema);await c.query(seasonSchema);await initializeSeason(c);await c.query(pickSchema);}}).then(async()=>{if(marketHost){await marketHost.expireBatch(20);void marketHost.scheduleExpiry();await marketHost.startProofRecovery();log('v42_market_ready');}migrated=true;log('migration_ready');return true;}).catch(e=>{log('migration_error',{code:e.code||'unknown'});return false;}).finally(()=>{migrating=null;});return migrating;}
const hash=v=>createHash('sha256').update(v).digest('hex');
const hosting=hostConfig(),secure=hosting.secure;let localControl=null;
const releaseGate=createReleaseGate({code:process.env.LEGACY_RELEASE_CODE,secret:process.env.LEGACY_RELEASE_SECRET,secure:secure||(!testSchema&&process.env.RENDER==='true'),disabled:!!testSchema,publicOrigin:!testSchema&&(secure||process.env.RENDER==='true')?hosting.origin:null});
const cookieName=secure?'__Host-legacy27':'legacy27';
const cookie=(token,maxAge)=>cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secure?'; Secure':'');
function sessionToken(req){const value=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);return /^[a-f0-9]{64}$/.test(value||'')?value:null;}
async function account(req,identityOnly=false){const token=sessionToken(req);if(!token)return null;return (await pool.query('SELECT '+(identityOnly?'u.id,u.name':'u.id,u.name,c.revision,c.state')+' FROM legacy_sessions s JOIN legacy_users u ON u.id=s.user_id JOIN legacy_clubs c ON c.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>now()',[hash(token)])).rows[0]||null;}
const marketHost=marketEnabled?new MarketHost({pool,tx,source:original.toString('utf8'),config:marketConfig,seasonClock,pickClock,secret:deriveMarketSecret(process.env.LEGACY_RELEASE_SECRET),authority:async c=>{if(testSchema&&(await c.query('SELECT current_schema() AS name')).rows[0].name!==testSchema)throw Error('Isolated market guard failed');},log}):null;
const customization=marketEnabled?createCustomization({pool,catalog:originalCatalog(original.toString('utf8'))}):null;
const leaderboards=marketEnabled?createLeaderboards({pool,catalog:originalCatalog(original.toString('utf8')),marketConfig,config:leaderboardConfig,presence:id=>competitive?.gateway.registry.status(id).status||'offline'}):null;
const marketRouter=marketHost?createMarketRouter({store:marketHost,authenticate:async req=>{const a=await account(req,true);if(!a)return null;await marketHost.ensureClub(a.id);return a.id;},publicOrigin:testSchema?()=> 'http://127.0.0.1:'+server.address().port:hosting.origin,log}):null;
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
function send(res,status,body,type='text/plain; charset=utf-8',extra={}){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY',...extra});res.end(body);}
const json=(res,status,data,extra={})=>send(res,status,JSON.stringify(data),'application/json; charset=utf-8',extra);
function html(res,body,status=200,extra={}){send(res,status,body,'text/html; charset=utf-8',extra);}
function redirect(res,url,extra={}){send(res,303,'','text/plain; charset=utf-8',{Location:url,...extra});}
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
function loginPage(error='',status=''){return '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LEGACY 27 – Konto</title><style>body{background:#071723;color:#f4f9fb;font:16px system-ui;margin:0;padding:24px}main{max-width:480px;margin:6vh auto;background:#122536;padding:24px;border:1px solid #2c485a}h1{color:#4bf5e0}form{display:grid;gap:12px;margin:20px 0}label{display:grid;gap:5px}input,button{padding:12px;font:inherit;border:1px solid #456479;background:#102536;color:white}button{background:#4bf5e0;color:#06252c;font-weight:700;cursor:pointer}a{color:#4bf5e0}small{color:#9fb5c5}.err{color:#ffb5a9}</style></head><body><main><h1>LEGACY 27 '+(hosting.local?'V'+INFRA_VERSION:marketEnabled?'V46.2':competitiveEnabled?'V41':'V41 OFFLINE')+'</h1><p>Vereinskonto · Server-Speicherung</p>'+ (error?'<p class="err">'+esc(error)+'</p>':'')+(status?'<p>'+esc(status)+'</p>':'')+'<form method="post" action="/login"><label>Benutzername<input name="name" autocomplete="username" required maxlength="22"></label><label>Passwort<input name="password" type="password" autocomplete="current-password" required maxlength="128"></label><button>Anmelden</button></form><hr><form method="post" action="/register"><label>Neuer Benutzername<input name="name" autocomplete="username" required minlength="3" maxlength="22"></label><label>Neues Passwort<input name="password" type="password" autocomplete="new-password" required minlength="10" maxlength="128"></label><button>Registrieren</button></form><small>'+(marketEnabled?'Dein registrierter Verein nutzt serverseitige Speicherung und beide Transfermärkte. Der Gastmodus ohne Konto bleibt getrennt.':'Der Offline-Verein und das ursprüngliche Online-Testprofil sind getrennt. Offline-Matches bleiben browserseitig.')+'</small><p><a href="/offline">V41 ohne Konto spielen</a></p></main></body></html>';}
function sameOrigin(req){const origin=req.headers.origin;if(origin){try{const u=new URL(origin);if(localHostAllowed(req,hosting)&&(hosting.local?u.origin===hosting.origin:u.host===req.headers.host&&u.protocol===(secure?'https:':'http:')))return;}catch{}throw new HttpError(403,'Fremde Herkunft');}if(req.headers['sec-fetch-site']==='cross-site')throw new HttpError(403,'Fremde Herkunft');}
async function body(req,limit){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>limit)throw new HttpError(413,'Anfrage zu groß');chunks.push(chunk);}return Buffer.concat(chunks).toString('utf8');}
const attempts=new Map();
function limitAuth(req,name){const now=Date.now();if(attempts.size>5000)for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);const ip=authAddress(req,hosting);if(hosting.local&&name!=='@ip')limitAuth(req,'@ip');const key=hash(ip+'|'+name);let r=attempts.get(key);if(!r||r.until<now){if(attempts.size>=10000)throw new HttpError(429,'Zu viele Anfragen');r={count:0,until:now+60000};attempts.set(key,r);}if(++r.count>(name==='@ip'?24:8))throw new HttpError(429,'Zu viele Anmeldeversuche');}
let authActive=0;
async function derive(password,salt){if(authActive>=3)throw new HttpError(429,'Server ausgelastet');authActive++;try{return (await scrypt(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024})).toString('hex');}finally{authActive--;}}
async function newSession(c,id){const token=randomBytes(32).toString('hex');await c.query('INSERT INTO legacy_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval \'14 days\')',[hash(token),id]);if(marketHost)await grantFounding(c,id,marketHost.catalog,pickClock());return token;}
const integer=n=>Number.isSafeInteger(n)&&n>=0;
function validateSave(s){if(!s||typeof s!=='object'||Array.isArray(s)||s.version!==2||typeof s.clubName!=='string'||s.clubName.length>100||!integer(s.coins)||!integer(s.xp)||!Array.isArray(s.cards)||s.cards.length>30000||!Array.isArray(s.squad)||s.squad.length!==11||!s.settings||typeof s.settings!=='object')throw new HttpError(400,'Ungültiger V39-Spielstand');const ids=new Set();for(const c of s.cards){if(!c||typeof c.id!=='string'||c.id.length>120||typeof c.playerId!=='string'||c.playerId.length>120||ids.has(c.id))throw new HttpError(400,'Ungültige oder doppelte Karten-ID');ids.add(c.id);}const squad=s.squad.filter(x=>x!==null);if(squad.some(x=>!ids.has(x))||new Set(squad).size!==squad.length)throw new HttpError(400,'Ungültige Aufstellung');for(const k of ['matches','wins','draws','losses','goals','conceded'])if(!integer(s[k]))throw new HttpError(400,'Ungültige Statistik');}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function handle(req,res){const path=new URL(req.url,'http://localhost').pathname;const method=req.method;
 if(!localHostAllowed(req,hosting))return json(res,421,{error:'Unbekannter Host'});
 if(await releaseGate.handle(req,res,path))return;
 if(method==='GET'&&path==='/health/live')return json(res,200,{status:'ok',original:checksum});
 if(method==='GET'&&path==='/health'){try{if(!await ready())return json(res,503,{status:'not_ready',database:false});if(competitiveEnabled&&!await competitive.initialize())return json(res,503,{status:'not_ready',database:true,competitive:false});await pool.query('SELECT 1');return json(res,200,{status:'ok',database:true,version:hosting.local?'V'+INFRA_VERSION:marketEnabled?'V46.2':'V41',original:checksum});}catch{return json(res,503,{status:'not_ready',database:false});}}
 if(localControl?.locked)return json(res,503,{error:'Lokale Start- und Migrationspruefung'},{'Retry-After':'60'});
 if(localControl?.maintenance&&((method!=='GET'&&!['/api/v42/match-finish','/api/v42/match-checkpoint','/api/v42/reconcile','/logout'].includes(path))||path==='/'||path==='/game'))return json(res,503,{error:'Wartungsmodus – bestehende Online-Spiele laufen weiter'},{'Retry-After':'60'});
 if(marketEnabled&&['GET','PUT'].includes(method)&&path==='/api/v436/customization'){if(!await ready())return json(res,503,{error:'Personalisierung nicht verfügbar'});const a=await account(req,true);if(!a)return json(res,401,{error:'Anmeldung erforderlich'});if(method==='GET')return json(res,200,await customization.read(a.id));sameOrigin(req);if(!String(req.headers['content-type']||'').startsWith('application/json'))throw new HttpError(415,'JSON erforderlich');let payload;try{payload=JSON.parse(await body(req,8192));}catch(e){if(e.status)throw e;throw new HttpError(400,'Ungültiges JSON');}return json(res,200,await customization.save(a.id,payload?.config,payload?.revision));}
 if(marketEnabled&&method==='GET'&&path==='/api/v436/player-stats'){if(!await ready())return json(res,503,{error:'Statistik nicht verfügbar'});const a=await account(req,true);if(!a)return json(res,401,{error:'Anmeldung erforderlich'});return json(res,200,{rows:await customization.stats(a.id)});}
 if(marketEnabled&&method==='GET'&&path==='/v486/shop.mjs')return send(res,200,cosmeticShop,'text/javascript; charset=utf-8');
 if(marketEnabled&&method==='GET'&&path==='/v486/shop.css')return send(res,200,cosmeticCSS,'text/css; charset=utf-8');
 if(marketEnabled&&method==='GET'&&path==='/v486/catalog.mjs')return send(res,200,cosmeticCatalog,'text/javascript; charset=utf-8');
 if(marketEnabled&&method==='GET'&&path.startsWith('/v486/assets/')){const name=path.slice('/v486/assets/'.length);if(Object.hasOwn(cosmeticTextures,name))return send(res,200,cosmeticTextures[name],'image/webp',{'Cache-Control':'public, max-age=31536000, immutable'});}
 if(marketEnabled&&method==='GET'&&path.startsWith('/v436/')){const name=path.slice(6);if(Object.hasOwn(customizationAssets,name))return send(res,200,customizationAssets[name],name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8');}
 if(marketEnabled&&method==='GET'&&path==='/api/v435/leaderboards'){if(!await ready())return json(res,503,{error:'Bestenlisten nicht verfügbar'});const a=await account(req,true);if(!a)return json(res,401,{error:'Anmeldung erforderlich'});return json(res,200,await leaderboards.read(a.id,new URL(req.url,'http://localhost').searchParams));}
 if(marketEnabled&&method==='GET'&&path.startsWith('/v435/')){const name=path.slice(6);if(Object.hasOwn(leaderboardAssets,name))return send(res,200,leaderboardAssets[name],name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8');}
 if(marketEnabled&&path.startsWith('/api/v42/')){if(!await ready())return json(res,503,{error:'Market not ready'});if(await marketRouter(req,res))return;}
 if(method==='GET'&&marketEnabled&&path.startsWith('/v42/')){const name=path.slice(5);if(Object.hasOwn(marketAssets,name))return send(res,200,marketAssets[name],name.endsWith('.css')?'text/css; charset=utf-8':name.endsWith('.json')?'application/json; charset=utf-8':'text/javascript; charset=utf-8');}
 if(method==='GET'&&path.startsWith('/v434/')){const name=path.slice(6);if(name==='cards.css')return send(res,200,cardCSS,'text/css; charset=utf-8',{'Cache-Control':'public, max-age=86400'});if(Object.hasOwn(cardAssets,name))return send(res,200,cardAssets[name],'image/svg+xml',{'Cache-Control':'public, max-age=31536000, immutable'});}
 if(method==='GET'&&competitiveEnabled&&path.startsWith('/v40/')){const name=path.slice(5);if(Object.hasOwn(v40Assets,name))return send(res,200,v40Assets[name],{'client.js':'text/javascript; charset=utf-8','parity.js':'text/javascript; charset=utf-8','client.css':'text/css; charset=utf-8','news.svg':'image/svg+xml'}[name]);}
 if(method==='GET'&&path==='/offline')return html(res,playable);
 if(method==='GET'&&path==='/bridge.js')return send(res,200,bridge,'text/javascript; charset=utf-8');
 if(method==='GET'&&path==='/'){if(!pool)return html(res,playable);if(!await ready())return html(res,loginPage('Datenbank derzeit nicht erreichbar. Offline-Modus ist verfügbar.'),503);const a=await account(req,true);return a?redirect(res,'/game'):html(res,loginPage());}
 if(!await ready())throw new HttpError(503,'Datenbank derzeit nicht verfügbar');
 if(method==='POST')sameOrigin(req);if(method==='PUT')sameOrigin(req);
 if(method==='GET'&&path==='/account'){const a=await account(req,true);return a?html(res,'<!doctype html><meta charset="utf-8"><h1>LEGACY 27</h1><p>Angemeldet als '+esc(a.name)+'</p><p><a href="/game">Zum Spiel</a></p><form method="post" action="/logout"><button>Abmelden</button></form>'):html(res,loginPage());}
 if(method==='POST'&&(path==='/register'||path==='/login')){const form=new URLSearchParams(await body(req,4096));const name=(form.get('name')||'').trim().normalize('NFKC');const password=form.get('password')||'';const key=name.toLowerCase();limitAuth(req,key);if(!/^[\p{L}\p{N}_ -]{3,22}$/u.test(name)||password.length<10||password.length>128)return html(res,loginPage('Benutzername (3–22 Zeichen) und Passwort (10–128 Zeichen) erforderlich.'),400);
 let token;if(path==='/register'){const id=randomUUID(),salt=randomBytes(32).toString('hex'),passwordHash=await derive(password,salt);try{token=await tx(async c=>{await c.query('INSERT INTO legacy_users(id,name,name_key,salt,password_hash) VALUES($1,$2,$3,$4,$5)',[id,name,key,salt,passwordHash]);await c.query('INSERT INTO legacy_clubs(user_id) VALUES($1)',[id]);return newSession(c,id);});}catch(e){if(e.code==='23505')return html(res,loginPage('Benutzername bereits vergeben.'),409);throw e;}}else{const u=(await pool.query('SELECT id,salt,password_hash FROM legacy_users WHERE name_key=$1',[key])).rows[0];const candidate=await derive(password,u?.salt||'0'.repeat(64));if(!u||!timingSafeEqual(Buffer.from(candidate,'hex'),Buffer.from(u.password_hash,'hex')))return html(res,loginPage('Benutzername oder Passwort falsch.'),401);token=await tx(c=>newSession(c,u.id));}return redirect(res,'/game',{'Set-Cookie':cookie(token,1209600)});}
 if(method==='POST'&&path==='/logout'){const token=sessionToken(req);if(token)await pool.query('DELETE FROM legacy_sessions WHERE token_hash=$1',[hash(token)]);return redirect(res,'/',{'Set-Cookie':cookie('',0)});}
 if(method==='GET'&&path==='/game'){const a=await account(req,!!marketHost);if(!a)return redirect(res,'/');if(marketHost)await tx(c=>grantFounding(c,a.id,marketHost.catalog,pickClock()));const marketState=marketHost?await marketHost.clubView(a.id):null;const boot=JSON.stringify({id:a.id,name:a.name,revision:marketState?.revision??Number(a.revision),state:marketState?.state??a.state,market:!!marketHost,locked:marketState?.locked||[]}).replace(/</g,'\\u003c');const tag='<script>window.__legacyBoot='+boot+';</script><script src="/bridge.js"></script>';const source=v42Html||competitiveCardHtml||playable;const marker='</head>';if(!source.includes(marker))throw new Error('HTML marker missing');return html(res,source.replace(marker,()=>tag+marker));}
 if(method==='PUT'&&path==='/api/save'){const a=await account(req,true);if(!a)throw new HttpError(401,'Anmeldung abgelaufen');if(!String(req.headers['content-type']||'').startsWith('application/json'))throw new HttpError(415,'JSON erforderlich');let payload;try{payload=JSON.parse(await body(req,2*1024*1024));}catch(e){if(e.status)throw e;throw new HttpError(400,'Ungültiges JSON');}const {operationId,revision,state}=payload||{};if(!uuid.test(operationId||'')||!integer(revision))throw new HttpError(400,'Ungültige Revision');validateSave(state);const requestHash=hash(JSON.stringify({revision,state}));if(marketHost)await marketHost.ensureClub(a.id);const result=await tx(async c=>{if(marketHost)await marketHost.lock(c);const row=(await c.query('SELECT revision,state FROM legacy_clubs WHERE user_id=$1 FOR UPDATE',[a.id])).rows[0];const old=(await c.query('SELECT request_hash,revision FROM legacy_save_ops WHERE user_id=$1 AND operation_id=$2',[a.id,operationId])).rows[0];if(old){if(old.request_hash!==requestHash)throw new HttpError(409,'Vorgangs-ID bereits verwendet');return {revision:Number(old.revision),duplicate:true};}if(Number(row.revision)!==revision)throw new HttpError(409,'Spielstand wurde auf einem anderen Gerät geändert');let next=state;if(marketHost){try{next=await marketHost.saveMetadata(c,a.id,row.state,state);}catch{throw new HttpError(409,'V42: Wirtschaftliche Änderungen müssen serverseitig durchgeführt werden.');}}const updated=(await c.query('UPDATE legacy_clubs SET revision=revision+1,state=$2::jsonb,updated_at=now() WHERE user_id=$1 RETURNING revision',[a.id,JSON.stringify(next)])).rows[0];await c.query('INSERT INTO legacy_save_ops(user_id,operation_id,request_hash,revision) VALUES($1,$2,$3,$4)',[a.id,operationId,requestHash,updated.revision]);return {revision:Number(updated.revision),...(marketHost?{state:next}:{})};});return json(res,200,result);}
 return json(res,404,{error:'Nicht gefunden'});
}
const server=http.createServer((req,res)=>{handle(req,res).catch(e=>{if(!e.status)log('request_error',{code:e.code||'unknown',path:String(req.url).split('?')[0].slice(0,100)});if(!res.headersSent)json(res,e.status||503,{error:e.status?e.message:'Server vorübergehend nicht verfügbar'});else res.end();});});
let competitive=null;
if(competitiveEnabled){competitive=installCompetitive({server,pool,tx,ready,sameOrigin,original:original.toString('utf8'),log,minutes:testSchema && process.env.V475_FULL_MATCHES!=='1' ? .06 : 2,releaseAllowed:req=>!localControl?.locked&&releaseGate.authorized(req),customization,economyRewards:marketEnabled,authenticate:async req=>{const token=sessionToken(req);if(!token)return null;return (await pool.query('SELECT u.id,u.name FROM legacy_sessions s JOIN legacy_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',[hash(token)])).rows[0]||null;}});}else server.on('upgrade',(req,socket)=>{socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');});
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(Number(process.env.PORT||3000),hosting.bind,()=>{log('server_listening',{databaseConfigured:!!pool,competitiveEnabled,releaseLocked:!testSchema&&Date.now()<RELEASE_AT,releaseBypassConfigured:releaseGate.configured,port:server.address().port,original:checksum});if(pool)void ready();});
let shutdown=false;async function stop(signal){if(shutdown)return;shutdown=true;closing=true;competitive?.close();marketHost?.close();log('shutdown',{signal});const timeout=setTimeout(()=>process.exit(1),10000);timeout.unref();server.close(async()=>{try{await pool?.end();clearTimeout(timeout);process.exit(0);}catch{process.exit(1);}});server.closeIdleConnections?.();}
if(hosting.local)localControl=attachLocalControl({cfg:hosting,server,pool,gateway:competitive.gateway,stop,log});
process.on('SIGTERM',()=>void stop('SIGTERM'));process.on('SIGINT',()=>void stop('SIGINT'));
