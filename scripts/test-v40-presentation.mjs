import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decorateV40} from '../server/v40/presentation.mjs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
const original=repairMatchStart(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
const out=decorateV40(original);assert(out.includes('/v40/client.js')&&out.includes('/v40/news.svg')&&out.includes('THE COMPETITIVE ERA'));assert(!original.includes('/v40/client.js'));assert.throws(()=>decorateV40(out));new Function(readFileSync(new URL('../server/v40/client.js',import.meta.url),'utf8'));
console.log('V40 menu injection and client syntax tests passed (no browser interaction)');
