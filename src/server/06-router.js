const SECURITY_HEADERS={
  'x-content-type-options':'nosniff',
  'x-frame-options':'DENY',
  'referrer-policy':'strict-origin-when-cross-origin',
  'permissions-policy':'camera=(), microphone=(), geolocation=()',
  'strict-transport-security':'max-age=31536000; includeSubDomains'
};
const RATE_BUCKETS=new Map;
const API_HEALTH_METRICS={windowMs:300000,events:[]};

async function verifiedIdentityRequest(request,env){
  const headers=new Headers(request.headers),legacyId=headers.get('oai-authenticated-user-id'),legacyEmail=headers.get('oai-authenticated-user-email');
  headers.delete('oai-authenticated-user-id');headers.delete('oai-authenticated-user-email');
  const authorization=headers.get('authorization')||'',token=authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if(token&&env.SUPABASE_URL&&env.SUPABASE_PUBLISHABLE_KEY){
    try{
      const response=await timedFetch(`${env.SUPABASE_URL}/auth/v1/user`,{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization:`Bearer ${token}`,accept:'application/json'}},5000);
      if(response.ok){const user=await response.json();if(/^[0-9a-f-]{36}$/i.test(String(user.id||''))){headers.set('oai-authenticated-user-id',user.id);if(user.email)headers.set('oai-authenticated-user-email',String(user.email).slice(0,320))}}
    }catch(error){console.error('Supabase Auth verification unavailable',{message:error instanceof Error?error.message:String(error)})}
  }else if(env.TRUST_SITES_IDENTITY_HEADERS==='true'){
    if(legacyId)headers.set('oai-authenticated-user-id',legacyId);
    if(legacyEmail)headers.set('oai-authenticated-user-email',legacyEmail);
  }
  return new Request(request,{headers});
}

function recordApiHealth(status,durationMs){
  const now=Date.now();
  API_HEALTH_METRICS.events.push({at:now,error:status>=500,slow:durationMs>=2000});
  API_HEALTH_METRICS.events=API_HEALTH_METRICS.events.filter(event=>now-event.at<=API_HEALTH_METRICS.windowMs).slice(-500);
}

function apiHealthSnapshot(){
  const now=Date.now(),events=API_HEALTH_METRICS.events.filter(event=>now-event.at<=API_HEALTH_METRICS.windowMs),total=events.length,errors=events.filter(event=>event.error).length,slow=events.filter(event=>event.slow).length;
  return{windowMinutes:5,total,errors,slow,errorRate:total?Number((errors/total).toFixed(3)):0};
}

async function healthHistory(env,snapshot){
  try{
    const checkedAt=new Date().toISOString(),retentionCutoff=new Date(Date.now()-30*86400000).toISOString();
    const inserted=await supabase(env,'health_check_runs',{method:'POST',prefer:'return=representation',body:{status:snapshot.status,database_ready:snapshot.checks.database,pgvector_ready:snapshot.checks.pgvector,provider_failures:Object.values(snapshot.providers).filter(value=>value==='error').length,providers:snapshot.providers,traffic:snapshot.traffic,latency_ms:snapshot.latencyMs,checked_at:checkedAt}}),runId=inserted?.[0]?.id||null;
    await supabase(env,`health_check_runs?checked_at=lt.${encodeURIComponent(retentionCutoff)}`,{method:'DELETE',prefer:'return=minimal'});
    const since=new Date(Date.now()-86400000).toISOString(),rows=await supabase(env,`health_check_runs?checked_at=gte.${encodeURIComponent(since)}&select=id,status,database_ready,pgvector_ready,provider_failures,latency_ms,checked_at&order=checked_at.desc&limit=1440`),items=(rows||[]).slice(0,12),issues=(rows||[]).filter(row=>row.status!=='ready').length;
    let consecutiveIssues=0;for(const row of rows||[]){if(row.status==='ready')break;consecutiveIssues++}
    const previousStatus=(rows||[]).find(row=>String(row.id)!==String(runId))?.status||null;
    return{available:true,windowHours:24,total:(rows||[]).length,issues,consecutiveIssues,lastRecoveredAt:(rows||[]).find(row=>row.status==='ready')?.checked_at||null,items,currentRunId:runId,previousStatus};
  }catch(error){
    console.error('Health history unavailable',{message:error instanceof Error?error.message:String(error)});
    return{available:false,windowHours:24,total:0,issues:0,consecutiveIssues:0,lastRecoveredAt:null,items:[],currentRunId:null,previousStatus:null};
  }
}

