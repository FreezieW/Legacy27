import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {playSeries} from './v474-series.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const roster=Array.from({length:22},(_,i)=>({id:'series'+i,first:'Lab',last:'Player',pos:i%11?'ZM':'TW',stats:{PAC:75,SHO:75,PAS:75,DRI:75,DEF:75,PHY:75},ovr:75}));
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--js-flags=--expose-gc']});
try{for(const version of ['48.2','48.3']){
const served=gameplayV41Html(repairMatchStart(source),version),start=served.indexOf('/* LEGACY 27 — self-contained WebGL');
const page=await browser.newPage({viewport:{width:640,height:360}});
await page.setContent('<canvas id="pitch" style="width:640px;height:360px"></canvas><canvas id="minimap"></canvas>');
await page.addScriptTag({content:served.slice(start,served.indexOf('</script>',start))});
const before=await page.evaluate(()=>{window.gc?.();return performance.memory?.usedJSHeapSize;});
const result=await page.evaluate(playSeries,roster);
const after=await page.evaluate(()=>{window.gc?.();return performance.memory?.usedJSHeapSize;});
assert.equal(result.length,3);console.log('V48.3 series '+JSON.stringify({version,before,after,result}));await page.close();
}}finally{await browser.close();}
