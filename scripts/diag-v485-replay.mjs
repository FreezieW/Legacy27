import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';

const [file,baseline,directory]=process.argv.slice(2);
const trace=JSON.parse(readFileSync(file));
const html=gameplayV41Html(repairMatchStart(readFileSync('public/index.html','utf8')),'48.4');
const start=html.indexOf('/* LEGACY 27 — self-contained WebGL');
if(start<0||!trace.replay?.length)throw Error('Missing authentic snapshots or renderer');
const engine=html.slice(start,html.indexOf('</script>',start));
const browser=await chromium.launch();
mkdirSync(directory,{recursive:true});
try{
 for(const mode of ['baseline','candidate','no-prediction','no-interpolation','static-camera','frozen-animation','frozen-network']){
  const page=await browser.newPage({viewport:{width:640,height:360}});
  await page.setContent('<div id="match-root"><span class="hud-home"></span><span class="hud-away"></span></div>'+['match-home-v37','match-mode','match-overlay','match-time','match-score'].map(i=>'<div id="'+i+'"></div>').join('')+'<canvas id="pitch" width="640" height="360" style="width:640px;height:360px"></canvas><canvas id="minimap"></canvas>');
  await page.addScriptTag({content:engine});
  let parity=readFileSync(mode==='baseline'?baseline:'server/v40/parity.js','utf8');
  if(mode==='no-interpolation'){
   const anchor='const a=frame.from.players[j],o=blendVisual(a,p,PLAYER_VISUAL,t,4);';
   if(!parity.includes(anchor))throw Error('Remote sampling hook missing');
   parity=parity.replace(anchor,'return i.to.players[j];'+anchor);
  }
  await page.addScriptTag({content:parity});
  const result=await page.evaluate(({trace,mode})=>{
   const g=new LegacyMatch(document.querySelector('#pitch'),trace.opts,{});
   let t=trace.replay[0].t,cam,frame,at=0;
   Object.defineProperty(performance,'now',{value:()=>t});
   const view=g.v440View,draw=g.renderPlayer,rows=[],initial=[];
   g.v440View=function(...args){
    const v=view.apply(this,args);cam??=structuredClone(v);
    frame.camera=mode==='static-camera'?cam:v;
    return frame.camera;
   };
   g.renderPlayer=function(p,i){
    if(mode==='frozen-animation'){
     initial[i]??={...p};
     p={...initial[i],x:p.x,z:p.z,face:p.face,vx:0,vz:0,anim:0};
    }
    frame.players.push([i,p.x,p.z,p.face,p.anim]);
    return draw.call(this,p,i);
   };
   if(mode==='no-prediction')g.v4651PredictPlayer=undefined;
   const ui=new Proxy({},{get:()=>()=>{}});
   const replica=LegacyParity.createReplica(g,{id:'playback',names:['Test A','Test B'],side:trace.side,mode:'rivals'},()=>true,ui);
   const from=trace.replay[0].t,end=Math.min(trace.replay.at(-1).t,from+4200);
   let seq,idx=0;
   for(let now=from;now<=end;now+=1000/60){
    while(idx<trace.frames.length&&trace.frames[idx].t<=now){
     const f=trace.frames[idx++];g.stick={...f.stick};g.sprint=f.sprint;
    }
    while(at<trace.replay.length&&trace.replay[at].t<=now){
     const packet=trace.replay[at++];t=packet.t;
     if(mode!=='frozen-network'||!seq){replica.apply(packet.s);seq=packet.s.seq;}
    }
    t=now;frame={t:t-from,seq,active:g.active,players:[]};g.render();rows.push(frame);
   }
   return rows;
  },{trace,mode});
  writeFileSync(directory+'/'+mode+'.json',JSON.stringify(result));
  if(mode==='baseline'||mode==='candidate')await page.screenshot({path:directory+'/'+mode+'.png'});
  console.log(mode,result.length,'frames');
  await page.close();
 }
}finally{await browser.close();}
