// Real HTTP, PostgreSQL, actual production UI and WebGL, disposable accounts only.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {OFFERS} from '../server/v486/catalog.mjs';
import {defaults} from '../server/v436/rules.mjs';

export async function testCosmeticsApp({base,a,b,pool,req,stop,start,getBase}){
 assert(/^legacy_v40_test_[a-f0-9]{24}$/.test((await pool.query('SELECT current_schema() AS name')).rows[0].name));
 const read=async u=>{const r=await fetch(getBase()+'/api/v436/customization',{headers:{Cookie:u.cookie}});assert.equal(r.status,200);return r.json();};
 const put=async(u,config,revision,expected=200)=>{const r=await fetch(getBase()+'/api/v436/customization',{method:'PUT',headers:{Cookie:u.cookie,Origin:getBase(),'Content-Type':'application/json'},body:JSON.stringify({config,revision})});assert.equal(r.status,expected,await r.clone().text());return r.json();};
 const buy=(u,id,op=randomUUID(),expected=200)=>req(u,'economy',{action:'cosmetic486-buy',args:{id,price:0,coins:999999,owner:b.id},op},expected);
 await req(a,'club');await req(b,'club');
 for(const [u,coins] of [[a,37500],[b,4999]])await pool.query("UPDATE legacy_clubs SET state=jsonb_set(state,'{coins}',to_jsonb($2::integer)),revision=revision+1 WHERE user_id=$1",[u.id,coins]);
 const cfg=defaults();cfg.kits={home:'community-midnight',away:'community-neon',third:'community-street'};cfg.celebration=3;
 assert.deepEqual((await read(a)).owned,[]);await put(a,cfg,0,403);await put(b,cfg,0,403);
 await buy(b,'community-midnight',randomUUID(),409);await buy(a,'does-not-exist',randomUUID(),409);
 for(const id of Object.keys(OFFERS).filter(id=>OFFERS[id].kind==='kit')){
  const path='server/v486/assets/'+id+'-front-v1.webp',res=await fetch(getBase()+'/v486/assets/'+id+'-front-v1.webp');
  assert.equal(res.status,200);assert.equal(res.headers.get('content-type'),'image/webp');assert.match(res.headers.get('cache-control'),/immutable/);
  const bytes=Buffer.from(await res.arrayBuffer());assert.deepEqual(bytes,readFileSync(path));assert(bytes.length<100000);console.log('V48.6 asset '+id+' '+bytes.length+' bytes sha256='+createHash('sha256').update(bytes).digest('hex'));
 }
 mkdirSync('v486-checks',{recursive:true});
 const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1366,height:900}});
 const sep=a.cookie.indexOf('=');await ctx.addCookies([{name:a.cookie.slice(0,sep),value:a.cookie.slice(sep+1),url:getBase()}]);
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.text().includes('V48.6 photo fallback'))errors.push(m.text());});
 try{
  await page.goto(getBase()+'/game',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.LegacyV42&&window.LegacyCustomization&&window.LegacyCosmeticImages);
  const skip=page.locator('#boot-skip');if(await skip.isVisible())await skip.click();
  await page.evaluate(()=>window.LegacyV42Host.navigate('shop'));
  await page.locator('[data-v486-tab="kits"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('.v486-offer').length===3&&document.querySelector('[data-v486-buy="community-midnight"]')?.disabled===false);
  await page.evaluate(async()=>{await window.LegacyCosmeticImages(['community-midnight','community-neon','community-street']);});
  await page.waitForFunction(()=>document.querySelector('[data-v486-front]')?.width>0);
  await page.locator('#v486-shop').screenshot({path:'v486-checks/shop-kits.png'});
  const dialog=page.waitForEvent('dialog');const click=page.locator('[data-v486-buy="community-midnight"]').click();const d=await dialog;assert.match(d.message(),/5[.]000/);await d.accept();await click;
  await page.waitForFunction(()=>!!document.querySelector('[data-v486-equip="community-midnight"]'));
  assert.equal((await req(a,'club')).state.coins,32500);
  const duplicate=await Promise.all([buy(a,'community-midnight'),buy(a,'community-midnight')]);assert(duplicate.every(x=>x.charged===0));
  for(const id of ['community-neon','community-street','griddy','take-the-l','waka-waka']){const op=randomUUID(),first=await buy(a,id,op);assert.equal(first.charged,OFFERS[id].price);const retry=await buy(a,id,op);const {serverNow:time1,...receipt}=first,{serverNow:time2,...replayed}=retry;assert.deepEqual(replayed,receipt);assert(Number.isFinite(time1)&&Number.isFinite(time2));}
  assert.equal((await req(a,'club')).state.coins,0);assert.equal((await req(b,'club')).state.coins,4999);assert.equal((await read(a)).owned.length,6);assert.deepEqual((await read(b)).owned,[]);
  const saved=await put(a,cfg,(await read(a)).revision);assert.deepEqual(saved.config,cfg);
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.LegacyV42&&window.LegacyCustomization&&window.LegacyCosmeticImages);
  if(await skip.isVisible())await skip.click();
  await page.evaluate(()=>window.LegacyV42Host.navigate('stadium'));
  await page.waitForFunction(()=>document.querySelectorAll('[data-c436-setkit]').length===11);
  await page.locator('[data-c436-tab="celebrations"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-c436-celebration]').length===6);
  await page.evaluate(()=>window.LegacyV42Host.navigate('shop'));
  await page.locator('[data-v486-tab="celebrations"]').click();await page.locator('[data-v486-select="griddy"]').click();
  await page.locator('[data-v486-front]').waitFor();await page.locator('#v486-shop').screenshot({path:'v486-checks/shop-celebrations.png'});
  // Actual player renderer, WebGL vs software preview; no synthetic image mock.
  const metrics=await page.evaluate(async()=>{
   const ids=['community-midnight','community-neon','community-street'],result=await window.LegacyCosmeticImages(ids);
   if(result.some(x=>x!==true))throw Error('photo decode failed');
   const {KITS}=await import('/v436/rules.mjs'),player=window.LegacyV42Host.catalog().find(p=>p.pos!=='TW');
   const roster=Array.from({length:11},()=>({...player}));const root=document.createElement('section');root.id='v486-render-fixture';root.style.cssText='position:fixed;inset:0;z-index:100000;background:#132238;display:flex;align-items:center;justify-content:center;gap:14px';document.body.append(root);
   const cv=document.createElement('canvas');cv.id='v486-gl';cv.style.cssText='width:640px;height:720px';root.append(cv);
   const previews=document.createElement('div');root.append(previews);
   const g=new LegacyMatch(cv,{home:roster,away:roster,quality:'high',formation:'4-3-3',minutes:2},{});
   if(!g.r.gl)throw Error('WebGL unavailable');
   const p={...g.players[9],x:0,z:0,face:0,vx:0,vz:0};g.active=-1;g.celebrationTimer=0;g.lastGoalTeam=0;g.lastGoalScorer=9;
   window.__v486Fixture={g,p,root,cv,previews,ids,KITS,player};
   const snapshot=JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds});
   const counts=[];
   for(const id of ids){
    g.opts.visualKits=[KITS[id],KITS.ocean];g.r.begin({x:0,y:1.2,z:3.3},{x:0,y:.95,z:0});
    const old=g.r.v486PhotoDraws||0;g.renderPlayer(p,9);g.r.gl.finish();
    if(g.r.gl.getError()!==0)throw Error('WebGL error '+id);
    counts.push({id,draws:(g.r.v486PhotoDraws||0)-old,textures:g.r.v486Photo?.textures.size||0});
   }
   if(snapshot!==JSON.stringify({players:g.players,ball:g.ball,score:g.score,seconds:g.seconds}))throw Error('render mutated simulation');
   return counts;
  });
  assert(metrics.every(x=>x.draws===1));assert.equal(metrics.at(-1).textures,3);
  for(const id of Object.keys(OFFERS).filter(id=>OFFERS[id].kind==='kit')){
   await page.evaluate(id=>{const {g,p,KITS,previews,player}=window.__v486Fixture;g.opts.visualKits=[KITS[id],KITS.ocean];g.r.begin({x:.25,y:1.15,z:3.1},{x:0,y:.92,z:0});g.renderPlayer(p,9);g.r.gl.finish();previews.replaceChildren();for(const back of [false,true]){const cv=document.createElement('canvas');cv.width=260;cv.height=340;cv.style.width='260px';cv.style.height='340px';previews.append(cv);window.LegacyKitModel(cv,player,KITS[id],null,0,back);}},id);
   await page.locator('#v486-render-fixture').screenshot({path:'v486-checks/'+id+'-model.png'});
  }
  const dances=await page.evaluate(()=>{
   const {g,p,player,KITS}=window.__v486Fixture;const c=document.createElement('canvas');c.width=360;c.height=280;c.style.width='360px';c.style.height='280px';window.__v486Fixture.previews.replaceChildren(c);
   const rows=[];for(const style of [0,1,2,3,4,5]){
    const hashes=new Set();for(const t of [.2,.45,.8,1.15,1.55,1.9,2.4,2.9]){window.LegacyKitModel(c,player,KITS.ocean,style,t);hashes.add(c.toDataURL());}
    rows.push({style,distinct:hashes.size});
   }
   g.opts.visualKits=[KITS.ocean,KITS.ocean];g.opts.visualCelebrations=[3,0];g.goalFlow={phase:'limbs'};g.celebrationTimer=0;
   g.r.begin({x:0,y:1.15,z:3.1},{x:0,y:.92,z:0});g.renderPlayer(p,9);g.r.gl.finish();
   const glError=g.r.gl.getError();g.stop();g.v471DisposeRenderer?.();return {rows,glError,disposed:!g.r.v486Photo};
  });
  assert(dances.rows.every(x=>x.distinct>=4));assert.equal(dances.glError,0);assert(dances.disposed);
  assert.deepEqual(errors,[]);writeFileSync('v486-checks/results.json',JSON.stringify({metrics,dances},null,2));
 }finally{await ctx.close();await browser.close();}
 await stop();await start();assert.equal((await read(a)).owned.length,6);assert.deepEqual((await read(a)).config,cfg);assert.equal((await req(a,'club')).state.coins,0);
 console.log('V48.6 actual shop purchase, ownership, WebP cache, renderer captures, animation frames, reload and restart passed');
}
