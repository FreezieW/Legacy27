import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileReplayEngine,verifyTrace} from '../server/v42/replay.mjs';
import {attachTraceRecorder,resetControls,seededRandom} from '../server/v42/trace.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),make=compileReplayEngine(source);
const players=Array.from({length:22},(_,i)=>({id:'f'+i,first:'Test',last:'Player'+i,pos:i%11===0?'TW':'ZM',ovr:80,stats:{PAC:80,SHO:80,PAS:80,DRI:80,DEF:80,PHY:80,DIV:80,HAN:80,KIC:80,REF:80,SPD:80,POS:80},skills:4,height:180}));
const opts={home:players.slice(0,11),away:players.slice(11),formation:'4-3-3',minutes:.04,difficulty:3,chemistry:100,autoSwitch:true};
let g,expected;g=make(opts,12345,{onFoul:()=>resetControls(g),onHalf:()=>resetControls(g),onEnd:r=>{resetControls(g);expected=r;}});
g.paused=false;const recorder=attachTraceRecorder(g);
for(let i=0;i<2400&&!g.ended;i++){
 if(g.onHalf){g.continueHalf();continue;}
 if(g.restart?.team===0)g.action(g.restart.type==='penalty'?'shoot':'pass',.6);
 else if(i%35===0)g.action('through',.6,'up');
 g.stick={x:(i%100<50?.3:-.2),z:0};g.tick(1/60);
}
assert(g.ended);const trace=recorder.finish(),verified=verifyTrace(make,opts,12345,trace,new Map(),trace.ticks*1000/60);
assert.deepEqual(verified.result.score,expected.score);assert.deepEqual(verified.result.shots,expected.shots);assert.deepEqual(verified.result.passes,expected.passes);
assert.throws(()=>verifyTrace(make,opts,12345,{...trace,ticks:trace.ticks+1}));
assert.throws(()=>verifyTrace(make,opts,12345,trace,new Map(),0));
assert.throws(()=>verifyTrace(make,opts,12345,{events:[['a','fake',1,'',[0,0,0,false,false,0,null]]],ticks:1}));
assert.equal(seededRandom(123)(),seededRandom(123)());
console.log('V42 deterministic V41 offline replay test passed: fixed-tick result, input trace and rejection checks (headless; not browser parity)');
