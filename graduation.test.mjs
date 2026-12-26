import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=["data","curriculum","academic","planner","graduation","transcript"].map(n=>readFileSync(new URL(n+".js",import.meta.url),"utf8"));
const {Planner:P,Academic:A,Graduation:G,Transcript:T}=new Function(source.join("\n")+";return {Planner,Academic,Graduation,Transcript}")();
const cs="csee:컴퓨터공학";
const course=(name,credits,patch={})=>({name,area:"general",term:1,credits,status:"done",grade:"A0",...patch});
const profile=(patch={})=>({admissionYear:2022,semesters:4,major:"csee",track:3,total:130,version:1,courses:[],
  ...patch,targets:{degree:{mode:"standard",second:"biz-1"},...patch.targets}});
const solo={degree:{mode:"solo",second:""}};
const build=p=>G.build(A.validate(p));
const row=(audit,title)=>[...audit.rows,...audit.summary].find(r=>r.title.startsWith(title));
const basics=[...[1,2,3,4,5,6].flatMap(n=>[course("채플(한국어) "+n,0,{grade:"P"}),course("공동체리더십훈련"+n,0.5,{grade:"P"})]),
  course("성경의 이해",2),course("기독교의 이해",2),course("기독교 세계관",2),course("기독교 변증학",3),
  course("한동인성교육",1,{grade:"P"}),course("사회봉사1",1,{grade:"P"}),course("사회봉사2",1,{grade:"P"})];

test("과목명으로 교양 세부 영역을 찾고 모르는 과목은 추측하지 않음",()=>{
  for(const [name,id] of [["English Chapel 3","chapel"],["(CF1-A)성경의 이해","faith1"],["기독교와 비교 종교","faith2"],["공동체 리더십 훈련 2","character"],
    ["CALCULUS 2","science"],["EAP-Sciences","english1"],["중국어1","communication"],["데이터통계처리","software"],["AI데이터입문","programming"],["한국어 101","korean"],["없는 과목",""]])
    assert.equal(G.detect(name),id,name);
  assert.equal(G.detect("컴퓨터그래픽 기초",2021),"software");
  assert.equal(G.detect("컴퓨터그래픽 기초",2022),"arts");
});

test("공통 기준은 학점과 필수 조건을 함께 판정",()=>{
  const p=profile({courses:basics.slice()});
  assert.equal(row(build(p),"신앙").state,"pass");
  assert.equal(row(build(p),"인성").state,"pass");
  p.courses=p.courses.filter(c=>c.name!=="기독교의 이해" && c.name!=="채플(한국어) 6").concat(course("교회사의 이해",3));
  const faith=row(build(p),"신앙");
  assert.deepEqual([faith.earned,faith.state],["10","fail"]);
  assert.match(faith.notes.join(),/기초2, 채플 1회/);
  p.courses.push(course("철학개론",3),course("한국근현대사",3),course("사회학개론",3),course("인류학개론",3));
  assert.match(row(build(p),"기초학문").notes.join(),/자연과학 3학점/);
  assert.equal(row(build(p),"ICT융합기초").target,"의무 없음");
  const biz=profile({major:"biz",track:0,targets:{degree:{mode:"standard",second:"law-1"}},courses:[course("AI 데이터입문",3),course("오피스 활용",2),course("데이타통계처리",2)]});
  const ict=row(build(biz),"ICT융합기초");
  assert.deepEqual([ict.earned,ict.state],["7","fail"]);
});

test("공학인증 심화의 영역은 중복 없이 더해지고 초과분은 자유선택으로 이동",()=>{
  const p=profile({targets:solo,courses:[...basics,
    course("경영학입문",3),course("공학윤리",3),
    course("Calculus 1",3),course("Calculus 2",3),course("선형대수학",3),course("통계학",3),course("물리학개론",3),course("물리학실험1",1),
    course("이산수학",3,{area:cs}),course("C 프로그래밍",3),
    course("파이썬 프로그래밍",3),course("일본어1",3),course("데이타구조",3,{area:cs,design:1})]});
  const audit=build(p);
  assert(audit.certified);
  const earned=t=>row(audit,t).earned;
  assert.deepEqual(["신앙","인성","전문교양","BSM","ICT융합기초"].map(earned),["9","6","5","18","2"]);
  // 전문교양 초과 3(기독교세계관 2 중복) + BSM 초과 1 + ICT 초과 1 + 일본어 3
  assert.equal(earned("자유선택(교양)"),"8");
  assert.equal(row(audit,"BSM").state,"pass");
  assert.equal(earned("전공주제"),"6 (설계 1)");
  assert.equal(earned("교양 합계"),"46");
  assert.equal(9+6+5+18+2+8-2,46);
  assert.equal(P.areaOf(course("이산수학",3,{area:cs}),P.requirements(profile())),cs);
  p.courses=p.courses.filter(c=>c.name!=="물리학실험1" && c.name!=="이산수학");
  assert.match(row(build(p),"BSM").notes.join(),/강의·실험 조합, 이산수학/);
  const electronic=build({...p,track:0,targets:solo});
  assert.equal(row(electronic,"전공주제").target,"60 (설계 10)");
  assert.match(row(electronic,"MSC").notes.join(),/미분방정식/);
  assert.equal(electronic.rows.some(r=>r.title==="ICT융합기초"),false);
});

