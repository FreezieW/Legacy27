import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {installTrace} from './diag-v485-trace.mjs';
import {chromium} from 'playwright';

export async function runBrowsers(base,accounts,mode='rivals'){
 if(new URL(base).hostname!=='127.0.0.1')throw Error('Requires isolated preflight');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const pageErrors=[];
 try{
  const pages=await Promise.all(accounts.map(async account=>{
   const page=await browser.newPage({viewport:{width:640,height:360}});
   if(process.env.V485_TRACE_DIR){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    const wire=page.labWire={rx:0,tx:0};
    for(const [event,key] of [['Received','rx'],['Sent','tx']]){
     cdp.on('Network.webSocketFrame'+event,({response})=>{
      wire[key]+=Buffer.byteLength(response.payloadData,response.opcode===2?'base64':'utf8');
     });
    }
   }
   page.on('pageerror',err=>pageErrors.push(err.message.slice(0,200)));
   await page.context().addCookies([{name:account.cookie.split('=')[0],value:account.cookie.slice(account.cookie.indexOf('=')+1),url:base}]);
   await page.addInitScript(contactProbe=>{
    const test=window.lab={frames:[],sizes:[],results:[],errors:[],received:0,skipped:0,resumed:false,actionIndex:0,last:0,contactProbe,contacts:[],contactSnapshot:[],delivery:[],contactFrame:[],quarters:[[],[],[],[]],contactAt:0};
    const Original=window.WebSocket;
    window.WebSocket=class extends Original{
     send(data){
      if(!test.profile)return super.send(data);
      this.schedule('out',()=>{if(this.readyState===1)super.send(data);});
     }
     schedule(key,callback){
      const count=this[key+'Count']=(this[key+'Count']||0)+1;
      const p=test.profile,delay=typeof p==='number'?p/2:p==='stall'?(count%30===0?350:25):[10,75,5,50,20][count%5];
      const now=performance.now(),due=this[key+'Due']=Math.max(now+delay,this[key+'Due']||0);
      setTimeout(callback,Math.max(0,due-now));
     }
     set onmessage(handler){super.onmessage=e=>{
      if(test.profile==='missing'&&JSON.parse(e.data).type==='snapshot'&&++test.received%12===0){test.skipped++;return;}
      if(test.profile)this.schedule('in',()=>handler.call(this,e));else handler.call(this,e);
     };}
     get onmessage(){return super.onmessage;}
     constructor(...args){super(...args);test.socket=this;
      this.addEventListener('message',e=>{
       const m=JSON.parse(e.data);
       if(m.type==='dashboard')test.ready=true;
       if(m.type==='social'){test.friends=m.friends;test.invites=m.invites;}
       if(m.type==='hello'&&m.resume)test.resumed=true;
       if(m.type==='match')test.side=m.room.side;
       if(m.type==='result'){test.results.push(m.data.score);test.running=false;}
       if(m.type==='error')test.errors.push(m.message);
       if(m.type!=='snapshot')return;
       test.running=true;test.sizes.push(e.data.length);
       const s=m.data;
       if(s.onHalf&&!test.half){test.half=true;this.send(JSON.stringify({type:'half-ready'}));}
       if(!s.onHalf)test.half=false;
       if(s.restart?.team===test.side&&performance.now()-test.last>350){test.last=performance.now();this.send(JSON.stringify({type:'action',action:s.restart.type==='penalty'?'shoot':'pass',power:.6}));}
      });
     }
    };
    setInterval(()=>{
     const g=test.scene;if(!test.running||!g||g.paused)return;
     const phase=Math.floor(performance.now()/420)%4;
     g.stick={x:[1,0,-1,0][phase],z:[.3,0,-.3,0][phase]};g.sprint=phase===0;
     test.replica.poll();
     if(!g.restart&&!g.goalFlow&&performance.now()-(test.actionAt||0)>480){
      test.actionAt=performance.now();
      const names=['switch','tackle','pass','through','shoot','slide','skill','second'];
      const swipes=['','up','left','down','right'];
      const n=test.actionIndex++;g.action(names[n%names.length],.65,swipes[Math.floor(n/names.length)%swipes.length]);
     }
     if(test.profile==='reconnect'&&test.side===0&&!test.cut&&test.actionIndex>1){
      test.cut=true;test.socket.close(4000,'fixture link interruption');
     }
    },60);
    let previous;
    function frame(t){if(test.running&&previous){
      test.frames.push(t-previous);
      const g=test.scene;
      if(g?.seconds>0&&g.halfSeconds>0)test.quarters[Math.min(3,Math.floor(2*g.seconds/g.halfSeconds))].push(t-previous);
      if(test.pendingContact){
       test.contactFrame.push(Date.now()-test.pendingContact);
       test.pendingContact=0;
      }
     }previous=t;requestAnimationFrame(frame);}
    requestAnimationFrame(frame);
   },process.env.V483_CONTACT_PROBE==='1');
   await page.goto(base+'/game');
   await page.waitForFunction(()=>window.lab.ready);
   await page.evaluate(()=>{
    const original=LegacyParity.createReplica;
    LegacyParity.createReplica=function(...args){const replica=original(...args),lab=window.lab;
     lab.replica=replica;lab.scene=args[0];
     if(lab.contactProbe){
      const apply=replica.apply;
      let previous;
      replica.apply=function(s){
       const button=document.querySelector('#action-grid [data-action]');
       const before=button?.dataset.action;
       apply.call(this,s);
       const after=button?.dataset.action,contact=s.labContact;
       const owned=owner=>Number.isInteger(owner)&&(owner<11?0:1)===lab.side;
       const ordinary=s=>s&&!s.restart&&!s.offside&&!s.goalFlow&&!s.paused&&!s.waiting&&!s.onHalf;
       if(before&&before!==after&&ordinary(previous)&&ordinary(s)&&
          contact?.from===previous.ball.owner&&contact.owner===s.ball.owner&&contact.at>lab.contactAt&&
          owned(contact.from)!==owned(contact.owner)&&(after==='pass')===owned(contact.owner)){
        const applied=Date.now();
        lab.contactAt=contact.at;lab.contacts.push(applied-contact.at);
        lab.contactSnapshot.push(s.labSnapshotAt-contact.at);lab.delivery.push(applied-s.labSnapshotAt);
        lab.pendingContact=contact.at;
       }
       previous=s;
      };
     }
     return replica;};
   });
   if(process.env.V485_TRACE_DIR)await page.evaluate(installTrace);
   return page;
  }));
  const full=process.env.V475_FULL_MATCHES==='1';
  const profiles=process.env.V475_RECOVERY==='1'?['missing','reconnect']:full?[50,100]:process.env.V475_MATRIX==='1'?[20,50,100,150,200,'jitter','stall']: [0];
  for(const [round,profile] of profiles.entries()){
   await Promise.all(pages.map(page=>page.evaluate(({profile,round})=>{
    if(round){lab.replica.quit();lab.frames=[];lab.sizes=[];lab.contacts=[];lab.contactSnapshot=[];lab.delivery=[];lab.contactFrame=[];lab.quarters=[[],[],[],[]];}
    lab.profile=profile;
   },{profile,round})));
   for(const page of pages)if(page.labWire){page.labWire.rx=0;page.labWire.tx=0;}
   await new Promise(resolve=>setTimeout(resolve,400));
  if(mode==='friendly'){
   const message=(p,data)=>p.evaluate(m=>lab.socket.send(JSON.stringify(m)),data);
   await message(pages[0],{type:'friend',target:accounts[1].id,action:'request'});
   await pages[1].waitForFunction(()=>lab.friends?.some(f=>f.state==='pending'));
   await message(pages[1],{type:'friend',target:accounts[0].id,action:'accept'});
   await pages[0].waitForFunction(()=>lab.friends?.some(f=>f.state==='accepted'));
   await message(pages[0],{type:'invite',target:accounts[1].id});
   await pages[1].waitForFunction(()=>lab.invites?.length);
   await message(pages[1],{type:'inviteResponse',id:await pages[1].evaluate(()=>lab.invites[0].id),action:'accept'});
  }else await Promise.all(pages.map(page=>page.evaluate(mode=>lab.socket.send(JSON.stringify({type:'queue',mode})),mode)));
  if(process.env.V485_TRACE_DIR){
   await mkdir(process.env.V485_TRACE_DIR,{recursive:true});
   await Promise.all(pages.map(async(page,i)=>{
    await page.waitForFunction(()=>lab.running&&lab.trace?.frames.some(f=>f.players.length===22)&&!lab.scene?.restart);
    await page.screenshot({path:process.env.V485_TRACE_DIR+'/match-'+round+'-client-'+i+'.png',timeout:15000});
   }));
  }
  await Promise.all(pages.map(page=>page.waitForFunction(n=>lab.results.length>n&&lab.scene?.ended,round,{timeout:full?500000:mode==='playoffs'?180000:55000})));
  if(process.env.V485_TRACE_DIR){
   const dir=process.env.V485_TRACE_DIR;
   await mkdir(dir,{recursive:true});
   await Promise.all(pages.map(async(page,i)=>{
    const trace=await page.evaluate(()=>lab.trace);
    trace.payloadBytes={...page.labWire};
    await writeFile(dir+'/round-'+round+'-client-'+i+'.json',JSON.stringify(trace));
   }));
  }
  const reports=await Promise.all(pages.map(page=>page.evaluate(()=>{
   const sorted=lab.frames.sort((a,b)=>a-b);
   const p95=samples=>samples.length?[...samples].sort((a,b)=>a-b)[Math.floor(samples.length*.95)]:null;
   const contact=lab.contactProbe?{samples:lab.contacts.length,domP95:p95(lab.contacts),contactToSnapshotP95:p95(lab.contactSnapshot),snapshotToDomP95:p95(lab.delivery),nextFrameP95:p95(lab.contactFrame),nextFrameSamples:lab.contactFrame.length,quarterP95:lab.quarters.map(p95)}:undefined;
   return {contact,resumed:lab.resumed,skipped:lab.skipped,scores:lab.results,snapshots:lab.sizes.length,bytes:lab.sizes.reduce((a,b)=>a+b,0)/lab.sizes.length,frames:sorted.length,p95:sorted[Math.floor(sorted.length*.95)],p99:sorted[Math.floor(sorted.length*.99)],heap:performance.memory?.usedJSHeapSize,replica:lab.replica?.performance(),errors:lab.errors};
  })));
  assert.deepEqual(pageErrors,[]);
  assert.deepEqual(reports[0].scores,reports[1].scores);
  if(profile==='missing')assert(reports.every(r=>r.skipped>0));
  if(profile==='reconnect')assert(reports.some(r=>r.resumed));
  for(const r of reports){assert(r.snapshots>20&&r.replica?.frames>5,JSON.stringify(r));assert.deepEqual(r.errors,[]);}
  console.log('V47.5 browser metrics '+profile+' '+JSON.stringify(reports));
  }
 }finally{await browser.close();}
}
