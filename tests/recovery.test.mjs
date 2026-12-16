import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {exportBackup,verifyBackup} from '../scripts/export-supabase-backup.mjs';

const fixture={
  profiles:[{id:'reader-1'},{id:'reader-2'}],
  works:[{id:'a',title:'모의 작품'},{id:'b',title:'두 번째'},{id:'c',title:'세 번째'}],
  archive_items:[{user_id:'reader-1',work_id:'a',work_json:{title:'모의 작품'},rating:4}],
  taste_tags:[{user_id:'reader-1',work_id:'a',tag:'기억'}],
  connections:[{user_id:'reader-1',from_work_id:'a',to_work_id:'b',connection_type:'story'}],
  recommendation_metrics_daily:[{metric_date:'2026-01-01',traffic:'check',connection_mode:'story',
    source_media_type:'FILM',target_media_type:'BOOK',event_type:'open',event_count:1}]
};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function isolated(t,change=()=>{}){
  const dir=await mkdtemp(join(tmpdir(),'constellation-test-'));
  const previous=globalThis.fetch;
  t.after(async()=>{globalThis.fetch=previous;await rm(dir,{recursive:true,force:true})});
  globalThis.fetch=async(url,{headers})=>{
    assert.equal(url.hostname,'fixture.invalid');
    assert.equal(headers.prefer,'count=exact');
    assert.match(url.searchParams.get('order'),/\.asc$/);
    const table=url.pathname.split('/').at(-1),rows=fixture[table]||[];
    const start=Number(headers.range.split('-')[0]);
    // A server-side page cap smaller than the requested range is legal.
    const page=structuredClone(rows.slice(start,start+1));
    let range=rows.length?start+'-'+start+'/'+rows.length:'*/0';
    range=change(table,start,page,range)??range;
    return Response.json(page,{headers:{'content-range':range}});
  };
  return {dir,run:()=>exportBackup('https://fixture.invalid','synthetic-key',dir)};
}

test('logical export follows capped pages and validates file and per-table SHA-256 offline',async t=>{
  const {run}=await isolated(t);
  const {archivePath,manifestPath,archiveHash}=await run();
  const bytes=await readFile(archivePath);
  assert.equal(hash(bytes),archiveHash);
  const restored=await verifyBackup(archivePath);
  assert.equal(Object.keys(restored.tables).length,15);
  for(const [table,rows] of Object.entries(fixture))assert.deepEqual(restored.data[table],rows);
  restored.data.archive_items[0].rating=1;
  const changed=gzipSync(JSON.stringify(restored));
  await writeFile(archivePath,changed);
  await assert.rejects(verifyBackup(archivePath),/Archive SHA-256/);
  await writeFile(manifestPath,hash(changed)+'  '+basename(archivePath)+'\n');
  await assert.rejects(verifyBackup(archivePath),/archive_items failed integrity check/);
});

for(const error of ['missing exact page range','incomplete or overlapping page','row count changed','duplicate primary key']){
  test('export stops without publishing a partial backup: '+error,async t=>{
    const {dir,run}=await isolated(t,(table,start,page)=>{
      if(table!=='works'||start!==1)return;
      if(error.startsWith('missing'))return '1-1/*';
      if(error.startsWith('incomplete'))return '2-2/3';
      if(error.startsWith('row'))return '1-1/4';
      page[0].id='a';
    });
    await assert.rejects(run(),new RegExp(error));
    assert.deepEqual(await readdir(dir),[]);
  });
}
