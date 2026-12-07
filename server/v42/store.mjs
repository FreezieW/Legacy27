import {randomUUID,createHash,createHmac} from 'node:crypto';
import {quote,offlineQuote,limits,quicksellValue,net,increment,validateOffer,cardKind,quality,eligible,assertLockedSave,matches} from './rules.mjs';
import {availability} from './economy-config.mjs';
import {assertRegistryOwnership,transferRegistry,retireRegistry,registerMint} from './ownership.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const reject=m=>{throw Error(m);};
const n=v=>Number(v);
const coin=(s,d)=>{const x=s.coins+d;if(!Number.isSafeInteger(x)||x<0)reject('Insufficient coins or invalid balance');s.coins=x;};
const owner=(s,id)=>s.cards.find(c=>c.id===id);
export class MarketStore{
 // A trusted economy integration is required, not the existing client-trusted save API.
 constructor({pool,tx,catalog,config,secret,authority}){
  if(typeof authority!=='function'||typeof secret!=='string'||secret.length<32)reject('Trusted economy and stable offline secret required');
  Object.assign(this,{pool,tx,catalog,config,secret,authority});
 }
 async lock(c){await this.authority(c);await c.query('SELECT pg_advisory_xact_lock(270042)');}
 async clubs(c,ids){
  const unique=[...new Set(ids.filter(Boolean))].sort();
  const r=await c.query('SELECT user_id,state FROM legacy_clubs WHERE user_id=ANY($1::uuid[]) ORDER BY user_id FOR UPDATE',[unique]);
  if(r.rows.length!==unique.length||r.rows.some(x=>!x.state||!Array.isArray(x.state.cards)||!Number.isSafeInteger(x.state.coins)))reject('Club unavailable');
  return new Map(r.rows.map(x=>[x.user_id,x.state]));
 }
 async persist(c,clubs){for(const [id,s] of clubs)await c.query('UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1',[id,JSON.stringify(s)]);}
 async operation(user,op,request,fn){
  if(!uuid.test(user)||!uuid.test(op))reject('Invalid operation');
  return this.tx(async c=>{
   await this.lock(c);
   const hash=createHash('sha256').update(JSON.stringify(request)).digest('hex');
   const old=(await c.query('SELECT request_hash,response FROM legacy_v42_operations WHERE user_id=$1 AND operation_id=$2',[user,op])).rows[0];
   if(old){if(old.request_hash==='v43.2:cancelled')reject('Operation cancelled');if(old.request_hash!==hash)reject('Operation ID reused');return old.response;}
   const response=await fn(c);
   await c.query('INSERT INTO legacy_v42_operations(user_id,operation_id,request_hash,response) VALUES($1,$2,$3,$4::jsonb)',[user,op,hash,JSON.stringify(response)]);
   return response;
  });
 }
 // Resolve uncertainty using the same transaction lock as every economic write.
 // A cancelled ID cannot execute later, even if a delayed original request arrives.
 async reconcileOperation(user,op){
  if(!uuid.test(user)||!uuid.test(op))reject('Invalid operation');
  return this.tx(async c=>{
   await this.lock(c);
   const row=(await c.query('SELECT request_hash,response FROM legacy_v42_operations WHERE user_id=$1 AND operation_id=$2',[user,op])).rows[0];
   if(row)return row.request_hash==='v43.2:cancelled'?{status:'cancelled'}:{status:'committed',receipt:row.response};
   await c.query('INSERT INTO legacy_v42_operations(user_id,operation_id,request_hash,response) VALUES($1,$2,$3,$4::jsonb)',[user,op,'v43.2:cancelled','{}']);
   return {status:'cancelled'};
  });
 }
 player(id){const p=this.catalog.byId.get(id);if(!p)reject('Unknown card');return p;}
 async locked(c,user){return new Set((await c.query("SELECT card_id FROM legacy_v42_auctions WHERE seller=$1 AND status='active'",[user])).rows.map(x=>x.card_id));}
 async guardSave(c,user,before,after){await this.lock(c);assertLockedSave(before,after,await this.locked(c,user));}
 async inventory(user){
  return this.tx(async c=>{await this.lock(c);const clubs=await this.clubs(c,[user]);const s=clubs.get(user),locked=await this.locked(c,user);const verified=new Set((await c.query('SELECT instance_id FROM legacy_v42_instances WHERE owner_id=$1 AND tradeable AND retired_at IS NULL',[user])).rows.map(x=>x.instance_id));return {cards:eligible(s,locked).filter(card=>verified.has(card.instanceId)&&this.catalog.byId.has(card.playerId)).map(card=>({...card,priceLimits:limits(this.player(card.playerId),this.config)})),locked:[...locked],coins:s.coins,total:s.cards.length};});
 }
 async list(user,op,cardId,start,buy,hours){
  return this.operation(user,op,['list',cardId,start,buy,hours],async c=>{
   const clubs=await this.clubs(c,[user]),s=clubs.get(user),card=owner(s,cardId);
   if(!card||card.tradeable!==true||!uuid.test(card.instanceId||'')||s.squad.includes(cardId)||(await this.locked(c,user)).has(cardId))reject('Card unavailable, untradeable, in squad or already listed');
   await assertRegistryOwnership(c,user,card);
   const p=this.player(card.playerId);if(p.rarity==='pro')reject('Untradeable catalog card');
   validateOffer(p,start,buy,hours,this.config);const id=randomUUID();
   await c.query("INSERT INTO legacy_v42_auctions(id,seller,instance_id,card_id,card,player_id,player_name,quality,kind,position,nation,league,club,rating,start_price,buy_price,ends_at) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,clock_timestamp()+$17*interval '1 hour')",[id,user,card.instanceId,cardId,JSON.stringify(card),p.id,[p.first,p.last].join(' '),quality(p),cardKind(p),p.pos,p.nation||'',p.league||'',p.club||'',p.ovr,start,buy,hours]);
   return {id,status:'active',net:net(buy,this.config)};
  });
 }
 async auction(c,id){if(!uuid.test(id))reject('Invalid auction');const a=(await c.query('SELECT *,ends_at>clock_timestamp() AS open FROM legacy_v42_auctions WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!a)reject('Unknown auction');return a;}
 async active(c,id,user){const a=await this.auction(c,id);if(a.status!=='active'||!a.open||a.seller===user)reject('Auction unavailable');return a;}
 async bid(user,op,id,amount){
  return this.operation(user,op,['bid',id,amount],async c=>{
   const a=await this.active(c,id,user),high=n(a.high_bid),minimum=high?high+increment(high):n(a.start_price);
   if(!Number.isSafeInteger(amount)||amount<minimum||amount>=n(a.buy_price))reject('Invalid bid');
   const clubs=await this.clubs(c,[user,a.high_bidder]);
   if(a.high_bidder)coin(clubs.get(a.high_bidder),high);
   coin(clubs.get(user),-amount);await this.persist(c,clubs);
   await c.query('UPDATE legacy_v42_auctions SET high_bid=$2,high_bidder=$3,bid_count=bid_count+1 WHERE id=$1',[id,amount,user]);
   await c.query('INSERT INTO legacy_v42_candidates(user_id,auction_id,last_bid) VALUES($1,$2,$3) ON CONFLICT(user_id,auction_id) DO UPDATE SET last_bid=EXCLUDED.last_bid,watching=true',[user,id,amount]);
   return {id,status:'highest',amount};
  });
 }
 async settle(c,a,buyer,price,isBuy){
  const clubs=await this.clubs(c,[a.seller,buyer,a.high_bidder]),seller=clubs.get(a.seller),recipient=clubs.get(buyer),card=owner(seller,a.card_id);
  if(!card||card.instanceId!==a.instance_id||card.playerId!==a.player_id||card.tradeable!==true||seller.squad.includes(card.id)||recipient.cards.some(x=>x.instanceId===card.instanceId||x.id===card.instanceId))reject('Inventory integrity conflict');
  if(isBuy){if(a.high_bidder)coin(clubs.get(a.high_bidder),n(a.high_bid));coin(recipient,-price);}
  await transferRegistry(c,a.seller,buyer,card);
  const proceeds=net(price,this.config);coin(seller,proceeds);
  seller.cards=seller.cards.filter(x=>x.id!==card.id);
  recipient.cards.push({...card,id:card.instanceId});
  await this.persist(c,clubs);
  await c.query("UPDATE legacy_v42_auctions SET status='sold',buyer=$2,sale_price=$3,seller_net=$4,sale_kind=$5,settled_at=clock_timestamp() WHERE id=$1 AND status='active'",[a.id,buyer,price,proceeds,isBuy?'buy':'auction']);
  await c.query('INSERT INTO legacy_v42_candidates(user_id,auction_id,watching) VALUES($1,$2,true) ON CONFLICT(user_id,auction_id) DO UPDATE SET watching=true',[buyer,a.id]);
  const range=limits(this.player(a.player_id),this.config);
  if(price>=range.max*.9||price<=range.min*1.1)await c.query("INSERT INTO legacy_v42_audit(auction_id,event,price) VALUES($1,'price_boundary',$2)",[a.id,price]);
  return {id:a.id,status:'sold',price,proceeds};
 }
 async buy(user,op,id){return this.operation(user,op,['buy',id],async c=>{const a=await this.active(c,id,user);return this.settle(c,a,user,n(a.buy_price),true);});}
 async cancel(user,op,id){return this.operation(user,op,['cancel',id],async c=>{const a=await this.auction(c,id);if(a.seller!==user||a.status!=='active'||!a.open||a.high_bidder)reject('Cannot cancel');await c.query("UPDATE legacy_v42_auctions SET status='cancelled',settled_at=clock_timestamp() WHERE id=$1",[id]);return {id,status:'cancelled'};});}
 async expireBatch(limit=20){
  if(!Number.isInteger(limit)||limit<1||limit>100)reject('Invalid batch size');
  return this.tx(async c=>{await this.lock(c);const rows=(await c.query("SELECT * FROM legacy_v42_auctions WHERE status='active' AND ends_at<=clock_timestamp() ORDER BY ends_at,id LIMIT $1 FOR UPDATE",[limit])).rows;
   for(const a of rows){if(a.high_bidder)await this.settle(c,a,a.high_bidder,n(a.high_bid),false);else await c.query("UPDATE legacy_v42_auctions SET status='expired',settled_at=clock_timestamp() WHERE id=$1",[a.id]);}
   return rows.length;
  });
 }
 async watch(user,op,id,watching){return this.operation(user,op,['watch',id,watching],async c=>{await this.auction(c,id);await c.query('INSERT INTO legacy_v42_candidates(user_id,auction_id,watching) VALUES($1,$2,$3) ON CONFLICT(user_id,auction_id) DO UPDATE SET watching=EXCLUDED.watching',[user,id,watching===true]);return {id,watching:watching===true};});}
 async candidates(user,page=0){
  if(!Number.isSafeInteger(page)||page<0||page>10000)reject('Invalid page');
  const r=await this.pool.query("SELECT a.id,a.player_id,a.start_price,a.high_bid,a.buy_price,a.ends_at,a.bid_count,a.status,a.sale_price,a.settled_at,count(*) OVER() AS total,c.last_bid,c.watching,a.seller=$1 AS own,CASE WHEN a.status='sold' AND a.buyer=$1 THEN 'won' WHEN a.status='sold' AND c.last_bid>0 AND a.sale_kind='auction' THEN 'lost' WHEN a.status='sold' THEN 'bought_by_other' WHEN a.status IN ('expired','cancelled') THEN 'expired' WHEN a.high_bidder=$1 THEN 'highest' WHEN c.last_bid>0 THEN 'outbid' ELSE 'watching' END AS own_status FROM legacy_v42_candidates c JOIN legacy_v42_auctions a ON a.id=c.auction_id WHERE c.user_id=$1 AND (c.watching OR c.last_bid>0) ORDER BY a.started_at DESC,a.id LIMIT $2 OFFSET $3",[user,this.config.pageSize,page*this.config.pageSize]);return r.rows;
 }
 async transferList(user,page=0,category='all'){if(!Number.isSafeInteger(page)||page<0||page>10000)reject('Invalid page');const condition=category==='active'?" AND status='active'":category==='sold'?" AND status='sold'":category==='expired'?" AND status IN ('expired','cancelled')":'';return (await this.pool.query('SELECT id,card_id,player_id,start_price,high_bid,buy_price,ends_at,bid_count,status,sale_price,seller_net,settled_at,count(*) OVER() AS total FROM legacy_v42_auctions WHERE seller=$1 AND NOT seller_hidden'+condition+' ORDER BY started_at DESC,id LIMIT $2 OFFSET $3',[user,this.config.pageSize,page*this.config.pageSize])).rows;}
 async search(f={},page=0,sort='price',user=null){
  if(!Number.isSafeInteger(page)||page<0||page>10000)reject('Invalid page');
  const where=["status='active'","ends_at>clock_timestamp()"],args=[];
  const add=(sql,v)=>{args.push(v);where.push(sql.replace('?', '$'+args.length));};
  if(f.name)add("strpos(lower(player_name),lower(?))>0",String(f.name).slice(0,120));if(f.playerId)add('player_id=?',String(f.playerId).slice(0,120));
  for(const [key,col] of [['quality','quality'],['type','kind'],['position','position'],['nation','nation'],['league','league'],['club','club']])if(f[key])add('lower('+col+')=lower(?)',String(f[key]).slice(0,120));
  for(const [key,col,operator] of [['minRating','rating','>='],['maxRating','rating','<='],['minBid','start_price','>='],['maxBid','start_price','<='],['minBuy','buy_price','>='],['maxBuy','buy_price','<=']])if(f[key]!==undefined&&f[key]!==''&&f[key]!==null){const v=Number(f[key]);if(!Number.isSafeInteger(v)||v<0)reject('Invalid filter');add(col+operator+'?',v);}
  const orders={price:'buy_price ASC',priceDesc:'buy_price DESC',rating:'rating DESC',time:'ends_at ASC'};const order=Object.hasOwn(orders,sort)?orders[sort]:orders.price;
  const sql=' FROM legacy_v42_auctions WHERE '+where.join(' AND ');
  const count=n((await this.pool.query('SELECT count(*) AS n'+sql,args)).rows[0].n);
  args.push(this.config.pageSize,page*this.config.pageSize);const lim=args.length-1,off=args.length;
  let fields='id,player_id,start_price,high_bid,buy_price,ends_at,bid_count,rating';
  if(user){if(!uuid.test(user))reject('Invalid user');args.push(user);const u='$'+args.length;fields+=',seller='+u+' AS own,(SELECT last_bid FROM legacy_v42_candidates c WHERE c.user_id='+u+' AND c.auction_id=legacy_v42_auctions.id) AS last_bid,CASE WHEN high_bidder='+u+" THEN 'highest' WHEN EXISTS(SELECT 1 FROM legacy_v42_candidates c WHERE c.user_id="+u+" AND c.auction_id=legacy_v42_auctions.id AND c.last_bid>0) THEN 'outbid' WHEN EXISTS(SELECT 1 FROM legacy_v42_candidates c WHERE c.user_id="+u+" AND c.auction_id=legacy_v42_auctions.id AND c.watching) THEN 'watching' ELSE '' END AS own_status";}
  const rows=(await this.pool.query('SELECT '+fields+sql+' ORDER BY '+order+',id LIMIT $'+lim+' OFFSET $'+off,args)).rows;
  return {rows,count,page};
 }
 async hide(user,op,id){return this.operation(user,op,['hide',id],async c=>{const a=await this.auction(c,id);if(a.seller!==user||a.status==='active')reject('Cannot hide');await c.query('UPDATE legacy_v42_auctions SET seller_hidden=true WHERE id=$1',[id]);return {id,hidden:true};});}
 async quicksell(user,op,id){return this.operation(user,op,['quicksell',id],async c=>{const clubs=await this.clubs(c,[user]),s=clubs.get(user),card=owner(s,id);if(!card||card.tradeable!==true||s.squad.includes(id)||(await this.locked(c,user)).has(id))reject('Card unavailable');await retireRegistry(c,user,card);const price=quicksellValue(this.player(card.playerId),this.config,card);s.cards=s.cards.filter(x=>x.id!==id);coin(s,price);await this.persist(c,clubs);return {id,price};});}
 async cycle(c){return n((await c.query('SELECT floor(extract(epoch from clock_timestamp())*1000/$1)::bigint AS cycle',[this.config.cycleMs])).rows[0].cycle);}
 offlineOffers(user,cycle){
  const hash=id=>createHmac('sha256',this.secret).update(user+'|'+cycle+'|'+id).digest('hex');
  return [...this.catalog.byId.values()].filter(p=>p.tradeable!==false&&!p.totwNumber&&availability(p).active&&availability(p).channels.includes('market')).map(p=>({p,key:hash(p.id)})).sort((a,b)=>a.key.localeCompare(b.key)||a.p.id.localeCompare(b.p.id)).slice(0,this.config.offerCount).map(({p})=>({playerId:p.id,buyPrice:offlineQuote(p,this.config)}));
 }
 async offlineSearch(user,f={},page=0,sort='price'){
  if(!Number.isSafeInteger(page)||page<0||page>10000)reject('Invalid page');
  return this.tx(async c=>{await this.lock(c);const cycle=await this.cycle(c),bought=new Set((await c.query('SELECT player_id FROM legacy_v42_offline_purchases WHERE user_id=$1 AND cycle=$2',[user,cycle])).rows.map(x=>x.player_id));const rows=this.offlineOffers(user,cycle).filter(o=>(!f.playerId||o.playerId===f.playerId)&&matches(this.player(o.playerId),o,f)).map(o=>({...o,bought:bought.has(o.playerId)}));rows.sort((a,b)=>sort==='rating'?this.player(b.playerId).ovr-this.player(a.playerId).ovr:sort==='priceDesc'?b.buyPrice-a.buyPrice:a.buyPrice-b.buyPrice);return {cycle,nextRotationAt:(cycle+1)*this.config.cycleMs,rows:rows.slice(page*this.config.pageSize,(page+1)*this.config.pageSize),count:rows.length,page};});
 }
 async offlineBuy(user,op,cycle,id){
  return this.operation(user,op,['offlineBuy',cycle,id],async c=>{
   if(cycle!==await this.cycle(c))reject('Offer expired');
   const offer=this.offlineOffers(user,cycle).find(x=>x.playerId===id);if(!offer)reject('Unknown offline offer');
   const clubs=await this.clubs(c,[user]),s=clubs.get(user),p=this.player(id),instanceId=randomUUID();
   await c.query('INSERT INTO legacy_v42_offline_purchases(user_id,cycle,player_id,instance_id,price) VALUES($1,$2,$3,$4,$5)',[user,cycle,id,instanceId,offer.buyPrice]);
   coin(s,-offer.buyPrice);const card={id:instanceId,instanceId,playerId:id,type:p.type||'common',tradeable:true,games:0,goals:0,assists:0};await registerMint(c,user,card);s.cards.push(card);s.activity={...s.activity,marketBuys:Number(s.activity?.marketBuys||0)+1};await this.persist(c,clubs);return {instanceId,price:offer.buyPrice};
  });
 }
}
