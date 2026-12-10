import {OFFERS} from './catalog.mjs';
import {KITS} from '../v436/rules.mjs';
const host=window.LegacyV42Host;
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
let root=null,tab='packs',selected=null,owned=new Set(),ready=false,busy=false,error='',serial=0,refreshing=null;
const format=v=>v.toLocaleString('de-DE')+' COINS';
function preview(canvas,id,style=null,elapsed=0,back=false){
 if(!canvas||!KITS[id])return;
 const player=host?.clubPreview()?.players?.[9]||host?.catalog().find(p=>p.pos!=='TW');
 window.LegacyKitModel(canvas,player,KITS[id],style,elapsed,back);
}
function refresh(){
 if(refreshing)return refreshing;
 const work=(async()=>{
  if(!window.LegacyCustomization)throw Error('Personalisierung lädt noch');
  await window.LegacyCustomization.refresh();
  owned=new Set(window.LegacyCustomization.owned());ready=true;
 })();refreshing=work;
 return work.finally(()=>{if(refreshing===work)refreshing=null;});
}
function thumbnail(o){
 if(o.kind==='celebration')return '<span class="v486-dance-mark">'+['♪','L','♫'][o.celebration-3]+'</span>';
 const k=KITS[o.kit];
 return '<svg class="v486-shirt" viewBox="0 0 100 105" aria-hidden="true"><path d="M32 9 44 14Q50 21 56 14L68 9 91 23 80 46 73 40V94H27V40L20 46 9 23Z" fill="'+k.main+'" stroke="'+k.secondary+'" stroke-width="2"/><image href="/v486/assets/'+o.kit+'-front-v1.webp" x="28" y="21" width="44" height="70" preserveAspectRatio="xMidYMid meet"/><path d="M32 9 44 14Q50 22 56 14L68 9M10 24 20 46M90 24 80 46" fill="none" stroke="'+k.secondary+'" stroke-width="3"/></svg>';
}
function render(){
 if(!root?.isConnected)return;const token=++serial;root.dataset.tab=tab;
 const nav='<nav class="c436-subtabs v486-nav" aria-label="Shop-Kategorien">'+[['packs','PACKS'],['kits','TRIKOTS'],['celebrations','TORJUBEL']].map(([id,label])=>'<button data-v486-tab="'+id+'" class="'+(tab===id?'active':'')+'" aria-pressed="'+(tab===id)+'">'+label+'</button>').join('')+'</nav>';
 if(tab==='packs'){root.innerHTML=nav;return;}
 const kind=tab==='kits'?'kit':'celebration',offers=Object.entries(OFFERS).filter(([,o])=>o.kind===kind);
 if(!offers.some(([id])=>id===selected))selected=offers[0][0];
 const o=OFFERS[selected],isKit=o.kind==='kit',has=owned.has(selected);
 root.innerHTML=nav+'<div class="v486-surface"><header><small>LEGACY 27 / COMMUNITY COLLECTION</small><h2>'+esc(isKit?'COMMUNITY-TRIKOTS':'TORJUBEL')+'</h2><p>Dauerhaft verfügbar · nur LEGACY-Coins · nicht handelbar</p></header><div class="v486-offers">'+offers.map(([id,item])=>'<button data-v486-select="'+id+'" class="v486-offer '+(id===selected?'active':'')+'" aria-pressed="'+(id===selected)+'">'+thumbnail(item)+'<strong>'+esc(item.name)+'</strong><span>'+(owned.has(id)?'BESITZT':format(item.price))+'</span></button>').join('')+'</div><div class="v486-detail"><div class="v486-models"><figure><canvas data-v486-front></canvas><figcaption>'+(isKit?'VORDERSEITE':'ANIMATION')+'</figcaption></figure>'+(isKit?'<figure><canvas data-v486-back></canvas><figcaption>RÜCKSEITE</figcaption></figure>':'')+'</div><div class="v486-buy"><h2>'+esc(o.name)+'</h2><p>'+format(o.price)+'</p><p role="status">'+esc(error||(!ready?'Besitz wird geprüft …':has?'BESITZT':'NICHT IM BESITZ'))+'</p>'+(has?'<button data-v486-equip="'+selected+'">ZUR AUSRÜSTUNG</button>':'<button data-v486-buy="'+selected+'" '+(!ready||busy?'disabled':'')+'>'+(busy?'KAUF WIRD VERARBEITET':'KAUFEN')+'</button>')+(!ready&&error?'<button data-v486-retry>ERNEUT PRÜFEN</button>':'')+'</div></div></div>';
 const front=root.querySelector('[data-v486-front]'),back=root.querySelector('[data-v486-back]');
 if(isKit){
  const show=()=>{if(token!==serial||!front.isConnected)return;preview(front,o.kit);preview(back,o.kit,null,0,true);};
  show();void window.LegacyCosmeticImages?.([o.kit]).then(show);return;
 }
 const start=performance.now();let last=0;
 function step(t){if(token!==serial||!front.isConnected)return;if(t-last>=40){last=t;preview(front,'ocean',o.celebration,Math.min(3.12,(t-start)/1000));}if(t-start<3120)requestAnimationFrame(step);}
 requestAnimationFrame(step);
}
async function load(clear=true){try{await refresh();if(clear)error='';}catch(e){ready=false;if(clear)error=e.message;}render();}
function mount(){
 const next=document.querySelector('#v486-shop');if(!next||next===root)return;
 root=next;render();
 root.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b||busy)return;
  if(b.dataset.v486Tab){if(!['packs','kits','celebrations'].includes(b.dataset.v486Tab))return;tab=b.dataset.v486Tab;selected=null;error='';render();if(tab!=='packs')void load();return;}
  if(b.hasAttribute('data-v486-retry')){void load();return;}
  if(b.dataset.v486Select&&Object.hasOwn(OFFERS,b.dataset.v486Select)){selected=b.dataset.v486Select;render();return;}
  const id=b.dataset.v486Buy||b.dataset.v486Equip;if(!Object.hasOwn(OFFERS,id))return;
  const o=OFFERS[id];
  if(b.dataset.v486Equip){if(owned.has(id))window.LegacyCustomization.openEquipment(o.kind);return;}
  if(!ready||owned.has(id)||!confirm(o.name+' für '+format(o.price)+' dauerhaft kaufen?'))return;
  busy=true;error='';render();
  try{await window.LegacyV42.economy('cosmetic486-buy',{id});await refresh();host.toast(o.name+' freigeschaltet');}
  catch(e){error=e.message;try{await refresh();}catch{}}
  finally{busy=false;render();}
 });
 if(tab!=='packs')void load();
}
window.LegacyCosmetics={mount};
mount();
addEventListener('legacy-customization-ready',()=>{mount();if(tab!=='packs'&&root?.isConnected)void load();});