function healthAlert(snapshot,history){
  if(!history.available||!history.currentRunId)return null;
  if(snapshot.status==='degraded'&&history.previousStatus!=='degraded')return{kind:'service_degraded',message:'취향 성좌 핵심 서비스 점검에서 장애가 감지됐습니다.'};
  if(snapshot.status==='warning'&&history.consecutiveIssues===3)return{kind:'sustained_warning',message:'취향 성좌 외부 제공처 또는 API 상태가 3회 연속 주의 단계입니다.'};
  if(snapshot.status==='ready'&&history.previousStatus&&history.previousStatus!=='ready')return{kind:'recovered',message:'취향 성좌 서비스가 정상 상태로 복구됐습니다.'};
  return null;
}

async function queueHealthAlert(env,snapshot,history){
  const alert=healthAlert(snapshot,history);
  if(!alert)return null;
  try{
    const rows=await supabase(env,'health_alert_events?on_conflict=health_check_run_id',{method:'POST',prefer:'resolution=ignore-duplicates,return=representation',body:{health_check_run_id:history.currentRunId,kind:alert.kind,status:snapshot.status,message:alert.message,details:{checks:snapshot.checks,providers:snapshot.providers,traffic:snapshot.traffic,latencyMs:snapshot.latencyMs}}});
    return rows?.[0]||null;
  }catch(error){
    console.error('Health alert queue unavailable',{message:error instanceof Error?error.message:String(error)});
    return null;
  }
}

async function deliverHealthAlerts(env){
  if(!env.HEALTH_ALERT_WEBHOOK_URL)return{configured:false,delivered:0,pending:0};
  let alerts=[];
  try{alerts=await supabase(env,'health_alert_events?delivered_at=is.null&select=id,kind,status,message,details,created_at,delivery_attempts&order=created_at.asc&limit=5')||[]}catch(error){console.error('Pending health alerts unavailable',{message:error instanceof Error?error.message:String(error)});return{configured:true,delivered:0,pending:0,error:true}}
  let delivered=0;
  for(const alert of alerts){
    const text=`[취향 성좌] ${alert.message}`;
    try{
      const response=await timedFetch(env.HEALTH_ALERT_WEBHOOK_URL,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text,content:text,event:'taste_constellation_health',kind:alert.kind,status:alert.status,occurredAt:alert.created_at,details:alert.details})},8000);
      if(!response.ok)throw new Error(`Webhook ${response.status}`);
      await supabase(env,`health_alert_events?id=eq.${encodeURIComponent(alert.id)}`,{method:'PATCH',prefer:'return=minimal',body:{delivered_at:new Date().toISOString(),delivery_attempts:Number(alert.delivery_attempts||0)+1,last_delivery_error:null}});delivered++;
    }catch(error){
      const message=String(error instanceof Error?error.message:error).slice(0,300);
      try{await supabase(env,`health_alert_events?id=eq.${encodeURIComponent(alert.id)}`,{method:'PATCH',prefer:'return=minimal',body:{delivery_attempts:Number(alert.delivery_attempts||0)+1,last_delivery_error:message}})}catch{}
      console.error('Health alert delivery failed',{alertId:alert.id,message});
    }
  }
  return{configured:true,delivered,pending:Math.max(0,alerts.length-delivered)};
}

