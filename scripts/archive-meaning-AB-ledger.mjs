import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../quality/constellation-meaning-AB/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,root),'utf8')),sha=x=>createHash('sha256').update(x).digest('hex');
const key=w=>[w.mediaType,w.year,w.title].join('|');
export async function archiveMeaningAB(cases,excluded){
 const lock=await read('admission-lock.json');
 for(const [f,h] of Object.entries(lock.files))if(sha(await readFile(new URL(f,root)))!==h)throw Error('AB frozen archive review drift '+f);
 const fixed=await read('fixed30-baseline-replay.json');
 const baseline=JSON.parse(await readFile(new URL('../personal-relevance-AA/profile-plan.json',root),'utf8'));
 const aliases=JSON.parse(await readFile(new URL('../catalog-wide-W/identity-aliases.json',root),'utf8'));
 const profiles=new Map(baseline.map(x=>[x.id,x]));
 const safe=x=>typeof x==='string'&&x&&!/^catalog:(undefined|null|unknown)$/i.test(x)&&!excluded.includes(x);
 const exact=k=>{const rows=cases.filter(w=>key(w)===k);return rows.length===1?rows[0]:null};
 const results=[],ids=new Set(),scopes=new Set();
 const repairs=await read('repair-1.json'),repairRatings=await read('repair-ratings-1.json');
 if(repairs.length!==1||repairRatings.length!==1||repairs[0].id!==repairRatings[0].id)throw Error('AB missing targeted repair review');
 for(let n=1;n<=4;n++){
  let proposals=await read('proposals-'+n+'.json'),ratings=await read('ratings-'+n+'.json');const gaps=await read('gaps-'+n+'.json');
  if(ratings.length!==proposals.length||proposals.length+gaps.length!==4||new Set([...proposals,...gaps].map(r=>r.profile)).size!==4)throw Error('AB incomplete cohort '+n);
  if(n===1){
   const original=proposals.find(p=>p.id+'-repair1'===repairs[0].id),grade=ratings.find(r=>r.id===original?.id);
   if(!original||grade?.grade!=='contradiction'||JSON.stringify({...original,id:repairs[0].id,reason:original.reason.replace('매형 카를로','코니의 남편 카를로')})!==JSON.stringify(repairs[0]))throw Error('AB repair altered anything beyond independently flagged kinship');
   proposals=[...proposals,...repairs];ratings=[...ratings,...repairRatings];
  }
  for(let i=0;i<proposals.length;i++){
   const p=proposals[i],r=ratings[i];
   if(r.id!==p.id||ids.has(r.id))throw Error('AB mismatched review '+n+' '+i);
   ids.add(r.id);
   const profile=profiles.get(p.profile),original=fixed.profiles.find(x=>x.id===p.profile);
   if(!profile||!original||original.associations.length)throw Error('AB invalid original uncovered archive '+p.profile);
   if(!['story','mood','idea'].includes(p.mode)||!p.reason?.trim()||p.source===p.target)throw Error('AB invalid proposal mode '+p.id);
   for(const [edition,sourceId,creator] of [[p.source,p.sourceId,p.sourceCreator],[p.target,p.targetId,p.targetCreator]]){
    const saved=profile.saved.find(w=>w.edition===edition&&w.id===sourceId&&w.creator===creator),ref=exact(edition);
    if(!saved||!ref||ref.creator!==creator||!safe(sourceId)||ref.directOnly||ref.catalogStatus==='quarantined')throw Error('AB non-exact saved edition '+p.id+' '+edition);
   }
   if(r.grade!=='strict')continue;
   const citations=p.citations||[],checked=new Set(r.checked||[]);
   if(![p.source,p.target].every(edition=>citations.some(c=>c.edition===edition&&checked.has(c.source)&&/^https:\/\//.test(c.source)&&c.label&&c.anchor&&c.kind==='observed'&&c.facet===p.mode)))continue;
   const scope=JSON.stringify([p.mode,...[p.source,p.target].sort()]);
   if(scopes.has(scope))continue;scopes.add(scope);
   const getIds=(ed,id)=>[...new Set([id,...(aliases[ed]||[])].filter(safe))];
   results.push({id:p.id,source:p.source,target:p.target,sourceCreator:p.sourceCreator,targetCreator:p.targetCreator,sourceIds:getIds(p.source,p.sourceId),targetIds:getIds(p.target,p.targetId),mode:p.mode,reason:p.reason,citations:citations.filter(c=>checked.has(c.source)&&[p.source,p.target].includes(c.edition)),receipt:'AB-archive-independent:'+p.id});
  }
 }
 return results;
}
