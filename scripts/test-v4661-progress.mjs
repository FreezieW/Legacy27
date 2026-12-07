import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {progressSteps,progressStyles,installProgress} from '../server/v4661/progress.mjs';
import {clubPatch,repairPlayed} from '../server/v42/settlement-patch.mjs';
const src=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),a=src.indexOf('const SB_RANKS='),b=src.indexOf('let sbTab=',a);const ranks=new Function(src.slice(a,b)+';return SB_RANKS;')();
const award=(from,to)=>({oldPoints:from,newPoints:to,total:to-from,base:170,goals:0,conceded:0,cleanSheet:125,level:0,score:[0,0]});
assert.equal(progressSteps(award(10,30),ranks).finalRank,0);assert.deepEqual(progressSteps(award(400,500),ranks).steps,[{from:400,to:450,rank:0,promote:1},{from:450,to:500,rank:1,promote:null}]);assert.equal(progressSteps(award(100,3000),ranks).steps.filter(x=>x.promote!==null).length,4);assert.equal(progressSteps(award(19000,22000),ranks).finalRank,ranks.length-1);assert.equal(progressSteps(award(20000,21000),ranks).steps.length,1);
const state={coins:500,cards:[{id:'a',playerId:'x',games:0}],squadBattles:{week:1000,points:100,round:2,opponents:['A','B'],played:[],history:[{club:'A',round:2,score:[1,0],points:100,date:1100,matchId:'id'},{club:'B',round:2,score:[2,0],points:100,date:1100}]}};
assert.equal(repairPlayed(state,[]),state);const repaired=repairPlayed(state,[{id:'id',battle:{club:'A'},receipt:{score:[1,0],matchAward:{total:100}}}]);assert.deepEqual(repaired.squadBattles.played,['A']);assert.equal(repaired.coins,state.coins);assert.equal(repaired.squadBattles.points,100);
const next={...state,coins:1400,cards:[{...state.cards[0],games:1}]};assert.deepEqual(clubPatch(state,next,10,new Set()),{baseRevision:9,revision:10,fields:{coins:1400},cards:next.cards,locked:[]});
console.log('V4661 rank thresholds, overflow, top rank, authoritative repair and compact receipt tests passed');
if(process.argv.includes('--browser')){
 const {chromium}=await import('playwright');const browser=await chromium.launch({headless:true});try{
 for(const [width,height] of [[390,844],[820,1180],[1440,900]]){
  const page=await browser.newPage({viewport:{width,height}});let requests=0;page.on('request',()=>requests++);await page.setContent('<style>body{margin:0;background:#111}#match-overlay{display:flex;justify-content:center;align-items:center;height:100dvh}.sb-rank-badge{padding:6px;border:1px solid #ccc;font:12px system-ui}'+progressStyles+'</style><div id="match-overlay"></div><script>('+installProgress.toString()+')('+progressSteps.toString()+');window.exits=0;window.sounds=0;</script>');
  for(const [from,to,skip] of [[100,125,false],[400,500,false],[100,3100,false],[19000,22000,true],[20000,21000,true]]){
   await page.evaluate(({award,ranks})=>{window.LegacyV4661Progress.show(document.getElementById('match-overlay'),award,ranks,{badge:r=>'<div class="sb-rank-badge">'+r.name+'</div>',number:n=>n.toLocaleString('de-DE'),onExit:()=>{window.exits++;},sound:()=>window.sounds++});},{award:award(from,to),ranks});
   if(skip)await page.locator('.v4661-skip').click();
   await page.waitForFunction(()=>!document.querySelector('.v4661-continue').disabled,{},{timeout:6500});assert.equal(await page.locator('[data-count]').innerText(),to.toLocaleString('de-DE')+' PKT.');assert.equal(await page.locator('[data-left]').innerText(),ranks[progressSteps(award(from,to),ranks).finalRank].name);
   if(to>=19500){assert.equal(await page.locator('[data-right]').innerText(),'');assert.match(await page.locator('[data-next]').innerText(),/HÖCHSTER/);}
   const geometry=await page.locator('.v4661-progress').evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth,wide:[...el.querySelectorAll('*')].filter(n=>n.getBoundingClientRect().right>el.getBoundingClientRect().right+1).map(n=>n.className||n.tagName)}));assert(geometry.scroll<=geometry.client+1,'responsive horizontal overflow '+JSON.stringify({width,height,from,to,...geometry}));
   await page.locator('.v4661-continue').click();
  }
  assert.equal(await page.evaluate(()=>window.exits),5);assert.equal(requests,0,'animation must not request server rewards');await page.close();
 }
 }finally{await browser.close();}console.log('V4661 progress Chromium smartphone/tablet/desktop, real promotions, skip, top rank, zero network passed');
}