async function healthAlertHistory(env){
  try{
    const rows=await supabase(env,'health_alert_events?select=id,kind,status,message,delivery_attempts,delivered_at,last_delivery_error,acknowledged_at,resolution_note,resolved_at,resolution_summary,created_at&order=created_at.desc&limit=20')||[],ids=rows.map(row=>Number(row.id)).filter(Number.isSafeInteger),actions=ids.length?await supabase(env,`health_alert_actions?health_alert_event_id=in.(${ids.join(',')})&select=health_alert_event_id,action,note,created_at&order=created_at.desc&limit=100`):[],actionsByAlert=new Map;
    for(const action of actions||[]){const id=Number(action.health_alert_event_id),history=actionsByAlert.get(id)||[];history.push({action:action.action,note:action.note,createdAt:action.created_at});actionsByAlert.set(id,history)}
    const items=rows.map(row=>({
      id:row.id,
      kind:row.kind,
      status:row.status,
      message:row.message,
      deliveryStatus:row.delivered_at?'delivered':row.last_delivery_error?'failed':'pending',
      attempts:Number(row.delivery_attempts||0),
      createdAt:row.created_at,
      deliveredAt:row.delivered_at||null,
      acknowledged:Boolean(row.acknowledged_at),
      acknowledgedAt:row.acknowledged_at||null,
      acknowledgementNote:row.resolution_note||null,
      resolved:Boolean(row.resolved_at),
      resolvedAt:row.resolved_at||null,
      resolutionSummary:row.resolution_summary||null,
      actions:actionsByAlert.get(Number(row.id))||[]
    }));
    return{available:true,total:items.length,pending:items.filter(item=>item.deliveryStatus==='pending').length,failed:items.filter(item=>item.deliveryStatus==='failed').length,open:items.filter(item=>!item.resolved).length,resolved:items.filter(item=>item.resolved).length,unacknowledged:items.filter(item=>!item.acknowledged&&!item.resolved).length,items};
  }catch(error){
    console.error('Health alert history unavailable',{message:error instanceof Error?error.message:String(error)});
    return{available:false,total:0,pending:0,failed:0,open:0,resolved:0,unacknowledged:0,items:[]};
  }
}

async function updateHealthAlertLifecycle(request,env,id){
  const user=await currentUser(request);
  if(!user)return json({error:'로그인이 필요합니다.'},401);
  if(!metadataReviewer(request,env))return json({error:'검수 권한이 없습니다.'},403);
  if(!/^\d+$/.test(id))return json({error:'운영 알림 ID가 올바르지 않습니다.'},400);
  let payload;
  try{payload=await request.json()}catch{return json({error:'JSON 요청 본문이 올바르지 않습니다.'},400)}
  const action=String(payload?.action||'acknowledge'),confirmations={acknowledge:'ACKNOWLEDGE_ALERT',resolve:'RESOLVE_ALERT',reopen:'REOPEN_ALERT'};
  if(!confirmations[action]||payload?.confirmation!==confirmations[action])return json({error:'운영 알림 처리 확인 문구가 필요합니다.'},400);
  const note=String(payload?.note||'').trim().slice(0,500);
  if(note.length<5)return json({error:'조치 메모를 5자 이상 입력해 주세요.'},400);
  try{
    const result=await supabase(env,'rpc/record_health_alert_action',{method:'POST',body:{p_alert_id:Number(id),p_action:action,p_actor_id:user.id,p_note:note}});
    return json({updated:true,...(result||{})});
  }catch(error){
    const message=String(error?.message||'');
    if(message.includes('alert not found'))return json({error:'운영 알림을 찾지 못했습니다.'},404);
    if(message.includes('invalid alert transition'))return json({error:'이미 처리되었거나 현재 상태에서 수행할 수 없는 작업입니다.'},409);
    if(message.includes('invalid alert action'))return json({error:'운영 알림 처리 요청이 올바르지 않습니다.'},400);
    throw error;
  }
}

