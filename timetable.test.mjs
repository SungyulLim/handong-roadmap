import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=["data","curriculum","offerings","academic","planner","graduation","timetable"].map(n=>readFileSync(new URL(n+".js",import.meta.url),"utf8"));
const {Planner:P,Academic:A,Timetable:T}=new Function(source.join("\n")+";return {Planner,Academic,Timetable}")();
const cs="csee:컴퓨터공학";
const course=(name,area="general",credits=3,patch={})=>({name,area,term:1,credits,status:"done",grade:"A0",...patch});
const profile=(patch={})=>({admissionYear:2022,semesters:4,major:"csee",track:3,total:130,version:1,courses:[],
  ...patch,targets:{degree:{mode:"solo",second:""},...patch.targets}});
const picked=r=>r.items.map(i=>T.sections.get(i.id).course.name);
const basics=["데이타구조","자바프로그래밍언어","논리설계","컴퓨터구조"].map(n=>course(n,cs));

test("교시를 시각으로 바꾸고 연속 교시와 수요일 시각을 반영",()=>{
  assert.deepEqual(T.blocks("월1목1"),[{day:"월",start:540,end:615},{day:"목",start:540,end:615}]);
  assert.deepEqual(T.blocks("수2수3"),[{day:"수",start:600,end:765}]);
  assert.deepEqual(T.blocks("수4수5수6"),[{day:"수",start:810,end:1065}]);
  assert.deepEqual(T.blocks("금10월7월8"),[{day:"월",start:1080,end:1245},{day:"금",start:1350,end:1425}]);
  assert.deepEqual(T.blocks("화1화3").length,2);
  assert.deepEqual(T.blocks(""),[]);
});
test("공개 자료에는 교수·강의실이 없고 모든 분반을 읽음",()=>{
  assert(T.courses.every(c=>c.sections.length && Object.keys(c).join()==="code,name,en,credits,area,dept,sections"));
  assert(OFFERINGS_SHAPE());
  function OFFERINGS_SHAPE(){return /^const OFFERINGS/m.test(source[2]) && !/professor|room|교수명/.test(source[2])}
});
test("겹치는 시간과 같은 과목의 다른 분반을 거름",()=>{
  const items=[{id:"ECE20010-01"}]; // 데이타구조 월2목2
  assert.equal(T.clash(items,{id:"ECE20010-02"}).name,"데이타구조");
  assert.equal(T.clash(items,{name:"약속",days:"월",start:700,end:760}).name,"데이타구조");
  assert.equal(T.clash(items,{name:"약속",days:"월",start:705,end:760}),null);
  assert.equal(T.credits([...items,{name:"약속",days:"월",start:705,end:760}]),3);
  assert(T.resolve({id:"ZZZ99999-01"}).missing);
});
test("저장 형식을 확인하고 배열 안의 배열을 만들지 않음",()=>{
  const ok={tables:[{name:"시간표 1",term:"2027-1",items:[{id:"ECE20010-01",memo:"메모"},{name:"근로",days:"월수",start:540,end:600}]}],active:0};
  assert.doesNotThrow(()=>A.validate(profile({targets:{timetable:ok}})));
  for(const bad of [null,{tables:[],active:0},{...ok,active:1},{...ok,extra:1},
    ...[{id:"<b>"},{name:"",days:"월",start:0,end:60},{name:"a",days:"월월",start:0,end:60},{name:"a",days:"월",start:60,end:60},{id:"ECE20010-01",memo:""},null]
      .map(i=>({tables:[{name:"a",term:"2027-1",items:[i]}],active:0}))])
    assert.throws(()=>A.validate(profile({targets:{timetable:bad}})),undefined,JSON.stringify(bad));
});
test("이수한 과목은 언어가 달라도 빼고 현재 학년까지의 전공만 추천",()=>{
  const names=picked(T.recommend(profile({courses:[...basics,course("Operating Systems",cs)]})));
  for(const n of ["데이타구조","운영체제","Operating Systems","캡스톤디자인2","딥러닝 개론"]) assert(!names.includes(n),n);
  assert(names.includes("알고리듬분석") && names.includes("데이타베이스"));
  const first=picked(T.recommend(profile({semesters:0})));
  assert(first.includes("AI컴퓨터및전자공학입문") && !first.includes("운영체제"));
});
test("번호가 이어지는 과목은 다음 번호 하나만 추천",()=>{
  const done=[1,2].flatMap(n=>[course("채플(한국어) "+n,"general",0,{grade:"P"}),course("공동체리더십훈련"+n,"general",0.5,{grade:"P"})]);
  const r=T.recommend(profile({semesters:2,courses:done})), names=picked(r);
  assert.deepEqual(names.filter(n=>/채플|공동체/.test(n)).sort(),["공동체리더십훈련3","채플(한국어) 3"].sort());
  assert.match(r.reasons.get("GEK20008"),/인성/);
  assert(!picked(T.recommend(profile({semesters:6,courses:basics}))).includes("캡스톤디자인2"));
});
test("담아 둔 일정은 그대로 두고 빈 시간과 목표 학점 안에서 채움",()=>{
  const items=[{id:"ECE30021-01"},{name:"근로",days:"화금",start:540,end:1080}];
  const r=T.recommend(profile({courses:basics}),items,12);
  const all=[...items,...r.items].map(T.resolve);
  all.forEach((a,i)=>all.slice(i+1).forEach(b=>assert(!T.overlap(a.blocks,b.blocks),a.name+" "+b.name)));
  assert(r.items.length && r.load<=12 && !picked(r).includes("운영체제"));
});
test("다음 학기 계획과 재수강을 먼저 넣고 이후 학기 계획은 뺌",()=>{
  const r=T.recommend(profile({courses:[...basics,course("운영체제",cs,3,{grade:"F"}),
    course("음악의 이해","general",3,{status:"planned",grade:"",term:9}),course("알고리듬분석",cs,3,{status:"planned",grade:"",term:13})]}));
  const names=picked(r);
  assert(names.includes("음악의 이해") && names.includes("운영체제") && !names.includes("알고리듬분석"));
  assert.match(r.reasons.get("ECE30021"),/^재수강/);
});
test("모든 트랙과 학기에서 겹침과 학점 초과가 없음",()=>{
  for(const t of P.programs) for(const semesters of [0,3,6]){
    const p=A.validate(profile({semesters,major:t.major,track:t.track,targets:{degree:{mode:P.choices(2022,t)[0].mode,second:""}}}));
    const r=T.recommend(p), all=r.items.map(T.resolve);
    assert(r.items.length && r.load<=18,t.code);
    all.forEach((a,i)=>all.slice(i+1).forEach(b=>assert(!T.overlap(a.blocks,b.blocks),t.code)));
  }
});
test("트랙 추천 과목을 먼저 담고 트랙마다 결과가 다름",()=>{
  const at=(code,patch={})=>{const [major,n]=code.split("-");return T.recommend(profile({major,track:n-1,targets:{degree:{mode:"standard",second:""}},...patch}),[],18)};
  const names=code=>new Set(P.find(code).years.flatMap(y=>y.rows).flatMap(r=>r[1].split("|")).map(n=>P.key(n.replace(/\*$/,""))));
  const cloud=at("csee-4",{courses:basics}), own=names("csee-4");
  const load=cloud.items.map(i=>T.sections.get(i.id).course).filter(c=>own.has(P.key(c.name))).reduce((n,c)=>n+c.credits,0);
  assert(load>=9,"트랙 과목 "+load+"학점");
  assert.match(cloud.reasons.get("ECE30021"),/^컴퓨터공학 트랙 추천 · 3학년 1학기 · 전공필수$/);
  assert.notDeepEqual(picked(at("csee-1")),picked(at("csee-3")));
});
test("복수전공은 두 트랙에서 함께 담음",()=>{
  const r=T.recommend(profile({courses:basics,targets:{degree:{mode:"standard",second:"biz-1"}}}));
  const reasons=r.items.map(i=>r.reasons.get(T.sections.get(i.id).course.code)).join();
  assert.match(reasons,/컴퓨터공학 트랙/);
  assert.match(reasons,/경영학 트랙/);
  assert.equal(r.progress.length,2);
});
test("트랙의 추천 교양을 다른 교양보다 먼저 담음",()=>{
  const r=T.recommend(profile({semesters:0,major:"mech",track:0,targets:{degree:{mode:"standard",second:""}}}));
  assert([...r.reasons.values()].some(x=>x.includes("트랙 추천 교양")));
});
test("7학기째여도 전공을 4학기 과정까지 들었으면 5학기 과목부터 담음",()=>{
  const r=T.recommend(profile({semesters:6,courses:basics})), names=picked(r);
  assert.deepEqual([r.index,r.progress[0].last,r.progress[0].goal],[7,4,5]);
  const fifth=["운영체제","알고리듬분석","데이타베이스","객체지향 설계패턴","AI개론"];
  assert(names.filter(n=>fifth.includes(n)).length>=3,names.join());
  assert([...r.reasons.values()].filter(x=>x.includes("트랙 추천 · ")).every(x=>x.includes("3학년 1학기")),[...r.reasons.values()].join());
  assert(!names.includes("빅데이터 분석") && !names.includes("캡스톤디자인2"));
  // 5학기 과목을 하나 더 들어도 남은 5학기 과목이 7학기 과목보다 먼저다.
  const more=T.recommend(profile({semesters:6,courses:[...basics,course("운영체제",cs)]}),[],12);
  const majors=picked(more).filter(n=>["알고리듬분석","데이타베이스","객체지향 설계패턴","AI개론"].includes(n));
  assert(majors.length>=2,picked(more).join());
});
test("강의평이 높은 분반을 고르고 진도 순서는 유지",()=>{
  const ratings={"ECE30021-01":1,"ECE30021-02":5};
  const table={tables:[{name:"a",term:"2027-1",items:[]}],active:0,ratings};
  const at=r=>T.recommend(A.validate(profile({semesters:6,courses:basics,targets:{timetable:{...table,ratings:r}}})));
  assert(at(ratings).items.some(i=>i.id==="ECE30021-02"));
  assert(at({"ECE30021-01":5,"ECE30021-02":1}).items.some(i=>i.id==="ECE30021-01"));
  assert(!picked(at({"AIE42002-01":5})).includes("빅데이터 분석"));
  for(const bad of [{"ECE30021-01":6},{"ECE30021-01":"5"},{x:3},[]])
    assert.throws(()=>A.validate(profile({targets:{timetable:{...table,ratings:bad}}})));
});
test("전공과 교양을 함께 담고 교양을 다 채웠으면 전공으로 채움",()=>{
  const split=r=>{
    const list=r.items.map(i=>T.sections.get(i.id).course).filter(c=>!c.name.startsWith("공동체"));
    const major=list.filter(c=>r.reasons.get(c.code).includes("트랙 추천 · ")).reduce((n,c)=>n+c.credits,0);
    return [major,list.reduce((n,c)=>n+c.credits,0)-major];
  };
  for(const semesters of [2,4,6]) for(const mode of ["solo","standard"]) for(const limit of [12,18]){
    const [major,general]=split(T.recommend(profile({semesters,courses:basics.slice(0,semesters+1),targets:{degree:{mode,second:mode==="solo"?"":"biz-1"}}}),[],limit));
    assert(major>=limit/3 && general>=limit/3,[semesters,mode,limit,major,general].join());
  }
  const all=T.recommend(profile({semesters:4,courses:[...basics,...["채플(한국어) 1","채플(한국어) 2","채플(한국어) 3","채플(한국어) 4","채플(한국어) 5","채플(한국어) 6"].map(n=>course(n,"general",0)),
    ...[1,2,3,4,5,6].map(n=>course("공동체리더십훈련"+n,"general",0.5)),course("한동인성교육","general",1),course("사회봉사1","general",1),course("사회봉사2","general",1),
    course("성경의 이해","general",2),course("기독교의 이해","general",2),course("기독교 세계관","general",2),course("교회사의 이해"),
    course("철학개론"),course("사회학개론"),course("통계학"),course("Calculus 1"),course("Calculus 2"),course("이공계 글쓰기"),course("논리와 비판적 사고"),course("고전강독","general",2),
    course("선형대수학"),course("일반생물학"),course("한국근현대사"),course("교육학개론"),course("환경과 인간")],
    targets:{degree:{mode:"standard",second:""},audit:{eap:true}}}));
  assert(split(all)[0]>=15,picked(all).join());
});

