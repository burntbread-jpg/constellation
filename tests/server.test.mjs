import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source = await readFile(new URL('../dist/server/index.js', import.meta.url), 'utf8');
const {default: worker} = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

const reviewedTitles=JSON.parse(await readFile(new URL('../dist/search-catalog.json',import.meta.url)));
const originalFetch = globalThis.fetch;
const userId = '11111111-1111-4111-8111-111111111111';
const headers = {
  'oai-authenticated-user-id': userId,
  'oai-authenticated-user-email': 'reader@example.com'
};
const env = {
  SUPABASE_URL: 'https://mock.supabase.test',
  SUPABASE_SERVICE_ROLE_KEY: 'test-only-key',
  TRUST_SITES_IDENTITY_HEADERS: 'true'
};

const state = {
  works: new Map(),
  archive: new Map(),
  tags: [],
  connections: [],
  feedback: new Map(),
  metadataReports: [],
  metadataChanges: [],
  duplicateMerges: [],
  identityExceptions: [],
  healthChecks: [],
  healthAlerts: [],
  healthAlertActions: [],
  webhookCalls: [],
  rateBuckets: new Map(),
  recommendationMetrics: [],
  cronRetentionRuns: [],
  cronMetricPrunes: 0,
  catalogQueries: [],
  profileWrites: 0,
  backfillCalls: 0,
  failProfiles: false,
  failHealth: false,
  failProviders: false,
  localAiMode: 'valid',
  localAiDuplicateText: '',
  localAiCalls: [],
  aiAbRuns: [],
  aiAbItems: [],
  aiAbReviews: []
};

function response(data, status = 200) {
  return new Response(data == null ? null : JSON.stringify(data), {
    status,
    headers: {'content-type': 'application/json'}
  });
}

function vector(value) {
  return String(value || '[]').slice(1, -1).split(',').filter(Boolean).map(Number);
}

function cosine(a, b) {
  const dot = a.reduce((sum, value, index) => sum + value * (b[index] || 0), 0);
  const magnitude = values => Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  const denominator = magnitude(a) * magnitude(b);
  return denominator ? dot / denominator : 0;
}

function catalogVector(entries = {}) {
  const axes = ['고독','자아정체성','기억','상실','성장','가족','사랑과 친밀감','인간과 비인간','계급과 불평등','권력과 통제','존재와 죽음','연결의 실패','종말과 재난','미지와 우주','기술과 미래','꿈과 현실','신체와 변형','도시적 고독','공간과 경계','운명과 선택','정의와 죄책감','자연과 인간','멜랑콜리','불안과 공포','유머와 아이러니'];
  return `[${axes.map(axis => Number(entries[axis] || 0).toFixed(4)).join(',')}]`;
}

function mockSupabase(url, init = {}) {
  const parsed = new URL(url);
  if(parsed.pathname==='/auth/v1/user')return init.headers?.authorization==='Bearer valid-test-token'?response({id:userId,email:'reader@example.com'}):response({message:'invalid token'},401);
  const table = parsed.pathname.split('/').at(-1);
  const method = init.method || 'GET';
  const body = init.body ? JSON.parse(init.body) : null;

  if (state.failHealth) return response({message: 'database unavailable'}, 500);

  if(method==='POST'&&table==='run_data_retention'){
    const result={runId:state.cronRetentionRuns.length+1,policyVersion:1,counts:{connections:0},durationMs:2};
    state.cronRetentionRuns.push(result);return response(result);
  }
  if(method==='POST'&&table==='prune_recommendation_metrics'){
    state.cronMetricPrunes++;return response(0);
  }

  if(method==='POST'&&table==='consume_api_rate_limit'){
    if(!/^[a-f0-9]{64}$/.test(body.p_bucket_key||''))return response({message:'invalid rate-limit bucket key'},400);
    const key=body.p_bucket_key,limit=Number(body.p_limit),previous=state.rateBuckets.get(key)||0,count=previous+1;
    state.rateBuckets.set(key,count);
    return response([{allowed:count<=limit,request_count:count,limit_value:limit,remaining:Math.max(0,limit-count),retry_after:count<=limit?0:60,reset_at:new Date(Date.now()+60000).toISOString()}]);
  }
  if(method==='POST'&&table==='record_recommendation_metrics'){
    for(const event of body.p_events||[]){const key=[event.traffic,event.mode,event.source_media_type,event.target_media_type,event.event_type].join('|'),row=state.recommendationMetrics.find(item=>item.key===key);if(row)row.event_count+=Number(event.count)||1;else state.recommendationMetrics.push({key,traffic:event.traffic,metric_date:'2026-10-28',connection_mode:event.mode,source_media_type:event.source_media_type,target_media_type:event.target_media_type,event_type:event.event_type,event_count:Number(event.count)||1})}
    return response((body.p_events||[]).length);
  }
  if(method==='GET'&&table==='recommendation_metrics_daily')return response(state.recommendationMetrics);
  if(method==='GET'&&table==='ai_editorial_ab_runs'){
    const status=parsed.searchParams.get('status');let rows=state.aiAbRuns;
    if(status?.startsWith('eq.'))rows=rows.filter(row=>row.status===status.slice(3));
    if(status?.startsWith('in.(')){const values=status.slice(4,-1).split(',');rows=rows.filter(row=>values.includes(row.status))}
    return response([...rows].sort((a,b)=>b.id-a.id).slice(0,Number(parsed.searchParams.get('limit'))||rows.length));
  }
  if(method==='POST'&&table==='ai_editorial_ab_runs'){const row={id:state.aiAbRuns.length+1,status:'collecting',min_reviews_per_work:2,min_agreement_rate:.7,min_pass_rate:.8,max_spoilers:0,min_preference_uplift:.05,created_at:new Date().toISOString(),...body};state.aiAbRuns.push(row);return response([row],201)}
  if(method==='PATCH'&&table==='ai_editorial_ab_runs'){const id=Number(parsed.searchParams.get('id')?.replace(/^eq\./,'')),row=state.aiAbRuns.find(item=>item.id===id);if(row)Object.assign(row,body);return response(null,204)}
  if(method==='GET'&&table==='ai_editorial_ab_items'){
    const runId=Number(parsed.searchParams.get('run_id')?.replace(/^eq\./,'')),id=Number(parsed.searchParams.get('id')?.replace(/^eq\./,'')),outcome=parsed.searchParams.get('candidate_outcome')?.replace(/^eq\./,'');let rows=state.aiAbItems.filter(row=>(!runId||row.run_id===runId)&&(!id||row.id===id)&&(!outcome||row.candidate_outcome===outcome));return response(rows.slice(0,Number(parsed.searchParams.get('limit'))||rows.length));
  }
  if(method==='POST'&&table==='ai_editorial_ab_items'){const input=Array.isArray(body)?body:[body],base=state.aiAbItems.length,rows=input.map((value,index)=>({id:base+index+1,candidate_outcome:'pending',machine_pass:false,...value}));state.aiAbItems.push(...rows);return response(rows,201)}
  if(method==='PATCH'&&table==='ai_editorial_ab_items'){const id=Number(parsed.searchParams.get('id')?.replace(/^eq\./,'')),row=state.aiAbItems.find(item=>item.id===id);if(row)Object.assign(row,body);return response(null,204)}
  if(method==='GET'&&table==='ai_editorial_ab_reviews'){
    const raw=parsed.searchParams.get('item_id'),ids=raw?.startsWith('in.(')?new Set(raw.slice(4,-1).split(',').map(Number)):null;return response(state.aiAbReviews.filter(row=>!ids||ids.has(Number(row.item_id))));
  }
  if(method==='POST'&&table==='ai_editorial_ab_reviews'){const row=state.aiAbReviews.find(item=>item.item_id===body.item_id&&item.reviewer_id===body.reviewer_id);if(row)Object.assign(row,body);else state.aiAbReviews.push({id:state.aiAbReviews.length+1,created_at:new Date().toISOString(),...body});return response(null,204)}

  if(method==='POST'&&table==='delete_user_private_data'){
    const deletedUserId=body.p_user_id,counts={
      archives:[...state.archive.values()].filter(item=>item.user_id===deletedUserId).length,
      tasteTags:state.tags.filter(item=>item.user_id===deletedUserId).length,
      connections:state.connections.filter(item=>item.user_id===deletedUserId).length,
      recommendationFeedback:[...state.feedback.values()].filter(item=>item.user_id===deletedUserId).length,
      metadataReports:state.metadataReports.filter(item=>item.user_id===deletedUserId).length
    };
    for(const [key,item] of state.archive)if(item.user_id===deletedUserId)state.archive.delete(key);
    state.tags=state.tags.filter(item=>item.user_id!==deletedUserId);
    state.connections=state.connections.filter(item=>item.user_id!==deletedUserId);
    for(const [key,item] of state.feedback)if(item.user_id===deletedUserId)state.feedback.delete(key);
    state.metadataReports=state.metadataReports.filter(item=>item.user_id!==deletedUserId);
    return response({deleted:true,profile:1,...counts});
  }

  if(method==='POST'&&table==='health_check_runs'){
    const row={...body,id:state.healthChecks.length+1};state.healthChecks.unshift(row);return response([row]);
  }
  if(method==='GET'&&table==='health_check_runs')return response(state.healthChecks);
  if(method==='DELETE'&&table==='health_check_runs')return response(null,204);
  if(method==='POST'&&table==='record_health_alert_action'){
    const row=state.healthAlerts.find(item=>item.id===body.p_alert_id);if(!row)return response({message:'alert not found'},400);
    const now=new Date().toISOString(),action=body.p_action;
    if(action==='acknowledge'){
      if(row.acknowledged_at||row.resolved_at)return response({message:'invalid alert transition'},400);
      Object.assign(row,{acknowledged_at:now,acknowledged_by:body.p_actor_id,resolution_note:body.p_note});
    }else if(action==='resolve'){
      if(!row.acknowledged_at||row.resolved_at)return response({message:'invalid alert transition'},400);
      Object.assign(row,{resolved_at:now,resolved_by:body.p_actor_id,resolution_summary:body.p_note});
    }else if(action==='reopen'){
      if(!row.resolved_at)return response({message:'invalid alert transition'},400);
      Object.assign(row,{acknowledged_at:null,acknowledged_by:null,resolution_note:null,resolved_at:null,resolved_by:null,resolution_summary:null});
    }else return response({message:'invalid alert action'},400);
    const recorded=action==='acknowledge'?'acknowledged':action==='resolve'?'resolved':'reopened';state.healthAlertActions.unshift({health_alert_event_id:row.id,action:recorded,actor_id:body.p_actor_id,note:body.p_note,created_at:now});return response({id:row.id,action:recorded,actedAt:now,acknowledged:action!=='reopen',resolved:action==='resolve'});
  }
  if(method==='POST'&&table==='health_alert_events'){
    const existing=state.healthAlerts.find(row=>row.health_check_run_id===body.health_check_run_id);if(existing)return response([]);
    const row={...body,id:state.healthAlerts.length+1,created_at:new Date().toISOString(),delivery_attempts:0,delivered_at:null,last_delivery_error:null,acknowledged_at:null,acknowledged_by:null,resolution_note:null,resolved_at:null,resolved_by:null,resolution_summary:null};state.healthAlerts.push(row);return response([row]);
  }
  if(method==='GET'&&table==='health_alert_events')return response(parsed.searchParams.get('delivered_at')==='is.null'?state.healthAlerts.filter(row=>!row.delivered_at):state.healthAlerts);
  if(method==='GET'&&table==='health_alert_actions')return response(state.healthAlertActions);
  if(method==='PATCH'&&table==='health_alert_events'){
    const id=Number(parsed.searchParams.get('id')?.replace(/^eq\./,'')),needsUnacknowledged=parsed.searchParams.get('acknowledged_at')==='is.null',row=state.healthAlerts.find(item=>item.id===id&&(!needsUnacknowledged||!item.acknowledged_at));if(row)Object.assign(row,body);return new Headers(init.headers).get('prefer')?.includes('return=representation')?response(row?[row]:[]):response(null,204);
  }

  if (method === 'POST' && table === 'profiles') {
    if (state.failProfiles) return response({message: 'profile storage unavailable'}, 500);
    state.profileWrites++;
    assert.match(body.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    return response(null, 204);
  }
  if (method === 'POST' && table === 'backfill_taste_graph') {
    state.backfillCalls++;
    const items = [...state.archive.values()].filter(item => item.user_id === body.p_user_id);
    let vectors = 0;
    for (const item of items) if (!item.taste_vector && item.analysis_json?.tags) {
      const scores = new Map(item.analysis_json.tags.map(tag => [tag.tag, tag.score]));
      item.taste_vector = `[${Array.from({length: 25}, (_, index) => Number(scores.get(['기억', '상실'][index]) || (index < 2 ? .8 : 0)).toFixed(4)).join(',')}]`;
      vectors++;
    }
    let connections = 0;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const exists = state.connections.some(row => row.user_id === body.p_user_id && row.from_work_id === items[i].work_id && row.to_work_id === items[j].work_id && row.connection_type === 'archive');
      if (!exists && items[i].taste_vector && items[j].taste_vector) {
        state.connections.push({user_id: body.p_user_id, from_work_id: items[i].work_id, to_work_id: items[j].work_id, connection_type: 'archive', reason: '복원된 연결', score: cosine(vector(items[i].taste_vector), vector(items[j].taste_vector)), shared_tags: [], work_json: items[j].work_json});
        connections++;
      }
    }
    return response({vectors, connections, version: 1});
  }
  if (method === 'POST' && table === 'upsert_work_catalog') {
    const ids = (body.p_works || []).map(work => work.id);
    if (new Set(ids).size !== ids.length) return response({code: '21000', message: 'ON CONFLICT DO UPDATE command cannot affect row a second time'}, 400);
    for (const work of body.p_works || []) {
      const previous = state.works.get(work.id) || {};
      state.works.set(work.id, {
        ...work,
        ...previous,
        taste_analysis: work.taste_analysis,
        taste_vector: work.taste_vector
      });
    }
    return response((body.p_works || []).length);
  }
  if (method === 'POST' && table === 'match_work_catalog') {
    state.catalogQueries.push(body.p_query);
    const query = vector(body.p_query);
    const excluded = new Set(body.p_excluded || []);
    const matches = [...state.works.values()]
      .filter(work => work.taste_vector && !excluded.has(work.id))
      .map(work => ({...work, similarity: cosine(query, vector(work.taste_vector))}))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, body.p_limit || 48);
    return response(matches);
  }
  if (method === 'POST' && table === 'save_archive_analysis') {
    const {p_work: work, p_item: item, p_tags: tags} = body;
    if (!state.works.has(work.id)) state.works.set(work.id, work);
    const key=`${item.user_id}:${item.work_id}`;
    // The SQL upsert retains the existing archive_state unless PATCH changes it.
    state.archive.set(key, {...item,archive_state:state.archive.get(key)?.archive_state||'completed'});
    state.tags = state.tags.filter(tag => !(tag.user_id === item.user_id && tag.work_id === item.work_id));
    state.tags.push(...tags);
    return response(null, 204);
  }
  if (method === 'POST' && table === 'taste_similarity_edges') {
    const items = [...state.archive.values()].filter(item => item.user_id === body.p_user_id && item.taste_vector);
    const edges = [];
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      edges.push({
        source_work_id: items[i].work_id,
        target_work_id: items[j].work_id,
        similarity: cosine(vector(items[i].taste_vector), vector(items[j].taste_vector))
      });
    }
    return response(edges.sort((a, b) => b.similarity - a.similarity).slice(0, body.p_limit || 24));
  }
  if (method === 'POST' && table === 'save_connections') {
    for (const item of body.p_connections) {
      state.connections = state.connections.filter(row => !(row.user_id === body.p_user_id && row.from_work_id === item.from_work_id && row.to_work_id === item.to_work_id && row.connection_type === item.connection_type));
      state.connections.push({...item, user_id: body.p_user_id});
    }
    return response(null, 204);
  }
  if (method === 'POST' && table === 'merge_duplicate_works') {
    const target=state.works.get(body.p_target_id),duplicate=state.works.get(body.p_duplicate_id);
    if(!target||!duplicate)return response({message:'work not found'},400);
    state.works.set(body.p_target_id,{...target,...body.p_fields,id:body.p_target_id});state.works.delete(body.p_duplicate_id);
    for(const [key,item] of [...state.archive])if(item.work_id===body.p_duplicate_id){state.archive.delete(key);const moved={...item,work_id:body.p_target_id,work_json:{...(item.work_json||{}),...body.p_fields,id:body.p_target_id}};state.archive.set(`${item.user_id}:${body.p_target_id}`,{...moved,...state.archive.get(`${item.user_id}:${body.p_target_id}`)})}
    state.tags=state.tags.map(tag=>tag.work_id===body.p_duplicate_id?{...tag,work_id:body.p_target_id}:tag);
    state.connections=state.connections.map(row=>({...row,from_work_id:row.from_work_id===body.p_duplicate_id?body.p_target_id:row.from_work_id,to_work_id:row.to_work_id===body.p_duplicate_id?body.p_target_id:row.to_work_id})).filter(row=>row.from_work_id!==row.to_work_id);
    state.feedback=new Map([...state.feedback.values()].map(row=>{const moved={...row,from_work_id:row.from_work_id===body.p_duplicate_id?body.p_target_id:row.from_work_id,to_work_id:row.to_work_id===body.p_duplicate_id?body.p_target_id:row.to_work_id};return[`${moved.user_id}:${moved.from_work_id}:${moved.to_work_id}:${moved.connection_mode}`,moved]}).filter(([,row])=>row.from_work_id!==row.to_work_id));
    state.metadataReports=state.metadataReports.map(row=>row.work_id===body.p_duplicate_id?{...row,work_id:body.p_target_id,work_title:body.p_fields.title}:row);
    const id=state.duplicateMerges.length+1,audit={id,target_work_id:body.p_target_id,removed_work_id:body.p_duplicate_id,target_snapshot:target,removed_snapshot:duplicate,merged_fields:body.p_fields,impact:{},merged_at:new Date().toISOString(),restored_at:null,restored_by:null,restore_reason:null};state.duplicateMerges.push(audit);return response({audit_id:id,target_id:body.p_target_id,removed_id:body.p_duplicate_id,impact:{}});
  }
  if(method==='POST'&&table==='restore_duplicate_work_merge'){
    const audit=state.duplicateMerges.find(row=>Number(row.id)===Number(body.p_audit_id));if(!audit)return response({message:'merge audit not found'},400);if(audit.restored_at)return response({message:'merge already restored'},400);if(!state.works.has(audit.target_work_id))return response({message:'merge target is missing'},400);if(state.works.has(audit.removed_work_id))return response({message:'removed work already exists'},400);state.works.set(audit.removed_work_id,{...audit.removed_snapshot});audit.restored_at=new Date().toISOString();audit.restored_by=body.p_reviewer_id;audit.restore_reason=body.p_reason;return response({audit_id:audit.id,target_id:audit.target_work_id,restored_id:audit.removed_work_id,catalog_restored:true,personalization_split:false});
  }
  if(method==='GET'&&table==='duplicate_work_merges')return response(parsed.searchParams.get('restored_at')==='not.is.null'?state.duplicateMerges.filter(row=>row.restored_at):state.duplicateMerges);
  if(method==='GET'&&table==='work_identity_exceptions'){
    const left=parsed.searchParams.get('left_work_id')?.replace(/^eq\./,''),right=parsed.searchParams.get('right_work_id')?.replace(/^eq\./,'');return response(state.identityExceptions.filter(row=>(!left||row.left_work_id===left)&&(!right||row.right_work_id===right)));
  }
  if(method==='POST'&&table==='work_identity_exceptions'){const row={...body,id:state.identityExceptions.length+1,created_at:new Date().toISOString()};state.identityExceptions.push(row);return response([row],201)}
  if(method==='DELETE'&&table==='work_identity_exceptions'){const id=Number(parsed.searchParams.get('id')?.replace(/^eq\./,''));state.identityExceptions=state.identityExceptions.filter(row=>Number(row.id)!==id);return response(null,204)}
  if (method === 'POST' && table === 'recommendation_feedback') {
    state.feedback.set(`${body.user_id}:${body.from_work_id}:${body.to_work_id}:${body.connection_mode}`, body);
    return response(null, 204);
  }
  if (method === 'POST' && table === 'metadata_reports') {
    const row = {...body, id: state.metadataReports.length + 1};
    state.metadataReports.push(row);
    return response([row], 201);
  }
  if (method === 'GET' && table === 'metadata_reports') {
    const status = parsed.searchParams.get('status')?.replace(/^eq\./, '');
    const id = parsed.searchParams.get('id')?.replace(/^eq\./, '');
    const filteredUserId = parsed.searchParams.get('user_id')?.replace(/^eq\./, '');
    const workId = parsed.searchParams.get('work_id')?.replace(/^eq\./, '');
    const issueType = parsed.searchParams.get('issue_type')?.replace(/^eq\./, '');
    return response(state.metadataReports.filter(row => (!status || row.status === status) && (!id || String(row.id) === id) && (!filteredUserId || row.user_id === filteredUserId) && (!workId || row.work_id === workId) && (!issueType || row.issue_type === issueType)));
  }
  if (method === 'PATCH' && table === 'metadata_reports') {
    const id = parsed.searchParams.get('id')?.replace(/^eq\./, '');
    const status = parsed.searchParams.get('status')?.replace(/^eq\./, '');
    state.metadataReports = state.metadataReports.map(row => String(row.id) === id && (!status || row.status === status) ? {...row, ...body} : row);
    return response(null, 204);
  }
  if (method === 'POST' && table === 'metadata_changes') {
    const report = state.metadataReports.find(item => String(item.id) === String(body.report_id));
    const row = {...body, evidence_type: report?.evidence_type || null, source_url: report?.source_url || null, id: state.metadataChanges.length + 1, changed_at: '2026-10-09T00:00:00.000Z'};
    state.metadataChanges.push(row);
    return response([row], 201);
  }
  if (method === 'GET' && table === 'metadata_changes') {
    const id = parsed.searchParams.get('id')?.replace(/^eq\./, '');
    const status = parsed.searchParams.get('status')?.replace(/^eq\./, '');
    const workId = parsed.searchParams.get('work_id')?.replace(/^eq\./, '');
    return response(state.metadataChanges.filter(row => (!id || String(row.id) === id) && (!status || row.status === status) && (!workId || row.work_id === workId)));
  }
  if (method === 'PATCH' && table === 'metadata_changes') {
    const id = parsed.searchParams.get('id')?.replace(/^eq\./, '');
    const status = parsed.searchParams.get('status')?.replace(/^eq\./, '');
    state.metadataChanges = state.metadataChanges.map(row => String(row.id) === id && (!status || row.status === status) ? {...row, ...body} : row);
    return response(null, 204);
  }
  if (method === 'POST' && table === 'works') {
    state.works.set(body.id, body);
    return response(null, 204);
  }
  if (method === 'PATCH' && table === 'works') {
    const id = parsed.searchParams.get('id')?.replace(/^eq\./, '');
    if (state.works.has(id)) state.works.set(id, {...state.works.get(id), ...body});
    return response(null, 204);
  }
  if (method === 'GET' && table === 'works') {
    const raw = parsed.searchParams.get('id'), id = raw?.replace(/^eq\./, '');
    if(raw?.startsWith('in.(')){const ids=raw.slice(4,-1).split(',');return response(ids.map(value=>state.works.get(value)).filter(Boolean))}
    return response(id ? (state.works.has(id) ? [state.works.get(id)] : []) : [...state.works.values()]);
  }
  if (method === 'POST' && table === 'archive_items') {
    state.archive.set(`${body.user_id}:${body.work_id}`, body);
    return response(null, 204);
  }
  if (method === 'PATCH' && table === 'archive_items') {
    const value = key => parsed.searchParams.get(key)?.replace(/^eq\./, '');
    const key = `${value('user_id')}:${value('work_id')}`;
    const item = state.archive.get(key);
    if (item) state.archive.set(key, {...item, ...body});
    return response(null, 204);
  }
  if (method === 'POST' && table === 'taste_tags') {
    state.tags.push(...body);
    return response(null, 204);
  }
  if (method === 'DELETE' && table === 'taste_tags') {
    const workId = parsed.searchParams.get('work_id')?.replace(/^eq\./, '');
    state.tags = state.tags.filter(tag => tag.work_id !== workId);
    return response(null, 204);
  }
  if (method === 'DELETE' && table === 'archive_items') {
    const workId = parsed.searchParams.get('work_id')?.replace(/^eq\./, '');
    const filteredUserId = parsed.searchParams.get('user_id')?.replace(/^eq\./, '');
    state.archive.delete(`${filteredUserId}:${workId}`);
    state.tags = state.tags.filter(tag => !(tag.user_id === filteredUserId && tag.work_id === workId));
    return response(null, 204);
  }
  if (method === 'DELETE' && table === 'profiles') {
    const deletedUserId = parsed.searchParams.get('id')?.replace(/^eq\./, '');
    for (const [key, item] of state.archive) if (item.user_id === deletedUserId) state.archive.delete(key);
    state.tags = state.tags.filter(tag => tag.user_id !== deletedUserId);
    state.connections = state.connections.filter(row => row.user_id !== deletedUserId);
    for (const [key, item] of state.feedback) if (item.user_id === deletedUserId) state.feedback.delete(key);
    return response(null, 204);
  }
  if (method === 'DELETE' && table === 'connections') {
    const value = key => parsed.searchParams.get(key)?.replace(/^eq\./, '');
    const user = value('user_id');
    const from = value('from_work_id');
    const to = value('to_work_id');
    const type = value('connection_type');
    state.connections = state.connections.filter(row => !(row.user_id === user && (!from || row.from_work_id === from) && (!to || row.to_work_id === to) && (!type || row.connection_type === type)));
    return response(null, 204);
  }
  if (method === 'GET' && table === 'archive_items') {
    const filteredUserId = parsed.searchParams.get('user_id')?.replace(/^eq\./, '');
    const filteredWorkId = parsed.searchParams.get('work_id')?.replace(/^eq\./, '');
    return response([...state.archive.values()].filter(item => (!filteredUserId || item.user_id === filteredUserId) && (!filteredWorkId || item.work_id === filteredWorkId)).map(item => ({
      ...item,
      created_at: '2026-09-30T00:00:00.000Z',
      works: state.works.get(item.work_id)
    })));
  }
  if (method === 'GET' && table === 'taste_tags') {
    const filteredUserId = parsed.searchParams.get('user_id')?.replace(/^eq\./, '');
    return response(state.tags.filter(tag => tag.user_id === filteredUserId));
  }
  if (method === 'GET' && table === 'connections') {
    const filteredUserId = parsed.searchParams.get('user_id')?.replace(/^eq\./, '');
    const fromWorkId = parsed.searchParams.get('from_work_id')?.replace(/^eq\./, '');
    const filter = parsed.searchParams.get('connection_type');
    const connectionType = filter?.replace(/^(?:eq|neq)\./, '');
    return response(state.connections.filter(row => row.user_id === filteredUserId && (!fromWorkId || row.from_work_id === fromWorkId) && (!connectionType || (filter.startsWith('neq.') ? row.connection_type !== connectionType : row.connection_type === connectionType))));
  }
  if (method === 'GET' && table === 'recommendation_feedback') {
    const value = key => parsed.searchParams.get(key)?.replace(/^eq\./, '');
    const fromWorkId = value('from_work_id');
    const toWorkId = value('to_work_id');
    const connectionMode = value('connection_mode');
    return response([...state.feedback.values()].filter(row => row.user_id === value('user_id') && (!fromWorkId || row.from_work_id === fromWorkId) && (!toWorkId || row.to_work_id === toWorkId) && (!connectionMode || row.connection_mode === connectionMode)));
  }
  if (method === 'GET' && table === 'works') {
    const id = parsed.searchParams.get('id')?.replace(/^eq\./, '');
    return response([...state.works.values()].filter(work => !id || work.id === id).map(work => ({id: work.id, title: work.title})));
  }
  return response({message: `Unhandled mock request: ${method} ${table}`}, 500);
}

