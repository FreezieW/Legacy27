// V40 persistence. All mutating methods must run through the existing transaction helper.
// The network layer must supply authenticated user IDs and trusted server results only.
import {randomUUID} from 'node:crypto';
import * as R from './competitive.mjs';
import {resolveLineup,verifyOwnedLineup,LineupError} from './roster.mjs';
import {initializeInventory} from '../v42/ownership.mjs';
import {matchReward,competitiveMatchReward} from '../v42/economy-config.mjs';
import {recordSeasonMatch} from '../v46/store.mjs';
import {friendlyEligible,noReward} from '../v42/friendly-rewards.mjs';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function requireId(id){if(typeof id!=='string'||!UUID.test(id))throw Error('Invalid account ID');return id.toLowerCase();}
const pair=(a,b)=>{a=requireId(a);b=requireId(b);if(a===b)throw Error('Cannot target yourself');return [a,b].sort();};
const one=async(c,sql,args=[])=>(await c.query(sql,args)).rows[0]??null;
const rows=async(c,sql,args=[])=>(await c.query(sql,args)).rows;
const modes=new Set(['rivals','playoffs','finals','friendly']);
const periodKey=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('Invalid period');return s;};
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const canonicalScore=s=>{if(!Array.isArray(s)||s.length!==2||s.some(n=>!integer(n)||n>1000))throw Error('Invalid server score');return [...s];};
export function friendTransition(current,actor,target,action){
  const [low,high]=pair(actor,target);actor=requireId(actor);target=requireId(target);
  if(action==='request'){
    if(current)throw Error(current.state==='accepted'?'Already friends':'Request already pending');
    return {user_low:low,user_high:high,requester:actor,state:'pending'};
  }
  if(!current)throw Error('Friendship not found');
  if(action==='accept'||action==='decline'){
    if(current.state!=='pending'||current.requester===actor)throw Error('Only recipient can respond');
    return action==='accept'?{...current,state:'accepted'}:null;
  }
  if(action==='cancel'){
    if(current.state!=='pending'||current.requester!==actor)throw Error('Only sender can cancel');
    return null;
  }
  if(action==='remove'){
    if(current.state!=='accepted')throw Error('Not friends');
    return null;
  }
  throw Error('Unsupported friend operation');
}

