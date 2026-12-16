// This on-demand module runs in the application's page. Its global bindings
// (archive, works, authUser, etc.) stay live across refreshes and sign-out.
const portableWork=work=>({id:work.id,externalId:work.externalId||null,title:work.title,originalTitle:work.originalTitle||null,creator:work.creator||'작자 미상',year:work.year||null,mediaType:work.mediaType||work.type||'OTHER',posterUrl:safeUrl(work.posterUrl)||null,description:String(work.description||'').slice(0,4000),tags:Array.isArray(work.tags)?work.tags.slice(0,20).map(String):[],publishers:Array.isArray(work.publishers)?work.publishers.slice(0,20):[],editionVerified:Boolean(work.editionVerified),editorialIntro:work.editorialIntro||null,source:work.source||'Taste Constellation',wikidata:work.wikidata||null});
function archiveBackup(){return{format:'taste-constellation-archive',version:1,exportedAt:new Date().toISOString(),items:archive.map(id=>works[id]).filter(Boolean).map(work=>({work:portableWork(work),rating:Math.max(1,Math.min(5,Number(work.rating)||5)),myComment:String(work.myComment||'').slice(0,500),archiveState:work.archiveState==='planned'?'planned':'completed',savedAt:work.savedAt||null}))}}
function downloadArchiveFile(name,type,content){const url=URL.createObjectURL(new Blob([content],{type})),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
export function exportArchiveJson(){if(!archiveReady||!archive.length){toast('내보낼 저장 작품이 없습니다.');return}const date=new Date().toISOString().slice(0,10);downloadArchiveFile(`taste-constellation-${date}.json`,'application/json;charset=utf-8',JSON.stringify(archiveBackup(),null,2));toast(`${archive.length}개 작품을 JSON으로 백업했어요.`)}
function csvCell(value){let text=String(value??'').replace(/"/g,'""');if(/^[=+\-@]/.test(text))text=`'${text}`;return`"${text}"`}
export function exportArchiveCsv(){if(!archiveReady||!archive.length){toast('내보낼 저장 작품이 없습니다.');return}const rows=[['제목','원제','창작자','연도','매체','감상 상태','별점','한줄평','Taste DNA','저장일'],...archive.map(id=>works[id]).filter(Boolean).map(work=>[work.title,work.originalTitle||'',work.creator||'',work.year||'',work.mediaType||work.type||'OTHER',work.archiveState==='planned'?'보고 싶음':'감상 완료',work.archiveState==='planned'?'':work.rating||'',work.myComment||'',(work.analysis?.tags||[]).map(item=>item.tag).join(' · '),work.savedAt||''])],csv='\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'),date=new Date().toISOString().slice(0,10);downloadArchiveFile(`taste-constellation-${date}.csv`,'text/csv;charset=utf-8',csv);toast(`${rows.length-1}개 작품을 CSV로 내보냈어요.`)}
function validateArchiveBackup(data){if(!data||data.format!=='taste-constellation-archive'||data.version!==1||!Array.isArray(data.items))throw new Error('취향 성좌 JSON 백업 파일이 아닙니다.');if(data.items.length>200)throw new Error('한 번에 최대 200개 작품까지 가져올 수 있습니다.');const seen=new Set,items=[];for(const entry of data.items){const work=entry?.work,id=String(work?.id||'').trim(),title=String(work?.title||'').trim();if(!id||!title||seen.has(id))continue;seen.add(id);items.push({work:portableWork({...work,id,title}),rating:Math.max(1,Math.min(5,Math.round(Number(entry.rating)||5))),myComment:String(entry.myComment||'').slice(0,500),archiveState:entry.archiveState==='planned'?'planned':'completed'})}if(!items.length)throw new Error('가져올 수 있는 작품이 없습니다.');return items}
export async function importArchiveJson(file){
  const input=$('#importArchiveFile'),button=$('#importArchiveButton'),cancel=$('#cancelArchiveImport');
  const progress=$('#archiveImportProgress'),owner=authUser;
  if(button.disabled||!file)return;
  let stopped=false,wake;
  const stop=()=>{stopped=true;wake?.()};
  try{
    if(file.size>2_000_000)throw new Error('백업 파일은 2MB 이하여야 합니다.');
    const items=validateArchiveBackup(JSON.parse(await file.text()));
    const existing=items.filter(item=>archive.includes(item.work.id)).length;
    if(owner!==authUser||!archiveReady)throw new Error('로그인과 아카이브 연결을 확인해 주세요.');
    if(!confirm(`${items.length}개 작품을 가져옵니다.${existing?`\n기존 ${existing}개 작품은 백업 내용으로 갱신됩니다.`:''}`))return;
    button.disabled=true;button.textContent='가져오는 중…';
    cancel.hidden=false;cancel.onclick=stop;progress.hidden=false;
    $('#deleteAccountData').disabled=true;
    const queue=items.map(item=>({item,retries:0}));
    let saved=0,failed=0;
    const active=()=>!stopped&&authUser===owner;
    const describe=message=>{progress.textContent=`${saved}/${items.length}개 복원 · ${message}`};
    while(queue.length&&active()){
      describe('가져오는 중…');
      let delay=0;
      const group=queue.splice(0,4);
      await Promise.all(group.map(async entry=>{
        try{
          const response=await fetch('/api/archive',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(entry.item)});
          const data=await response.json();
          if(response.status===429&&entry.retries<2){
            const seconds=Number(response.headers.get('retry-after')||data.retryAfter);
            if(seconds>0&&seconds<=65){
              delay=Math.max(delay,Math.ceil(seconds));
              entry.retries++;queue.unshift(entry);
              return;
            }
          }
          if(response.status===401||response.status===403)stop();
          if(!response.ok||!data.saved)throw new Error('import');
          saved++;
        }catch{failed++}
      }));
      // Rate limits are per account. Pause the whole queue, not just the rejected
      // request. Never retry a confirmed write or an ambiguous transport failure.
      for(let seconds=delay;seconds>0&&active();seconds--){
        describe(`요청 한도에 도달해 ${seconds}초 후 이어서 가져옵니다.`);
        await new Promise(resolve=>{
          const timer=setTimeout(resolve,1000);
          wake=()=>{clearTimeout(timer);resolve()};
        });
      }
    }
    if(authUser!==owner){progress.hidden=true;return}
    await loadArchive();
    const message=stopped?`${saved}개 복원 후 중단했습니다. 미완료 ${items.length-saved}개`:
      failed?`${saved}개 복원, ${failed}개는 가져오지 못했습니다.`:`${saved}개 작품을 아카이브에 복원했어요.`;
    progress.textContent=message;
    toast(message);
  }catch(error){
    toast(error instanceof SyntaxError?'JSON 파일 형식이 올바르지 않습니다.':error.message||'백업을 가져오지 못했습니다.');
  }finally{
    input.value='';button.disabled=false;button.textContent='JSON 가져오기';
    cancel.hidden=true;cancel.onclick=null;$('#deleteAccountData').disabled=false;
  }
}
