import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import worker from '../dist/server/index.js';import {homeFirstLedgerV} from '../scripts/home-first-ledger-v.mjs';
const path='quality/home-first-V/',baseline=JSON.parse(fs.readFileSync(path+'baseline-sequential.json')),candidate=JSON.parse(fs.readFileSync(path+'candidate-sequential.json')),refs=JSON.parse(fs.readFileSync('dist/work-reference.json'));
const rows=await homeFirstLedgerV(refs,[]),key=w=>[w.mediaType,w.year,w.title].join('|');let call=0;
const ask=async body=>{const r=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'home-v-test-'+call++,'x-taste-check':'1'},body:JSON.stringify(body)}),{});assert.equal(r.status,200);return r.json();};
const cold=b=>({...b,shown:[],previousReasons:[],exposed:[],recent:[]});
const leadFor=x=>rows.find(r=>r.seed===x.seed&&r.mode===x.mode);
const title=e=>e.split('|').slice(2).join('|');
test('V exact first-view ledger admits independently strict pairs, retains the 18-slot denominator and keeps the nonpass unverified',async()=>{
 const old=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});try{
  assert.equal(baseline.length,18);assert.equal(rows.length,17);assert.equal(candidate.length,18);
  for(const x of candidate){const r=await ask(x.request),p=leadFor(x);assert.deepEqual(r.items,x.response.items);if(p){assert.equal(key(r.items[0]),p.target,x.seed+' '+x.mode);assert.equal(r.items[0].reasonEvidence.status,'source-checked');assert.deepEqual(new Set(r.items[0].reasonEvidence.citations.map(c=>c.edition)),new Set([p.source,p.target]));assert.equal(new Set(r.items.map(w=>w.title)).size,r.items.length);if(x.mode==='visual')assert.notEqual(r.items[0].mediaType,'BOOK');}else assert.notEqual(r.items[0]?.reasonEvidence.status,'source-checked');}
 }finally{globalThis.fetch=old;}
});
test('V pilot respects saved titles, prior visits, guest-hidden candidates, preview and exact source identity',async()=>{
 const old=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});try{
  for(const x of candidate){const p=leadFor(x);if(!p)continue;const b=cold(x.request),t=title(p.target),first=(await ask(b)).items[0];assert.equal(key(first),p.target);for(const [kind,ext] of [['hidden',{trialHidden:[t]}],['visited',{recent:[t]}],['saved',{trialWorks:[first]}]]){const r=await ask({...b,...ext});assert(!r.items.some(w=>key(w)===p.target),kind+' '+p.target);assert(!r.items.some(w=>w.title===t),kind+' '+p.target);}
   const seen=await ask({...b,exposed:[t],previousReasons:[[t,first.reasonToken]]});assert.notEqual(seen.items[0]?.reasonEvidence?.id,p.id,'do not force seen lead');
   const preview=await ask({...b,modePreview:'v130'});assert(preview.items.every(w=>!String(w.reasonEvidence?.receipt||'').startsWith('V-independent:')));
   const mismatch=await ask({...b,work:{...b.work,year:2000}});assert(mismatch.items.every(w=>!String(w.reasonEvidence?.receipt||'').startsWith('V-independent:')));
  }
 }finally{globalThis.fetch=old;}
});
