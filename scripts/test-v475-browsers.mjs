import assert from 'node:assert/strict';
import {chromium} from 'playwright';

export async function runBrowsers(base,accounts){
 if(new URL(base).hostname!=='127.0.0.1')throw Error('Requires isolated preflight');
 const browser=await chromium.launch({args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 try{
  const pages=await Promise.all(accounts.map(async account=>{
   const page=await browser.newPage({viewport:{width:640,height:360}});
   await page.context().addCookies([{name:account.cookie.split('=')[0],value:account.cookie.slice(account.cookie.indexOf('=')+1),url:base}]);
   await page.addInitScript(()=>{
    const test=window.lab={frames:[],sizes:[],results:[],errors:[],phase:0,last:0};
    const Original=window.WebSocket;
    window.WebSocket=class extends Original{
     constructor(...args){super(...args);test.socket=this;
      this.addEventListener('message',e=>{
       const m=JSON.parse(e.data);
       if(m.type==='dashboard')test.ready=true;
       if(m.type==='match')test.side=m.room.side;
       if(m.type==='result'){test.results.push(m.data.score);test.running=false;}
       if(m.type==='error')test.errors.push(m.message);
       if(m.type!=='snapshot')return;
       test.running=true;test.sizes.push(e.data.length);
       const s=m.data;
       if(s.onHalf&&!test.half){test.half=true;this.send(JSON.stringify({type:'half-ready'}));}
       if(!s.onHalf)test.half=false;
       if(s.restart?.team===test.side&&performance.now()-test.last>350){test.last=performance.now();this.send(JSON.stringify({type:'action',action:'pass',power:.6}));}
      });
     }
    };
    let previous;
    function frame(t){if(test.running&&previous)test.frames.push(t-previous);previous=t;requestAnimationFrame(frame);}
    requestAnimationFrame(frame);
   });
   await page.goto(base+'/game');
   await page.waitForFunction(()=>window.lab.ready);
   await page.evaluate(()=>{
    const original=LegacyParity.createReplica;
    LegacyParity.createReplica=function(...args){const replica=original(...args);window.lab.replica=replica;window.lab.scene=args[0];return replica;};
   });
   return page;
  }));
  await Promise.all(pages.map(page=>page.evaluate(()=>lab.socket.send(JSON.stringify({type:'queue',mode:'rivals'})))));
  await Promise.all(pages.map(page=>page.waitForFunction(()=>lab.results.length,{},{timeout:55000})));
  const reports=await Promise.all(pages.map(page=>page.evaluate(()=>{
   const sorted=lab.frames.sort((a,b)=>a-b);
   return {scores:lab.results,snapshots:lab.sizes.length,bytes:lab.sizes.reduce((a,b)=>a+b,0)/lab.sizes.length,frames:sorted.length,p95:sorted[Math.floor(sorted.length*.95)],p99:sorted[Math.floor(sorted.length*.99)],replica:lab.replica?.performance(),errors:lab.errors};
  })));
  assert.deepEqual(reports[0].scores,reports[1].scores);
  for(const r of reports){assert(r.snapshots>20&&r.replica?.frames>5,JSON.stringify(r));assert.deepEqual(r.errors,[]);}
  console.log('V47.5 browser metrics '+JSON.stringify(reports));
 }finally{await browser.close();}
}
