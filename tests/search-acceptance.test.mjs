import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const movie=(id,title,year)=>({id,title,media_type:'movie',release_date:String(year)});
const tv=(id,title,year)=>({...movie(id,title,year),media_type:'tv'});
const book=(id,title,author,publishedDate)=>({id,volumeInfo:{title,authors:[author],publishedDate}});
const wiki=(pageid,title,description)=>({pageid,title,terms:{description:[description]}});
const search=async (query)=>{
  const response=await worker.fetch(new Request('https://test.invalid/api/search?q='+encodeURIComponent(query)),
    {TMDB_READ_TOKEN:'test',GOOGLE_BOOKS_API_KEY:'test'});
  assert.equal(response.status,200);
  return (await response.json()).items;
};
function mock(t,{results=[],items=[],pages=[],entities=[],media=[]}){
  t.mock.method(globalThis,'fetch',async input=>Response.json({
    'api.themoviedb.org':{results},'www.googleapis.com':{items},
    'ko.wikipedia.org':{query:{pages}},'www.wikidata.org':{search:entities},
    'graphql.anilist.co':{data:{Page:{media}}}
  }[new URL(input).hostname]||{}));
}

test('base TV search omits seasons and extras but preserves a distinct show and explicit season lookup',async t=>{
  mock(t,{results:[
    tv(93405,'오징어 게임',2021),tv(204082,'오징어 게임: 더 챌린지',2023),
    movie(1504735,'오징어 게임 이야기',2025),movie(1214667,'오징어 게임: 더 챌린지 메이킹',2023),
    movie(8,'오징어 게임: 시즌 2 벽난로 영상',2024),tv(9,'오징어 게임 시즌 2',2024)
  ],entities:[
    {id:'Q112431753',label:'오징어 게임 2',description:'2024년작 생존 드라마'},
    {id:'Q128239752',label:'오징어 게임 3',description:'2025년작 서바이벌 드라마'}
  ],items:[book('4MDIzgEACAAJ','Squid Game 오징어 게임','mirsad mowar','2021')]});
  const items=await search('오징어 게임');
  assert.deepEqual(items.map(w=>w.id),['tmdb:tv:93405','tmdb:tv:204082']);
  assert.equal(items[0].creator,'황동혁');
  assert.match(items[0].editorialIntro,/놀이터/);
  assert.ok((await search('오징어 게임 시즌 2')).some(w=>w.id==='tmdb:tv:9'));
});

test('unrelated novel is not the Iwaaki comic; its own print query remains independent',async t=>{
  // https://books.google.co.kr/books?id=EuOeDQAAQBAJ and ?id=Lh-ZzQEACAAJ
  mock(t,{items:[
    book('EuOeDQAAQBAJ','기생수 16 (완결)','김지선','2016'),
    book('yaIIDgAAQBAJ','기생수 16(완결)','김지선','2016'),
    book('66EIDgAAQBAJ','기생수 12','김지선','2016'),
    book('6uGeDQAAQBAJ','기생수 9','김지선','2016'),
    book('Lh-ZzQEACAAJ','기생수 5(애장판)','Hitoshi Iwaaki','2019')
  ]});
  const items=await search('기생수');
  assert.deepEqual(items.map(w=>[w.mediaType,w.year]),[['MANGA',1988],['ANIME',2014]]);
  const books=await search('기생수 책');
  assert.deepEqual(books.map(w=>[w.mediaType,w.creator,w.editionCount]),[['BOOK','김지선',4]]);
  assert.equal(books[0].editorialIntro,undefined);
});

test('anime aliases do not displace a dated original, a second adaptation or a separate film',async t=>{
  const title='강철의 연금술사';
  mock(t,{results:[
    {...movie(14003,title+': 샴발라를 정복하는 자',2005),original_language:'ja',genre_ids:[16]},
    {...tv(31911,title+' BROTHERHOOD',2009),original_language:'ja',genre_ids:[16]}
  ],pages:[wiki(3218900,title+' - 샴발라를 정복한 자','2005년 애니메이션 영화')],
    media:[{id:7,title:{userPreferred:title}}],items:[book('Vnyh0QEACAAJ',title,'Hiromu Arakawa','2005')]});
  const rows=await search(title);
  assert.deepEqual(rows.map(w=>[w.mediaType,Number(w.year)]).sort(),
    [['MANGA',2001],['ANIME',2003],['ANIME',2005],['ANIME',2009],['FILM',2017]].sort());
});

test('the verified Korean first manga volume does not become a separate book',async t=>{
  const title='강철의 연금술사';
  // Google Books 3iU3nQAACAAJ is Haksan’s 2004 Korean comic Vol. 1, ISBN 9788952953742.
  // https://books.google.co.kr/books?id=3iU3nQAACAAJ
  // https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=487554
  // A different 2004 light novel can have the same title and original author credit.
  // https://www.yes24.com/product/goods/1404752
  mock(t,{items:[
    book('3iU3nQAACAAJ',title+' 1','Hiromu Arakawa','2004-04-25'),
    book('novel-9788968313783',title+' 1','Hiromu Arakawa','2004-08-01')
  ]});
  const manga=(await search(title)).filter(w=>w.mediaType==='MANGA');
  assert.deepEqual(manga.map(w=>[w.title,w.year]),[[title,2001]]);
  assert.deepEqual((await search(title+' 책')).map(w=>w.id),['googlebooks:novel-9788968313783']);
  const volume=await search(title+' 1');
  assert.ok(volume.some(w=>w.id==='googlebooks:3iU3nQAACAAJ'&&w.mediaType==='MANGA'));
  assert.ok(volume.some(w=>w.id==='googlebooks:novel-9788968313783'&&w.mediaType==='BOOK'));
});

test('screen aliases and malformed titles disappear without swallowing real adaptations',async t=>{
  const a='아마데우스',s='센과 치히로의 행방불명';
  mock(t,{results:[movie(279,a,1984),tv(246864,a,2025),movie(1001196,s+' : 라이브 온 스테이지',2023)],
    pages:[wiki(65521,a+' (영화)','1984년 영화'),wiki(3,s+' (영화)','2001년 애니메이션 영화')],
    items:[book('broken',a+' \uFFFD','unknown','2020')]});
  assert.deepEqual((await search(a)).map(w=>w.id),['tmdb:movie:279','tmdb:tv:246864']);
  assert.deepEqual((await search(s)).map(w=>[w.mediaType,Number(w.year)]),[['ANIME',2001],['FILM',2023]]);
});
