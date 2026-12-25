"""Compare fixed exact editions, source-checked exposure, and search-first
entrypoints separately from the untouched semantic test. No holdout outcomes."""
import json,csv,collections,hashlib
from pathlib import Path
q=Path('quality/three-modes-AD')
def load(f):return json.load(open(f))
a,b,alt=[load(x) for x in ['/tmp/AC-final2-default.json','/tmp/AD-final-default.json','/tmp/AD-final-canonical.json']]
sa,sb=[load(x) for x in ['/tmp/AD-baseline-search.json','/tmp/AD-final-search.json']]
pa,pb=[load(x) for x in ['/tmp/AC-final2-preview.json','/tmp/AD-final-preview.json']]
assert pa['rows']==pb['rows'] and pa['seedStates']==pb['seedStates'],'preview changed'
assert sa['search']==sb['search'],'search exact identity changed'
def first(d):return {(r['seedIndex'],r['mode']):r for r in d['rows'] if r['slot']==1}
def medium(r):return r['source'].split('|')[0]!=r['target'].split('|')[0]
modes=['discovery','story','mood','idea','visual','deep']
def aggregate(d):
 f=first(d);per={}
 for m in modes:
  rs=[r for r in d['rows'] if r['mode']==m];fs=[r for r in f.values() if r['mode']==m]
  per[m]={'slots':len(rs),'blankSlots':1668-len(rs),'checked':sum(r['status']=='source-checked' for r in rs),'firstChecked':sum(r['status']=='source-checked' for r in fs),'blankFirst':556-len(fs),'crossMedia':sum(medium(r) for r in rs),'firstCrossMedia':sum(medium(r) for r in fs),'checkedFirstCrossMedia':sum(medium(r) and r['status']=='source-checked' for r in fs),'firstStatuses':dict(collections.Counter(r['status'] for r in fs))}
 return {'fixedDecks':3336,'fixedSlots':10008,'cards':len(d['rows']),'unique':d.get('averageUnique',d.get('averageUniqueAll')),'uniqueAmongExactSearch':d.get('averageUniqueExact'),'exactStarts':d.get('exactStarts'),'unresolvedStarts':d.get('unresolvedStarts'),'discoveryNoNew':d['discoveryNoNew'],'repeatSameReason':d['repeatSameReason'],'checked':sum(r['status']=='source-checked' for r in d['rows']),'firstChecked':sum(r['status']=='source-checked' for r in f.values()),'crossMedia':sum(medium(r) for r in d['rows']),'firstCrossMedia':sum(medium(r) for r in f.values()),'byMode':per}
