import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import engine from '../dist/server/index.js';
const read = async name => JSON.parse(await fs.readFile(new URL('../quality/p31/'+name,import.meta.url),'utf8'));
const data=await read('direct-results.json'), works=await read('fixture-works.json'), games=await read('owner-p31-game-catalog.json');
let serial=0;
async function req(path,body){
 const r=await engine.fetch(new Request('https://fixture.test/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','cf-connecting-ip':'p31-tests-'+serial++},...(body?{body:JSON.stringify(body)}:{})}),{});
 assert.equal(r.status,200);return r.json();
}
test('P31 exact source/mode first deck retains 131 previous strict cards and admits 29 verified lower cards',async()=>{
 const old=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:503});
 try {
  let upgraded=0,retained=0;for(let i=0;i<data.rows.length;i+=3){const rows=data.rows.slice(i,i+3),r=rows[0],w=works.find(x=>x.id===r.source);assert.ok(w);
    const payload={work:w,mode:r.mode==='discovery'?'deep':r.mode,scope:r.mode==='discovery'?'discovery':'featured'};
    const deck=(await req('recommendations',payload)).items;
    assert.equal(deck.length,3);assert.equal(new Set(deck.map(x=>x.id)).size,3);
    rows.forEach((q,j)=>{const z=deck[j];assert.equal(z.id,q.after.id);assert.equal(z.reason,q.after.reason);assert.equal(z.reasonEvidence?.receipt??null,q.after.receipt??null);if(q.previousStrict){retained++;assert.equal(z.id,q.before.id);assert.equal(z.reason,q.before.reason)}else if(q.strict){upgraded++;assert.equal(z.reasonEvidence?.status,'source-checked')}});
  }
  assert.equal(retained,131);assert.equal(upgraded,29);
  for(const game of games){const d=(await req('search?q='+encodeURIComponent(game.title))).items.find(x=>x.id===game.id);assert.ok(d);assert.equal(d.mediaType,'GAME');assert.equal(d.year,game.year);assert.equal(d.creator,game.creator);}
 }finally{globalThis.fetch=old;}
});