test.before(() => {
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith(env.SUPABASE_URL)) return mockSupabase(url, init);
    if (url === 'https://local-ai.test/v1/chat/completions') {
      const payload=JSON.parse(init.body);state.localAiCalls.push(payload);
      if(state.localAiMode==='error')return response({error:'unavailable'},503);
      const promptPayload=JSON.parse(payload.messages.find(message=>message.role==='user'&&message.content.startsWith('/no_think')).content.replace(/^\/no_think\s*/,'')),isDedupRetry=payload.messages.length>2;
      const description=promptPayload.work.description; const evidence=description.includes('공책')?'공책':description.includes('창문')?'창문':(description.match(/[가-힣]{2,}/u)?.[0]||'창문');
      const content=state.localAiMode==='invalid'
        ? JSON.stringify({intro:'생각하게 하는 작품.',anchorEvidence:evidence,tags:['허용되지 않은 태그']})
        : state.localAiMode==='synopsis'
          ? JSON.stringify({intro:'주인공이 여러 사건을 겪으며 자신의 정체성을 찾아간다. 작품.',anchorEvidence:evidence,tags:[{tag:'기억',score:.88},{tag:'상실',score:.84},{tag:'공간과 경계',score:.76}]})
          : state.localAiMode==='spoiler'
            ? JSON.stringify({intro:'캠코더에 남긴 마지막 메시지가 아버지의 죽음을 미리 말하는 작품.',anchorEvidence:evidence,tags:[{tag:'기억',score:.88},{tag:'상실',score:.84},{tag:'가족',score:.76}]})
            : state.localAiMode==='multiRank'
              ? JSON.stringify({candidates:[{intro:'주인공이 여러 사건을 겪으며 정체성을 찾아가는 작품.',anchorEvidence:'공책'},{intro:'학생이 잃어버린 하루의 무게를 거꾸로 재어 보는 작품.',anchorEvidence:'공책'},{intro:'공책을 펼칠수록 숫자가 줄어드는 순간을 마주하는 작품.',anchorEvidence:'공책'},{intro:'이름을 적는 순간 죽는 공책이 정의감을 죽이기 시작하는 작품.',anchorEvidence:'공책'},{intro:'마지막 유언이 모든 반전을 밝히는 공책의 작품.',anchorEvidence:'공책'}],tags:[{tag:'정의와 죄책감',score:.88},{tag:'권력과 통제',score:.84},{tag:'존재와 죽음',score:.76}]})
            : state.localAiMode==='duplicate'||(state.localAiMode==='duplicateThenPreferred'&&!isDedupRetry)
              ? JSON.stringify({intro:state.localAiDuplicateText,anchorEvidence:evidence,tags:[{tag:'기억',score:.88},{tag:'상실',score:.84},{tag:'공간과 경계',score:.76}]})
              : state.localAiMode==='preferred'||state.localAiMode==='duplicateThenPreferred'
                ? JSON.stringify({intro:'이름을 적는 순간 죽는 공책이 정의감을 죽이기 시작하는 작품.',anchorEvidence:evidence,tags:[{tag:'정의와 죄책감',score:.88},{tag:'권력과 통제',score:.84},{tag:'존재와 죽음',score:.76}]})
          : JSON.stringify({intro:evidence==='창문'?'닫힌 방의 창문 하나로 기억과 상실의 거리를 재어 보는 작품.':evidence+' 한 조각으로 아무도 보지 못한 하루의 무게를 재어 보는 작품.',anchorEvidence:evidence,tags:[{tag:'기억',score:.88},{tag:'상실',score:.84},{tag:'공간과 경계',score:.76}]});
      return response({choices:[{message:{content}}]});
    }
    if (url === 'https://alerts.test/health') {state.webhookCalls.push(JSON.parse(init.body));return response({ok:true});}
    if (state.failProviders) throw new Error(`Provider unavailable: ${url}`);
    if (url.startsWith('https://api.themoviedb.org/3/search/movie')) {
      const query = new URL(url).searchParams.get('query');
      if (query === '멜랑콜리아') return response({results: []});
      return response({results: [{id: 496243, poster_path: '/default.jpg'}]});
    }
    if (url.startsWith('https://api.themoviedb.org/3/search/multi')) {
      const query = new URL(url).searchParams.get('query');
      if (query === 'Fallback Anime') return response({results: [
        {id: 777, media_type: 'tv', name: '대체 애니', original_name: 'Fallback Anime', first_air_date: '2024-01-01', original_language: 'ja', genre_ids: [16], poster_path: '/fallback-anime.jpg', popularity: 80}
      ]});
      if (query === '동일 제목') return response({results: [
        {id: 10, media_type: 'movie', title: '동일 제목', original_title: 'Same Title', release_date: '1995-01-01', overview: '원작'},
        {id: 20, media_type: 'movie', title: '동일 제목', original_title: 'Same Title', release_date: '2015-01-01', overview: '리메이크'},
        {id: 30, media_type: 'tv', name: '동일 제목', original_name: 'Same Title', first_air_date: '2015-01-01', overview: 'TV판'}
      ]});
      return response({results: []});
    }
    if (url.startsWith('https://api.themoviedb.org/3/movie/496243/images')) {
      return response({posters: [
        {file_path: '/english.jpg', iso_639_1: 'en', height: 1500, vote_average: 9, vote_count: 100},
        {file_path: '/korean.jpg', iso_639_1: 'ko', height: 3000, vote_average: 8, vote_count: 80}
      ]});
    }
    if (url.startsWith('https://www.googleapis.com/books/v1/volumes')) {
      const query = new URL(url).searchParams.get('q') || '';
      if (query === '퍼펙트 데이즈') return response({items: [{id: 'perfect-days-book', volumeInfo: {title: '퍼펙트 데이즈', authors: ['동명 저자'], publisher: '일반출판사', publishedDate: '2024', imageLinks: {large: 'http://books.test/perfect-days.jpg'}}}]});
      if (query === '기생수') return response({items: [
        {id: 'parasite-16', volumeInfo: {title: '기생수 16(완결)', authors: ['Hitoshi Iwaaki'], publishedDate: '2016', language: 'ko', categories: ['Comics & Graphic Novels'], imageLinks: {large: 'http://books.test/parasite-16.jpg'}}},
        {id: 'parasite-12', volumeInfo: {title: '기생수 12', authors: ['Hitoshi Iwaaki'], publishedDate: '2016', language: 'ko', categories: ['Comics & Graphic Novels'], imageLinks: {large: 'http://books.test/parasite-12.jpg'}}},
        {id: 'parasite-set', volumeInfo: {title: '[세트] 기생수 (전16권/완결)', authors: ['Hitoshi Iwaaki'], publishedDate: '2016', language: 'ko', categories: ['Comics & Graphic Novels'], imageLinks: {large: 'http://books.test/parasite-set.jpg'}}},
        {id: 'parasite-reversi', volumeInfo: {title: '기생수 리버시. 3', authors: ['Hitoshi Iwaaki'], publishedDate: '2021', language: 'ko', categories: ['Comics & Graphic Novels'], imageLinks: {large: 'http://books.test/reversi.jpg'}}}
      ]});
      if (query === '강철의 연금술사') return response({items: [
        {id: 'fma-base', volumeInfo: {title: '강철의 연금술사 1', authors: ['Hiromu Arakawa'], publishedDate: '2005', language: 'ko', categories: ['Comics & Graphic Novels'], imageLinks: {large: 'http://books.test/fma-1.jpg'}}},
        {id: 'fma-perfect', volumeInfo: {title: '강철의 연금술사. 11(완전판)', authors: ['Hiromu Arakawa'], publishedDate: '2013', language: 'ko', categories: ['Comics & Graphic Novels'], imageLinks: {large: 'http://books.test/fma-perfect.jpg'}}},
        {id: 'fma-limited', volumeInfo: {title: '강철의 연금술사. 13(초회한정특별판)', authors: ['Hiromu Arakawa'], publishedDate: '2006', language: 'ko', categories: ['Comics & Graphic Novels'], imageLinks: {large: 'http://books.test/fma-limited.jpg'}}},
        {id: 'fma-omake', volumeInfo: {title: '강철의 연금술사 4컷만화', authors: ['Hiromu Arakawa'], publishedDate: '2019', language: 'ko', categories: ['Comics & Graphic Novels'], imageLinks: {large: 'http://books.test/fma-omake.jpg'}}}
      ]});
      return response({items: [
        {id: 'ordinary', volumeInfo: {title: '기억의 책', authors: ['작가'], language: 'ko', publisher: '일반출판사', imageLinks: {thumbnail: 'http://books.test/ordinary.jpg'}}},
        {id: 'literary', volumeInfo: {title: '기억의 책', authors: ['작가'], language: 'ko', publisher: '민음사', industryIdentifiers: [{type: 'ISBN_13', identifier: '9780000000001'}], imageLinks: {large: 'http://books.test/literary.jpg?zoom=1'}}},
        {id: 'web-novel', volumeInfo: {title: '기억의 웹소설', authors: ['작가'], language: 'ko', publisher: '가상출판사', categories: ['웹소설'], imageLinks: {large: 'http://books.test/web-novel.jpg'}}},
        {id: 'study-book', volumeInfo: {title: '서울대 교수와 함께하는 10대를 위한 교양 수업 7', authors: ['홍성욱'], language: 'ko', publisher: '올리볼로', publishedDate: '2024', categories: ['Juvenile Nonfiction'], imageLinks: {large: 'http://books.test/study-book.jpg'}}},
        {id: 'no-publisher', volumeInfo: {title: '출판 정보 없는 책', authors: ['작가'], language: 'ko', imageLinks: {large: 'http://books.test/no-publisher.jpg'}}}
      ]});
    }
    if (url.startsWith('https://openlibrary.org/')) {
      if (['기생수', '강철의 연금술사'].includes(new URL(url).searchParams.get('q') || '')) return response({docs: []});
      return response({docs: [{key: '/works/OL1W', title: '기억의 책', author_name: ['작가'], first_publish_year: 2020, subject: ['Memory'], publisher: ['문학동네', '민음사'], language: ['kor']}]});
    }
    if (url.startsWith('https://ko.wikipedia.org/w/api.php')) {
      const title = new URL(url).searchParams.get('gpssearch');
      if (title === '퍼펙트 데이즈') return response({query: {pages: [{pageid: 300, title: '퍼펙트 데이즈', terms: {description: ['빔 벤더스가 감독한 2023년 영화']}, original: {source: 'https://upload.wikimedia.org/perfect-days-poster.jpg'}}]}});
      if (title === '기생수') return response({query: {pages: [{pageid: 100, title: '기생수', terms: {description: ['일본의 만화 작품']}, original: {source: 'http://upload.wikimedia.org/parasyte-volume-1.jpg'}}]}});
      if (title === '강철의 연금술사') return response({query: {pages: [{pageid: 200, title: '강철의 연금술사', terms: {description: ['일본의 만화 작품']}, original: {source: 'https://upload.wikimedia.org/fma-volume-1.jpg'}}]}});
      return response({query: {pages: []}});
    }
    if (url === 'https://graphql.anilist.co') {
      const search = JSON.parse(init.body).variables.search;
      if (search === 'Fallback Anime') return response({error: 'temporarily unavailable'}, 503);
      if (search === '건버스터') return response({data: {Page: {media: []}}});
      if (search === 'Top wo Nerae! Gunbuster') return response({data: {Page: {media: [{id: 949, title: {userPreferred: 'Gunbuster', native: 'トップをねらえ!'}, description: '우주와 성장', startDate: {year: 1988}, coverImage: {extraLarge: 'https://images.test/gunbuster.jpg'}, genres: ['Drama'], tags: [], staff: {nodes: []}}]}}});
      if (search === '기생수') return response({data: {Page: {media: [{id: 20623, title: {userPreferred: '기생수', native: '寄生獣 セイの格率'}, description: '기생 생물과 인간의 공존', startDate: {year: 2014}, coverImage: {extraLarge: 'https://images.test/parasyte-anime.jpg'}, genres: ['Action', 'Horror'], tags: [], staff: {nodes: []}}]}}});
      if (search === '강철의 연금술사') return response({data: {Page: {media: [{id: 121, title: {userPreferred: '강철의 연금술사', native: '鋼の錬金術師'}, description: '두 형제의 연금술 여정', startDate: {year: 2003}, coverImage: {extraLarge: 'https://images.test/fma-anime.jpg'}, genres: ['Action', 'Adventure'], tags: [], staff: {nodes: []}}]}}});
      return response({data: {Page: {media: [{id: 1, title: {userPreferred: '별의 아이', native: '星の子'}, description: '우주와 가족', startDate: {year: 2021}, coverImage: {}, genres: ['Drama'], tags: [], staff: {nodes: []}}]}}});
    }
    if (url.startsWith('https://www.wikidata.org/w/api.php')) {
      const request = new URL(url);
      if (request.searchParams.get('action') === 'wbsearchentities') {
        if (request.searchParams.get('search') === '퍼펙트 데이즈') return response({search: [{id: 'Q119857233', label: '퍼펙트 데이즈', description: '빔 벤더스가 감독한 2023년 영화'}]});
        const id = request.searchParams.get('search') === '다른 책' ? 'Q999' : 'Q100';
        return response({search: [{id}]});
      }
      const ids = request.searchParams.get('ids') || '';
      if (ids.includes('Q200') || ids.includes('Q300')) return response({entities: {
        Q200: {labels: {ko: {value: '부커상'}}},
        Q300: {labels: {ko: {value: '대한민국'}}}
      }});
      if (ids === 'Q999') return response({entities: {Q999: {
        id: 'Q999', labels: {ko: {value: '전혀 다른 작품'}}, descriptions: {ko: {value: '1990년 영화'}}, claims: {
          P577: [{rank: 'normal', mainsnak: {datavalue: {value: {time: '+1990-01-01T00:00:00Z'}}}}]
        }
      }}});
      return response({entities: {Q100: {
        id: 'Q100', labels: {ko: {value: '기억의 책'}, en: {value: 'The Book of Memory'}}, aliases: {en: [{value: 'Book of Memory'}]}, descriptions: {ko: {value: '2020년 소설'}}, claims: {
          P166: [{rank: 'normal', mainsnak: {datavalue: {value: {id: 'Q200'}}}}, {rank: 'normal', mainsnak: {datavalue: {value: {id: 'Q201'}}}}],
          P495: [{rank: 'normal', mainsnak: {datavalue: {value: {id: 'Q300'}}}}],
          P577: [{rank: 'normal', mainsnak: {datavalue: {value: {time: '+2020-01-01T00:00:00Z'}}}}]
        }
      }}});
    }
    throw new Error(`Unexpected external request: ${url}`);
  };
});

test.beforeEach(() => {
  state.works.clear();
  state.archive.clear();
  state.tags = [];
  state.connections = [];
  state.feedback.clear();
  state.metadataReports = [];
  state.metadataChanges = [];
  state.healthChecks = [];
  state.healthAlerts = [];
  state.webhookCalls = [];
  state.profileWrites = 0;
  state.backfillCalls = 0;
  state.failProfiles = false;
  state.failHealth = false;
  state.failProviders = false;
  state.localAiMode = 'valid';
  state.localAiDuplicateText = '';
  state.localAiCalls = [];
  state.aiAbRuns = [{id:1,name:'approved test',model:'local-test',target_work_count:40,status:'promoted',min_pass_rate:.8,max_spoilers:0,min_preference_uplift:.05,created_at:'2026-10-01T00:00:00Z',promoted_at:'2026-10-02T00:00:00Z'}];
  state.aiAbItems = [];
  state.aiAbReviews = [];
  state.cronRetentionRuns = [];
  state.cronMetricPrunes = 0;
  state.rateBuckets.clear();
});

test.after(() => {
  globalThis.fetch = originalFetch;
});

