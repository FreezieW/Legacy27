// Cosmetic-only, shared deterministic server/browser contract.
export const KITS=Object.freeze({
 ocean:{name:'Ocean Blue',main:'#176acb',secondary:'#e9ecef',shorts:'#e9ecef',socks:'#176acb',pattern:'solid'},
 crimson:{name:'Crimson Away',main:'#c52840',secondary:'#f6d5aa',shorts:'#262c47',socks:'#c52840',pattern:'solid'},
 ivory:{name:'Ivory Classic',main:'#f3f0e2',secondary:'#263b53',shorts:'#f3f0e2',socks:'#f3f0e2',pattern:'solid'},
 midnight:{name:'Midnight Gold',main:'#171b2a',secondary:'#d8a34c',shorts:'#171b2a',socks:'#d8a34c',pattern:'stripe'},
 emerald:{name:'Emerald Stripes',main:'#117556',secondary:'#e1f3ea',shorts:'#0f4037',socks:'#117556',pattern:'stripe'},
 amber:{name:'Amber Heritage',main:'#f3bf43',secondary:'#263243',shorts:'#263243',socks:'#f3bf43',pattern:'diagonal'},
 violet:{name:'Violet Storm',main:'#6234b5',secondary:'#e8b3ed',shorts:'#25213c',socks:'#6234b5',pattern:'diagonal'},
 sky:{name:'Sky Classic',main:'#8ed5ef',secondary:'#172c48',shorts:'#172c48',socks:'#8ed5ef',pattern:'stripe'},
 'community-midnight':{name:'Midnight Legacy',main:'#24272d',secondary:'#cbd0d9',shorts:'#111319',socks:'#111319',pattern:'solid',cosmetic:'community-midnight'},
 'community-neon':{name:'Neon Legacy',main:'#f7f5f2',secondary:'#d52742',shorts:'#d52742',socks:'#d52742',pattern:'solid',cosmetic:'community-neon'},
 'community-street':{name:'Street Legacy',main:'#45c8d7',secondary:'#151b21',shorts:'#151b21',socks:'#45c8d7',pattern:'solid',cosmetic:'community-street'}
});
export const celebrations=Object.freeze({0:'Sprungjubel',1:'Drehung',2:'Arme hoch',3:'Griddy',4:'Take the L',5:'Waka Waka'});
export const slots=['home','away','third'];
export const situations={before:['flags','choreography','smoke','pyro'],goal:['cheer','flags','pyro','smoke'],late:['intense','choreography','volume','pyro','smoke'],during:['flags','blocks','support']};
const palette=/^#[0-9a-f]{6}$/i;
export function defaults(){return {kits:{home:'ocean',away:'crimson',third:'ivory'},celebration:0,ultras:{primary:'#176acb',secondary:'#f3f0e2',pyroColor:'#c52840',smokeColor:'#8ed5ef',flags:'club',banner:'LEGACY 27',choreography:'stripes',intensity:70,events:Object.fromEntries(Object.entries(situations).map(([k,v])=>[k,Object.fromEntries(v.map(x=>[x,true]))]))}};}
const fail=()=>{throw Object.assign(Error('Ungültige Vereinspersonalisierung'),{status:400});};
export function validateConfig(v){
 const u=v?.ultras,k=v?.kits;
 if(!k||!u||!Object.hasOwn(KITS,k.home)||!Object.hasOwn(KITS,k.away)||!(k.third===null||Object.hasOwn(KITS,k.third))||!Number.isInteger(v.celebration)||!Object.hasOwn(celebrations,v.celebration))fail();
 if(new Set(slots.map(x=>k[x]).filter(Boolean)).size!==slots.map(x=>k[x]).filter(Boolean).length)fail();
 if(!['primary','secondary','pyroColor','smokeColor'].every(x=>typeof u[x]==='string'&&palette.test(u[x]))||!['club','stripes','checkered','none'].includes(u.flags)||!['stripes','mosaic','crest','none'].includes(u.choreography)||typeof u.banner!=='string'||u.banner.length>32||/[\u0000-\u001f\u007f]/.test(u.banner)||!Number.isInteger(u.intensity)||u.intensity<0||u.intensity>100)fail();
 const events={};for(const [key,fields] of Object.entries(situations)){events[key]={};for(const x of fields){const value=u.events?.[key]?.[x];if(key==='late'&&['pyro','smoke'].includes(x)&&value===undefined){if(typeof u.events?.goal?.[x]!=='boolean')fail();events[key][x]=u.events.goal[x];}else{if(typeof value!=='boolean')fail();events[key][x]=value;}}}
 return {kits:Object.fromEntries(slots.map(x=>[x,k[x]])),celebration:v.celebration,ultras:{primary:u.primary.toLowerCase(),secondary:u.secondary.toLowerCase(),pyroColor:u.pyroColor.toLowerCase(),smokeColor:u.smokeColor.toLowerCase(),flags:u.flags,banner:u.banner,choreography:u.choreography,intensity:u.intensity,events}};
}
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const lum=c=>rgb(c).reduce((s,v,i)=>s+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4),0);
const diff=(a,b)=>Math.hypot(...rgb(a).map((v,i)=>v-rgb(b)[i]));
const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
export function contrasts(a,b){
 if(!a||!b)return false;
 const primary=diff(a.main,b.main),light=ratio(a.main,b.main);
 const samePattern=a.pattern!=='solid'&&b.pattern!=='solid'&&diff(a.main,b.secondary)<.33&&diff(a.secondary,b.main)<.33;
 const weighted=.72*primary+.18*diff(a.secondary,b.secondary)+.10*diff(a.shorts,b.shorts);
 return !samePattern&&primary>=.46&&weighted>=.38&&(light>=1.55||primary>=.88);
}
export function available(config){return slots.map(s=>config.kits[s]).filter(Boolean);}
export function resolveKits(configs,chosen){
 const orders=configs.map((c,i)=>[...new Set([...(available(c).includes(chosen[i])?[chosen[i]]:[]),...available(c)])]);
 for(const a of orders[0])for(const b of orders[1])if(contrasts(KITS[a],KITS[b]))return [a,b];
 // Neutral emergency kits only if the two configured sets cannot be distinguished.
 for(const a of orders[0])for(const b of ['ivory','midnight','amber','crimson','ocean'])if(contrasts(KITS[a],KITS[b]))return [a,b];
 return ['midnight','ivory'];
}
export function kitPair(configs,chosen){return resolveKits(configs,chosen).map(id=>KITS[id]);}
export function makeSelection(configs,now){return {configs,chosen:[configs[0].kits.home,configs[1].kits.away],deadline:now+5000};}
export function choose(selection,side,id,now){if(!selection||now>=selection.deadline||![0,1].includes(side)||!available(selection.configs[side]).includes(id))return false;selection.chosen[side]=id;return true;}
export function selectionPacket(selection,now){return {deadline:selection.deadline,serverNow:now,choices:selection.configs.map(c=>c.kits),desired:[...selection.chosen],selected:resolveKits(selection.configs,selection.chosen),celebrations:selection.configs.map(c=>c.celebration),ultras:selection.configs.map(c=>validateConfig(c).ultras)};}
