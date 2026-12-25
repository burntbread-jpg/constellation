"""Summarize the sealed whole-catalog replay. Does not read blind results."""
import json,collections,csv,hashlib
from pathlib import Path
q=Path('quality/first-card-quality-AC')
def load(f):return json.load(open(f))
a=load('/tmp/AB-final-default.json');b=load('/tmp/AC-final2-default.json');alt=load('/tmp/AC-final2-canonical.json')
pa,pb=load('/tmp/AB-final-preview.json'),load('/tmp/AC-final2-preview.json')
u,v=load('/tmp/AB-final-personalization.json'),load('/tmp/AC-final2-personalization.json')
assert pa['rows']==pb['rows'] and pa['seedStates']==pb['seedStates']
assert len(u['rows'])==len(v['rows'])==360
def first(d):return {(r['seedIndex'],r['mode']):r for r in d['rows'] if r['slot']==1}
def medium(r):return r['source'].split('|')[0]!=r['target'].split('|')[0]
def aggregate(d):
 f=first(d);per={}
 for m in ['discovery','story','mood','idea','visual','deep']:
  rs=[r for r in d['rows'] if r['mode']==m];fs=[r for r in f.values() if r['mode']==m]
  per[m]={'slots':len(rs),'checked':sum(r['status']=='source-checked' for r in rs),'firstChecked':sum(r['status']=='source-checked' for r in fs),'crossMedia':sum(medium(r) for r in rs),'firstCrossMedia':sum(medium(r) for r in fs),'checkedFirstCrossMedia':sum(medium(r) and r['status']=='source-checked' for r in fs),'firstStatuses':dict(collections.Counter(r['status'] for r in fs))}
 return {'decks':d['decks'],'cards':len(d['rows']),'unique':d['averageUnique'],'discoveryNoNew':d['discoveryNoNew'],'repeatSameReason':d['repeatSameReason'],'checked':d['sourceChecked'],'firstChecked':sum(r['status']=='source-checked' for r in f.values()),'crossMedia':sum(medium(r) for r in d['rows']),'firstCrossMedia':sum(medium(r) for r in f.values()),'byMode':per}
fa,fb=first(a),first(b);assert len(fa)==len(fb)==3336
pairs=lambda d:{(r['seedIndex'],r['target']) for r in d['rows'] if r['status']=='source-checked'}
modepairs=lambda d:{(r['seedIndex'],r['mode'],r['target']) for r in d['rows'] if r['status']=='source-checked'}
rc={'firstChanged':sum(fa[k]!=fb[k] for k in fa),'firstTargetChanged':sum(fa[k]['target']!=fb[k]['target'] for k in fa),'firstExactSame':sum(fa[k]==fb[k] for k in fa),
 'firstCheckedGain':sum(fa[k]['status']!='source-checked' and fb[k]['status']=='source-checked' for k in fa),'firstCheckedLoss':sum(fa[k]['status']=='source-checked' and fb[k]['status']!='source-checked' for k in fa),'oldCheckedPairCount':len(pairs(a)),'checkedPairRetained':len(pairs(a)&pairs(b)),'oldExactModePairCount':len(modepairs(a)),'checkedSameModeRetained':len(modepairs(a)&modepairs(b)),'checkedPairsMovedMode':len(pairs(a)&pairs(b))-len(modepairs(a)&modepairs(b)),
 'firstSameMediumNewChecked':sum(medium(fa[k]) and not medium(fb[k]) and fb[k]['status']=='source-checked' for k in fa),'firstSameMediumNewUnverified':sum(medium(fa[k]) and not medium(fb[k]) and fb[k]['status']!='source-checked' for k in fa)}
