import {randomUUID} from 'node:crypto';
import {assertLockedSave} from './rules.mjs';
const validId=s=>typeof s==='string'&&s.length>0&&s.length<=120;
const canonical=value=>value===null||typeof value!=='object'?JSON.stringify(value):Array.isArray(value)?'['+value.map(canonical).join(',')+']':'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
const fail=message=>{throw Error(message);};

// The caller must take the V42 transaction advisory lock before club locks.
export async function initializeInventory(c,user,catalog){
 const row=(await c.query('SELECT state,revision FROM legacy_clubs WHERE user_id=$1 FOR UPDATE',[user])).rows[0];
 if(!row)fail('Missing club');
 if(!row.state)return {initialized:false,revision:Number(row.revision)};
 if((await c.query('SELECT 1 FROM legacy_v42_initialized WHERE user_id=$1',[user])).rowCount)return {initialized:true,revision:Number(row.revision)};
 const state=row.state;
 if(!Array.isArray(state.cards)||!Array.isArray(state.squad))fail('Invalid legacy inventory');
 const seen=new Set(),cards=[];
 for(const raw of state.cards){
  if(!raw||!validId(raw.id)||!validId(raw.playerId)||seen.has(raw.id))fail('Invalid legacy card identity');
  seen.add(raw.id);
  // Never rewrite old card IDs, including squad, SBC drafts and other references.
  // Unknown/imported catalog entries remain owned but cannot enter the public market.
  const instanceId=randomUUID(),p=catalog.byId.get(raw.playerId);
  const tradeable=raw.tradeable===true&&!!p&&p.rarity!=='pro';
  await c.query('INSERT INTO legacy_v42_instances(instance_id,owner_id,card_id,player_id,tradeable) VALUES($1,$2,$3,$4,$5)',[instanceId,user,raw.id,raw.playerId,tradeable]);
  cards.push({...raw,instanceId});
 }
 const next={...state,cards};
 const result=await c.query('UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1 RETURNING revision',[user,JSON.stringify(next)]);
 await c.query('INSERT INTO legacy_v42_initialized(user_id) VALUES($1)',[user]);
 return {initialized:true,revision:Number(result.rows[0].revision)};
}

// Metadata-only saves: cannot mint, spend, delete or alter tradeability through the old snapshot API.
// Intentionally not mounted on V41. Economic commands must replace those legacy writes first.
export function assertEconomySnapshot(before,after,locked=new Set()){
 if(!before||!after||before.coins!==after.coins)fail('Coins require server operation');
 if(!Array.isArray(before.cards)||!Array.isArray(after.cards)||before.cards.length!==after.cards.length)fail('Cards require server operation');
 const old=new Map(before.cards.map(c=>[c.id,c]));
 const seen=new Set();
 for(const card of after.cards){
  const previous=old.get(card.id);if(!previous||seen.has(card.id))fail('Unknown card instance');
  seen.add(card.id);
  // Card game statistics are display data; all other fields are immutable in legacy saves.
  const stable=c=>Object.fromEntries(Object.entries(c).filter(([k])=>!['games','goals','assists'].includes(k)));
  if(canonical(stable(card))!==canonical(stable(previous)))fail('Card ownership or identity changed');
 }
 for(const field of ['xp','matches','wins','draws','losses','goals','conceded','unopened','seasonBeta','objectivesClaimed','sbcCompleted','sbcProgress','activity','squadBattles','marketBought','marketOfferIds','marketCycle','marketExpiresAt','lastResult']){
  if(canonical(before[field]??null)!==canonical(after[field]??null))fail('Reward progress requires server operation');
 }
 if(!Array.isArray(after.squad)||after.squad.length!==11||after.squad.some(id=>id!==null&&!old.has(id)))fail('Invalid squad');
 if(new Set(after.squad.filter(x=>x!==null)).size!==after.squad.filter(x=>x!==null).length)fail('Duplicate squad card');
 assertLockedSave(before,after,locked);
}

export async function assertRegistryOwnership(c,user,card,{allowUntradeable=false}={}){
 const row=(await c.query('SELECT owner_id,card_id,player_id,tradeable,retired_at FROM legacy_v42_instances WHERE instance_id=$1 FOR UPDATE',[card.instanceId])).rows[0];
 if(!row||row.owner_id!==user||row.card_id!==card.id||row.player_id!==card.playerId||(!allowUntradeable&&!row.tradeable)||row.retired_at)fail('Unverified card ownership');
}
export async function transferRegistry(c,seller,buyer,card){
 await assertRegistryOwnership(c,seller,card);
 const r=await c.query('UPDATE legacy_v42_instances SET owner_id=$2,card_id=$1::text WHERE instance_id=$1 AND owner_id=$3 AND retired_at IS NULL RETURNING instance_id',[card.instanceId,buyer,seller]);
 if(r.rowCount!==1)fail('Card transfer conflict');
}
export async function retireRegistry(c,user,card,options){
 await assertRegistryOwnership(c,user,card,options);
 const r=await c.query('UPDATE legacy_v42_instances SET retired_at=clock_timestamp() WHERE instance_id=$1 AND owner_id=$2 AND retired_at IS NULL RETURNING instance_id',[card.instanceId,user]);
 if(r.rowCount!==1)fail('Card retirement conflict');
}
export async function registerMint(c,user,card){
 if(!validId(card.id)||!validId(card.playerId)||typeof card.tradeable!=='boolean')fail('Invalid server card mint');
 await c.query('INSERT INTO legacy_v42_instances(instance_id,owner_id,card_id,player_id,tradeable) VALUES($1,$2,$3,$4,$5)',[card.instanceId,user,card.id,card.playerId,card.tradeable]);
}
