import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {decorateCards} from '../server/v434/presentation.mjs';

const original=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const html=decorateCards(gameplayV41Html(repairMatchStart(original),'48.4'));
const http=createServer((req,res)=>{res.setHeader('content-type','text/html');res.end(html);});
await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch();
try {
 const page=await browser.newPage({viewport:{width:640,height:360}});
 page.on('pageerror',e=>console.error(e.message));
 await page.goto('http://127.0.0.1:'+http.address().port);
 await page.evaluate(()=>{
  const draw=LegacyMatch.prototype.renderPlayer;
  window.sample=[];
  LegacyMatch.prototype.renderPlayer=function(p,i){
   if(i===this.active){
    window.fixture=this;
    if(!this.paused&&!this.restart&&!this.v440Intro)
     sample.push([performance.now(),p.x,p.z,p.face,p.anim,this.cameraX,this.cameraZ,this.stick.x,this.stick.z]);
   }
   return draw.call(this,p,i);
  };
 });
 const click=async selector=>{
  const found=await page.locator(selector).count();
  if(!found)throw Error('Missing '+selector+' visible buttons: '+(await page.locator('button:visible').allTextContents()).slice(0,20));
  await page.locator(selector).first().evaluate(el=>el.click());
 };
 await click('[data-page="play"]');
 await click('[data-page="squadBattles"]');
 await click('[data-sb-play]');
 await page.waitForFunction(()=>window.fixture,{},{timeout:20000});
 await page.evaluate(()=>{
  let step=0;
  window.driver=setInterval(()=>{
   const g=fixture;if(g.paused||g.v440Intro)return;
   if(g.restart){g.action('pass',.6);return;}
   const phase=Math.floor(step++/7)%4;
   g.stick={x:[1,0,-1,0][phase],z:[.3,0,-.3,0][phase]};g.sprint=phase===0;
  },60);
 });
 await page.waitForFunction(()=>sample.length>=150,null,{timeout:60000});
 const data=await page.evaluate(()=>{clearInterval(driver);return sample;});
 const dt=data.slice(1).map((f,i)=>f[0]-data[i][0]).sort((a,b)=>a-b);
 console.log(JSON.stringify({mode:'Squad Battles',samples:data.length,median:dt[Math.floor(dt.length*.5)],p95:dt[Math.floor(dt.length*.95)],first:data[0],last:data.at(-1)}));
}finally{await browser.close();await new Promise(resolve=>http.close(resolve));}
