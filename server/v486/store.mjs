import {OFFERS,offer,requiredOffers} from './catalog.mjs';
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export async function owned(c,user){
 const {rows}=await c.query('SELECT offer_id FROM legacy_v486_cosmetics WHERE user_id=$1 ORDER BY offer_id',[user]);
 return rows.map(r=>r.offer_id);
}
export async function cosmeticsView(c,user){
 const ids=new Set(await owned(c,user));
 return {offers:Object.entries(OFFERS).map(([id,o])=>({id,...o,owned:ids.has(id)})),owned:[...ids]};
}
// Must run inside MarketStore.operation, which holds the shared economy advisory
// lock and writes an idempotency receipt in the same PostgreSQL transaction.
export async function buyCosmetic(store,c,user,clubs,id){
 const o=offer(id);if(!o)fail('Unbekannter Kosmetikartikel');
 const state=clubs.get(user);
 if(!state||!Number.isSafeInteger(state.coins)||state.coins<0)fail('Ungültiger Kontostand');
 const already=(await c.query('SELECT 1 FROM legacy_v486_cosmetics WHERE user_id=$1 AND offer_id=$2',[user,id])).rowCount;
 if(already)return {id,owned:true,duplicate:true,charged:0,message:'Bereits im Besitz'};
 if(state.coins<o.price)fail('Nicht genügend Coins',409);
 const inserted=await c.query('INSERT INTO legacy_v486_cosmetics(user_id,offer_id,price) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING offer_id',[user,id,o.price]);
 if(!inserted.rowCount)return {id,owned:true,duplicate:true,charged:0,message:'Bereits im Besitz'};
 state.coins-=o.price;await store.persist(c,clubs);
 return {id,owned:true,duplicate:false,charged:o.price,message:o.name+' freigeschaltet'};
}
export async function assertOwnedConfig(c,user,config){
 const required=requiredOffers(config);if(!required.length)return;
 const ids=new Set(await owned(c,user));if(required.some(id=>!ids.has(id)))fail('Kosmetikartikel nicht im Besitz',403);
}
