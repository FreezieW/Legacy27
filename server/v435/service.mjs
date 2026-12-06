import {quote} from '../v42/rules.mjs';
import {periods,rank,newProfile,newChampions,qualified} from '../v40/competitive.mjs';
export const categories=['rivals','champions','value','squad','profit','wins','goals'];
const num=x=>Number(x)||0;
const rate=(w,g)=>g?Math.round(w/g*1000)/10:0;
const keys={rivals:['divisionScore','progress'],champions:['phase','points','wins'],value:['value'],squad:['rating','chemistry'],profit:['profit'],wins:['wins','rate'],goals:['goals','average']};
export function ranked(rows,category){
 const k=keys[category];if(!k)throw Error('Invalid category');
 return [...rows].sort((a,b)=>{if(a.available!==b.available)return a.available?-1:1;for(const x of k){const d=num(b[x])-num(a[x]);if(d)return d;}return a.id<b.id?-1:a.id>b.id?1:0;}).map((x,i)=>({...x,rank:x.available?i+1:null}));
}
export function pageRows(rows,category,user,allowed,page,presence){
 const all=ranked(allowed?rows.filter(r=>allowed.has(r.id)):rows,category);
 const publicRow=r=>{if(!r)return null;const {id,...safe}=r;return {...safe,self:id===user,...(allowed?{status:presence(id)}:{})};};
 const count=Math.min(100,all.length),pages=Math.max(1,Math.ceil(count/20)),p=Math.min(page,pages-1);
 return {rows:all.slice(p*20,Math.min(count,(p+1)*20)).map(publicRow),own:publicRow(all.find(r=>r.id===user)),total:all.length,page:p,pages};
}
export function createLeaderboards({pool,catalog,marketConfig,config,clock=()=>Date.now(),presence=()=> 'offline'}){
 const prices=new Map(catalog.DATA.players.map(p=>[p.id,quote(p,marketConfig)]));
 const cache=new Map();
 async function snapshot(category,window,period){
  const key=category+'|'+window,now=clock(),stamp=period.rivalsKey+'|'+period.championsKey;
  const old=cache.get(key);if(old&&old.stamp===stamp&&(old.pending||now-old.at<30000))return old.promise;
  const entry={stamp,at:now,pending:true};
  entry.promise=build(category,window,period).then(rows=>{entry.pending=false;entry.at=clock();return rows;},e=>{if(cache.get(key)===entry)cache.delete(key);throw e;});
  cache.set(key,entry);return entry.promise;
 }
 async function build(category,window,period){
  // Fetch only public identity and the fields needed for the chosen category.
  // Never send full account state, session records or password fields to the browser.
  const identity="SELECT u.id,u.name AS username,coalesce(nullif(left(c.state->>'clubName',48),''),u.name) AS club";
  const from=" FROM legacy_users u LEFT JOIN legacy_clubs c ON c.user_id=u.id ";
  let sql,args=[];
  if(category==='value'){
   sql=identity+", (i.user_id IS NOT NULL) AS initialized, coalesce(v.cards,'[]'::jsonb) AS cards"+from+
    " LEFT JOIN legacy_v42_initialized i ON i.user_id=u.id LEFT JOIN (SELECT owner_id,jsonb_agg(jsonb_build_array(player_id,n)) AS cards FROM (SELECT owner_id,player_id,count(*) AS n FROM legacy_v42_instances WHERE retired_at IS NULL GROUP BY owner_id,player_id) x GROUP BY owner_id) v ON v.owner_id=u.id";
  }else if(category==='squad'){
   sql=identity+", (i.user_id IS NOT NULL) AS initialized,c.state->>'formation' AS formation, coalesce(s.lineup,'[]'::jsonb) AS lineup"+from+
    " LEFT JOIN legacy_v42_initialized i ON i.user_id=u.id LEFT JOIN LATERAL (SELECT jsonb_agg(v.player_id ORDER BY x.ordinality) AS lineup FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(c.state->'squad')='array' THEN c.state->'squad' ELSE '[]'::jsonb END) WITH ORDINALITY x(card_id,ordinality) LEFT JOIN legacy_v42_instances v ON v.owner_id=u.id AND v.card_id=x.card_id AND v.retired_at IS NULL) s ON true";
  }else if(category==='champions'){
   sql=identity+", p.progress AS profile,h.progress AS entry"+from+" LEFT JOIN legacy_v40_profiles p ON p.user_id=u.id LEFT JOIN legacy_v40_champions h ON h.user_id=u.id AND h.weekend_key=$1::date";args=[period.championsKey];
  }else if(category==='profit'){
   const filter=window==='week'?" AND settled_at >= (($1::date + time '08:00') AT TIME ZONE 'Europe/Berlin')":"";
   if(window==='week')args=[period.rivalsKey];
   sql="WITH sales AS (SELECT seller,buyer,seller_net,sale_price FROM legacy_v42_auctions WHERE status='sold' AND buyer IS NOT NULL AND sale_price>0 AND seller_net>=0"+filter+"), totals AS (SELECT id,sum(income) AS income,sum(spend) AS spend FROM (SELECT seller AS id,seller_net AS income,0::bigint AS spend FROM sales UNION ALL SELECT buyer,0::bigint,sale_price FROM sales) a GROUP BY id) "+identity+", t.income,t.spend"+from+" LEFT JOIN totals t ON t.id=u.id";
  }else{
   const mode=category==='rivals'?"m.mode='rivals'":"m.mode IN ('rivals','playoffs','finals')";
   const filter=window==='week'?" AND m.week_key=$1::date":"";
   if(window==='week')args=[period.rivalsKey];
   sql="WITH totals AS (SELECT a.user_id,count(*) AS games,count(*) FILTER(WHERE m.winner=a.user_id) AS wins,count(*) FILTER(WHERE m.winner IS NULL) AS draws,count(*) FILTER(WHERE m.winner IS NOT NULL AND m.winner<>a.user_id) AS losses,count(*) FILTER(WHERE m.completion_kind='regular') AS regular_games,coalesce(sum(CASE WHEN m.completion_kind='regular' THEN CASE WHEN a.side=0 THEN m.score_home ELSE m.score_away END ELSE 0 END),0) AS goals,count(*) FILTER(WHERE m.completion_kind IS NULL) AS historical_unknown FROM legacy_v40_participants a JOIN legacy_v40_matches m ON m.id=a.match_id WHERE m.status='finished' AND m.score_home IS NOT NULL AND m.score_away IS NOT NULL AND "+mode+filter+" GROUP BY a.user_id) "+identity+", t.games,t.wins,t.draws,t.losses,t.regular_games,t.goals,t.historical_unknown"+(category==='rivals'?",p.progress AS profile":"")+from+" LEFT JOIN totals t ON t.user_id=u.id"+(category==='rivals'?" LEFT JOIN legacy_v40_profiles p ON p.user_id=u.id":"");
  }
  const {rows}=await pool.query(sql,args);
  return rows.map(r=>{
   const out={id:r.id,username:r.username,club:r.club,available:true};
   if(category==='value'){
    let value=0,count=0,unknown=0,best=null;
    for(const [id,n] of r.cards){const p=catalog.DATA.byId.get(id),v=prices.get(id);count+=num(n);if(v===undefined){unknown+=num(n);continue;}value+=v*num(n);if(!best||v>best.value||(v===best.value&&id<best.playerId))best={playerId:id,name:[p.first,p.last].filter(Boolean).join(' '),value:v};}
    return {...out,available:r.initialized,value,count,unknown,best};
   }
   if(category==='squad'){
    const team=r.lineup.map(id=>catalog.DATA.byId.get(id));
    const valid=r.initialized&&team.length===11&&team.every(Boolean)&&new Set(team.map(p=>p.id)).size===11&&team[0].pos==='TW'&&Object.hasOwn(catalog.DATA.formations,r.formation);
    return {...out,available:!!valid,rating:valid?Math.round(team.reduce((a,p)=>a+p.ovr,0)/11):null,chemistry:valid?catalog.chemistry.chemistryDetails(team,r.formation).total:null};
   }
   if(category==='profit'){const income=num(r.income),spend=num(r.spend);return {...out,income,spend,profit:income-spend};}
   if(category==='champions'){
    const p=r.profile||newProfile(config),e=r.entry||newChampions(),final=qualified(e,config),phase=final?2:e.entered?1:0,s=final?e.finals:e.playoffs;
    return {...out,phase,points:phase?s.points:p.qualification,wins:phase?s.wins:0,losses:phase?s.losses:0,games:phase?s.games:0,championRank:final?rank(s.points,config)?.name||null:phase?s.points>=config.champions.playoffs.qualificationScore?'I':s.points>=12?'II':'III':null};
   }
   const games=num(r.games),wins=num(r.wins),regularGames=num(r.regular_games),goals=num(r.goals);
   const stats={...out,games,wins,draws:num(r.draws),losses:num(r.losses),rate:rate(wins,games),regularGames,goals,average:regularGames?Math.round(goals/regularGames*100)/100:0,historicalUnknown:num(r.historical_unknown)};
   if(category==='rivals'){const p=r.profile||newProfile(config);return {...stats,division:p.division,divisionScore:10-p.division,progress:p.division===0?p.rating:p.stage,stage:p.stage,checkpoint:p.checkpoint};}
   return stats;
  });
 }
 return {async read(user,q){
  const category=q.get('category')||'rivals',scope=q.get('scope')||'global',requested=q.get('period')||'all',raw=q.get('page')||'0';
  if(!categories.includes(category)||!['global','friends'].includes(scope)||!['all','week','current'].includes(requested)||!/^\d{1,3}$/.test(raw))throw Object.assign(Error('Ungültige Bestenlisten-Auswahl'),{status:400});
  const window=['profit','wins','goals'].includes(category)?(requested==='week'?'week':'all'):category==='rivals'?'week':'current';
  const period=periods(clock(),config);
  let allowed=null;
  if(scope==='friends'){const f=await pool.query("SELECT CASE WHEN user_low=$1 THEN user_high ELSE user_low END AS id FROM legacy_v40_friends WHERE state='accepted' AND (user_low=$1 OR user_high=$1)",[user]);allowed=new Set([user,...f.rows.map(x=>x.id)]);}
  const rows=await snapshot(category,window,period);
  return {...pageRows(rows,category,user,allowed,Number(raw),presence),category,scope,period:window,week:period.rivalsKey,weekend:period.championsKey,updatedWithinSeconds:30,serverNow:clock()};
 }};
}
