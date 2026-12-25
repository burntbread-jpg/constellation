function resolveTrialWork(input){
  const w=trialWorkSnapshot(input);if(!w)return null;
  const known=WORK_REFERENCES.filter(x=>x.catalogStatus!=='quarantined'&&([x.id,x.providerId].includes(w.id)||trialSameEdition(w,x,cardKey)));
  const exact=known.find(x=>[x.id,x.providerId].includes(w.id));
  const same=known.filter(x=>trialSameEdition({...w,id:''},{...x,id:''},cardKey));
  const ref=exact&&trialSameEdition({...w,id:''},{...exact,id:''},cardKey)?exact:(!exact&&same.length===1?same[0]:null);
  if(exact&&!ref)return null;
  if(!ref){if(!/^(?:tmdb:(?:movie|tv):\d+|anilist:\d+|wikidata:Q\d+|googlebooks:[\w-]+|openlibrary:\/works\/OL\d+W|wikipedia:\d+)$/i.test(w.id))return null;return w;}
  const publicId=publicReference(ref).id;
  return trialWorkSnapshot({...ref,id:publicId&&!/catalog:undefined/.test(publicId)?publicId:w.id});
}
function guestTrialRows(payload,user){
  if(user||!Array.isArray(payload?.trialWorks))return [];
  const rows=[];
  for(const proposed of payload.trialWorks.slice(0,TRIAL_MAX_WORKS)){
    const w=resolveTrialWork(proposed);
    if(!w||rows.some(row=>trialSameEdition(row.trialWork,w,cardKey)))continue;
    const work=normalizeWork(w);
    rows.push({work_id:work.id,work_json:work,rating:5,archive_state:'completed',analysis_json:connectionAnalysis(work),trialWork:w,inputId:proposed.id});
  }
  return rows;
}
function trialTasteSummary(rows){
  const profile=tasteProfile(rows,new Map());
  return {count:rows.length,signals:profile.archiveSignals,tags:profile.tags.map(({tag,count})=>({tag,count}))};
}
// Explicit import is insert-only; never call the ordinary overwriting archive upsert RPC.
async function importGuestTrial(request,env,payload){
  const user=await currentUser(request);
  if(!user)return json({error:'로그인이 필요합니다.'},401);
  if(!dbReady(env))return json({error:'성좌 연결을 확인해 주세요.'},503);
  if(payload.confirmation!=='IMPORT_LIKED_5'||!Array.isArray(payload.trialWorks)||payload.trialWorks.length<1||payload.trialWorks.length>TRIAL_MAX_WORKS)return json({error:'가져올 작품과 확인 문구를 확인해 주세요.'},400);
  const rows=guestTrialRows(payload,null);
  if(rows.length!==payload.trialWorks.length)return json({error:'중복되거나 확인할 수 없는 판본이 있어 가져오지 않았습니다.'},400);
  const userId=encodeURIComponent(user.id),existing=[];
  // Page this authenticated user's rows; fail closed on an incomplete duplicate check.
  for(let offset=0;;offset+=500){
    if(offset>=10000)return json({error:'기존 성좌에 중복이 없는지 확인하지 못했습니다. 개별 작품을 확인해 주세요.'},409);
    const page=await supabase(env,'archive_items?user_id=eq.'+userId+'&select=work_id,work_json&order=work_id.asc&limit=500&offset='+offset);
    if(!Array.isArray(page))throw new Error('Archive identity verification unavailable');
    existing.push(...page);if(page.length<500)break;
  }
  const out=[];
  for(const row of rows){
    const w=row.trialWork;
    const duplicate=existing.some(old=>old.work_id===w.id||archiveTitleIndex([old.work_json],cardKey).has(w)||trialSameEdition(trialWorkSnapshot(old.work_json),w,cardKey));
    if(duplicate){out.push({id:w.id,sourceId:row.inputId,title:w.title,status:'existing'});continue;}
    try{
      const work=row.work_json,analysis=row.analysis_json;
      await supabase(env,'profiles?on_conflict=id',{method:'POST',prefer:'resolution=ignore-duplicates,return=minimal',body:{id:user.id,display_name:user.email||'Taste Constellation user'}});
      await supabase(env,'works?on_conflict=id',{method:'POST',prefer:'resolution=ignore-duplicates,return=minimal',body:work});
      const publicRows=await supabase(env,'works?id=eq.'+encodeURIComponent(work.id)+'&select=id,title,original_title,creator,release_year,media_type&limit=1');
      const persisted=trialWorkSnapshot(publicRows?.[0]);
      if(!persisted||!trialSameEdition({...persisted,id:''},{...w,id:''},cardKey)){out.push({id:w.id,sourceId:row.inputId,title:w.title,status:'retry'});continue;}
      const item={user_id:user.id,work_id:work.id,work_json:work,rating:5,archive_state:'completed',my_comment:'',ai_comment:analysis.aiComment,analysis_status:'complete',analysis_json:analysis,taste_vector:tasteVector(analysis.tags)};
      const inserted=await supabase(env,'archive_items?on_conflict=user_id,work_id&select=work_id',{method:'POST',prefer:'resolution=ignore-duplicates,return=representation',body:item});
      if(!Array.isArray(inserted))throw new Error('Archive insert not verified');
      if(!inserted.length){out.push({id:w.id,sourceId:row.inputId,title:w.title,status:'existing'});continue;}
      existing.push({work_id:work.id,work_json:work});
      let indexed=true;
      if(analysis.tags.length)try{
        await supabase(env,'taste_tags?on_conflict=user_id,work_id,tag',{method:'POST',prefer:'resolution=ignore-duplicates,return=minimal',body:analysis.tags.map(t=>({user_id:user.id,work_id:work.id,tag:t.tag,category:t.category,score:t.score,evidence:t.evidence||null,engine:analysis.engine}))});
      }catch{indexed=false;}
      out.push({id:w.id,sourceId:row.inputId,title:w.title,status:'added',indexed});
    }catch{out.push({id:w.id,sourceId:row.inputId,title:w.title,status:'retry'});}
  }
  return json({items:out,added:out.filter(x=>x.status==='added').length,existing:out.filter(x=>x.status==='existing').length,retry:out.filter(x=>x.status==='retry').length});
}
