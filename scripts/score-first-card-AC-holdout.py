"""Score the once-frozen paired evaluation without modifying any source/card/grade."""
from pathlib import Path
import json,collections,hashlib,math
q=Path('quality/first-card-quality-AC')
def read(f):return json.loads((q/f).read_text())
def sha(f):return hashlib.sha256((q/f).read_bytes()).hexdigest()
lock=read('holdout-freeze.json')
for f,h in lock['files'].items():
 assert sha(f)==h, f'changed frozen file {f}'
if hashlib.sha256(Path('dist/server/index.js').read_bytes()).hexdigest()!=lock['candidateSha']:raise SystemExit('candidate changed after freeze')
mapping=read('holdout-mapping.json');assert len(mapping)==60 and len({r['planId'] for r in mapping})==60
panels={};grades={};ratingHashes={}
for i in range(1,5):
 p=read(f'holdout-panel-{i}.json');r=read(f'holdout-ratings-{i}.json')
 assert len(p)==len(r) and [x['id'] for x in p]==[x['id'] for x in r]
 assert all(x['grade'] in ('strict','partial','fail','unverified','contradiction') for x in r)
 for x,y in zip(p,r):
  assert x['id'] not in panels
  panels[x['id']]=x;grades[x['id']]=y
 ratingHashes[f'holdout-ratings-{i}.json']=sha(f'holdout-ratings-{i}.json')
assert len(panels)==lock['distinctDisplayedCards']
def score(version,rows):
 ps=[panels[r[version]] for r in rows];rs=[grades[r[version]] for r in rows]
 count=collections.Counter(x['grade'] for x in rs)
 return {'n':len(rows),'strict':count['strict'],'strictRate':count['strict']/len(rows),'partial':count['partial'],'fail':count['fail'],'unverified':count['unverified'],'contradiction':count['contradiction'],'blank':sum(x['target'] is None for x in ps),'provided':sum(x['target'] is not None for x in ps),'strictProvidedRate':count['strict']/max(1,sum(x['target'] is not None for x in ps))}
a,b=score('baseline',mapping),score('candidate',mapping)
wins=losses=both=neither=0
for r in mapping:
 x=grades[r['baseline']]['grade']=='strict';y=grades[r['candidate']]['grade']=='strict'
 if x and y:both+=1
 elif x:losses+=1
 elif y:wins+=1
 else:neither+=1
n=wins+losses;p_exact=min(1.0,2*sum(math.comb(n,k) for k in range(min(wins,losses)+1))/2**n) if n else 1.0
details=[]
for r in mapping:
 x,y=panels[r['baseline']],panels[r['candidate']]
 details.append({**r,'baselineTarget':x['target'],'candidateTarget':y['target'],'baselineGrade':grades[r['baseline']]['grade'],'candidateGrade':grades[r['candidate']]['grade'],'baselineRationale':grades[r['baseline']]['rationale'],'candidateRationale':grades[r['candidate']]['rationale']})
out={'baselineSha':lock['baselineSha'],'candidateSha':lock['candidateSha'],'planSha':lock['files']['holdout-plan.json'],'ratingHashes':ratingHashes,'versions':{'baseline':a,'candidate':b},'paired':{'strictGained':wins,'strictLost':losses,'bothStrict':both,'neitherStrict':neither,'sameCard':sum(r['same'] for r in mapping),'changedCard':sum(not r['same'] for r in mapping),'mcnemarExactTwoSided':p_exact},'modes':{m:{v:score(v,[r for r in mapping if r['mode']==m]) for v in ['baseline','candidate']} for m in ['discovery','story','mood','idea','visual','deep']},'acceptance':{'strictImproved':b['strict']>a['strict'],'target57of60':b['strict']>=57},'details':details}
(q/'holdout-results.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:v for k,v in out.items() if k not in ['details','ratingHashes']},ensure_ascii=False,indent=2))