test('health reports free providers and configured persistence', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/health'), env);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(result.headers.get('x-frame-options'), 'DENY');
  assert.match(result.headers.get('x-request-id'), /^[a-f0-9-]{36}$/);
  assert.match(result.headers.get('server-timing'), /^app;dur=\d+\.\d$/);
  const data = await result.json();
  assert.equal(data.ok, true);
  assert.equal(data.runtime, 'production-hardening-v1');
  assert.equal(data.sources.openLibrary, true);
  assert.equal(data.sources.aniList, true);
  assert.equal(data.sources.supabase, true);
  assert.equal(data.sources.wikidata, true);
  assert.equal(data.sources.culturalContext, 'wikidata-authority-catalog-v2');
  assert.equal(data.sources.publisherEngine, 'korean-editions-v1');
  assert.equal(data.sources.editorialEngine, 'curated-metadata-editorial-v2');
  assert.equal(data.sources.artworkEngine, 'official-artwork-ranking-v2');
  assert.deepEqual(data.sources.awardCatalog, {literature: 10, film: 12, animation: 7});
  assert.equal(data.sources.tasteEngine, 'taste-profile-feedback-v2');
  assert.equal(data.sources.recommendationEngine, 'pgvector-catalog-feedback-v1');
  assert.equal(data.sources.archiveEngine, 'archive-management-v1');
  assert.equal(data.sources.catalogDimensions, 25);
  const configResponse=await worker.fetch(new Request('https://site.test/api/auth-config'),{...env,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'}),config=await configResponse.json();
  assert.equal(configResponse.status,200);assert.equal(config.publishableKey,'sb_publishable_test');assert.equal(config.supabaseUrl,env.SUPABASE_URL);assert.equal(JSON.stringify(config).includes(env.SUPABASE_SERVICE_ROLE_KEY),false);
  const secureEnv={...env,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',TRUST_SITES_IDENTITY_HEADERS:'false'};
  const spoofed=await worker.fetch(new Request('https://site.test/api/archive',{headers}),secureEnv);
  assert.equal(spoofed.status,401);
  const verified=await worker.fetch(new Request('https://site.test/api/archive',{headers:{authorization:'Bearer valid-test-token'}}),secureEnv);
  assert.equal(verified.status,200);assert.deepEqual((await verified.json()).items,[]);
  const session=await worker.fetch(new Request('https://site.test/api/auth-session',{headers:{authorization:'Bearer valid-test-token'}}),secureEnv);
  assert.equal(session.status,200);assert.deepEqual(await session.json(),{user:{id:userId,email:'reader@example.com'},canReview:false});
  const reviewerEnv={...secureEnv,METADATA_REVIEWER_IDS:userId};
  const reviewerSession=await worker.fetch(new Request('https://site.test/api/auth-session',{headers:{authorization:'Bearer valid-test-token'}}),reviewerEnv);
  assert.equal((await reviewerSession.json()).canReview,true);
  const forgedSession=await worker.fetch(new Request('https://site.test/api/auth-session',{headers}),reviewerEnv);
  assert.equal(forgedSession.status,401);
});

test('deep health verifies Supabase and pgvector without exposing it publicly', async () => {
  const anonymous = await worker.fetch(new Request('https://site.test/api/health/deep'), env);
  assert.equal(anonymous.status, 401);
  const ordinary = await worker.fetch(new Request('https://site.test/api/health/deep', {headers}), env);
  assert.equal(ordinary.status, 403);

  const reviewerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const reviewerEnv = {...env, METADATA_REVIEWER_IDS: reviewerId};
  const reviewerHeaders = {'oai-authenticated-user-id': reviewerId};
  const healthy = await worker.fetch(new Request('https://site.test/api/health/deep', {headers: reviewerHeaders}), reviewerEnv);
  assert.equal(healthy.status, 200);
  const data = await healthy.json();
  assert.equal(data.ok, true);
  assert.equal(data.status, 'ready');
  assert.deepEqual(data.checks, {database: true, pgvector: true, catalogReadable: true, vectorRpcReadable: true});
  assert.deepEqual(data.providers, {openLibrary: 'ok', aniList: 'ok', tmdb: 'not_configured', googleBooks: 'not_configured'});
  assert.equal(data.traffic.windowMinutes, 5);
  assert.equal(typeof data.traffic.errorRate, 'number');
  assert.equal(data.history.available, true);
  assert.equal(data.history.total, 1);
  assert.equal(data.history.consecutiveIssues, 0);
  assert.deepEqual(data.alerts, {available:true,total:0,pending:0,failed:0,open:0,resolved:0,unacknowledged:0,items:[]});
  assert.equal(data.dimensions, 25);
  assert.equal(typeof data.latencyMs, 'number');

  state.failHealth = true;
  const degraded = await worker.fetch(new Request('https://site.test/api/health/deep', {headers: reviewerHeaders}), reviewerEnv);
  assert.equal(degraded.status, 503);
  const degradedData = await degraded.json();
  assert.equal(degradedData.ok, false);
  assert.equal(degradedData.status, 'degraded');
  assert.deepEqual(degradedData.checks, {database: false, pgvector: false, catalogReadable: false, vectorRpcReadable: false});
  assert.equal('error' in degradedData, false);
});

test('reviewer health dashboard exposes sanitized durable alert history', async () => {
  const reviewerId='abababab-abab-4bab-8bab-abababababab',reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.healthAlerts.push({id:17,kind:'sustained_warning',status:'warning',message:'외부 제공처 점검 필요',details:{private:'not exposed'},delivery_attempts:2,delivered_at:null,last_delivery_error:'secret webhook response',created_at:'2026-10-19T12:56:21.000Z'});
  const result=await worker.fetch(new Request('https://site.test/api/health/deep',{headers:{'oai-authenticated-user-id':reviewerId}}),reviewerEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.equal(data.alerts.total,1);
  assert.equal(data.alerts.failed,1);
  assert.deepEqual(data.alerts.items[0],{id:17,kind:'sustained_warning',status:'warning',message:'외부 제공처 점검 필요',deliveryStatus:'failed',attempts:2,createdAt:'2026-10-19T12:56:21.000Z',deliveredAt:null,acknowledged:false,acknowledgedAt:null,acknowledgementNote:null,resolved:false,resolvedAt:null,resolutionSummary:null,actions:[]});
  assert.equal(JSON.stringify(data).includes('secret webhook response'),false);
  assert.equal(JSON.stringify(data).includes('not exposed'),false);
});

test('only reviewers can acknowledge an operational alert with an audited resolution note',async()=>{
  const reviewerId='acacacac-acac-4cac-8cac-acacacacacac',reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId},reviewerHeaders={'oai-authenticated-user-id':reviewerId,'content-type':'application/json'};
  state.healthAlerts.push({id:23,kind:'service_degraded',status:'degraded',message:'데이터베이스 점검 필요',delivery_attempts:1,delivered_at:null,last_delivery_error:null,created_at:'2026-10-19T13:00:00.000Z',acknowledged_at:null,acknowledged_by:null,resolution_note:null});
  const body=JSON.stringify({confirmation:'ACKNOWLEDGE_ALERT',note:'데이터베이스 연결을 확인하고 정상화를 검증함'});
  const anonymous=await worker.fetch(new Request('https://site.test/api/health/alerts/23',{method:'PATCH',headers:{'content-type':'application/json'},body}),reviewerEnv);
  assert.equal(anonymous.status,401);
  const ordinary=await worker.fetch(new Request('https://site.test/api/health/alerts/23',{method:'PATCH',headers:{'oai-authenticated-user-id':'adadadad-adad-4dad-8dad-adadadadadad','content-type':'application/json'},body}),reviewerEnv);
  assert.equal(ordinary.status,403);
  const invalid=await worker.fetch(new Request('https://site.test/api/health/alerts/23',{method:'PATCH',headers:reviewerHeaders,body:JSON.stringify({confirmation:'ACKNOWLEDGE_ALERT',note:'짧음'})}),reviewerEnv);
  assert.equal(invalid.status,400);
  const result=await worker.fetch(new Request('https://site.test/api/health/alerts/23',{method:'PATCH',headers:reviewerHeaders,body}),reviewerEnv),data=await result.json();
  assert.equal(result.status,200);assert.equal(data.action,'acknowledged');assert.equal(state.healthAlerts.find(item=>item.id===23).acknowledged_by,reviewerId);
  const duplicate=await worker.fetch(new Request('https://site.test/api/health/alerts/23',{method:'PATCH',headers:reviewerHeaders,body}),reviewerEnv);
  assert.equal(duplicate.status,409);
  state.healthAlerts=state.healthAlerts.filter(item=>item.id!==23);
  state.healthAlertActions=state.healthAlertActions.filter(item=>item.health_alert_event_id!==23);
});

test('reviewers can resolve and reopen acknowledged incidents while preserving action history',async()=>{
  const reviewerId='aeaeaeae-aeae-4eae-8eae-aeaeaeaeaeae',reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId},reviewerHeaders={'oai-authenticated-user-id':reviewerId,'content-type':'application/json'};
  state.healthAlerts.push({id:24,kind:'service_degraded',status:'degraded',message:'외부 제공처 장애',delivery_attempts:1,delivered_at:null,last_delivery_error:null,created_at:'2026-10-19T14:00:00.000Z',acknowledged_at:'2026-10-19T14:05:00.000Z',acknowledged_by:reviewerId,resolution_note:'장애 범위와 원인을 확인함',resolved_at:null,resolved_by:null,resolution_summary:null});
  let result=await worker.fetch(new Request('https://site.test/api/health/alerts/24',{method:'PATCH',headers:reviewerHeaders,body:JSON.stringify({action:'resolve',confirmation:'RESOLVE_ALERT',note:'외부 제공처 복구와 정상 응답을 확인함'})}),reviewerEnv),data=await result.json();
  assert.equal(result.status,200);assert.equal(data.action,'resolved');assert.ok(state.healthAlerts.find(item=>item.id===24).resolved_at);
  result=await worker.fetch(new Request('https://site.test/api/health/deep',{headers:{'oai-authenticated-user-id':reviewerId}}),reviewerEnv);data=await result.json();
  const resolved=data.alerts.items.find(item=>item.id===24);assert.equal(resolved.resolved,true);assert.equal(resolved.resolutionSummary,'외부 제공처 복구와 정상 응답을 확인함');assert.equal(resolved.actions[0].action,'resolved');assert.equal(JSON.stringify(resolved).includes(reviewerId),false);
  result=await worker.fetch(new Request('https://site.test/api/health/alerts/24',{method:'PATCH',headers:reviewerHeaders,body:JSON.stringify({action:'reopen',confirmation:'REOPEN_ALERT',note:'동일 장애가 재발해 추가 대응이 필요함'})}),reviewerEnv);data=await result.json();
  assert.equal(result.status,200);assert.equal(data.action,'reopened');const reopened=state.healthAlerts.find(item=>item.id===24);assert.equal(reopened.resolved_at,null);assert.equal(reopened.acknowledged_at,null);
  state.healthAlerts=state.healthAlerts.filter(item=>item.id!==24);state.healthAlertActions=state.healthAlertActions.filter(item=>item.health_alert_event_id!==24);
});

test('deep health reports provider outages as warnings while core services stay ready', async () => {
  const reviewerId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', reviewerEnv = {...env, METADATA_REVIEWER_IDS: reviewerId};
  state.failProviders = true;
  const result = await worker.fetch(new Request('https://site.test/api/health/deep', {headers: {'oai-authenticated-user-id': reviewerId}}), reviewerEnv);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.ok, true);
  assert.equal(data.status, 'warning');
  assert.equal(data.checks.database, true);
  assert.equal(data.checks.pgvector, true);
  assert.equal(data.providers.openLibrary, 'error');
  assert.equal(data.providers.aniList, 'error');
  assert.equal(data.history.available, true);
  assert.equal(data.history.consecutiveIssues, 1);
  assert.equal('error' in data, false);
});

test('Vercel Cron requires its bearer secret and runs health plus both retention jobs', async () => {
  const monitorEnv={...env,CRON_SECRET:'cron-secret',HEALTH_ALERT_WEBHOOK_URL:'https://alerts.test/health'};
  const denied=await worker.fetch(new Request('https://site.test/api/cron-health'),monitorEnv);
  assert.equal(denied.status,401);
  state.failProviders=true;
  for(let index=0;index<3;index++){
    const result=await worker.fetch(new Request('https://site.test/api/cron-health',{headers:{authorization:'Bearer cron-secret'}}),monitorEnv);
    assert.equal(result.status,200);
  }
  assert.equal(state.healthChecks.length,3);
  assert.equal(state.healthAlerts.length,1);
  assert.equal(state.healthAlerts[0].kind,'sustained_warning');
  assert.ok(state.healthAlerts[0].delivered_at);
  assert.equal(state.webhookCalls.length,1);
  assert.match(state.webhookCalls[0].text,/3회 연속/);
  const retention=await worker.fetch(new Request('https://site.test/api/cron-retention',{headers:{authorization:'Bearer cron-secret'}}),monitorEnv);
  assert.equal(retention.status,200);assert.equal(state.cronRetentionRuns.length,1);
  const metrics=await worker.fetch(new Request('https://site.test/api/cron-recommendation-metrics',{headers:{authorization:'Bearer cron-secret'}}),monitorEnv);
  assert.equal(metrics.status,200);assert.equal(state.cronMetricPrunes,1);
  const wrongMethod=await worker.fetch(new Request('https://site.test/api/cron-retention',{method:'POST',headers:{authorization:'Bearer cron-secret'}}),monitorEnv);
  assert.equal(wrongMethod.status,405);
});

test('API routing distinguishes missing paths and unsupported methods', async () => {
  const missing = await worker.fetch(new Request('https://site.test/api/does-not-exist'), env);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), {error: 'API 경로를 찾을 수 없습니다.'});

  const unsupported = await worker.fetch(new Request('https://site.test/api/search', {method: 'POST'}), env);
  assert.equal(unsupported.status, 405);
  assert.equal(unsupported.headers.get('allow'), 'GET');
  assert.deepEqual(await unsupported.json(), {error: '지원하지 않는 요청 방식입니다.', allowed: ['GET']});
});

test('public metadata is cacheable while personal data remains private', async () => {
  const searchResult = await worker.fetch(new Request('https://site.test/api/search?q=기억'), env);
  assert.equal(searchResult.status, 200);
  assert.equal(searchResult.headers.get('cache-control'), 'public, max-age=300, stale-while-revalidate=600');
  assert.equal(searchResult.headers.get('vary'), 'Accept-Encoding');

  const archiveResult = await worker.fetch(new Request('https://site.test/api/archive', {headers}), env);
  assert.equal(archiveResult.status, 200);
  assert.equal(archiveResult.headers.get('cache-control'), 'no-store');
});

test('mutation guard rejects cross-origin and oversized requests', async () => {
  const crossOrigin = await worker.fetch(new Request('https://site.test/api/archive', {
    method: 'POST', headers: {...headers, origin: 'https://evil.example', 'content-type': 'application/json'}, body: '{}'
  }), env);
  assert.equal(crossOrigin.status, 403);
  assert.deepEqual(await crossOrigin.json(), {error: '허용되지 않은 출처의 요청입니다.'});

  const oversized = await worker.fetch(new Request('https://site.test/api/archive', {
    method: 'POST', headers: {...headers, origin: 'https://site.test', 'content-type': 'application/json', 'content-length': '262145'}, body: '{}'
  }), env);
  assert.equal(oversized.status, 413);
  assert.deepEqual(await oversized.json(), {error: '요청 데이터가 너무 큽니다.'});
});

test('mutation rate limit returns a retry window', async () => {
  let result;
  for (let index = 0; index < 31; index++) result = await worker.fetch(new Request('https://site.test/api/does-not-exist', {
    method: 'POST', headers: {'cf-connecting-ip': '203.0.113.27', origin: 'https://site.test', 'content-type': 'application/json'}, body: '{}'
  }), env);
  assert.equal(result.status, 429);
  assert.match(result.headers.get('retry-after'), /^\d+$/);
  assert.equal(result.headers.get('x-ratelimit-policy'), 'distributed');
  assert.equal(result.headers.get('x-ratelimit-remaining'), '0');
  assert.equal((await result.json()).retryAfter > 0, true);
});

test('distributed rate limits partition reads, writes, and endpoint routes without storing raw identities', async () => {
  const identity='198.51.100.88',before=new Set(state.rateBuckets.keys());
  const search=await worker.fetch(new Request('https://site.test/api/search?q=memory',{headers:{'cf-connecting-ip':identity}}),env);
  const health=await worker.fetch(new Request('https://site.test/api/health',{headers:{'cf-connecting-ip':identity}}),env);
  const write=await worker.fetch(new Request('https://site.test/api/unknown',{method:'POST',headers:{'cf-connecting-ip':identity,origin:'https://site.test'},body:'{}'}),env);
  assert.equal(search.headers.get('x-ratelimit-policy'),'distributed');
  assert.equal(search.headers.get('x-ratelimit-limit'),'180');
  assert.equal(write.headers.get('x-ratelimit-limit'),'30');
  const created=[...state.rateBuckets.keys()].filter(key=>!before.has(key));
  assert.equal(created.length,3);
  for(const key of created){assert.match(key,/^[a-f0-9]{64}$/);assert.equal(key.includes(identity),false)}
  assert.equal(health.status,200);
});

test('artwork chooses a high resolution Korean official film poster', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/artwork?title=%EA%B8%B0%EC%83%9D%EC%B6%A9&mediaType=FILM'), {...env, TMDB_READ_TOKEN: 'test-token'});
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.posterUrl, 'https://image.tmdb.org/t/p/original/korean.jpg');
  assert.equal(data.source, 'TMDB');
  assert.equal(data.kind, 'official-poster');
  assert.equal(data.alternatives.length, 1);
});

test('film artwork prefers an original title for provider matching', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/artwork?title=%EB%A9%9C%EB%9E%91%EC%BD%9C%EB%A6%AC%EC%95%84&originalTitle=Melancholia&mediaType=FILM'), {...env, TMDB_READ_TOKEN: 'test-token'});
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.posterUrl, 'https://image.tmdb.org/t/p/original/korean.jpg');
});

test('artwork prefers a documented Korean literary edition for books', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/artwork?title=%EA%B8%B0%EC%96%B5%EC%9D%98%20%EC%B1%85&creator=%EC%9E%91%EA%B0%80&mediaType=BOOK'), {...env, GOOGLE_BOOKS_API_KEY: 'test-key'});
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.posterUrl, 'https://books.test/literary.jpg?zoom=1');
  assert.equal(data.publisher, '민음사');
  assert.equal(data.isbn, '9780000000001');
  assert.match(data.note, /번역의 질/);
});

test('anime artwork uses the original title when the Korean title is not indexed', async () => {
  const result = await worker.fetch(new Request("https://site.test/api/artwork?title=%EA%B1%B4%EB%B2%84%EC%8A%A4%ED%84%B0&originalTitle=Top%20wo%20Nerae%21%20Gunbuster&mediaType=ANIME"), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.posterUrl, 'https://images.test/gunbuster.jpg');
  assert.equal(data.source, 'AniList');
});

test('anime artwork falls back from AniList to an identity-matched TMDB poster', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/artwork?title=%EB%8C%80%EC%B2%B4%20%EC%95%A0%EB%8B%88&originalTitle=Fallback%20Anime&mediaType=ANIME'), {...env, TMDB_READ_TOKEN: 'test-token'});
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.posterUrl, 'https://image.tmdb.org/t/p/original/fallback-anime.jpg');
  assert.equal(data.source, 'TMDB');
  assert.deepEqual(data.fallbackChain, ['AniList', 'TMDB', 'Wikipedia']);
});

test('cultural context enriches a verified work with Wikidata awards and country', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/cultural-context?title=%EA%B8%B0%EC%96%B5%EC%9D%98%20%EC%B1%85&year=2020&mediaType=BOOK'), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.matched, true);
  assert.equal(data.entityId, 'Q100');
  assert.equal(data.confidence, 1);
  assert.deepEqual(data.awards, [{id: 'Q200', label: '부커상', canonical: 'Booker Prize', tier: 'top'}]);
  assert.equal(data.excludedAwardCount, 1);
  assert.equal(data.catalogVersion, 2);
  assert.deepEqual(data.countries, [{id: 'Q300', label: '대한민국'}]);
  assert.equal(data.properties.awards, 'P166');
  assert.equal(data.properties.countries, 'P495');
  assert.deepEqual(data.awardCatalog, {literature: 10, film: 12, animation: 7});
});

test('book publishers returns deduplicated Korean edition publishers', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/book-publishers?title=%EA%B8%B0%EC%96%B5%EC%9D%98%20%EC%B1%85&creator=%EC%9E%91%EA%B0%80'), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.deepEqual(data.publishers, [
    {name: '문학동네', sources: ['Open Library']},
    {name: '민음사', sources: ['Open Library']}
  ]);
  assert.equal(data.language, 'ko');
});

test('editorial intro does not publish a generic draft as a work-specific review', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/editorial-intro', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({work: {
      id: 'book:memory', title: '기억의 책', creator: '작가', mediaType: 'BOOK',
      description: '잃어버린 기억과 가족의 상실을 따라가는 소설', tags: ['기억', '상실']
    }})
  }), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.text, null);
  assert.equal(data.controlText, '잃어버린 것을 붙잡으려는 마음을 기억이 스스로를 배반하는 순간까지 밀어붙인 작품.');
  assert.equal(data.engine, 'metadata-editorial-v2');
  assert.equal(data.cost, 'free');
});

test('editorial intro loads the saved line only for the matching reviewed identity', async () => {
  const id='film:stored-editorial';
  const line='닫힌 문을 사이에 두고 같은 소리를 완전히 다르게 듣는 작품.';
  state.works.set(id,{id,title:'문 앞의 소리',media_type:'FILM',release_year:2005,
    catalog_status:'verified',editorial_intro:line});
  const request=work=>worker.fetch(new Request('https://site.test/api/editorial-intro',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work})
  }),env).then(response=>response.json());
  const work={id,title:'문 앞의 소리',mediaType:'FILM',year:2005};
  assert.equal((await request(work)).text,line);
  assert.equal((await request({...work,year:2025})).text,null);
  assert.equal((await request({...work,mediaType:'TV'})).text,null);
  assert.equal((await request({...work,title:'다른 작품'})).text,null);
});

test('editorial intro preserves the curated Evangelion hook', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/editorial-intro', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({work: {
      id: 'anilist:30', title: '신세기 에반게리온', creator: '안노 히데아키', mediaType: 'ANIME'
    }})
  }), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.text, '고슴도치의 딜레마를 세계의 종말까지 밀어붙인 작품.');
  assert.equal(data.engine, 'curated-editorial-v2');
});

test('a three-star reviewed line becomes the canonical editorial intro', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/editorial-intro', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({work: {
      id: 'anilist:1535', title: '데스노트', creator: '아라키 테츠로', mediaType: 'ANIME'
    }})
  }), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.text, '이름을 적는 순간 죽는 공책이 정의감을 죽이기 시작하는 작품.');
  assert.equal(data.engine, 'curated-editorial-v2');
});

test('curated editorial hooks never leak into a same-title different medium', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/editorial-intro', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({work: {
      id: 'book:perfect-blue', title: '퍼펙트 블루', creator: '미야베 미유키', mediaType: 'BOOK'
    }})
  }), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.notEqual(data.text, '스타의 얼굴을 여러 거울에 깨뜨려 진짜 내가 어느 조각인지 묻는 작품.');
  assert.equal(data.engine, 'metadata-editorial-v2');
});

