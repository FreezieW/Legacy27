import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
const src=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const revision=process.argv.includes('--v472')?'47.2':process.argv.includes('--v471')?'47.1':'47.0';let html=gameplayV41Html(repairMatchStart(src),revision);
const marker="window.LegacyCard=(id,size='tiny')=>";
assert(html.includes(marker));
const hook=()=>{window.__v47Fixture={setup(type,team){if(game)game.stop();root.classList.remove('hidden','match-menu-open');document.body.style.overflow='hidden';byId('match-overlay')?.classList.add('hidden');const r=Array.from({length:22},(_,i)=>({id:'V47'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ST',stats:{PAC:85,SHO:84,PAS:82,DRI:80,DEF:79,PHY:83,REF:80,HAN:80},ovr:81,height:182,skills:4}));game=new window.LegacyMatch(byId('game-canvas'),{home:r.slice(0,11),away:r.slice(11),quality:'medium',formation:'4-3-3',minutes:4},{onRestart(type,team){showRestart(type,team);},onSetpieceAim(value,height){updateSetpieceAimUI(value,height);},onV47Frame(g){v47Frame(g);}});game.v440IntroDone=true;game.v440Intro=null;game.running=true;game.paused=false;game.seconds=20;game.beginRestart(type,team,(team===0?1:-1)*(type==='penalty'?49:38),0);game.restart.elapsed=.8;game.render();},get(){return game;},tick(n=1){for(let i=0;i<n;i++){game.seconds+=1/60;game.tickRestart(1/60);}game.render();}};};
html=html.replace(marker,'('+hook.toString()+')();\n'+marker);
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
mkdirSync('v47-checks',{recursive:true});
try{for(const viewport of [{width:844,height:390},{width:820,height:590},{width:1440,height:900}]){
 const page=await browser.newPage({viewport,hasTouch:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://v47.fixture/**',route=>route.fulfill({contentType:'text/html',body:html}));
 await page.goto('http://v47.fixture/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.__v47Fixture);if(await page.locator('#boot-skip').isVisible())await page.locator('#boot-skip').click();await page.locator('#legacy-boot').waitFor({state:'detached'});
 await page.evaluate(()=>window.__v47Fixture.setup('freekick',0));
 const perf=await page.evaluate(async()=>{const f=window.__v47Fixture,g=f.get();g.restart=null;g.goalFlow=null;const times=[],cpu=[];let prior=performance.now();for(let i=0;i<100;i++){await new Promise(resolve=>requestAnimationFrame(t=>{const start=performance.now();g.render();cpu.push(performance.now()-start);if(i>=10)times.push(t-prior);prior=t;resolve();}));}const summary=a=>{const s=[...a].sort((a,b)=>a-b);return {median:s[Math.floor(s.length/2)],p95:s[Math.floor(s.length*.95)],max:s.at(-1),over33ms:a.filter(x=>x>33.34).length};};return {frame:summary(times),render:summary(cpu),renderer:g.software?'canvas':'webgl'};});console.log('V47 performance',JSON.stringify({revision,viewport,...perf}));
 await page.evaluate(()=>window.__v47Fixture.setup('freekick',0));
 assert(await page.locator('#v47-joy').isVisible());assert(await page.locator('#v47-joy').evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'right stick must be unobstructed');
 const values=await page.evaluate(()=>{const f=window.__v47Fixture,g=f.get();function event(id,p,x,y,type){const e=document.getElementById(id),r=e.getBoundingClientRect();e.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:p,pointerType:'touch',clientX:r.left+r.width*x,clientY:r.top+r.height*y}));}event('joystick',11,.75,.35,'pointerdown');const left={...g.stick};event('v47-joy',12,.8,.42,'pointerdown');f.tick(10);const first={x:g.restart.contactX,y:g.restart.contactY,aim:g.restart.aimZ,left:g.stick.x};event('v47-joy',12,.8,.42,'pointerup');f.tick(2);return {first,left,stored:g.restart.contactX};});
 assert(values.first.x>.2);assert(Math.abs(values.first.aim)>.02);assert.equal(values.first.left,values.left.x);assert.equal(values.stored,values.first.x);
 await page.screenshot({path:'v47-checks/'+viewport.width+'-free.png'});
 await page.evaluate(()=>{const f=window.__v47Fixture,g=f.get();g.takeRestart(false,.65,true);g.render();});assert(!(await page.locator('#v47-joy').isVisible()));
 await page.evaluate(()=>window.__v47Fixture.setup('penalty',0));assert(!(await page.locator('#v47-joy').isVisible()));await page.screenshot({path:'v47-checks/'+viewport.width+'-penalty.png'});
 await page.evaluate(()=>window.__v47Fixture.setup('penalty',1));assert(await page.locator('#v47-joy').isVisible());await page.screenshot({path:'v47-checks/'+viewport.width+'-keeper.png'});
 if(revision==='47.2'){const result=await page.evaluate(()=>{const f=window.__v47Fixture,g=f.get(),q=g.players[0];g.v47Stick={x:-.8,z:.6,active:true};f.tick(10);const first=g.restart.v47Dive.dir,standing=q.diveTimer===0;g.v47Stick={x:.8,z:-.6,active:true};f.tick(10);const next=g.restart.v47Dive.dir,stillStanding=q.diveTimer===0;g.takeRestart(false,.65,true);g.render();return {first,next,standing,stillStanding,dive:q.diveTimer};});assert(result.standing&&result.stillStanding&&result.first!==result.next&&result.dive>0);assert(!(await page.locator('#v47-joy').isVisible()));await page.screenshot({path:'v47-checks/'+viewport.width+'-keeper-release.png'});console.log('V472 actual browser preparation/release',result);}
 assert.deepEqual(errors,[]);console.log('V47 browser controls and screenshots',viewport,values);await page.close();
}}finally{await browser.close();}
