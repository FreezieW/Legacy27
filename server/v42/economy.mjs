// Run only hash-verified original game rules with server-owned state and server-selected inputs.
// No arbitrary code, pack specification, score or balance from the browser is accepted.
import {patchSquadBattleRanks} from '../v471/ranks.mjs';
import {randomUUID,randomInt,createHash} from 'node:crypto';
import {originalCatalog} from '../v40/roster.mjs';
import {PACKS,LEGACY_REWARD_PACKS,availability,matchReward} from './economy-config.mjs';
import {compilePackEngine} from './pack-engine.mjs';
import {assertRegistryOwnership,registerMint,retireRegistry} from './ownership.mjs';
const ORIGINAL_SHA='bd8bef011952cdfc348526d386e64e4a931fefbc6ef48ade444f72706bfdcf4e';
const fail=m=>{throw Error(m);};
export function identifyEarnedPacks(state){if(!Array.isArray(state.unopened))return false;let changed=false;for(const p of state.unopened)if(!p.instanceId){p.instanceId=randomUUID();changed=true;}return changed;}
function section(source,a,b){const i=source.indexOf(a),j=source.indexOf(b,i+a.length);if(i<0||j<=i)fail('Missing original economy anchor: '+a);return source.slice(i,j);}
const secureMath=Object.create(Math,{random:{value:()=>randomInt(0,2**48-1)/2**48}});
export function compileLegacyEconomy(source,{clock=Date.now}={}){
 if(createHash('sha256').update(source).digest('hex')!==ORIGINAL_SHA)fail('Original economy verification failed');
 const catalog=originalCatalog(source),DATA=catalog.DATA;const initialNow=clock();function compileEngines(now){const shop=compilePackEngine(DATA.players,{now}),reward=compilePackEngine(DATA.players,{now,specs:LEGACY_REWARD_PACKS});return {...shop,openEarnedStandard:reward.open};}let packEngine=compileEngines(initialNow),cachedAvailability=availabilityKey(initialNow);
 function availabilityKey(now){return DATA.players.filter(p=>availability(p,now).channels.includes('pack')&&availability(p,now).active).map(p=>p.id).join('|');}
 function getPackEngine(now=clock()){const key=availabilityKey(now);if(key!==cachedAvailability){packEngine=compileEngines(now);cachedAvailability=key;}return packEngine;}
 source=patchSquadBattleRanks(source);
 const chunks=[
  section(source,'function fresh(){','\nlet state;try'),
  section(source,'state.settings={...fresh().settings,...state.settings};','\nlet seasonTab='),
  section(source,'function betaExpired(){','\n// Old v1 saves'),
  section(source,'const SB_WEEK=7*86400000;','let sbTab='),
  section(source,'function sbWeekStart(now=Date.now()){','function sbClock(){'),
  section(source,'function sbRank(points){','function sbData(club){').replace("['icon','hero','pro'].includes(p.type)","['icon','hero','pro','forgotten-ballers','founding-legends'].includes(p.type)"),
  section(source,'function sbData(club){','function sbRewardsHTML(').replaceAll('packs.find(','legacyRewardPacks.find('),
  section(source,'const SBC32={','function sbcProgressCount('),
  section(source,'function sbc32Confirm(){','const packs=['),
  section(source,'const packs=[','function packTheme(').replace('const packs=','const legacyRewardPacks='),
  'const packs='+JSON.stringify(PACKS)+';',
  section(source,'function confirmSBC(){','\n // Original FUT 21-inspired tunnel walkout'),
  section(source,'function openPack(spec,earnedIndex=null){','function exportSave(){'),
  section(source,'function pickOppositionEleven(home,forcedClub=null){','function startMatch(mode,forcedClub=null){').replace("p.type==='pro')continue;","p.type==='pro'||p.type==='forgotten-ballers'||p.type==='founding-legends')continue;"),
  section(source,'function finishMatch(result,mode){','function exitMatch(){').replace('(won?380:draw?220:130)+a*65','(verifiedMatch.reward??reward(result.score)).total')
 ];
 const program=new Function('DATA','Math','Date','initial','action','args','locked','verifiedMatch','mint','chemistryDetails','effectiveMatchPlayer','packEngine','reward',[
  'const state=initial||fresh(),number=n=>Number(n||0).toLocaleString("de-DE");let saves=0,message="",draw=null,sbcGroup="neymar",sbcSegment=0,sbcScreen="overview",sbcSelection=[],sbActiveBattle=null,lastBattleAward=null,matchSummary=null,matchCoinsAward=0,matchXPAward=0;',
  'const save=()=>saves++,render=()=>{},toast=x=>message=String(x),modal=()=>{},closeModal=()=>{},cardHTML=()=>"",showMatchHub=()=>{},playPackCinema=(spec,cards)=>draw={spec,cards};',
  'const pById=id=>DATA.byId.get(id)||null,cardById=id=>state.cards.find(c=>c.id===id),pForCard=id=>pById(cardById(id)?.playerId),squadPlayers=()=>state.squad.map(pForCard).filter(Boolean),makeOwned=(p,type=p.type||"common")=>mint(p,type);',
  ...chunks,
  'const invalid=()=>{throw Error("Invalid economy action")};',
  'if(action==="prepare"){if(!state.settings.cameraUpdate3){if(Number(state.settings.zoom)<=1.85)state.settings.zoom=2.05;state.settings.cameraUpdate3=true;}return {state};}',
  'if(action==="pack"){const earned=args.earnedIndex;let spec,drawn;if(earned===null||earned===undefined){spec=packs.find(p=>p.id===args.packId);if(!spec)invalid();if(state.coins<spec.cost)throw Error("Insufficient coins or invalid balance");drawn=packEngine.open(spec.id);state.coins-=spec.cost;}else{if(!Number.isSafeInteger(earned)||earned<0||earned>=state.unopened.length)invalid();const p=state.unopened[earned];if(!p||typeof args.earnedId!=="string"||p.instanceId!==args.earnedId||!Number.isInteger(p.count)||p.count<1||p.count>5||!Number.isInteger(p.min)||p.min<1||p.min>99)invalid();spec={...p,id:p.type||p.id,rarity:p.rarity||"gold"};drawn=p.seasonReward?(p.standardPack?packEngine.openEarnedStandard(p.standardPack):packEngine.earned(spec)):packEngine.earned(spec);state.unopened.splice(earned,1);}const cards=drawn.map(({player,type})=>{const c=mint(player,type);if(spec.seasonReward)c.tradeable=false;return c;});state.cards.push(...cards);state.activity.packsOpened++;const qual=spec.rarity==="bronze"?"bronzePacks":spec.rarity==="silver"?"silverPacks":"goldPacks";state.activity[qual]=(state.activity[qual]||0)+1;save();playPackCinema(spec,cards);}',
  'else if(action==="objective"){if(typeof args.id!=="string")invalid();claim(args.id);}',
  'else if(action==="season-goal"){invalid();}',
  'else if(action==="season-level"){invalid();}',
  'else if(action==="sbc"){const g=args.group,i=args.segment;if(!Object.hasOwn(SBC32,g)||!Number.isInteger(i)||i<0||i>=SBC32[g].tasks.length)invalid();sbcGroup=g;sbcSegment=i;const draft=sbcDraft(g,i);if(draft.some(id=>locked.has(id)))invalid();sbc32Confirm();}',
  'else if(action==="legacy-sbc"){const ids=args.ids;if(!Array.isArray(ids)||ids.length!==3||new Set(ids).size!==3||ids.some(id=>!cardById(id)||locked.has(id)||state.squad.includes(id)))invalid();const ps=ids.map(pForCard);if(ps.some(x=>!x)||ps.reduce((s,p)=>s+p.ovr,0)/3<70||!ps.some(p=>p.rarity==="gold"))invalid();sbcSelection=ids;confirmSBC();}',
  'else if(action==="sb-setup"){sbSetup();save();}',
  'else if(action==="sb-refresh"){sbRoundRefresh();}',
  'else if(action==="sb-claim"){sbClaimRewards();}',
  'else if(action==="match-options"){const mode=args.mode;if(!["squad","friendly"].includes(mode)||state.squad.some(id=>locked.has(id)))invalid();const baseHome=squadPlayers();if(baseHome.length!==11)invalid();const chemData=chemistryDetails(state.squad.map(pForCard),state.formation),home=baseHome.map((p,i)=>effectiveMatchPlayer(p,chemData.perPlayer[i]));const forced=mode==="squad"?args.club:null;if(mode==="squad"){const sb=sbSetup();if(!sb.opponents.includes(forced)||sb.played.includes(forced))invalid();sbActiveBattle=sbData(forced);}const away=pickOppositionEleven(baseHome,forced);if(away.length!==11)invalid();return {state,options:{...state.settings,home,away,formation:state.formation,chemistry:chemData.total,difficulty:sbActiveBattle?.difficulty??state.settings.difficulty,minutes:state.settings.minutes},battle:sbActiveBattle?{club:sbActiveBattle.club,overall:sbActiveBattle.overall,difficulty:sbActiveBattle.difficulty}:null};}',
  'else if(action==="verified-match"){if(!verifiedMatch||!["friendly","squad"].includes(verifiedMatch.mode)||!Array.isArray(verifiedMatch.result?.score))invalid();sbActiveBattle=verifiedMatch.battle||null;finishMatch(verifiedMatch.result,verifiedMatch.mode);}',
  'else invalid();',
  'if(!saves)invalid();return {state,message,draw,matchAward:lastBattleAward,coinsAward:matchCoinsAward,xpAward:matchXPAward};'
 ].join('\n'));
 function run(initial,action,args={},locked=new Set(),verifiedMatch=null){
  // The trusted original starter factory generates independent clubs. Existing data are cloned.
  const data=initial?DATA:{...DATA,starter:DATA.makeStarter(DATA.players)};
  const mint=(p,type)=>{if(!DATA.byId.has(p.id))fail('Unknown catalog mint');const id=randomUUID();return {id,instanceId:id,playerId:p.id,type,tradeable:availability(p,clock()).tradeable===true,games:0,goals:0,assists:0};};
  const copy=initial?structuredClone(initial):null;if(copy)identifyEarnedPacks(copy);const r=program(data,secureMath,Date,copy,action,args,locked,verifiedMatch,mint,catalog.chemistry.chemistryDetails,catalog.chemistry.effectiveMatchPlayer,getPackEngine(),matchReward);identifyEarnedPacks(r.state);return r;
 }
 return {catalog:DATA,get packEngine(){return getPackEngine();},packOdds:()=>{const now=clock();return getPackEngine(now).publicOdds(now);},prepare:state=>run(state,'prepare').state,command:(state,action,args,locked)=>{if(action==='verified-match'||action==='match-options'||action==='prepare')fail('Internal economy action');return run(state,action,args,locked);},matchOptions:(state,args,locked)=>run(state,'match-options',args,locked),settleVerified:(state,verifiedMatch,locked)=>run(state,'verified-match',{},locked,verifiedMatch)};
}
export async function persistEconomyDelta(c,user,before,after,locked){
 const old=new Map(before.cards.map(x=>[x.id,x])),next=new Map(after.cards.map(x=>[x.id,x]));
 for(const [id,card] of old)if(!next.has(id)){if(locked.has(id))fail('Listed card locked');await retireRegistry(c,user,card,{allowUntradeable:true});}
 for(const [id,card] of next)if(!old.has(id)){await registerMint(c,user,card);}
 if(!Number.isSafeInteger(after.coins)||after.coins<0)fail('Invalid resulting balance');
}