function secureTokenMatch(left,right){
  const a=String(left||''),b=String(right||'');if(!a||!b||a.length!==b.length)return false;let mismatch=0;for(let index=0;index<a.length;index++)mismatch|=a.charCodeAt(index)^b.charCodeAt(index);return mismatch===0;
}

function cronAuthorized(request,env){
  const header=request.headers.get('authorization')||'',bearer=header.match(/^Bearer\s+(.+)$/i)?.[1]||'';
  return secureTokenMatch(bearer,env.CRON_SECRET);
}

function requestId(request){
  const supplied=request.headers.get('x-request-id');
  if(supplied&&/^[a-zA-Z0-9._:-]{8,80}$/.test(supplied))return supplied;
  return crypto.randomUUID();
}

function finishResponse(response,id,startedAt,rateHeaders){
  const headers=new Headers(response.headers);
  for(const[key,value]of Object.entries(SECURITY_HEADERS))headers.set(key,value);
  for(const[key,value]of Object.entries(rateHeaders||{}))headers.set(key,String(value));
  headers.set('x-request-id',id);
  headers.set('server-timing',`app;dur=${Math.max(0,performance.now()-startedAt).toFixed(1)}`);
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}

function methodNotAllowed(allowed){
  const response=json({error:'지원하지 않는 요청 방식입니다.',allowed},405);
  response.headers.set('allow',allowed.join(', '));
  return response;
}

function validateMutation(request,url){
  if(!['POST','PATCH','DELETE'].includes(request.method))return null;
  const origin=request.headers.get('origin');
  if(origin&&origin!==url.origin)return json({error:'허용되지 않은 출처의 요청입니다.'},403);
  const length=Number(request.headers.get('content-length')||0);
  if(Number.isFinite(length)&&length>262144)return json({error:'요청 데이터가 너무 큽니다.'},413);
  return null;
}

function localRateLimit(key,limit,windowMs=60000){
  const now=Date.now();
  let bucket=RATE_BUCKETS.get(key);
  if(!bucket||now-bucket.startedAt>=windowMs)bucket={startedAt:now,count:0};
  bucket.count++;RATE_BUCKETS.set(key,bucket);
  if(RATE_BUCKETS.size>2000)for(const[item,value]of RATE_BUCKETS)if(now-value.startedAt>=windowMs)RATE_BUCKETS.delete(item);
  return{allowed:bucket.count<=limit,count:bucket.count,remaining:Math.max(0,limit-bucket.count),retryAfter:Math.max(1,Math.ceil((windowMs-(now-bucket.startedAt))/1000)),resetAt:new Date(bucket.startedAt+windowMs).toISOString(),policy:'local-fallback'};
}

async function rateLimit(request,env,url){
  const mutating=['POST','PATCH','DELETE'].includes(request.method),limit=url.pathname==='/api/recommendation-events'?120:mutating?30:180,windowSeconds=60,scope=mutating?'write':'read';
  const identity=request.headers.get('oai-authenticated-user-id')||request.headers.get('oai-authenticated-user-email')||request.headers.get('cf-connecting-ip')||(env.VERCEL&&url.pathname==='/api/recommendation-events'&&request.headers.get('x-vercel-forwarded-for'))||'anonymous';
  const route=url.pathname.replace(/\/[0-9a-f-]{8,}$/i,'/:id').replace(/\/\d+$/,'/:id'),material=`taste-rate-v2:${scope}:${route}:${identity}`;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(material)),bucketKey=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('');
  let result;
  if(dbReady(env))try{
    const rows=await supabase(env,'rpc/consume_api_rate_limit',{method:'POST',body:{p_bucket_key:bucketKey,p_limit:limit,p_window_seconds:windowSeconds}}),row=Array.isArray(rows)?rows[0]:rows;
    if(!row||typeof row.allowed!=='boolean')throw new Error('Invalid distributed rate-limit response');
    result={allowed:row.allowed,count:Number(row.request_count)||0,remaining:Math.max(0,Number(row.remaining)||0),retryAfter:Math.max(0,Number(row.retry_after)||0),resetAt:row.reset_at,policy:'distributed'};
  }catch(error){
    console.error('Distributed rate limit unavailable; using local fallback',{message:error instanceof Error?error.message:String(error)});
    result=localRateLimit(bucketKey,limit,windowSeconds*1000);
  }else result=localRateLimit(bucketKey,limit,windowSeconds*1000);
  const headers={'x-ratelimit-limit':limit,'x-ratelimit-remaining':result.remaining,'x-ratelimit-reset':result.resetAt||'','x-ratelimit-policy':result.policy};
  if(result.allowed)return{response:null,headers};
  const retryAfter=Math.max(1,result.retryAfter),response=json({error:'요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',retryAfter},429);
  response.headers.set('retry-after',String(retryAfter));
  return{response,headers};
}

