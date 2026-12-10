import {randomUUID} from 'node:crypto';
import {kind} from '../v42/economy-config.mjs';
import {persistEconomyDelta} from '../v42/economy.mjs';
const fail=()=>{throw Object.assign(Error('81+ Upgrade: genau drei verfügbare Goldspieler ab 75 erforderlich (keine aktive Startelf/gelisteten Karten).'),{status:400});};
export async function upgrade81(host,c,user,args,clubs,before,locked){
 const ids=args?.ids;
 if(!Array.isArray(ids)||ids.length!==3||new Set(ids).size!==3||ids.some(id=>typeof id!=='string'||locked.has(id)||before.squad.includes(id)))fail();
 for(const id of ids){const card=before.cards.find(x=>x.id===id),p=card&&host.catalog.byId.get(card.playerId);if(!p||kind(p)!=='standard'||p.rarity!=='gold'||p.ovr<75)fail();}
 // Defer the exact same server-only weighted reward draw until pack opening.
 const pack={instanceId:randomUUID(),id:'upgrade81',type:'upgrade81',name:'81+ SPIELER-PACK',desc:'1 Spieler · 81+ · untauschbar',rarity:'gold',count:1,min:81,rare:1,seasonReward:true,tradeable:false};
 const next={...before,cards:before.cards.filter(x=>!ids.includes(x.id)),unopened:[...before.unopened,pack]};
 await persistEconomyDelta(c,user,before,next,locked);clubs.set(user,next);await host.persist(c,clubs);
 return {message:'81+ Spieler-Pack erhalten – SHOP → MEINE PACKS',reward:pack};
}