sources=[x for x in Path('dist/server/index.js').read_text().splitlines() if x.startswith('const FIRST_CHECKED_AC=')];edges=json.loads(sources[0].split('=',1)[1][:-1]);newIds={x['id'] for x in edges if x['receipt'].startswith('AC-independent:')};reviewed=[]
for c in 'ABCDE':
 panel=load(q/('panel-'+c+'.json'));ratings=load(q/('ratings-'+c+'.json'));cohort=load(q/('cohort-'+c+'.json'));gaps=load(q/('gaps-'+c+'.json'));assert len(panel)+len(gaps)==24
 pby={p['seedIndex']:p for p in panel};rby={r['id']:r for r in ratings}
 for row in cohort:
  index,mode=row['seedIndex'],row['mode'];p=pby.get(index);r=rby.get(p['id']) if p else None;actual=fb[index,mode]
  displayed=bool(p and actual['target']==p['target'] and actual['status']=='source-checked')
  reviewed.append({'cohort':c,'seedIndex':index,'source':row['source'],'mode':mode,'proposalId':p['id'] if p else None,'target':p['target'] if p else None,'originalGrade':r['grade'] if r else 'gap','admitted':bool(p and p['id'] in newIds),'firstTarget':actual['target'],'firstStatus':actual['status'],'proposalFirstChecked':displayed,'rationale':r['rationale'] if r else next(g['reason'] for g in gaps if g['seedIndex']==index)})
assert len(reviewed)==120
new_actual={r['evidence'].get('receipt','').split('AC-independent:')[-1] for r in b['rows'] if r['status']=='source-checked' and 'AC-independent:' in r['evidence'].get('receipt','')}
new_actual&=newIds
out={'baselineSHA':a['serverSha'],'finalSHA':b['serverSha'],'defaultBaseline':aggregate(a),'defaultCandidate':aggregate(b),'alternateOrderCandidate':aggregate(alt),'change':rc,'research':{'fixedRows':len(reviewed),'proposalCount':sum(r['originalGrade']!='gap' for r in reviewed),'grades':dict(collections.Counter(r['originalGrade'] for r in reviewed)),'admittedDirectNew':len(newIds),'admittedNewActualAnyDirection':len(new_actual),'admittedNewExactFirst':sum(r['admitted'] and r['proposalFirstChecked'] for r in reviewed),'devFirstChecked':sum(r['firstStatus']=='source-checked' for r in reviewed)},'previewExactDecks':pb['decks'],'previewExactCards':len(pb['rows']),'personalizedExact':sum(x==y for x,y in zip(u['rows'],v['rows'])),'personalizedOrderExact':sum([w['id'] for w in x['items']]==[w['id'] for w in y['items']] for x,y in zip(u['rows'],v['rows'])),'personalizedDecks':len(v['rows'])}
(q/'global-summary.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
(q/'development-120-ledger.json').write_text(json.dumps(reviewed,ensure_ascii=False,indent=2)+'\n')
delta=[]
for k,x in fa.items():
 y=fb[k]
 delta.append({'seedIndex':k[0],'mode':k[1],'source':x['source'],'baselineTarget':x['target'],'baselineStatus':x['status'],'baselineReason':x['reason'],'candidateTarget':y['target'],'candidateStatus':y['status'],'candidateReason':y['reason'],'changed':x!=y,'crossBefore':medium(x),'crossAfter':medium(y)})
with (q/'all-3336-first-card-changes.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(delta[0]),lineterminator="\n");w.writeheader();w.writerows(delta)
out['replayHashes']={f:hashlib.sha256(Path(f).read_bytes()).hexdigest() for f in ['/tmp/AB-final-default.json','/tmp/AC-final2-default.json','/tmp/AC-final2-canonical.json','/tmp/AC-final2-preview.json','/tmp/AC-final2-personalization.json']}
(q/'global-summary.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
for k in ['defaultBaseline','defaultCandidate','alternateOrderCandidate']:
 s=out[k];print(k,{key:v for key,v in s.items() if key!='byMode'});print('per mode:',{m:{z:x[z] for z in ['firstChecked','crossMedia']} for m,x in s['byMode'].items()})
print('changes',rc,'research',out['research'],'preview',out['previewExactDecks'],'personalized',out['personalizedOrderExact'],out['personalizedExact'])
