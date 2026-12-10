"""One-off evidence review, never runs in production. Source: dcaribou/transfermarkt-datasets (CC0 repository), Transfermarkt historical lineups."""
import csv, gzip, json, re, unicodedata, collections, pathlib
root=pathlib.Path('v488-position-evidence')
def norm(v):
 return ''.join(c for c in unicodedata.normalize('NFKD',str(v or '')).lower() if c.isascii() and c.isalnum())
nations={'deutschland':'germany','spanien':'spain','frankreich':'france','italien':'italy','niederlande':'netherlands','belgien':'belgium','portugal':'portugal','brasilien':'brazil','argentinien':'argentina','osterreich':'austria','schweiz':'switzerland','turkei':'turkey','tuerkei':'turkey','polen':'poland','danemark':'denmark','schweden':'sweden','norwegen':'norway','kroatien':'croatia','serbien':'serbia','tschechien':'czechrepublic','griechenland':'greece','ungarn':'hungary','rumanien':'romania','ukraine':'ukraine','russland':'russia','marokko':'morocco','algerien':'algeria','agypten':'egypt','elfenbeinkuste':'cotedivoire','ivorycoast':'cotedivoire','sudkorea':'koreasouth','southkorea':'koreasouth','korearepublic':'koreasouth','vereinigtestaaten':'unitedstates','usa':'unitedstates','kanada':'canada','mexiko':'mexico','kolumbien':'colombia','australien':'australia','schottland':'scotland','irland':'ireland','nordirland':'northernireland','wales':'wales','england':'england','japan':'japan'}
def nation(v):
 k=norm(v);return nations.get(k,k)
positions={'goalkeeper':'TW','centreback':'IV','centerback':'IV','centraldefender':'IV','leftback':'LV','rightback':'RV','leftwingback':'LV','rightwingback':'RV','defensivemidfield':'ZDM','defensivemidfielder':'ZDM','centralmidfield':'ZM','centralmidfielder':'ZM','attackingmidfield':'ZOM','attackingmidfielder':'ZOM','leftmidfield':'LM','rightmidfield':'RM','leftwinger':'LF','rightwinger':'RF','centre forward':'ST','centreforward':'ST','centerforward':'ST','secondstriker':'MS','striker':'ST','cf':'MS','st':'ST','cb':'IV','lb':'LV','rb':'RV','cdm':'ZDM','cm':'ZM','cam':'ZOM','lm':'LM','rm':'RM','lw':'LF','rw':'RF'}
rows=json.loads((root/'catalog.json').read_text())
byname=collections.defaultdict(dict)
with gzip.open(root/'players.csv.gz','rt',encoding='utf-8-sig',newline='') as f:
 for r in csv.DictReader(f):
  for alias in {norm(r.get('name')),norm((r.get('first_name') or '')+' '+(r.get('last_name') or ''))}:
   if alias:byname[alias][r['player_id']]=r
matches={}
for p in rows:
 if p['pos']=='TW':continue
 cs=[r for r in byname[norm(p['name'])].values() if nation(r.get('country_of_citizenship'))==nation(p['nation'])]
 if len(cs)>1:
  club=norm(p['club']);cs=[r for r in cs if norm(r.get('current_club_name'))==club]
 if len(cs)==1:matches[p['id']]=cs[0]['player_id']
wanted=set(matches.values());counts=collections.defaultdict(collections.Counter);sample=collections.Counter()
with gzip.open(root/'game_lineups.csv.gz','rt',encoding='utf-8-sig',newline='') as f:
 for r in csv.DictReader(f):
  if r['player_id'] not in wanted:continue
  label=norm(r.get('position'));sample[label]+=1
  role=positions.get(label)
  if role and role!='TW' and norm(r.get('type')) in ('startinglineup','starting','start','starter','startingxi'):
   counts[r['player_id']][role]+=1
evidence={};unresolved=[]
for p in rows:
 if p['pos']=='TW':continue
 pid=matches.get(p['id'])
 c=counts[pid] if pid else {}
 # A real secondary role needs repeated recorded starts; no unverified extrapolation.
 alt=[k for k,n in sorted(c.items(),key=lambda x:(-x[1],x[0])) if k!=p['pos'] and n>=3]
 if alt:evidence[p['id']]={'positions':alt,'sourceId':pid,'starts':dict(c)}
 else:unresolved.append(p['id'])
report={'source':'https://github.com/dcaribou/transfermarkt-datasets','matchedIdentities':len(matches),'observedSecondaryRoles':len(evidence),'unresolved':len(unresolved),'observedLabels':dict(sample),'evidence':evidence,'unresolvedIds':unresolved}
(root/'review.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print('V48.8 source match',json.dumps({k:v for k,v in report.items() if k not in ('evidence','unresolvedIds')}))
