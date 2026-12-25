"""Generate fixed-denominator technical and research ledgers from actual API replays.
Usage: python scripts/summarize-deep-search-AE.py baseline_default candidate_default baseline_search candidate_search baseline_preview candidate_preview
"""
from pathlib import Path
from collections import Counter
import hashlib,json,sys,re,csv
q=Path('quality/deep-search-AE')
def read(p):return json.loads(Path(p).read_text())
def write(p,v):(q/p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
paths=[Path(x) for x in sys.argv[1:]]
a,b,s,t,prev,post=[read(p) for p in paths]
k=lambda r:(r['seedIndex'],r['mode'],r['slot'])
checked=lambda r:r.get('status')=='source-checked'
cross=lambda r:r['source'].split('|')[0]!=r['target'].split('|')[0]
def receipt(r):return (r.get('evidence') or {}).get('receipt') or r.get('receipt') or ''
def metrics(j):
 rows=j['rows'];modes={m:{'shown':sum(r['mode']==m for r in rows),'first':sum(r['mode']==m and r['slot']==1 for r in rows),'checked':sum(r['mode']==m and checked(r) for r in rows),'firstChecked':sum(r['mode']==m and r['slot']==1 and checked(r) for r in rows),'crossMedia':sum(r['mode']==m and cross(r) for r in rows),'firstCrossMedia':sum(r['mode']==m and r['slot']==1 and cross(r) for r in rows)} for m in ('discovery','story','mood','idea','visual','deep')}
 return {'cards':len(rows),'checked':sum(checked(r) for r in rows),'firstChecked':sum(checked(r) and r['slot']==1 for r in rows),'crossMedia':sum(map(cross,rows)),'discoveryNoNew':j['discoveryNoNew'],'repeatSameReason':j['repeatSameReason'],'averageUnique':j.get('averageUnique',j.get('averageUniqueAll')),'modes':modes,**{k:j[k] for k in ('exactStarts','titleOnlyExact','unresolvedStarts','averageUniqueExact','blanks') if k in j}}
old,new={k(r):r for r in a['rows']},{k(r):r for r in b['rows']}
oldsearch,newsearch={r['index']:r for r in s['search']},{r['index']:r for r in t['search']}
old_drift=[i for i,r in oldsearch.items() if r['status']=='exact' and (newsearch[i]['status']!='exact' or newsearch[i]['id']!=r['id'])]
assert not old_drift
first_losses=[i for i,r in old.items() if r['slot']==1 and checked(r) and not checked(new[i])]
assert not first_losses
assert prev['rows']==post['rows']
compiled=Path('dist/server/index.js').read_text()
edges=json.loads(re.search(r'^const FIRST_CHECKED_AC=(.*);$',compiled,re.M)[1])
admitted={e['id']:e for e in edges if e['receipt'].startswith('AE-independent:')}
new_edges=[e for e in edges if e['receipt'].startswith('AE-')]
new_actual=[r for r in b['rows'] if receipt(r).startswith('AE-')]
new_search_actual=[r for r in t['rows'] if receipt(r).startswith('AE-')]
assert all(cross(r) for r in new_actual+new_search_actual)
assert all(checked(r) for r in new_actual+new_search_actual)
held_ids={x['desired']['id'] for x in read(q/'original-search18.json') if x['index'] in (132,270,379)}
assert not any(r['targetId'] in held_ids for r in b['rows']+t['rows'])
data=[]
for c in 'ABCD':
 panel={r['seedIndex']:r for r in read(q/f'panel-{c}.json')};ratings={r['id']:r for r in read(q/f'ratings-{c}.json')};gaps={r['seedIndex']:r for r in read(q/f'gaps-{c}.json')}
 for r in read(q/f'cohort-{c}.json'):
  idx=r['seedIndex'];p=panel.get(idx);g=ratings.get(p['id']) if p else None;ad=bool(p and p['id'] in admitted)
  actual=[x for x in new_search_actual if x['seedIndex']==idx and p and x['target']==p['target'] and x['mode']=='deep']
  exact=newsearch[idx]['status']=='exact'
  old_card=next((x for x in s['rows'] if x['seedIndex']==idx and x['mode']=='deep' and x['slot']==1),None)
  new_card=next((x for x in t['rows'] if x['seedIndex']==idx and x['mode']=='deep' and x['slot']==1),None)
  data.append({'cohort':c,'index':idx,'source':r['source'],'sourceId':r['sourceId'],'proposedTarget':p['target'] if p else None,'proposedId':p['id'] if p else None,'independentGrade':g['grade'] if g else 'gap','identityGrade':g.get('identityGrade') if g else None,'admitted':ad,'actualDirectDeep':bool(actual),'actualDirectFirst':any(x['slot']==1 for x in actual),'searchExact':exact,'baselineDeepFirst':old_card['target'] if old_card else None,'candidateDeepFirst':new_card['target'] if new_card else None,'candidateFirstChecked':checked(new_card) if new_card else False,'rationale':g['rationale'] if g else gaps[idx].get('reason',str(gaps[idx]))})
assert len(data)==120 and len({r['index'] for r in data})==120
write('development-120-ledger.json',data)
with (q/'development-120-ledger.csv').open('w',encoding='utf-8-sig',newline='') as f:
 writer=csv.DictWriter(f,fieldnames=list(data[0]),lineterminator="\n");writer.writeheader();writer.writerows(data)
orig=read(q/'original-search18.json');by_overlay={r['index']:r for r in read('dist/client/search-editions-AE.json')}
search18=[]
for r in orig:
 idx=r['index'];o=by_overlay.get(idx);r1=newsearch[idx]
 search18.append({'index':idx,'edition':r['edition'],'id':r['desired']['id'],'status':'exact_recovered' if r1['status']=='exact' else 'intentional_quarantine' if idx in (132,270) else 'confirmed_exact_id_mismatch','editionLabel':o['record']['editionLabel'] if o else None,'verifiedPoster':o['posterVerified'] if o else False,'query':r1.get('qualified',{}).get('query') if r1.get('qualified') else None,'verifiedEvidence':o['record']['evidenceUrl'] if o else None,'actualSearch':r1})
write('search18-final-ledger.json',search18)
write('search556-receipts.json',{'baselineServerSha':s['serverSha'],'candidateServerSha':t['serverSha'],'fixedSources':556,'rows':t['search'],'oldExactIdentityDrift':old_drift})
write('new-actual-receipts.json',{'canonical':new_actual,'actualSearch':new_search_actual})
br=read(q/'browser-report.json')
summary={'schema':'AE-technical-replay-summary/1','rawReplaySha':{p.name:sha(p) for p in paths},'baselineServerSha':a['serverSha'],'candidateServerSha':b['serverSha'],'canonical':{'baseline':metrics(a),'candidate':metrics(b)},'actualSearch':{'baseline':metrics(s),'candidate':metrics(t)},'preview':{'baseline':metrics(prev),'candidate':metrics(post),'rowsByteEqual':prev['rows']==post['rows']},'changedCanonicalTargetsByMode':dict(Counter(i[1] for i,r in old.items() if r['targetId']!=new[i]['targetId'])),'changedCanonicalRowsByMode':dict(Counter(i[1] for i,r in old.items() if r!=new[i])),'oldCheckedFirstLosses':len(first_losses),'prior538ExactIdentityDrift':old_drift,'admittedOriginalPairs':len(admitted),'admittedDirectionalPairs':len(new_edges),'canonicalNewReceipts':len(new_actual),'canonicalNewDeepFirst':sum(r['mode']=='deep' and r['slot']==1 for r in new_actual),'actualSearchNewReceipts':len(new_search_actual),'actualSearchNewDeepFirst':sum(r['mode']=='deep' and r['slot']==1 for r in new_search_actual),'actualSearchNewReceiptSourceCount':len({r['seedIndex'] for r in new_search_actual}),'development120':{'independent':dict(Counter(r['independentGrade'] for r in data)),'admitted':sum(r['admitted'] for r in data),'actualDirectDeep':sum(r['actualDirectDeep'] for r in data),'actualDirectFirst':sum(r['actualDirectFirst'] for r in data)},'search18':dict(Counter(r['status'] for r in search18)),'personalization':{k:v for k,v in read(q/'personalization-comparison.json').items() if k!='rows'},'browser':{'examples':len(br['examples']),'regressions':len(br['regressions']),'searchEditions':len(br['searchEditions']),'passed':all(r['status']=='pass' for group in ('examples','regressions','searchEditions') for r in br[group])}}
write('technical-summary.json',summary)
print(json.dumps(summary,ensure_ascii=False,indent=2))
