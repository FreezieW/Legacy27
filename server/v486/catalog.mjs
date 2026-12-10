// Stable identifiers and prices; no client-supplied prices or grants.
export const OFFERS=Object.freeze({
 'community-midnight':Object.freeze({kind:'kit',name:'Midnight Legacy',price:5000,kit:'community-midnight'}),
 'community-neon':Object.freeze({kind:'kit',name:'Neon Legacy',price:5000,kit:'community-neon'}),
 'community-street':Object.freeze({kind:'kit',name:'Street Legacy',price:5000,kit:'community-street'}),
 'griddy':Object.freeze({kind:'celebration',name:'Griddy',price:7500,celebration:3}),
 'take-the-l':Object.freeze({kind:'celebration',name:'Take the L',price:7500,celebration:4}),
 'waka-waka':Object.freeze({kind:'celebration',name:'Waka Waka',price:7500,celebration:5})
});
export function offer(id){return typeof id==='string'&&Object.hasOwn(OFFERS,id)?OFFERS[id]:null;}
export function requiredOffers(config){
 const required=[];
 for(const [id,o] of Object.entries(OFFERS)){
  if(o.kind==='kit'&&Object.values(config.kits||{}).includes(o.kit)||o.kind==='celebration'&&config.celebration===o.celebration)required.push(id);
 }
 return required;
}
