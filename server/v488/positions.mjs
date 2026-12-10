import {readFileSync} from 'node:fs';
const observed=JSON.parse(readFileSync(new URL('./observed-positions.json',import.meta.url),'utf8'));
// Send only role data, not the audit metadata, to the browser.
const compactObserved=Object.fromEntries(Object.entries(observed).map(([id,row])=>[id,{positions:row.positions}]));
// V48.8 candidate positional overlay. Does not modify the immutable archive.
// Catalog variants provide in-game evidence, not proof of real career history.
// Estimated role compatibility is explicitly marked for subsequent review.
export function assignPositions(players,observed={}){
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const identity=p=>norm(p.first)+'|'+norm(p.last);
 const known={
 'lionel|messi':['RF','MS','ZOM','ST'],'cristiano|ronaldo':['ST','LF','RF'],
 'kylian|mbappe':['ST','LF'],'erling|haaland':['ST','MS'],'mohamed|salah':['RF','ST'],
 'vinicius|junior':['LF','ST'],'bukayo|saka':['RF','RM','LM'],'heungmin|son':['LF','ST','LM'],
 'harry|kane':['ST','MS'],'robert|lewandowski':['ST','MS'],'jude|bellingham':['ZM','ZOM','ZDM'],
 'kevin|debruyne':['ZM','ZOM','RM'],'martin|odegaard':['ZOM','ZM'],'bruno|fernandes':['ZOM','ZM'],
 'declan|rice':['ZDM','ZM','IV'],'rodri|':['ZDM','ZM','IV'],'rodrigo|hernandez':['ZDM','ZM','IV'],
 'joshua|kimmich':['ZDM','ZM','RV'],'trent|alexanderarnold':['RV','ZM','RM'],
 'joao|cancelo':['RV','LV','RM','LM'],'alphonso|davies':['LV','LM','LF'],
 'achraf|hakimi':['RV','RM'],'virgil|vandijk':['IV'],'antonio|rudiger':['IV','RV'],
 'david|alaba':['IV','LV','ZDM'],'marquinhos|':['IV','ZDM'],'john|stones':['IV','ZDM','RV'],
 'aaron|wanbissaka':['RV','IV'],'boubacar|kamara':['ZDM','IV','ZM'],
 'renato|sanches':['ZM','ZDM','RM'],'anthony|martial':['ST','LF'],'dele|alli':['ZOM','ZM','MS'],
 'philippe|coutinho':['ZOM','LF','ZM'],'james|rodriguez':['ZOM','ZM','RF'],
 'paul|pogba':['ZM','ZDM','ZOM'],'ansu|fati':['LF','ST'],'hector|bellerin':['RV','RM'],
 'nicolas|pepe':['RF','RM'],'timo|werner':['ST','LF'],'layvin|kurzawa':['LV','LM'],
 'eric|bailly':['IV','RV'],'samuel|umtiti':['IV','LV'],'isco|':['ZOM','ZM','LF'],
 'xherdan|shaqiri':['RF','ZOM','RM'],'lukas|podolski':['ST','LF','LM'],
 'hatem|benarfa':['ZOM','RF','LF'],'adebayo|akinfenwa':['ST','MS'],'stephan|elshaarawy':['LF','LM','ST'],
 'david|beckham':['RM','ZM','RF'],'andres|iniesta':['ZM','ZOM','LF'],'zinedine|zidane':['ZOM','ZM'],
 'philipp|lahm':['RV','LV','ZDM'],'franz|beckenbauer':['IV','ZDM'],'lothar|matthaus':['ZM','ZDM','IV'],
 'ruud|gullit':['ZM','ZOM','ST','MS','IV'],'johan|cruyff':['MS','ST','ZOM','LF'],
 'ronaldinho|':['LF','ZOM','LM'],'thierry|henry':['ST','LF'],'wayne|rooney':['ST','MS','ZOM','ZM']
 };
 const allowed={ST:['MS','LF','RF'],MS:['ST','ZOM'],LF:['LM','ST','RF'],RF:['RM','ST','LF'],ZOM:['ZM','MS','LF','RF'],ZM:['ZDM','ZOM'],ZDM:['ZM','IV'],LM:['LF','ZM','LV'],RM:['RF','ZM','RV'],LV:['LM','IV'],RV:['RM','IV'],IV:['ZDM','LV','RV'],CF:['ST','ZOM'],LW:['LF','LM','ST'],RW:['RF','RM','ST']};
 const valid=new Set(['TW','ST','MS','LF','RF','ZOM','ZM','ZDM','LM','RM','LV','RV','IV','CF','LW','RW']);
 const canonical=x=>({CF:'MS',LW:'LF',RW:'RF'}[x]||x);
 const byIdentity=new Map(),byId=new Map(players.map(p=>[p.id,p]));
 for(const p of players){const id=identity(p),rows=byIdentity.get(id)||[];rows.push(p);byIdentity.set(id,rows);}
 function one(p){
  if(p.pos==='TW'){p.altPositions=[];p.altPositionEvidence='goalkeeper';return p;}
  const pos=canonical(p.pos),candidates=allowed[p.pos]||allowed[pos]||[],k=identity(p);
  const variants=(byIdentity.get(k)||[]).filter(q=>q.id!==p.id&&(q.nation===p.nation||q.nation==='Unbekannt'||p.nation==='Unbekannt')&&q.pos!=='TW').map(q=>canonical(q.pos)).filter(x=>candidates.includes(x)||known[k]?.includes(x));
  const history=observed[p.id];
  if(history?.positions?.length){const roles=[...new Set(history.positions.map(canonical))].filter(x=>valid.has(x)&&x!=='TW'&&x!==pos);if(roles.length){p.altPositions=roles;p.altPositionEvidence='historical-lineup-starts';return p;}}
  const base=byId.get(p.baseId),declared=Array.isArray(p.altPositions)?p.altPositions:[];
  const manual=known[k]||[];
  const accepted=[...new Set([...declared,...manual,...variants,...(base?[canonical(base.pos)]:[])])].map(canonical).filter(x=>valid.has(x)&&x!=='TW'&&x!==pos);
  if(accepted.length){p.altPositions=[...new Set(accepted)];p.altPositionEvidence=declared.length?'declared':manual.length?'curated-review-pending':'catalog-variant';return p;}
  // Distinct per-player role suitability. These are suggestions, NOT verified
  // real-career positions. Release review must replace/approve these records.
  const a=p.stats||{},n=k=>Number(a[k])||50,left=/^(links|left)$/i.test(p.foot||'');
  const score={ST:n('SHO')*.55+n('PAC')*.22+n('PHY')*.13+n('DRI')*.10,MS:n('SHO')*.35+n('PAS')*.30+n('DRI')*.25+n('PHY')*.1,
   LF:n('PAC')*.33+n('DRI')*.33+n('SHO')*.17+n('PAS')*.17+(left?2:0),RF:n('PAC')*.33+n('DRI')*.33+n('SHO')*.17+n('PAS')*.17+(left?0:2),
   ZOM:n('PAS')*.36+n('DRI')*.36+n('SHO')*.28,ZM:n('PAS')*.39+n('DRI')*.23+n('DEF')*.22+n('PHY')*.16,ZDM:n('DEF')*.41+n('PHY')*.31+n('PAS')*.28,
   LM:n('PAC')*.32+n('PAS')*.3+n('DRI')*.28+n('DEF')*.1+(left?2:0),RM:n('PAC')*.32+n('PAS')*.3+n('DRI')*.28+n('DEF')*.1+(left?0:2),
   IV:n('DEF')*.54+n('PHY')*.36+n('PAS')*.1+(Number(p.height)>185?2:0),LV:n('DEF')*.34+n('PAC')*.34+n('PAS')*.21+n('PHY')*.11+(left?5:-5),RV:n('DEF')*.34+n('PAC')*.34+n('PAS')*.21+n('PHY')*.11+(left?-5:5)};
  p.altPositions=candidates.filter(x=>x!==pos&&valid.has(x)).sort((a,b)=>(score[b]||0)-(score[a]||0)||a.localeCompare(b)).slice(0,1);
  p.altPositionEvidence=p.altPositions.length?'estimated-review-required':'missing-review-required';return p;
 }
 for(const p of players)one(p);return one;
}
export function patchV488Positions(source){
 if(source.includes('/* V488_POSITION_DATA */'))return source;
 const rep=(a,b)=>{if(source.split(a).length!==2)throw Error('V48.8 position anchor '+a);source=source.replace(a,()=>b);};
 rep('const data={players,clubs,starter,makeStarter:createStarterSquad,formations:FORMATIONS,objectives,','/* V488_POSITION_DATA */const v488AssignOne=('+assignPositions.toString()+')(players,'+JSON.stringify(compactObserved)+');\nconst data={players,clubs,starter,makeStarter:createStarterSquad,formations:FORMATIONS,objectives,');
 rep('byId:new Map(players.map(p=>[p.id,p])),makePlayer};','byId:new Map(players.map(p=>[p.id,p])),makePlayer:(...args)=>v488AssignOne(makePlayer(...args))};');
 rep('const fit=chem39PositionFit(p.pos,positions[i]);','const fit=p.altPositions?.includes(positions[i])?4:chem39PositionFit(p.pos,positions[i]);');
 return source;
}
export function patchV488PositionUI(html){
 const rep=(a,b)=>{if(html.split(a).length!==2)throw Error('V48.8 position UI anchor '+a);html=html.replace(a,()=>b);};
 rep('<p>${escapeHtml(p.pos)} · ${escapeHtml(p.club)}</p>','<p>HAUPT: ${escapeHtml(p.pos)} · ${escapeHtml(p.club)}</p><p>ALTERNATIV: ${escapeHtml((p.altPositions||[]).join(" / ")||"—")}</p>${p.pos!=="TW"?`<p>${p.altPositionEvidence==="historical-lineup-starts"?"Historische Aufstellungen":"Spielbezogene Positionszuordnung"}</p>`:""}');
 rep("['Nation',p.nation],['Verein',p.club],['Liga',p.league],['Gesamt',p.ovr]","['Hauptposition',p.pos],['Alternativpositionen',(p.altPositions||[]).join(' / ')||'—'],['Positionsbasis',p.altPositionEvidence==='historical-lineup-starts'?'Historische Aufstellungen':p.pos==='TW'?'Torwart':'Spielbezogene Zuordnung'],['Nation',p.nation],['Verein',p.club],['Liga',p.league],['Gesamt',p.ovr]");
 rep('let choice=others.sort((a,b)=>pById(b.playerId).ovr-pById(a.playerId).ovr);','const wanted=DATA.formations[state.formation][slot],fit=p=>p.pos===wanted||p.altPositions?.includes(wanted)?4:chem39PositionFit(p.pos,wanted);let choice=others.filter(c=>pById(c.playerId)).sort((a,b)=>fit(pById(b.playerId))-fit(pById(a.playerId))||pById(b.playerId).ovr-pById(a.playerId).ovr);');
 rep('title="${escapeHtml(name(p))} · ${Number(p.ovr)} OVR"','title="${escapeHtml(name(p))} · ${Number(p.ovr)} OVR · ${escapeHtml(p.pos)}${p.altPositions?.length?" / "+escapeHtml(p.altPositions.join(" / ")):""}"');
 return html;
}
