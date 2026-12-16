let aiEditorialAbPending=[],aiEditorialAbSelectedId=null,aiEditorialAbRunId=null,aiEditorialAbGenerated=0,aiEditorialAbTarget=40,aiEditorialAbSkipped=new Set;
const aiEditorialAbMediaLabel={ANIME:'애니',FILM:'영화',TV:'TV',BOOK:'문학',MANGA:'만화',OTHER:'기타'};
function aiEditorialAbReviewForm(item){const scores=[[1,'부족함'],[2,'괜찮음'],[3,'매우 좋음']],options=scores.map(([value,label])=>`<option value="${value}" ${value===2?'selected':''}>${value} · ${label}</option>`).join('');return`<form class="ai-ab-review" data-ai-ab-item="${esc(item.id)}"><header><span>${esc(aiEditorialAbMediaLabel[item.mediaType]||item.mediaType)}</span><strong>${esc(item.title)}</strong></header><p class="ai-ab-review-help">두 문구를 각각 1~3점으로 평가해 주세요. 어느 쪽이 AI인지는 공개되지 않습니다.</p><div class="ai-ab-variants"><label><b>A</b><q>${esc(item.variantA)}</q><span>점수 <select name="scoreA" aria-label="A 문구 점수">${options}</select></span><span><input type="checkbox" name="qualityPassA"> 품질 통과</span><span class="danger"><input type="checkbox" name="spoilerA"> 스포일러 발견</span></label><label><b>B</b><q>${esc(item.variantB)}</q><span>점수 <select name="scoreB" aria-label="B 문구 점수">${options}</select></span><span><input type="checkbox" name="qualityPassB"> 품질 통과</span><span class="danger"><input type="checkbox" name="spoilerB"> 스포일러 발견</span></label></div><fieldset><legend>더 추천하고 싶은 문구</legend><label><input type="radio" name="preference" value="A" required> A</label><label><input type="radio" name="preference" value="B"> B</label><label><input type="radio" name="preference" value="tie"> 비슷함</label></fieldset><label class="ai-ab-note">검수 메모<input name="note" maxlength="1000" placeholder="판단 근거(선택)"></label><div class="ai-ab-review-actions"><button type="button" data-ai-ab-skip="${esc(item.id)}">모르는 작품 · 건너뛰기</button><button type="submit">평가 저장</button></div></form>`}
function renderAiEditorialAbWorks(){const list=$('#aiEditorialAbList');if(!list)return;const pending=aiEditorialAbPending,available=pending.filter(item=>!aiEditorialAbSkipped.has(String(item.id)));if(aiEditorialAbSelectedId&&!pending.some(item=>String(item.id)===String(aiEditorialAbSelectedId)))aiEditorialAbSelectedId=null;if(aiEditorialAbSelectedId&&aiEditorialAbSkipped.has(String(aiEditorialAbSelectedId)))aiEditorialAbSelectedId=null;if(!aiEditorialAbSelectedId)aiEditorialAbSelectedId=available[0]?.id??null;const selected=pending.find(item=>String(item.id)===String(aiEditorialAbSelectedId)),picker=pending.length?`<div class="ai-ab-work-picker"><label>평가할 작품 선택<select data-ai-ab-work-select aria-label="평가할 작품 선택"><option value="">작품을 선택하세요</option>${pending.map(item=>`<option value="${esc(item.id)}" ${selected&&String(selected.id)===String(item.id)?'selected':''}>${aiEditorialAbSkipped.has(String(item.id))?'↷ ':''}${esc(aiEditorialAbMediaLabel[item.mediaType]||item.mediaType)} · ${esc(item.title)}</option>`).join('')}</select></label><span>미평가 ${pending.length}개 · 이번 접속에서 건너뜀 ${aiEditorialAbSkipped.size}개</span></div>`:'';if(!pending.length){list.innerHTML='<p class="review-empty">다음 5작품을 추가 생성하면 검수 문구가 표시됩니다.</p>';return}list.innerHTML=picker+(selected?aiEditorialAbReviewForm(selected):`<div class="ai-ab-all-skipped"><strong>아는 작품을 모두 평가했어요.</strong><p>건너뛴 작품은 평가로 저장되지 않았습니다. 작품 선택 목록에서 다시 고르거나 아래 버튼으로 처음부터 확인할 수 있어요.</p><button type="button" data-ai-ab-reset-skips>건너뛴 작품 다시 보기</button></div>`)}
function chooseAiEditorialAbWork(id){if(!id)return;aiEditorialAbSkipped.delete(String(id));aiEditorialAbSelectedId=id;renderAiEditorialAbWorks()}
function skipAiEditorialAbWork(id){const current=aiEditorialAbPending.findIndex(item=>String(item.id)===String(id));aiEditorialAbSkipped.add(String(id));const ordered=[...aiEditorialAbPending.slice(current+1),...aiEditorialAbPending.slice(0,current)],next=ordered.find(item=>!aiEditorialAbSkipped.has(String(item.id)));aiEditorialAbSelectedId=next?.id??null;renderAiEditorialAbWorks();toast('건너뛴 작품은 평가 결과에 포함되지 않습니다.')}
async function loadAiEditorialAb(){const summary=$('#aiEditorialAbSummary'),list=$('#aiEditorialAbList');if(!summary||!list)return;summary.innerHTML='<p class="review-empty">개인 A/B 검수 상태를 확인하고 있어요.</p>';list.innerHTML='';try{const response=await fetch('/api/ai-editorial-ab',{cache:'no-store'}),data=await response.json();if(response.status===401||response.status===403){summary.innerHTML='<p class="review-empty">검수를 시작한 계정만 개인 취향 평가를 계속할 수 있습니다.</p>';return}if(!response.ok)throw new Error(data.error||'A/B 검수 상태를 불러오지 못했습니다.');renderAiEditorialAbSnapshot(data)}catch(error){summary.innerHTML=`<p class="review-empty">${esc(error.message)}</p>`}}
function renderAiEditorialAbSnapshot(data){
const summary=$('#aiEditorialAbSummary');
if(!data.run){summary.innerHTML=`<article class="ai-ab-empty"><strong>${esc(data.sampleSize)}개 작품 개인 검수</strong><p>한 사람이 작품마다 한 번씩 블라인드 평가합니다. 다른 사람의 평가는 내 취향 결과에 섞이지 않습니다.</p><button type="button" data-ai-ab-action="start">개인 A/B 시작</button></article>`;return}if(aiEditorialAbRunId!==data.run.id){aiEditorialAbRunId=data.run.id;aiEditorialAbSelectedId=null;aiEditorialAbSkipped.clear()}const m=data.metrics,percent=value=>`${Math.round(Number(value||0)*100)}%`,gate=(ok,label)=>`<span class="${ok?'pass':'wait'}">${ok?'✓':'○'} ${label}</span>`;summary.innerHTML=`<div class="ai-ab-run"><header><strong>${esc(data.run.status==='promoted'?'개인 취향 기준 승인':data.run.fixed?data.run.name:'개인 검수 진행 중')}</strong><span>${esc(data.run.model)}</span></header><div class="ai-ab-numbers"><b>${esc(m.generated)}<small>AI 생성 누적</small></b><b>${esc(m.reviewed)}<small>내 검수 누적</small></b><b>${percent(m.passRate)}<small>내 품질 통과율</small></b><b>${esc(m.spoilers)}건<small>AI 스포일러</small></b><b>${Number(m.preferenceUplift)>=0?'+':''}${percent(m.preferenceUplift)}p<small>선호 격차</small></b></div><div class="ai-ab-gates">${gate(m.gates.sample,'최소 40작품 생성')}${gate(m.gates.humanReview,'최소 40작품·각 1회 검수')}${gate(m.gates.passRate,`AI 통과율 ${percent(m.aiPassRate)} / 목표 80%`)}${gate(m.gates.spoilers,'AI 스포일러 0')}${gate(m.gates.preference,'AI 선호 +5%p')}</div><p class="ai-ab-continuation">${data.run.generationPaused ? "v5 회차 기록입니다. v6 문구는 다음 회차에서 확인할 수 있습니다." : data.run.fixed ? "이번 회차의 작품만 집계합니다. 각 작품의 두 문구를 한 번씩 평가해 주세요." : "이 계정의 누적 평가에는 총량 제한이 없습니다."}</p><button type="button" data-ai-ab-action="generate" ${data.run.generationPaused || (data.run.fixed && m.generated >= m.target) ? "hidden" : ""}>${m.generated>=m.target?'새 5작품 AI 후보 생성':'다음 5작품 AI 후보 생성'}</button></div>`;aiEditorialAbPending=(data.items||[]).filter(item=>!item.reviewed);aiEditorialAbGenerated=m.generated;aiEditorialAbTarget=m.target;renderAiEditorialAbWorks()}
function describeAiEditorialGeneration(result){
  if(result.exhausted)return '생성할 작품이 모두 처리됐어요.';
  const outcomes=result.outcomes||{};
  const timedOut=outcomes.timeout||0;
  const limited=outcomes.usage_limited||0;
  const rejected=outcomes.quality_gate_rejected||0;
  const other=result.failed-timedOut-limited-rejected;
  const messages=[`${result.attempted}편 중 ${result.accepted}편을 평가 목록에 추가했어요.`];
  if(rejected)messages.push(`${rejected}편은 문구 검사에서 보류됐어요.`);
  if(timedOut)messages.push(`${timedOut}편은 모델 응답 시간이 초과됐어요.`);
  if(other>0)messages.push(`${other}편은 모델 응답을 처리하지 못했어요.`);
  if(limited){
    const reset=result.retryAt?new Date(result.retryAt).toLocaleString('ko-KR'):'';
    messages.push(`${limited}편은 무료 사용량 제한에 걸렸어요.${reset?` ${reset} 이후 다시 시도할 수 있어요.`:''}`);
  }
  return messages.join(' ');
}
async function runAiEditorialAbAction(action,button){
  if(button.disabled)return;
  const label=button.textContent;
  button.disabled=true;
  if(action==='generate'){
    button.textContent='AI 후보 생성 중…';
    toast('작품을 최대 5편씩 생성하고 검사하고 있어요.');
  }
  try{
    const response=await fetch('/api/ai-editorial-ab',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action})});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data)throw new Error(data?.error||'생성 응답을 확인하지 못했어요. 잠시 후 검수 상태를 다시 확인해 주세요.');
    renderAiEditorialAbSnapshot(data);
    if(action==='start')toast('40작품 블라인드 검수를 만들었습니다.');
    if(data.lastGeneration){
      const message=describeAiEditorialGeneration(data.lastGeneration);
      const status=document.createElement('p');
      status.className='ai-ab-continuation';
      status.textContent=message;
      $('#aiEditorialAbSummary').append(status);
      toast(message);
    }
  }catch(error){toast(error.message)}
  finally{button.textContent=label;button.disabled=false}
}
async function submitAiEditorialAbReview(form){const preference=form.querySelector('[name="preference"]:checked')?.value;if(!preference)return toast('더 추천하고 싶은 문구를 선택해 주세요.');const button=form.querySelector('button[type="submit"]');button.disabled=true;try{const response=await fetch('/api/ai-editorial-ab',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'review',itemId:Number(form.dataset.aiAbItem),preference,scoreA:Number(form.scoreA.value),scoreB:Number(form.scoreB.value),qualityPassA:form.qualityPassA.checked,qualityPassB:form.qualityPassB.checked,spoilerA:form.spoilerA.checked,spoilerB:form.spoilerB.checked,note:form.note.value})}),data=await response.json();if(!response.ok)throw new Error(data.error||'검수를 저장하지 못했습니다.');await Promise.all([loadAiEditorialAb(),loadAiAssistStatus()]);toast(data.run?.status==='promoted'?'모든 기준을 충족해 AI 문구를 기본 활성화했습니다.':'블라인드 평가를 저장했습니다.')}catch(error){toast(error.message);button.disabled=false}}
$('#aiEditorialAbSummary').onclick=e=>{const button=e.target.closest('[data-ai-ab-action]');if(button)runAiEditorialAbAction(button.dataset.aiAbAction,button)};
$('#aiEditorialAbList').onchange=e=>{const select=e.target.closest('[data-ai-ab-work-select]');if(select)chooseAiEditorialAbWork(select.value)};
$('#aiEditorialAbList').onclick=e=>{const skip=e.target.closest('[data-ai-ab-skip]');if(skip){skipAiEditorialAbWork(skip.dataset.aiAbSkip);return}if(e.target.closest('[data-ai-ab-reset-skips]')){aiEditorialAbSkipped.clear();aiEditorialAbSelectedId=null;renderAiEditorialAbWorks()}};
$('#aiEditorialAbList').onsubmit=e=>{const form=e.target.closest('[data-ai-ab-item]');if(form){e.preventDefault();submitAiEditorialAbReview(form)}};

