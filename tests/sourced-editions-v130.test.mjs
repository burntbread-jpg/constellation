import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
import {catalogCases,assembleEvidence,inventory,kinds} from '../scripts/edition-evidence-ledger.mjs';
const refs=JSON.parse(await readFile('dist/client/work-reference.json')),cases=await catalogCases(refs),evidence=await assembleEvidence(cases);
test('source-facet inventory keeps every starting slot, duplicate editions, missing and non-applicable evidence',async()=>{
 const inv=await inventory(cases,evidence);
 assert.equal(inv.rows.length,556);assert.equal(inv.distinctIds,556);
 const polymath=inv.rows.filter(x=>x.title==='구조의 변신을 추구하는 폴리매스');assert.equal(polymath.length,2);assert.notEqual(polymath[0].id,polymath[1].id);
 for(const x of inv.rows){assert.deepEqual(Object.keys(x.fields),kinds);for(const f of Object.values(x.fields))if(f.source)assert.ok(f.source.url&&f.source.anchor&&f.source.label)}
 assert.equal(inv.rows.find(x=>x.title==='고독한 군중').fields.story.status,'not-applicable');
});
test('read-only preview emits exact independent pair citations; stable recommendations do not silently change',async()=>{
 const w=refs.find(x=>x.title==='애프터썬');const work={...w,id:w.id||w.providerId||'local:'+w.title};
 const ask=async preview=>(await worker.fetch(new Request('https://example.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1'},body:JSON.stringify({work,mode:'story',...(preview?{modePreview:'v130'}:{})})}),{})).json();
 const r=await ask(true),old=await ask(false);
 assert.ok(r.items.some(x=>x.modeEvidence?.tier==='sourced-facets'));
 for(const x of r.items.filter(x=>x.modeEvidence?.tier==='sourced-facets')){assert.equal(x.persisted,false);assert.equal(x.modeEvidence.citations.length,2);assert.equal(x.modeEvidence.citations[0].edition,'FILM|2022|애프터썬');assert.ok(x.modeEvidence.citations.every(s=>s.source.startsWith('https://')));}
 assert.ok(old.items.every(x=>!x.modeEvidence));
});

test('independently flagged editions cannot leak draft metadata in either direction, even in discovery', async()=>{
 const v=refs.filter(w=>new Set(['어스탐 경의 임사전언','아키라','인터스텔라','잘 자, 푼푼','오야스미 푼푼','로드']).has(w.title)&&!['ANIME','TV'].includes(w.mediaType));
 for(const source of v)for(const tab of ['story','mood','idea','visual','deep','discovery']){
  const work={...source,id:source.id||source.providerId||'catalog:'+source.canonicalKey};
  const r=await worker.fetch(new Request('https://example.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'qa-'+encodeURIComponent(source.title)+'-'+tab},body:JSON.stringify({modePreview:'v130',work,mode:tab==='discovery'?'deep':tab,scope:tab==='discovery'?'discovery':'featured'})}),{});
  assert.equal(r.status,200,source.title+' '+tab);const {items}=await r.json();assert.ok(items.every(x=>x.modeEvidence?.tier==='sourced-facets'));
 }
});
