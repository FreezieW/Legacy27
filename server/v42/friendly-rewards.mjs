import {FRIENDLY_LIMIT,FRIENDLY_PAIR_LIMIT} from './economy-config.mjs';
// Same global transaction lock for offline/online grants.
export async function friendlyEligible(c,user,matchId,opponent=null){
 const q=await c.query("SELECT count(*)::int AS total,count(*) FILTER (WHERE opponent_id=$2::uuid)::int AS pair FROM legacy_v45_friendly_rewards WHERE user_id=$1 AND day=(clock_timestamp() AT TIME ZONE 'UTC')::date",[user,opponent]);
 const r=q.rows[0];if(Number(r.total)>=FRIENDLY_LIMIT||opponent&&Number(r.pair)>=FRIENDLY_PAIR_LIMIT)return false;
 const insert=await c.query("INSERT INTO legacy_v45_friendly_rewards(user_id,match_id,opponent_id,day) VALUES($1,$2,$3,(clock_timestamp() AT TIME ZONE 'UTC')::date) ON CONFLICT DO NOTHING RETURNING match_id",[user,matchId,opponent]);return insert.rowCount===1;
}
export const noReward=reason=>({base:0,goalBonus:0,total:0,reason});
