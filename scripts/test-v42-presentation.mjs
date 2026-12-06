import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {repairMatchStart} from '../server/match-start-fix.mjs';
import {decorateV40,decorateParity} from '../server/v40/presentation.mjs';
import {gameplayV41Html} from '../server/v41/gameplay.mjs';
import {decorateV42} from '../server/v42/presentation.mjs';
const source=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),html=decorateV42(gameplayV41Html(decorateParity(decorateV40(repairMatchStart(source)))));
assert(html.includes('LEGACY 27 V46.2 — ULTIMATE CLUB'));assert(html.includes('data-account-logout'));assert(html.includes('NEWS · V45.1'));assert(html.includes('COMPETITIVE MENU OVERHAUL'));assert(!html.includes('data-v40-open="rivals"'));assert(html.includes('tabindex="0"'));assert(html.includes('TRANSFER MARKET & UI HOTFIX'));assert(html.includes('ONLINE GAMEPLAY PARITY'));assert(!html.includes('AKTUELLE PRIVATE TESTVERSION'));assert(html.includes('/v42/host-client.mjs'));assert(html.includes('v42-market-root'));assert(html.includes('inventoryPage42*40'));assert(html.includes('window.LegacyV42Host'));
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
for(const s of scripts)if(s.includes('function startMatch(mode,forcedClub=null,online=null,marketTicket=null,kitChoice=null)')||s.includes('const v42Random='))new Function(s);
console.log('V42 account presentation syntax and original engine/menu adapters passed');

assert(html.includes('v461-event')&&html.includes('installTotwNews')&&html.includes('V461_TOTW_OVERLAY'));assert(html.includes('data-page="leaderboards"'));assert(html.includes('/v435/client.mjs'));

assert(html.includes('club:clubHub436,squad:squadPage'));assert(html.includes('/v436/client.mjs'));assert(html.includes('window.LegacyKitModel'));assert(html.includes('opts.visualKits=k.kits'));
