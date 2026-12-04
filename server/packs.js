import {randomUUID} from 'node:crypto';
import {STORE_PACKS,PACKS,packInfo,drawPack,quickSell,cardIdentity,VERSION} from './pack-probabilities.js';
import {lockEconomy,wallet,market} from './market.js';import {publicState} from '../public/modes.js';
export const packSchema="CREATE TABLE IF NOT EXISTS pack_inventory(id uuid PRIMARY KEY,owner uuid NOT NULL REFERENCES accounts(id),type text NOT NULL,source text NOT NULL,source_key text,price int NOT NULL CHECK(price>=0),tradeable boolean NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),opened_at timestamptz,UNIQUE(owner,source_key)); CREATE INDEX IF NOT EXISTS pack_unopened ON pack_inventory(owner) WHERE opened_at IS NULL; CREATE TABLE IF NOT EXISTS pack_history(id uuid PRIMARY KEY,owner uuid NOT NULL REFERENCES accounts(id),pack_id uuid UNIQUE NOT NULL REFERENCES pack_inventory(id),opened_at timestamptz NOT NULL DEFAULT now(),data jsonb NOT NULL); CREATE INDEX IF NOT EXISTS pack_history_owner ON pack_history(owner,opened_at DESC); CREATE TABLE IF NOT EXISTS pack_ops(owner uuid NOT NULL REFERENCES accounts(id),request uuid NOT NULL,action text NOT NULL,response jsonb NOT NULL,PRIMARY KEY(owner,request));";
const bad=(message,status=400)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function state(c,id){const {rows:[r]}=await c.query('SELECT a.username,m.state FROM accounts a LEFT JOIN mode_profiles m ON m.owner=a.id WHERE a.id=$1',[id]);if(!r)throw bad('Account nicht gefunden');return wallet(r.state,r.username)}
async function coins(c,id,n){const p=await state(c,id);if(!Number.isSafeInteger(n)||p.coins+n<0)throw bad('Nicht genügend Coins');p.coins+=n;await c.query('INSERT INTO mode_profiles(owner,state) VALUES($1,$2) ON CONFLICT(owner) DO UPDATE SET state=excluded.state',[id,JSON.stringify(p)]);return p}
// Internal-only award API. The caller must be a trusted reward settlement in
// the same transaction. No client-supplied source or reward is accepted.
export async function grantPack(c,owner,type,{source,sourceKey,tradeable=false,price=0}){
 if(!Object.hasOwn(PACKS,type)||typeof source!=='string'||!sourceKey||!Number.isSafeInteger(price)||price<0)throw bad('Ungültiger Packtyp oder Herkunft');
 const id=randomUUID(),r=await c.query('INSERT INTO pack_inventory(id,owner,type,source,source_key,price,tradeable) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(owner,source_key) DO NOTHING RETURNING id',[id,owner,type,source,sourceKey,price,tradeable]);return r.rows[0]?.id??null
}
async function overview(c,id){
 const {rows:owned}=await c.query('SELECT id,type,source,price,tradeable,created_at FROM pack_inventory WHERE owner=$1 AND opened_at IS NULL ORDER BY created_at,id',[id]);
 const {rows}=await c.query('SELECT data FROM cards WHERE owner=$1',[id]),seen=new Map();for(const {data} of rows){const key=cardIdentity(data);seen.set(key,(seen.get(key)||0)+1)}
 const pending=rows.filter(r=>r.data.unassigned===true).map(({data})=>({...data,duplicate:seen.get(cardIdentity(data))>1,quickSell:quickSell(data)}));
 return {store:Object.keys(STORE_PACKS).map(k=>packInfo(k)),catalog:Object.keys(PACKS).map(k=>packInfo(k)),owned,pending,coins:(await state(c,id)).coins}
}
async function pendingCard(c,id,cardId){if(!uuid(cardId))throw bad('Ungültige Karte');const {rows:[r]}=await c.query("SELECT data FROM cards WHERE id=$1 AND owner=$2 AND data->>'unassigned'='true' FOR UPDATE",[cardId,id]);if(!r)throw bad('Karte bereits zugewiesen oder nicht vorhanden',409);return r.data}
export async function packs(c,id,d){
 const a=d.action;if(a==='overview')return overview(c,id);
 if(a==='history'){const {rows}=await c.query('SELECT data FROM pack_history WHERE owner=$1 ORDER BY opened_at DESC LIMIT 50',[id]);return {history:rows.map(r=>r.data)}}
 if(!['buy','open','assign','assignAll','quickSell','clubQuickSell','list'].includes(a)||!uuid(d.request))throw bad('Ungültige Packaktion');
 await lockEconomy(c);
 const {rows:[prior]}=await c.query('SELECT action,response FROM pack_ops WHERE owner=$1 AND request=$2',[id,d.request]);if(prior){if(prior.action!==a)throw bad('Request-ID bereits verwendet',409);return prior.response}
 let result={ok:true};
 if(a==='buy'){
  if(!Object.hasOwn(STORE_PACKS,d.type))throw bad('Unbekanntes Pack');const p=PACKS[d.type];await coins(c,id,-p.price);
  result.packId=await grantPack(c,id,p.id,{source:'store',sourceKey:'store:'+d.request,price:p.price,tradeable:true});
  if(!result.packId)throw bad('Kauf bereits verarbeitet',409)
 }else if(a==='open'){
  if(!uuid(d.id))throw bad('Ungültiges Pack');const {rows:[p]}=await c.query('SELECT * FROM pack_inventory WHERE id=$1 AND owner=$2 FOR UPDATE',[d.id,id]);if(!p)throw bad('Pack nicht vorhanden',404);
  if(p.opened_at){const {rows:[h]}=await c.query('SELECT data FROM pack_history WHERE pack_id=$1 AND owner=$2',[p.id,id]);if(!h)throw Error('Missing opening history');result.opening=h.data}
  else{
   const now=Date.now(),cards=drawPack(p.type,{now,tradeable:p.tradeable}),best=cards.slice().sort((a,b)=>b.rating-a.rating||Number(b.variant!=='base')-Number(a.variant!=='base'))[0],opening={id:randomUUID(),owner:id,packId:p.id,type:p.type,source:p.source,price:p.price,tradeable:p.tradeable,openedAt:new Date(now).toISOString(),version:packInfo(p.type,now).version,odds:packInfo(p.type,now),cards,best};
   for(const card of cards)await c.query('INSERT INTO cards(id,owner,data) VALUES($1,$2,$3)',[card.id,id,JSON.stringify(card)]);
   await c.query('UPDATE pack_inventory SET opened_at=now() WHERE id=$1',[p.id]);await c.query('INSERT INTO pack_history(id,owner,pack_id,data) VALUES($1,$2,$3,$4)',[opening.id,id,p.id,JSON.stringify(opening)]);result.opening=opening;
  }
 }else if(a==='assignAll'){
  await c.query("UPDATE cards SET data=data-'unassigned' WHERE owner=$1 AND data->>'unassigned'='true'",[id]);
 }else if(a==='clubQuickSell'){if(!uuid(d.id))throw bad('Ungültige Karte');const {rows:[r]}=await c.query('SELECT data FROM cards WHERE owner=$1 AND id=$2 FOR UPDATE',[id,d.id]);if(!r||r.data.unassigned===true)throw bad('Karte nicht verfügbar');const {rows:[s]}=await c.query('SELECT slots FROM squads WHERE owner=$1 FOR UPDATE',[id]);if(s?.slots.includes(d.id)||(await c.query("SELECT 1 FROM market_listings WHERE card_id=$1 AND status='active'",[d.id])).rowCount)throw bad('Karte zuerst aus Mannschaft oder Transferliste entfernen');const value=quickSell(r.data);await c.query('DELETE FROM cards WHERE owner=$1 AND id=$2',[id,d.id]);await coins(c,id,value);result.proceeds=value;
 }else{
  const card=await pendingCard(c,id,d.id);
  if(a==='assign')await c.query("UPDATE cards SET data=data-'unassigned' WHERE owner=$1 AND id=$2",[id,d.id]);
  if(a==='quickSell'){const value=quickSell(card);await c.query('DELETE FROM cards WHERE id=$1 AND owner=$2',[d.id,id]);await coins(c,id,value);result.proceeds=value}
  if(a==='list'){if(card.tradeable===false)throw bad('Unhandelbar');await c.query("UPDATE cards SET data=data-'unassigned' WHERE owner=$1 AND id=$2",[id,d.id]);await market(c,id,{action:'listCard',id:d.id,start:d.start,buyout:d.buyout,hours:d.hours,request:randomUUID()})}
 }
 result.coins=(await state(c,id)).coins;await c.query('INSERT INTO pack_ops(owner,request,action,response) VALUES($1,$2,$3,$4)',[id,d.request,a,JSON.stringify(result)]);return result
}