async function publicMetadata(response,maxAge){
  if(!response.ok||response.headers.get('X-Search-Partial')==='1')return response;
  const headers=new Headers(response.headers);
  headers.set('cache-control',`public, max-age=${maxAge}, stale-while-revalidate=${Math.max(60,maxAge*2)}`);
  headers.set('vary','Accept-Encoding');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}

async function operationalHealth(env,{emitAlerts=false,includeAlerts=false}={}){
  if(!dbReady(env))return json({ok:false,status:'unconfigured',checks:{database:false,pgvector:false}},503);
  const startedAt=performance.now(),zeroVector=`[${Array(LEXICON.length).fill('0').join(',')}]`,providerJobs={
    openLibrary:openLibrary('The Little Prince'),
    aniList:aniList('Cowboy Bebop'),
    ...(env.TMDB_READ_TOKEN?{tmdb:tmdb('Inception',env)}:{}),
    ...(env.GOOGLE_BOOKS_API_KEY?{googleBooks:googleBooks('1984',env)}:{})
  };
  const [catalogResult,vectorResult,...providerResults]=await Promise.allSettled([
    supabase(env,'works?select=id&limit=1'),
    supabase(env,'rpc/match_work_catalog',{method:'POST',body:{p_query:zeroVector,p_excluded:[],p_limit:1}}),
    ...Object.values(providerJobs)
  ]),providerNames=Object.keys(providerJobs),providers={openLibrary:'error',aniList:'error',tmdb:env.TMDB_READ_TOKEN?'error':'not_configured',googleBooks:env.GOOGLE_BOOKS_API_KEY?'error':'not_configured'};
  providerResults.forEach((result,index)=>providers[providerNames[index]]=result.status==='fulfilled'?'ok':'error');
  const database=catalogResult.status==='fulfilled'&&Array.isArray(catalogResult.value),pgvector=vectorResult.status==='fulfilled'&&Array.isArray(vectorResult.value),traffic=apiHealthSnapshot(),providerFailures=Object.values(providers).filter(value=>value==='error').length,trafficWarning=traffic.total>=5&&traffic.errorRate>=.1,coreReady=database&&pgvector,status=!coreReady?'degraded':providerFailures||trafficWarning?'warning':'ready';
  if(!coreReady)console.error('Deep health check failed',{database,pgvector});
  const snapshot={
    ok:coreReady,
    status,
    checks:{database,pgvector,catalogReadable:database,vectorRpcReadable:pgvector},
    providers,
    traffic,
    latencyMs:Math.round(performance.now()-startedAt),
    dimensions:LEXICON.length,
    checkedAt:new Date().toISOString()
  },history=await healthHistory(env,snapshot);
  if(emitAlerts)await queueHealthAlert(env,snapshot,history);
  const notifications=emitAlerts?await deliverHealthAlerts(env):undefined;
  const alerts=includeAlerts?await healthAlertHistory(env):undefined;
  const publicHistory={...history,items:(history.items||[]).map(({id,...item})=>item)};delete publicHistory.currentRunId;delete publicHistory.previousStatus;
  return json({...snapshot,history:publicHistory,...(alerts?{alerts}:{}),...(notifications?{notifications}:{})},coreReady?200:503);
}

