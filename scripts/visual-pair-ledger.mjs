import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {tuple} from './edition-evidence-ledger.mjs';
// New formal comparisons are a separate VISUAL-only registry. They do not
// enter INDEPENDENT_V130 (and therefore cannot alter the other five modes).
const dir=new URL('../quality/visual-batches/',import.meta.url);
export async function visualPairLedger(cases,blockedIds){
 const set=JSON.parse(await readFile(new URL('cohort-40.json',dir),'utf8')),focus=new Set(set.map(x=>x.edition));
 if(focus.size!==40||set.length!==40)throw Error('The 40-edition cohort must remain frozen');
 const refs=new Map();for(const w of cases){const k=tuple(w);refs.set(k,[...(refs.get(k)||[]),w]);}
 // An earlier manually checked VISUAL candidate (Birdman) can be a target
 // without being a catalog starting case. Reuse only the existing exact
 // seed data, never create a new provider ID or change the 556 denominator.
 const code=await readFile(new URL('../src/server/mode-policy-v130.js',import.meta.url),'utf8');
 const start=code.indexOf('const visualSeedWorks='),end=code.indexOf('// Two works',start);
 if(start<0||end<0)throw Error('Cannot locate existing visual seed metadata');
 const {visualSeedWorks}=await import('data:text/javascript;base64,'+Buffer.from('const WORK_REFERENCES='+JSON.stringify(cases)+';\n'+code.slice(start,end)+'\nexport {visualSeedWorks};').toString('base64'));
 for(const w of visualSeedWorks)if(!refs.has(tuple(w)))refs.set(tuple(w),[w]);
 const blockedEditions=new Set(JSON.parse(await readFile(new URL('identity-holds.json',dir),'utf8')).map(x=>x.edition));
 const pairs=[],seen=new Set(),holds=[],sources=new Map();
 const {entries:admissions}=JSON.parse(await readFile(new URL('admission.json',dir),'utf8'));
 const accepted=new Map(admissions.map(x=>[x.file+'~~'+x.a+'~~'+x.b,x]));
 for(const file of (await readdir(dir)).filter(x=>/^i-[abcd](?:-extra|-remedy-proposals|-firebird-remedy)?\.json$/.test(x)||['i-final-copy-remedies.json','i-target2-copy-remedies.json'].includes(x)).sort())for(const row of JSON.parse(await readFile(new URL(file,dir),'utf8'))){
  const {a,b,visualA,visualB,bridge,status}=row,k=[a,b].sort().join('~~');
  const approval=accepted.get(file+'~~'+a+'~~'+b);
  const fail=reason=>holds.push({file,a,b,reason});
  if(!focus.has(a)&&!focus.has(b))throw Error('Unexpected pair outside cohort '+k);
  if(!approval){fail('independent strict editorial pass missing');continue;}
  if(createHash('sha256').update(JSON.stringify(row)).digest('hex')!==approval.sha256)throw Error('Reviewed pair changed: '+file+' '+k);
  if(a===b||a.split('|')[2]===b.split('|')[2]||seen.has(k)){fail('same title or duplicate');continue;}
  if(status!=='source-checked'||typeof bridge!=='string'||bridge.trim().length<35)throw Error('Unreviewed or underspecified pair '+k);
  for(const v of [visualA,visualB]){
   if(!v||!/^https:\/\//.test(v.url)||typeof v.text!=='string'||v.text.trim().length<22||![v.label,v.anchor].every(x=>typeof x==='string'&&x.trim().length>=4))throw Error('Missing direct form provenance '+k);
  }
  const info=[a,b].map(e=>refs.get(e)||[]);if(info.some(x=>x.length!==1)){fail('missing or ambiguous exact edition');continue;}
  if([a,b].some(e=>blockedEditions.has(e))){fail('identity hold');continue;}
  const workers=info.map(x=>x[0]);
  if(workers.some(w=>!['FILM','TV','ANIME','MANGA','BOOK','GAME'].includes(w.mediaType)||!w.year||!w.creator||!w.posterUrl||w.directOnly||w.catalogStatus==='quarantined'||(w.searchOnly&&!(w.id||w.providerId))||[w.id,w.providerId].filter(Boolean).some(id=>blockedIds.includes(id)))){fail('catalog quality / provider identity');continue;}
  if(workers.every(w=>w.mediaType==='BOOK')){fail('literary prose without physical visual representation');continue;}
  seen.add(k);pairs.push({a,b,visualA,visualB,bridge});
  for(const [i,key] of [a,b].entries())sources.set(key,{id:workers[i].id||workers[i].providerId||null,creator:workers[i].creator,searchOnly:!!workers[i].searchOnly});
 }
 return {pairs,focus:[...focus],sources:[...sources],holds};
}