test('optional local AI accepts only zero-cost quality-gated public metadata', async () => {
  const aiEnv={...env,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'local-test',LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions'};
  const result=await worker.fetch(new Request('https://site.test/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work:{id:'book:ai-quality',title:'기억의 방',creator:'작가',mediaType:'BOOK',description:'닫힌 방의 창문에서 잃어버린 가족의 기억을 복원하는 소설',tags:['기억','상실']}})}),aiEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.equal(data.engine,'local-ai-editorial-v8');
  assert.equal(data.cost,'free-local');
  assert.equal(data.guardrails.personalDataSent,false);
  assert.equal(data.guardrails.aiOutcome,'accepted');
  assert.match(data.text,/작품\.$/);
  assert.equal(state.localAiCalls.length,1);
  const sent=JSON.stringify(state.localAiCalls[0]);
  assert.doesNotMatch(sent,/reader@example\.com|좋아서 저장한 개인 감상/);
});

test('optional local AI rejects unsafe output and preserves the deterministic fallback', async () => {
  state.localAiMode='invalid';
  const aiEnv={...env,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'local-invalid',LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions'};
  const result=await worker.fetch(new Request('https://site.test/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work:{id:'book:ai-invalid',title:'낯선 기억',creator:'작가',mediaType:'BOOK',description:'기억과 상실을 다룬 소설',tags:['기억','상실']}})}),aiEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.equal(data.engine,'metadata-editorial-v2');
  assert.equal(data.cost,'free');
  assert.equal(data.guardrails.fallback,true);
  assert.equal(data.guardrails.aiOutcome,'quality_gate_rejected');
  assert.equal(typeof data.controlText,'string');
});

test('personal editorial gate rejects synopsis copy learned from 80 reviews', async () => {
  state.localAiMode='synopsis';
  const aiEnv={...env,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'local-synopsis',LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions'};
  const result=await worker.fetch(new Request('https://site.test/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work:{id:'film:synopsis',title:'경계의 방',creator:'감독',mediaType:'FILM',description:'닫힌 방에서 기억을 잃은 인물이 가족의 흔적을 찾는다',tags:['기억','상실']}})}),aiEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.equal(data.engine,'metadata-editorial-v2');
  assert.equal(data.guardrails.aiOutcome,'quality_gate_rejected');
  assert.equal(data.guardrails.fallback,true);
});

test('personal editorial v8 accepts a grounded concrete single-reversal pattern', async () => {
  state.localAiMode='preferred';
  const aiEnv={...env,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'local-preferred-v3',LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions'};
  const result=await worker.fetch(new Request('https://site.test/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work:{id:'book:preferred-v3',title:'심판의 공책',creator:'작가',mediaType:'BOOK',description:'이름을 적으면 사람이 죽는 공책을 얻은 학생이 정의를 실행하려 한다',tags:['정의와 죄책감','권력과 통제']}})}),aiEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.equal(data.engine,'local-ai-editorial-v8');
  assert.equal(data.text,'이름을 적는 순간 죽는 공책이 정의감을 죽이기 시작하는 작품.');
  assert.equal(data.guardrails.promptVersion,'personal-editorial-v8-copyedit');
});

test('personal editorial v8 retries rejected text once and keeps only a grounded replacement', async () => {
  const work={id:'book:dedup-retry-v3',title:'심판의 공책',creator:'작가',mediaType:'BOOK',description:'이름을 적으면 사람이 죽는 공책을 얻은 학생이 정의를 실행하려 한다',tags:['정의와 죄책감','권력과 통제']};
  const baseline=await worker.fetch(new Request('https://site.test/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work})}),env),baselineData=await baseline.json();
  state.localAiMode='duplicateThenPreferred';state.localAiDuplicateText=baselineData.controlText;
  const aiEnv={...env,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'local-dedup-retry-v3',LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions'};
  const callsBefore=state.localAiCalls.length;
  const result=await worker.fetch(new Request('https://site.test/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work})}),aiEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.equal(state.localAiCalls.length-callsBefore,2);
  assert.equal(data.engine,'local-ai-editorial-v8');
  assert.equal(data.text,'이름을 적는 순간 죽는 공책이 정의감을 죽이기 시작하는 작품.');
  assert.notEqual(data.text,data.controlText);
});

test('personal editorial v8 reranks three grounded candidates and ignores synopsis and spoiler options', async () => {
  state.localAiMode='multiRank';
  const aiEnv={...env,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'local-rerank-v4',LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions'};
  const result=await worker.fetch(new Request('https://site.test/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work:{id:'book:rerank-v4',title:'심판의 공책',creator:'작가',mediaType:'BOOK',description:'이름을 적으면 사람이 죽는 공책을 얻은 학생이 정의를 실행하려 한다',tags:['정의와 죄책감','권력과 통제']}})}),aiEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.equal(data.text,'이름을 적는 순간 죽는 공책이 정의감을 죽이기 시작하는 작품.');
  assert.equal(data.guardrails.promptVersion,'personal-editorial-v8-copyedit');
  const sent=state.localAiCalls.at(-1).messages.at(-1).content;
  assert.match(sent,/approvedExamples/);
  assert.match(sent,/draft/);
  assert.doesNotMatch(sent,/controlText/);
});

test('personal editorial v8 rejects late-plot spoilers and near-duplicate control copy', async () => {
  const work={id:'film:guard-v3',title:'오래된 캠코더',creator:'감독',mediaType:'FILM',description:'딸이 캠코더에 담긴 아버지와의 휴가를 되돌아본다',tags:['기억','상실','가족']};
  const baseline=await worker.fetch(new Request('https://site.test/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work})}),env),baselineData=await baseline.json();
  state.localAiDuplicateText=baselineData.controlText;
  for(const [mode,model] of [['spoiler','local-spoiler-v3'],['duplicate','local-duplicate-v3']]){
    state.localAiMode=mode;
    const aiEnv={...env,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:model,LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions'};
    const result=await worker.fetch(new Request('https://site.test/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work})}),aiEnv),data=await result.json();
    assert.equal(result.status,200);
    assert.equal(data.engine,'metadata-editorial-v2');
    assert.equal(data.guardrails.fallback,true);
  }
});

test('optional local AI enforces a distributed service daily cap and falls back safely', async () => {
  const aiEnv={...env,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'local-limited',LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions',LOCAL_AI_DAILY_LIMIT:'2',LOCAL_AI_HOURLY_PER_USER_LIMIT:'5'};
  let last;
  for(let index=1;index<=3;index++)last=await worker.fetch(new Request('https://site.test/api/editorial-intro',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'198.51.100.20'},body:JSON.stringify({work:{id:`book:limited-${index}`,title:`제한 시험 ${index}`,creator:'작가',mediaType:'BOOK',description:'기억과 상실을 다룬 소설',tags:['기억','상실']}})}),aiEnv);
  const data=await last.json();
  assert.equal(last.status,200);
  assert.equal(state.localAiCalls.length,2);
  assert.equal(data.engine,'metadata-editorial-v2');
  assert.equal(data.guardrails.aiOutcome,'usage_limited');
  assert.equal(data.guardrails.usageLimit.reason,'daily_service_limit');
  assert.equal(data.guardrails.fallback,true);
});

test('local AI can assist Taste DNA without receiving the personal review', async () => {
  const aiEnv={...env,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'local-taste',LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions'};
  const privateReview='좋아서 저장한 개인 감상은 외부 모델에 보내면 안 됩니다';
  const result=await worker.fetch(new Request('https://site.test/api/archive',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({work:{id:'book:ai-taste',title:'기억의 집',creator:'작가',mediaType:'BOOK',description:'집과 기억과 상실을 다룬 소설',tags:['기억','상실']},rating:5,myComment:privateReview})}),aiEnv),data=await result.json();
  assert.equal(result.status,201);
  assert.equal(data.work.analysis.engine,'local-ai-assisted-v1');
  assert.equal(data.work.analysis.assistant.personalDataSent,false);
  assert.equal(state.localAiCalls.length,1);
  assert.doesNotMatch(JSON.stringify(state.localAiCalls[0]),new RegExp(privateReview));
  assert.equal(data.work.myComment,privateReview);
});

test('optional AI status is reviewer-only and blocks metered providers', async () => {
  const reviewerId='73737373-7373-4373-8373-737373737373',headers={'oai-authenticated-user-id':reviewerId},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'paid-model',LOCAL_AI_CHAT_ENDPOINT:'https://api.openai.com/v1/chat/completions'};
  const anonymous=await worker.fetch(new Request('https://site.test/api/ai-assist/status'),reviewerEnv);
  assert.equal(anonymous.status,401);
  const result=await worker.fetch(new Request('https://site.test/api/ai-assist/status',{headers}),reviewerEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.equal(data.enabled,false);
  assert.equal(data.reason,'metered_provider_blocked');
  assert.equal(data.guardrails.personalDataSent,false);
  assert.equal(data.guardrails.deterministicFallback,true);
});

test('A/B generation refuses an unconfigured model without consuming candidates', async () => {
  state.aiAbRuns=[];state.aiAbItems=[];state.aiAbReviews=[];
  const reviewerId='73737373-7373-4373-8373-737373737374',reviewerHeaders={'oai-authenticated-user-id':reviewerId,'content-type':'application/json'},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  const started=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({action:'start'})}),reviewerEnv);
  assert.equal(started.status,201);
  const generated=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({action:'generate'})}),reviewerEnv),data=await generated.json();
  assert.equal(generated.status,409);assert.equal(data.reason,'disabled');assert.match(data.error,/무료 AI 모델/);
  assert.equal(state.aiAbItems.filter(item=>item.candidate_outcome!=='pending').length,0);
});

test('A/B generation never exposes a quality-gate rejected draft', async () => {
  state.aiAbRuns=[];state.aiAbItems=[];state.aiAbReviews=[];state.localAiMode='invalid';
  const reviewerId='73737373-7373-4373-8373-737373737375',reviewerHeaders={'oai-authenticated-user-id':reviewerId,'content-type':'application/json'},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'local-rejected',LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions',LOCAL_AI_DAILY_LIMIT:'20',LOCAL_AI_HOURLY_PER_USER_LIMIT:'10'};
  await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({action:'start'})}),reviewerEnv);
  const generated=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({action:'generate'})}),reviewerEnv),data=await generated.json();
  assert.equal(generated.status,200);assert.equal(data.lastGeneration.accepted,0);assert.equal(state.aiAbItems.filter(item=>item.candidate_text).length,0);assert.equal(data.items.length,0);
  assert.equal(data.lastGeneration.outcomes.quality_gate_rejected,5);
  // The blind queue may start with any of its sampled editions. Assert the
  // exact sent edition for every generated candidate, not an incidental first year.
  for(const call of state.localAiCalls){
    const request=call.messages.find(message=>message.role==='user');
    const metadata=JSON.parse(request.content.replace(/^\/no_think\s*/,'' )).work;
    const entry=state.aiAbItems.find(item=>item.title===metadata.title&&item.media_type===metadata.mediaType&&item.work_json.release_year===metadata.year);
    assert.ok(entry, 'prompt must match a sampled edition: '+JSON.stringify([metadata.title,metadata.mediaType,metadata.year]));
  }
});

test('40-work personal blinded review uses one creator and a three-point scale', async () => {
  state.aiAbRuns=[];state.aiAbItems=[];state.aiAbReviews=[];
  const reviewerId='74747474-7474-4474-8474-747474747474',secondReviewerId='75757575-7575-4575-8575-757575757575',reviewerHeaders={'oai-authenticated-user-id':reviewerId,'content-type':'application/json'},secondHeaders={'oai-authenticated-user-id':secondReviewerId,'content-type':'application/json'},reviewerEnv={...env,METADATA_REVIEWER_IDS:`${reviewerId},${secondReviewerId}`,LOCAL_AI_ENABLED:'true',LOCAL_AI_ZERO_COST_ACK:'true',LOCAL_AI_MODEL:'local-ab',LOCAL_AI_CHAT_ENDPOINT:'https://local-ai.test/v1/chat/completions',LOCAL_AI_DAILY_LIMIT:'50',LOCAL_AI_HOURLY_PER_USER_LIMIT:'20'};
  const started=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({action:'start'})}),reviewerEnv),startData=await started.json();
  assert.equal(started.status,201);assert.equal(startData.metrics.target,40);assert.equal(state.aiAbItems.length,40);assert.equal(new Set(state.aiAbItems.map(item=>item.control_text)).size,40);assert.match(state.aiAbItems.find(item=>item.title==='천공의 성 라퓨타').control_text,/문명이 왜 땅으로 돌아와야/);
  state.aiAbItems[0].candidate_outcome='unavailable';state.aiAbItems[1].candidate_outcome='config_disabled';
  const generated=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({action:'generate'})}),reviewerEnv),generatedData=await generated.json();
  assert.equal(generated.status,200);assert.equal(generatedData.lastGeneration.accepted,5);assert.equal(generatedData.metrics.generated,5);assert.equal(state.aiAbItems.filter(item=>item.candidate_text).length,5);assert.equal(state.aiAbRuns[0].model,'local-ab');
  for(const item of state.aiAbItems){Object.assign(item,{candidate_text:'창문 하나로 잃어버린 기억과 남은 마음의 거리를 재어 보는 작품.',candidate_outcome:'accepted',machine_pass:true,generated_at:new Date().toISOString()})}
  state.aiAbReviews=[
    {id:1,item_id:state.aiAbItems[0].id,reviewer_id:reviewerId,quality_pass:false,spoiler:false,control_quality_pass:true,candidate_quality_pass:false,control_spoiler:false,candidate_spoiler:false,preference:'control',control_score:3,candidate_score:2,updated_at:new Date().toISOString()},
    {id:2,item_id:state.aiAbItems[1].id,reviewer_id:reviewerId,quality_pass:false,spoiler:false,control_quality_pass:false,candidate_quality_pass:false,control_spoiler:false,candidate_spoiler:false,preference:'tie',control_score:2,candidate_score:2,updated_at:new Date().toISOString()}
  ];
  const partial=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{headers:{'oai-authenticated-user-id':reviewerId}}),reviewerEnv),partialData=await partial.json();
  assert.equal(partialData.metrics.reviewed,2);assert.equal(partialData.metrics.personalApproved,1);assert.equal(partialData.metrics.passRate,.5);assert.equal(partialData.metrics.aiPassRate,0);assert.equal(partialData.metrics.gates.passRate,false);
  state.aiAbReviews=state.aiAbItems.slice(0,39).map((item,index)=>({id:index+1,item_id:item.id,reviewer_id:reviewerId,quality_pass:true,spoiler:false,candidate_quality_pass:true,candidate_spoiler:false,preference:'candidate',control_score:2,candidate_score:3,updated_at:new Date().toISOString()}));
  const atThirtyNine=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{headers:{'oai-authenticated-user-id':reviewerId}}),reviewerEnv),atThirtyNineData=await atThirtyNine.json();
  assert.equal(atThirtyNineData.metrics.reviewed,39);assert.equal(atThirtyNineData.metrics.promotable,false);assert.equal(atThirtyNineData.run.status,'reviewing');assert.equal('candidateFirst' in atThirtyNineData.items[0],false);
  const rejected=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{method:'POST',headers:secondHeaders,body:JSON.stringify({action:'review',itemId:state.aiAbItems[39].id,preference:'A',scoreA:3,scoreB:2,qualityPassA:true,qualityPassB:true,spoilerA:false,spoilerB:false})}),reviewerEnv);
  assert.equal(rejected.status,403);
  const finalItem=state.aiAbItems[39],preference=finalItem.candidate_first?'A':'B',reviewed=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({action:'review',itemId:finalItem.id,preference,scoreA:finalItem.candidate_first?3:2,scoreB:finalItem.candidate_first?2:3,qualityPassA:true,qualityPassB:true,spoilerA:false,spoilerB:false})}),reviewerEnv),reviewData=await reviewed.json();
  assert.equal(reviewed.status,200);assert.equal(reviewData.run.status,'promoted');assert.equal(reviewData.metrics.reviewed,40);assert.equal(reviewData.metrics.reviewCount,40);assert.equal(reviewData.metrics.uniqueReviewers,1);assert.equal(reviewData.metrics.passRate,1);assert.equal(reviewData.metrics.aiPassRate,1);assert.equal(reviewData.metrics.spoilers,0);assert.equal(reviewData.metrics.preferenceUplift,1);assert.equal(reviewData.metrics.promotable,true);
  const storedFinal=state.aiAbReviews.find(review=>review.item_id===finalItem.id&&review.reviewer_id===reviewerId);
  assert.equal(storedFinal.candidate_quality_pass,true);assert.equal(storedFinal.control_quality_pass,true);assert.equal(storedFinal.candidate_spoiler,false);assert.equal(storedFinal.control_spoiler,false);assert.equal(storedFinal.candidate_score,3);assert.equal(storedFinal.control_score,2);
  const continuationTitles=['겨울의 창','푸른 계단','낮의 별','유리 정원','먼 북소리'];
  continuationTitles.forEach((title,index)=>state.works.set(`film:continuation-${index+1}`,{id:`film:continuation-${index+1}`,title,creator:`감독 ${index+1}`,release_year:2021+index,media_type:'FILM',poster_url:`https://image.example/continuation-${index+1}.jpg`,description:`서로 다른 기억과 선택이 한 공간에서 충돌하며 관계의 방향을 바꾸는 영화 ${index+1}입니다.`,editorial_intro:`닫힌 공간 하나로 기억과 선택의 충돌을 선명하게 보여주는 작품.`,source:'TMDB',catalog_status:'verified',metadata_quality_score:100}));
  state.localAiMode='valid';
  const continued=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({action:'generate'})}),reviewerEnv),continuedData=await continued.json();
  assert.equal(continued.status,200);assert.equal(continuedData.lastGeneration.appended,5);assert.equal(continuedData.lastGeneration.accepted,5);assert.equal(continuedData.metrics.generated,45);assert.equal(continuedData.metrics.reviewed,40);assert.equal(continuedData.run.status,'promoted');assert.equal(state.aiAbItems.length,45);assert.equal(state.aiAbReviews.length,40);
  state.works.set('film:her-en',{id:'film:her-en',title:'Her',original_title:'Her',creator:'스파이크 존즈',release_year:2013,media_type:'FILM',poster_url:'https://image.example/her-en.jpg',description:'편지를 대신 쓰는 남자가 인공지능 운영체제의 목소리와 가까워지는 영화입니다.',editorial_intro:'목소리와 사랑에 빠진 남자의 작품.',source:'TMDB',catalog_status:'verified',metadata_quality_score:99});
  state.works.set('film:her-ko',{id:'film:her-ko',title:'그녀',original_title:'Her',creator:'스파이크 존즈',release_year:2013,media_type:'FILM',poster_url:'https://image.example/her-ko.jpg',description:'편지를 대신 쓰는 남자가 인공지능 운영체제의 목소리와 가까워지는 영화입니다.',editorial_intro:'목소리와 사랑에 빠진 남자의 작품.',source:'TMDB',catalog_status:'verified',metadata_quality_score:98});
  state.works.set('book:law-guide',{id:'book:law-guide',title:'민사소송절차 해설',creator:'법률가',release_year:2025,media_type:'BOOK',poster_url:'https://image.example/law.jpg',description:'민사소송절차와 판례를 설명하는 법률 실무 해설서입니다.',editorial_intro:'민사소송 절차를 설명하는 책.',publishers:['출판사'],edition_verified:true,source:'Google Books',catalog_status:'verified',metadata_quality_score:100});
  const deduped=await worker.fetch(new Request('https://site.test/api/ai-editorial-ab',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({action:'generate'})}),reviewerEnv),dedupedData=await deduped.json();
  assert.equal(deduped.status,200);assert.ok(dedupedData.lastGeneration.appended>=1);assert.equal(state.aiAbItems.slice(45).filter(item=>['Her','그녀'].includes(item.title)).length,1);assert.equal(state.aiAbItems.some(item=>item.title==='민사소송절차 해설'),false);
});

test('cultural context rejects an ambiguous Wikidata candidate', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/cultural-context?title=%EB%8B%A4%EB%A5%B8%20%EC%B1%85&year=2020&mediaType=BOOK'), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.matched, false);
  assert.equal(data.source, 'Wikidata');
});

test('search reports free providers but excludes provider-ranked title mismatches', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/search?q=기억'), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.sources['Open Library'], 'ok');
  assert.equal(data.sources.AniList, 'ok');
  assert.equal(data.sources.TMDB, 'needs_key');
  assert.equal(data.sources['Google Books'], 'needs_key');
  assert.deepEqual(data.items.map(item => item.source).sort(), ['Open Library']);
  assert.equal(data.items.some(item=>item.title==='별의 아이'),false);
  assert.equal(data.identityPolicy,'exact-title-media-v4');
});

test('search uses structured Wikimedia identity to identify the exact film when TMDB and AniList are unavailable', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/search?q=%ED%8D%BC%ED%8E%99%ED%8A%B8%20%EB%8D%B0%EC%9D%B4%EC%A6%88'), {...env,GOOGLE_BOOKS_API_KEY:'test-key'});
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.sources.TMDB, 'needs_key');
  assert.equal(data.sources.Wikipedia, 'ok');
  assert.equal(data.items[0].title, '퍼펙트 데이즈');
  assert.equal(data.items[0].mediaType, 'FILM');
  assert.ok(['Wikipedia','Wikidata'].includes(data.items[0].source));
  assert.equal(data.items[1].mediaType, 'BOOK');
});

test('book search excludes web novels, study books, and records without a published edition', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/search?q=기억'), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.bookPolicy, 'published-general-reading-only');
  const books = data.items.filter(item => item.mediaType === 'BOOK');
  assert.ok(books.length > 0);
  assert.ok(books.every(item => item.publishers.length > 0));
  assert.ok(books.every(item => !/웹\s*소설|web\s*novel/iu.test(`${item.title} ${(item.tags || []).join(' ')}`)));
  assert.ok(!state.works.has('googlebooks:web-novel'));
  assert.ok(!state.works.has('googlebooks:study-book'));
  assert.ok(!state.works.has('googlebooks:no-publisher'));
});

test('search groups manga volumes and sets while keeping the anime adaptation separate', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/search?q=기생수'), {...env, GOOGLE_BOOKS_API_KEY: 'test-key'});
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.deepEqual(data.items.map(item => [item.title, item.mediaType]), [['기생수', 'MANGA'], ['기생수', 'ANIME']]);
  const manga = data.items[0];
  assert.equal(manga.editionCount, 3);
  assert.equal(manga.posterUrl, 'https://upload.wikimedia.org/parasyte-volume-1.jpg');
  assert.equal(manga.artworkSource, 'Wikipedia');
  assert.equal(data.items.some(item => item.title.includes('리버시')), false);
});

