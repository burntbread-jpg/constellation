import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const rows=JSON.parse(readFileSync('quality/reports/v130-edition-facets-inventory.json')).rows;
const counts=new Map();for(const r of rows)counts.set(r.editionKey,1+(counts.get(r.editionKey)||0));
const independent=new Map(rows.filter(r=>counts.get(r.editionKey)===1).map(r=>[r.editionKey,Object.fromEntries(Object.entries(r.fields).filter(([,x])=>x.source).map(([k,x])=>[k,{axis:x.axis,text:x.text,url:x.source.url,label:x.source.label,kind:x.status==='source-supported'?'observed':'inference'}]))]));
const scope={INDEPENDENT_V130:independent,editionKey:w=>[w.mediaType,w.year,w.title].join('|')};
const ctx=vm.createContext(scope);
for(const f of ['typed-story-v130','typed-mood-v130','typed-mood-supplement-v130','typed-idea-v130','typed-visual-v130','typed-deep-v130','typed-sourced-match-v130'])vm.runInContext(readFileSync('src/server/'+f+'.js','utf8'),ctx);
const prove=vm.runInContext('typedFacetProofV130',ctx);const defs=vm.runInContext('typedDefinitionsV130',ctx);
const rowsOf=t=>rows.filter(r=>r.title===t);
test('typed matcher: every family has same-facet bilateral support; recommendations cite exact edition and interpretations',()=>{
 for(const [mode,rs] of Object.entries(defs)){
  const labels=new Map();for(const r of rs){assert.ok(!labels.has(r.id)||labels.get(r.id)===r.label,'same family id, conflicting semantics: '+mode+'/'+r.id);labels.set(r.id,r.label)}
  for(const rule of rs){assert.ok(rule.label);assert.ok(typeof rule.axis.test==='function'&&typeof rule.anchor.test==='function');assert.ok(!rule.axis.global&&!rule.anchor.global);}
 }
 const a=rowsOf('멋진 신세계').find(r=>r.mediaType==='BOOK'&&r.year===1932),b=rowsOf('트루먼 쇼').find(r=>r.mediaType==='FILM'&&r.year===1998);
 const x=prove(a,b,'idea');assert.equal(x.method,'typed-bilateral');assert.equal(x.fields[0],'idea');assert.equal(x.citations.length,2);
 assert.ok(x.evidence.includes(a.fields.idea.text)&&x.evidence.includes(b.fields.idea.text));assert.ok(x.citations.every(c=>c.source.startsWith('https:')&&c.kind));
 assert.equal(prove(a,a,'idea'),null);assert.equal(prove({...a,year:1900},b,'idea'),null);
});
test('DEEP requires two verifiable legs, different media, and no name/surface-tag proxy',()=>{
 const good=[];for(const a of rowsOf('로드'))for(const b of rowsOf('칠드런 오브 맨')){
  const x=prove(a,b,'deep');
  if(x){assert.ok(x.fields.length===2&&x.citations.length===4);assert.ok(x.citations.every(c=>c.edition===a.editionKey||c.edition===b.editionKey));good.push(x)}
 }assert.ok(good.length);
 const m=rowsOf('위플래쉬').find(w=>w.year===2014),n=rowsOf('인터스텔라').find(w=>w.year===2014);assert.equal(prove(m,n,'deep'),null);
 const unsupported=rows.find(r=>Object.values(r.fields).every(f=>!f.source));for(const md of ['story','mood','idea','visual','deep','discovery'])assert.equal(prove(m,unsupported,md),null);
});
test('VISUAL never accepts bare first-person book prose, but keeps native visual devices eligible',()=>{
 const admissible=vm.runInContext('visibleInBothV130',ctx);
 assert.equal(admissible({mode:'visual',id:'first-person-narration'},'BOOK|1818|a','FILM|1999|b'),false);
 assert.equal(admissible({mode:'visual',id:'illustrated-pages'},'BOOK|1818|a','MANGA|1999|b'),true);
});