async function loadRecommendationMetrics(){const summary=$('#recommendationMetricsSummary');if(!summary)return;summary.innerHTML='<p class="review-empty">익명 추천 지표를 집계하고 있어요.</p>';try{const response=await fetch('/api/recommendation-metrics?days=30',{cache:'no-store'}),data=await response.json();if(response.status===401||response.status===403){summary.innerHTML='<p class="review-empty">추천 학습 지표는 지정된 검수자만 확인할 수 있습니다.</p>';return}if(!response.ok)throw new Error(data.error||'추천 지표를 불러오지 못했습니다.');const total=data.totals,checks=data.checks;
  const percent=value=>value==null?'—':(value*100).toFixed(1)+'%';
  const metric=(label,value,detail)=>`<article class="recommendation-metric-card"><span>${label}</span><strong>${value}</strong><small>${detail}</small></article>`;
  const breakdown=(label,item)=>`<span>${esc(label)} · 노출 ${item.impressions} · 클릭 ${item.clicks} · 열람 ${item.opens} · 타 매체 ${item.crossMediaOpens} · 저장 ${item.saves}</span>`;
  summary.innerHTML=[
    metric('추천 노출',total.impressions,'카드가 절반 이상 보이거나 클릭됨'),
    metric('카드 클릭률',percent(total.clickRate),`${total.clicks}회 클릭 / 노출`),
    metric('다른 매체 이동률',percent(total.crossMediaRate),`${total.crossMediaOpens}건 / 상세 열람 ${total.opens}건`),
    metric('열람 후 성좌 저장률',percent(total.openSaveRate),`${total.saves}건 저장 · 노출 대비 ${percent(total.saveRate)}`),
    metric('타 매체 이동 후 저장률',percent(total.crossMediaSaveRate),`${total.crossMediaSaves}건 / 이동 ${total.crossMediaOpens}건`),
    metric('좋아요 · 숨김',total.likes+' · '+total.hides,percent(total.likeRate)+' · '+percent(total.hideRate)),
    '<div class="recommendation-metric-modes">',
    ...data.byMode.map(item=>breakdown(item.mode.toUpperCase(),item)),
    ...data.byMedia.map(item=>breakdown(item.pair,item)),
    breakdown('점검용 · 집계 제외',checks),
    '<span>이전 방식의 노출은 제외합니다. — 표시는 분모가 0인 경우입니다.</span></div>'
  ].join('')}catch(error){summary.innerHTML=`<p class="review-empty">${esc(error.message)}</p>`}}
