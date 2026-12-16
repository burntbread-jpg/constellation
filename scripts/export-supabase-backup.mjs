import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,basename} from 'node:path';
import {fileURLToPath} from 'node:url';

const format='taste-constellation-supabase-logical-backup';
const order={
  profiles:'id',works:'id',archive_items:'user_id,work_id',taste_tags:'user_id,work_id,tag',
  connections:'user_id,from_work_id,to_work_id,connection_type',
  recommendation_feedback:'user_id,from_work_id,to_work_id,connection_mode',
  recommendation_metrics_daily:'metric_date,traffic,connection_mode,source_media_type,target_media_type,event_type',
  metadata_reports:'id',metadata_changes:'id',duplicate_work_merges:'id',work_identity_exceptions:'id',
  health_check_runs:'id',health_alert_events:'id',health_alert_actions:'id',data_retention_runs:'id'
};
const tables=Object.keys(order);
// A Buffer is not the JSON serialization of {type:'Buffer',data:[...]}. Hash the actual file.
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifest=rows=>({rows:rows.length,sha256:digest(JSON.stringify(rows))});
function safeNumbers(_,value){
  if(typeof value==='number'&&(!Number.isFinite(value)||(Number.isInteger(value)&&!Number.isSafeInteger(value)))){
    throw new Error('Unsafe numeric value in logical export; use a native database backup');
  }
  return value;
}
async function exportTable(base,key,table){
  const rows=[],seen=new Set(),keys=order[table].split(',');
  let total;
  do{
    const from=rows.length;
    const url=new URL(base+'/rest/v1/'+table);
    url.searchParams.set('select','*');
    url.searchParams.set('order',keys.map(name=>name+'.asc').join(','));
    const response=await fetch(url,{redirect:'error',headers:{
      apikey:key,authorization:'Bearer '+key,'range-unit':'items',range:from+'-'+(from+999),
      prefer:'count=exact','accept-profile':'public'
    }});
    if(!response.ok)throw new Error(table+' export failed ('+response.status+')');
    const range=/^(?:\*|(\d+)-(\d+))\/(\d+)$/.exec(response.headers.get('content-range')||'');
    const page=JSON.parse(await response.text(),safeNumbers);
    if(!range||!Array.isArray(page)||!Number.isSafeInteger(Number(range[3])))throw new Error(table+' missing exact page range');
    const count=Number(range[3]);
    if(total!==undefined&&total!==count)throw new Error(table+' row count changed during export');
    total=count;
    if(total===0&&page.length===0)break;
    if(!page.length||Number(range[1])!==from||Number(range[2])!==from+page.length-1||from+page.length>total){
      throw new Error(table+' incomplete or overlapping page');
    }
    for(const row of page){
      const identity=JSON.stringify(keys.map(column=>row?.[column]));
      if(keys.some(column=>row?.[column]==null)||seen.has(identity))throw new Error(table+' missing or duplicate primary key');
      seen.add(identity);
      rows.push(row);
    }
  }while(rows.length<total);
  return rows;
}

export async function exportBackup(base,key,outputDir){
  const data={};
  for(const table of tables)data[table]=await exportTable(base,key,table);
  const tableManifest=Object.fromEntries(tables.map(table=>[table,manifest(data[table])]));
  const exportedAt=new Date().toISOString(),payload={format,version:2,exportedAt,
    sourceHost:new URL(base).host,tables:tableManifest,data};
  const archive=gzipSync(JSON.stringify(payload),{level:9}),archiveHash=digest(archive),stamp=exportedAt.replace(/[:.]/g,'-');
  await mkdir(outputDir,{recursive:true,mode:0o700});
  const archivePath=resolve(outputDir,'taste-constellation-'+stamp+'.json.gz'),manifestPath=archivePath+'.sha256';
  await writeFile(archivePath,archive,{flag:'wx',mode:0o600});
  await writeFile(manifestPath,archiveHash+'  '+basename(archivePath)+'\n',{flag:'wx',mode:0o600});
  return {archivePath,manifestPath,archiveHash,tableManifest};
}

// Offline only. No path or SQL statement is taken from the compressed data.
export async function verifyBackup(archivePath){
  const archive=await readFile(archivePath);
  const expected=(await readFile(archivePath+'.sha256','utf8')).trimEnd();
  if(expected!==digest(archive)+'  '+basename(archivePath))throw new Error('Archive SHA-256 or filename mismatch');
  const payload=JSON.parse(gunzipSync(archive).toString('utf8'),safeNumbers);
  if(payload?.format!==format||payload.version!==2||Object.keys(payload.data||{}).length!==tables.length||
    Object.keys(payload.tables||{}).length!==tables.length)throw new Error('Unexpected backup format, version or table list');
  for(const table of tables){
    const rows=payload.data[table],entry=payload.tables[table];
    if(!Array.isArray(rows)||entry?.rows!==rows.length||entry.sha256!==manifest(rows).sha256)throw new Error(table+' failed integrity check');
  }
  return payload;
}

async function main(args){
  if(args.length===1&&args[0]==='--help'){
    console.log('SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/export-supabase-backup.mjs [--output <directory>]');
    console.log('node scripts/export-supabase-backup.mjs --verify <archive.json.gz>');
    return;
  }
  if(args.length===2&&args[0]==='--verify'&&args[1]){
    const payload=await verifyBackup(resolve(args[1]));
    console.log(JSON.stringify({verified:true,version:payload.version,tableCount:Object.keys(payload.tables).length}));
    return;
  }
  if(args.length&&!(args.length===2&&args[0]==='--output'&&args[1]))throw new Error('Invalid arguments; see --help');
  const base=String(process.env.SUPABASE_URL||'').replace(/\/$/,''),key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!key)throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
  const {archivePath,manifestPath,archiveHash,tableManifest}=await exportBackup(base,key,resolve(args[1]||'.backups'));
  console.log(JSON.stringify({archivePath,manifestPath,sha256:archiveHash,tables:tableManifest},null,2));
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))await main(process.argv.slice(2));
