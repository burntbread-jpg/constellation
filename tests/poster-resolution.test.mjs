import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const report = JSON.parse(await read('quality/reports/poster-resolution.json'));
const refs = JSON.parse(await read('dist/client/work-reference.json'));
const wire = await read('dist/client/detail-posters.json');
const mapping = JSON.parse(wire);
const meets = ([w,h]) => w >= 400 && h >= 600;

test('every production catalog row has a matching poster decision, including absent artwork and aliases', async () => {
  assert.deepEqual(report.minimum, [400,600]);
  assert.equal(report.records.length, refs.length);
  const expected = {}, counts = {}, hashes = new Map();
  for (const [index, work] of refs.entries()) {
    const row = report.records[index];
    assert.deepEqual([row.index,row.title,row.type,row.year,row.source],
      [index,work.title,work.mediaType,work.year,work.posterUrl],work.title);
    counts[row.status] = (counts[row.status] || 0) + 1;
    if (!row.source) {
      assert.equal(row.status,'missing');
      assert.ok(!row.detail);
      continue;
    }
    assert.ok(row.size.every(n=>Number.isInteger(n)&&n>0));
    assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert.ok(row.screen.length===2 && row.screen.every(n=>n>0));
    if (hashes.has(row.source)) assert.equal(hashes.get(row.source),row.sha256);
    hashes.set(row.source,row.sha256);
    const detail = row.detail;
    if (!detail) {
      assert.equal(row.status,meets(row.size)&&!row.reason?'retained':'held');
      if(row.status==='held')assert.ok(row.reason);
      assert.equal(mapping[row.source],undefined);
      continue;
    }
    assert.equal(row.status,meets(detail.size)?'upgraded':'partial');
    assert.equal(meets(row.size),false);
    assert.ok(detail.size.every((n,i)=>Number.isInteger(n)&&n>row.size[i]));
    assert.ok(detail.bytes>0 && detail.bytes<=3_000_000);
    assert.match(detail.sha256,/^[a-f0-9]{64}$/);
    assert.notEqual(detail.sha256,row.sha256);
    if(detail.match==='representative-edition'){
      assert.ok(!work.id && ['BOOK','MANGA'].includes(work.mediaType),work.title);
      assert.match(detail.evidence,/^https:\/\/www\.yes24\.com\/product\/goods\/\d+$/);
    }else if(detail.match==='tmdb-identity'){
      assert.equal(detail.evidence,'https://www.themoviedb.org/'+work.id.split(':').slice(1).join('/'));
    }else{
      const [difference,correlation,before,after] = detail.comparison;
      assert.ok(correlation>=.9 && difference<=25 || row.visualReview && correlation>=.73 && difference<50,work.title);
      assert.ok(after>=before*1.1,work.title);
    }
    assert.equal(mapping[row.source],detail.url);
    expected[row.source]=detail.url;
  }
  assert.deepEqual(counts,report.counts);
  assert.deepEqual(mapping,expected);
  assert.equal(new Set(Object.values(mapping)).size,Object.keys(mapping).length);
  assert.equal(await read('dist/detail-posters.json'),wire);
  assert.ok(gzipSync(wire).length < 5_000);
  assert.equal(mapping[refs[12].posterUrl],mapping[refs[269].posterUrl]);
  assert.equal(refs[1].title,'유년기의 끝');
  assert.deepEqual(report.records[1].detail.size,[800,1191]);
  assert.equal(report.records[1].detail.isbn,'9788952777645');
});

test('only exact verified volume, cover, app and ISBN links are served, never guessed title variants',()=>{
  const providers = new Set(['play.google.com','books.google.com','covers.openlibrary.org',
    'image.aladin.co.kr','image.yes24.com','image.tmdb.org','contents.kyobobook.co.kr','minumsa.minumsa.com','d28hgpri8am2if.cloudfront.net',
    'shogakukan-comic.jp','m.media-amazon.com','media.springernature.com','cdn.cloudflare.steamstatic.com']);
  for (const {detail,source,title} of report.records) {
    if(!detail)continue;
    const base = new URL(source), image = new URL(detail.url);
    assert.ok(providers.has(image.hostname),title);
    assert.equal(image.protocol,'https:');
    assert.equal(image.username+image.password+image.port+image.hash,'');
    assert.doesNotMatch(image.href,/token=|signature=|expires=|api_key=|fit-in\//i);
    switch(detail.match){
      case 'representative-edition':
        assert.equal(image.href,'https://image.yes24.com/goods/'+detail.evidence.split('/').at(-1)+'/XL');
        break;
      case 'tmdb-identity':
        assert.match(image.href,/^https:\/\/image\.tmdb\.org\/t\/p\/w780\/[A-Za-z0-9]+\.jpg$/);
        break;
      case 'google-volume':
        assert.equal(image.searchParams.get('id')||image.pathname.split('/').at(-1),base.searchParams.get('id'));
        break;
      case 'openlibrary-cover':
        assert.equal(image.href,base.href.replace(/-[LM]\.jpg$/,'.jpg'));
        break;
      case 'openlibrary-isbn10':
        assert.match(detail.isbn,/^\d{9}[\dX]$/);
        assert.equal([...detail.isbn].reduce((s,n,i)=>s+(n==='X'?10:Number(n))*(10-i),0)%11,0);
        assert.equal(base.hostname,'covers.openlibrary.org');
        assert.equal(detail.evidence,source.replace(/-[LM]\.jpg$/,'.json'));
        assert.equal(image.href,'https://m.media-amazon.com/images/P/'+detail.isbn+'.01.L.jpg');
        break;
      case 'isbn':
        assert.match(detail.isbn,/^97[89]\d{10}$/);
        assert.match(detail.evidence,/^https:\/\//);
        assert.equal([...detail.isbn].reduce((s,n,i)=>s+Number(n)*(1+2*(i%2)),0)%10,0);
        break;
      case 'steam-app':
        assert.equal(image.href,base.href.replace('600x900','600x900_2x'));
        break;
      case 'publisher-volume':
        assert.equal(image.hostname,'shogakukan-comic.jp');
        assert.equal(new URL(detail.evidence).hostname,image.hostname);
        break;
      default:assert.fail('Unverified image for '+title);
    }
  }
});
