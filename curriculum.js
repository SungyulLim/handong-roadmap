// 교양 과목명과 졸업심사 세부 영역. 졸업심사기준표(2026년 2월)와 GLS 교양 교육과정(2026-2학기)의
// 130학점 체제 표에서 옮겼다. 과목은 data.js처럼 |로 구분하고, 표에 없는 과목은 추측해서 넣지 않는다.
const CURRICULUM = {
  areas: {
    chapel: {name:"신앙1 · 채플", list:""}, // 번호로 판별한다.
    faith1: {name:"기독교 신앙의 기초1", list:"성경의 이해|성경과 삶|성경과 영적 성장|Christian Foundation 1|Bible and Life|Understanding the Bible"},
    faith2: {name:"기독교 신앙의 기초2", list:"기독교의 이해|기독교와 비교종교|기독교와 포스트모더니즘|Christian Foundation 2|Understanding Christianity"},
    world1: {name:"세계관1", list:"창조와 진화|기독교세계관|그리스도인과 선교|Creation and Evolution|Towards a Christian Worldview|Mission Perspective"},
    world2: {name:"세계관2", list:"기독교와 현대사상|교회사의 이해|현대사회와 선교|기독교윤리학|기독교 윤리|기독교 변증학|전공과 신앙|신앙특론|신앙과 학문의 통합|기원과학 논쟁 탐구|성서해석학|학문과신앙|학문과신앙1|학문과신앙2|기독교사상사"},
    character: {name:"인성", list:"한동인성교육"}, // 공동체리더십훈련과 사회봉사는 번호로 판별한다.
    leadership: {name:"리더십 및 문제해결", list:"리더십의 이해|Developing Leadership for a Global World|인간관계와 자기성장|비전과 진로탐색|비전과 취업역량개발|생애진로설계|직업과 소명|직업과 진로탐색|세계문화의 이해|세계문화의 이해2|한국수어|수화1|수화2|점자|창의학습|창의학습2|대학생을 위한 실용금융|전략적 학습과 리더십|Leadership in small group|Understanding of Leadership|Public Speaking|실용작문|상담과심리|이공계 리더십|창의적 문제해결 리더십|Marriage and Enrichment|Global Engagement Project|외국인을 위한 글로벌 문화체험|적십자 리더십 훈련|세계시민교육 : 이슈와 사례"},
    human: {name:"기초학문 · 인문학", list:"철학개론|Introduction to Philosophy|현대과학과 기술의 철학|한국문학의 이해|한국의 전통문화|외국인을 위한 한국학개론|한국근현대사|한국사(근현대사)|Korean History|동양의 역사와 문화|서양의 역사와 문화|Western History|세계사와 근현대 사상의 이해|한국기독교의 역사와 문화|한국어학개론|한국어어문규범|한국언어문화론|비교문학의이해|한문과전통문화|이공계를 위한 언어추론|언어추론|동서문화교류사|역사와 인간|성경과 고전의 중급한문|외국인을 위한 한국 언어와 문화|동양사|서양사|세계 속의 북한 역사|독서 토론과 글쓰기|Academic Writing|한국학개론"},
    social: {name:"기초학문 · 사회과학", list:"사회학개론|Introduction to Sociology|교육학개론|시민생활과 법|한국사회의 구조와 문화의 이해|글로벌리제이션과 한국의 대중문화|디지털 미디어와 사회변동|인류학개론|Anthropology|문화인류학|Law and Civil Society|Cross-Cultural Global Perspectives|영화 속의 법과 사회"},
    science: {name:"기초학문 · 자연과학", list:"Calculus 1|Calculus 2|Calculus 3|Calculus|Calculus E|Elementary Calculus|Elementary Calculus B|Mathematics1|수학1|수학2|Visual Mathematics|미분방정식과 응용|통계학|Statistics|통계적 방법론|공학수학|선형대수학|이산수학|수학과 문명|수리적 사고와 계산|물리학 개론|물리학입문|물리학 1|물리학 2|Physics1|Physics2|물리학 실험 1|물리학 실험 2|Physics for Global Leaders|일반생물학|일반화학|General Chemistry|일반화학실험|생활 속의 생명과학|생명공학의 이해|과학사의 이해|자연과학의 이해|지구와 지도|환경과 인간"},
    explore: {name:"전공탐색", list:"전공탐색세미나"},
    arts: {name:"예체능 · 예술", list:"음악의 이해|미술의 이해|영상의 이해|디자인의 이해|기초조형의 이해|교회음악 연습|시각예술의 이해|영상미학|조형사|컴퓨터그래픽 기초"},
    sports: {name:"예체능 · 스포츠", list:"생활체육 1|생활체육 2|현대생활과 스포츠"},
    special: {name:"특론 및 개별연구", list:"교양특론|교양특론 1|교양특론 2|교양특론 3|교양개별연구 1|교양개별연구 2"},
    basics: {name:"전공기초", list:"심리학개론|사회복지학개론|사회복지개론|언어학개론|국제관계학입문|정치학개론|미디어와 사회|영화의 이해|경제학 입문|Introduction to Economics|경영학 입문|Introduction to Management|법학입문|Survey of American Law|에너지공학입문|기전공학설계입문|공간학입문|공학설계입문|AI 컴퓨터및전자공학입문|컴퓨터 및 전자공학개론|컴퓨터공학개론|드로잉기초 1|드로잉기초 2|글로벌 기업가정신입문|AI 융합입문|AI 데이터사이언스 입문|모두를 위한 인공지능의 활용|공작"},
    english1: {name:"영어1", list:"English Foundation|English Networks|English Communication|English Interactions|English Reading & Discussion|English Reading and Discussion|English Grammar & Composition|English Grammar and Composition|English Reading and Composition|EF|EC|ERC|ERD|EGC"}, // EAP는 앞 글자로 판별한다.
    communication: {name:"소통", list:"인문사회계 글쓰기|이공계 글쓰기|대학글쓰기 기초|Discussion and Presentation|토론과 발표|논리와 비판적 사고|한문|중국어 1|중국어 2|중국어 3|중국어 4|한국어 5|한국어 6|응용 비판적 사고"},
    convergence: {name:"융복합", list:"교양독서|고전강독|1학년 세미나|문학, 영화, 그리고 역사|과학기술과 인간정신|질병과 건강|식품과 건강|코너스톤 창의과제|비전과 창의융합|생명과학과 윤리|공학윤리|인공지능 윤리|빅데이터윤리|현대사회와 여성|여성관점 공학입문|여성공학 리더십입문|AI 이노베이션|중국 문화와 언어|통일한국개론|기독교 고전강독 1|기독교 고전강독 2|창의적 결정적 사고|시스템과 사회"},
    // AI 과목 3개는 졸업심사기준표에 소프트웨어 활용으로 적혀 있으나 더 최신인 GLS 표와 2027-1 개설시간표를 따른다.
    programming: {name:"ICT융합기초 · 프로그래밍", list:"프론트엔드입문|ICT 응용 입문|소프트웨어 입문|자바스크립트|앱 프로그래밍|C 프로그래밍|C프로그래밍(전산전자)|C Programming|파이썬 프로그래밍|R을 이용한 빅데이터 분석|AI 데이터입문|생활 속의 AI|생성형 AI를 활용한 문제해결|생성형 AI를 활용한 문제해결 프로그래밍"},
    software: {name:"ICT융합기초 · 소프트웨어 활용", list:"오피스 활용|데이타통계처리|데이터베이스입문|데이터베이스활용|하이브리드웹 설계|프로그래밍입문|멀티미디어 활용|스프레드시트 고급활용|인터넷 활용|정보처리실습|정보처리개론|인터넷비즈니스"},
    english2: {name:"영어2", list:"English Pre-Course 1|English Pre-Course 2|Essentials of English Communication|영작문|중급영작문|고급영작문|고급영어회화"},
    foreign: {name:"제2외국어", list:"독일어 1|독일어 2|독일어 3|독일어 4|러시아어 1|러시아어 2|스페인어 1|스페인어 2|스페인어 3|스페인어 4|아랍어 1|아랍어 2|일본어 1|일본어 2|일본어 3|일본어 4|프랑스어 1|프랑스어 2|프랑스어 3|프랑스어 4|헬라어 1|헬라어 2|히브리어 1|히브리어 2"},
    korean: {name:"한국어 (해외학생)", list:"한국어 1|한국어 2|한국어 3|한국어 4|한국어 101|한국어 102|한국어 201|한국어 202|한국어 301|한국어 302"},
    // 공학인증 심화에서만 쓰는 영역. 아래 engineering 목록으로 판별한다.
    literacy: {name:"공학인증 · 전문교양", list:""},
    bsm: {name:"공학인증 · 수학·기초과학", list:""},
    ict: {name:"공학인증 · ICT융합기초", list:""},
    free: {name:"세부 영역 없음", list:""}
  },

  // 공학교육인증 단수심화(60학점)에서 따로 심사하는 과목군
  engineering: {
    literacy: "리더십의 이해|기독교 세계관|공학윤리|현대과학과 기술의 철학|철학개론|한국근현대사|한국사(근현대사)|사회학개론|경영학입문|경제학입문|Cross-cultural Global Perspectives|이공계글쓰기|심리학개론|창의적 문제해결 리더십",
    science: "물리학개론|물리학1|물리학2|물리학실험1|물리학실험2|일반생물학|일반화학|일반화학실험|Calculus 1|Calculus 2|Calculus 3|미분방정식과 응용|공학수학|이산수학|선형대수학|통계학|정수론|실해석학개론",
    ictComputer: "소프트웨어입문|파이썬 프로그래밍|R을 이용한 빅데이터 분석|AI데이터입문",
    ictElectronic: "파이썬 프로그래밍|R을 이용한 빅데이터 분석|C프로그래밍|C프로그래밍(전산전자)"
  },

  // 졸업심사기준표 16장의 전공필수. '/'는 어느 한 과목으로 충족되는 동일·대체 과목이다.
  required: {
    // 같은 자리에 표마다 실전프로젝트1과 오픈소스 스튜디오를 다르게 적어 둘 다 인정한다.
    computer: "데이타구조|운영체제|컴퓨터구조|공학설계입문|실전프로젝트1/오픈소스 스튜디오|AI프로젝트입문|캡스톤디자인1/공학프로젝트기획|캡스톤디자인2/캡스톤디자인",
    electronic: "공학설계입문|기초회로 및 논리실습|기초신호처리 실습|캡스톤디자인1/공학프로젝트기획|캡스톤디자인2/캡스톤디자인",
    business33: "비전과 진로설계1/비전과 진로설계Ⅰ",
    business45: "비전과 진로설계1/비전과 진로설계Ⅰ|캡스톤 디자인",
    economics45: "미시경제학|거시경제학|경제수학|경영경제통계|계량경제학"
  }
};
