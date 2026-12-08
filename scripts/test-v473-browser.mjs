import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
const src=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
let html=gameplayV41Html(repairMatchStart(src),'47.3');
const marker="window.LegacyCard=(id,size='tiny')=>";
assert(html.includes(marker));
function hook(){window.__v473Fixture={
 setup(team=0,wing=1){if(game){game.stop();game.v471DisposeRenderer?.();}root.classList.remove('hidden','match-menu-open');document.body.style.overflow='hidden';byId('match-overlay')?.classList.add('hidden');
 const r=Array.from({length:22},(_,i)=>({id:'V473'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ST',stats:{PAC:85,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80,HAN:80},ovr:81,height:182,skills:4}));
 game=new window.LegacyMatch(byId('game-canvas'),{home:r.slice(0,11),away:r.slice(11),quality:'medium',formation:'4-3-3',minutes:4},{onRestart(type,team){showRestart(type,team);},onSetpieceAim(value,height){updateSetpieceAimUI(value,height);},onV47Frame(g){v47Frame(g);}});
 game.v440IntroDone=true;game.v440Intro=null;game.running=true;game.paused=false;game.seconds=20;game.beginRestart('corner',team,(team===0?1:-1)*59.7,wing*38.7);game.restart.elapsed=.8;game.render();},
 get(){return game;},
 tick(n=1){for(let i=0;i<n;i++){game.seconds+=1/60;game.tickRestart(1/60);}game.render();},
 show(){game.render();}
};}
html=html.replace(marker,'('+hook.toString()+')();\n'+marker);
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
mkdirSync('v473-checks',{recursive:true});
try{for(const viewport of [{width:844,height:390},{width:820,height:590},{width:1440,height:900}]){
 const page=await browser.newPage({viewport,hasTouch:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://v473.fixture/**',route=>route.fulfill({contentType:'text/html',body:html}));
 await page.goto('http://v473.fixture/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.__v473Fixture);
 if(await page.locator('#boot-skip').isVisible())await page.locator('#boot-skip').click();await page.locator('#legacy-boot').waitFor({state:'detached'});
 assert.equal(await page.locator('meta[name="legacy-release"]').getAttribute('content'),'47.3');
 for(const team of [0,1])for(const wing of [-1,1]){
  const frame=await page.evaluate(({team,wing})=>{const f=window.__v473Fixture;f.setup(team,wing);const g=f.get(),r=g.restart,q=g.players[r.index],b=g.ball,m=g.r.pv,s=team===0?1:-1;
   const project=(x,y,z)=>{const w=m[3]*x+m[7]*y+m[11]*z+m[15];return {x:(m[0]*x+m[4]*y+m[8]*z+m[12])/w,y:(m[1]*x+m[5]*y+m[9]*z+m[13])/w,w};};
   return {pts:[project(q.x,.03,q.z),project(q.x,2.4,q.z),project(b.x,.12,b.z),project(s*60,2.44,3.66),project(s*60,2.44,-3.66)],minimap:getComputedStyle(document.getElementById('minimap')).visibility};
  },{team,wing});
  assert(frame.pts.every(p=>p.w>0&&Math.abs(p.x)<.98&&Math.abs(p.y)<.98),'all four flags: shooter, ball and goal in view '+JSON.stringify({team,wing,viewport,frame}));assert.equal(frame.minimap,'hidden');
  if(team===0){
   const actions=await page.locator('#action-grid .act:visible').evaluateAll(nodes=>nodes.map(n=>[n.dataset.action,n.textContent.trim()]));assert.deepEqual(actions,[['pass','PASS'],['shoot','FLANKEN']]);
   assert(await page.locator('#v47-joy').isVisible());assert(await page.locator('#joystick').isVisible());
   assert(await page.locator('#v47-joy').evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'right stick unobstructed');
   const controls=await page.evaluate(()=>{const f=window.__v473Fixture,g=f.get();function ev(id,p,x,y,type){const e=document.getElementById(id),r=e.getBoundingClientRect();e.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:p,pointerType:'touch',clientX:r.left+r.width*x,clientY:r.top+r.height*y}));}ev('joystick',11,.78,.26,'pointerdown');const l={...g.stick};ev('v47-joy',12,.8,.42,'pointerdown');f.tick(10);const first={h:g.restart.cornerAimH,v:g.restart.cornerAimV,x:g.restart.contactX,left:g.stick.x};ev('v47-joy',12,.8,.42,'pointerup');ev('joystick',11,.78,.26,'pointerup');f.tick(2);return {first,l,saved:g.restart.contactX};});
   assert(controls.first.h>0&&controls.first.v>0&&controls.first.x>.2&&controls.first.left===controls.l.x&&controls.saved===controls.first.x);
  }else assert(!(await page.locator('#v47-joy').isVisible()),'opponent does not see private aim controls');
  await page.screenshot({path:'v473-checks/'+viewport.width+'-'+team+'-'+wing+'.png'});console.log('V473 corner framing',JSON.stringify({viewport,team,wing,frame}));
  if(team===0){
   const action=wing===-1?'pass':'shoot',button=page.locator('#action-grid [data-action="'+action+'"]');const rect=await button.boundingBox();assert(rect);assert(await button.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'corner '+action+' button unobstructed');
   await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();if(action==='shoot')await page.waitForTimeout(620);await page.mouse.up();
   const out=await page.evaluate(()=>{const f=window.__v473Fixture,g=f.get();g.render();return {restart:g.restart,flight:g.ball.v41Flight,passTarget:g.ball.passTarget};});
   assert(!out.restart,'corner button did not release '+JSON.stringify({viewport,wing,action,out}));assert(action==='shoot'?out.flight?.corner:out.passTarget!=null&&!out.flight);assert(!(await page.locator('#v47-joy').isVisible()));assert.equal(await page.locator('#action-grid .act:visible').count(),4);assert(!(await page.locator('#action-grid [data-action="shoot"]').textContent()).includes('FLANKEN'));
  }
 }
 assert.deepEqual(errors,[]);await page.close();
}}finally{await browser.close();}
console.log('V473 browser: all four flags × three viewports, real PASS/FLANKEN pointer actions and restored controls passed');