async function deepHealth(request,env){
  if(!await currentUser(request))return json({error:'로그인이 필요합니다.'},401);
  if(!metadataReviewer(request,env))return json({error:'검수 권한이 없습니다.'},403);
  return operationalHealth(env,{includeAlerts:true});
}

function cronLog(task,startedAt,result,error){
  const payload={event:'vercel_cron_complete',task,ok:!error,durationMs:Math.max(0,Math.round(performance.now()-startedAt)),completedAt:new Date().toISOString()};
  if(error){payload.error=String(error instanceof Error?error.message:error).slice(0,300);console.error(JSON.stringify(payload))}
  else{payload.result=result;console.info(JSON.stringify(payload))}
}

async function vercelCron(request,env,task){
  if(!cronAuthorized(request,env))return json({error:'Cron 인증에 실패했습니다.'},401);
  if(!dbReady(env))return json({error:'데이터베이스가 구성되지 않았습니다.'},503);
  const startedAt=performance.now();
  try{
    let result;
    if(task==='health'){
      const response=await operationalHealth(env,{emitAlerts:true});
      const body=await response.json();
      result={status:body.status||'unknown',database:Boolean(body.checks?.database),pgvector:Boolean(body.checks?.pgvector),providerFailures:Object.values(body.providers||{}).filter(value=>value==='error').length};
      cronLog(task,startedAt,result,response.ok?null:new Error(`Health status ${response.status}`));
      return json({ok:response.ok,task,result,completedAt:new Date().toISOString()},response.ok?200:503);
    }
    if(task==='retention')result=await supabase(env,'rpc/run_data_retention',{method:'POST',body:{}});
    else if(task==='recommendation-metrics')result={deleted:await supabase(env,'rpc/prune_recommendation_metrics',{method:'POST',body:{}})};
    else return json({error:'알 수 없는 Cron 작업입니다.'},404);
    cronLog(task,startedAt,result);
    return json({ok:true,task,result,completedAt:new Date().toISOString()});
  }catch(error){
    cronLog(task,startedAt,null,error);
    return json({ok:false,task,error:'예약 작업을 완료하지 못했습니다.',completedAt:new Date().toISOString()},500);
  }
}

