import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import engine from '../dist/server/index.js';
const live=JSON.parse(await fs.readFile(new URL('../quality/p31/live-provider-fixtures.json',import.meta.url),'utf8'));
test('P31 live pgvector variation permits only eligible verified lower cards',async()=>{
 const old=globalThis.fetch;let serial=0;
 try{
  for(const q of live){
   let mocked=0;
   const rows=q.deck.map(z=>({id:z.id,external_id:z.externalId,title:z.title,original_title:z.originalTitle,creator:z.creator,release_year:z.year,media_type:z.mediaType,poster_url:z.posterUrl,description:z.description,tags:z.tags,edition_verified:z.editionVerified,editorial_intro:z.editorialIntro,source:z.source,canonical_key:z.canonicalKey,catalog_status:z.catalogStatus,similarity:.8}));
   globalThis.fetch=async(input,init)=>{const url=new URL(typeof input==='string'?input:input.url);if(url.hostname==='fixture-db.test'){if(url.pathname.endsWith('/rpc/match_work_catalog')){mocked++;return Response.json(rows)}if(url.pathname.includes('rate_limit'))return Response.json({allowed:true,remaining:100,reset_at:new Date(Date.now()+60000).toISOString()});return Response.json([])}return Response.json({},{status:503})};
   const env={SUPABASE_URL:'https://fixture-db.test',SUPABASE_SERVICE_ROLE_KEY:'fixture-not-live',SUPABASE_PUBLISHABLE_KEY:'fixture-not-live'};
   const r=await engine.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'p31-live-variation-'+serial++},body:JSON.stringify({work:q.source,mode:q.mode,scope:'featured'})}),env);
   assert.equal(r.status,200);const cards=(await r.json()).items;assert(mocked);assert.equal(cards.length,3);assert.equal(cards[0].id,q.deck[0].id);assert(cards.some(z=>z.reasonEvidence?.receipt?.startsWith('OWNER-p31:')&&z.reasonEvidence?.status==='source-checked'));
   for(const k of q.deck.filter(z=>z.reasonEvidence?.status==='source-checked'))assert(cards.some(z=>z.id===k.id&&z.reason===k.reason));
  }
 }finally{globalThis.fetch=old}
});
