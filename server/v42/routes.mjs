// Market router adapter. Mount only after authoritative economy integration and release-gate checks.
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const errors=new Set(['Unbekannter Kosmetikartikel','Ungültiger Kontostand','Nicht genügend Coins','Player Pick unavailable or already redeemed','Season action unavailable','Invalid operation','Operation ID reused','Operation cancelled','Club unavailable','Unknown card','Card unavailable, untradeable, in squad or already listed','Untradeable catalog card','Invalid offer price or duration','Invalid auction','Unknown auction','Auction unavailable','Invalid bid','Insufficient coins or invalid balance','Inventory integrity conflict','Cannot cancel','Cannot hide','Card unavailable','Offer expired','Unknown offline offer','Invalid page','Invalid filter','Invalid user','Listed card locked','Unverified card ownership','Invalid economy action','Pack unavailable: catalog conflicts','Internal economy action','Invalid match settings','Invalid match trace','Unknown match proof','Match proof expired or abandoned','Match verification busy; retry the saved trace','Match verification timed out; retry saved trace','Invalid match trace length or elapsed time','Match did not complete','Match reward processing; retry saved trace','Match proof could not be verified']);
async function readJson(req,limit=16384){
 let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>limit)throw Error('Invalid operation');chunks.push(chunk);}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('Invalid operation');}
}
export function createMarketRouter({store,authenticate,publicOrigin,log=()=>{}}){
 if(!store||typeof authenticate!=='function'||!['string','function'].includes(typeof publicOrigin))throw Error('Missing market host');
 const budgets=new Map();
 function rate(user,write,checkpoint=false){
  const key=user+(checkpoint?':checkpoint':write?':w':':r'),now=Date.now();
  if(budgets.size>2000)for(const [k,v] of budgets)if(v.until<=now)budgets.delete(k);
  let b=budgets.get(key);if(!b||b.until<=now){if(budgets.size>=4000)return false;b={until:now+60000,count:0};budgets.set(key,b);}
  return ++b.count<=(checkpoint?20:write?30:90);
 }
 const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));return true;};
 return async function route(req,res){
  const url=new URL(req.url,'http://localhost');if(!url.pathname.startsWith('/api/v42/'))return false;
  const action=url.pathname.slice('/api/v42/'.length),write=req.method==='POST',started=performance.now();
  try{
   if(!write&&req.method!=='GET')return send(res,405,{error:'Method not allowed'});
   if(write&&(req.headers.origin!==(typeof publicOrigin==='function'?publicOrigin(req):publicOrigin)||req.headers['sec-fetch-site']==='cross-site'||!String(req.headers['content-type']||'').startsWith('application/json')))return send(res,403,{error:'Forbidden origin'});
   const user=await authenticate(req);if(!idPattern.test(user||''))return send(res,401,{error:'Login required'});
   if(!rate(user,write,action==='match-checkpoint'))return send(res,429,{error:'Too many requests'});
   let result;
   if(!write){
    const params=Object.fromEntries(url.searchParams),page=Number(params.page||0),sort=params.sort||'price';
    if(action==='search')result=await store.search(params,page,sort,user);
    else if(action==='offline')result=await store.offlineSearch(user,{},0,'price');
    else if(action==='inventory')result=await store.inventory(user);
    else if(action==='club')result=await store.clubView(user);
    else if(action==='match-status')result=await store.matchStatus(user,params.id);
    else if(action==='pack-odds')result=store.economy.packOdds();
    else if(action==='season')result=await store.seasonView(user);
    else if(action==='picks')result=await store.pickView(user);
    else if(action==='candidates'||action==='transfers'){const rows=action==='candidates'?await store.candidates(user,page):await store.transferList(user,page,params.category);result={rows,count:Number(rows[0]?.total||0),page};}
    else return send(res,404,{error:'Not found'});
   }else{
    const b=await readJson(req,action==='match-finish'?3*1024*1024:action==='match-checkpoint'?256*1024:16384);if(!b||typeof b!=='object'||Array.isArray(b)||!idPattern.test(b.op||''))throw Error('Invalid operation');
    if(action==='reconcile')result=await store.reconcileOperation(user,b.op);
    else if(action==='list')result=await store.list(user,b.op,b.cardId,b.start,b.buy,b.hours);
    else if(action==='bid')result=await store.bid(user,b.op,b.id,b.amount);
    else if(action==='buy')result=await store.buy(user,b.op,b.id);
    else if(action==='cancel')result=await store.cancel(user,b.op,b.id);
    else if(action==='watch')result=await store.watch(user,b.op,b.id,b.watching===true);
    else if(action==='hide')result=await store.hide(user,b.op,b.id);
    else if(action==='offline-buy')result=await store.offlineBuy(user,b.op,b.cycle,b.playerId);
    else if(action==='quicksell')result=await store.quicksell(user,b.op,b.id);
    else if(action==='economy')result=await store.economyAction(user,b.op,b.action,b.args||{});
    else if(action==='match-start'){if(b.engineVersion!=='48.8.1')return send(res,409,{error:'Neue Gameplay-Version verfügbar. Bitte lade die Seite neu.'});result=await store.matchStart(user,b.op,b.mode,b.club);}
    else if(action==='match-finish')result=await store.matchFinish(user,b.id,b.trace);
    else if(action==='match-checkpoint')result=await store.checkpoint(user,b.id,b.offset,b.trace);
    else return send(res,404,{error:'Not found'});
   }
   return send(res,200,{...result,serverNow:['season','picks'].includes(action)?result.serverNow:Date.now()});
  }catch(e){
   if(e?.code==='23505')return send(res,409,{error:'Offer already purchased or listed'});
   if(e.name==='LineupError'||errors.has(e.message)||e.message.startsWith('81+ Upgrade:'))return send(res,409,{error:e.message});
   // Route and error class only, no SQL parameters, user IDs, credentials or payloads.
   const routeName=/^(search|offline|inventory|club|season|picks|pack-odds|candidates|transfers|list|bid|buy|cancel|watch|hide|offline-buy|quicksell|economy|match-start|match-finish|match-checkpoint|match-status|reconcile)$/.test(action)?action:'unknown';
   const kind=['ReferenceError','TypeError','RangeError','SyntaxError'].includes(e?.name)?e.name:'Error';
   const missing=kind==='ReferenceError'?String(e.message).match(/^([A-Za-z_$][\w$]{0,80}) is not defined$/)?.[1]:undefined;
   log('v42_market_error',{route:routeName,method:req.method,kind,code:/^[A-Z0-9_]{1,32}$/.test(String(e?.code||''))?String(e.code):'unknown',...(missing?{missing}:{})});
   return send(res,503,{error:['search','offline','inventory','candidates','transfers'].includes(action)?'Market temporarily unavailable':'Serveraktion derzeit nicht verfügbar',retryable:true});
  }finally{const ms=Math.round(performance.now()-started);if(['match-start','match-finish','club','season','pack-odds','offline','search','inventory'].includes(action)&&(ms>=250||action==='match-finish'||action==='match-start'))log('v4661_api',{route:action,ms,status:res.statusCode});}
 };
}