test('search groups complete and limited manga editions without title-specific rules', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/search?q=강철의%20연금술사'), {...env, GOOGLE_BOOKS_API_KEY: 'test-key'});
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.deepEqual(data.items.map(item => [item.title, item.mediaType]), [['강철의 연금술사', 'MANGA'], ['강철의 연금술사', 'ANIME'], ['강철의 연금술사', 'FILM']]);
  assert.equal(data.items[2].year,2017);
  assert.equal(data.items[2].id,'tmdb:movie:426285');
  assert.equal(data.items[0].editionCount, 3);
  assert.equal(data.items[0].posterUrl, 'https://upload.wikimedia.org/fma-volume-1.jpg');
  assert.equal(data.items[0].artworkSource, 'Wikipedia');
  assert.equal(data.items.some(item => item.title.includes('4컷')), false);
});

test('identity keeps remakes and media adaptations separate while exposing stable keys', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/search?q=%EB%8F%99%EC%9D%BC%20%EC%A0%9C%EB%AA%A9'), {...env, TMDB_READ_TOKEN: 'test-token'});
  assert.equal(result.status, 200);
  const items = (await result.json()).items.filter(item => item.source === 'TMDB');
  assert.deepEqual(items.map(item => [item.mediaType, item.year]), [['FILM', '1995'], ['FILM', '2015'], ['TV', '2015']]);
  assert.equal(new Set(items.map(item => item.canonicalKey)).size, 3);
  assert.ok(items.every(item => item.identityAliases.includes('sametitle')));
});

test('metadata correction reports require login and stay pending for review', async () => {
  const body = JSON.stringify({work:{id:'tmdb:movie:10',title:'동일 제목',year:1995,mediaType:'FILM'},issueType:'year',suggestedValue:'1996',evidenceType:'official',sourceUrl:'https://studio.example/work/10',note:'공식 자료 확인'});
  const anonymous = await worker.fetch(new Request('https://site.test/api/metadata-reports',{method:'POST',headers:{'content-type':'application/json'},body}),env);
  assert.equal(anonymous.status,401);
  const reportHeaders = {'oai-authenticated-user-id':'22222222-2222-4222-8222-222222222222','oai-authenticated-user-email':'reporter@example.com','content-type':'application/json'};
  const saved = await worker.fetch(new Request('https://site.test/api/metadata-reports',{method:'POST',headers:reportHeaders,body}),env);
  assert.equal(saved.status,201);
  assert.equal((await saved.json()).status,'pending');
  assert.equal(state.metadataReports[0].current_value,1995);
  assert.equal(state.metadataReports[0].suggested_value,'1996');
  assert.equal(state.metadataReports[0].evidence_type,'official');
  assert.equal(state.metadataReports[0].source_url,'https://studio.example/work/10');
  const invalid = await worker.fetch(new Request('https://site.test/api/metadata-reports',{method:'POST',headers:reportHeaders,body:JSON.stringify({work:{id:'film:unsafe',title:'위험한 주소',mediaType:'FILM'},issueType:'year',suggestedValue:'2000',sourceUrl:'javascript:alert(1)'})}),env);
  assert.equal(invalid.status,400);
});

test('repeated pending reports are deduplicated and can update the existing proposal', async () => {
  const reportHeaders = {'oai-authenticated-user-id':'55555555-5555-4555-8555-555555555555','oai-authenticated-user-email':'dedupe@example.com','content-type':'application/json'};
  const requestBody = suggestedValue => JSON.stringify({work:{id:'film:dedupe',title:'중복 작품',year:1995,mediaType:'FILM'},issueType:'year',suggestedValue,note:'공식 자료'});
  const first = await worker.fetch(new Request('https://site.test/api/metadata-reports',{method:'POST',headers:reportHeaders,body:requestBody('1996')}),env);
  assert.equal(first.status,201);
  const duplicate = await worker.fetch(new Request('https://site.test/api/metadata-reports',{method:'POST',headers:reportHeaders,body:requestBody('1996')}),env);
  assert.equal(duplicate.status,200);
  assert.equal((await duplicate.json()).duplicate,true);
  const updated = await worker.fetch(new Request('https://site.test/api/metadata-reports',{method:'POST',headers:reportHeaders,body:requestBody('1997')}),env);
  assert.equal(updated.status,200);
  assert.equal((await updated.json()).updated,true);
  assert.equal(state.metadataReports.length,1);
  assert.equal(state.metadataReports[0].suggested_value,'1997');
});

test('reporters can read only their own metadata correction status and reviewer response', async () => {
  state.metadataReports.push({id:1,user_id:userId,work_id:'film:mine',work_title:'내 신고 작품',issue_type:'year',suggested_value:'2001',status:'accepted',resolution_note:'공식 연도 확인',created_at:'2026-10-09T00:00:00.000Z',reviewed_at:'2026-10-10T00:00:00.000Z'});
  state.metadataReports.push({id:2,user_id:'22222222-2222-4222-8222-222222222222',work_id:'film:other',work_title:'다른 사용자 작품',issue_type:'title',suggested_value:'비공개',status:'rejected',resolution_note:'다른 사용자 답변',created_at:'2026-10-09T00:00:00.000Z'});
  const anonymous=await worker.fetch(new Request('https://site.test/api/my-metadata-reports'),env);
  assert.equal(anonymous.status,401);
  const result=await worker.fetch(new Request('https://site.test/api/my-metadata-reports',{headers}),env);
  assert.equal(result.status,200);
  const data=await result.json();
  assert.equal(data.count,1);
  assert.equal(data.items[0].work_title,'내 신고 작품');
  assert.equal(data.items[0].resolution_note,'공식 연도 확인');
  assert.equal(JSON.stringify(data).includes('다른 사용자'),false);
});

test('metadata review queue is restricted and accepted corrections update shared and archived metadata', async () => {
  const reviewerId='44444444-4444-4444-8444-444444444444',reviewerHeaders={'oai-authenticated-user-id':reviewerId,'oai-authenticated-user-email':'reviewer@example.com'},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.works.set('film:corrected',{id:'film:corrected',title:'수정 전',release_year:1995,media_type:'FILM'});
  state.archive.set(`${userId}:film:corrected`,{user_id:userId,work_id:'film:corrected',work_json:{id:'film:corrected',title:'수정 전',release_year:1995,media_type:'FILM'}});
  state.metadataReports.push({id:1,user_id:'22222222-2222-4222-8222-222222222222',work_id:'film:corrected',work_title:'수정 전',issue_type:'year',current_value:'1995',suggested_value:'1996',note:'공식 자료',evidence_type:'authority_database',source_url:'https://catalog.example/film/corrected',status:'pending'});
  const denied=await worker.fetch(new Request('https://site.test/api/metadata-reports',{headers:{'oai-authenticated-user-id':'33333333-3333-4333-8333-333333333333'}}),reviewerEnv);
  assert.equal(denied.status,403);
  const queue=await worker.fetch(new Request('https://site.test/api/metadata-reports',{headers:reviewerHeaders}),reviewerEnv);
  assert.equal(queue.status,200);
  assert.equal((await queue.json()).count,1);
  const reviewed=await worker.fetch(new Request('https://site.test/api/metadata-reports/1',{method:'PATCH',headers:{...reviewerHeaders,'content-type':'application/json'},body:JSON.stringify({decision:'accepted',resolutionNote:'검증 완료'})}),reviewerEnv);
  assert.equal(reviewed.status,200);
  assert.equal((await reviewed.json()).applied,true);
  assert.equal(state.works.get('film:corrected').release_year,1996);
  assert.equal(state.archive.get(`${userId}:film:corrected`).work_json.release_year,1996);
  assert.equal(state.metadataReports[0].status,'accepted');
  assert.equal(state.metadataReports[0].reviewed_by,reviewerId);
  assert.equal(state.metadataChanges[0].previous_value,1995);
  assert.equal(state.metadataChanges[0].new_value,1996);
  assert.equal(state.metadataChanges[0].status,'applied');
  assert.equal(state.metadataChanges[0].evidence_type,'authority_database');
  assert.equal(state.metadataChanges[0].source_url,'https://catalog.example/film/corrected');
});

test('metadata review groups conflicting proposals and resolves related reports together', async () => {
  const reviewerId='44444444-4444-4444-8444-444444444444',reviewerHeaders={'oai-authenticated-user-id':reviewerId,'oai-authenticated-user-email':'reviewer@example.com'},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.works.set('film:conflict',{id:'film:conflict',title:'충돌 작품',release_year:1995,media_type:'FILM'});
  state.metadataReports.push(
    {id:1,user_id:userId,work_id:'film:conflict',work_title:'충돌 작품',issue_type:'year',current_value:'1995',suggested_value:'1996',status:'pending'},
    {id:2,user_id:'22222222-2222-4222-8222-222222222222',work_id:'film:conflict',work_title:'충돌 작품',issue_type:'year',current_value:'1995',suggested_value:'1996',status:'pending'},
    {id:3,user_id:'33333333-3333-4333-8333-333333333333',work_id:'film:conflict',work_title:'충돌 작품',issue_type:'year',current_value:'1995',suggested_value:'1997',status:'pending'}
  );
  const queue=await worker.fetch(new Request('https://site.test/api/metadata-reports',{headers:reviewerHeaders}),reviewerEnv),queueData=await queue.json();
  assert.equal(queueData.groupCount,1);
  assert.equal(queueData.conflictCount,1);
  assert.ok(queueData.items.every(item=>item.related_count===3&&item.alternative_count===2));
  const reviewed=await worker.fetch(new Request('https://site.test/api/metadata-reports/1',{method:'PATCH',headers:{...reviewerHeaders,'content-type':'application/json'},body:JSON.stringify({decision:'accepted',resolutionNote:'공식 연도 확인'})}),reviewerEnv),reviewedData=await reviewed.json();
  assert.equal(reviewedData.relatedResolved,2);
  assert.deepEqual(state.metadataReports.map(item=>item.status),['accepted','accepted','rejected']);
  assert.match(state.metadataReports[1].resolution_note,/함께 반영/);
  assert.match(state.metadataReports[2].resolution_note,/다른 수정안/);
});

test('metadata change history is reviewer-only and rollback restores shared and archived values', async () => {
  const reviewerId='44444444-4444-4444-8444-444444444444',reviewerHeaders={'oai-authenticated-user-id':reviewerId,'oai-authenticated-user-email':'reviewer@example.com'},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.works.set('film:history',{id:'film:history',title:'기록 작품',release_year:1996,media_type:'FILM'});
  state.archive.set(`${userId}:film:history`,{user_id:userId,work_id:'film:history',work_json:{id:'film:history',title:'기록 작품',release_year:1996,media_type:'FILM'}});
  state.metadataChanges.push({id:1,report_id:7,work_id:'film:history',work_title:'기록 작품',field_name:'release_year',previous_value:1995,new_value:1996,status:'applied',changed_by:reviewerId,changed_at:'2026-10-09T00:00:00.000Z'});
  state.metadataChanges.push({id:2,report_id:6,work_id:'film:history',work_title:'기록 작품',field_name:'release_year',previous_value:1994,new_value:1997,status:'applied',changed_by:reviewerId,changed_at:'2026-10-08T00:00:00.000Z'});
  const denied=await worker.fetch(new Request('https://site.test/api/metadata-changes',{headers:{'oai-authenticated-user-id':'33333333-3333-4333-8333-333333333333'}}),reviewerEnv);
  assert.equal(denied.status,403);
  const history=await worker.fetch(new Request('https://site.test/api/metadata-changes',{headers:reviewerHeaders}),reviewerEnv);
  assert.equal(history.status,200);
  assert.equal((await history.json()).count,2);
  const stale=await worker.fetch(new Request('https://site.test/api/metadata-changes/2',{method:'PATCH',headers:{...reviewerHeaders,'content-type':'application/json'},body:'{}'}),reviewerEnv);
  assert.equal(stale.status,409);
  const rolledBack=await worker.fetch(new Request('https://site.test/api/metadata-changes/1',{method:'PATCH',headers:{...reviewerHeaders,'content-type':'application/json'},body:JSON.stringify({note:'원 출처 재확인'})}),reviewerEnv);
  assert.equal(rolledBack.status,200);
  assert.equal(state.works.get('film:history').release_year,1995);
  assert.equal(state.archive.get(`${userId}:film:history`).work_json.release_year,1995);
  assert.equal(state.metadataChanges[0].status,'rolled_back');
  assert.equal(state.metadataChanges[0].rolled_back_by,reviewerId);
});

test('public metadata provenance exposes only the latest applied source per field', async () => {
  state.metadataChanges.push(
    {id:1,report_id:7,work_id:'film:public-source',work_title:'출처 작품',field_name:'release_year',new_value:1996,evidence_type:'authority_database',source_url:'https://catalog.example/work',status:'applied',changed_by:'private-reviewer',changed_at:'2026-10-10T00:00:00.000Z'},
    {id:2,report_id:6,work_id:'film:public-source',work_title:'출처 작품',field_name:'release_year',new_value:1995,evidence_type:'reference',source_url:'https://old.example/work',status:'applied',changed_by:'private-reviewer',changed_at:'2026-10-09T00:00:00.000Z'},
    {id:3,report_id:5,work_id:'film:public-source',work_title:'출처 작품',field_name:'creator',new_value:'창작자',evidence_type:'official',source_url:'javascript:alert(1)',status:'applied',changed_by:'private-reviewer',changed_at:'2026-10-08T00:00:00.000Z'},
    {id:4,report_id:4,work_id:'film:public-source',work_title:'출처 작품',field_name:'title',new_value:'이전 제목',evidence_type:'publisher',source_url:'https://publisher.example/work',status:'rolled_back',changed_by:'private-reviewer',changed_at:'2026-10-07T00:00:00.000Z'}
  );
  const result=await worker.fetch(new Request('https://site.test/api/metadata-provenance?workId=film%3Apublic-source'),env),data=await result.json();
  assert.equal(result.status,200);
  assert.equal(data.verified,true);
  assert.deepEqual(data.items.map(item=>[item.field,item.value,item.sourceUrl]),[['release_year',1996,'https://catalog.example/work'],['creator','창작자',null]]);
  assert.deepEqual(data.items.map(item=>item.confidence),[90,85]);
  assert.deepEqual(data.confidence,{score:88,tier:'medium',method:'evidence-authority-v1',verifiedFieldCount:2});
  assert.equal(JSON.stringify(data).includes('private-reviewer'),false);
  assert.equal(JSON.stringify(data).includes('report_id'),false);
});

test('metadata quality dashboard ranks incomplete works for reviewers only', async () => {
  const reviewerId='44444444-4444-4444-8444-444444444444',reviewerHeaders={'oai-authenticated-user-id':reviewerId,'oai-authenticated-user-email':'reviewer@example.com'},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.works.set('film:quality-complete',{id:'film:quality-complete',title:'완성 작품',creator:'감독',release_year:2020,media_type:'FILM',poster_url:'https://image.example/poster.jpg',description:'충분한 길이로 작품의 배경과 중심 갈등을 정확하게 설명하는 소개 문장입니다.',editorial_intro:'한 문장으로 작품의 갈등을 선명하게 소개하는 작품.',source:'TMDB',canonical_key:'film:complete:2020',catalog_status:'verified',metadata_quality_score:100,metadata_verified_at:'2026-10-28T00:00:00.000Z'});
  state.works.set('book:quality-missing',{id:'book:quality-missing',title:'보완 작품',creator:'작자 미상',release_year:null,media_type:'OTHER',poster_url:null,description:'',source:'Taste Constellation'});
  const denied=await worker.fetch(new Request('https://site.test/api/metadata-quality',{headers}),reviewerEnv);
  assert.equal(denied.status,403);
  const result=await worker.fetch(new Request('https://site.test/api/metadata-quality',{headers:reviewerHeaders}),reviewerEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.ok(data.total>=2);
  const incomplete=data.items.find(item=>item.work.id==='book:quality-missing');
  assert.deepEqual(incomplete.missing,['year','creator','poster','description','intro','media_type','canonical_key']);
  assert.equal(incomplete.score,22);
  assert.equal(data.items.some(item=>item.work.id==='film:quality-complete'),false);
});

test('duplicate detector groups editions but excludes adaptations and remakes', async () => {
  const reviewerId='55555555-5555-4555-8555-555555555555',headers={'oai-authenticated-user-id':reviewerId},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.works.set('book:dup-1',{id:'book:dup-1',title:'기생수 1권',creator:'이와아키 히토시',release_year:1990,media_type:'MANGA',source:'Open Library'});
  state.works.set('book:dup-set',{id:'book:dup-set',title:'[세트] 기생수 전 10권',creator:'이와아키 히토시',release_year:1990,media_type:'BOOK',source:'Google Books'});
  state.works.set('anime:dup',{id:'anime:dup',title:'기생수',creator:'감독',release_year:2014,media_type:'ANIME',source:'AniList'});
  state.works.set('film:old',{id:'film:old',title:'동명 영화',creator:'감독 A',release_year:1980,media_type:'FILM',source:'TMDB'});
  state.works.set('film:new',{id:'film:new',title:'동명 영화',creator:'감독 B',release_year:2020,media_type:'FILM',source:'TMDB'});
  const result=await worker.fetch(new Request('https://site.test/api/duplicate-candidates',{headers}),reviewerEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.ok(data.items.some(item=>[item.left.id,item.right.id].includes('book:dup-1')&&[item.left.id,item.right.id].includes('book:dup-set')));
  assert.ok(data.excluded.adaptation>=1);
  assert.ok(data.excluded.remake>=1);
  assert.equal(data.readOnly,true);
});

test('reviewer can manage identity exceptions that suppress detection and block merging',async()=>{
  const reviewerId='66666666-6666-4666-8666-666666666666',reviewerHeaders={'oai-authenticated-user-id':reviewerId,'content-type':'application/json'},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.works.set('book:identity-a',{id:'book:identity-a',title:'같은 이름',creator:'작가',release_year:2001,media_type:'BOOK',source:'Open Library'});
  state.works.set('book:identity-b',{id:'book:identity-b',title:'같은 이름 세트',creator:'작가',release_year:2001,media_type:'MANGA',source:'Google Books'});
  const saved=await worker.fetch(new Request('https://site.test/api/identity-exceptions',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({leftId:'book:identity-b',rightId:'book:identity-a',reasonType:'distinct_edition',note:'내용이 다른 별개의 판본'})}),reviewerEnv),savedData=await saved.json();assert.equal(saved.status,201);assert.equal(savedData.saved,true);
  const list=await worker.fetch(new Request('https://site.test/api/identity-exceptions',{headers:reviewerHeaders}),reviewerEnv),listData=await list.json();assert.ok(listData.items.some(item=>item.id===savedData.id&&item.left.title));
  const candidates=await worker.fetch(new Request('https://site.test/api/duplicate-candidates',{headers:reviewerHeaders}),reviewerEnv),candidateData=await candidates.json();assert.equal(candidateData.items.some(item=>item.id.includes('book:identity-a')&&item.id.includes('book:identity-b')),false);assert.ok(candidateData.excluded.exception>=1);
  const preview=await worker.fetch(new Request('https://site.test/api/duplicate-preview?left=book%3Aidentity-a&right=book%3Aidentity-b',{headers:reviewerHeaders}),reviewerEnv);assert.equal(preview.status,409);assert.equal((await preview.json()).reason,'identity_exception');
  const removed=await worker.fetch(new Request(`https://site.test/api/identity-exceptions/${savedData.id}`,{method:'DELETE',headers:reviewerHeaders}),reviewerEnv);assert.equal(removed.status,200);assert.equal(state.identityExceptions.length,0);
});

test('duplicate merge preview is read-only and reports field conflicts', async()=>{
  const reviewerId='66666666-6666-4666-8666-666666666666',headers={'oai-authenticated-user-id':reviewerId},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.works.set('book:preview-a',{id:'book:preview-a',title:'미리보기 작품 1권',creator:'작가',release_year:2000,media_type:'BOOK',source:'Open Library'});
  state.works.set('book:preview-b',{id:'book:preview-b',title:'미리보기 작품 세트',creator:'작가',release_year:2001,media_type:'MANGA',source:'Google Books'});
  const result=await worker.fetch(new Request('https://site.test/api/duplicate-preview?left=book%3Apreview-a&right=book%3Apreview-b',{headers}),reviewerEnv),data=await result.json();
  assert.equal(result.status,200);
  assert.equal(data.readOnly,true);
  assert.equal(data.canMerge,false);
  assert.equal(data.nextStep,'46-3');
  assert.ok(data.comparison.some(item=>item.field==='source'&&item.conflict));
});

test('reviewer can atomically merge a verified duplicate and retain an audit id',async()=>{
  const reviewerId='77777777-7777-4777-8777-777777777777',reviewerHeaders={'oai-authenticated-user-id':reviewerId,'content-type':'application/json'},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.works.set('book:merge-a',{id:'book:merge-a',title:'병합 작품 1권',creator:'작가',release_year:2000,media_type:'BOOK',source:'Open Library'});
  state.works.set('book:merge-b',{id:'book:merge-b',title:'병합 작품 세트',creator:'작가',release_year:2000,media_type:'MANGA',source:'Google Books'});
  state.archive.set(`${reviewerId}:book:merge-b`,{user_id:reviewerId,work_id:'book:merge-b',work_json:{id:'book:merge-b',title:'병합 작품 세트'}});
  const denied=await worker.fetch(new Request('https://site.test/api/duplicate-merge',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({targetId:'book:merge-a',duplicateId:'book:merge-b'})}),reviewerEnv);assert.equal(denied.status,400);
  const result=await worker.fetch(new Request('https://site.test/api/duplicate-merge',{method:'POST',headers:reviewerHeaders,body:JSON.stringify({targetId:'book:merge-a',duplicateId:'book:merge-b',fields:{title:'target',source:'duplicate'},confirmation:'MERGE_DUPLICATES'})}),reviewerEnv),data=await result.json();
  assert.equal(result.status,200);assert.equal(data.merged,true);assert.equal(data.auditId,1);assert.equal(state.works.has('book:merge-b'),false);assert.equal(state.works.get('book:merge-a').source,'Google Books');assert.ok(state.archive.has(`${reviewerId}:book:merge-a`));
});

test('duplicate merge history is reviewer-only and reports integrity',async()=>{
  const reviewerId='88888888-8888-4888-8888-888888888888',reviewerHeaders={'oai-authenticated-user-id':reviewerId},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.works.set('book:audit-target',{id:'book:audit-target',title:'대표 작품',creator:'작가',media_type:'BOOK',source:'Open Library'});
  state.duplicateMerges.push({id:99,target_work_id:'book:audit-target',removed_work_id:'book:audit-removed',target_snapshot:{title:'대표 작품'},removed_snapshot:{title:'중복 작품'},merged_fields:{title:'대표 작품'},impact:{archives:2,connections:4,feedback:1,reports:3},merged_at:'2026-10-11T00:00:00.000Z'});
  const denied=await worker.fetch(new Request('https://site.test/api/duplicate-merges',{headers}),reviewerEnv);assert.equal(denied.status,403);
  const result=await worker.fetch(new Request('https://site.test/api/duplicate-merges',{headers:reviewerHeaders}),reviewerEnv),data=await result.json();
  assert.equal(result.status,200);const item=data.items.find(entry=>entry.id===99);assert.equal(item.integrity.healthy,true);assert.equal(item.impact.connections,4);assert.ok(data.healthy>=1);
});

