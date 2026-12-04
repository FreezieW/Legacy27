import {randomUUID} from 'node:crypto';import {grantPack} from './packs.js';import {wallet,lockEconomy} from './market.js';import {period,finalsOpen,reward,rivalsOptions,finalsReward,matchCoins,battlePoints,BATTLE_REWARDS,DRAFT_REWARDS,ECONOMY} from '../public/reward-config.js';import {rank} from '../public/modes.js';
export const rewardSchema="CREATE TABLE IF NOT EXISTS reward_claims(id uuid PRIMARY KEY,owner uuid NOT NULL REFERENCES accounts(id),source text NOT NULL,period text NOT NULL,label text NOT NULL,options jsonb NOT NULL,claimed_at timestamptz,choice int,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(owner,source,period)); CREATE TABLE IF NOT EXISTS verified_solo(id uuid PRIMARY KEY,owner uuid NOT NULL REFERENCES accounts(id),mode text NOT NULL,result jsonb NOT NULL,created_at timestamptz DEFAULT now()); CREATE TABLE IF NOT EXISTS match_rewards(owner uuid NOT NULL REFERENCES accounts(id),match_id uuid NOT NULL,coins int NOT NULL,data jsonb NOT NULL,created_at timestamptz DEFAULT now(),PRIMARY KEY(owner,match_id)); CREATE TABLE IF NOT EXISTS match_settlements(owner uuid NOT NULL REFERENCES accounts(id),match_id uuid NOT NULL,data jsonb NOT NULL,PRIMARY KEY(owner,match_id)); CREATE TABLE IF NOT EXISTS competition_archive(owner uuid NOT NULL REFERENCES accounts(id),mode text NOT NULL,period text NOT NULL,data jsonb NOT NULL,PRIMARY KEY(owner,mode,period));";
const bad=(message,status=400)=>Object.assign(Error(message),{status});
export async function offer(c,id,source,key,label,options){await c.query('INSERT INTO reward_claims(id,owner,source,period,label,options) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(owner,source,period) DO NOTHING',[randomUUID(),id,source,key,label,JSON.stringify(options)])}
export async function roll(c,id,p,now=Date.now()){
 if(!p.v13){p.v13=true;const legacy={...p.battle};await c.query('INSERT INTO competition_archive(owner,mode,period,data) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[id,'battles','legacy:'+legacy.week,JSON.stringify(legacy)]);const current=period('battles',now).id;p.battle={week:current,period:current,round:0,played:[],points:0,matches:0,verifiedPoints:0,verifiedMatches:0,legacyPoints:legacy.points};p.rivals.period=period('rivals',now).id;p.champions.period=period('champions',now).id;return true}
 let changed=false;
 for(const [mode,key] of [['battles','battle'],['rivals','rivals'],['champions','champions']]){
  const current=period(mode,now).id,s=p[key];if(s.period===current)continue;
  if(s.period){await c.query('INSERT INTO competition_archive(owner,mode,period,data) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[id,mode,s.period,JSON.stringify(s)]);
   if(mode==='battles'&&s.verifiedMatches>0){const {rows:[top]}=await c.query("WITH participants AS (SELECT owner,data FROM competition_archive WHERE mode='battles' AND period=$1 UNION ALL SELECT owner,state->'battle' AS data FROM mode_profiles WHERE state->'battle'->>'period'=$1), unique_rows AS (SELECT owner,max((data->>'verifiedPoints')::int) AS points FROM participants WHERE COALESCE((data->>'verifiedMatches')::int,0)>0 GROUP BY owner), ranking AS (SELECT owner,row_number() OVER(ORDER BY points DESC,owner) AS position,count(*) OVER() AS total FROM unique_rows) SELECT position,total FROM ranking WHERE owner=$2",[s.period,id]);const r=top&&Number(top.total)>=ECONOMY.top200Minimum&&Number(top.position)<=200?'Top 200':rank(s.verifiedPoints||0).name,[label,coins,packs]=BATTLE_REWARDS.find(x=>x[0]===r);await offer(c,id,mode,s.period,label,[reward(coins,packs)])}
   if(mode==='rivals'&&s.weeklyWins>=3)await offer(c,id,mode,s.period,'Division '+s.division+' · '+(s.weeklyWins>=7?'Upgraded':'Standard'),rivalsOptions(s.division,s.weeklyWins));
   if(mode==='champions'&&['finals','complete'].includes(s.phase)&&s.wins+s.losses+(s.draws||0)>0)await offer(c,id,'finals',s.period,s.wins+' Siege',[finalsReward(s.wins)]);
  }
  if(mode==='battles')p.battle={week:current,period:current,round:0,played:[],points:0,matches:0,verifiedPoints:0,verifiedMatches:0};
  if(mode==='rivals'){s.weeklyWins=0;s.period=current}
  if(mode==='champions'){p.champions={phase:'qualification',wins:0,losses:0,draws:0,period:current,week:current}}
  changed=true
 }
 return changed
}
export async function rewardAPI(c,id,d,p,put){
 if(d.action==='list'){const {rows}=await c.query('SELECT id,source,label,period,options FROM reward_claims WHERE owner=$1 AND claimed_at IS NULL ORDER BY created_at,id',[id]);return {rewards:rows}}
 if(d.action==='match'){const {rows:[r]}=await c.query('SELECT data FROM match_rewards WHERE owner=$1 AND match_id=$2',[id,d.id]);return {reward:r?.data||null}}
 if(d.action!=='claim'||!Number.isInteger(d.choice)||d.choice<0)throw bad('Ungültige Belohnung');
 const {rows:[r]}=await c.query('SELECT * FROM reward_claims WHERE owner=$1 AND id=$2 FOR UPDATE',[id,d.id]);if(!r)throw bad('Belohnung nicht gefunden',404);if(r.claimed_at)return {already:true,coins:p.coins};
 const opt=r.options[d.choice];if(!opt)throw bad('Ungültige Option');p.coins+=opt.coins;for(let i=0;i<opt.packs.length;i++){const k=opt.packs[i];await grantPack(c,id,k.type,{source:r.source,sourceKey:'reward:'+r.id+':'+i,tradeable:k.tradeable})}await put(c,id,p);await c.query('UPDATE reward_claims SET claimed_at=now(),choice=$2 WHERE id=$1',[r.id,d.choice]);return {ok:true,coins:p.coins,award:opt,label:r.label}
}
export async function creditMatch(c,id,matchId,p,score,stats,mode,difficulty,reason,eligible=true){
 if(!eligible||reason!=='Abpfiff'||!['battles','rivals','champions','draft'].includes(mode))return {parts:[],total:0};
 const {rows:[r]}=await c.query("SELECT count(*)::int AS n FROM match_rewards WHERE owner=$1 AND created_at>=now()-interval '24 hours'",[id]);if(r.n>=ECONOMY.matchDailyLimit)return {parts:[],total:0,capped:true};
 const value=matchCoins(score,stats,mode==='battles'?difficulty:null),ins=await c.query('INSERT INTO match_rewards(owner,match_id,coins,data) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[id,matchId,value.total,JSON.stringify(value)]);if(ins.rowCount){p.coins+=value.total;return value}return (await c.query('SELECT data FROM match_rewards WHERE owner=$1 AND match_id=$2',[id,matchId])).rows[0].data
}
export async function draftAward(c,id,d){if(d?.ended&&d.paid)await offer(c,id,'draft',d.seed,d.wins+' Siege',[reward(0,DRAFT_REWARDS[d.wins],false)])}
export async function championsAward(c,id,previous,next){if(previous.phase==='playoffs'&&['qualified','eliminated'].includes(next.phase))await offer(c,id,'playoffs',next.period||previous.period,next.phase==='qualified'?'QUALIFIZIERT':'Play-offs beendet',[reward(next.wins*250,['gold'],false)]);if(previous.phase==='finals'&&next.phase==='complete')await offer(c,id,'finals',next.period||previous.period,next.wins+' Siege',[finalsReward(next.wins)])}
