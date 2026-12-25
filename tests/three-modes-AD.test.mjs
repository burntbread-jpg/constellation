import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';
import {catalogCases,tuple} from '../scripts/edition-evidence-ledger.mjs';
import worker from '../dist/server/index.js';
const q='quality/three-modes-AD/',read=f=>JSON.parse(fs.readFileSync(q+f)),sha=f=>createHash('sha256').update(fs.readFileSync(q+f)).digest('hex');
const compiled=fs.readFileSync('dist/server/index.js','utf8').split('\n'),edges=JSON.parse(compiled.find(x=>x.startsWith('const FIRST_CHECKED_AC=')).slice('const FIRST_CHECKED_AC='.length,-1));
const ad=edges.filter(e=>e.receipt.startsWith('AD-independent:')),newModes=['story','mood','deep'];
test('AD all 150 research entries and all five immutable independent assessments are accounted, separate 60 untouched',()=>{
 const hold=read('holdout-plan.json'),ids=new Set(hold.plan.map(x=>x.seedIndex));assert.equal(ids.size,60);assert.equal(hold.baselineCommit,'93568cda07cd1420fe210677db97833bc056e068');
 const done=new Set(),approved=new Set();for(const c of 'ABCDE'){
  const lock=read('admission-'+c+'.json'),cohort=read('cohort-'+c+'.json'),panel=read('panel-'+c+'.json'),grades=read('ratings-'+c+'.json'),gaps=read('gaps-'+c+'.json');
  for(const [f,h] of Object.entries(lock.files))assert.equal(sha(f),h);
  assert.equal(cohort.length,30);assert.equal(panel.length+gaps.length,30);assert.equal(panel.length,grades.length);
  for(const row of cohort){assert.ok(!ids.has(row.seedIndex)&&!done.has(row.seedIndex));done.add(row.seedIndex);assert.ok(newModes.includes(row.mode));}
  for(const [i,r] of grades.entries())if(r.grade==='strict'||r.grade==='pass'){assert.equal(r.id,panel[i].id);approved.add(r.id)}
 }
 assert.equal(done.size,150);assert.ok(ad.length>0);
 for(const e of ad){assert.ok(approved.has(e.id));assert.ok(newModes.includes(e.mode));assert.ok(e.citations.every(x=>x.anchor&&x.source.startsWith('https://')));assert.equal(new Set(e.citations.map(x=>x.edition)).size,2);if(e.mode==='deep')assert.notEqual(e.source.split('|')[0],e.target.split('|')[0]);}
});
test('AD actual search and recommendation returns independently validated comparison in each changed mode, with bilateral sources',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original});globalThis.fetch=async()=>Response.json({}, {status:503});let n=0;
 const call=async(path,body)=>{const r=await worker.fetch(new Request('https://test.example'+path,{headers:{'cf-connecting-ip':'ad-actual-'+n++,'content-type':'application/json','x-taste-check':'1'},...(body?{method:'POST',body:JSON.stringify(body)}:{})}),{});assert.equal(r.status,200);return r.json()};
 const cases=await catalogCases(JSON.parse(fs.readFileSync('dist/client/work-reference.json')));
 for(const m of newModes){let hit=null;for(const e of ad.filter(x=>x.mode===m)){
  const ref=cases.find(x=>tuple(x)===e.source),query=await call('/api/search?q='+encodeURIComponent(ref.title)),matching=query.items.filter(x=>tuple(x)===e.source&&x.creator===e.sourceCreator);if(matching.length!==1)continue;
  const result=await call('/api/recommendations',{work:matching[0],mode:m,scope:'featured'});hit=result.items.find(x=>x.reasonEvidence?.id===e.id&&x.reasonEvidence?.status==='source-checked');
  if(!hit)continue;assert.equal(tuple(hit),e.target);assert.ok(e.targetIds.includes(hit.id));assert.equal(hit.reason,e.reason);assert.equal(new Set(hit.reasonEvidence.citations.map(c=>c.edition)).size,2);assert.equal(hit.reasonEvidence.mode,m);break;
 }
 assert.ok(hit,'no actual checked pair for '+m);}
});
