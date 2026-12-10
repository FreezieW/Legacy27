import {randomUUID} from 'node:crypto';
import {kind} from '../v42/economy-config.mjs';
import {persistEconomyDelta} from '../v42/economy.mjs';
const fail=()=>{throw Object.assign(Error('81+ Upgrade: genau drei verfügbare Goldspieler ab 75 erforderlich (keine aktive Startelf/gelisteten Karten).'),{status:400});};
export async function upgrade81(host,c,user,args,clubs,before,locked){
 const ids=args?.ids;
 if(!Array.isArray(ids)||ids.length!==3||new Set(ids).size!==3||ids.some(id=>typeof id!=='string'||locked.has(id)||before.squad.includes(id)))fail();
 for(const id of ids){const card=before.cards.find(x=>x.id===id),p=card&&host.catalog.byId.get(card.playerId);if(!p||kind(p)!=='standard'||p.rarity!=='gold'||p.ovr<75)fail();}
 // Same weighted standard-only earned reward pool as existing 81+ rewards.
 const [draw]=host.economy.packEngine.earned({count:1,min:81,rarity:'gold',seasonReward:true,rare:1});
 if(!draw||draw.player.ovr<81||kind(draw.player)!=='standard')throw Error('Invalid upgrade reward');
 const id=randomUUID(),card={id,instanceId:id,playerId:draw.player.id,type:draw.type,tradeable:false,games:0,goals:0,assists:0};
 const next={...before,cards:[...before.cards.filter(x=>!ids.includes(x.id)),card]};
 await persistEconomyDelta(c,user,before,next,locked);clubs.set(user,next);await host.persist(c,clubs);
 return {message:'81+ Upgrade abgeschlossen',reward:card};
}