fa,fb=first(a),first(b);assert len(fa)==len(fb)==3336
pairs=lambda d:{(r['seedIndex'],r['target']) for r in d['rows'] if r['status']=='source-checked'}
modepairs=lambda d:{(r['seedIndex'],r['mode'],r['target']) for r in d['rows'] if r['status']=='source-checked'}
rc={'firstChanged':sum(fa[k]!=fb[k] for k in fa),'firstTargetChanged':sum(fa[k]['target']!=fb[k]['target'] for k in fa),'firstExactSame':sum(fa[k]==fb[k] for k in fa),
'firstCheckedGain':sum(fa[k]['status']!='source-checked' and fb[k]['status']=='source-checked' for k in fa),'firstCheckedLoss':sum(fa[k]['status']=='source-checked' and fb[k]['status']!='source-checked' for k in fa),'oldCheckedPairCount':len(pairs(a)),'checkedPairRetained':len(pairs(a)&pairs(b)),'oldExactModePairCount':len(modepairs(a)),'checkedSameModeRetained':len(modepairs(a)&modepairs(b)),'checkedPairsMovedMode':len(pairs(a)&pairs(b))-len(modepairs(a)&modepairs(b)),'firstSameMediumNewChecked':sum(medium(fa[k]) and not medium(fb[k]) and fb[k]['status']=='source-checked' for k in fa),'firstSameMediumNewUnverified':sum(medium(fa[k]) and not medium(fb[k]) and fb[k]['status']!='source-checked' for k in fa)}
rc['lostOldPairs']=[{'seedIndex':i,'target':t} for i,t in sorted(pairs(a)-pairs(b))]
source=next(x for x in Path('dist/server/index.js').read_text().splitlines() if x.startswith('const FIRST_CHECKED_AC='))
edges=json.loads(source.split('=',1)[1][:-1]);new=[e for e in edges if e['receipt'].startswith('AD-independent:')];rev=[e for e in edges if e['receipt'].startswith('AD-symmetric:')]
admitted={x['id'] for x in new};reviewed=[];modeDev=collections.defaultdict(collections.Counter)
for c in 'ABCDE':
 cohort=load(q/f'cohort-{c}.json');p=load(q/f'panel-{c}.json');r=load(q/f'ratings-{c}.json');g=load(q/f'gaps-{c}.json');assert len(cohort)==len(p)+len(g)==30
 panel={x['seedIndex']:(x,y) for x,y in zip(p,r)};gap={x['seedIndex']:x for x in g}
 for row in cohort:
  k=(row['seedIndex'],row['mode']);current=fb[k];before=fa[k];x,y=panel.get(row['seedIndex'],(None,None))
  grade=y['grade'] if y else 'gap';isAdmitted=bool(x and x['id'] in admitted)
  exactFirst=bool(isAdmitted and current['target']==x['target'] and current['status']=='source-checked')
  anywhere=bool(isAdmitted and (row['seedIndex'],row['mode'],x['target']) in modepairs(b))
  reviewed.append({'cohort':c,'seedIndex':row['seedIndex'],'source':row['source'],'mode':row['mode'],'proposal':x['target'] if x else None,'grade':grade,'reason':y['rationale'] if y else gap[row['seedIndex']]['reason'],'admitted':isAdmitted,'exactFirst':exactFirst,'anySlotInMode':anywhere,'baselineFirst':before['target'],'baselineStatus':before['status'],'actualFirst':current['target'],'actualStatus':current['status']})
  ct=modeDev[row['mode']];ct['fixed']+=1;ct[grade]+=1;ct['admitted']+=isAdmitted;ct['first']+=exactFirst;ct['any']+=anywhere;ct['actualCheckedFirst']+=current['status']=='source-checked'
assert len(reviewed)==150 and len({x['seedIndex'] for x in reviewed})==150
q.joinpath('development-150-ledger.json').write_text(json.dumps(reviewed,ensure_ascii=False,indent=2)+'\n')
diff=[]
for k,x in fa.items():
 y=fb[k];diff.append({'seedIndex':k[0],'mode':k[1],'source':x['source'],'baselineTarget':x['target'],'baselineStatus':x['status'],'baselineReason':x['reason'],'candidateTarget':y['target'],'candidateStatus':y['status'],'candidateReason':y['reason'],'changed':x!=y,'crossBefore':medium(x),'crossAfter':medium(y)})
with q.joinpath('all-3336-first-card-changes.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(diff[0]),lineterminator='\n');w.writeheader();w.writerows(diff)
p=load(q/'personalization-comparison.json')
result={'baselineSHA':a['serverSha'],'candidateSHA':b['serverSha'],'defaultBaseline':aggregate(a),'defaultCandidate':aggregate(b),'alternateOrderCandidate':aggregate(alt),'searchBaseline':aggregate(sa),'searchCandidate':aggregate(sb),'searchUnresolved': [x for x in sb['search'] if x['status']!='exact'],'change':rc,'development':{'fixedRows':150,'byMode':modeDev,'newDirect':len(new),'newReverseReuse':len(rev),'proposalGrades':dict(collections.Counter(x['grade'] for x in reviewed)),'admittedActualFirst':sum(x['exactFirst'] for x in reviewed),'admittedActualAny':sum(x['anySlotInMode'] for x in reviewed)},'previewExactDecks':pb['decks'],'previewExactCards':len(pb['rows']),'personalization':{k:v for k,v in p.items() if k!='rows'},'rawReplaySHA256':{path:hashlib.sha256(Path(path).read_bytes()).hexdigest() for path in ['/tmp/AC-final2-default.json','/tmp/AD-final-default.json','/tmp/AD-final-canonical.json','/tmp/AD-baseline-search.json','/tmp/AD-final-search.json','/tmp/AC-final2-preview.json','/tmp/AD-final-preview.json']}}
q.joinpath('global-summary.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(result,ensure_ascii=False,indent=2))
