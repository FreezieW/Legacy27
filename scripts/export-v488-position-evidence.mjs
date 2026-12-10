// Isolated evidence export. No database or production requests.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {originalCatalog} from '../server/v40/roster.mjs';
const {DATA}=originalCatalog(readFileSync('public/index.html','utf8'));
mkdirSync('v488-position-evidence',{recursive:true});
writeFileSync('v488-position-evidence/catalog.json',JSON.stringify(DATA.players.map(p=>({id:p.id,name:[p.first,p.last].filter(Boolean).join(' '),club:p.club,nation:p.nation,pos:p.pos,alt:p.altPositions,evidence:p.altPositionEvidence,height:p.height,rarity:p.rarity,baseId:p.baseId||null}))));