async function loadAiAssistStatus(){const summary=$('#aiAssistStatusSummary');if(!summary)return;summary.innerHTML='<p class="review-empty">AI 보조 안전장치를 확인하고 있어요.</p>';try{const response=await fetch('/api/ai-assist/status',{cache:'no-store'}),data=await response.json();if(response.status===401||response.status===403){summary.innerHTML='<p class="review-empty">AI 보조 상태는 지정된 검수자만 확인할 수 있습니다.</p>';return}if(!response.ok)throw new Error(data.error||'AI 보조 상태를 불러오지 못했습니다.');const enabled=Boolean(data.enabled),reason={disabled:'명시적으로 비활성화됨',zero_cost_not_confirmed:'무료 운영 확인 필요',model_missing:'모델 이름 미설정',metered_provider_blocked:'유료 API 호스트 차단됨',secure_endpoint_required:'보안 연결 필요',chat_endpoint_required:'호환 엔드포인트 필요',endpoint_invalid:'엔드포인트 오류',ready:'품질 게이트 통과 시 보조'}[data.reason]||data.reason,guards=['유료 API 차단','개인 감상문 미전송','공개 메타데이터만 사용','3.5초 제한','품질 실패 시 기본 엔진'];summary.innerHTML=`<article class="ai-assist-status-card"><strong>${enabled?'보조 활성':'기본 엔진 운용'}</strong><span>${esc(reason)}</span><p>${enabled?`${esc(data.model)} 모델이 소개글과 Taste DNA 후보를 보조합니다.`:'검증된 메타데이터 엔진이 모든 결과를 생성합니다. 기능 손실이나 외부 비용은 없습니다.'}</p><div class="ai-assist-guardrails">${guards.map(item=>`<span>✓ ${esc(item)}</span>`).join('')}</div></article>`}catch(error){summary.innerHTML=`<p class="review-empty">${esc(error.message)}</p>`}}
