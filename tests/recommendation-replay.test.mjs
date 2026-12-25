import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';

const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const shared=await read('../src/work-reference.js');
const {cardTitleKey,referenceKey}=await import('data:text/javascript;base64,'+Buffer.from(shared+'\nexport {cardTitleKey,referenceKey};').toString('base64'));
const refs=JSON.parse(await read('../dist/client/search-catalog.json'));
const key=cardTitleKey(refs);
const tabs=['deep','story','mood','idea','visual','discovery'];
const signature=titles=>titles.map(key).sort().join('|');
const verified=item=>item.reasonEvidence?.status==='source-checked'&&new Set(item.reasonEvidence.citations.map(c=>c.edition)).size===2;
const hasGroundedCandidate=item=>item.sharedTags.length||verified(item);
const byEdition=(title,year)=>{
  const w=refs.find(w=>w.title===title&&w.year===year);
  assert.ok(w,title);
  return {...w,id:w.id||w.providerId||['catalog',w.mediaType.toLowerCase(),referenceKey(w.title),['BOOK','MANGA'].includes(w.mediaType)?'series':w.year].join(':')};
};

function offline(t){
  t.mock.method(globalThis,'fetch',async()=>Response.json({error:'offline'},{status:503}));
}
test('Dune connects desert politics, ecology and heroic power across editions without leaking to namesakes',async t=>{
  offline(t);
  const novel=byEdition('듄',1965);
  for(const [i,work] of [novel,byEdition('듄',2021),byEdition('듄',1984)].entries()){
    for(const mode of ['deep','story','visual','idea']){
      const trio=await readDeck('10.90.0.'+i,work,mode);
      assert.equal(new Set(trio.map(w=>w.reason)).size,3);
      assert.ok(trio.filter(x=>x.mediaType!==work.mediaType).length>=(mode==='deep'?3:2));
      for(const item of trio){
        assert.notEqual(item.title,'위플래쉬');
        // Exact visual/story/idea evidence may justify ONE same-medium lead
        // rather than three forced cross-media hypotheses. DEEP stays cross.
        if(item.mediaType===work.mediaType){assert.notEqual(mode,'deep');assert.ok(verified(item),'same-medium must be an independently checked direct relation');}
        // The previous scene-copy assertions counted uncited draft prose as proof.
        // The public explanation now either has both exact sources or explicitly
        // distinguishes exploratory leads from a checked relation.
        if(verified(item))assert.ok(item.reasonEvidence.citations.every(c=>c.source.startsWith('https://')));
        else assert.ok(['facet-leads','needs-review','editorial-hypothesis'].includes(item.reasonEvidence?.status));
      }
    }
  }
  const other=await readDeck('10.90.0.9',{...novel,year:1999},'deep');
  assert.ok(other.every(w=>!verified(w)));
});
async function readDeck(reader,work,tab,{shown=[],recent=[],exposed=[]}={}){
  const discovery=tab==='discovery';
  const response=await worker.fetch(new Request('https://site.test/api/recommendations',{
    method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':reader,'x-taste-check':'1'},
    body:JSON.stringify({work,mode:discovery?'deep':tab,scope:discovery?'discovery':'featured',shown,recent,exposed})
  }),{});
  assert.equal(response.status,200);
  const {items}=await response.json();
  return items;
}
async function readCards(reader,work,tab,context={}){
  const {recent=[]}=context;
  const items=await readDeck(reader,work,tab,context);
  assert.equal(items.length,3,work.title+' '+tab);
  assert.ok(items.every(w=>!w.exploratory));
  const names=items.map(w=>w.title);
  assert.equal(new Set(names.map(key)).size,3);
  assert.ok(!names.some(n=>[work.title,...recent].map(key).includes(key(n))),work.title+' '+tab);
  assert.ok(items.every(hasGroundedCandidate),work.title+' '+tab);
  return names;
}

test('only unambiguous alternate names merge; normalized canonical names always take priority',()=>{
  const refs=[{title:'alpha',aliases:['Beta','mixed','a one']},{title:'beta',aliases:['mixed','b one']}];
  for(const rows of [refs,[...refs].reverse()]){
    const lookup=cardTitleKey(rows);
    assert.equal(lookup('BETA'),'beta');
    assert.equal(lookup('Mixed'),'mixed');
    assert.equal(lookup('a-one'),'alpha');
  }
  assert.equal(key('雪国'),key('설국'));
  assert.equal(key('Snow Country'),key('설국'));
  assert.equal(key('페르소나'),key('퍼소나'));
  // Explicit editorial card families never replace searchable work/season IDs.
  assert.equal(key('오야스미 푼푼'),key('잘 자, 푼푼'));
  assert.equal(key('Goodnight Punpun'),key('잘 자, 푼푼'));
  assert.equal(key('장송의 프리렌 2기'),key('장송의 프리렌'));
  assert.notEqual(key('듄: 파트 2'),key('듄'));
});