test('reviewer can restore a removed work catalog without splitting personalization',async()=>{
  const reviewerId='99999999-9999-4999-8999-999999999999',reviewerHeaders={'oai-authenticated-user-id':reviewerId,'content-type':'application/json'},reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId};
  state.works.set('book:restore-target',{id:'book:restore-target',title:'대표 작품',creator:'작가',media_type:'BOOK',source:'Open Library'});
  state.duplicateMerges.push({id:101,target_work_id:'book:restore-target',removed_work_id:'book:restore-removed',target_snapshot:{id:'book:restore-target',title:'대표 작품'},removed_snapshot:{id:'book:restore-removed',title:'별개 작품',creator:'작가',media_type:'BOOK',source:'Google Books'},merged_fields:{title:'대표 작품'},impact:{archives:1},merged_at:'2026-10-11T00:00:00.000Z',restored_at:null});
  const invalid=await worker.fetch(new Request('https://site.test/api/duplicate-merges/101',{method:'PATCH',headers:reviewerHeaders,body:JSON.stringify({confirmation:'RESTORE_CATALOG',reason:'짧음'})}),reviewerEnv);assert.equal(invalid.status,400);
  const result=await worker.fetch(new Request('https://site.test/api/duplicate-merges/101',{method:'PATCH',headers:reviewerHeaders,body:JSON.stringify({confirmation:'RESTORE_CATALOG',reason:'서로 다른 작품으로 확인됨'})}),reviewerEnv),data=await result.json();
  assert.equal(result.status,200);assert.equal(data.catalogRestored,true);assert.equal(data.personalizationSplit,false);assert.equal(state.works.get('book:restore-removed').title,'별개 작품');
  const history=await worker.fetch(new Request('https://site.test/api/duplicate-merges',{headers:reviewerHeaders}),reviewerEnv),historyData=await history.json(),item=historyData.items.find(entry=>entry.id===101);assert.equal(item.status,'restored');assert.equal(item.integrity.healthy,true);assert.equal(item.recoverable,false);
  const candidates=await worker.fetch(new Request('https://site.test/api/duplicate-candidates',{headers:reviewerHeaders}),reviewerEnv),candidateData=await candidates.json();assert.equal(candidateData.items.some(entry=>entry.id.includes('book:restore-target')&&entry.id.includes('book:restore-removed')),false);assert.ok(candidateData.excluded.restored>=1);
});

test('archive lifecycle creates Taste DNA, aggregates it, and deletes it', async () => {
  const work = {
    id: 'openlibrary:/works/OL1W',
    externalId: '/works/OL1W',
    title: '기억의 책',
    creator: '작가',
    year: 2020,
    mediaType: 'BOOK',
    description: '기억과 상실, 가족에 관한 이야기',
    tags: ['Memory'],
    source: 'Open Library'
  };
  const save = await worker.fetch(new Request('https://site.test/api/archive', {
    method: 'POST',
    headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({work, rating: 4, myComment: '잊힌 기억과 가족의 상실이 오래 남았다.'})
  }), env);
  assert.equal(save.status, 201);
  const saved = await save.json();
  assert.equal(saved.work.rating, 4);
  assert.equal(saved.work.analysis.engine, 'metadata-lexicon-v1');
  assert.ok(saved.work.analysis.tags.length >= 6);
  assert.ok(saved.work.analysis.tags.some(tag => tag.tag === '기억'));

  const archive = await worker.fetch(new Request('https://site.test/api/archive', {headers}), env);
  assert.equal(archive.status, 200);
  assert.equal((await archive.json()).items.length, 1);

  const profile = await worker.fetch(new Request('https://site.test/api/taste-profile', {headers}), env);
  assert.equal(profile.status, 200);
  const profileData = await profile.json();
  assert.ok(profileData.tags.length >= 1);
  assert.match(profileData.statement, /당신/);

  state.connections.push(
    {user_id: userId, from_work_id: work.id, to_work_id: 'other:1', connection_type: 'archive', reason: 'outgoing', score: .8, shared_tags: [], work_json: {id: 'other:1', title: '다른 작품'}},
    {user_id: userId, from_work_id: 'other:2', to_work_id: work.id, connection_type: 'archive', reason: 'incoming', score: .7, shared_tags: [], work_json: state.works.get(work.id)},
    {user_id: userId, from_work_id: 'other:1', to_work_id: 'other:2', connection_type: 'archive', reason: 'unrelated', score: .6, shared_tags: [], work_json: {id: 'other:2', title: '남은 작품'}}
  );

  const remove = await worker.fetch(new Request(`https://site.test/api/archive/${encodeURIComponent(work.id)}`, {
    method: 'DELETE',
    headers
  }), env);
  assert.equal(remove.status, 200);
  assert.equal(state.archive.size, 0);
  assert.equal(state.tags.length, 0);
  assert.equal(state.connections.length, 1);
  assert.equal(state.connections[0].reason, 'unrelated');
});

test('account data deletion removes only the signed-in user personal data', async () => {
  const otherUserId = '22222222-2222-4222-8222-222222222222';
  state.works.set('shared:work', {id: 'shared:work', title: '공용 작품'});
  state.archive.set(`${userId}:mine`, {user_id: userId, work_id: 'mine'});
  state.archive.set(`${otherUserId}:theirs`, {user_id: otherUserId, work_id: 'theirs'});
  state.tags.push({user_id: userId, work_id: 'mine', tag: '기억'}, {user_id: otherUserId, work_id: 'theirs', tag: '성장'});
  state.connections.push({user_id: userId, from_work_id: 'mine'}, {user_id: otherUserId, from_work_id: 'theirs'});
  state.feedback.set(`${userId}:mine:target:deep`, {user_id: userId});
  state.feedback.set(`${otherUserId}:theirs:target:deep`, {user_id: otherUserId});
  state.metadataReports.push({id:901,user_id:userId,status:'pending'},{id:902,user_id:otherUserId,status:'pending'});

  const wrongConfirmation = await worker.fetch(new Request('https://site.test/api/account-data', {
    method: 'DELETE', headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({confirmation: 'delete'})
  }), env);
  assert.equal(wrongConfirmation.status, 400);
  assert.equal(state.archive.size, 2);

  const result = await worker.fetch(new Request('https://site.test/api/account-data', {
    method: 'DELETE', headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({confirmation: 'DELETE'})
  }), env);
  assert.equal(result.status, 200);
  const deleted=await result.json();
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.scope.includes('metadata-reports'),true);
  assert.equal(deleted.counts.metadataReports,1);
  assert.equal([...state.archive.values()].every(item => item.user_id === otherUserId), true);
  assert.equal(state.tags.every(item => item.user_id === otherUserId), true);
  assert.equal(state.connections.every(item => item.user_id === otherUserId), true);
  assert.equal([...state.feedback.values()].every(item => item.user_id === otherUserId), true);
  assert.equal(state.metadataReports.every(item=>item.user_id===otherUserId),true);
  assert.equal(state.works.has('shared:work'), true);
});

test('archive management updates review, status, and Taste DNA', async () => {
  const work = {id: 'book:managed', title: '관리할 책', creator: '작가', mediaType: 'BOOK', description: '기억과 성장에 관한 책', source: 'Open Library'};
  let response = await worker.fetch(new Request('https://site.test/api/archive', {
    method: 'POST', headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({work, rating: 3, myComment: '처음 기록'})
  }), env);
  assert.equal(response.status, 201);

  response = await worker.fetch(new Request(`https://site.test/api/archive/${encodeURIComponent(work.id)}`, {
    method: 'PATCH', headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({rating: 5, myComment: '기억과 성장이 오래 남았다.', archiveState: 'planned'})
  }), env);
  assert.equal(response.status, 200);
  const updated = await response.json();
  assert.equal(updated.work.rating, 5);
  assert.equal(updated.work.myComment, '기억과 성장이 오래 남았다.');
  assert.equal(updated.work.archiveState, 'planned');
  assert.ok(updated.work.analysis.tags.some(tag => tag.tag === '기억'));

  response = await worker.fetch(new Request('https://site.test/api/archive', {headers}), env);
  const data = await response.json();
  assert.equal(data.engine, 'archive-management-v1');
  assert.equal(data.items[0].archiveState, 'planned');
  assert.ok(data.items[0].updatedAt);
});

test('connection graph normalizes archived snake_case work metadata', async () => {
  state.connections.push({
    user_id: userId,
    from_work_id: 'book:source',
    to_work_id: 'anime:target',
    connection_type: 'archive',
    reason: 'Taste DNA 연결',
    score: .91,
    shared_tags: ['기억'],
    work_json: {id: 'anime:target', external_id: '300', title: '대상 작품', original_title: 'Target', creator: '감독', release_year: 1995, media_type: 'ANIME', poster_url: 'https://images.test/poster.jpg', description: '설명', tags: ['기억'], source: 'AniList'}
  });
  const result = await worker.fetch(new Request('https://site.test/api/connections', {headers}), env);
  assert.equal(result.status, 200);
  const item = (await result.json()).items[0];
  assert.equal(item.mediaType, 'ANIME');
  assert.equal(item.year, 1995);
  assert.equal(item.externalId, '300');
  assert.equal(item.posterUrl, 'https://images.test/poster.jpg');
  assert.equal(item.fromWorkId, 'book:source');
});

test('archive endpoints reject unauthenticated requests', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/archive'), env);
  assert.equal(result.status, 401);
});

test('external Sites user IDs map to a stable UUID and archive GET stays read-only', async () => {
  const externalHeaders = {
    'oai-authenticated-user-id': 'appgprj_example~external_visitor_123',
    'oai-authenticated-user-email': 'external@example.com',
    'content-type': 'application/json'
  };
  const empty = await worker.fetch(new Request('https://site.test/api/archive', {headers: externalHeaders}), env);
  assert.equal(empty.status, 200);
  assert.equal(state.profileWrites, 0);

  const save = await worker.fetch(new Request('https://site.test/api/archive', {
    method: 'POST',
    headers: externalHeaders,
    body: JSON.stringify({work: {id: 'anilist:30', externalId: '30', title: '신세기 에반게리온', creator: '안노 히데아키', year: 1995, mediaType: 'ANIME'}, rating: 5, myComment: '정체성과 고독'})
  }), env);
  assert.equal(save.status, 201);
  assert.equal(state.profileWrites, 1);
  const savedUserId = [...state.archive.values()][0].user_id;
  assert.match(savedUserId, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

  const archive = await worker.fetch(new Request('https://site.test/api/archive', {headers: externalHeaders}), env);
  const data = await archive.json();
  assert.equal(archive.status, 200);
  assert.equal(data.items.length, 1);
  assert.equal(data.items[0].title, '신세기 에반게리온');
  assert.equal(state.profileWrites, 1);
});

test('Sites email-only authentication maps to a stable private UUID', async () => {
  const emailOnly = {'oai-authenticated-user-email': 'email-only@example.com'};
  const first = await worker.fetch(new Request('https://site.test/api/archive', {headers: emailOnly}), env);
  const second = await worker.fetch(new Request('https://site.test/api/archive', {headers: emailOnly}), env);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(state.profileWrites, 0);
});

test('hostile media types are normalized and cannot trap Taste DNA generation', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/archive', {
    method: 'POST',
    headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({
      work: {id: 'hostile:1', title: 'x', mediaType: 'constructor', year: 1e12, posterUrl: 'javascript:alert(1)'},
      rating: 3.5
    })
  }), env);
  assert.equal(result.status, 201);
  const saved = await result.json();
  assert.equal(saved.work.mediaType, 'OTHER');
  assert.equal(saved.work.year, null);
  assert.equal(saved.work.posterUrl, null);
  assert.equal(saved.work.rating, 4);
  assert.ok(saved.work.analysis.tags.length >= 6);
});

test('manga series keep their media type and Wikipedia cover when archived', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/archive', {
    method: 'POST',
    headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({work: {id: 'googlebooks:fma', title: '강철의 연금술사', creator: 'Hiromu Arakawa', mediaType: 'MANGA', posterUrl: 'https://upload.wikimedia.org/fma-volume-1.jpg'}, rating: 5})
  }), env);
  assert.equal(result.status, 201);
  const saved = await result.json();
  assert.equal(saved.work.mediaType, 'MANGA');
  assert.equal(saved.work.posterUrl, 'https://upload.wikimedia.org/fma-volume-1.jpg');
});

test('shared work metadata is immutable after the first insert', async () => {
  const firstWork = {id: 'book:shared', title: '원래 제목', mediaType: 'BOOK'};
  const secondWork = {id: 'book:shared', title: '<img src=x onerror=alert(1)>', mediaType: 'BOOK'};
  const secondHeaders = {...headers, 'oai-authenticated-user-id': '22222222-2222-4222-8222-222222222222'};
  for (const [work, requestHeaders] of [[firstWork, headers], [secondWork, secondHeaders]]) {
    const result = await worker.fetch(new Request('https://site.test/api/archive', {
      method: 'POST',
      headers: {...requestHeaders, 'content-type': 'application/json'},
      body: JSON.stringify({work, rating: 5})
    }), env);
    assert.equal(result.status, 201);
  }
  assert.equal(state.works.get('book:shared').title, '원래 제목');
  const firstArchive = await worker.fetch(new Request('https://site.test/api/archive', {headers}), env);
  const secondArchive = await worker.fetch(new Request('https://site.test/api/archive', {headers: secondHeaders}), env);
  assert.equal((await firstArchive.json()).items[0].title, '원래 제목');
  assert.equal((await secondArchive.json()).items[0].title, '<img src=x onerror=alert(1)>');
});

test('malformed JSON is reported as a client error', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/archive', {
    method: 'POST',
    headers: {...headers, 'content-type': 'application/json'},
    body: '{'
  }), env);
  assert.equal(result.status, 400);
});

test('JSON null and malformed archive IDs are reported as client errors', async () => {
  const nullBody = await worker.fetch(new Request('https://site.test/api/archive', {
    method: 'POST',
    headers: {...headers, 'content-type': 'application/json'},
    body: 'null'
  }), env);
  assert.equal(nullBody.status, 400);

  const malformedId = await worker.fetch(new Request('https://site.test/api/archive/%E0%A4%A', {
    method: 'DELETE',
    headers
  }), env);
  assert.equal(malformedId.status, 400);
});

test('Taste DNA is stored as a 25-dimensional vector and similarities are returned', async () => {
  const works = [
    {id: 'book:memory', title: '기억의 책', mediaType: 'BOOK', description: '기억과 상실, 가족'},
    {id: 'film:memory', title: '기억의 영화', mediaType: 'FILM', description: '기억과 상실, 사랑'}
  ];
  for (const work of works) {
    const result = await worker.fetch(new Request('https://site.test/api/archive', {
      method: 'POST',
      headers: {...headers, 'content-type': 'application/json'},
      body: JSON.stringify({work, rating: 5, myComment: '기억과 상실이 좋았다'})
    }), env);
    assert.equal(result.status, 201);
  }
  for (const item of state.archive.values()) assert.equal(vector(item.taste_vector).length, 25);

  const result = await worker.fetch(new Request('https://site.test/api/taste-similarities', {headers}), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.engine, 'pgvector-cosine-v1');
  assert.equal(data.dimensions, 25);
  assert.equal(data.edges.length, 1);
  assert.ok(data.edges[0].similarity > 0 && data.edges[0].similarity <= 1);
});

test('archive GET remains read-only and returns legacy work_json without backfill', async () => {
  for (const [index, title] of ['오래된 기억', '잊힌 기억'].entries()) {
    const id = `legacy:${index}`;
    const work = {id, title, creator: '작가', media_type: index ? 'FILM' : 'BOOK', tags: [], source: 'legacy'};
    state.works.set(id, work);
    state.archive.set(`${userId}:${id}`, {user_id: userId, work_id: id, work_json: work, analysis_json: {tags: [{tag: '기억', score: .8}, {tag: '상실', score: .7}]}});
  }
  const first = await worker.fetch(new Request('https://site.test/api/archive', {headers}), env);
  assert.equal(first.status, 200);
  assert.equal((await first.json()).items.length, 2);
  assert.ok([...state.archive.values()].every(item => !item.taste_vector));
  assert.equal(state.connections.length, 0);
  assert.equal(state.profileWrites, 0);

  const second = await worker.fetch(new Request('https://site.test/api/archive', {headers}), env);
  assert.equal(second.status, 200);
  assert.equal(state.connections.length, 0);
  assert.equal(state.profileWrites, 0);
});

test('live recommendations cross media and explain the shared Taste DNA', async () => {
  state.archive.set(`${userId}:openlibrary:/works/OL1W`, {
    user_id: userId,
    work_id: 'openlibrary:/works/OL1W',
    work_json: {id: 'openlibrary:/works/OL1W', title: '기억의 책', media_type: 'BOOK'}
  });
  state.works.set('catalog:film:memory', {
    id: 'catalog:film:memory', title: '기억의 영화', original_title: null, creator: '감독',
    release_year: 2024, media_type: 'FILM', poster_url: null,
    description: '기억과 상실, 가족과 우주를 다루는 영화', tags: ['기억', '상실'], source: 'Catalog',
    taste_analysis: {engine: 'metadata-lexicon-v1', tags: [
      {tag: '기억', category: 'STORY', score: .94}, {tag: '상실', category: 'MOOD', score: .91},
      {tag: '가족', category: 'STORY', score: .83}, {tag: '미지와 우주', category: 'IDEA', score: .8}
    ]},
    taste_vector: catalogVector({기억: .94, 상실: .91, 가족: .83, '미지와 우주': .8})
  });
  const result = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST',
    headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({
      work: {id: 'book:source', title: '기억을 걷는 사람', mediaType: 'BOOK', description: '기억과 상실, 가족과 우주'},
      mode: 'deep'
    })
  }), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.engine, 'pgvector-catalog-feedback-v1');
  assert.ok(data.diagnostics.pgvectorCandidates >= 1);
  assert.equal(data.diagnostics.dimensions, 25);
  assert.ok(data.items.every(item => typeof item.personalization === 'number'));
  assert.equal(data.diagnostics.catalogFirst, true);
  assert.deepEqual(data.diagnostics.queries, []);
  assert.ok(data.diagnostics.mediaTypes.length >= 1);
  assert.ok(data.items.length >= 1);
  assert.ok(data.items.some(item => item.mediaType !== 'BOOK'));
  assert.ok(data.items.every(item => item.id !== 'openlibrary:/works/OL1W'));
  assert.equal(data.diagnostics.excludedSaved, 1);
  assert.ok(data.items.every(item => item.reason && item.similarity > 0));
  assert.ok(data.items.every(item => item.editorialIntro && !item.editorialIntro.includes('기억을 걷는 사람에서')));
  assert.ok(data.items.every(item => item.persisted));
  assert.equal(state.connections.length, data.items.length);

  const cached = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST',
    headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({work: {id: 'book:source', title: '기억을 걷는 사람', mediaType: 'BOOK', description: '기억과 상실, 가족과 우주'}, mode: 'deep'})
  }), env);
  const cachedData = await cached.json();
  assert.equal(cachedData.cached, true);
  assert.equal(cachedData.items.length, data.items.length);
  assert.ok(cachedData.items.every(item => item.editorialIntro));

  const graph = await worker.fetch(new Request('https://site.test/api/connections', {headers}), env);
  assert.equal(graph.status, 200);
  assert.equal((await graph.json()).items.length, data.items.length);
});

test('negative recommendation feedback is persisted and excludes the work', async () => {
  const work = {id: 'book:source', title: '기억을 걷는 사람', mediaType: 'BOOK', description: '기억과 상실, 가족과 우주'};
  const first = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST', headers: {...headers, 'content-type': 'application/json'}, body: JSON.stringify({work, mode: 'deep'})
  }), env);
  const firstData = await first.json();
  assert.ok(firstData.items.length > 0);
  const rejected = firstData.items[0];

  const feedback = await worker.fetch(new Request('https://site.test/api/recommendation-feedback', {
    method: 'POST', headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({fromWorkId: work.id, toWorkId: rejected.id, mode: 'deep', value: -1, sharedTags: rejected.sharedTags})
  }), env);
  assert.equal(feedback.status, 200);
  assert.equal((await feedback.json()).learnedTags, rejected.sharedTags.length);
  assert.equal(state.feedback.size, 1);

  const next = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST', headers: {...headers, 'content-type': 'application/json'}, body: JSON.stringify({work, mode: 'deep'})
  }), env);
  const nextData = await next.json();
  assert.ok(nextData.items.every(item => item.id !== rejected.id));
  assert.equal(nextData.diagnostics.rejected, 1);
  assert.equal(nextData.diagnostics.globalFeedbackSignals, 1);
  assert.equal(nextData.diagnostics.preferenceTags, rejected.sharedTags.length);
  assert.equal(state.backfillCalls, 0);
});

test('hiding every visible recommendation backfills with different works', async () => {
  const work = {id: 'book:hide-all', title: '숨김 회귀 테스트', mediaType: 'BOOK', description: '기억과 상실, 가족과 우주'};
  const first = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST', headers: {...headers, 'content-type': 'application/json'}, body: JSON.stringify({work, mode: 'deep'})
  }), env);
  const firstData = await first.json();
  assert.equal(first.status, 200);
  assert.ok(firstData.items.length > 0);
  const rejected = new Set(firstData.items.map(item => item.id));

  for (const item of firstData.items) {
    const feedback = await worker.fetch(new Request('https://site.test/api/recommendation-feedback', {
      method: 'POST', headers: {...headers, 'content-type': 'application/json'},
      body: JSON.stringify({fromWorkId: work.id, toWorkId: item.id, mode: 'deep', value: -1, sharedTags: item.sharedTags})
    }), env);
    assert.equal(feedback.status, 200);
  }

  const next = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST', headers: {...headers, 'content-type': 'application/json'}, body: JSON.stringify({work, mode: 'deep'})
  }), env);
  const nextData = await next.json();
  assert.equal(next.status, 200);
  assert.ok(nextData.items.length > 0);
  assert.ok(nextData.items.every(item => !rejected.has(item.id)));
  assert.ok(state.connections.every(row => !rejected.has(row.to_work_id)));
  assert.equal(state.backfillCalls, 0);
});

