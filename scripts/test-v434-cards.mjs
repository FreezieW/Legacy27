import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {originalCatalog} from '../server/v40/roster.mjs';
import {decorateCards} from '../server/v434/presentation.mjs';
import {styles,cardAssets} from '../server/v434/designs.mjs';

export const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const html=decorateCards(original);
const begin=html.indexOf('function name(p)'),end=html.indexOf('function renderHeader()',begin);
assert(begin>=0&&end>begin);
export const rendererSource=html.slice(begin,end);
export const fixtures=[
 ['bronze','bronze','common','Bundesliga'],['silver','silver','common','Bundesliga'],['gold','gold','common','Bundesliga'],
 ['totw','gold','totw','Premier League'],['hero','hero','hero','HERO'],['icon','icon','icon','ICON LEGENDS'],
 ['potm-pl','gold','potm','Premier League'],['potm-ll','gold','potm','La Liga'],['potm-bl','gold','potm','Bundesliga'],
 ['potm-sa','gold','potm','Serie A'],['potm-l1','gold','potm','Ligue 1'],['forgotten','gold','forgotten-ballers','Serie A']
];
export function createRenderer(){
 return new Function('escapeHtml',rendererSource+'\nreturn {cardHTML,cardDesign,transparentPortrait,fallbackPortraitURL};')(s=>String(s??'').replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x])));
}
const catalog=originalCatalog(original).DATA,after=originalCatalog(html).DATA;
assert.equal(JSON.stringify(after.players),JSON.stringify(catalog.players),'original catalog unchanged');
assert.equal(Object.keys(styles).length,12);assert.equal(Object.keys(cardAssets).length,12);
assert.equal(new Set(Object.values(cardAssets)).size,12);
for(const [key,asset] of Object.entries(cardAssets)){assert(asset.includes('viewBox="0 0 240 416"'));assert(asset.includes('clipPath'));assert(asset.includes('pattern id="grain"'));assert(asset.length<20000);assert(!asset.includes('data:image')&&!asset.includes('http://www.w3.org/2000/svg" href'));assert(key.endsWith('.svg'));}
const {cardHTML,cardDesign,fallbackPortraitURL}=createRenderer();
const henry=catalog.byId.get('ICON006');assert(henry&&henry.last==='Henry');
const gk=catalog.players.find(p=>p.pos==='TW'),field=catalog.players.find(p=>p.rarity==='gold'&&p.pos!=='TW');
for(const [design,rarity,type,league] of fixtures){
 const p={...field,rarity,type,league},markup=cardHTML(p);
 assert.equal(cardDesign(p,type,rarity),design);assert(markup.includes('data-card-art="'+design+'"'));assert(markup.includes('>'+field.ovr+'</div>'));
 for(const k of ['PAC','SHO','PAS','DRI','DEF','PHY'])assert(markup.includes('<b>'+field.stats[k]+'</b><i>'+k+'</i>'));
 const goalie=cardHTML({...gk,rarity,type,league});for(const k of ['DIV','HAN','KIC','REF','SPD','POS'])assert(goalie.includes('<b>'+gk.stats[k]+'</b><i>'+k+'</i>'));
}
assert(cardHTML(henry).includes('data-card-art="icon"'));assert(cardHTML(henry).includes('>Henry</div>'));assert(cardHTML(henry).includes('>'+henry.ovr+'</div>'));
const pixel=decodeURIComponent(fallbackPortraitURL(henry).split(',')[1]);assert(pixel.includes('viewBox="40 20 200 260"'));assert(!pixel.includes('#09131d'));assert(!pixel.includes('width="24" height="26"'));assert(!pixel.includes('width="22" height="23"'));
assert(cardHTML({...field,last:'Ein außergewöhnlich langer Spielername'}).includes('card-long'));
assert(catalog.players.filter(p=>p.type==='forgotten-ballers').length===15);assert(catalog.players.every(p=>p.type!=='potm'),'POTM templates do not add active players');
console.log('V43.4 12 vector templates, original catalog equality, all six outfield and GK stats, Henry alpha source, long names and unreleased content guards passed');
