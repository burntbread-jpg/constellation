// Semantic lenses defined over reviewed edition observations, not over the
// similarity vector or the length of editorial copy. Each row states the
// relationship a specific set of motifs can support. No unreviewed synopsis
// is treated as evidence of an event.
const narrativeLensesV130={
  story:[
    ['choice-cost','choice price quest','선택으로 얻으려는 것과 그 대가가 다음 행동을 어떻게 바꾸는가',.96],
    ['care-action','care survive','누군가를 지키려는 마음이 구체적인 행동으로 바뀌는 순간',.93],
    ['rule-breaking','law truth war rules','정해진 질서에 맞서는 행동과 그 행동이 위험해지는 과정',.90],
    ['investigation','clue truth proof','진실을 확인하려는 행동이 처음의 믿음이나 질서와 부딪치는 전개',.94],
    ['conceal-reveal','secret clue','숨긴 사실이 드러날 위험이 인물의 행동을 바꾸는 전개',.92],
    ['relationship-change','distance love bond','가까워지거나 헤어지는 과정에서 두 사람의 관계가 달라지는 전개',.89],
    ['learning-trial','rise mentor team craft','배우고 겨루는 과정에서 능력의 기준과 기대가 인물의 행동을 바꾸는 전개',.94],
    ['home-change','home parent care','가족이나 돌봄의 역할 변화가 인물의 다음 행동을 결정하는 전개',.90],
    ['time-reversal','time tell dream history','지나온 시간을 다시 마주하면서 현재의 이해가 달라지는 전개',.90],
    ['survival-trial','survive land nature quest','낯선 환경의 조건을 읽으며 살아갈 방법을 찾는 전개',.86],
    ['hidden-self','mask role blind','남이 기대한 역할과 자신이 원하는 모습이 어긋나는 전개',.85],
    ['strange-encounter','space machine','낯선 존재와의 만남이 당연하게 여기던 질서를 흔드는 전개',.82],
    ['ending-change','end last','남은 시간이 줄어들면서 무엇을 지킬지 다시 정하는 전개',.80],
    ['created-agent','machine future make','처음 정해진 용도와 달리 행동하기 시작하는 존재가 만드는 전개',.85],
  ],
  mood:[
    ['longing','distance love echo','닿지 못한 관계가 남기는 그리움과 미련',.98],
    ['absence','grief last echo','떠난 사람이나 지나간 시간이 일상에 남기는 빈자리',.97],
    ['isolated','outsider city bond voice','사람들 가까이에서도 마음이 닿지 않는 고독',.96],
    ['unease','secret dark clue','익숙한 일상 아래 숨은 불안이 만드는 긴장감',.92],
    ['quiet-intimacy','love parent care','사소한 돌봄과 몸짓에 마음을 담는 친밀감',.88],
    ['estranged-home','home secret outsider','편해야 할 장소조차 낯설게 느껴지는 소외감',.88],
    ['time-worn','memory history time','지난 시간이 현재의 모습에 겹쳐 보이는 여운',.87],
    ['fragile-world','end last survive','삶의 유한함과 일상이 사라지는 데서 오는 허전함',.90],
    ['unreality','dream ritual dark','눈앞에 있는 세계를 확신할 수 없다는 기묘한 감각',.81],
    ['pressure','rules law war','개인의 의지보다 거대한 질서와 힘이 앞설 때의 압박감',.85],
    ['cost-anxiety','price choice','무엇인가를 얻은 뒤 치르게 될 대가에 대한 긴장감',.84],
    ['strain','craft team mentor rise','자기 능력과 주변의 기대 사이에서 느끼는 부담과 긴장',.84],
    ['uncanny','machine body','익숙한 몸과 존재가 낯설어지면서 생기는 불편함',.83],
    ['vastness','space land nature','인간의 일상보다 큰 환경 앞에서 느끼는 낯섦과 거리감',.82],
    ['suppressed-truth','truth proof','믿고 확인할 수 있는 세계가 흔들리는 불안감',.81],
    ['social-distance','mask role class work','자신의 처지와 남에게 보이는 모습 사이에서 생기는 거리감',.82],
  ],
  idea:[
    ['personhood','mask role blind','사회가 부여한 정체성과 스스로 정할 권리가 충돌할 때 누구의 정의를 따라야 할까?',.96],
    ['created-person','machine future','쓸모를 위해 만든 존재의 자율성은 설계자의 의도보다 앞설 수 있을까?',.96],
    ['bodily-autonomy','body','타인과 사회가 정하는 몸의 역할과 자기 몸에 대한 결정권이 충돌하면 무엇을 우선해야 할까?',.95],
    ['care-freedom','care parent','보호하고 사랑할 책임은 상대가 스스로 결정할 권리보다 앞설 수 있을까?',.93],
    ['intimacy-duty','love distance','사랑하는 마음과 이미 맡은 삶의 의무가 어긋날 때 무엇을 먼저 지켜야 할까?',.92],
    ['truth-authority','truth proof rules','질서를 지키는 권한이 개인이 사실을 확인할 권리보다 앞설 수 있을까?',.96],
    ['justice-method','law crime war','정의를 실현한다는 목적은 타인에게 상처를 주는 수단을 정당화할까?',.97],
    ['means-ends','choice price quest','원하던 결과를 얻기 위해 치르는 대가에는 어떤 한계가 있을까?',.94],
    ['distribution','work class rules','누군가의 편리함과 이익을 위해 치르는 비용은 누가 부담해야 할까?',.94],
    ['past-ownership','memory history','개인이 기억하는 과거와 전해 내려오는 과거가 다를 때 무엇을 믿어야 할까?',.90],
    ['reality-evidence','dream ritual tell','자신을 지탱하는 믿음과 그것을 의심하는 태도 사이에서 무엇을 우선할까?',.86],
    ['collective-individual','team mentor rise craft','남이 정한 성취의 기준과 스스로 판단할 권리가 충돌할 때 무엇을 우선해야 할까?',.87],
    ['environment-ethics','nature land survive','생존을 위한 인간의 필요와 주변 세계의 존속이 충돌하면 무엇을 우선해야 할까?',.92],
    ['finite-life','last end time','유한한 한 사람의 삶과 이후까지 이어질 미래 가운데 무엇을 먼저 지켜야 할까?',.88],
    ['connection-independence','voice bond distance','가까이 연결되는 것이 상대를 독립된 존재로 인정하는 것과 충돌할 때 무엇을 택할까?',.85],
  ],
  deep:[
    ['role-internalization','mask role blind','타인의 기대에 맞추는 행동이 반복되면서 자기 자신을 설명하는 방식까지 바뀌는 구조',.94],
    ['externalized-memory','memory echo history','현재의 사물과 감각이 사람에게 과거와의 관계를 다시 생각하게 만드는 구조',.97],
    ['evidence-reinterpretation','proof','증거가 무엇을 입증하는지 다시 질문하면서 기존의 이해를 수정하는 구조',.95],
    ['displaced-intimacy','distance love bond voice','직접 나누지 못한 감정이 말이나 기억, 사물 같은 간접 통로로 전달되는 구조',.94],
    ['hidden-knowledge','truth clue secret proof','누가 정보를 아는지에 따라 같은 현실의 해석이 달라지는 구조',.95],
    ['cost-transfer','price work class','한 사람의 기회나 이익이 다른 사람의 부담으로 전환되는 구조',.97],
    ['constructed-autonomy','machine future','특정한 용도로 설계되거나 통제되는 존재가 그 조건 너머에서 자신을 이해하는 구조',.96],
    ['embodied-agency','body','신체의 변화가 자기 의지와 주변의 기대가 부딪치는 새로운 조건이 되는 구조',.96],
    ['institutional-roles','rules law war','규칙과 권한이 개인의 행동을 가능하게도, 제한하기도 하는 구조',.94],
    ['care-reciprocity','care parent home','돌보는 사람과 돌봄을 받는 사람의 역할이 관계에 따라 변하는 구조',.91],
    ['competitive-formation','mentor team craft rise','타인과의 경쟁이나 배움을 통해 자신의 능력을 재정의하는 구조',.92],
    ['recursive-time','time tell dream','이미 경험한 일을 다른 시점에서 재해석해 현재의 의미를 바꾸는 구조',.95],
    ['environment-feedback','land nature survive','환경이 행동의 조건을 정하고 그에 대한 대응이 다시 관계를 바꾸는 구조',.92],
    ['finite-future','end last grief','사라짐 또는 남은 시간의 한계가 지금 무엇을 지킬지 결정하는 구조',.88],
    ['quest-transformation','quest choice','목적을 이루려는 여정 자체가 애초의 목적을 재검토하게 만드는 구조',.91],
  ],
  discovery:[
    ['unexpected-role','mask role blind outsider','겉으로 보이는 역할이 전부가 아닌 인물을 다른 세계에서 발견하는 재미',.92],
    ['unfamiliar-closeness','voice love bond distance care','가까움과 친밀함을 익숙한 관계와 다른 조건에서 살펴볼 수 있다',.94],
    ['different-society','work class rules law truth','다른 사회적 조건이 인물의 일상과 선택을 어떻게 바꾸는지 비교할 만하다',.94],
    ['new-embodiment','machine body future make','사람의 정체성을 몸이나 기술의 다른 조건에서 살펴볼 수 있다',.96],
    ['past-as-medium','memory echo history time','과거를 불러내는 서로 다른 방식이 현재의 의미를 어떻게 바꾸는지 비교할 만하다.',.95],
    ['evidence-shifts','proof truth clue','사실을 확인하는 방법이 다른 세계에서는 어떤 문제를 만드는지 비교할 만하다.',.94],
    ['unfamiliar-environment','land nature space survive','전혀 다른 환경에서 비슷한 생존의 문제를 살펴볼 수 있다',.94],
    ['ordinary-loss','grief end last parent','사라진 존재와 남은 시간을 다루는 다른 방식이 발견의 지점이다',.91],
    ['choice-world','choice price quest war','익숙한 선택의 문제를 다른 조건과 이해관계 속에서 살펴볼 수 있다',.94],
    ['hidden-perspective','secret clue dark','처음 보이는 모습과 감춰진 사정 사이의 차이를 새로운 관점에서 살펴볼 수 있다',.88],
    ['new-dream','dream ritual tell','현실과 상상을 오가는 서로 다른 방식을 비교할 만하다',.91],
    ['different-training','team mentor craft rise','배움과 성취를 바라보는 서로 다른 기준을 비교할 만하다',.93],
    ['new-family','home parent care','가족이나 돌봄이 성립하는 다른 조건을 살펴볼 수 있다',.92],
    ['city-distance','city outsider voice','다른 장소의 고립과 연결이 만들어지는 모습을 살펴볼 수 있다',.92],
  ],
};
// Secondary lenses are used only in the absence of a primary reading for
// that pair. They require the *same* reviewed motif, so an abstract theme cannot
// create a connection. These include non-fiction observations: the wording
// refers to a documented process, not an invented protagonist or episode.
const narrativeSecondaryV130={
  story:[
    ['body-change','body','몸의 변화로 이전에는 당연했던 행동이 다른 조건 아래 놓이는 과정'],
    ['remembering','memory echo grief','과거의 흔적과 마주하면서 현재를 새롭게 해석하는 과정'],
    ['city-encounter','city outsider voice','낯선 곳이나 서로의 신호를 통해 사람 사이의 거리가 달라지는 과정'],
    ['social-routine','work class','하던 일과 생활의 조건이 누리는 기회나 관계를 바꾸는 과정'],
    ['threshold','ritual dark','익숙하지 않은 조건과 마주하면서 이전의 행동 방식을 바꾸는 과정'],
    ['wrongdoing','crime','어떤 행동의 정당성을 판단하거나 그 결과와 마주하는 과정'],
    ['design-adaptation','make','새로운 제약을 만나면서 해결책이 달라지는 과정']
  ],
  mood:[
    ['discovery-wonder','make future','익숙한 기능과 환경을 다른 눈으로 보게 되는 낯선 감각'],
    ['perception-uncertainty','blind tell','보이는 모습과 스스로 이해한 현실의 차이에서 생기는 여운'],
    ['quest-anticipation','quest','여정과 목표 사이에 남은 기대와 불확실성']
  ],
  idea:[
    ['privacy-knowledge','secret clue dark','다른 사람에게 알려지지 않을 권리와 사실을 확인하려는 권리는 어디에서 충돌할까?'],
    ['belonging-identity','city outsider home','함께 사는 공동체에 적응할 책임과 개인의 삶을 존중할 책임은 어디에서 갈릴까?'],
    ['memory-continuity','echo grief','떠난 존재와의 관계를 기억으로 지키는 일은 지금의 삶을 바꾸는 일과 어떻게 양립할까?'],
    ['exploration-risk','space','낯선 세계를 이해한다는 목표가 이미 가진 관계나 믿음을 바꾸어도 될까?'],
    ['engineering-tradeoff','make','설계의 목표와 실제 사용하는 사람이나 환경의 조건이 다를 때 어느 쪽을 우선할까?']
  ],
  deep:[
    ['urban-separation','city outsider','서로 가까운 공간에 있어도 각자의 시점과 일상이 다르면 관계의 거리가 달라지는 구조'],
    ['spatial-reframing','space','낯선 세계의 조건이 관찰자가 당연하게 여기던 상식을 다시 검토하게 하는 구조'],
    ['hidden-boundary','dark','보이지 않거나 알 수 없는 부분이 드러날 때 기존의 해석이 바뀌는 구조'],
    ['design-feedback','make','제작물과 환경 혹은 사용자의 조건이 서로 영향을 주면서 설계와 행동이 바뀌는 구조']
  ],
  discovery:[]
};
for(const [mode,rows] of Object.entries(narrativeSecondaryV130)){
  for(const [axis,groups,lens] of rows)narrativeLensesV130[mode].push([axis,groups,lens,.55,true]);
}
const narrativeComplementAxesV130=new Set(['displaced-intimacy','hidden-knowledge','cost-transfer','externalized-memory','past-as-medium','evidence-shifts','conceal-reveal','investigation','truth-authority','pressure','unease','absence','isolated','cost-anxiety','strain','vastness','new-embodiment','unfamiliar-closeness','different-society','hidden-perspective','city-distance','unfamiliar-environment','new-family','new-dream','different-training','choice-world','ordinary-loss']);
const narrativeModeKeysV130=Object.fromEntries(Object.entries(narrativeLensesV130).map(([mode,rows])=>[mode,rows.map(([axis,groups,lens,strength,secondary=false])=>({
  axis:mode+':'+axis,groups:new Set(groups.split(' ')),strength,secondary,
  complement:narrativeComplementAxesV130.has(axis),
  statement:mode==='story'||mode==='mood'||mode==='deep'?lens+'에 주목하세요.':/[.?!]$/.test(lens)?lens:lens+'.'
}))]));
// The reviewed action sentence must establish both halves of a semantic
// signature. Matching a motif name or one broad noun is insufficient. The
// patterns are applied independently to each edition's observation.
const narrativeSemanticV130={
 story:[
  ['sacrifice','choice price quest care war survive','목표를 이루려 할수록 치러야 하는 대가가 커진다.',/위해|려고|려는|원하|꿈|되찾|지키|구하|살리|얻|바라|싶/,/대가|값|담보|잃|내주|희생|놓|포기|빼앗|위태|줄어|위험/],
  ['rescue','care survive parent home quest voice','살리려는 상대 때문에 인물은 원래의 생활을 벗어난다.',/딸|아들|아이|동생|환자|부모|동료|사람|친구/,/살리|지키|구하|찾아|돌보|구조|건네|위험|구해/],
  ['forbidden-truth','truth proof rules law clue secret','숨겨진 사실을 알아내는 행동이 갈등을 일으킨다.',/찾|알아|추적|밝히|기록|증명|조사|확인|일기|단서|연구|적는|쓰는/,/감추|숨|금지|검열|권력|의심|뒤늦|어긋|막|거짓|누명|당국|부정|고쳐/],
  ['relationship-choice','distance love bond home','다시 가까워지려는 행동과 헤어질 조건이 서로 맞선다.',/사랑|연인|아내|남편|고백|편지|함께|약속|다시|돌아|만나/,/떠나|헤어|멀어|거절|놓|잊|기다|돌려|못|금지|돌아가/],
  ['role-resistance','mask role blind work class rules','맡겨진 역할과 자신의 선택이 어긋나면서 이야기가 움직인다.',/역할|이름|부르|기대|의무|직장|직업|학생|아내|남편|상사|명령|규칙|배우|사회/,/거부|거절|숨|감추|바꾸|대신|벗어|잃|스스로|자신|자기|다른/],
  ['learning-rival','team mentor craft rise','경쟁하거나 배우는 과정에서 능력을 바라보는 기준이 바뀐다.',/경쟁|선수|연습|훈련|배우|스승|선생|팀|경기|대결|천재|악보|실력|손|선배/,/실력|우승|승리|한계|실패|이겨|넘|못|바뀌|바꾸|대신|다시|알아|앞서/],
  ['recalled-past','history time memory echo tell grief','이전에 지나친 단서가 현재의 행동과 이해를 바꾼다.',/기억|과거|옛|어제|지난|다시|오래|한때|그때|예전|떠난|잊/,/찾|돌아|되짚|깨닫|바꾸|다시|알아|떠올|기억해|되살|다르게/],
  ['embodied-adjustment','body machine make','달라진 몸이나 장치의 조건 때문에 행동 방식이 바뀐다.',/몸|팔|얼굴|손|기계|로봇|장치|부품|신체|날개|설계|형체/,/바뀌|바꾸|되찾|설득|조정|달라|움직|문제|필요|못|해야|해야만/],
  ['survival-rule','survive end war land nature rules','살아남기 위해 행동의 기준과 관계를 다시 정한다.',/살아|생존|식량|먹|죽|세상|살리|재난|전쟁|사막|환경/,/규칙|나누|결정|구하|지키|살리|필요|해야|따라|선택|옮기/],
 ],
 mood:[
  ['bereavement','grief echo memory last end parent','떠난 사람의 빈자리가 되살아나는 쓸쓸함.',/죽|떠난|세상에 없는|잃|부고|장례|빈자리|돌아오지|사라진|헤어진/,/기억|떠올|남|기다|보지 못|다시|돌아|함께|그리|목소리|사진|이름|물건/],
  ['unspoken-longing','voice distance love bond echo city','전하고 싶지만 끝내 닿지 않는 마음이 남기는 그리움.',/편지|목소리|말|이름|얼굴|전화|사진|함께|둘|그립|사랑|상대/,/못|않|기다|멀|그리|떠나|헤어|침묵|혼자|거리|남아|사라|다시 듣/],
  ['lonely-crowd','outsider city voice bond mask role','다른 이들 곁에서도 마음을 드러낼 수 없는 고독.',/사람|도시|교실|웃|친구|집|가족|이웃|동료|관객|남들|화면/,/혼자|외로|못|침묵|숨|고립|낯선|사라|빈자리|들키|말을 않|말이 막|무서|섞이려고/],
  ['domestic-dread','secret dark clue home','안전해야 할 일상에서 도사리는 불안.',/집|방|식탁|가족|이웃|가정부|학교|침대|일상|벽|문|저택|방문/,/위험|공포|폭력|숨|감추|유령|들키|비밀|위태|두려|침입|위협|갇/],
  ['performance-strain','craft team mentor rise','잘해 내야 한다는 기대가 쌓이는 압박감.',/연습|훈련|경기|승리|우승|경쟁|박자|실력|악보|완벽|천재|수업|선생|덫/,/못|피|아프|질투|두려|한계|무너|눈치|모자|기대|모욕|버티|아직|지운|지우|없다는|질투/],
  ['oppression-fear','rules law war truth proof dark','자신이 통제할 수 없는 힘에 눌리는 긴장감.',/권력|규칙|명령|전쟁|법|감시|검열|당국|왕|정부|군대|재판|계급|격리/,/위험|두려|감추|금지|숨|위협|폭력|죽|감옥|갇|처벌|누명|공포/],
  ['unfamiliar-body','body machine make','익숙한 몸에서 낯선 감각이 드러나는 기이함.',/몸|얼굴|팔다리|팔|다리|근육|신체|살갗|손목|손|기계|로봇|피부/,/낯설|기괴|부품|껍질|변하|변한|조립|갈아|바뀌|부러|찢|달라/],
  ['quiet-comfort','care parent home love','누군가 곁을 내주면서 생기는 안도와 다정함.',/돌보|보살|아이|가족|친구|부모|아들|딸|곁|함께|사랑|다정|밥|흉터/,/건네|남겨|받|나눠|맞아|안아|웃|위로|쉼|쉬|돌보|보살|같이|함께/],
  ['cosmic-wonder','space nature land make','인간의 일상적 감각을 벗어나는 낯선 세계의 경이.',/우주|별|바다|행성|사막|얼음|하늘|빙원|바람|땅|숲|거대한|도시/,/낯설|크기|회전|다른|거대|보이지|경이|무한|침묵|떠다|뒤집/],
  ['romantic-hope','love distance','상대에게 마음을 전할 기회 앞에서의 기대감.',/사랑|고백|연인|첫사랑|마음|약속|두 사람|반지|만나|짝/,/기회|시작|다시 만|처음|가까워|설레|구애|건네|선물|명분/],
  ['reflective-unease','blind tell dream proof','자신이 보는 모습이 전부가 아니라는 불편한 감각.',/시선|보|관객|기억|꿈|증거|사진|시점|진실|화면/,/의심|다르|어긋|놓치|모르|낯선|착각|흐려|진짜|확신|빈틈/],
 ],
 idea:[
  ['truth-authority','truth proof rules law','질서를 유지할 권한과 사실을 확인할 권리가 충돌한다.',/기록|진실|숫자|증거|말|사실|가설|연구|일기|알아|관찰/,/권력|금지|검열|당국|법|통제|명령|감시|부정|거짓|숨|지워/],
  ['body-autonomy','body machine mask role blind','타인이 부여하는 역할과 스스로 자기 삶을 결정할 권리가 충돌한다.',/몸|기계|얼굴|정체|역할|이름|인형|사람|인간/,/자기|자신|스스로|원하|거부|선택|거절|자유|강요|시선|통제|명령|마음대로/],
  ['creator-obligation','machine body future make','설계자의 목적과 만들어진 존재의 필요 사이에는 책임 문제가 생긴다.',/만든|창조|설계|조립|기계|인공|로봇|복제|개발|제작/,/고통|외로|마음|요구|자율|책임|위험|원하|수명|해|통제|부작용/],
  ['goal-cost','price choice quest war crime law','옳거나 바라던 결과와 그것을 위해 치르는 손실이 충돌한다.',/목표|원하|꿈|소원|기적|구하|되찾|지키|위해|살리|이기|얻|정의/,/값|대가|포기|희생|잃|담보|위태|위험|죽|내주|빼앗|손해/],
  ['care-agency','care parent love home','상대를 보호하는 일과 상대의 삶을 대신 정하지 않을 책임이 충돌한다.',/돌보|보호|사랑|아이|아들|딸|부모|살리|구하|지키|돌려|보살/,/스스로|자유|거절|물러|다른|자기|자신|대신|결정|맡|떠나|보내/],
  ['social-distribution','work class rules','누군가의 특권이나 편의가 다른 이의 노동과 처지에 의존한다.',/노동|일|가사|집안|계급|부자|돈|월급|고용|손님|주인|택시|직장|직원/,/가난|차별|대우|받지|모르|빼앗|대신|고용|내주|줄어|값|희생|위층|지하/],
  ['intimacy-duty','love distance','사적인 사랑과 이미 맡은 관계나 의무가 갈등한다.',/사랑|마음|고백|가까|연인|친밀|두 사람|약속|첫사랑/,/약혼|결혼|남편|아내|배우자|부부|직장|금지|예의|남의 눈|떠나|헤어|돌아가/],
  ['learning-freedom','mentor team rise craft','성과를 요구하는 기준과 학습자가 정할 수 있는 삶이 충돌한다.',/연습|훈련|선생|스승|코치|학생|천재|경쟁|성취|실력|기대/,/눈치|강요|거절|자기|자신|못|상처|모욕|피|질투|통제|무너/],
  ['environment-need','nature land survive','필요한 자원과 그 환경의 존속은 서로 의존한다.',/자원|채굴|사냥|먹|식량|살|생존|개발|농사|인간|사람/,/자연|숲|땅|바다|동물|벌레|환경|생명|공존|물고기|파괴|위험/],
 ],
 deep:[
  ['record-mediated-past','memory echo history proof voice grief','남은 기록이 지나간 관계를 현재로 되불러온다.',/사진|영상|녹음|테이프|노래|음악|편지|일기|기록|기념|이름|냄새|향기|목소리/,/기억|과거|떠난|죽|그때|옛|어제|돌아|지난|다시|잊|떠올/],
  ['information-as-power','truth rules proof secret clue law','정보를 숨기거나 고치는 힘이 다른 사람의 현실 판단을 바꾼다.',/기록|단서|진실|증거|사진|신문|말|관찰|사실|일기|연구|알아/,/금지|감시|검열|당국|법|권력|통제|숨|감추|지워|부정|고쳐|거짓|비밀/],
  ['role-rehearsal','mask role blind work','맡은 역할을 반복하면서 자기 모습과 연기하는 모습의 경계가 흐려진다.',/역할|연기|배역|얼굴|가면|이름|익살|웃음|표정|직업|배우|모범생|대역|배역|광대|익살꾼/,/숨|감추|들키|자기|자신|대신|말하지|보여|꾸미|자처|정체|감추려고|사실을 감추/],
  ['designed-function-conflict','machine future body make','처음 정해 놓은 기능이 실제로 살아 움직이면서 설계 의도와 충돌한다.',/설계|조립|만든|기계|로봇|창조|복제|인공|장치|프로그램|의체/,/달라|바뀌|위험|외로|마음|설득|요구|명령|부품|스스로|감정|자기|자신|예상/],
  ['transferred-cost','price work class rules','한쪽의 이익이 다른 존재의 시간이나 부담을 잠식한다.',/원하|얻|꿈|돈|이익|값|대가|목숨|수명|월급|비용|기적|소원|상금|성과/,/내주|빼앗|희생|담보|잃|줄어|위태|다른|남의|대신|사라|비워/],
  ['indirect-contact','voice bond love distance','직접 이어지지 못한 관계가 매개물이나 말에 의존한다.',/편지|전화|메일|게시판|목소리|신호|녹음|사진|화면|기록|말|라디오/,/못|않|다시|부고|사라|죽|떠나|남은|침묵|닿지|멀|연락|대답/],
  ['perceptual-projection','blind memory dream tell clue','관찰자는 부족한 정보를 자신의 기대나 기억으로 채운다.',/얼굴|기억|사진|화면|관객|꿈|보는|시선|단서|이야기|진술/,/자기|자신|상상|믿|의심|착각|다르|어긋|모르|싶|빈틈|확신|흐려/],
  ['recursive-choice','time choice tell dream','같은 시간이나 선택을 반복하면서 이전의 성공과 실패가 달라진다.',/반복|다시|되돌|과거|어제|같은 시간|처음|첫날|되풀이/,/선택|결정|다르|바꾸|다시 쓰|기회|시도|실패|고쳐|놓치|살리/],
  ['embodied-constraint','body craft make','물리적인 변화가 실제로 가능한 행동의 범위를 바꾼다.',/몸|손|팔|다리|어깨|근육|신체|관절|무게|날개|발|부품/,/움직|달라|바뀌|못|조정|필요|속도|버티|닿|돌아|힘|휘두/],
  ['hierarchy-space','class land home work','사회적 위치가 공간에 대한 접근과 생활 방식을 나눈다.',/계급|가난|부자|고용|주인|사용인|하녀|손님|직장|노동|재산/,/방|층|집|문|거리|공간|계단|저택|자리|경계|지하/],
  ['learning-standard','mentor team rise craft','타인의 평가가 자신의 능력을 판단하는 기준으로 내면화된다.',/스승|선생|코치|선배|천재|경쟁|팀|실력|연습|훈련|박자|악보/,/눈치|질투|인정|실패|한계|알아|비교|자기|자신|기준|모자|넘/],
 ],
 discovery:[]
};
const narrativeSemanticIndexV130=Object.fromEntries(Object.entries(narrativeSemanticV130).map(([mode,rows])=>[mode,rows.map(([axis,groups,statement,first,second])=>({axis:mode+':'+axis,groups:new Set(groups.split(' ')),statement,first,second}))]));
function narrativeSignaturesV130(entry){
  const result={};
  for(const [mode,rows] of Object.entries(narrativeSemanticIndexV130)){
    result[mode]=rows.filter(row=>row.groups.has(entry.key)&&row.first.test(entry.anchor+' '+entry.reading)&&row.second.test(entry.anchor+' '+entry.reading));
  }
  return result;
}
// Lower-confidence exact-group readings. Both factual observations must
// contain the stated relation marker; the marker tests action/inference or
// contrasting considerations rather than a shared theme alone.
const narrativeExactEvidenceV130={
 story:{
  choice:'선택해야 할 순간이 다음 사건을 움직인다.',price:'바라는 것을 얻으려 한 행동에 대가가 붙는다.',
  quest:'목적지에 이르기 위한 행동이 새로운 난관과 만난다.',care:'돌보려는 행동이 인물의 다음 선택으로 이어진다.',
  truth:'진실을 확인하려는 행동이 인물의 기존 생활과 충돌한다.',clue:'단서를 따라가는 과정에서 예상이 달라진다.',
  secret:'감춘 사실이 드러날 위험이 이후 행동을 바꾼다.',law:'법이나 재판에서의 판단이 인물의 다음 행동을 결정한다.',
  war:'전쟁터에서의 선택이 개인의 삶이나 관계를 바꾼다.',survive:'생존 조건이 다음 행동을 결정한다.',
  home:'가족에게 생긴 일이 다른 식구의 행동을 바꾼다.',mentor:'스승과 제자의 관계가 선택과 행동을 바꾼다.',
  team:'협력하거나 겨루는 행동이 다음 도전을 바꾼다.',rise:'처음의 한계를 마주한 뒤 행동을 다르게 한다.',
  body:'달라진 몸의 조건이 인물의 행동을 바꾼다.',time:'지나온 시간이 지금의 행동을 달라지게 한다.',
  machine:'처음의 용도에 맞지 않는 행동이 새로운 문제를 만든다.',
 },
 idea:{
  price:'원하는 결과를 위해 내주는 몫에는 한계가 있을까?',rules:'질서를 지키는 일과 개인의 자유가 어긋나면 무엇을 택할까?',
  truth:'공식적인 판단과 직접 확인한 사실 가운데 무엇을 믿을까?',law:'제도적 판단과 개인의 처지를 함께 고려할 수 있을까?',
  crime:'옳다는 믿음만으로 행동의 결과까지 정당화할 수 있을까?',care:'돌봄이 상대의 의사보다 앞서도 될까?',
  mask:'남에게 보이는 자신과 실제 자신이 다를 때 어느 쪽에 충실해야 할까?',
  work:'일이 요구하는 역할과 그 일을 하는 사람의 삶은 어디까지 양립할까?',
  class:'사회적 지위가 사람을 대하는 기준이 되어도 될까?',choice:'선택의 자유에는 그 결과에 대한 책임이 따라야 할까?',
  machine:'만들어진 존재의 필요와 만든 사람의 목적 중 무엇이 우선할까?',
 },
 deep:{
  voice:'다른 방식으로 전달된 말이 직접 소통할 수 없는 관계를 이어 준다.',
  bond:'가까워지려는 행동과 실제 상대가 받는 의미 사이에 거리가 생긴다.',
  memory:'남은 기억이 현재의 관계를 해석하는 조건이 된다.',echo:'감각적 흔적을 마주할 때 과거가 현재와 겹친다.',
  proof:'증거를 확인하는 방식에 따라 사실의 의미가 달라진다.',
  blind:'보이는 사실과 관찰자가 거기서 읽어낸 의미가 다르게 움직인다.',
  rules:'규칙이 개인의 행동에 가능성과 제약을 동시에 부여한다.',
  price:'하나의 기회를 얻으면서 다른 가능성을 줄이는 교환이 일어난다.',
  work:'일을 맡는 역할이 타인이 볼 수 있는 생활의 범위까지 정한다.',
  class:'사회적 지위가 같은 곳에서 누리는 기회를 다르게 나눈다.',
  body:'신체의 조건이 가능한 행동과 주변의 반응을 바꾼다.',
  machine:'처음 의도와 다른 방식으로 기능하는 존재가 관계를 바꾼다.',
  make:'제작물의 구조가 몸이나 환경의 움직임을 바꾼다.',
  ritual:'상징적 행동을 반복하면서 보이지 않는 의미가 구체화된다.',
  time:'같은 사건을 다른 시간에서 보면서 그 의미가 달라진다.',
  secret:'숨긴 정보가 누가 무엇을 이해할 수 있는지 결정한다.',
 },
};
const narrativeRelationCueV130={
  story:/하려|려고|려는|하려면|하려다|하기 위해|위해서|때마다|한 뒤|뒤에야|자마자|때문에|바람에|덕에|순간|하자|하면서|해야|되어|된다|되자|바뀌|달라|얻자|되면서/,
  idea:/정작|오히려|그런데|하지만|어긋|대신|하필|인데|지만|면서도|한편|맞서|희생|대가|값을|받아야|주어야|거절|거부|않아야|아니라|못하는데|않는 데/,
  deep:/때마다|따라|때문에|덕에|하자|되자|하면|않으면|순간|뒤에야|하면서|하면서도|할수록|수록|탓에|달라|달리|바뀌|바꾸|역할|조건|시작하|오히려|정작|대신/,
};
// A narrow base-mode candidate is weaker than a two-facet reading. Mood
// requires a common emotional endpoint, not just a common plot fact.
const narrativeMoodEndpointV130={
 voice:[['interrupted','못|않|잡을 수 없|끝내|침묵|끊|막|닿지','하고 싶은 말을 끝내 전할 수 없는 답답함.'],['reunion','기다|다시|흔적|되찾|부고','다시 닿으려는 마음의 그리움.']],
 love:[['restrained','못|남의 눈|떠나|기다|헤어|멀어|유예|말하지|잃|않던','다 전하지 못한 마음이 남기는 그리움.'],['hope','기회|고백|구애|설레|처음|다시 만|명분','마음을 건넬 기회 앞에서의 기대감.']],
 grief:[['absence','죽|잃|떠난|장례|부고|빈자리|남|기억|그리','떠난 사람을 기억하며 느끼는 상실감.']],
 echo:[['absence','죽|잃|떠난|부고|빈자리|남겨|잊|오래전|그리|돌아오|지난|그때|기억|다시','지난 시간의 흔적을 다시 마주하는 쓸쓸한 여운.']],
 outsider:[['isolation','혼자|외로|고독|모르|웃지|못|섞이|낯선|무서|광대|익살|피하','주변과 쉽게 섞이지 못하는 소외감.']],
 city:[['isolation','혼자|외로|고독|모르|말|못|낯선|갈 곳|잠들지|시차|거리|같은 벽','사람이 곁에 있어도 마음이 닿기 어려운 도시의 고독.']],
 parent:[['care','건네|보살|남겨|돌보|기다|지켜|밥|선물|함께','말보다 행동으로 전하는 가족의 마음.'],['absence','죽|잃|떠나|빈자리|몰랐|뒤늦|기억|그리','뒤늦게 돌아보는 가족과의 시간.']],
 secret:[['dread','숨|감추|비밀|들키|위험|유령|공포|두려|폭력','숨겨진 사정이 드러날 듯한 불안감.']],
 end:[['loss','사라|끝|떠나|죽|잃|남겨|마지막','세계와 일상이 사라지는 데서 오는 상실감.']],
 last:[['finite','죽|마지막|남은|시간|끝|수명|떠나|잃','남은 삶과 시간이 유한하다는 여운.']],
 bond:[['failed','못|않|끊|거리|말|침묵|숨|감추|몰라|엇갈','관계가 있어도 마음이 온전히 통하지 않는 답답함.']],
};
const narrativeBaseActionV130=/선택|결정|찾|따라|구하|살리|지키|내주|떠나|보내|건네|돌아|거부|거절|만나|쓰|그리|기록|읽|숨|배우|걷|넘|달라|바꾸|잃|해야|되찾|되짚|나누|얻|추적|이끌|몰아|바치|나서|바뀌|들어|나오/;
const narrativeDeepComparativeCueV130=/둘 다|두 사람|양쪽|한쪽|다른 쪽|한 사람|서로|두 작품|때마다|할수록|사이에|되자|하자|정작|오히려|만큼|덕분에|때문에/;
// Pair prose is only eligible when its exact reviewed wording makes a
// demonstrable mode-specific connection. It is never used as general glue.
const narrativePairModeCueV130={
 story:/때마다|하자|되자|하려|려고|려다|한 뒤|되면서|때문에|거부|거절|포기|뒤에야|지키려고/,
 mood:/그리움|그리워|외로|고독|쓸쓸|불안|두려|허전|미련|상실|침묵|마음이 닿|말하지 못|말할 수 없/,
 idea:/정당|옳다고|옳을까|권리|자유|책임|희생|누가.{0,36}(정할|결정|지킬|가질|치르|부담|감당)|어디까지.{0,36}(가능|가야|허락|정당|믿|가질|책임)/,
 deep:/둘 다|두 작품|양쪽|한쪽에서|다른 쪽|때마다|할수록|만큼|대가|값이|때문에|조건이|의존|바뀔 때/,
};
const narrativeContextStopV130=new Set(['사람','사람은','사람이','그녀','그가','그는','자기','자신','자기의','그것','작품','한쪽','다른','두 사람','두 사람은','하나','그들이','두 작품','둘 다','그때','모두','같은','같이','무엇','이유','마음','일상','시간','장면','순간','세계','과거','현재','미래','남은']);
function narrativeContextWordsV130(text){
  return String(text||'').match(/[가-힣A-Za-z0-9]{2,}/g)?.filter(word=>!narrativeContextStopV130.has(word))||[];
}
function narrativePairObservationV130(entries,line,mode){
  if(!entries)return null;
  let best=null,score=0;
  for(const entry of entries){
    const words=narrativeContextWordsV130(entry.anchor);
    const readingWords=narrativeContextWordsV130(entry.reading);
    let match=0;
    // Names, places and concrete objects survive Korean particle variation;
    // a common adjective or the mere title is never enough on its own.
    for(const word of words){const stem=word.length>=3?word.replace(/[은는이가을를에의]$/,''):word;if(stem.length>=2&&line.includes(stem))match+=stem.length>=3?3:1;}
    for(const word of readingWords){const stem=word.replace(/[은는이가을를에의]$/,'');if(stem.length>=3&&line.includes(stem))match+=1;}
    if(entry.mode===mode)match+=.5;
    if(match>=2&&match>score){score=match;best=entry}
  }
  return best;
}
// Build immutable-by-construction indexes only from the reviewed corpus.
// No user object, history, recommendation, account data, or arbitrary lookup
// key is ever written to this index; each row contains public editorial facts.
const narrativeEditionObservationsV130=new Map();
for(const [id,motifs] of motifSources){
  const observed=Object.entries(motifs).flatMap(([key,anchor])=>{
    const reading=parallels.get(key)?.get(id),group=motifGroups[key];
    if(!reading||!group)return [];
    const entry={key,anchor,reading,theme:group[0],mode:group[1]};
    entry.signatures=narrativeSignaturesV130(entry);
    return [entry];
  });
  if(!observed.length)continue;
  const byMode={};
  for(const [mode,lenses] of Object.entries(narrativeModeKeysV130)){
    const rows=new Map();
    for(const lens of lenses){
      const observations=observed.filter(entry=>lens.groups.has(entry.key));
      if(observations.length)rows.set(lens,observations);
    }
    const semanticRows=new Map();
    for(const entry of observed)for(const signature of entry.signatures[mode]){
      if(!semanticRows.has(signature))semanticRows.set(signature,[]);
      semanticRows.get(signature).push(entry);
    }
    const exactRows=new Map();
    const labels=narrativeExactEvidenceV130[mode],cue=narrativeRelationCueV130[mode];
    if(labels&&cue)for(const entry of observed)if(labels[entry.key]&&cue.test(entry.reading))exactRows.set(entry.key,entry);
    const baseRows=new Map();
    if(mode==='story')for(const entry of observed)
      if(entry.mode==='story'&&narrativeBaseActionV130.test(entry.reading))baseRows.set(entry.key,entry);
    if(mode==='mood')for(const entry of observed)if(entry.mode==='mood')
      for(const [endpoint,pattern,statement] of narrativeMoodEndpointV130[entry.key]||[]){
        if(new RegExp(pattern).test(entry.anchor+' '+entry.reading))baseRows.set(entry.key+':'+endpoint,{...entry,statement});
      }
    byMode[mode]={rows,semanticRows,exactRows,baseRows};
  }
  narrativeEditionObservationsV130.set(id,{...byMode,observed});
}
function narrativeModeEvidence(source,target,mode){
  mode=String(mode||'').toLowerCase();
  if(mode==='deep cut'||mode==='deep_cut'||mode==='deep-cut')mode='deep';
  const lenses=narrativeModeKeysV130[mode];
  if(!lenses||!source||!target)return null;
  // Match by exact verified edition, never by title only. Avoid cloning an
  // already normalized work. The temporary identity object is not retained.
  const identity=w=>w.media_type&&w.release_year?w:{...w,media_type:w.media_type||w.mediaType||w.type,release_year:w.release_year||w.year};
  source=identity(source);target=identity(target);
  const ai=linkIdentity(source),bi=linkIdentity(target);
  if(!ai||!bi||ai===bi||editionLinks.get(editionLinkKey(ai,bi))===false)return null;
  // Conflicting reviewed IDs and editions do not establish evidence.
  if(motifSources.has(ai)&&motifSources.has(editionKey(source))&&ai!==editionKey(source)&&motifSources.get(ai)!==motifSources.get(editionKey(source)))return null;
  if(motifSources.has(bi)&&motifSources.has(editionKey(target))&&bi!==editionKey(target)&&motifSources.get(bi)!==motifSources.get(editionKey(target)))return null;
  const a=narrativeEditionObservationsV130.get(ai)?.[mode],b=narrativeEditionObservationsV130.get(bi)?.[mode];
  const differentMedia=source.media_type!==target.media_type;
  let best=null;
  if(a&&b&&mode!=='discovery')for(const [signature,left] of a.semanticRows){
    const right=b.semanticRows.get(signature);
    if(!right)continue;
    for(const x of left)for(const y of right){
      if(x.anchor===y.anchor||x.reading===y.reading)continue;
      const exact=x.key===y.key;
      const score=.79+(exact?.10:.04)+(x.mode===mode?.025:0)+(y.mode===mode?.025:0)+(differentMedia&&mode==='deep'?.025:0);
      const evidence=x.reading+'. '+y.reading+'. '+signature.statement;
      if(!best||score>best.score||score===best.score&&evidence.localeCompare(best.evidence,'ko')<0)best={axis:signature.axis,score:Math.min(.97,score),evidence,details:[x.reading,y.reading],tier:'structural'};
    }
  }
  if(!best&&a&&b&&narrativeExactEvidenceV130[mode])for(const [key,x] of a.exactRows){
    const y=b.exactRows.get(key);
    if(!y||x.anchor===y.anchor||x.reading===y.reading)continue;
    const statement=narrativeExactEvidenceV130[mode][key];
    const score=.70+(x.mode===mode?.025:0)+(y.mode===mode?.025:0)+(differentMedia&&mode==='deep'?.025:0);
    const evidence=x.reading+'. '+y.reading+'. '+statement;
    if(!best||score>best.score||score===best.score&&evidence.localeCompare(best.evidence,'ko')<0)best={axis:mode+':exact-'+key,score,evidence,details:[x.reading,y.reading],tier:'candidate'};
  }
  if(!best&&a&&b&&(mode==='story'||mode==='mood'))for(const [key,x] of a.baseRows){
    const y=b.baseRows.get(key);
    if(!y||x.anchor===y.anchor||x.reading===y.reading)continue;
    // The parallel corpus itself is individually edited under this exact
    // question. For story, keep paired events without inventing a causal
    // conclusion which neither action documents.
    const evidence=x.reading+'. '+y.reading+'.'+(mode==='mood'?' '+x.statement:'');
    const score=mode==='mood'?.66:.64;
    if(!best||evidence.localeCompare(best.evidence,'ko')<0)best={axis:mode+':base-'+key,score,evidence,details:[x.reading,y.reading],tier:'candidate'};
  }
  // Discovery may compare complementary facts to introduce another artistic
  // context. For other modes, a motif without shared semantic evidence does
  // not establish a connection.
  if(mode==='discovery'&&a&&b)for(const [lens,left] of a.rows){
    const right=b.rows.get(lens);
    if(!right)continue;
    for(const x of left)for(const y of right){
      if(x.anchor===y.anchor||x.reading===y.reading)continue;
      const exact=x.key===y.key,sameTheme=x.theme===y.theme;
      if(lens.secondary&&!exact)continue;
      if(!exact&&!sameTheme&&!lens.complement)continue;
      let score=.50+lens.strength*.22+(exact?.105:sameTheme?.072:.012);
      if(mode==='story'||mode==='mood'||mode==='idea')score+=(Number(x.mode===mode)+Number(y.mode===mode))*.055;
      if(mode==='deep')score+=(differentMedia?.055:0)+(exact?.025:.03);
      if(mode==='discovery')score+=(differentMedia?.075:0)+(!exact&&sameTheme?.05:0);
      score=lens.secondary?Math.min(.69,score):Math.min(.98,score);
      // Retain only the highest typed strength; avoid allocating every candidate.
      if(best&&score<best.score)continue;
      const evidence=x.reading+'. '+y.reading+'. '+lens.statement;
      if(best&&score===best.score&&(lens.axis.localeCompare(best.axis,'en')>0||(lens.axis===best.axis&&evidence.localeCompare(best.evidence,'ko')>=0)))continue;
      best={axis:lens.axis,score,evidence,details:[x.reading,y.reading],tier:'candidate'};
    }
  }
  // Existing pair-specific scene readings are reviewed for a single mode.
  if(mode==='story'||mode==='mood'||mode==='idea'){
    const direct=sharedScene(source,target,mode);
    if(direct?.[0]===mode){
      const sceneA=sceneAnchors.get(source.title),sceneB=sceneAnchors.get(target.title);
      if(sceneA&&sceneB&&sceneA!==sceneB)return {
        axis:best?.axis||mode+':reviewed-scene',
        score:.985,evidence:direct[2],details:best?.details||[sceneA,sceneB],tier:'editorial'
      };
    }
  }
  if(mode!=='discovery'&&(!best||best.tier==='candidate')){
    const line=editionLinks.get(editionLinkKey(ai,bi))||
      (typeof pairLine==='function'?pairLine(source,target):null)||
      (typeof comparisonFor==='function'?comparisonFor(source,target):null);
    const cue=narrativePairModeCueV130[mode];
    if(typeof line==='string'&&cue?.test(line)&&(mode!=='deep'||differentMedia)){
      const x=narrativePairObservationV130(narrativeEditionObservationsV130.get(ai)?.observed,line,mode);
      const y=narrativePairObservationV130(narrativeEditionObservationsV130.get(bi)?.observed,line,mode);
      // The pairing must itself be exact-edition and both quoted factual
      // observations must align with the pair line. A thematic question not
      // supported by the two observations cannot create this evidence.
      if(x&&y&&x.reading!==y.reading&&x.anchor!==y.anchor){
        const same=x.key===y.key||x.theme===y.theme;
        if(same&&(
           mode==='story'&&(x.mode==='story'||y.mode==='story')||
           mode==='mood'&&x.mode==='mood'&&y.mode==='mood'||
           mode==='idea'&&(x.mode==='idea'||y.mode==='idea')||
           mode==='deep'&&narrativeRelationCueV130.deep.test(x.reading)&&narrativeRelationCueV130.deep.test(y.reading)
        ))return {axis:mode+':reviewed-'+x.key,score:.82,evidence:line,details:[x.reading,y.reading],tier:'editorial'};
      }
    }
  }
  return best;
}