test("7학기 학생의 18·21학점 추천은 두 전공 합계 4~5개, 일반 교양 2~3개를 우선",()=>{
  for(const [mode,second] of [["solo",""],["standard",""],["standard","biz-1"]]){
    for(const limit of [18,21]){
      const p=profile({semesters:6,courses:basics,targets:{degree:{mode,second}}});
      const r=T.recommend(p,[],limit);
      const {major,general,extra}=r.counts;
      assert(major>=4 && major<=5 && general>=2 && general<=3,JSON.stringify({mode,second,limit,major,general}));
      assert.equal(r.progress[0].goal,5);
      assert.equal(extra,2);
      assert.equal(r.items.length,major+general+extra);
      assert(r.load<=limit);
      if(second) assert.equal(r.progress[1].goal,1);
      if(!second){
        const fifth=picked(r).filter(n=>["운영체제","알고리듬분석","데이타베이스","객체지향 설계패턴","AI개론"].includes(n));
        assert.equal(fifth.length,major);
      }
    }
  }
});

test("선이수 한 과목이나 미이수·계획 때문에 5학기 진도를 건너뛰지 않음",()=>{
  const p=profile({semesters:6,courses:[...basics,course("빅데이터 분석",cs),
    course("컴퓨터네트워크",cs,3,{grade:"NP"}),course("캡스톤디자인1",cs,2,{status:"planned",grade:"",term:15}),
    course("머신러닝","general")]});
  const r=T.recommend(A.validate(p));
  const {last,through,matched,goal}=r.progress[0];
  assert.deepEqual([last,through,matched,goal],[7,4,5,5]);
  assert(picked(r).includes("운영체제") && !picked(r).includes("빅데이터 분석"));
  const partner=P.find("biz-1");
  assert.equal(P.trackProgress(partner,p.courses).matched,0);
});

test("기존 분반과 계획을 과목 수에 포함하고 개인 일정·채플·훈련은 따로 처리",()=>{
  const p=profile({semesters:6,courses:[...basics,course("데이타베이스",cs,3,{term:13,status:"planned",grade:""})]});
  const items=[{id:"ECE30021-01"},{name:"회의",days:"토",start:540,end:600}];
  const r=T.recommend(p,items,18), names=picked(r);
  assert(!names.includes("운영체제") && names.includes("데이타베이스"));
  const selected=[...items,...r.items].map(T.resolve);
  const major=selected.filter(s=>s.section?.course.code.startsWith("ECE")).length;
  assert.equal(r.counts.major,major);
  assert(major>=4 && major<=5);
  assert.equal(r.counts.general,names.filter(n=>!/채플|공동체/.test(n)).length-major+1);
  assert.equal(r.counts.extra,2);
  assert.equal(r.progress[0].goal,5);
  assert(r.load<=18);
  assert(T.recommend(p,Array.from({length:T.MAX_ITEMS},()=>items[1])).items.length===0);
});
