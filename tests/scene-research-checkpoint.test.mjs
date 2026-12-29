import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const registry=JSON.parse(readFileSync(new URL('../quality/scene-research/source-observations-20261229.json',import.meta.url),'utf8'));
test('scene observations are traceable source-only inputs, not approved recommendation edges',()=>{
  assert.equal(registry.schema,'constellation-scene-research/1');
  assert.equal(registry.records.length,43);
  assert.equal(registry.records.filter(x=>x.status==='RESEARCH_READY_NOT_RANKING').length,23);
  assert.equal(registry.records.filter(x=>x.status==='EDITION_REGISTRATION_HOLD').length,18);
  assert.equal(registry.records.filter(x=>x.status==='ARC_IDENTITY_HOLD').length,2);
  assert.equal(new Set(registry.records.map(x=>x.recordId)).size,43);
  for(const x of registry.records){
    assert.ok(x.title && x.locator && x.fact && x.interpretationHypothesis);
    assert.ok(x.sources.length && x.sources.every(u=>new URL(u).protocol==='https:'));
    assert.equal(x.pairVerified,false);
    assert.equal(Number.isInteger(x.catalogId),x.status==='RESEARCH_READY_NOT_RANKING');
    assert.equal(Boolean(x.visualTechnique),x.visualStatus==='SOURCE_SUPPORTED');
    assert.ok(!('ownerSpecific' in x || 'workKey' in x || 'rank' in x));
  }
  assert.equal(registry.records.filter(x=>x.visualStatus==='SOURCE_SUPPORTED').length,21);
});