test('Taste profile exposes preference signals learned from recommendation feedback', async () => {
  state.feedback.set('positive', {user_id: userId, from_work_id: 'a', to_work_id: 'b', connection_mode: 'deep', value: 1, shared_tags: ['기억', '고독']});
  state.feedback.set('negative', {user_id: userId, from_work_id: 'a', to_work_id: 'c', connection_mode: 'deep', value: -1, shared_tags: ['폭력']});
  const result = await worker.fetch(new Request('https://site.test/api/taste-profile', {headers}), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.engine, 'taste-profile-feedback-v2');
  assert.equal(data.feedbackCount, 2);
  assert.deepEqual(data.learnedTags.map(item => [item.tag, item.sentiment]), [['기억', 'more'], ['고독', 'more'], ['폭력', 'less']]);
});

test('recommendations remain available for an unsaved work without sign-in', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({work: {id: 'googlebooks:norwegian-wood', title: '노르웨이의 숲', mediaType: 'BOOK', description: '사랑과 상실, 고독을 통과하는 청춘'}, mode: 'deep'})
  }), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.engine, 'metadata-catalog-safety-net-v1');
  assert.equal(data.diagnostics.builtInSafetyNet, true);
  assert.ok(data.items.length >= 3);
  assert.ok(data.items.some(item => item.mediaType !== 'BOOK'));
  assert.ok(data.items.every(item => item.fromWorkId === 'googlebooks:norwegian-wood'));
  assert.ok(data.items.every(item => item.persisted === false));
});

test('short native titles match the reviewed anime without calling providers', async () => {
  for (const query of ['지', '지.', 'チ。']) {
    const response = await worker.fetch(new Request(`https://site.test/api/search?q=${encodeURIComponent(query)}`), env);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.deepEqual(data.sources, {'검수 카탈로그':'ok'});
    assert.deepEqual(data.items.map(({id,mediaType,year}) => [id,mediaType,year]), [['tmdb:tv:204635','ANIME',2024]]);
    assert.ok(data.items[0].posterUrl);
  }
  const unknown = await worker.fetch(new Request('https://site.test/api/search?q=뷁'),env);
  assert.deepEqual((await unknown.json()).items, []);
  const full = await worker.fetch(new Request(`https://site.test/api/search?q=${encodeURIComponent('Orb: On the Movements of the Earth')}`),env);
  assert.equal((await full.json()).items[0].id,'tmdb:tv:204635');
});

test('recognition affects featured rankings and discovery excludes recognized works', async () => {
  const work = {id:'recognition:test', title:'기억과 기술', year:2022, creator:'작가', mediaType:'BOOK', description:'기억과 상실, 고독과 기술의 관계를 다룬 이야기.'};
  const recommend = async scope => {
    const response = await worker.fetch(new Request('https://site.test/api/recommendations', {
      method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({work, mode:'deep', scope})
    }), env);
    assert.equal(response.status,200);
    return (await response.json()).items;
  };
  const featured = await recommend('featured');
  assert.ok(featured.some(item => item.recognition?.length));
  const discovery = await recommend('discovery');
  assert.ok(discovery.length);
  assert.ok(discovery.every(item => !item.recognition?.length && item.year && item.posterUrl && item.editorialIntro));
});

test('recommendations use the built-in catalog when every external provider fails', async () => {
  state.failProviders = true;
  const result = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({work: {id: 'unknown:any-work', title: '어떤 작품', mediaType: 'OTHER', description: '기억과 관계를 다루는 작품'}, mode: 'story'})
  }), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.ok(data.items.length >= 3);
  assert.equal(data.diagnostics.builtInSafetyNet, true);
  assert.ok(new Set(data.items.map(item => item.mediaType)).size >= 2);
});

test('all connection modes satisfy the release quality gate', async () => {
  state.failProviders = true;
  const work = {id: 'quality:persona', title: '퍼소나', creator: '잉마르 베리만', year: 1966, mediaType: 'FILM', description: '침묵과 얼굴, 정체성의 균열을 응시하는 영화'};
  const signatures = new Set();
  for (const mode of ['story', 'mood', 'idea', 'visual', 'deep']) {
    const response = await worker.fetch(new Request('https://site.test/api/recommendations', {
      method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({work, mode})
    }), env);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.items.length, 3);
    assert.equal(new Set(data.items.map(item => item.id)).size, data.items.length);
    assert.ok(new Set(data.items.map(item => item.mediaType)).size >= 2);
    assert.ok(data.items.every(item => Number.isInteger(item.year) && item.year >= 1800));
    assert.ok(data.items.every(item => item.creator && item.posterUrl));
    assert.ok(data.items.every(item => item.editorialIntro?.endsWith('작품.')));
    assert.ok(data.items.every(item => !item.editorialIntro.includes(`${work.title}에서`)));
    signatures.add(data.items.map(item => item.id).join('|'));
  }
  assert.ok(signatures.size >= 3);
});

test('malformed client analysis cannot break the public recommendation fallback', async () => {
  const result = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({work: {id: 'unknown:malformed', title: '불완전한 작품', mediaType: 'OTHER', analysis: {tags: [null]}}, mode: 'deep'})
  }), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.items.length, 3);
});

test('recommendation learning metrics are anonymous, deduplicated, and reviewer-only',async()=>{
  state.recommendationMetrics=[];state.failProviders=true;
  const sourceWork={id:'metric:source',title:'지표 출발 작품',creator:'감독',year:2020,mediaType:'FILM',description:'추천 지표 검증을 위한 충분한 길이의 작품 설명입니다.'};
  const recommendation=await worker.fetch(new Request('https://site.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({work:sourceWork,mode:'deep'})}),env),recommendationData=await recommendation.json();
  assert.equal(recommendation.status,200);assert.equal(recommendationData.items.length,3);
  assert.ok(recommendationData.items.every(item=>item.fromMediaType==='FILM'));
  assert.equal(state.recommendationMetrics.length,0);
  const emit=(types,extra={},targetMediaType='BOOK')=>worker.fetch(new Request('https://site.test/api/recommendation-events',{
    method:'POST',headers:{'content-type':'application/json',...extra},body:JSON.stringify({events:types.map(eventType=>({
      eventType,mode:'deep',sourceMediaType:'FILM',targetMediaType,count:90,userId,traffic:'live'
    }))})
  }),env);
  assert.equal((await emit(['save'])).status,400);
  assert.equal((await emit(['impression','click','open','impression'])).status,200);
  assert.equal((await emit(['impression','click','open'],{},'FILM')).status,200);
  assert.equal((await emit(['impression','click','open'],{'x-taste-check':'1'})).status,200);
  assert.equal((await emit(['click'],{'user-agent':'HeadlessChrome'})).status,200);
  state.recommendationMetrics.push({event_type:'impression',traffic:'legacy',event_count:55});
  const target=recommendationData.items[0],feedbackBody={fromWorkId:sourceWork.id,toWorkId:target.id,mode:'deep',value:1,sharedTags:[],sourceMediaType:'FILM',targetMediaType:target.mediaType};
  for(let i=0;i<2;i++){const result=await worker.fetch(new Request('https://site.test/api/recommendation-feedback',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(feedbackBody)}),env);assert.equal(result.status,200)}
  assert.equal(state.recommendationMetrics.filter(row=>row.event_type==='like').reduce((sum,row)=>sum+row.event_count,0),1);
  const savedWork={id:'metric:saved-book',title:'지표 저장 작품',creator:'작가',year:2021,mediaType:'BOOK',posterUrl:'https://image.example/book.jpg',description:'추천에서 성좌 저장으로 이어지는 흐름을 검증하기 위한 작품 설명입니다.',editorialIntro:'추천이 실제 저장으로 이어지는지 확인하는 작품.'},archiveBody={work:savedWork,rating:5,myComment:'좋아요',recommendationContext:{fromWorkId:sourceWork.id,mode:'deep',sourceMediaType:'FILM'}};
  for(let i=0;i<2;i++){const result=await worker.fetch(new Request('https://site.test/api/archive',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(archiveBody)}),env);assert.equal(result.status,201)}
  assert.equal(state.recommendationMetrics.filter(row=>row.event_type==='save').reduce((sum,row)=>sum+row.event_count,0),1);
  const denied=await worker.fetch(new Request('https://site.test/api/recommendation-metrics',{headers}),env);assert.equal(denied.status,403);
  const reviewerId='77777777-7777-4777-8777-777777777777',reviewerEnv={...env,METADATA_REVIEWER_IDS:reviewerId},dashboard=await worker.fetch(new Request('https://site.test/api/recommendation-metrics?days=30',{headers:{'oai-authenticated-user-id':reviewerId}}),reviewerEnv),data=await dashboard.json();
  assert.equal(dashboard.status,200);assert.equal(data.totals.impressions,3);
  assert.equal(data.totals.clicks,2);assert.equal(data.totals.opens,2);assert.equal(data.totals.crossMediaOpens,1);
  assert.equal(data.totals.crossMediaRate,0.5);assert.equal(data.totals.openSaveRate,0.5);
  assert.equal(data.totals.crossMediaSaveRate,1);assert.equal(data.checks.clicks,2);assert.equal(data.legacy.impressions,55);
  assert.equal(data.totals.likes,1);assert.equal(data.totals.saves,1);
  assert.deepEqual(data.privacy,{userIdentifiers:false,workIdentifiers:false,freeText:false,retentionDays:730,aggregation:'daily'});
  assert.equal(JSON.stringify(state.recommendationMetrics).includes(userId),false);assert.equal(JSON.stringify(state.recommendationMetrics).includes(target.id),false);
});

test('authenticated recommendations fall back when profile persistence fails', async () => {
  state.failProfiles = true;
  const result = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST',
    headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({work: {id: 'googlebooks:norwegian-wood', title: '노르웨이의 숲', mediaType: 'BOOK', description: '사랑과 상실, 고독을 통과하는 청춘'}, mode: 'deep'})
  }), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.engine, 'metadata-catalog-safety-net-v1');
  assert.ok(data.items.length >= 3);
});

test('recommendation indexing runs in background without counting unseen cards', {timeout:2000}, async t => {
  const pending=[],writes=[];
  state.recommendationMetrics=[];
  const fetchBefore=globalThis.fetch;
  const {promise,resolve}=Promise.withResolvers();
  t.mock.method(globalThis,'fetch',async (input,init)=>{
    const {pathname}=new URL(input);
    if(pathname.endsWith('/upsert_work_catalog')||pathname.endsWith('/record_recommendation_metrics')){
      writes.push(pathname.split('/').at(-1));
      await promise;
    }
    return fetchBefore(input,init);
  });
  try{
    const result=await worker.fetch(new Request('https://site.test/api/recommendations',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({work:{id:'book:source',title:'희극',mediaType:'BOOK',
        analysis:{tags:[{tag:'유머와 아이러니',category:'MOOD',score:1}]}},mode:'deep',scope:'discovery'})
    }),env,{waitUntil:job=>pending.push(job)});
    assert.equal(result.status,200);
    const data=await result.json();
    assert.equal(data.diagnostics.catalogFirst,false);
    assert.equal(data.items.length,3);
    assert.deepEqual(writes,['upsert_work_catalog']);
    assert.equal(pending.length,1);
    assert.equal(state.recommendationMetrics.length,0);
  }finally{
    resolve();
    await Promise.all(pending);
  }
  assert.equal(state.recommendationMetrics.length,0);
});

test('catalog indexing ignores client-owned metadata, recomputes analysis, and deduplicates IDs', async () => {
  state.failProfiles = false;
  state.failProviders = false;
  state.works.set('openlibrary:/works/OL1W', {id: 'openlibrary:/works/OL1W', title: '기억의 책', source: 'Open Library'});
  const result = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({
      work: {
        id: 'openlibrary:/works/OL1W', title: 'HACKED TITLE', mediaType: 'BOOK',
        analysis: {tags: [{tag: '유머와 아이러니', category: 'MOOD', score: 999}], aiComment: 'PRIVATE: do not persist'}
      },
      mode: 'deep', scope: 'discovery'
    })
  }), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.diagnostics.catalogFirst, false);
  assert.ok(data.diagnostics.catalogIndexed > 0);
  assert.equal(state.works.get('openlibrary:/works/OL1W').title, '기억의 책');
  assert.notEqual(state.works.get('openlibrary:/works/OL1W').taste_analysis?.aiComment, 'PRIVATE: do not persist');
});

test('catalog analysis remains internal and mode weighting changes the pgvector query', async () => {
  state.catalogQueries.length = 0;
  state.works.set('catalog:private-analysis', {
    id: 'catalog:private-analysis', title: '비공개 분석 오염 작품', creator: '작가', media_type: 'FILM',
    description: '기억과 상실', tags: ['기억', '상실'], source: 'Catalog',
    taste_analysis: {tags: [{tag: '기억', category: 'STORY', score: .9}], aiComment: 'PRIVATE: leaked review'},
    taste_vector: catalogVector({기억: .9, 상실: .8})
  });
  const work = {
    id: 'mode:test', title: '모드 테스트', mediaType: 'BOOK',
    analysis: {tags: [
      {tag: '기억', category: 'STORY', score: .9},
      {tag: '상실', category: 'MOOD', score: .8}
    ]}
  };
  const responses = [];
  for (const mode of ['story', 'mood']) {
    const response = await worker.fetch(new Request('https://site.test/api/recommendations', {
      method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({work, mode})
    }), env);
    responses.push(await response.json());
  }
  assert.equal(state.catalogQueries.length, 2);
  assert.notEqual(state.catalogQueries[0], state.catalogQueries[1]);
  assert.ok(responses.flatMap(data => data.items).every(item => !('analysis' in item)));
  assert.doesNotMatch(JSON.stringify(responses), /PRIVATE: leaked review/);
});

test('saved and rejected titles stay excluded across provider IDs', async () => {
  state.feedback.clear();
  state.connections = [];
  state.failProfiles = false;
  state.archive.set(`${userId}:tmdb:movie:152601`, {
    user_id: userId,
    work_id: 'tmdb:movie:152601',
    work_json: {id: 'tmdb:movie:152601', title: 'Her', media_type: 'FILM'}
  });
  const source = {id: 'title-exclusion:source', title: '관계의 경계', mediaType: 'BOOK', description: '사랑과 고독, 기술과 미래'};
  let response = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST', headers: {...headers, 'content-type': 'application/json'}, body: JSON.stringify({work: source, mode: 'idea'})
  }), env);
  let data = await response.json();
  assert.ok(data.items.every(item => item.title !== 'Her'));

  state.archive.delete(`${userId}:tmdb:movie:152601`);
  state.works.set('fallback:film:her', {...state.works.get('fallback:film:her'), id: 'fallback:film:her', title: 'Her'});
  response = await worker.fetch(new Request('https://site.test/api/recommendation-feedback', {
    method: 'POST', headers: {...headers, 'content-type': 'application/json'},
    body: JSON.stringify({fromWorkId: source.id, toWorkId: 'fallback:film:her', mode: 'idea', value: -1, sharedTags: ['기술과 미래']})
  }), env);
  assert.equal(response.status, 200);
  state.works.set('tmdb:movie:her-alternate', {
    id: 'tmdb:movie:her-alternate', title: 'Her', creator: 'Spike Jonze', media_type: 'FILM',
    description: '기술과 사랑', tags: ['기술과 미래'], source: 'TMDB',
    taste_analysis: {tags: [{tag: '기술과 미래', category: 'IDEA', score: .95}]},
    taste_vector: catalogVector({'기술과 미래': .95})
  });
  response = await worker.fetch(new Request('https://site.test/api/recommendations', {
    method: 'POST', headers: {...headers, 'content-type': 'application/json'}, body: JSON.stringify({work: source, mode: 'idea'})
  }), env);
  data = await response.json();
  assert.ok(data.items.every(item => item.title !== 'Her'));
});

test('constellation graph combines Taste DNA similarity with saved discovery paths', async () => {
  const first = 'constellation:first';
  const second = 'constellation:second';
  state.works.set(first, {id: first, title: '첫 번째 별', media_type: 'BOOK', creator: '작가', tags: ['기억']});
  state.works.set(second, {id: second, title: '두 번째 별', media_type: 'FILM', creator: '감독', tags: ['기억']});
  state.archive.set(`${userId}:${first}`, {
    user_id: userId, work_id: first, work_json: state.works.get(first), rating: 5,
    analysis_json: {tags: [{tag: '기억', category: 'STORY', score: .9}]},
    taste_vector: catalogVector({기억: .9})
  });
  state.archive.set(`${userId}:${second}`, {
    user_id: userId, work_id: second, work_json: state.works.get(second), rating: 4,
    analysis_json: {tags: [{tag: '기억', category: 'STORY', score: .85}]},
    taste_vector: catalogVector({기억: .85})
  });
  state.connections.push({
    user_id: userId, from_work_id: first, to_work_id: second, connection_type: 'story:v3',
    reason: '기억을 다루는 방식이 연결됩니다.', score: .92, shared_tags: ['기억'], work_json: state.works.get(second)
  });
  const result = await worker.fetch(new Request('https://site.test/api/constellation', {headers}), env);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.engine, 'constellation-graph-v2');
  assert.ok(data.nodes.some(node => node.id === first));
  assert.ok(data.nodes.some(node => node.id === second));
  const edge = data.edges.find(item => new Set([item.sourceId, item.targetId]).has(first) && new Set([item.sourceId, item.targetId]).has(second));
  assert.ok(edge);
  assert.equal(edge.discovery, true);
  assert.ok(edge.sharedTags.includes('기억'));
  assert.ok(data.stats.connections >= 1);
  assert.ok(data.bridge);
});

test('recent navigation excludes returning titles even under a different provider ID', async()=>{
  const recommend=async(work,recent=[],mode='deep')=>{
    const response=await worker.fetch(new Request('https://site.test/api/recommendations',{
      method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'journey-test'},
      body:JSON.stringify({work,mode,recent})
    }),{});
    assert.equal(response.status,200);
    const {items}=await response.json();
    assert.equal(items.length,3);
    assert.equal(new Set(items.map(w=>w.title)).size,3);
    for(const item of items)assert.ok(![work.title,...recent].includes(item.title),item.title);
    return items;
  };
  let work={id:'other:38',title:'이터널 선샤인',year:2004,mediaType:'FILM'};
  const recent=['설국','퍼소나'];
  for(let i=0;i<7;i++){
    const items=await recommend(work,recent);
    recent.push(work.title);
    work=items[0];
  }
  const persona={id:'film:797',title:'퍼소나',year:1966,mediaType:'FILM'};
  const amadeus={id:'film:279',title:'아마데우스',year:1984,mediaType:'FILM'};
  for(const mode of ['deep','idea','story','mood','visual']){
    const titles=async w=>(await recommend(w,[],mode)).map(item=>item.title).sort();
    assert.notDeepEqual(await titles(persona),await titles(amadeus));
  }
});

test('one-letter Dune includes book and both distinct films, filtered by media when requested',async()=>{
  for(const q of ['듄','듄 영화']){
    const data=await (await worker.fetch(new Request('https://site.test/api/search?q='+encodeURIComponent(q)),env)).json();
    assert.deepEqual(data.items.map(w=>w.year).sort(),q==='듄'?[1965,1984,2021]:[1984,2021]);
    assert.ok(data.items.every(w=>w.posterUrl&&w.creator&&w.editorialIntro.endsWith('작품.')));
  }
});

test('search preserves same-year numbered films and removes trailers, study aids and unrelated shorts', async t=>{
  const previous=globalThis.fetch;
  t.after(()=>{globalThis.fetch=previous});
  globalThis.fetch=async input=>{
    const url=new URL(input);
    if(url.hostname==='api.themoviedb.org'){
      const results=['달빛 산책','달빛 산책 2','달빛 산책: 공식 예고편','달빛 산책 (비하인드 영상)','달빛 산책 - Official Trailer','달'].map(
        (title,i)=>({title,id:i+1,media_type:'movie',release_date:'2025-03-12'}));
      return Response.json({results});
    }
    if(url.hostname==='ko.wikipedia.org')return Response.json({query:{pages:[
      {pageid:1,title:'달빛 산책 (2025년 영화)',terms:{description:['2025년 영화']}},
      {pageid:2,title:'달빛 산책 등장인물 목록',terms:{description:['영화의 등장인물 목록']}}
    ]}});
    if(url.hostname==='www.googleapis.com')return Response.json({items:[
      {id:'guide',volumeInfo:{title:'달빛 산책: Study Guide',publisher:'Study',publishedDate:'2025'}},
      {id:'reader',volumeInfo:{title:'달빛 산책',publisher:'인쇄',publishedDate:'2025',categories:['만화']}}
    ]});
    return Response.json({});
  };
  const result=await worker.fetch(new Request('https://site.test/api/search?q=달빛%20산책'),{TMDB_READ_TOKEN:'fixture',GOOGLE_BOOKS_API_KEY:'fixture'});
  assert.equal(result.status,200);
  const {items}=await result.json();
  assert.deepEqual(items.map(w=>w.mediaType+':'+w.title).sort(),['FILM:달빛 산책','FILM:달빛 산책 2','MANGA:달빛 산책']);
  assert.equal(new Set(items.map(w=>w.canonicalKey)).size,3);
});

test('search does not merge same-title comics with different credited authors',async t=>{
  const previous=globalThis.fetch;
  t.after(()=>{globalThis.fetch=previous});
  globalThis.fetch=async input=>{
    if(new URL(input).hostname==='www.googleapis.com')return Response.json({items:['나연','나연','하준'].map((author,i)=>({
      id:String(i), volumeInfo:{title:'푸른 정원 '+(i+1)+'권',authors:[author],publisher:'인쇄',publishedDate:'2025',categories:['Manga']}
    }))});
    return Response.json({});
  };
  const response=await worker.fetch(new Request('https://site.test/api/search?q=푸른%20정원'),{GOOGLE_BOOKS_API_KEY:'fixture'});
  const {items}=await response.json();
  assert.deepEqual(items.map(w=>[w.creator,w.editionCount]),[['나연',2],['하준',1]]);
  assert.equal(new Set(items.map(w=>w.canonicalKey)).size,2);
});

