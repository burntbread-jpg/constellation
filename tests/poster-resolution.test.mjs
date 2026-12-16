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
    const [difference,correlation,before,after] = detail.comparison;
    if (detail.match==='openlibrary-edition-scan') {
      assert.match(row.visualReview,/same ISBN/i);
    } else {
      assert.ok(correlation>=.9 && difference<=25 || row.visualReview && correlation>=.73 && difference<50,work.title);
    }
    assert.ok(after>=before*1.1,work.title);
    assert.equal(mapping[row.source],detail.url);
    expected[row.source]=detail.url;
  }
  assert.deepEqual(counts,report.counts);
  assert.deepEqual(mapping,expected);
  assert.equal(new Set(Object.values(mapping)).size,Object.keys(mapping).length);
  assert.equal(await read('dist/detail-posters.json'),wire);
  assert.ok(gzipSync(wire).length < 4_000);
  assert.equal(mapping[refs[12].posterUrl],mapping[refs[269].posterUrl]);
  assert.equal(refs[1].title,'유년기의 끝');
  assert.deepEqual(report.records[1].detail.size,[800,1191]);
  assert.equal(report.records[1].detail.isbn,'9788952777645');
});

test('only exact verified volume, cover, app and ISBN links are served, never guessed title variants',()=>{
  const providers = new Set(['play.google.com','books.google.com','covers.openlibrary.org',
    'image.aladin.co.kr','contents.kyobobook.co.kr','d28hgpri8am2if.cloudfront.net',
    'shogakukan-comic.jp','media.springernature.com','cdn.cloudflare.steamstatic.com']);
  const editionScans = {
    27: ['9780345350473','207515','6475177','OL9387971M','OL24201837M'],
    397: ['9780525947653','362209','15244993','OL3686161M','OL62423561M'],
    505: ['9780312406912','181493','11733523','OL9492220M','OL18524728M']
  };
  for (const {detail,source,title,index} of report.records) {
    if(!detail)continue;
    const base = new URL(source), image = new URL(detail.url);
    assert.ok(providers.has(image.hostname),title);
    assert.equal(image.protocol,'https:');
    assert.equal(image.username+image.password+image.port+image.hash,'');
    assert.doesNotMatch(image.href,/token=|signature=|expires=|api_key=|fit-in\//i);
    switch(detail.match){
      case 'google-volume':
        assert.equal(image.searchParams.get('id')||image.pathname.split('/').at(-1),base.searchParams.get('id'));
        break;
      case 'openlibrary-cover':
        assert.equal(image.href,base.href.replace(/-[LM]\.jpg$/,'.jpg'));
        break;
      case 'openlibrary-edition-scan': {
        const [isbn,from,to,prior,alternate] = editionScans[index];
        assert.equal(detail.isbn,isbn);
        assert.equal(base.origin,'https://covers.openlibrary.org');
        assert.match(base.pathname,new RegExp('^/b/id/'+from+'-[ML][.]jpg$'));
        assert.equal(image.href,'https://covers.openlibrary.org/b/id/'+to+'.jpg');
        assert.equal(detail.baselineEdition,'https://openlibrary.org/books/'+prior);
        assert.equal(detail.evidence,'https://openlibrary.org/books/'+alternate);
        assert.equal(detail.displayPolicy,'https://openlibrary.org/dev/docs/api/covers');
        break;
      }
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

test('1984 retains its original novel identity without carrying the French graphic adaptation artwork',()=>{
  const index=refs.findIndex(w=>w.canonicalKey==='book:1984:1949');
  const work=refs[index],row=report.records[index];
  assert.deepEqual([work.title,work.mediaType,work.year,work.creator],['1984','BOOK',1949,'조지 오웰']);
  assert.equal(row.baselineReplacement.isbn,'9782246825760');
  assert.ok(!refs.some(item=>item.posterUrl===row.baselineReplacement.url));
  assert.ok(!Object.hasOwn(mapping,row.baselineReplacement.url));
  assert.equal(row.detail.isbn,'9780141036144');
  assert.equal(row.detail.displayPolicy,'https://openlibrary.org/dev/docs/api/covers');
  assert.ok(!refs.some(item=>item.posterUrl?.includes('077_1984')));
  assert.match(work.posterUrl,/15255303-M\.jpg$/);
  assert.match(mapping[work.posterUrl],/15255303\.jpg$/);
  assert.deepEqual(row.detail.size,[1515,2518]);
});

test('publisher cover reuse restrictions leave the existing catalog-provider thumbnail in place',()=>{
  const index=refs.findIndex(w=>w.canonicalKey==='book:백년의고독:1967');
  const row=report.records[index];
  assert.equal(row.reason,'display-policy');
  assert.equal(row.policyReview.evidence,'https://minumsa.com/about/rights/');
  assert.equal(mapping[row.source],undefined);
  assert.ok(!Object.values(mapping).some(url=>new URL(url).hostname==='minumsa.minumsa.com'));
});