test('the eleven reported searches have distinct default trios and page-local exposure does not leak to another reader',async t=>{
  offline(t);
  const samples=[['지. -지구의 운동에 대하여-',2024],['기생수',2014],['퍼소나',1966],['아마데우스',1984],['기생충',2019],
    ['센과 치히로의 행방불명',2001],['듄',1965],['채식주의자',2007],['진격의 거인',2013],['오징어 게임',2021],['인터스텔라',2014]];
  const exposed=[],decks=new Set();
  for(const [title,year] of samples){
    const names=await readCards('eleven-sources',byEdition(title,year),'deep',{exposed:exposed.slice(-30)});
    decks.add(signature(names));
    exposed.push(...names);
  }
  assert.equal(decks.size,samples.length);
  const keys=exposed.map(key);
  assert.ok(new Set(keys).size>=30);
  for(const k of new Set(keys))assert.ok(keys.filter(x=>x===k).length<=2,k);
  assert.deepEqual(await readCards('new-reader',byEdition(...samples[0]),'deep'),exposed.slice(0,3));
});

test('all illustrated recommendation sources have different six-mode trios, including Persona vs Amadeus',async t=>{
  offline(t);
  const byName=new Map();
  for(const [i,ref] of refs.entries()){
    const shown=[],decks=[];
    const work=byEdition(ref.title,ref.year);
    for(const tab of tabs){
      const names=await readCards('catalog-replay-'+i,work,tab,{shown});
      decks.push(signature(names));
      shown.push(...names);
    }
    assert.equal(new Set(decks).size,tabs.length,ref.title);
    if((ref.title==='퍼소나'&&ref.year===1966)||(ref.title==='아마데우스'&&ref.year===1984)){
      assert.ok(new Set(shown.map(key)).size>=13,ref.title);
      byName.set(ref.title,decks);
    }
  }
  assert.equal(byName.size,2);
  for(const i of tabs.keys())assert.notEqual(byName.get('퍼소나')[i],byName.get('아마데우스')[i]);
});

test('visited localized names are excluded in every mode without banning deliberate searches',async t=>{
  offline(t);
  const current=byEdition('이터널 선샤인',2004);
  for(const tab of tabs)
    await readCards('historical-route',current,tab,{recent:['Persona','Snow Country']});
  const persona=byEdition('퍼소나',1966);
  const before=await readCards('new-search',persona,'deep');
  const engaged=await readCards('new-search',persona,'deep',{recent:before});
  assert.ok(!engaged.some(title=>before.includes(title)));
  assert.deepEqual(await readCards('new-search',persona,'deep'),before);
});

test('after ten visits every reviewed connection is still explainable, not a forced third card',async t=>{
  offline(t);
  let trios=0;
  for(const [i,ref] of refs.entries()){
    const work=byEdition(ref.title,ref.year),cold=[],shown=[];
    for(const tab of tabs){
      const deck=await readDeck('trail-cold-'+i,work,tab,{shown:cold});
      assert.ok(deck.every(item=>item.similarity>=.32||verified(item)),work.title+' '+tab);
      cold.push(...deck.map(item=>item.title));
    }
    const recent=[...new Set(cold)].slice(-10);
    const forbidden=new Set([work.title,...recent].map(key));
    for(const tab of tabs){
      const items=await readDeck('trail-replay-'+i,work,tab,{shown,recent});
      assert.ok(items.length>=1&&items.length<=3,work.title+' '+tab);
      if(items.length===3)trios++;
      const titles=items.map(item=>item.title);
      assert.equal(new Set(titles.map(key)).size,items.length);
      assert.ok(titles.every(name=>!forbidden.has(key(name))),work.title+' '+tab);
      assert.ok(items.every(item=>hasGroundedCandidate(item)&&!item.exploratory),work.title+' '+tab);
      shown.push(...titles);
    }
  }
  assert.ok(trios>=refs.length*tabs.length*.99,'retain three choices when enough evidence remains');
});

test('the art of loving is not a technology query in any connection mode',async t=>{
  offline(t);
  const work=byEdition('사랑의 기술',1956),shown=[];
  for(const tab of tabs){
    const cards=await readDeck('contextual-terms',work,tab,{shown});
    assert.equal(cards.length,3);
    assert.ok(cards.every(item=>item.sharedTags.includes('사랑과 친밀감')&&!item.sharedTags.includes('기술과 미래')),tab);
    shown.push(...cards.map(w=>w.title));
  }
});
