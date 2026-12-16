// Optional, isolated drill. Run from the repository root per quality/DISASTER_RECOVERY.md.
// Never accepts a DB URL, a credential or an existing backup. Both databases are disposable.
import {PGlite} from '@electric-sql/pglite';
import {vector as vectorExtension} from '@electric-sql/pglite-pgvector';
import {exportBackup,verifyBackup} from './export-supabase-backup.mjs';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const schema=(await readFile('supabase/schema.sql','utf8'))
  .replace('create extension if not exists pg_cron;','-- Scheduled retention disabled in the isolated drill.');
async function open(){
  const db=new PGlite('memory://',{extensions:{vector:vectorExtension}});
  await db.waitReady;
  try{
    await db.exec('create schema extensions; create role anon; create role authenticated; create role service_role; set search_path=public,extensions;');
    await db.exec(schema);
    return db;
  }catch(error){await db.close();throw error}
}

const start=performance.now();
const dir=await mkdtemp(join(tmpdir(),'isolated-synthetic-archive-'));
const uid='aaaaaaaa-1111-4111-8111-111111111111';
const vector=JSON.stringify([1,...Array(24).fill(0)]);
const result={isolation:'PGlite + vector, memory only; pg_cron disabled'};
const originalFetch=globalThis.fetch;
let db,target;
try{
  db=await open();
  result.db=(await db.query('show server_version')).rows[0].server_version;
  await db.exec("insert into profiles(id,display_name) values ('"+uid+"','synthetic');"+
    "insert into works(id,title,creator,media_type,source,taste_vector) values ('a','검증 A','가상','FILM','synthetic','"+vector+"'),('b','검증 B','가상','BOOK','synthetic','"+vector+"');"+
    "insert into archive_items(user_id,work_id,my_comment,rating,work_json,taste_vector) values ('"+uid+"','a','모의 기록',4,'{\"title\":\"검증 A\"}','"+vector+"');"+
    "insert into taste_tags(user_id,work_id,tag,category,score) values ('"+uid+"','a','기억','STORY',0.78);"+
    "insert into connections(user_id,from_work_id,to_work_id,connection_type,reason,score,work_json) values ('"+uid+"','a','b','story','합성',0.6,'{\"title\":\"검증 B\"}');"+
    "insert into recommendation_feedback(user_id,from_work_id,to_work_id,connection_mode,value) values ('"+uid+"','a','b','story',1);"+
    "insert into recommendation_metrics_daily(metric_date,traffic,connection_mode,source_media_type,target_media_type,event_type,event_count) values ('2026-12-01','check','story','FILM','BOOK','open',1);");
  const allowed=new Set((await db.query("select table_name from information_schema.tables where table_schema='public'")).rows.map(r=>r.table_name));
  const readTable=async(base,table,order)=>{
    assert(allowed.has(table)&&/^[a-z_]+$/.test(table));
    assert(order.every(name=>/^[a-z_]+$/.test(name)));
    const sql='select coalesce(jsonb_agg(to_jsonb(t) order by '+order.join(',')+"),'[]'::jsonb) as rows from public."+table+' t';
    return (await base.query(sql)).rows[0].rows;
  };
  const keys=new Map();
  globalThis.fetch=async(url,{headers})=>{
    assert.equal(url.hostname,'fixture.invalid');
    const table=url.pathname.split('/').at(-1),order=url.searchParams.get('order').split(',').map(k=>k.split('.')[0]);
    keys.set(table,order);
    const data=await readTable(db,table,order);
    const from=Number(headers.range.split('-')[0]);
    const range=data.length?from+'-'+from+'/'+data.length:'*/0';
    return Response.json(data.slice(from,from+1),{headers:{'content-range':range}});
  };
  const {archivePath,archiveHash}=await exportBackup('https://fixture.invalid','synthetic',dir);
  globalThis.fetch=originalFetch;
  const payload=await verifyBackup(archivePath);
  const bytes=await readFile(archivePath);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),archiveHash);
  result.count=keys.size;
  result.rows=Object.values(payload.data).reduce((sum,rows)=>sum+rows.length,0);
  result.nonempty=Object.keys(payload.data).filter(k=>payload.data[k].length);
  assert.equal(result.count,15);
  assert.equal(result.rows,8);
  assert.equal(result.nonempty.length,7);
  const restoreStart=performance.now();
  target=await open();
  await target.transaction(async tx=>{
    for(const [table,key]of keys){
      const rows=payload.data[table];
      if(!rows.length)continue;
      await tx.query('insert into public.'+table+' select * from jsonb_populate_recordset(null::public.'+table+',$1::jsonb)',[JSON.stringify(rows)]);
    }
  });
  for(const [table,order]of keys){
    const expected=await readTable(db,table,order),actual=await readTable(target,table,order);
    assert.deepEqual(actual,expected);
  }
  result.exactMatch=true;
  const self=await target.query("select (taste_vector OPERATOR(extensions.<=>) $1::extensions.vector) as distance from archive_items",[vector]);
  assert.equal(self.rows[0].distance,0);
  result.vectorDistance=0;
  await assert.rejects(target.query("insert into archive_items(user_id,work_id) values ($1,'missing')",[uid]),e=>e.code==='23503');
  result.invalidFkBlocked=true;
  result.restorationMs=Math.round(performance.now()-restoreStart);
  bytes[0]^=1;await writeFile(archivePath,bytes);
  await assert.rejects(verifyBackup(archivePath),/Archive SHA-256/);
  result.tamperBlocked=true;
}finally{
  globalThis.fetch=originalFetch;
  await db?.close();await target?.close();
  await rm(dir,{recursive:true,force:true});
}
result.elapsedMs=Math.round(performance.now()-start);
console.log(JSON.stringify(result,null,2));