async function routeApi(request,env,url,context){
  const {pathname}=url;
  if(pathname==='/api/auth-config')return request.method==='GET'?json({supabaseUrl:env.SUPABASE_URL||'',publishableKey:env.SUPABASE_PUBLISHABLE_KEY||'',method:'magic-link'},env.SUPABASE_URL&&env.SUPABASE_PUBLISHABLE_KEY?200:503):methodNotAllowed(['GET']);
  if(pathname==='/api/auth-session'){
    if(request.method!=='GET')return methodNotAllowed(['GET']);
    const user=await currentUser(request);
    return user?json({user,canReview:Boolean(metadataReviewer(request,env))}):json({error:'로그인이 필요합니다.'},401);
  }
  if(pathname==='/api/search')return request.method==='GET'?publicMetadata(await search(request,env,context),300):methodNotAllowed(['GET']);
  if(pathname==='/api/artwork')return request.method==='GET'?publicMetadata(await resilientArtwork(request,env),86400):methodNotAllowed(['GET']);
  if(pathname==='/api/cultural-context')return request.method==='GET'?publicMetadata(await culturalContext(request),86400):methodNotAllowed(['GET']);
  if(pathname==='/api/book-publishers')return request.method==='GET'?publicMetadata(await bookPublishers(request,env),21600):methodNotAllowed(['GET']);
  if(pathname==='/api/editorial-intro')return request.method==='POST'?editorialIntro(request,env):methodNotAllowed(['POST']);
  if(pathname==='/api/ai-assist/status')return request.method==='GET'?localAiStatus(request,env):methodNotAllowed(['GET']);
  if(pathname==='/api/ai-editorial-ab')return ['GET','POST'].includes(request.method)?aiEditorialAbGuarded(request,env):methodNotAllowed(['GET','POST']);
  if(pathname==='/api/metadata-reports')return request.method==='POST'?metadataReport(request,env):request.method==='GET'?metadataReportQueue(request,env):methodNotAllowed(['GET','POST']);
  if(pathname==='/api/my-metadata-reports')return request.method==='GET'?myMetadataReports(request,env):methodNotAllowed(['GET']);
  if(pathname==='/api/metadata-quality')return request.method==='GET'?metadataQualityDashboard(request,env):methodNotAllowed(['GET']);
  if(pathname==='/api/recommendation-events')return request.method==='POST'?recommendationEvents(request,env):methodNotAllowed(['POST']);
  if(pathname==='/api/recommendation-metrics')return request.method==='GET'?recommendationMetricsDashboard(request,env):methodNotAllowed(['GET']);
  if(pathname==='/api/duplicate-candidates')return request.method==='GET'?duplicateWorkCandidates(request,env):methodNotAllowed(['GET']);
  if(pathname==='/api/duplicate-preview')return request.method==='GET'?duplicateMergePreviewGuarded(request,env):methodNotAllowed(['GET']);
  if(pathname==='/api/duplicate-merge')return request.method==='POST'?mergeDuplicateWorksGuarded(request,env):methodNotAllowed(['POST']);
  if(pathname==='/api/identity-exceptions')return ['GET','POST'].includes(request.method)?identityExceptions(request,env):methodNotAllowed(['GET','POST']);
  if(pathname.startsWith('/api/identity-exceptions/')){const id=pathname.slice('/api/identity-exceptions/'.length);return request.method==='DELETE'?removeIdentityException(request,env,id):methodNotAllowed(['DELETE'])}
  if(pathname==='/api/duplicate-merges')return request.method==='GET'?duplicateMergeHistory(request,env):methodNotAllowed(['GET']);
  if(pathname.startsWith('/api/duplicate-merges/')){const id=pathname.slice('/api/duplicate-merges/'.length);return request.method==='PATCH'?restoreDuplicateMerge(request,env,id):methodNotAllowed(['PATCH'])}
  if(pathname==='/api/metadata-provenance')return request.method==='GET'?publicMetadata(await publicMetadataProvenance(request,env),300):methodNotAllowed(['GET']);
  if(pathname.startsWith('/api/metadata-reports/')){const id=pathname.slice('/api/metadata-reports/'.length);return request.method==='PATCH'?reviewMetadataReport(request,env,id):methodNotAllowed(['PATCH'])}
  if(pathname==='/api/metadata-changes')return request.method==='GET'?metadataChangeHistory(request,env):methodNotAllowed(['GET']);
  if(pathname.startsWith('/api/metadata-changes/')){const id=pathname.slice('/api/metadata-changes/'.length);return request.method==='PATCH'?rollbackMetadataChange(request,env,id):methodNotAllowed(['PATCH'])}
  if(pathname==='/api/recommendations')return request.method==='POST'?trackedRecommendations(request,env,context):methodNotAllowed(['POST']);
  if(pathname==='/api/recommendation-feedback')return request.method==='POST'?trackedRecommendationFeedback(request,env):methodNotAllowed(['POST']);
  if(pathname==='/api/connections')return request.method==='GET'?connections(request,env):methodNotAllowed(['GET']);
  if(pathname==='/api/constellation')return request.method==='GET'?constellationMap(request,env):methodNotAllowed(['GET']);
  if(pathname==='/api/constellation/associations')return request.method==='POST'?guestArchiveAssociations(request):methodNotAllowed(['POST']);
  if(pathname==='/api/archive')return ['GET','POST'].includes(request.method)?trackedArchive(request,env):methodNotAllowed(['GET','POST']);
  if(pathname==='/api/account-data')return request.method==='DELETE'?removeAccountData(request,env):methodNotAllowed(['DELETE']);
  if(pathname==='/api/taste-profile')return request.method==='GET'?tasteProfileV2(request,env):methodNotAllowed(['GET']);
  if(pathname==='/api/taste-similarities')return request.method==='GET'?tasteSimilarities(request,env):methodNotAllowed(['GET']);
  if(pathname.startsWith('/api/archive/')){
    let id;
    try{id=decodeURIComponent(pathname.slice(13))}catch{return json({error:'작품 ID가 올바르지 않습니다.'},400)}
    if(request.method==='PATCH')return updateArchive(request,env,id);
    if(request.method==='DELETE')return removeArchive(request,env,id);
    return methodNotAllowed(['PATCH','DELETE']);
  }
  if(pathname==='/api/health/deep')return request.method==='GET'?deepHealth(request,env):methodNotAllowed(['GET']);
  if(pathname.startsWith('/api/health/alerts/')){const id=pathname.slice('/api/health/alerts/'.length);return request.method==='PATCH'?updateHealthAlertLifecycle(request,env,id):methodNotAllowed(['PATCH'])}
  if(pathname==='/api/cron-health')return request.method==='GET'?vercelCron(request,env,'health'):methodNotAllowed(['GET']);
  if(pathname==='/api/cron-retention')return request.method==='GET'?vercelCron(request,env,'retention'):methodNotAllowed(['GET']);
  if(pathname==='/api/cron-recommendation-metrics')return request.method==='GET'?vercelCron(request,env,'recommendation-metrics'):methodNotAllowed(['GET']);
  if(pathname==='/api/health'){
    if(request.method!=='GET')return methodNotAllowed(['GET']);
    return json({
      ok:true,
      runtime:'production-hardening-v1',
      sources:{
        tmdb:!!env.TMDB_READ_TOKEN,googleBooks:!!env.GOOGLE_BOOKS_API_KEY,openLibrary:true,aniList:true,wikidata:true,
        supabase:dbReady(env),culturalContext:'wikidata-authority-catalog-v2',publisherEngine:'korean-editions-v1',
        editorialEngine:'curated-metadata-editorial-v2',aiAssist:localAiConfig(env).enabled?'local-zero-cost':'deterministic-fallback',artworkEngine:'official-artwork-ranking-v2',
        awardCatalog:{literature:10,film:12,animation:7},tasteEngine:'taste-profile-feedback-v2',
        similarityEngine:'pgvector-cosine-v1',recommendationEngine:'pgvector-catalog-feedback-v1',auth:env.SUPABASE_PUBLISHABLE_KEY?'supabase-bearer-v1':'unconfigured',
        archiveEngine:'archive-management-v1',catalogDimensions:LEXICON.length
      }
    });
  }
  return json({error:'API 경로를 찾을 수 없습니다.'},404);
}

export default{
  async fetch(request,env,context){
    const startedAt=performance.now(),id=requestId(request);
    try{
      const url=new URL(request.url);
      if(url.pathname.startsWith('/api/'))request=await verifiedIdentityRequest(request,env);
      const limited=url.pathname.startsWith('/api/')?await rateLimit(request,env,url):null;
      const rejected=url.pathname.startsWith('/api/')?(limited?.response||validateMutation(request,url)):null;
      const response=url.pathname.startsWith('/api/')
        ?rejected||await routeApi(request,env,url,context)
        :env.ASSETS?await env.ASSETS.fetch(request):new Response('Not found',{status:404});
      const duration=performance.now()-startedAt;
      if(url.pathname.startsWith('/api/'))recordApiHealth(response.status,duration);
      return finishResponse(response,id,startedAt,limited?.headers);
    }catch(error){
      console.error('Request failed',{
        requestId:id,
        message:error instanceof Error?error.message:String(error),
        stack:error instanceof Error?error.stack:undefined
      });
      const response=json({error:'요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',requestId:id},500);
      recordApiHealth(response.status,performance.now()-startedAt);
      return finishResponse(response,id,startedAt);
    }
  }
};
