"""Export exact original audit + independent receipts separately; post-fix is
not a retroactive score. Reads the locked actual worker replays."""
import csv,json,hashlib,pathlib,collections
D=pathlib.Path('quality/visual-legacy-audit')
def load(n):return json.loads((D/n).read_text())
def dump(n,data):(D/n).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
def fmt(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':'))
initial=load('merged-audit.json'); orig=load('audit-summary.json')
panels={k:load('recheck-ratings-'+k+'.json') for k in ('1','new-strict','calibration')}
review={row['id']:row for rr in panels.values() for row in rr}
assert len(initial)==502 and len(review)==80
admission=load('attestation-admission.json'); facts=load('factual-copy-corrections.json')
before=load('baseline-replay.json');after=load('final-replay.json'); final=after['visual']; supplied={x['row']:x for x in admission['rows']}
assert len(final)==len(before['visual'])==929
def csvout(file,rows):
 with (D/file).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
pairs=[];exposures=[];cross=collections.Counter();contr=[];rechecked_exp=[];urls=set()
for x in initial:
 a=x['audit'];r=review.get(x['id']);rs=r['grade'] if r else 'NOT_RECHECKED';cross[(a['grade'],rs)]+=1
 ap=[row['row'] for row in x['exposures'] if row['row'] in supplied]
 verify=[row['row'] for row in x['exposures'] if final[row['row']-1]['legacyFactCorrections']]
 for field in ('aEvidence','bEvidence'):
  urls.update(q['url'] for q in a.get(field,[]) if q.get('url'))
 if r:
  for field in ('approvedSourcesA','approvedSourcesB'):
   urls.update(q['url'] for q in r.get(field,[]) if q.get('url'))
 if rs=='contradiction':contr += [(x['id'],e['row']) for e in r['exposureVerdicts'] if e['grade']=='contradiction']
 if r:rechecked_exp+=r['exposureVerdicts']
 status='ATTACH_STRICT' if ap else 'HOLD_IDENTITY' if a['grade']==rs=='strict' else 'CONFLICT_OR_NONSTRICT' if r else 'ONE_EDITORIAL_CHECK_ONLY'
 pairs.append({'pair_id':x['id'],'edition_A':x['a'],'edition_B':x['b'],'provider_A':fmt(x['providerA']),'provider_B':fmt(x['providerB']),'first_grade':a['grade'],'first_rationale':a['reason'],'first_evidence_A':fmt(a['aEvidence']),'first_evidence_B':fmt(a['bEvidence']),'independent_grade':rs,'independent_rationale':r['reason'] if r else '', 'independent_sources_A':fmt(r.get('approvedSourcesA',[])) if r else '', 'independent_sources_B':fmt(r.get('approvedSourcesB',[])) if r else '', 'status':status,'strict_source_attached_rows':fmt(ap),'fact_copy_corrected_rows':fmt(verify),'repair_proposal_not_graded':fmt(a.get('repair',{})),'exposures':fmt([e['row'] for e in x['exposures']])})
 for e in x['exposures']:
  n=e['row'];b=before['visual'][n-1];f=final[n-1];ar=next(y for y in a['exposureVerdicts'] if y['row']==n);rr=next((y for y in r['exposureVerdicts'] if y['row']==n),None) if r else None
  exposures.append({'row':n,'pair_id':x['id'],'rank':e['rank'],'source':e['source'],'source_id':b['sourceId'],'candidate':e['target'],'candidate_id':b['targetId'],'original_reason':e['reason'],'first_grade':ar['grade'],'first_rationale':ar['reason'],'independent_grade':rr['grade'] if rr else 'NOT_RECHECKED','independent_rationale':rr['reason'] if rr else '','strict_citation_attached':bool(f['legacyAudit']),'fact_copy_corrected':bool(f['legacyFactCorrections']),'new_display_reason':f['reason'],'new_citations':fmt(f['citations']),'new_fact_sources':fmt(f['legacyFactCorrections'])})
csvout('pair-audit-502.csv',pairs);csvout('exposure-audit-536.csv',sorted(exposures,key=lambda x:x['row']))
mismatch=[v['row'] for u,v in zip(before['visual'],final) if [u['source'],u['sourceId'],u['target'],u['targetId'],u['rank']]!=[v['source'],v['sourceId'],v['target'],v['targetId'],v['rank']]]
reason_changes=[v['row'] for u,v in zip(before['visual'],final) if u['reason']!=v['reason']]
noncopy=[v['row'] for u,v in zip(before['visual'],final) if u['nonAuditDigest']!=v['nonAuditDigest'] and not v['legacyFactCorrections']]
assert not mismatch and not noncopy and before['otherTabs']==after['otherTabs']
assert len(reason_changes)==33 and all(final[i-1]['legacyFactCorrections'] for i in reason_changes)
assert all(final[i-1]['legacyAudit']==a['id'] for i,a in supplied.items())
meta=dict(fixedPairs=502,fixedExposures=536,firstRound=orig['grades'],firstExposure=orig['exposures'],independentFixedPairs=80,independentExposures=len(rechecked_exp),independentPairGrades=dict(collections.Counter(x['grade'] for x in review.values())),independentExposureGrades=dict(collections.Counter(x['grade'] for x in rechecked_exp)),doubleStrictPairs=cross[('strict','strict')],providerHeldPairs=admission['holds'],sourceAttachedPairs=len(set(x['id'] for x in admission['rows'])),sourceAttachedExposures=len(supplied),crossTable={k+'→'+v:n for (k,v),n in cross.items()},sourceURLsFirstAndRechecks=len(urls),originalContradictionRecheckRows=contr,correctionRules=len(facts),factCorrectedRows=reason_changes,factCorrectedInTargetRows=sum(not before['visual'][i-1]['hasBilateralForm'] for i in reason_changes),allIndependentlyContradictoryRowsCorrected=all(i in reason_changes for _,i in contr),beforeBilateral=sum(x['hasBilateralForm'] for x in before['visual']),afterBilateral=sum(x['hasBilateralForm'] for x in final),afterVisualCards=len(final),afterUniqueAverage=after['averageUnique'],afterDiscoveryNoNew=after['discoveryNoNew'],otherTabsExact=len(after['otherTabs']),rankChanges=mismatch,nonFactNonAuditChanges=noncopy,baselineWorkerSha=before['workerSha256'],localWorkerSha=after['workerSha256'])
dump('delivery-verification.json',meta);print(json.dumps(meta,ensure_ascii=False,indent=2))
