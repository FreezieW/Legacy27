import {randomUUID} from 'node:crypto';
import {SEASON,active,start} from './config.mjs';
import {freshSeason,recordMatch,viewSeason,claim,submitSbc,allowedModes} from './progress.mjs';
import {persistEconomyDelta} from '../v42/economy.mjs';
const fail=()=>{throw Error('Season action unavailable');};
let grindRelease;
export async function initializeSeason(c){
 await c.query('INSERT INTO legacy_v46_seasons(id,config) VALUES($1,$2::jsonb) ON CONFLICT(id) DO NOTHING',[SEASON.id,JSON.stringify(SEASON)]);
 const check=await c.query('SELECT config=$2::jsonb AS same FROM legacy_v46_seasons WHERE id=$1',[SEASON.id,JSON.stringify(SEASON)]);
 if(check.rows[0]?.same!==true)throw Error('Season configuration conflict');
 await c.query('CREATE TABLE IF NOT EXISTS legacy_v488_release (season_id integer PRIMARY KEY, released_at timestamptz NOT NULL)');
 await c.query('INSERT INTO legacy_v488_release(season_id,released_at) VALUES($1,clock_timestamp()) ON CONFLICT(season_id) DO NOTHING',[SEASON.id]);
 const release=await c.query('SELECT released_at FROM legacy_v488_release WHERE season_id=$1',[SEASON.id]);grindRelease=Date.parse(release.rows[0]?.released_at);if(!Number.isFinite(grindRelease))throw Error('Missing V48.8 release cutoff');
}
async function load(c,user){const r=await c.query('SELECT state FROM legacy_v46_progress WHERE user_id=$1 AND season_id=$2 FOR UPDATE',[user,SEASON.id]);return r.rows[0]?.state||freshSeason();}
async function persist(c,user,s){await c.query('INSERT INTO legacy_v46_progress(user_id,season_id,state) VALUES($1,$2,$3::jsonb) ON CONFLICT(user_id,season_id) DO UPDATE SET state=EXCLUDED.state',[user,SEASON.id,JSON.stringify(s)]);}
export async function recordSeasonMatch(c,user,m,now=Date.now()){
 if(!active(now)||!allowedModes.has(m.mode)||m.regular!==true)return {xp:0,matchXp:0,completed:[]};
 const s=await load(c,user);if(s.processed[m.id])return {xp:0,matchXp:0,completed:[]};const r=recordMatch(s,m,now,grindRelease);if(s.processed[m.id])await persist(c,user,s);return r;
}
export async function seasonView(host,user,now=Date.now()){
 return host.tx(async c=>{await host.lock(c);return viewSeason(await load(c,user),now,grindRelease);});
}
function rewardInto(state,reward,catalog){
 if(reward.coins)state.coins+=reward.coins;
 if(reward.player){const p=catalog.byId.get(reward.player);if(!p||!p.id.startsWith('V46FB_'))fail();const id=randomUUID();state.cards.push({id,instanceId:id,playerId:p.id,type:p.type,tradeable:false,games:0,goals:0,assists:0});}
 if(reward.pack){const p=reward.pack;const name=p.standard==='gold'?'GOLD PACK':p.standard==='premium'?'PREMIUM GOLD PACK':p.count===1?p.min+'+ SPIELER':p.count+' '+(p.rare===p.count?'SELTENE ':'')+'GOLDSPIELER-PACK';state.unopened.push({instanceId:randomUUID(),id:'season1-reward',type:p.standard||'season1-reward',name,desc:p.count+' Spieler · untauschbar',rarity:'gold',count:p.count,min:p.min,rare:p.rare,seasonReward:true,standardPack:p.standard,tradeable:false});}
}
export async function seasonAction(host,c,user,action,args,clubs,before,locked,now=Date.now()){
 if(now<start)fail();const s=await load(c,user),next=structuredClone(before);let reward=null;
 if(action==='season46-claim'){reward=claim(s,args,now,grindRelease);rewardInto(next,reward,host.catalog);}
 else if(action==='season46-sbc'){
  const ids=args?.ids;if(!Array.isArray(ids)||ids.length!==11||new Set(ids).size!==11||ids.some(id=>typeof id!=='string'||locked.has(id)||before.squad.includes(id)))fail();
  const owned=ids.map(id=>before.cards.find(x=>x.id===id));if(owned.some(x=>!x))fail();const players=owned.map(x=>host.catalog.byId.get(x.playerId));if(players.some(x=>!x))fail();
  submitSbc(s,args,players,now);next.cards=next.cards.filter(x=>!ids.includes(x.id));
 }else fail();
 await persistEconomyDelta(c,user,before,next,locked);clubs.set(user,next);await host.persist(c,clubs);await persist(c,user,s);
 return {message:reward?'Season-Belohnung abgeholt':'SBC-Segment abgegeben',season:viewSeason(s,now,grindRelease)};
}
