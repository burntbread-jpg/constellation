// Explicit, ephemeral saved-work observation. No selected interest is stored
// in history, browser storage, feedback, ratings or the ordinary deck.
let facetAbortAF=null;
export function resetPersonalFacetAF(show,initialPanel){
 facetAbortAF?.abort();facetAbortAF=null;
 const old=$('#personalFacetAF');if(old&&old!==initialPanel)old.remove();
 if(!show||modePreview||mode==='discovery'||!$('#archiveView').hidden||!authResolved||authUser&&!archiveReady||!(authUser?archive.length:window.trial?.activeWorks().length))return;
 const panel=initialPanel||document.createElement('details');panel.id='personalFacetAF';panel.className='trial-panel';panel.style.marginTop='16px';panel.style.minWidth='0';
 panel.innerHTML='<summary>내가 저장한 작품의 관심 지점으로 다시 찾아보기</summary><p>지금 관점에서 저장 작품의 구체적인 관심 지점을 선택해 보세요. 지금 보고 있는 저장 작품도 관심 지점별로 탐색할 수 있어요. 일부 관심 지점은 관찰 출처만 있고, 아직 양쪽 근거가 확인된 연결은 없어요. 기본 추천은 그대로이며 선택은 계정에 기록하지 않아요.</p><div id="facetControlsAF" hidden><label for="facetSavedAF">저장 작품</label><select id="facetSavedAF"></select><label for="facetObservationAF">더 탐색할 관심 지점</label><select id="facetObservationAF"></select><p id="facetObservationTextAF"></p><div id="facetObservationProofAI"></div><button type="button" id="facetFindAF" class="archive-retry" disabled>확인된 접점 찾기</button></div><p id="facetStatusAF" role="status" aria-live="polite"></p><div id="facetMatchesAF"></div>';
 if(!initialPanel)$('#recommendations').after(panel);
 const app=(parent,tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;parent.append(n);return n;};
 const savedSelect=panel.querySelector('#facetSavedAF'),observationSelect=panel.querySelector('#facetObservationAF'),find=panel.querySelector('#facetFindAF'),status=panel.querySelector('#facetStatusAF'),results=panel.querySelector('#facetMatchesAF'),text=panel.querySelector('#facetObservationTextAF'),controls=panel.querySelector('#facetControlsAF'),observationProof=panel.querySelector('#facetObservationProofAI');
 for(const select of [savedSelect,observationSelect]){select.style.width='100%';select.style.maxWidth='100%';select.style.minWidth='0';select.style.display='block';select.style.padding='12px';select.style.margin='6px 0 12px';select.style.color='var(--ink)';select.style.background='var(--panel)';select.style.border='1px solid var(--line)';select.style.borderRadius='8px';}
 text.style.overflowWrap='anywhere';panel.style.overflowWrap='anywhere';
 const seed=current,viewMode=mode,owner=accountEpoch,valid=()=>panel.isConnected&&panel.open&&current===seed&&mode===viewMode&&owner===accountEpoch&&$('#archiveView').hidden;
 let choices=[],selected=null;
 function opt(parent,value,label){const n=app(parent,'option',label);n.value=value;return n;}
 function chooseObservation(){selected=choices.find(c=>c.savedId===savedSelect.value&&c.observationId===observationSelect.value)||null;text.textContent=selected?.observation||'';find.disabled=!selected||!!selected.sourceOnly;results.replaceChildren();observationProof.replaceChildren();status.textContent='';if(selected?.sourceOnly||selected?.sourceObservationProof){const evidence=selected.sourceObservationProof||{};if(evidence.identityPending){app(observationProof,'p',evidence.identityNote||'작품 자체의 소개 출처는 확인했지만 이 앱의 정확한 공급사 판본은 재검증 중이에요. 아직 연결 추천은 보류했어요.');}else if(evidence.modePending){app(observationProof,'p',evidence.modeNote||'출처의 사실은 확인했지만 이 관점의 적합성은 검토 중이에요. 아직 연결 추천은 보류했어요.');}else if(evidence.readingType==='grounded-interpretation'){if(evidence.fact&&!selected.observation.includes(evidence.fact))app(observationProof,'p','출처에서 확인한 사실: '+evidence.fact);app(observationProof,'p','감상·가치 질문은 이 사실에 근거한 해석이에요. '+(selected.sourceOnly?'아직 양쪽 근거가 확인된 연결 작품은 없어요.':'이 관심 지점과 양쪽 출처가 연결되는 작품을 찾아볼 수 있어요.'));}else{app(observationProof,'p','이 작품에서 확인한 관찰이에요. '+(selected.sourceOnly?'아직 새로 추천할 양쪽 근거가 확인된 작품은 없어요.':'이 관심 지점과 양쪽 출처가 연결되는 작품을 찾아볼 수 있어요.'));}const cited=new Set();for(const c of selected.sourceObservationProof?.citations||[]){if(!/^https:\/\//.test(c.source||'')||cited.has(c.source))continue;cited.add(c.source);const a=app(observationProof,'a',c.label||'관찰 출처');a.href=c.source;a.target='_blank';a.rel='noopener noreferrer';a.style.display='block';a.style.color='var(--acid)';a.style.overflowWrap='anywhere';}}}
 function chooseSaved(){observationSelect.replaceChildren();opt(observationSelect,'','관심 지점을 선택하세요');for(const c of choices.filter(x=>x.savedId===savedSelect.value))opt(observationSelect,c.observationId,c.observation+(c.sourceOnly?(c.sourceObservationProof?.identityPending?' · 판본 검토 중':c.sourceObservationProof?.modePending?' · 관점 검토 중':' · 관찰 출처만 있음'):''));chooseObservation();}
 savedSelect.addEventListener('change',chooseSaved);observationSelect.addEventListener('change',chooseObservation);
 async function request(selection){
  facetAbortAF?.abort();const controller=new AbortController();facetAbortAF=controller;
  const trail=recTrail.slice(-90),shown=trail.filter(e=>e.key===seed+':'+viewMode).map(e=>e.title),exposed=trail.filter(e=>e.key!==seed+':'+viewMode).map(e=>e.title);
  const r=await fetch('/api/recommendations',{method:'POST',headers:{'content-type':'application/json'},signal:controller.signal,body:JSON.stringify({work:navigationSnapshot(works[seed]),mode:viewMode,scope:'featured',recent:recentTitles,shown,exposed,previousReasons:trail.map(e=>[e.title,e.reason]),...window.trial?.payload(),facetPreview:selection})});
  if(!valid()||controller.signal.aborted)return null;if(!r.ok)throw new Error('관심 지점을 확인하지 못했어요. 다시 시도해 주세요.');const d=await r.json();return valid()&&!controller.signal.aborted?d.facetPreview:null;
 }
 const toggle=async()=>{
  if(!panel.open){facetAbortAF?.abort();facetAbortAF=null;selected=null;choices=[];controls.hidden=true;results.replaceChildren();status.textContent='';return;}
  controls.hidden=true;status.textContent='저장 작품의 관심 지점을 확인하는 중…';
  try{const data=await request({});if(!data)return;choices=Array.isArray(data.choices)?data.choices:[];if(!choices.length){status.textContent='이 관점에서 아직 확인된 관심 지점이 없어요. 다른 탭도 살펴보세요.';return;}
   savedSelect.replaceChildren();opt(savedSelect,'','저장 작품을 선택하세요');for(const c of choices.filter((x,i)=>choices.findIndex(y=>x.savedId===y.savedId)===i))opt(savedSelect,c.savedId,c.savedTitle);chooseSaved();controls.hidden=false;
  }catch(e){if(valid()&&e.name!=='AbortError')status.textContent=e.message||'관심 지점을 확인하지 못했어요.';}
 };
 panel.addEventListener('toggle',toggle);
 if(panel.open)void toggle();
 find.addEventListener('click',async()=>{
  if(!selected||selected.sourceOnly||!valid())return;const chosen=selected;find.disabled=true;results.replaceChildren();status.textContent='확인된 접점을 찾는 중…';
  try{const data=await request({savedId:chosen.savedId,observationId:chosen.observationId});if(!data||selected!==chosen)return;
   const matches=(data.matches||[]).filter(hit=>canSuggest(hit.work)&&hit.sourceProof?.receipt&&(hit.sameSource===true||hit.savedProof?.receipt));
   const qualified=matches.filter(hit=>hit.sourceProof?.qualification||hit.savedProof?.qualification).length,confirmed=matches.length-qualified;
   status.textContent=matches.length?(qualified?'확인된 비교 '+confirmed+'개 · 참고 단서 '+qualified+'개 (판본 또는 연결 검토 중)':matches.length+'개의 양쪽 출처 비교 단서를 찾았어요.'):'이 관심 지점과 지금 작품 양쪽에서 확인된 접점이 아직 없어요. 기본 추천은 그대로 살펴볼 수 있어요.';
   for(const hit of matches){const article=app(results,'article');article.className='trial-panel';article.style.margin='12px 0';app(article,'h4',hit.work.title+' · '+hit.work.mediaType+' '+(hit.work.year||''));
    for(const [heading,proof] of (hit.sameSource===true?[['선택한 관심 지점의 비교 근거',hit.sourceProof]]:[['현재 작품과의 비교 근거',hit.sourceProof],['선택한 저장 작품과의 비교 근거',hit.savedProof]])){app(article,'strong',proof.qualification?heading+' · '+proof.qualification.label:heading);if(proof.qualification?.note)app(article,'p',proof.qualification.note);const reason=app(article,'p',proof.reason);reason.style.whiteSpace='pre-wrap';const sources=app(article,'details');sources.className='reason-sources';app(sources,'summary','출처 보기');const cited=new Set();for(const citation of proof.citations||[]){if(!/^https:\/\//.test(citation.source||'')||cited.has(citation.source))continue;cited.add(citation.source);const a=app(sources,'a',citation.label||'원문');a.href=citation.source;a.target='_blank';a.rel='noopener noreferrer';a.style.display='block';a.style.color='var(--acid)';a.style.textDecoration='underline';a.style.overflowWrap='anywhere';}}
    const open=app(article,'button','작품 살펴보기');open.type='button';open.className='archive-retry';open.onclick=()=>{if(!valid()||!canSuggest(hit.work))return;works[hit.work.id]={...works[hit.work.id],...hit.work};void selectWork(hit.work.id,{scrollToDetails:false});};
   }
  }catch(e){if(valid()&&e.name!=='AbortError')status.textContent=e.message||'접점을 찾지 못했어요.';}finally{if(valid()&&selected===chosen)find.disabled=false;}
 });
}
