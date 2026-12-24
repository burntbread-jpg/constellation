// Each group has a single relational proposition. Both members must independently
// supply the requested facet. A few titles sharing a theme is not a group.
// Source-specific confidence and citations remain attached to both halves.
const independentGroups=[
 ['story','reviewing-childhood','지금의 단서로 어릴 때 알았던 사람을 다시 읽는 구성이에요.', ['FILM|2022|애프터썬','BOOK|2005|나를 보내지 마']],
 ['story','professional-past','현재의 여행이나 기록이 익숙했던 과거의 판단을 재검토하게 합니다.', ['FILM|2022|애프터썬','BOOK|1989|남아 있는 나날','BOOK|2005|나를 보내지 마']],
 ['story','stranger-in-body','몸 안의 타인이 침입자이자 함께 살아야 할 상대가 되면서, 싸움은 공존의 문제로 바뀝니다.', ['MANGA|1988|기생수','TV|2024|기생수: 더 그레이']],
 ['story','class-infiltration','가난한 가족과 권력 있는 부자의 접촉이 돈 문제를 가족 전체의 위험으로 키웁니다.', ['FILM|2019|기생충','TV|2022|작은 아씨들']],
 ['story','family-and-art','예술을 하려는 선택으로 가족이 기대한 삶의 바깥에 발을 들입니다.', ['FILM|2007|라따뚜이','FILM|2017|코코','TV|2017|작은 아씨들']],
 ['story','vulnerable-discovery','낯선 장소의 규칙을 확인하려고 움직일수록 뜻밖의 장애물이 드러납니다.', ['BOOK|1897|드라큘라','BOOK|1865|이상한 나라의 앨리스']],
 ['story','divided-love','말하지 못한 마음과 이미 맺은 관계가 사랑의 방향을 갈라놓습니다.', ['FILM|2000|화양연화','BOOK|1847|폭풍의 언덕']],
 ['story','reassessed-love','함께할 수 있다는 믿음보다 스스로 살아갈 조건을 다시 따져 보게 됩니다.', ['BOOK|1847|제인 에어','BOOK|1879|인형의 집']],
 ['story','threat-to-habitat','삶의 터전을 위협하는 갈등에서 주인공은 싸우는 두 편이 함께 살 길을 찾습니다.', ['ANIME|1984|바람계곡의 나우시카','ANIME|1997|모노노케 히메']],
 ['story','refute-first-impression','직접 확인한 새로운 단서 때문에 처음 확신한 해석을 바꿉니다.', ['BOOK|1813|오만과 편견','BOOK|1895|타임 머신']],
 ['story','revisit-family-stories','가까운 가족에 대해 이미 안다고 생각했던 이야기를 다시 짚어 가는 전개입니다.', ['FILM|2022|애프터썬','FILM|2017|코코']],
 ['mood','fear-of-exclusion','속하고 싶은 곳이 자신을 밀어낼지도 모른다는 두려움입니다.', ['BOOK|1847|제인 에어','BOOK|1818|프랑켄슈타인','FILM|2007|라따뚜이']],
 ['mood','separation-longing','곁에 있고 싶지만 마음을 그대로 전할 수 없어 그리움이 오래 남습니다.', ['FILM|2000|화양연화','FILM|2019|타오르는 여인의 초상','BOOK|1847|폭풍의 언덕']],
 ['mood','fleeting-family-memory','즐거웠던 시간을 지금의 부재와 나란히 놓을 때 단순한 향수와 다른 애틋함이 남아요.', ['FILM|2022|애프터썬','BOOK|2005|나를 보내지 마','FILM|2017|코코']],
 ['mood','strangers-close-by','다른 사람 곁에 있어도 모두와 연결되어 있는 것은 아니라는 쓸쓸함입니다.', ['ANIME|2021|오드 택시','FILM|1953|동경 이야기','BOOK|1818|프랑켄슈타인']],
 ['mood','evaluation-pressure','잘하고 싶은 사람이 타인의 평가를 의식하는 순간 즐거움이 긴장으로 뒤집힙니다.', ['FILM|2014|위플래쉬','FILM|2024|인사이드 아웃 2']],
 ['mood','familiar-betrayal','가까워진 사람을 믿고 싶을수록 그 사람을 경계해야 한다는 감각이 선명해집니다.', ['FILM|2013|스토커','TV|2021|비하인드 허 아이즈','FILM|1950|보물섬']],
 ['mood','embodied-uncanny','익숙하던 몸이 예상대로 움직이지 않을 때 공포가 낯선 장소가 아니라 자기 몸에서 시작됩니다.', ['MANGA|1988|기생수','BOOK|1886|지킬 박사와 하이드 씨']],
 ['mood','solace-in-contact','돌봄과 작은 교류가 혼자이던 사람의 생활에 온기를 들입니다.', ['FILM|2016|문라이트','FILM|2008|월-E','FILM|2023|퍼펙트 데이즈']],
 ['idea','vocation-vs-family','가족을 지키는 일과 스스로 하고 싶은 일을 선택하는 권리가 부딪혀요.', ['FILM|2017|코코','FILM|2007|라따뚜이','TV|2017|작은 아씨들','BOOK|1879|인형의 집']],
 ['idea','constructed-person','누군가가 만든 몸이나 역할이 그 존재의 결정권까지 정할 수 있을까요?', ['TV|2025|에이리언: 어스','FILM|2017|블레이드 러너 2049','BOOK|1818|프랑켄슈타인','FILM|2008|월-E']],
 ['idea','human-care-not-biology','몸의 종류가 아니라 실제로 타인을 대하는 방식에서 인간다움을 찾을 수 있을까요?', ['MANGA|1988|기생수','BOOK|2021|클라라와 태양']],
 ['idea','love-self-direction','다른 사람이 정한 결혼이나 돌봄의 역할은 당사자가 원하는 삶보다 먼저일까요?', ['BOOK|1879|인형의 집','FILM|2019|타오르는 여인의 초상','BOOK|1847|제인 에어','FILM|1953|동경 이야기']],
 ['idea','self-vs-expectation','사회가 부여한 모습과 스스로 내리는 판단이 어긋날 때, 누구의 기준으로 자신을 이해해야 할까요?', ['BOOK|1950|고독한 군중','FILM|2016|문라이트','TV|2019|더 폴리티션']],
 ['idea','conviction-vs-evidence','이미 믿고 싶은 결론과 실제 확인할 수 있는 증거가 어긋날 때 판단을 어떻게 바꿀까요?', ['BOOK|1813|오만과 편견','FILM|2003|살인의 추억','TV|2021|비하인드 허 아이즈']],
 ['idea','dangerous-protection','상대를 위한 일이라는 믿음이 그 사람에게 다른 선택을 허용하지 않는 순간은 언제일까요?', ['BOOK|2005|나를 보내지 마','FILM|2015|인사이드 아웃','FILM|2024|인사이드 아웃 2']],
 ['idea','artistic-achievement','남들이 인정하는 성취가 한 예술가의 삶이나 음악에 지불할 값을 정할 수 있을까요?', ['FILM|2014|위플래쉬','TV|2025|아마데우스','FILM|2020|소울']],
 ['idea','life-beyond-vocation','평범한 하루로는 부족하고 대단한 일을 이뤄야만 가치 있는 삶일까요?', ['FILM|2020|소울','FILM|2023|퍼펙트 데이즈']],
 ['idea','collective-safety','한 사람이 추구하는 목표를 위해 다른 사람까지 위험에 노출시킬 권리가 있을까요?', ['BOOK|1851|모비 딕','BOOK|1866|죄와 벌']],
 ['idea','living-with-loss','떠난 사람에게 진 책임을 외면하지 않으면서 살아 있는 이들의 오늘을 계속할 수 있을까요?', ['BOOK|1987|빌러비드','FILM|2021|드라이브 마이 카']],
 ['visual','constructed-threshold','경계를 넘는 동작을 대사보다 문과 계단이 먼저 보여 줍니다.', ['FILM|2007|라따뚜이','FILM|2000|화양연화','FILM|2019|기생충']],
 ['visual','animated-scale','인물과 환경의 크기를 한 화면에서 대비해, 장소를 장식이 아닌 행동의 조건으로 만듭니다.', ['BOOK|1865|이상한 나라의 앨리스','ANIME|2001|센과 치히로의 행방불명','ANIME|1984|바람계곡의 나우시카']],
 ['visual','animated-light','어두운 공간에 작은 광원을 켜서 장소의 정서를 바꾸는 연출이에요.', ['FILM|2008|월-E','FILM|2017|코코']],
 ['visual','geometric-stairs','계단의 비례와 반복을 적극적으로 구성합니다. 한 작품은 촬영용 세트를 만들고 다른 작품은 실제 장소의 기하학을 빌립니다.', ['FILM|2003|살인의 추억','FILM|2006|더 폴']],
 ['visual','mind-as-set','눈에 보이지 않는 마음을 등장인물이 드나드는 건축 공간으로 바꿉니다.', ['FILM|2015|인사이드 아웃','FILM|2024|인사이드 아웃 2','FILM|2020|소울']],
 ['visual','human-screen-silhouette','빛을 더해 인물을 보여주는 대신, 뒤에서 비춰 얼굴이나 정체의 일부를 가립니다.', ['FILM|2021|드라이브 마이 카','FILM|2016|컨택트']],
 ['visual','continuous-camera','컷을 잘게 나누지 않고 카메라가 인물 가까이 이동해 하나의 연속된 공간으로 느끼게 합니다.', ['FILM|2006|칠드런 오브 맨','FILM|2013|그래비티']]
];
independentGroups.push(...[["story","rescue-ends-own-plan","원래 가려던 길을 바꿔 위험 속의 아이를 보호하는 일이 새 목표가 됩니다.",["FILM|2008|비포 더 폴","TV|2018|마더","TV|2016|마더","ANIME|2003|도쿄 갓파더즈"]],["story","learn-in-a-group","혼자 익히던 기술을 팀이나 동아리 안에서 시험하며 연습의 목적이 달라집니다.",["ANIME|2023|블루 자이언트","FILM|2016|치하야후루 상편","FILM|2014|위플래쉬"]],["story","lost-relationship-reopens-past","잃어버린 사람을 떠올리는 현재의 계기가 덮어 두었던 과거를 다시 보게 합니다.",["MANGA|1999|20세기 소년","FILM|2019|마더","FILM|2021|드라이브 마이 카","FILM|2022|애프터썬"]],["story","relocated-family","가족을 새로운 터전으로 옮기면, 낯선 환경에 적응하는 일이 가족의 생활 전체를 바꿉니다.",["FILM|2020|미나리","ANIME|1988|이웃집 토토로","TV|2024|백년의 고독","FILM|2015|인사이드 아웃"]],["story","authority-and-professional-conscience","직업에서 옳다고 믿는 선택을 하자 출세나 조직 내 위치에 충돌이 생깁니다.",["TV|2001|HERO (드라마)","MANGA|1994|몬스터"]],["story","craft-renewed-by-strangers","창작의 해답을 혼자 찾으려던 사람이 새 동료나 이웃을 만나 작업하는 방식이 바뀝니다.",["TV|2023|바라카몬","MANGA|2008|바라카몬","ANIME|1995|귀를 기울이면"]],["story","pursuit-implicates-investigator","다른 존재의 정체나 사건을 추적하던 조사가 조사자 자신을 향하게 됩니다.",["FILM|2016|살인자의 스토커","MANGA|2003|플루토","FILM|1972|솔라리스"]],["story","body-and-obligation","자기 몸을 더 이상 마음대로 쓸 수 없게 되면서, 다른 존재와 앞으로의 행동을 정해야 합니다.",["MANGA|1988|기생수","TV|2024|기생수: 더 그레이","FILM|2014|기생수 파트1","MANGA|2001|강철의 연금술사"]],["story","time-travel-clues","갑작스러운 사고나 감각의 변화로 낯선 시간 이동 능력을 알아차리는 출발입니다.",["FILM|1983|시간을 달리는 소녀","TV|2016|시간을 달리는 소녀"]],["mood","nostalgia-turns-to-grief","함께 지내던 시간을 지나 뒤돌아볼 때에야, 소중했던 관계를 미처 몰랐다는 슬픔이 남습니다.",["MANGA|2020|장송의 프리렌","FILM|2022|애프터썬","BOOK|2005|나를 보내지 마"]],["mood","craft-in-company","동료들의 반응을 받아 연주나 경기를 이어 가면서 혼자 훈련할 때와 다른 벅참이 생깁니다.",["ANIME|2023|블루 자이언트","MANGA|2013|블루 자이언트","FILM|2016|치하야후루 상편","MANGA|2012|하이큐!!"]],["mood","company-after-isolation","혼자 해결해야 한다는 마음이 일상 속 새 사람의 도움을 만나 조금씩 풀립니다.",["TV|2023|바라카몬","MANGA|2008|바라카몬","TV|2024|기생수: 더 그레이","FILM|2020|존의 컨택트"]],["mood","familiar-space-becomes-trap","안전하리라 생각한 장소나 일상의 약속이 갑자기 믿을 수 없는 공포의 장소가 됩니다.",["GAME|2022|SIGNALIS","TV|2025|올 허 폴트: 그날의 책임","BOOK|1897|드라큘라","TV|2021|오징어 게임"]],["mood","new-city-hope","익숙한 곳을 떠난 뒤 새 터전에 대한 기대와 정말 해낼 수 있을지 모르는 불안이 겹칩니다.",["FILM|2020|미나리","FILM|2014|마녀 배달부 키키","ANIME|1989|마녀 배달부 키키"]],["idea","body-control-and-ownership","다른 존재의 목적을 위해 만들어지거나 사용되는 몸에 대해 누가 결정할 권리를 가질까요?",["TV|2025|에이리언: 어스","TV|2009|인형의 집","FILM|2017|블레이드 러너 2049"]],["idea","personhood-and-care","인간과 기계를 나누는 경계보다 타인을 돌보고 자기 행동을 판단하는 능력이 더 중요할까요?",["BOOK|2021|클라라와 태양","MANGA|2003|플루토","MANGA|1988|기생수","BOOK|2010|Tokyo cyberpunk"]],["idea","team-and-ambition","승리를 원하는 개인의 목표와 팀이 함께 잘해야 하는 목표가 부딪히면 무엇이 우선일까요?",["ANIME|2023|블루 자이언트","MANGA|2013|블루 자이언트","MANGA|2012|하이큐!!","FILM|2016|치하야후루 상편","FILM|2018|치하야후루 무스비"]],["idea","freedom-and-security","공동체를 지키기 위해 개인의 행동을 제한할 권한에는 어떤 한계가 있을까요?",["TV|2024|페스트","MANGA|2024|파리대왕: 그래픽 노블"]],["idea","vocation-and-family-cost","일을 통해 새 길을 열려는 사람의 꿈은 함께 사는 가족에게 어떤 부담이 될까요?",["FILM|2020|미나리","FILM|2017|코코","TV|2017|작은 아씨들","FILM|2007|라따뚜이"]],["idea","vengeance-and-release","해를 입힌 상대에게 되갚는 일과 더 이상 해치지 않는 삶을 고르는 일 사이의 선택입니다.",["MANGA|2005|빈란드 사가","TV|2025|보물섬","FILM|2015|기생수 파트2"]],["visual","domestic-still-life","소품을 지운 얼굴 클로즈업 대신, 그릇·가구·생활 도구를 인물 주변에 놓아 그 사람이 사는 방을 읽게 합니다.",["ANIME|1988|이웃집 토토로","ANIME|1995|귀를 기울이면"]],["visual","abstract-state-made-visible","추상적인 상태의 변화를 공간이나 사물의 색과 형태 변화로 읽게 합니다.",["FILM|2020|소울","ANIME|2009|썸머 워즈","FILM|2024|인사이드 아웃 2"]],["visual","pose-against-background","어두운 배경 가운데에 특정 색의 옷이나 소품을 둬 인물이 어디에 있는지 먼저 보이게 합니다.",["ANIME|1997|모노노케 히메","ANIME|2004|하울의 움직이는 성"]],["visual","hand-motion-at-speed","손이 빠르게 움직이는 동작을 세분해 눈으로 따라갈 수 있게 합니다. 편집과 고속촬영이라는 수단은 달라요.",["FILM|2014|위플래쉬","FILM|2016|치하야후루 상편"]]]);
independentGroups.push(...[["visual","color-vs-aspect-for-period","이야기하는 시간이 바뀔 때 화면 자체의 규칙을 바꿉니다. 한 편은 색과 흑백, 다른 편은 화면비로 구분해요.",["FILM|2000|메멘토","FILM|2014|그랜드 부다페스트 호텔"]],["visual","position-hides-an-identity","무엇을 분명히 보여 줄지 정하는 대신 광원의 위치로 인물이나 형체를 부분적으로 가립니다.",["FILM|1982|블레이드 러너","FILM|2021|드라이브 마이 카","FILM|2016|컨택트"]],["visual","existing-light-for-places","현지의 빛을 지우지 않고 화면에 담습니다. 밤거리의 인공조명과 바깥 날씨에 따라 변하는 햇빛은 서로 다른 사례입니다.",["FILM|2003|로스트 인 트랜슬레이션","FILM|2011|트리 오브 라이프"]],["visual","lighting-reshapes-a-stage","배우 뒤 공간을 빈 배경으로 두지 않고, 조명의 빛줄기나 반사 패턴으로 공간의 성격을 만듭니다.",["FILM|1982|블레이드 러너","FILM|2017|블레이드 러너 2049"]],["visual","construction-for-moving-camera","장면 속 움직임을 만들기 위해 배우가 있는 물리적 공간과 그 안을 통과하는 카메라 경로를 함께 설계합니다.",["FILM|2010|인셉션","FILM|2006|칠드런 오브 맨"]],["visual","physical-light-imagined-world","이미 있는 공간도 광원의 색을 바꾸거나 필터로 물들여 일상과 다른 세계처럼 보이게 합니다.",["FILM|1997|가타카","FILM|2006|판의 미로"]],["visual","stretching-the-instant","육안에는 한순간인 움직임을 늘여 볼 수 있게 합니다. 고속 촬영과 배열 카메라는 같은 기술이 아닙니다.",["FILM|2011|멜랑콜리아","FILM|1999|매트릭스"]]]);
// Narrow, editorially inspected relationships over independently described
// edition facets. An overlapping genre, mood word or polished review alone is
// not an admissible match. Each resulting claim still carries both source URLs.
const reviewedAxes=[
 ['mood','shame-after-harm','남에게 끼친 상처를 현재에 되돌릴 수 없다는 미안함이 남습니다.','shame-and-grief,guilt-and-grief,grief-and-guilt,anger-and-regret'],
 ['mood','revisiting-a-loss','사람을 잃은 뒤 돌아볼 때, 함께 있는 동안 몰랐던 감정이 뒤늦게 찾아옵니다.','belated-grief,belated-regret,retrospective-grief,grief-and-guilt'],
 ['mood','protection-under-threat','다른 사람을 지켜야 한다는 애정이 위협 앞에서 불안과 절박함으로 바뀝니다.','protective-anxiety,protective-urgency,dread-and-responsibility'],
 ['mood','care-and-separation','돌보는 대상에게 세상을 열어 주고 싶은 따뜻함에는 결국 보내야 한다는 마음도 섞입니다.','protective-tenderness,protective-tenderness'],
 ['mood','under-performance-pressure','경기나 연주에서 더 잘해야 한다는 기대가 기쁨보다 먼저 압박감으로 다가옵니다.','competitive-anxiety,performance-anxiety,ambitious-pressure'],
 ['mood','energy-of-the-team','동료와 함께 기술을 시험하는 순간, 혼자서는 느끼기 어려운 경기의 활기가 생깁니다.','competitive-excitement,competitive-exhilaration'],
 ['mood','looking-back-remorse','지나간 결정을 다시 보는 지금의 시선에는 그때와 달리 스스로를 의심하는 후회가 남습니다.','retrospective-regret,silent-guilt,remorse,regret-and-renewal'],
 ['mood','outside-the-body','내 몸이면서도 마음대로 할 수 없는 몸을 낯설게 느낍니다.','bodily-uncanny,bodily-uncanny'],
 ['story','back-to-an-absent-person','현재 만난 단서나 상대가 떠나간 사람의 기억을 다시 열고, 인물이 과거와 관계 맺는 방식을 바꿉니다.','grief-and-substitution,memory-reconciliation,second-chance-love,memory-encounter,memory-after-loss'],
 ['story','follow-a-clue-back','수수께끼를 푸는 실마리가 과거의 자신이나 가까운 사람의 삶에 닿으며 조사의 방향이 달라집니다.','past-clue-investigation,investigation-self-recognition,investigator-becomes-target'],
 ['story','finding-people-to-care-for','돌봐야 할 낯선 사람을 만나는 사건이 원래 계획을 다른 방향으로 돌려놓습니다.','care-quest,unexpected-care,protect-vulnerable'],
 ['story','on-different-sides-of-the-law','조사하거나 일하던 사람이 사건 안에 들어가 자신도 사태를 설명해야 하는 처지로 바뀝니다.','investigation-self-recognition,investigator-becomes-target'],
 ['story','return-to-an-abandoned-dream','포기한 줄 알았던 가능성이 한 사람과의 만남 때문에 다시 구체적인 계획이 됩니다.','second-chance,creative-renewal,interrupted-ambition'],
 ['idea','protection-and-self-determination','보호해야 할 책임과 보호받는 사람이 자기 삶을 결정할 권리가 어긋날 때 어느 쪽을 따라야 할까요?','care-and-agency,care-vs-freedom,autonomy-vs-protection'],
 ['idea','public-security-and-autonomy','여럿의 안전을 보장한다는 약속으로 한 사람의 행동을 어디까지 제한할 수 있을까요?','control-and-risk,공공 안전과 자유,safety-and-autonomy,order-vs-freedom'],
 ['idea','proof-against-intuition','사람이나 사건에 대해 확신할 때, 판단과 증거가 다르면 무엇을 먼저 바꿔야 할까요?','judgment-and-evidence,certainty-vs-evidence'],
 ['idea','machine-as-person','기계의 몸이나 인공적으로 만든 존재를 한 사람으로 인정할 기준은 어디에 있을까요?','personhood-machine,personhood-and-care,technology-and-personhood,simulated-personhood'],
 ['idea','keeping-love-without-loss-of-self','사랑을 지키려면 자기 결정을 양보해야 할까요, 아니면 자기 삶을 스스로 정할 수 있어야 할까요?','love-and-autonomy,love-vs-autonomy,자립과 사랑,autonomy-vs-marriage'],
 ['idea','individual-and-ensemble','개인이 원하는 성취와 함께하는 사람들의 목표가 어긋나면 누구의 성장을 먼저 볼까요?','ambition-vs-team,individual-vs-team,excellence-vs-mutual-care,friendship-vs-competition'],
 ['idea','supposed-orders','조직이나 윗사람이 정한 일과 스스로 옳다고 판단한 행동이 다르면 누구에게 책임을 져야 할까요?','duty-and-judgment,직업과 신념,원칙과 조직,orders-versus-agency'],
 ['visual','actor-to-digital-character','배우의 실제 동작을 받아 인간이 아닌 존재의 움직임으로 옮긴 방식입니다.','performance-capture,performance-capture-morph'],
 ['visual','set-stairs-choreography','계단의 기울기나 높이를 통해 인물이 어디로 갈 수 있는지 공간 자체가 먼저 말하도록 합니다.','geometric-location,vertical-set-design,steep-set,narrow-passage'],
 ['visual','sustained-moving-camera','컷을 잘게 나누지 않고 카메라가 인물 주변을 움직이는 동안 한 공간의 긴장을 이어 갑니다.','continuous-car-movement,virtual-light-long-take'],
 ['visual','selective-colour','절제된 색과 채도가 있는 화면을 나란히 놓아 같은 세계의 모습이 달라 보이게 합니다.','sepia-green-contrast,monochrome-color-edit'],
 ['visual','size-on-screen','큰 사물과 작은 인물을 같은 프레임에 배치해 둘 사이의 힘과 공간 규모를 보여 줍니다.','environmental-scale,environmental-scale'],
 ['visual','highspeed-hands','눈으로 좇기 힘든 손동작을 고속촬영해 손과 경기 공간의 관계를 보이게 합니다.','high-speed-capture,high-speed-and-cg'],
 ['visual','visible-interior-life','화면 속 가구·그릇·생활 도구의 구체적인 위치로 공간에 사는 인물을 표현합니다.','domestic-detail,domestic-still-life'],
 ['visual','emotion-as-world','보이지 않는 감정과 기억을 건축 공간과 그 공간 안의 구체물이 작동하는 모습으로 바꿉니다.','mind-made-architecture,mind-made-architecture'],
];
reviewedAxes.push(...[["story","new-world-rule-adaptation","익숙한 생활공간을 벗어나면 낯선 세계의 규칙을 알아내는 일이 생존의 조건이 됩니다.","otherworld-survival"],["story","a-mentor-makes-the-game","한 사람과의 만남이 낯설던 전문 기술을 실제로 배우기 시작하는 계기가 됩니다.","mentor-discovery"],["story","working-as-care-ends","자라나는 존재를 돌보는 이야기가 언젠가 스스로 길을 택하도록 보내는 데로 이어집니다.","care-and-release"],["story","body-and-social-demands","자기 몸에 관한 결정을 자신이 하려는 순간 다른 이들의 요구나 강제가 갈등을 만듭니다.","bodily-autonomy"],["story","retrospect-changes-first-reading","이미 지나간 시간을 다시 이야기하며, 화자가 과거에 알지 못했던 것을 독자가 뒤늦게 읽게 합니다.","recalled-past"],["story","questions-about-own-identity","다른 이의 정체를 더듬는 조사가 자기 자신을 어떻게 아는가라는 사건으로 되돌아옵니다.","investigation-self-recognition,identity-investigation"],["story","wrong-help-brings-new-conflict","돕고 싶어서 나선 행동이 상대의 사정을 잘못 짚으면서 오히려 새로운 갈등을 낳습니다.","misguided-help"],["story","guide-on-treasure-route","보물을 찾아 나선 여정에서 함께 가는 상대를 어디까지 믿을 수 있는지가 새 위험이 됩니다.","guide-betrays-companion"],["story","skilled-performance-in-training","능력의 유무만 보여 주지 않고, 부족한 기량을 배우고 시험하는 과정을 사건으로 삼습니다.","skill-growth"],["story","community-and-ecology","삶의 터전을 두고 충돌하는 집단들의 틈에서 주인공이 어느 쪽으로 움직일지 선택해야 합니다.","ecological-conflict"],["mood","home-with-a-hidden-threat","위협이 먼 곳이 아니라 집 안이나 가까운 관계에서 시작되어 익숙한 공간이 불안해집니다.","domestic-dread"],["mood","regret-that-prompts-renewal","예전 행위를 뒤늦게 의식하는 후회가 앞으로 다른 선택을 할 수 있을지에 대한 기대로 변합니다.","regret-and-renewal"],["mood","uneasy-about-a-conscience","옳다고 배운 일과 하고 싶은 일이 충돌해, 무엇을 선택해도 마음이 편하지 않습니다.","moral-anxiety"],["mood","affection-in-the-household","함께 사는 사람들의 작은 일상에서, 극적인 고백과 다른 온기가 생깁니다.","domestic-tenderness"],["mood","private-longing-unsaid","마음이 움직여도 그것을 쉽게 털어놓을 수 없는 관계에서 그리움이 자랍니다.","unspoken-longing"],["mood","looking-for-approval","잘하고 싶은 마음이 타인의 인정을 잃을지도 모른다는 긴장으로 바뀝니다.","approval-anxiety"],["mood","dwelling-with-unsettled-grief","잃어버린 관계가 끝난 뒤에도 일상이 달라진 채 남아, 슬픔이 쉽게 정리되지 않습니다.","unresolved-grief,belated-grief,grief-and-guilt"],["mood","being-made-a-stranger","사람들 사이에 있어도 자신이 그들과 같은 방식으로 살지 못한다는 소외의 감각입니다.","social-isolation,existential-alienation"],["idea","agency-over-the-body","자기 몸을 어떻게 쓸지를 본인이 정할 수 없다면, 그 삶을 누구의 것이라고 할 수 있을까요?","bodily-autonomy,autonomy-vs-control"],["idea","self-under-expectations","남들이 기대하는 모습과 자신의 판단이 다를 때, 어디까지 그 기대에 따라야 할까요?","conformity-and-autonomy"],["idea","ordinary-details-in-uncertain-times","특별한 업적이 없어도 반복되는 일상의 구체적 움직임 안에서 삶의 가치를 찾을 수 있을까요?","ordinary-value"],["idea","who-bears-creative-responsibility","어떤 존재나 기술을 만들어 낼 수 있다는 사실이 그 결과를 책임지는 일까지 보장할까요?","creation-responsibility"],["idea","who-owns-a-memory","지나간 상처를 잊는 것과 그 일을 간직한 채 살아가는 것은 어떻게 다른 회복일까요?","memory-and-recovery,memory-vs-renewal"],["idea","competing-alone-and-together","개인의 실력을 키우는 일과 함께하는 사람들의 목표가 어긋날 때 무엇을 선택할까요?","individual-collective,ambition-vs-team,individual-vs-team"],["idea","mortality-changes-present","삶이 유한하다는 사실을 받아들이면 지금 가치 있다고 여기는 일이 어떻게 달라질까요?","mortality-values"],["idea","care-is-not-control","소중한 존재를 계속 곁에 두는 것과 그 존재가 스스로 고를 자유를 주는 것 중 무엇이 돌봄일까요?","care-vs-freedom"],["visual","re-ordering-the-world","이미 만들어진 에피소드나 영상 조각을 다시 골라 이어 붙여 시간과 관람 리듬을 재구성합니다.","recut"],["visual","light-and-colour-for-emotion","빛이나 색의 변화가 인물의 반응과 겹쳐 감정의 변화를 알아차리게 합니다.","light-as-emotional-cue"],["visual","two-timelines-through-editing","서로 다른 시간대의 장면을 따로 끝내지 않고 번갈아 배치해 두 시기의 관계를 보게 합니다.","시간과 교차 서사,편집과 시간"]]);
for(const [mode,axis,note,entries] of reviewedAxes){
 const known=new Set(entries.split(',')),f=mode==='visual'?'form':mode;
 const keys=[...INDEPENDENT_V130].filter(([k,row])=>row[f]&&known.has(row[f].axis)&&(mode!=='visual'||!k.startsWith('BOOK|'))).map(([k])=>k);
 if(keys.length>1)independentGroups.push([mode,axis,note,keys]);
}
const independentPairGroups=new Map();
for(const [mode,axis,note,keys] of independentGroups)for(const k of keys){
 if(!independentPairGroups.has(k))independentPairGroups.set(k,new Map());
 const sheet=independentPairGroups.get(k);
 if(!sheet.has(mode))sheet.set(mode,[]);
 sheet.get(mode).push({axis,note,keys:new Set(keys)});
}
function independentFacetProof(a,b,mode){
 const ak=editionKey(a),bk=editionKey(b);
 if(ak===bk)return null;
 const l=INDEPENDENT_V130.get(ak),r=INDEPENDENT_V130.get(bk);if(!l||!r)return null;
 // Where the catalog has ambiguous editions the compile step quarantines the
 // short key entirely. Old/v128 candidate identifiers must not cross a remake.
 const groups=independentPairGroups.get(ak);if(!groups)return null;
 const direct=t=>{
  const g=groups.get(t)?.find(v=>v.keys.has(bk));
  const facet=t==='visual'?'form':t;
  const x=l[facet],y=r[facet];
  return !g||!x||!y?null:{mode:t,axis:g.axis,note:g.note,x,y};
 };
 let hit=direct(mode),secondary=null;
 if(!hit&&(mode==='discovery'||mode==='deep')){
   const candidates=['story','idea','mood','visual'].map(direct).filter(Boolean);
   if(mode==='deep'){
     if((a.media_type||a.mediaType)===(b.media_type||b.mediaType))return null;
     // Both a shared causal structure and a second independently grounded
     // question/affect are needed; shared sadness alone is not a deep link.
     hit=candidates.find(v=>v.mode==='story');secondary=candidates.find(v=>v.mode==='idea'||v.mode==='mood');
     if(!hit||!secondary)return null;
   }else hit=candidates[0];
 }
 if(!hit)return null;
 const {x,y,note,axis}=hit;
 const refs=[{edition:ak,source:x.url,label:x.label,kind:x.kind},{edition:bk,source:y.url,label:y.label,kind:y.kind}];
 if(secondary){for(const [edition,z] of [[ak,secondary.x],[bk,secondary.y]])if(!refs.some(v=>v.edition===edition&&v.source===z.url&&v.kind===z.kind))refs.push({edition,source:z.url,label:z.label,kind:z.kind});}
 const extra=secondary?' '+secondary.note:'';
 return {axis,score:mode==='discovery'?.86:mode==='deep'?.97:.965,tier:'sourced-facets',details:[x.text,y.text],citations:refs,
   evidence:note+' 〈'+a.title+'〉: '+x.text+' 〈'+b.title+'〉: '+y.text+extra};
}