test('a slow source cannot hide verified titles or block a media-specific search',async t=>{
  const previous=globalThis.fetch,hosts=[];
  t.after(()=>{globalThis.fetch=previous});
  let slow=true;
  globalThis.fetch=async(input,{signal}={})=>{
    const host=new URL(input).hostname;
    hosts.push(host);
    if(host==='www.wikidata.org'&&slow){
      return new Promise((resolve,reject)=>{
        const guard=setTimeout(()=>resolve(Response.json({search:[]})),4000);
        signal?.addEventListener('abort',()=>{clearTimeout(guard);reject(signal.reason)},{once:true});
      });
    }
    return Response.json({});
  };
  const url='https://site.test/api/search?q='+encodeURIComponent('컨택트 영화');
  const run=async suffix=>{
    const response=await worker.fetch(new Request(url+suffix),{TMDB_READ_TOKEN:'test',GOOGLE_BOOKS_API_KEY:'test'});
    if(!suffix)assert.equal(response.headers.get('cache-control'),'no-store');
    return response.json();
  };
  const partial=await run('');
  assert.ok(partial.items.some(w=>w.title==='컨택트'&&Number(w.year)===2016));
  assert.equal(partial.partial,true);
  assert.equal(partial.sources.Wikidata,'error');
  assert.deepEqual(hosts.sort(),['api.themoviedb.org','ko.wikipedia.org','www.wikidata.org']);
  slow=false;
  const complete=await run('&full=1');
  assert.equal(complete.partial,false);
  assert.equal(complete.sources.Wikidata,'ok');
});

// Gravity now has an independently verified poster. Use another documented cover gap.
test('matched credits and one-line reviews do not depend on reviewed cover availability', async t=>{
  const previous=globalThis.fetch;
  t.after(()=>{globalThis.fetch=previous});
  globalThis.fetch=async input=>Response.json(new URL(input).hostname==='api.themoviedb.org'?{results:[
    {media_type:'movie',id:814681,title:'피아니스트',original_title:'The Pianist',release_date:'2021-10-03',poster_path:'/fixture.jpg'},
    {media_type:'movie',id:123456,title:'피아니스트',original_title:'The Pianist',release_date:'2020-01-01'}
  ]}:{});
  const response=await worker.fetch(new Request('https://site.test/api/search?q=피아니스트'),{TMDB_READ_TOKEN:'test'});
  const {items}=await response.json();
  const verified=items.find(w=>Number(w.year)===2021),unrelated=items.find(w=>Number(w.year)===2020);
  assert.equal(verified.creator,'조은선');
  assert.match(verified.editorialIntro,/피아노/);
  assert.match(verified.posterUrl,/fixture\.jpg$/);
  assert.notEqual(unrelated.creator,verified.creator);
  assert.ok(!unrelated.editorialIntro&&!unrelated.posterUrl);
});

test('two verified film covers, credits and introductions survive upstream outages',async t=>{
  const previous=globalThis.fetch;
  t.after(()=>{globalThis.fetch=previous});
  globalThis.fetch=async()=>Response.json({}, {status:503});
  for(const [title,id,creator] of [['가타카','782','앤드루 니콜'],['괴물','1255','봉준호']]){
    const response=await worker.fetch(new Request('https://site.test/api/search?q='+encodeURIComponent(title)),{});
    const {items}=await response.json();
    const match=items.find(w=>w.providerId==='tmdb:movie:'+id);
    assert.equal(match.creator,creator);
    assert.match(match.posterUrl,/^https:\/\/image\.tmdb\.org\/t\/p\/original\/.+\.jpg$/u);
    assert.ok(match.editorialIntro&&match.description);
  }
});

test('30 archived works keep their media and do not turn restored vectors into discovery paths',async()=>{
  const catalog=JSON.parse(await readFile(new URL('../dist/search-catalog.json',import.meta.url),'utf8'));
  const works=Object.entries({BOOK:7,FILM:8,ANIME:7,MANGA:6,GAME:1,TV:1}).flatMap(([type,count])=>
    catalog.filter(w=>w.mediaType===type).slice(0,count).map(w=>({...w,id:w.id||w.providerId||w.canonicalKey})));
  assert.equal(new Set(works.map(w=>w.id)).size,30);
  const save=(work,rating=4,archiveState='completed')=>worker.fetch(new Request('https://site.test/api/archive',{
    method:'POST',headers:{...headers,'content-type':'application/json'},
    body:JSON.stringify({work,rating,archiveState,myComment:'기억과 사랑의 이야기'})
  }),env);
  for(const [i,work]of works.entries()){
    const res=await save(work,4,i?'completed':'planned');
    assert.equal(res.status,201);
    assert.equal((await res.json()).work.mediaType,work.mediaType);
  }
  const limited=await save(works[0],2);
  assert.equal(limited.status,429);
  assert.equal(limited.headers.get('retry-after'),'60');
  assert.equal(state.archive.size,30);
  assert.equal(state.archive.get(userId+':'+works[0].id).archive_state,'planned');
  state.rateBuckets.clear(); // new test window
  assert.equal((await save(works[0],2)).status,201);
  const list=await (await worker.fetch(new Request('https://site.test/api/archive',{headers}),env)).json();
  const graph=await (await worker.fetch(new Request('https://site.test/api/constellation',{headers}),env)).json();
  const expected=works.map(w=>w.id).sort();
  assert.deepEqual(list.items.map(w=>w.id).sort(),expected);
  assert.deepEqual(graph.nodes.map(w=>w.id).sort(),expected);
  const updated=list.items.find(w=>w.id===works[0].id);
  assert.equal(updated.archiveState,'completed');
  assert.equal(updated.rating,2);
  assert.equal(graph.stats.works,30);
  assert.ok(state.connections.some(c=>c.connection_type==='archive'));
  assert.equal(graph.stats.discoveryConnections,0);
  assert.equal(graph.stats.vectorConnections,100);
  assert.equal(graph.edges.length,100);
  assert.ok(graph.edges.every(e=>e.type==='taste'&&e.sourceId!==e.targetId));
  assert.equal(new Set(graph.edges.map(e=>e.id)).size,100);
});

// No fixture account or remote database. These exercise the same request,
// storage and worker paths as the UI, not a stand-alone scoring replica.
function tasteWork(title,year){
  const ref=reviewedTitles.find(w=>w.title===title&&(!year||w.year===year));
  assert.ok(ref,title);
  return {...ref,id:ref.id||ref.providerId||ref.canonicalKey||'fixture:'+title};
}
async function tasteRequest(path,body,method='POST',auth=headers){
  const result=await worker.fetch(new Request('https://site.test/api/'+path,{
    method,headers:{...auth,'content-type':'application/json'},body:JSON.stringify(body)
  }),env);
  assert.ok(result.ok,path+' '+result.status);
  return result.json();
}
const measureTaste=(work,mode='deep',context={})=>tasteRequest('recommendations',{work,mode,...context});
const tasteDeck=data=>data.items.map(({id,similarity,personalization,archiveMatch})=>({id,similarity,personalization,archiveMatch}));
const deckNames=data=>data.items.map(w=>w.title).sort();

test('unrelated 0/1/3/5 saved works move actual cross-media choices, not only exclusion counts or DNA percentages',async()=>{
  const seed=tasteWork('인터스텔라');
  const family=['동경 이야기','괴물','작은 아씨들','도쿄 갓파더즈','강철의 연금술사'];
  const baseline=await measureTaste(seed);
  assert.equal(baseline.diagnostics.archiveSignals,0);
  assert.ok(baseline.items.every(w=>!w.archiveMatch&&!w.personalization));
  const scores=new Map(baseline.items.map(w=>[w.id,w.similarity]));
  for(const [index,title] of family.entries()){
    assert.ok(!deckNames(baseline).includes(title),'control: no removed card can explain a change');
    await tasteRequest('archive',{work:tasteWork(title),rating:5,myComment:'가족 이야기'});
    if(index===1||index===3)continue;
    const result=await measureTaste(seed);
    assert.equal(result.cached,false);
    assert.equal(result.diagnostics.archiveSignals,index+1);
    assert.equal(result.items.length,3);
    assert.ok(result.items.every(w=>w.mediaType!==seed.mediaType&&w.similarity>=.32));
    assert.ok(result.items.some(w=>w.archiveMatch?.tag==='가족'&&w.personalization>0));
    for(const item of result.items){
      if(scores.has(item.id))assert.equal(item.similarity,scores.get(item.id));
      assert.ok(!('analysis' in item)&&!Object.keys(item).some(key=>key.startsWith('_rank')));
    }
    if(index>=2)assert.notDeepEqual(deckNames(result),deckNames(baseline));
    const again=await measureTaste(seed);
    assert.deepEqual(tasteDeck(again),tasteDeck(result),'warm results must agree with cold ranking');
  }
  assert.doesNotMatch(JSON.stringify((await tasteRequest('connections',undefined,'GET')).items),/_rank(?:Key|Tags|Index)|archiveMatch|가족 이야기/);
  const other=await tasteRequest('recommendations',{work:seed},'POST',{'oai-authenticated-user-id':'other-reader'});
  assert.deepEqual(tasteDeck(other),tasteDeck(baseline),'no signals cross between users on a warm worker');
});

test('planned, low, unrated, generic medium defaults and deleted items do not contribute archive preference',async()=>{
  const seed=tasteWork('인터스텔라'),work=tasteWork('공각기동대',1995);
  const path='archive/'+encodeURIComponent(work.id),baseline=await measureTaste(seed);
  const save=(rating,archiveState)=>tasteRequest('archive',{work,rating,archiveState});
  const change=(rating,archiveState='completed')=>tasteRequest(path,{rating,archiveState},'PATCH');
  await save(5,'planned');
  assert.deepEqual(tasteDeck(await measureTaste(seed)),tasteDeck(baseline));
  await change(2);
  assert.deepEqual(tasteDeck(await measureTaste(seed)),tasteDeck(baseline));
  const edited=await change(5);
  assert.equal(edited.work.mediaType,work.mediaType);
  assert.equal(edited.work.year,work.year);
  assert.equal(edited.work.posterUrl,work.posterUrl);
  const high=await measureTaste(seed);
  assert.equal(high.cached,false);
  assert.equal(high.diagnostics.archiveSignals,1);
  assert.notDeepEqual(deckNames(high),deckNames(baseline));
  const highFour=await change(4);
  assert.equal(highFour.work.rating,4);
  const four=await measureTaste(seed);
  assert.equal(four.cached,false);
  assert.ok(four.items.some(w=>w.personalization>0));
  assert.ok(Math.max(...four.items.map(w=>w.personalization))<Math.max(...high.items.map(w=>w.personalization)));
  await change(1);
  assert.deepEqual(tasteDeck(await measureTaste(seed)),tasteDeck(baseline));
  await change(5);
  assert.deepEqual(tasteDeck(await measureTaste(seed)),tasteDeck(high));
  await tasteRequest(path,undefined,'DELETE');
  assert.deepEqual(tasteDeck(await measureTaste(seed)),tasteDeck(baseline));
  await tasteRequest('archive',{work:{id:'fallback:empty',title:'단편 X',mediaType:'FILM'},rating:5});
  state.archive.set('unrated',{user_id:userId,work_id:work.id,work_json:work,archive_state:'completed'});
  assert.equal((await measureTaste(seed)).diagnostics.archiveSignals,0);
});

test('verified Punpun translation is excluded even after warming all modes; same-title unrelated print is not',async()=>{
  const work=tasteWork('신세기 에반게리온',1995),saved=tasteWork('잘 자, 푼푼',2007);
  const modes=['deep','story','mood','idea','visual'];
  const before=await Promise.all(modes.map(mode=>measureTaste(work,mode)));
  assert.ok(before.some(deck=>deckNames(deck).includes('오야스미 푼푼')));
  // The same string on an unrelated record is not proof of the same work.
  await tasteRequest('archive',{work:{...saved,id:'test:unrelated',creator:'다른 저자'},rating:1});
  assert.ok(deckNames(await measureTaste(work)).includes('오야스미 푼푼'));
  await tasteRequest('archive',{work:saved,rating:5});
  for(const mode of modes){
    const next=await measureTaste(work,mode);
    assert.ok(next.items.every(w=>!w.title.includes('푼푼')));
    const recent=next.items.map(w=>w.title);
    const followed=await measureTaste(work,mode,{recent});
    assert.ok(followed.items.every(w=>!recent.includes(w.title)&&!w.title.includes('푼푼')));
  }
});

test('Taste DNA uses the same rated, supported preferences as the active recommendation engine',async()=>{
  const profile=()=>tasteRequest('taste-profile',undefined,'GET');
  const work=tasteWork('공각기동대',1995);
  const path='archive/'+encodeURIComponent(work.id);
  await tasteRequest('archive',{work,rating:5,archiveState:'planned'});
  assert.deepEqual((await profile()).tags,[],'the wish list is not a positive vote');
  await tasteRequest(path,{rating:1,archiveState:'completed'},'PATCH');
  assert.deepEqual((await profile()).tags,[],'a completed one-star work is not a positive vote');
  await tasteRequest('archive',{work:{id:'test:blank',title:'단편 X',mediaType:'FILM'},rating:5});
  assert.deepEqual((await profile()).tags,[],'padding must not appear as inferred taste');
  await tasteRequest(path,{rating:4,archiveState:'completed'},'PATCH');
  const four=await profile();
  assert.ok(four.tags.length>0);
  assert.equal(four.archiveSignals,1);
  await tasteRequest(path,{rating:5,archiveState:'completed'},'PATCH');
  const five=await profile();
  assert.ok(five.tags[0].score>four.tags[0].score);
  state.feedback.set('negative',{user_id:userId,from_work_id:'first',to_work_id:'second',connection_mode:'deep',value:-1,shared_tags:[five.tags[0].tag]});
  const updated=await profile();
  assert.ok(!updated.tags.some(item=>item.tag===five.tags[0].tag));
  assert.equal(updated.learnedTags[0].sentiment,'less');
  await tasteRequest(path,undefined,'DELETE');
  assert.deepEqual((await profile()).tags,[]);
});

test('a cold graph cache outage does not erase archive or feedback constraints',async t=>{
  const work=tasteWork('인터스텔라'),baseline=await measureTaste(work);
  const [saved,blocked]=baseline.items;
  await tasteRequest('archive',{work:saved,rating:5});
  state.feedback.set('veto',{user_id:userId,from_work_id:work.id,to_work_id:blocked.id,connection_mode:'deep',value:-1,shared_tags:[]});
  const before=globalThis.fetch;
  t.mock.method(globalThis,'fetch',async (input,init)=>new URL(input).pathname.endsWith('/connections')?response({error:'offline'},503):before(input,init));
  const deck=await measureTaste(work);
  assert.equal(deck.diagnostics.excludedSaved,1);
  assert.equal(deck.diagnostics.rejected,1);
  assert.equal(deck.diagnostics.archiveSignals,1);
  assert.ok(deck.items.every(item=>![saved.title,blocked.title].includes(item.title)));
});

test('unreadable custom queries get explicit browse cards, never invented affinities or graph edges',async()=>{
  const deck=await measureTaste({id:'unknown:cold-start',title:'단편 X',mediaType:'OTHER'});
  assert.equal(deck.items.length,3);
  assert.ok(deck.items.every(w=>w.exploratory===true&&!w.similarity&&!w.personalization&&!w.persisted&&!w.archiveMatch));
  assert.equal(state.connections.length,0);
});

test('negative feedback excludes the reviewed alias even when the provider id changes',async()=>{
  const source=tasteWork('인간 실격');
  const before=await measureTaste(source,'deep',{scope:'discovery'});
  assert.ok(before.items.some(w=>/푼푼/.test(w.title)));
  state.feedback.set('alias',{user_id:userId,from_work_id:source.id,to_work_id:'retired:punpun',
    to_work_title_key:'goodnightpunpun',connection_mode:'deep',value:-1,shared_tags:[]});
  const after=await measureTaste(source,'deep',{scope:'discovery'});
  assert.ok(after.items.every(w=>!/푼푼/.test(w.title)));
});

test('Korean substrings are not evidence of rooms, justice or technology; real mentions survive',async()=>{
  const examples=[
    ['사랑의 기술',1956,'기술'],['매트릭스',1999,'집'],['모브 사이코 100',2016,'집'],
    ['이방인',1942,'방'],['강철의 연금술사',2003,'방'],['안드로이드는 전기양의 꿈을 꾸는가?',1968,'정의']
  ];
  for(const [title,year,falseTerm] of examples){
    const {work}=await tasteRequest('archive',{work:tasteWork(title,year),rating:5});
    assert.ok(!work.analysis.tags.some(tag=>tag.evidence===falseTerm),title);
    if(title==='사랑의 기술'){
      const profile=await tasteRequest('taste-profile',undefined,'GET');
      assert.ok(profile.tags.some(t=>t.tag==='사랑과 친밀감'));
      assert.ok(!profile.tags.some(t=>t.tag==='기술과 미래'));
    }
  }
  const {work}=await tasteRequest('archive',{work:{id:'test:terms',title:'사랑의 기술',mediaType:'BOOK',
    description:'편집 방법과 감정의 변화. 집에 홀로 남은 사람은 빈 방에서 정의를 말한다.'},rating:5,myComment:'디지털 기술'});
  // 집 and 방 share an axis; only the first supporting phrase is retained.
  for(const term of ['집','정의','기술'])assert.ok(work.analysis.tags.some(tag=>tag.evidence===term),term);
  const room=await tasteRequest('archive',{work:{id:'test:room',title:'사라진 사람',mediaType:'FILM',
    description:'이방인은 단칸방에서 탈출할 방법을 찾는다.'},rating:5});
  assert.ok(room.work.analysis.tags.some(tag=>tag.evidence==='방'));
});

test('an old metadata false positive cannot leak back into the current Taste DNA',async()=>{
  const work=tasteWork('사랑의 기술',1956);
  state.archive.set(work.id,{user_id:userId,work_id:work.id,work_json:work,archive_state:'completed',rating:5,
    analysis_json:{engine:'metadata-lexicon-v1',tags:[{tag:'기술과 미래',category:'IDEA',score:.78,evidence:'기술'}]}});
  const profile=await tasteRequest('taste-profile',undefined,'GET');
  assert.deepEqual(profile.tags.map(t=>t.tag),['사랑과 친밀감']);
  const deck=await measureTaste(tasteWork('인터스텔라'));
  assert.equal(deck.diagnostics.archivePreferenceTags,1);
  assert.ok(!deck.items.some(w=>w.archiveMatch?.tag==='기술과 미래'));
});

test('changing a selected work note invalidates its cached source analysis even without a positive archive rating',async()=>{
  const seed=tasteWork('인터스텔라'),path='archive/'+encodeURIComponent(seed.id);
  const initial=await tasteRequest('archive',{work:seed,rating:2,myComment:''});
  const first=await measureTaste(initial.work);
  assert.equal(first.diagnostics.archiveSignals,0);
  assert.equal(first.items.length,3);
  assert.equal((await measureTaste(initial.work)).cached,true);
  const edit=await tasteRequest(path,{
    rating:2,archiveState:'completed',myComment:'기술과 미래, 인공지능, 사이보그, 신체와 변형, 자아정체성, 정체성'
  },'PATCH');
  assert.notDeepEqual(edit.work.analysis.tags,initial.work.analysis.tags);
  const changed=await measureTaste(edit.work);
  // An unrelated title forces recomputation without adding a real exclusion.
  const direct=await measureTaste(edit.work,'deep',{recent:['This QA seed is not in the catalog']});
  assert.equal(direct.diagnostics.archiveSignals,0);
  assert.notDeepEqual(tasteDeck(direct),tasteDeck(first),'control: the actual selected-work analysis changed');
  assert.equal(changed.cached,false);
  assert.deepEqual(tasteDeck(changed),tasteDeck(direct));
});

test('frozen v130 facet preview honors guest/account boundaries, exclusions, and explicit local fixture saves without mutating a connection',async t=>{
 const source=tasteWork('인터스텔라',2014), modes=['deep','story','mood','idea','visual','discovery'];
 const choose=tab=>measureTaste(source,tab==='discovery'?'deep':tab,{modePreview:'v130',scope:tab==='discovery'?'discovery':'featured'});
 const moments=[];const seeds=['동경 이야기','괴물','작은 아씨들','도쿄 갓파더즈','강철의 연금술사'];
 let initial;
 for(let n=0;n<=seeds.length;n++){
  if(n)await tasteRequest('archive',{work:tasteWork(seeds[n-1]),rating:5,myComment:'가족 이야기'});
  if(![0,1,3,5].includes(n))continue;
  const connectionSize=state.connections.length;
  const tabs=await Promise.all(modes.map(choose));
  assert.ok(tabs.every(v=>v.engine==='mode-evidence-v130-preview'&&v.diagnostics.archiveSignals===n));
  for(const tab of tabs)for(const x of tab.items){assert.equal(x.persisted,false);assert.ok(!seeds.slice(0,n).includes(x.title));}
  assert.equal(state.connections.length,connectionSize);
  const names=tabs.map(r=>r.items.map(x=>x.title).join('|'));if(n===0)initial=names;
  moments.push({saves:n,tabsDifferentFromGuest:names.filter((v,i)=>v!==initial[i]).length,positivePreferenceCards:tabs.flatMap(r=>r.items).filter(w=>w.personalization>0).length});
 }
 t.diagnostic('Synthetic v130 direct-API result, not personal fit scores: '+JSON.stringify(moments));
});

test('M verified extra candidates still obey saved-title and hidden-title aliases, and warm cache retains checked reasons',async()=>{
 const work={id:'tmdb:movie:448491',title:'리틀 포레스트',creator:'임순례',mediaType:'FILM',year:2018,description:'도시에서 지친 혜원이 고향에 돌아가 친구들과 만나 농사를 짓고 제철 재료로 요리를 한다.',tags:['드라마']};
 const recommend=async()=>{const r=await worker.fetch(new Request('https://site.test/api/recommendations',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({work,mode:'story'})}),env);assert.equal(r.status,200);return r.json()};
 const first=await recommend(),p=first.items.find(x=>x.title==='마녀 배달부 키키');assert.ok(p);assert.equal(p.reasonEvidence.status,'source-checked');
 const warm=await recommend();assert.ok(warm.items.some(x=>x.id===p.id&&x.reason===p.reason&&x.reasonEvidence.status==='source-checked'));
 // Normal catalogue alias differs from the current verified candidate ID.
 const savedId='catalog:anime:마녀배달부키키:1989';state.archive.set(`${userId}:${savedId}`,{user_id:userId,work_id:savedId,work_json:{id:savedId,title:'마녀 배달부 키키',media_type:'ANIME',release_year:1989,creator:'미야자키 하야오'}});
 assert.ok((await recommend()).items.every(x=>x.title!=='마녀 배달부 키키'));
 state.archive.delete(`${userId}:${savedId}`);state.works.set(savedId,{id:savedId,title:'마녀 배달부 키키',media_type:'ANIME',release_year:1989,creator:'미야자키 하야오'});
 const feedback=await worker.fetch(new Request('https://site.test/api/recommendation-feedback',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({fromWorkId:work.id,toWorkId:savedId,mode:'story',value:-1,sharedTags:[]})}),env);assert.equal(feedback.status,200);
 assert.ok((await recommend()).items.every(x=>x.title!=='마녀 배달부 키키'));
});
