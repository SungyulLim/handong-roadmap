// 교양 과목명과 졸업심사 세부 영역. 졸업심사기준표(2026년 2월)와 GLS 교양 교육과정(2026-2학기)의
// 130학점 체제 표에서 옮겼다. 과목은 data.js처럼 |로 구분하고, 표에 없는 과목은 추측해서 넣지 않는다.
const CURRICULUM = {
  // HISNet 교무팀 87265, 2026-2 수강편람. 시간표 전용이며 개설 여부·졸업 판정과 분리한다.
  // before: 선이수, together: 기이수 또는 병수, prefer: 권장. |는 모두, /는 하나 이상.
  handbook: {
    term:"2026-2",
    aliases:{
      "C 프로그래밍":["C프로그래밍(전산전자)","C Programming","C-Programming (CSEE)"],
      "데이타구조":["Data Structures","Data Structure"], "운영체제":["Operating Systems","Operating System"],
      "자바프로그래밍언어":["Java Programming","Introduction to JAVA Programming"],
      "이산수학":["Discrete Mathematics"], "논리설계":["Logic Design"],
      "회로이론":["Circuit Theory"], "신호 및 시스템":["Signal and System","Signals and Systems"],
      "컴퓨터구조":["Computer Architecture and Organization"], "공학설계입문":["Introduction to Engineering Design"],
      "Calculus 2":["Calculus II"], "물리학 2":["Physics 2"],
      "AI개론":["AI프로젝트입문"], "프로그래밍 I":["프로그래밍 1","Programming I"],
      "프로그래밍 II":["프로그래밍 2","Programming II"],
      "캡스톤디자인1":["캡스톤디자인 I","Capstone Design 1","공학프로젝트기획"],
      "캡스톤디자인2":["캡스톤디자인 II","Capstone Design 2"],
      "언어학개론":["Introduction to Linguistics","언어학개론(Introduction to Linguistics)"],
      "영문법":["영문법(Studies in English Grammar)"],
      "Understanding Literature: Reading, Reacting, Writing":["Understanding Literature: Reading, Reacting, Writing(UL)"],
      "경영학입문":["Introduction to Management"], "경제학입문":["Introduction to Economics"],
      "데이타베이스":["Database System","Database Systems"], "소프트웨어공학":["Software Engineering"],
      "알고리듬분석":["Algorithms Analysis"], "프로그래밍언어론":["Programming Language Theory"],
      "색채학 및 산업색채":["색채학 및 산업색채학"],
      "법학입문":["법학입문(한국법 전공기초선수과목)"],"Survey of American Law":["Survey of American Law (UIL 전공기초선수과목)"],
      "헌법":["헌법1"], "형법":["형법1"], "심리학개론":["Introduction to Psychology"],
      "상담실습1":["상담실습1(LAB)"], "그래픽 디자인":["Graphic Design"], "디자인 프리젠테이션 1":["Design Presentation 1","Presentation Technique1"]
    },
    before:{
      // AI컴퓨터전자공학부 3~6, 9쪽. 캡스톤 1은 전공·학번별로 처리한다.
      ECE20010:"C 프로그래밍", ECE20016:"C 프로그래밍", ECE20025:"C 프로그래밍",
      ECE20009:"자바프로그래밍언어", ECE20021:"논리설계", ECE20022:"데이타구조",
      ECE20006:"Calculus 2", ECE20061:"Calculus 2", ECE20063:"논리설계", ECE20064:"Calculus 2",
      ECE30002:"자바프로그래밍언어", ECE30011:"데이타구조", ECE30012:"자바프로그래밍언어",
      ECE30018:"데이타구조", ECE30021:"C 프로그래밍", ECE30030:"이산수학",
      ECE30051:"회로이론", ECE30052:"전자회로 1", ECE30054:"기초회로 및 논리실습",
      ECE30063:"물리학 2/전자기학", ECE30070:"C 프로그래밍|논리설계",
      ECE30083:"신호 및 시스템", ECE30086:"C 프로그래밍", ECE30087:"Calculus 2",
      ECE40010:"자바프로그래밍언어", ECE40012:"프로그래밍언어론|데이타구조",
      ECE40042:"데이타구조", ECE40079:"캡스톤디자인1", ECE40081:"통신이론", ECE40082:"신호 및 시스템",
      // 국제어문학부 9쪽, 경영경제학부 2, 8~9쪽
      ISE20039:"언어학개론", ISE30097:"언어학개론",
      MEC20001:"경제학입문|경제수학/Calculus 2", MEC20002:"경제학입문",
      MEC20057:"경영학입문", MEC20058:"회계원리", MEC20059:"경영학입문",
      MEC30006:"경영경제통계/통계학", MEC30012:"미시경제학", MEC30016:"미시경제학", MEC30018:"미시경제학",
      MEC30066:"회계원리", MEC30074:"경영학입문", MEC30075:"재무관리론|경영경제통계/통계학",
      MEC30078:"경영학입문", MEC30079:"마케팅관리론", MEC30081:"회계원리",
      MEC30083:"경영학입문|경영경제통계/통계학",
      // 공간환경시스템공학부 4~5쪽, 창의융합교육원 9, 23~24쪽
      CUE30007:"건축설계1", CUE40003:"건축설계2", CUE40009:"건축설계3|단지계획 및 설계",
      CUE40064:"건축설계4", CUE30060:"지리정보시스템", CUE40006:"제도 및 CAD 실습",
      CCE22001:"교육학개론", CCE22002:"교육학개론", CCE32002:"교육학개론", CCE32003:"교육학개론",
      CCE40007:"한국어학개론|한국어문법교육론",
      // 콘텐츠융합디자인학부 11~13쪽
      IID20063:"Typography Design 1", IID20062:"제품디자인기초1", IID20066:"디자인 프리젠테이션 1",
      IID30087:"Design Thinking", IID30082:"그래픽 디자인", IID30084:"Digital Motion Graphic Design 1",
      IID30011:"Computer Graphic Design 1", IID30088:"Editorial Design", IID30076:"Editorial Design",
      IID30024:"스마트 인터페이스 디자인", IID30071:"제품디자인기초2", IID30078:"Design Thinking",
      IID30079:"디자인 리서치 & 기획1", IID30091:"Design Studio 1", IID50019:"Human Centered Design"
    },
    together:{ECE20065:"논리설계|회로이론", ECE30054:"전자회로 1", ECE40044:"컴퓨터네트워크"},
    // 커뮤니케이션학부 3쪽 및 국제어문학부 9~10쪽의 권장 조건은 차단하지 않는다.
    prefer:{
      CCC30057:"대중문화론|인간커뮤니케이션", CCC40044:"커뮤니케이션 이론|Writing for Mass Media|저널리즘의 이해",
      CCC40084:"커뮤니케이션 이론|대중문화론", CCC20079:"영상스토리텔링",
      CCC30097:"영상스토리텔링|영상제작실습", CCC30076:"영상스토리텔링|영상제작실습",
      CCC40075:"영상제작실습|다큐멘터리입문", CCC40073:"영상스토리텔링|영상제작실습",
      ISE20042:"Understanding Literature: Reading, Reacting, Writing",
      ISE30093:"Understanding Literature: Reading, Reacting, Writing|Culture and Literature in the Global Context",
      ISE30095:"언어학개론|Understanding Literature: Reading, Reacting, Writing|Culture and Literature in the Global Context",
      ISE30096:"Culture and Literature in the Global Context", GEK10082:"Calculus 2"
    },
    // 타 학부와 연계하는 유형 C·D의 2학년 필수. D 공통 선택은 별도 확인(디자인 7~8쪽).
    designCore:{
      시각디자인:{IID20006:"시각디자인기초",IID20013:"Typography Design 1",IID20063:"Editorial Design",IID20018:"Design Thinking"},
      제품디자인:{IID20061:"제품디자인기초1",IID20065:"디자인 프리젠테이션 1",IID20062:"제품디자인기초2"}
    }
  },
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
