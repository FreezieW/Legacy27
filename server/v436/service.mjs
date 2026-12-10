import {owned,assertOwnedConfig} from '../v486/store.mjs';
import {defaults,validateConfig} from './rules.mjs';
export function createCustomization({pool,catalog}){
 async function read(id){const r=(await pool.query('SELECT config,revision FROM legacy_v436_customization WHERE user_id=$1',[id])).rows[0];return {config:r?validateConfig(r.config):defaults(),revision:Number(r?.revision||0),owned:await owned(pool,id)};}
 async function pair(ids){const {rows}=await pool.query('SELECT user_id,config FROM legacy_v436_customization WHERE user_id=ANY($1::uuid[])',[ids]);return ids.map(id=>{const r=rows.find(x=>x.user_id===id);return r?validateConfig(r.config):defaults();});}
 async function save(id,value,revision){
  const c=validateConfig(value);await assertOwnedConfig(pool,id,c);if(!Number.isSafeInteger(revision)||revision<0)throw Object.assign(Error('Ungültige Revision'),{status:400});
  const result=revision===0?await pool.query('INSERT INTO legacy_v436_customization(user_id,config) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING RETURNING revision',[id,JSON.stringify(c)]):await pool.query('UPDATE legacy_v436_customization SET config=$2::jsonb,revision=revision+1,updated_at=now() WHERE user_id=$1 AND revision=$3 RETURNING revision',[id,JSON.stringify(c),revision]);
  if(!result.rowCount)throw Object.assign(Error('Personalisierung wurde auf einem anderen Gerät geändert.'),{status:409});
  return {config:c,revision:Number(result.rows[0].revision),owned:await owned(pool,id)};
 }
 async function stats(id){
  // Server-persisted card statistics (not client-supplied statistics); older
  // imported values have no independently reconstructible event history.
  const {rows}=await pool.query("SELECT v.card_id,v.player_id,card->>'games' AS games,card->>'goals' AS goals,card->>'assists' AS assists FROM legacy_clubs c CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.state->'cards')='array' THEN c.state->'cards' ELSE '[]'::jsonb END) card JOIN legacy_v42_instances v ON v.owner_id=c.user_id AND v.card_id=card->>'id' AND v.retired_at IS NULL WHERE c.user_id=$1",[id]);
  const stat=v=>v!==null&&v!==undefined&&/^\d+$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):null;
  return rows.map(r=>{const p=catalog.DATA.byId.get(r.player_id);return p?{cardId:r.card_id,playerId:p.id,name:[p.first,p.last].filter(Boolean).join(' '),rating:p.ovr,games:stat(r.games),goals:stat(r.goals),assists:stat(r.assists)}:null;}).filter(Boolean);
 }
 return {read,pair,save,stats};
}