test("직접 고른 세부 영역을 우선하고 잘못된 값은 저장하지 않음",()=>{
  const p=profile({courses:[course("새 교양",3)]});
  assert.deepEqual(build(p).unknown,["새 교양"]);
  p.courses[0].category="human";
  assert.equal(row(build(p),"기초학문").earned,"3");
  assert.deepEqual(build(p).unknown,[]);
  for(const bad of [{category:"none"},{category:"toString"},{english:"yes"},{design:4},{design:0.3}])
    assert.throws(()=>A.validate(profile({courses:[course("새 교양",3,bad)]})));
  for(const audit of [{exam:false},{other:true},[],null]) assert.throws(()=>A.validate(profile({targets:{audit}})));
});

test("영어강의, P/F, 평점, 직접 확인 항목",()=>{
  const p=profile({courses:[course("English Communication",3,{english:true})]});
  assert.equal(row(build(p),"영어강의").state,"check"); // 영어1은 교양 영어로 세지 않음
  p.courses.push(course("Statistics",6,{english:true}),course("A",12,{area:cs,english:true}),course("B",12,{area:"biz:경영학",english:true}));
  assert.match(row(build(p),"영어강의").notes.join(),/3학점 부족/);
  p.courses.push(course("C",3,{area:"other",english:true}));
  assert.equal(row(build(p),"영어강의").state,"pass");
  assert.equal(row(build({...p,targets:solo}),"영어강의").target,"전공 21 · 교양 6 · 자유 3");
  assert.equal(row(build(p),"졸업영어시험").state,"fail");
  p.targets.audit={exam:true,eap:true,extra:true};
  for(const t of ["졸업영어시험","영어1","학부 추가"]) assert.equal(row(build(p),t).state,"pass");
  p.courses=[course("P 과목",30,{grade:"P"}),course("P 과목2",12,{grade:"P"}),course("D 과목",3,{grade:"D+"}),course("계획",3,{status:"planned",grade:""}),
    course("공동체리더십훈련1",1,{grade:"P"})];
  const audit=build(p);
  assert.equal(row(audit,"P/F").earned,"43");
  assert.equal(row(audit,"총 취득학점").target,"134.5"); // 130 + 초과 4 + 1학점 공동체 0.5
  assert.equal(row(audit,"총 취득학점").earned,"46");
  assert.equal(row(audit,"평점").state,"fail");
});

test("전공필수는 이수 방식에 맞는 과목으로 대조",()=>{
  const p=profile({courses:["데이타 구조","운영체제","컴퓨터구조"].map(n=>course(n,3,{area:cs}))});
  const required=row(build(p),"전공필수 · 컴퓨터공학");
  assert.deepEqual([required.target,required.earned,required.state],["10과목","3과목","fail"]);
  const second=profile({major:"biz",track:0,targets:{degree:{mode:"standard",second:"csee-4"}},courses:[...p.courses,
    ...["알고리즘분석","데이터베이스"].map(n=>course(n,3,{area:cs}))]});
  assert.equal(row(build(second),"전공필수 · 컴퓨터공학").state,"pass");
  assert.match(row(build(second),"전공필수 · 경영학").notes.join(),/비전과 진로설계1/);
  assert.equal(row(build(profile({major:"law",track:0,targets:{degree:{mode:"standard",second:""}}})),"전공필수").state,"check");
});

test("모든 학번·트랙·이수 방식에서 표를 만들고 빈 기록은 합격시키지 않음",()=>{
  for(const year of [2005,2014,2015,2018,2022]) for(const t of P.programs) for(const mode of [...P.choices(year,t),{mode:"manual"}]){
    const second=P.partners(year,t,mode.mode)[0]?.code||"";
    const audit=build(profile({admissionYear:year,major:t.major,track:t.track,targets:{degree:{mode:mode.mode,second}}}));
    assert.notEqual(audit.state,"pass");
    for(const r of [...audit.rows,...audit.summary]) assert(!/NaN|undefined|null/.test(JSON.stringify(r)),r.title);
  }
  assert.notEqual(build(profile({major:"",track:null,targets:{degree:{mode:"undecided",second:""}}})).state,"pass");
});

test("성적표 재등록 시 세부 영역과 설계학점 유지",()=>{
  const p=profile({courses:[course("새 교양",3,{category:"human",english:true}),course("설계",3,{area:cs,design:2})]});
  const item=(name,area)=>({name,area,credits:"3",grade:"A+",term:"3"});
  const {courses}=T.merge(p,[item("새 교양","general"),item("설계",cs)]);
  assert.deepEqual([courses[0].category,courses[0].english,courses[1].design],["human",true,2]);
  assert.equal(T.merge(p,[item("새 교양","other")]).courses[0].category,undefined);
});