export class CompetitiveStore{
  constructor({pool,tx,config,clock=()=>Date.now(),economyRewards=false,catalog=null}){
    this.pool=pool;this.tx=tx;this.config=R.checkConfig(config);this.clock=clock;this.economyRewards=economyRewards;this.catalog=catalog;
  }
  period(){return R.periods(this.clock(),this.config);}
  async lockUsers(c,ids){
    // Sorted transaction locks serialize account-level operations, including pair requests.
    for(const id of [...new Set(ids.map(requireId))].sort()){
      await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 2740))',[id]);
    }
  }
  async profile(c,id){
    await c.query('INSERT INTO legacy_v40_profiles(user_id,progress) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING',[id,JSON.stringify(R.newProfile(this.config))]);
    const row=await one(c,'SELECT progress FROM legacy_v40_profiles WHERE user_id=$1 FOR UPDATE',[id]);
    if(!row)throw Error('Account not found');return row.progress;
  }
  async week(c,id,key,profile){
    await c.query('INSERT INTO legacy_v40_weeks(user_id,week_key,progress) VALUES($1,$2,$3::jsonb) ON CONFLICT DO NOTHING',[id,periodKey(key),JSON.stringify(R.newWeek(profile))]);
    return (await one(c,'SELECT progress FROM legacy_v40_weeks WHERE user_id=$1 AND week_key=$2 FOR UPDATE',[id,key])).progress;
  }
  async entry(c,id,key){
    await c.query('INSERT INTO legacy_v40_champions(user_id,weekend_key,progress) VALUES($1,$2,$3::jsonb) ON CONFLICT DO NOTHING',[id,periodKey(key),JSON.stringify(R.newChampions())]);
    return (await one(c,'SELECT progress FROM legacy_v40_champions WHERE user_id=$1 AND weekend_key=$2 FOR UPDATE',[id,key])).progress;
  }
  async writeProfile(c,id,p){await c.query('UPDATE legacy_v40_profiles SET progress=$2::jsonb,updated_at=now() WHERE user_id=$1',[id,JSON.stringify(p)]);}
  async writeWeek(c,id,key,w){await c.query('UPDATE legacy_v40_weeks SET progress=$3::jsonb WHERE user_id=$1 AND week_key=$2',[id,key,JSON.stringify(w)]);}
  async writeEntry(c,id,key,e){await c.query('UPDATE legacy_v40_champions SET progress=$3::jsonb WHERE user_id=$1 AND weekend_key=$2',[id,key,JSON.stringify(e)]);}
  async grant(c,id,kind,key,reward){
    if(!reward)return;
    await c.query('INSERT INTO legacy_v40_reward_grants(user_id,kind,period_key,tier,coins) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[id,kind,periodKey(key),reward.tier,reward.coins]);
  }
  async active(c,id){return !!await one(c,'SELECT 1 FROM legacy_v40_participants WHERE user_id=$1 AND active',[id]);}
  async dashboard(id){
    id=requireId(id);const p=this.period();
    return this.tx(async c=>{
      await this.lockUsers(c,[id]);
      const profile=await this.profile(c,id),week=await this.week(c,id,p.rivalsKey,profile),entry=await this.entry(c,id,p.championsKey);
      // Materialize old weekly rewards lazily, without duplicate grants.
      const oldWeeks=await rows(c,'SELECT w.week_key::text AS key,w.progress FROM legacy_v40_weeks w WHERE w.user_id=$1 AND w.week_key<$2 AND NOT EXISTS (SELECT 1 FROM legacy_v40_matches m JOIN legacy_v40_participants a ON a.match_id=m.id WHERE a.user_id=w.user_id AND a.active AND m.week_key=w.week_key AND m.mode=\'rivals\') AND NOT EXISTS (SELECT 1 FROM legacy_v40_reward_grants g WHERE g.user_id=w.user_id AND g.kind=$3 AND g.period_key=w.week_key) AND (w.progress->>$4)::integer >= $5',[id,p.rivalsKey,'rivals','wins',this.config.rivals.weeklyWins[0]]);
      for(const w of oldWeeks)await this.grant(c,id,'rivals',w.key,R.weeklyReward(w.progress,this.config));
      // Closed weekends: award the rank actually reached, even if fewer than 20 games were used.
      // Do not close a competition while an authoritative match for that period is still active.
      const past=await rows(c,'SELECT x.weekend_key::text AS key,x.progress FROM legacy_v40_champions x WHERE x.user_id=$1 AND x.weekend_key<$2 AND NOT EXISTS (SELECT 1 FROM legacy_v40_matches m JOIN legacy_v40_participants a ON a.match_id=m.id WHERE a.user_id=x.user_id AND a.active AND m.weekend_key=x.weekend_key) AND ((x.progress->>$3)::boolean) AND (NOT (x.progress->\'playoffs\'->>\'finished\')::boolean OR NOT (x.progress->\'finals\'->>\'finished\')::boolean)',[id,p.championsKey,'entered']);
      for(const row of past){
        const e=row.progress;e.playoffs.finished=true;e.finals.finished=true;
        await this.writeEntry(c,id,row.key,e);
        if(e.playoffs.games)await this.grant(c,id,'playoffs',row.key,R.championsReward(e,'playoffs',this.config));
        if(e.finals.games)await this.grant(c,id,'finals',row.key,R.championsReward(e,'finals',this.config));
      }
      const rewards=await rows(c,'SELECT kind,period_key::text AS period,tier,coins FROM legacy_v40_reward_grants WHERE user_id=$1 AND claimed_at IS NULL ORDER BY period_key,kind',[id]);
      return {profile,week,entry,period:p,rewards,weeklyPreview:R.weeklyReward(week,this.config),rank:R.rank(entry.finals.points,this.config)};
    });
  }
  async enter(id){
    id=requireId(id);const p=this.period();
    return this.tx(async c=>{
      await this.lockUsers(c,[id]);if(await this.active(c,id))throw Error('Already in a match');
      const profile=await this.profile(c,id),entry=await this.entry(c,id,p.championsKey);
      const next=R.enterPlayoffs(profile,entry,this.config);
      await this.writeProfile(c,id,next.profile);await this.writeEntry(c,id,p.championsKey,next.entry);return next;
    });
  }
  async finishPlayoffs(id){
    id=requireId(id);const p=this.period();
    return this.tx(async c=>{
      await this.lockUsers(c,[id]);if(await this.active(c,id))throw Error('Already in a match');
      const e=await this.entry(c,id,p.championsKey);
      if(!e.entered||e.playoffs.finished||e.playoffs.points<this.config.champions.playoffs.qualificationScore)throw Error('Qualification threshold not reached');
      e.playoffs.finished=true;await this.writeEntry(c,id,p.championsKey,e);
      await this.grant(c,id,'playoffs',p.championsKey,R.championsReward(e,'playoffs',this.config));return e;
    });
  }
  async validatedClubs(c,ids){
    if(this.economyRewards&&this.catalog){
      await c.query('SELECT pg_advisory_xact_lock(270042)');
      for(const id of [...ids].sort())await initializeInventory(c,id,this.catalog.DATA);
    }
    const clubs=await rows(c,'SELECT u.id,u.name,c.state,c.revision FROM legacy_users u JOIN legacy_clubs c ON c.user_id=u.id WHERE u.id=ANY($1::uuid[]) ORDER BY u.id FOR UPDATE OF c',[ids]);
    if(clubs.length!==ids.length||clubs.some(x=>!x.state))throw Error('Deine Mannschaft konnte noch nicht vollständig gespeichert werden.');
    if(this.catalog)for(const club of clubs){
      try{
        if(this.economyRewards){
          const locked=new Set((await rows(c,"SELECT card_id FROM legacy_v42_auctions WHERE seller=$1 AND status='active'",[club.id])).map(x=>x.card_id));
          const next=await verifyOwnedLineup(c,club.id,this.catalog,club.state,locked);
          if(next!==club.state){const r=await one(c,'UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1 RETURNING revision',[club.id,JSON.stringify(next)]);club.state=next;club.revision=r.revision;}
        }else resolveLineup(this.catalog,club.state);
      }catch(e){if(e instanceof LineupError)e.account=club.id;throw e;}
    }
    return clubs;
  }
  async prepareLineup(id,revision){
    id=requireId(id);return this.tx(async c=>{
      await this.lockUsers(c,[id]);const [club]=await this.validatedClubs(c,[id]);
      if(revision!==undefined&&(!Number.isSafeInteger(revision)||revision<0||revision>Number(club.revision)))throw new LineupError('sync','Deine Mannschaft konnte noch nicht vollständig gespeichert werden.');
      return Number(club.revision);
    });
  }
  async beginIn(c,ids,mode,p){
    if(!modes.has(mode)||ids.length!==2||ids[0]===ids[1])throw Error('Invalid match');
    for(const id of ids){
      if(await this.active(c,id))throw Error('Already in a match');
      const e=mode==='playoffs'||mode==='finals'?await this.entry(c,id,p.championsKey):R.newChampions();
      if(!R.canPlay(mode,e,p,this.config))throw Error('Not eligible');
    }
    const clubs=await this.validatedClubs(c,ids);
    const id=randomUUID();
    await c.query('INSERT INTO legacy_v40_matches(id,mode,week_key,weekend_key,reward_version) VALUES($1,$2,$3,$4,$5)',[id,mode,p.rivalsKey,p.championsKey,'46.5.3']);
    for(let i=0;i<2;i++)await c.query('INSERT INTO legacy_v40_participants(match_id,user_id,side) VALUES($1,$2,$3)',[id,ids[i],i]);
    return {id,mode,users:[...ids],clubs:ids.map(u=>clubs.find(x=>x.id===u)),period:p};
  }
  async begin(ids,mode){
    ids=ids.map(requireId);const p=this.period();
    return this.tx(async c=>{await this.lockUsers(c,ids);return this.beginIn(c,ids,mode,p);});
  }
  async settle(matchId,score,{forfeit=null,abandon=false,shootout=null,seasonStats=null,seasonStartedAt=null}={}){
    matchId=requireId(matchId);score=canonicalScore(score);if(forfeit!==null)forfeit=requireId(forfeit);if(shootout!==null){shootout=canonicalScore(shootout);if(score[0]!==score[1]||shootout[0]===shootout[1])throw Error('Invalid shootout result');}
    return this.tx(async c=>{
      const match=await one(c,`SELECT id,mode,status,week_key::text AS week,weekend_key::text AS weekend${this.economyRewards?',economy_receipt,reward_version':''} FROM legacy_v40_matches WHERE id=$1 FOR UPDATE`,[matchId]);
      if(!match)throw Error('Unknown match');
      if(match.status!=='active')return this.economyRewards&&match.economy_receipt?{...match.economy_receipt,duplicate:true}:{duplicate:true};
      const players=await rows(c,'SELECT user_id,side FROM legacy_v40_participants WHERE match_id=$1 ORDER BY side',[matchId]);
      if(players.length!==2)throw Error('Invalid participants');
      const ids=players.map(x=>x.user_id);await this.lockUsers(c,ids);
      if(forfeit!==null){
        const side=ids.indexOf(forfeit);if(side<0)throw Error('Unknown forfeiter');
        score[1-side]=Math.max(score[1-side],score[side]+1);shootout=null;
      }
      const progress=[null,null];
      if(!abandon){
        const results=ids.map((_,side)=>R.outcome(shootout??score,side));
        if((match.mode==='playoffs'||match.mode==='finals')&&results[0]==='draw')throw Error('Champions result must be decisive');
        if(match.mode==='rivals'){
          const profiles=[];for(const id of ids)profiles.push(await this.profile(c,id));
          for(let side=0;side<2;side++){
            const id=ids[side],p=profiles[side],w=await this.week(c,id,match.week,p);
            const next=R.rivalsResult(p,w,results[side],profiles[1-side].rating,this.config);
            await this.writeProfile(c,id,next.profile);await this.writeWeek(c,id,match.week,next.week);progress[side]={mode:'rivals',division:next.profile.division,stage:next.profile.stage,qualification:next.profile.qualification-p.qualification,rating:next.profile.rating,weeklyWins:next.week.wins};
          }
        }else if(match.mode==='playoffs'||match.mode==='finals'){
          for(let side=0;side<2;side++){
            const id=ids[side],e=await this.entry(c,id,match.weekend);
            const next=R.championsResult(e,match.mode,results[side],this.config);
            await this.writeEntry(c,id,match.weekend,next);progress[side]={mode:match.mode,games:next[match.mode].games,points:next[match.mode].points,earned:next[match.mode].points-e[match.mode].points,finished:next[match.mode].finished};
            await this.grant(c,id,match.mode,match.weekend,R.championsReward(next,match.mode,this.config));
          }
        }
      }
      let rewards=null,season=null;
      if(this.economyRewards){
        await c.query('SELECT pg_advisory_xact_lock(270042)');
        rewards=[noReward('Match nicht regulär beendet'),noReward('Match nicht regulär beendet')];season=[null,null];
        if(!abandon&&!forfeit){
          const clubs=await rows(c,'SELECT user_id,state FROM legacy_clubs WHERE user_id=ANY($1::uuid[]) ORDER BY user_id FOR UPDATE',[ids]);
          if(clubs.length!==2)throw Error('Club unavailable');
          for(let side=0;side<2;side++){
            if(match.mode==='friendly'&&!await friendlyEligible(c,ids[side],matchId,ids[1-side])){rewards[side]=noReward('Wiederholter Freundschaftsgegner: Farming-Schutz');continue;}
            const reward=match.mode!=='friendly'&&match.reward_version==='46.5.3'?competitiveMatchReward(score,true,side,shootout):matchReward(score,true,side,shootout),club=clubs.find(x=>x.user_id===ids[side]);
            if(!integer(club.state?.coins)||!integer(club.state.coins+reward.total))throw Error('Invalid club balance');
            const state={...club.state,coins:club.state.coins+reward.total};await c.query('UPDATE legacy_clubs SET state=$2::jsonb,revision=revision+1,updated_at=now() WHERE user_id=$1',[ids[side],JSON.stringify(state)]);rewards[side]=reward;if(seasonStats?.[side])season[side]=await recordSeasonMatch(c,ids[side],{id:matchId,mode:match.mode,regular:true,result:R.outcome(shootout??score,side),goals:score[side],against:score[1-side],stats:seasonStats[side],startedAt:seasonStartedAt},this.clock());
          }
        }
      }
      const decisiveScore=shootout??score;const winner=abandon||decisiveScore[0]===decisiveScore[1]?null:ids[decisiveScore[0]>decisiveScore[1]?0:1];
      await c.query('UPDATE legacy_v40_matches SET status=$2,score_home=$3,score_away=$4,winner=$5,shootout_home=$6,shootout_away=$7,finished_at=now(),completion_kind=$8 WHERE id=$1',[matchId,abandon?'abandoned':'finished',score[0],score[1],winner,shootout?.[0]??null,shootout?.[1]??null,abandon?'abandoned':forfeit?'forfeit':'regular']);
      await c.query('UPDATE legacy_v40_participants SET active=false WHERE match_id=$1',[matchId]);
      const receipt={duplicate:false,score,shootout,winner,abandon,...(rewards?{rewards,season,progress}:{})};if(this.economyRewards)await c.query('UPDATE legacy_v40_matches SET economy_receipt=$2::jsonb WHERE id=$1',[matchId,JSON.stringify(receipt)]);return receipt;
    });
  }
  async claim(id,kind,key,expectedRevision){
    id=requireId(id);key=periodKey(key);
    if(!['rivals','playoffs','finals'].includes(kind)||!integer(expectedRevision))throw Error('Invalid claim');
    return this.tx(async c=>{
      await this.lockUsers(c,[id]);if(await this.active(c,id))throw Error('Claim after match');
      const grant=await one(c,'SELECT coins,claimed_at FROM legacy_v40_reward_grants WHERE user_id=$1 AND kind=$2 AND period_key=$3 FOR UPDATE',[id,kind,key]);
      if(!grant)throw Error('Reward unavailable');
      if(grant.claimed_at)return {duplicate:true};
      const club=await one(c,'SELECT revision,state FROM legacy_clubs WHERE user_id=$1 FOR UPDATE',[id]);
      if(!club?.state||Number(club.revision)!==expectedRevision)throw Error('Save revision changed; reload before claiming');
      if(!integer(club.state.coins)||!integer(club.state.coins+grant.coins))throw Error('Invalid club balance');
      const state={...club.state,coins:club.state.coins+grant.coins};
      const next=await one(c,'UPDATE legacy_clubs SET revision=revision+1,state=$2::jsonb,updated_at=now() WHERE user_id=$1 RETURNING revision',[id,JSON.stringify(state)]);
      await c.query('UPDATE legacy_v40_reward_grants SET claimed_at=now() WHERE user_id=$1 AND kind=$2 AND period_key=$3',[id,kind,key]);
      return {duplicate:false,revision:Number(next.revision),coins:grant.coins};
    });
  }
  async friend(id,target,action){
    id=requireId(id);target=requireId(target);const [lo,hi]=pair(id,target);
    return this.tx(async c=>{
      await this.lockUsers(c,[lo,hi]);
      const current=await one(c,'SELECT user_low,user_high,requester,state FROM legacy_v40_friends WHERE user_low=$1 AND user_high=$2 FOR UPDATE',[lo,hi]);
      const next=friendTransition(current,id,target,action);
      if(!next)await c.query('DELETE FROM legacy_v40_friends WHERE user_low=$1 AND user_high=$2',[lo,hi]);
      else if(!current)await c.query('INSERT INTO legacy_v40_friends(user_low,user_high,requester,state) VALUES($1,$2,$3,$4)',[lo,hi,next.requester,next.state]);
      else await c.query('UPDATE legacy_v40_friends SET state=$3 WHERE user_low=$1 AND user_high=$2',[lo,hi,next.state]);
      if(!next)await c.query("UPDATE legacy_v40_invites SET state='cancelled' WHERE state='pending' AND ((sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1))",[lo,hi]);
      return next;
    });
  }
  async friends(id){
    id=requireId(id);
    return rows(this.pool,'SELECT u.id,u.name,f.state,f.requester FROM legacy_v40_friends f JOIN legacy_users u ON u.id=CASE WHEN f.user_low=$1 THEN f.user_high ELSE f.user_low END WHERE f.user_low=$1 OR f.user_high=$1 ORDER BY u.name LIMIT 250',[id]);
  }
  async search(id,name){
    id=requireId(id);name=String(name??'').trim().normalize('NFKC').toLowerCase();
    if(name.length<3||name.length>22||!/^[\p{L}\p{N}_ -]+$/u.test(name))throw Error('Enter at least 3 username characters');
    return rows(this.pool,"SELECT id,name FROM legacy_users WHERE id<>$1 AND left(name_key,length($2))=$2 ORDER BY name_key LIMIT 20",[id,name]);
  }
  async recent(id){
    id=requireId(id);
    return rows(this.pool,"SELECT u.id,u.name,max(m.finished_at) AS last_seen FROM legacy_v40_participants a JOIN legacy_v40_participants b ON b.match_id=a.match_id AND b.user_id<>a.user_id JOIN legacy_v40_matches m ON m.id=a.match_id JOIN legacy_users u ON u.id=b.user_id WHERE a.user_id=$1 AND m.status='finished' GROUP BY u.id,u.name ORDER BY last_seen DESC LIMIT 20",[id]);
  }
  async invite(id,target){
    id=requireId(id);target=requireId(target);const [lo,hi]=pair(id,target);
    return this.tx(async c=>{
      await this.lockUsers(c,[lo,hi]);
      const friend=await one(c,"SELECT 1 FROM legacy_v40_friends WHERE user_low=$1 AND user_high=$2 AND state='accepted'",[lo,hi]);
      if(!friend||await this.active(c,id)||await this.active(c,target))throw Error('Friend unavailable');
      await c.query("UPDATE legacy_v40_invites SET state='expired' WHERE state='pending' AND expires_at<=now() AND ((sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1))",[lo,hi]);
      const old=await one(c,"SELECT 1 FROM legacy_v40_invites WHERE state='pending' AND ((sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1))",[lo,hi]);
      if(old)throw Error('Invitation already pending');
      return one(c,"INSERT INTO legacy_v40_invites(id,sender,recipient,expires_at) VALUES($1,$2,$3,now()+interval '60 seconds') RETURNING id,sender,recipient,expires_at",[randomUUID(),id,target]);
    });
  }
  async invites(id){
    id=requireId(id);
    return rows(this.pool,"SELECT i.id,i.sender,i.recipient,i.expires_at,u.name AS sender_name,v.name AS recipient_name FROM legacy_v40_invites i JOIN legacy_users u ON u.id=i.sender JOIN legacy_users v ON v.id=i.recipient WHERE (i.sender=$1 OR i.recipient=$1) AND i.state='pending' AND i.expires_at>now() ORDER BY i.created_at DESC LIMIT 100",[id]);
  }
  async respondInvite(actor,inviteId,action){
    actor=requireId(actor);inviteId=requireId(inviteId);
    if(!['accept','decline','cancel'].includes(action))throw Error('Invalid response');
    const p=this.period();
    return this.tx(async c=>{
      const preview=await one(c,'SELECT sender,recipient FROM legacy_v40_invites WHERE id=$1',[inviteId]);
      if(!preview)throw Error('Invitation not found');
      await this.lockUsers(c,[preview.sender,preview.recipient]);
      const i=await one(c,"SELECT id,sender,recipient FROM legacy_v40_invites WHERE id=$1 AND state='pending' AND expires_at>now() FOR UPDATE",[inviteId]);
      if(!i||(action==='cancel'?i.sender!==actor:i.recipient!==actor))throw Error('Invitation unavailable');
      if(action==='accept'){
        const [lo,hi]=pair(i.sender,i.recipient);
        if(!await one(c,"SELECT 1 FROM legacy_v40_friends WHERE user_low=$1 AND user_high=$2 AND state='accepted'",[lo,hi]))throw Error('Not friends');
        const match=await this.beginIn(c,[i.sender,i.recipient],'friendly',p);
        await c.query("UPDATE legacy_v40_invites SET state='accepted' WHERE id=$1",[inviteId]);return match;
      }
      await c.query('UPDATE legacy_v40_invites SET state=$2 WHERE id=$1',[inviteId,action==='cancel'?'cancelled':'declined']);return null;
    });
  }
  async abandonAfterRestart(){
    // Single Render instance: no live match survives a process restart. No rewards on crash.
    return this.tx(async c=>{
      await c.query("UPDATE legacy_v40_matches SET status='abandoned',finished_at=now() WHERE status='active'");
      await c.query('UPDATE legacy_v40_participants SET active=false WHERE active');
      await c.query("UPDATE legacy_v40_invites SET state='expired' WHERE state='pending' AND expires_at<=now()");
    });
  }
}
