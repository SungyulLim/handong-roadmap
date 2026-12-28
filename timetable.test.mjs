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
// 추천기의 비트 연산과 독립적으로 실제 분반의 교시 문자열을 검사한다.
function checkNoFirst(items,context){
  for(const item of items) assert.doesNotMatch(T.resolve(item).section?.slots||"",/[월화수목금토]1(?!\d)/,context);
}
function checkLunch(items,context){
  const slots=new Set(items.flatMap(i=>T.resolve(i).section?.slots.match(/[월화수목금토](?:10|[1-9])/g)||[]));
  for(const d of T.DAYS) assert(!(slots.has(d+"3") && slots.has(d+"4")),context+" "+d);
}
function maxRun(items){
  const days={};
  for(const item of items){
    for(const [,day,n] of (T.resolve(item).section?.slots||"").matchAll(/([월화수목금토])(10|[1-9])/g)){
      (days[day]??=new Set()).add(+n);
    }
  }
  let longest=0;
  for(const day of Object.values(days)){
    let count=0;
    for(let n=1;n<=10;n++){
      count=day.has(n)?count+1:0;
      longest=Math.max(longest,count);
    }
  }
  return longest;
}
const majorBasics=["데이타구조","자바프로그래밍언어","논리설계","컴퓨터구조"].map(n=>course(n,cs));
const foundations=["C 프로그래밍","이산수학","Calculus 2"].map(n=>course(n));
const basics=[...majorBasics,...foundations];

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
    assert(maxRun(r.items)<=3,t.code);
    checkLunch(r.items,t.code);
    checkNoFirst(r.items,t.code);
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
  // 두 전자공학 트랙은 1~2학년 과정이 거의 같고 3학년 1학기부터 갈린다.
  const second=[...foundations,...["회로이론","논리설계","데이타구조","기초회로 및 논리실습","신호 및 시스템","전자기학"].map(n=>course(n,"csee:전자공학"))];
  const signal=picked(at("csee-1",{courses:second})), circuit=picked(at("csee-3",{courses:second}));
  assert(signal.includes("통신이론") && !circuit.includes("통신이론"),signal+" / "+circuit);
  assert(circuit.includes("전자회로 1") && !signal.includes("전자회로 1"),signal+" / "+circuit);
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
    const [major,general]=split(T.recommend(profile({semesters,courses:semesters===2?foundations:basics,targets:{degree:{mode,second:mode==="solo"?"":"biz-1"}}}),[],limit));
    assert(major>=limit/3 && general>=limit/3,[semesters,mode,limit,major,general].join());
  }
  const all=T.recommend(profile({semesters:4,courses:[...basics,...["채플(한국어) 1","채플(한국어) 2","채플(한국어) 3","채플(한국어) 4","채플(한국어) 5","채플(한국어) 6"].map(n=>course(n,"general",0)),
    ...[1,2,3,4,5,6].map(n=>course("공동체리더십훈련"+n,"general",0.5)),course("한동인성교육","general",1),course("사회봉사1","general",1),course("사회봉사2","general",1),
    course("성경의 이해","general",2),course("기독교의 이해","general",2),course("기독교 세계관","general",2),course("교회사의 이해"),
    course("철학개론"),course("사회학개론"),course("통계학"),course("Calculus 1"),course("이공계 글쓰기"),course("논리와 비판적 사고"),course("고전강독","general",2),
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

const doubleProfile=(second,courses=basics,mode="standard")=>A.validate(profile({
  semesters:6,courses,targets:{degree:{mode,second}}
}));
const business=["경영학입문","경영경제통계"].map(n=>course(n,"biz:경영학"));

test("컴퓨터공학과 조합할 수 있는 모든 2전공 트랙을 18·21학점으로 추천",()=>{
  const partners=P.partners(2022,P.find("csee-4"),"standard");
  assert.equal(partners.length,50);
  for(const second of partners) for(const limit of [18,21]){
    const entry={상담심리:"심리학개론",국제법:"Survey of American Law"}[second.group];
    const r=T.recommend(doubleProfile(second.code,entry?[...basics,course(entry)]:basics),[],limit);
    const [a,b]=r.progress, context=second.code+" "+limit;
    assert.equal(r.load,limit,context);
    assert(maxRun(r.items)<=3,context);
    checkLunch(r.items,context);
    checkNoFirst(r.items,context);
    assert.equal(a.count+b.count,r.counts.major,context);
    assert(a.count>0 && a.goal===5 && b.starting,context);
    assert(r.counts.major>=4 && r.counts.major<=5 && r.counts.general>=2 && r.counts.general<=3,context);
    assert(r.items.every((item,i)=>!T.clash(r.items.slice(0,i),item)),context);
    assert(!picked(r).some(n=>basics.some(c=>P.key(c.name)===P.key(n))),context);
    if(second.code==="comm-3"){
      // 이번 학기 기초 분반은 화3·4를 모두 쓰는 희곡의 이해뿐이다.
      assert.equal(b.count,0,context);
      assert.match(b.notice,/점심시간/,context);
      const optIn=T.recommend(doubleProfile(second.code),[],limit,{allowNoLunch:true});
      assert(optIn.progress[1].count>0 && picked(optIn).includes("희곡의 이해"),context);
    }else if(second.major==="design" && !T.courses.some(c=>c.dept.startsWith("콘텐츠융합디자인"))){
      assert.equal(b.count,0,context);
      assert.match(b.notice,/개설 자료.*HISNet/,context);
      if(second.group==="시각디자인") assert.match(b.notice,/시각디자인기초.*Typography Design ?1/,context);
    }else{
      assert(b.count>=1 && b.credits>0 && !b.notice,context);
      assert(r.items.some(i=>{const c=T.sections.get(i.id).course;
        return c.dept!=="GLS" && r.reasons.get(c.code).startsWith(second.group+" 트랙 추천 · ");
      }),context);
    }
  }
});

test("컴퓨터공학 33 + 전자공학 33은 공통 입문을 중복하지 않고 전자공학 기초를 배치",()=>{
  const p=doubleProfile("csee-1",basics,"paired");
  const late=T.recommend(p);
  assert(late.reasons.has("ECE20064") && !late.reasons.has("ECE20065"));
  checkNoFirst(late.items);
  const r=T.recommend(p,[],18,{allowFirstPeriod:true});
  assert.deepEqual(r.progress.map(x=>x.count),[2,2]);
  for(const code of ["ECE20064","ECE20065"]) assert(r.items.some(i=>i.id.startsWith(code+"-")));
  assert(!picked(r).includes("통신이론"));
  const small=T.recommend(p,[],9);
  assert.deepEqual(small.progress.map(x=>x.count),[1,1]);
  const blocked=T.recommend(p,[{name:"근로",days:"월화수목금토",start:0,end:1440}]);
  assert.match(blocked.progress[1].notice,/기존 일정과 겹칩니다/);
});

test("두 전공의 진도와 기존 분반, 부족 학점, 이미 채운 전공을 따로 반영",()=>{
  // 기존 학점 배분 비교에 쓰는 모든 분반을 열어 둔다.
  const recommend=(courses,items=[])=>T.recommend(doubleProfile("biz-1",courses),items,18,{allowFirstPeriod:true});
  const both=[...basics,...business];
  const existing=recommend(both,[{id:"ECE30021-01"}]);
  assert.deepEqual(existing.progress.map(x=>[x.goal,x.count,x.credits]),[[5,2,6],[3,2,6]]);
  assert(!picked(existing).includes("운영체제"));
  const more=(area,n)=>Array.from({length:n},(_,i)=>course("이수 과목 "+i,area));
  assert.deepEqual(recommend([...basics,...more(cs,9)]).progress.map(x=>x.count),[1,3]);
  assert.deepEqual(recommend([...both,...more("biz:경영학",8)]).progress.map(x=>x.count),[3,1]);
  const full=recommend([...both,...more("biz:경영학",9)]).progress[1];
  assert.equal(full.count,0);
  assert.match(full.notice,/목표 학점/);
});

test("디자인 로드맵에 나온 GLS 과목은 담아 둔 경우에도 교양으로만 합산",()=>{
  for(const second of ["design-1","design-2","design-3","design-4"]){
    const r=T.recommend(doubleProfile(second),[{id:"GCS20008-01"}]);
    assert.equal(r.progress[1].credits,0);
    const added=r.items.map(i=>T.sections.get(i.id).course).filter(c=>c.dept==="GLS" && c.credits && !c.name.startsWith("공동체"));
    assert.equal(r.counts.general,1+added.length);
    assert(!picked(r).includes("컴퓨터그래픽 기초"));
  }
});

const plan=(name,area)=>course(name,area,3,{term:13,status:"planned",grade:""});
function withPlan(code,name,done=[],options={}){
  const t=P.find(code);
  return T.recommend(profile({major:t.major,track:t.track,semesters:6,
    targets:{degree:{mode:P.choices(2022,t)[0].mode,second:""}},
    courses:[...done.map(n=>course(n,t.area)),plan(name,t.area)]}),[],18,options);
}

test("편람 선이수는 F·NP, 이번 계획, 이후 계획으로 대체하지 않으며 기존 분반을 지우지 않음",()=>{
  const planned=plan("운영체제",cs);
  for(const record of [course("C 프로그래밍","general",3,{grade:"F"}),course("C 프로그래밍","general",3,{grade:"NP"}),
    plan("C 프로그래밍","general"),{...plan("C 프로그래밍","general"),term:15}]){
    const r=T.recommend(profile({semesters:6,courses:[...majorBasics,record,planned]}));
    assert(!picked(r).includes("운영체제"));
    assert(r.checks.some(x=>x.name==="운영체제" && x.kind==="계획 보류" && x.reason.includes("C 프로그래밍")));
  }
  const item={id:"ECE30021-01"};
  const fixed=T.recommend(profile({semesters:6,courses:majorBasics}),[item]);
  assert(fixed.checks.some(x=>x.name==="운영체제" && x.kind==="기존 과목 유지"));
  assert(!picked(fixed).includes("운영체제") && !T.clash(fixed.items,item));
  assert(picked(T.recommend(profile({semesters:6,courses:majorBasics}))).includes("C 프로그래밍"));
  for(const n of ["C Programming","C프로그래밍(전산전자)"]){
    const r=withPlan("csee-4","운영체제",[n]);
    assert.equal(r.reasons.get("ECE30021"),"나의 로드맵 계획");
    assert(!picked(r).includes("C 프로그래밍"));
  }
});

test("전자공학 실습은 논리설계와 회로이론을 이미 들었거나 같은 시간표에 담아야 함",()=>{
  const lab=plan("기초회로 및 논리실습","csee:전자공학"), theory=plan("회로이론","csee:전자공학");
  for(const plans of [[lab,theory],[theory,lab]]){
    const p=doubleProfile("csee-1",[...basics,...plans]);
    assert(T.recommend(p).checks.some(x=>x.name===lab.name && x.reason.includes("1교시")));
    const r=T.recommend(p,[],18,{allowFirstPeriod:true});
    assert.match(r.reasons.get("ECE20065"),/회로이론 병수/);
    assert(picked(r).includes("회로이론"));
  }
  const r=T.recommend(doubleProfile("csee-1",[...majorBasics,lab]));
  assert(!picked(r).includes(lab.name));
  assert(r.checks.some(x=>x.name===lab.name && x.reason.includes("같은 학기") && x.reason.includes(theory.name)));
});

test("두 번째 전공의 입문 교양을 전공으로 합산하거나 같은 학기에 후속 전공을 추천하지 않음",()=>{
  for(const [second,entry] of [["law-1","Survey of American Law"],["welfare-6","심리학개론"]]){
    const r=T.recommend(doubleProfile(second));
    assert(picked(r).includes(entry),second);
    assert.equal(r.progress[1].count,0);
    assert(r.checks.some(x=>x.reason.includes(entry)));
  }
});

test("경제학 필수 조건은 경제학입문과 경제수학 또는 Calculus 2 이수로 충족",()=>{
  for(const done of [[],["경제학입문"],["경제수학"]]){
    assert(!picked(withPlan("biz-5","미시경제학",done)).includes("미시경제학"));
  }
  for(const math of ["경제수학","Calculus II"]){
    assert(picked(withPlan("biz-5","미시경제학",["경제학입문",math])).includes("미시경제학"));
  }
});

test("AI융합·국제어문·공간환경·창의융합의 선수 조건과 커뮤니케이션 권장을 구별",()=>{
  for(const [tag,name,prior] of [["ai-2","빅데이터 분석","빅데이터개론"],["intl-3","Syntactic Analysis of Modern English","언어학개론"],
      ["space-1","건축설계3","건축설계2"],["convergence-3","교육심리","교육학개론"]]){
    const r=withPlan(tag,name,[],{allowFirstPeriod:true});
    assert(!picked(r).includes(name) && r.checks.some(x=>x.name===name && x.reason.includes(prior)),tag);
    assert(picked(withPlan(tag,name,[prior],{allowFirstPeriod:true})).includes(name),tag);
  }
  const law=T.recommend(doubleProfile("law-3"));
  assert(picked(law).includes("법학입문") && law.progress[1].count>0);
  assert.match(withPlan("law-3","헌법").reasons.get("LAW20018"),/권장 선수 미이수.*법학입문/);
  const comm=withPlan("comm-1","문화간 커뮤니케이션");
  assert.match(comm.reasons.get("CCC30057"),/권장 선수 미이수.*대중문화론/);
  assert.equal(withPlan("comm-1","문화간 커뮤니케이션",["대중문화론","인간커뮤니케이션"]).reasons.get("CCC30057"),"나의 로드맵 계획");
});

test("생명과학과 기계제어의 우선 과목, 분반이 없는 디자인 4개 트랙의 유형별 안내",()=>{
  for(const [tag,id] of [["life-1","BFT20002"],["mech-1","HMM40002"]]){
    const {major,track}=P.find(tag);
    const p=profile({major,track,semesters:6,targets:{degree:{mode:"standard",second:""}}});
    const r=T.recommend(p);
    if(tag==="mech-1"){
      assert(r.reasons.has("GEK10001") && !r.reasons.has(id));
      const allowed=T.recommend(p,[],18,{allowLongRuns:true});
      assert.equal(maxRun(allowed.items),5);
      assert.match(allowed.reasons.get(id),/편람 우선/);
    }else assert.match(r.reasons.get(id),/편람 우선/);
  }
  if(!T.courses.some(c=>c.code.startsWith("IID"))) for(const n of [1,2,3,4]){
    const r=T.recommend(doubleProfile("design-"+n));
    assert.match(r.progress[1].notice,n<3?/유형 C.*IID20006/:/유형 D.*IID20061.*Design Thinking/);
  }
});
test("신입생에게 같은 학기 Calculus 1을 이수로 보고 후속 수학을 추천하지 않음",()=>{
  const later=/^(미분방정식과 ?응용|공학수학|선형대수학)$/;
  for(const degree of [{mode:"solo",second:""},{mode:"paired",second:"csee-1"}]) for(const limit of [15,18,21]){
    const r=T.recommend(profile({admissionYear:2026,semesters:0,targets:{degree}}),[],limit), names=picked(r);
    assert(names.includes("Calculus 1"),degree.mode+limit);
    assert.deepEqual(names.filter(n=>later.test(n)),[],degree.mode+limit);
    assert.equal(r.load,limit);
  }
  // 시간표에 직접 담아 둔 Calculus 1도 아직 이수한 것이 아니다.
  const kept=picked(T.recommend(profile({admissionYear:2026,semesters:0}),[{id:"GEK10095-01"}],21));
  assert.deepEqual(kept.filter(n=>later.test(n)),[]);
  // Calculus를 이수하면 후속 수학을 다시 추천한다.
  const done=[...majorBasics,...["C 프로그래밍","이산수학","Calculus 1","Calculus 2"].map(n=>course(n))];
  assert(picked(T.recommend(profile({semesters:2,courses:done}),[],21)).some(n=>later.test(n)));
});

test("직접 계획한 후속 수학은 실제 이수 전까지 보류하고 로드맵을 보존",()=>{
  for(const name of ["공학수학","미분방정식과 응용","Calculus 2"]){
    const first=course("Calculus 1");
    const goal=plan(name,"general");
    for(const courses of [[goal],[{...goal,term:0}],[goal,{...first,grade:"F"}],[{...first,grade:"NP"},goal],
      [goal,plan(first.name,"general")],[plan(first.name,"general"),goal],[{...plan(first.name,"general"),term:15},goal]]){
      const p=A.validate(profile({semesters:6,courses})), original=structuredClone(p);
      const r=T.recommend(p);
      assert(!picked(r).includes(name),name);
      assert(r.checks.some(x=>x.name===name && x.kind==="계획 보류" && x.reason.includes("Calculus 1")),name);
      assert.deepEqual(p,original);
    }
    const kept=T.recommend(profile({semesters:6,courses:[goal]}),[{id:"GEK10095-01"}]);
    assert(!picked(kept).includes(name));
    const passed=T.recommend(profile({semesters:6,courses:[first,goal]}));
    assert.equal(passed.reasons.get(T.courses.find(c=>c.name===name).code),"나의 로드맵 계획");
  }
});

test("권장 조건은 직접 계획을 막지 않고 기존 시간표의 후속 수학은 유지",()=>{
  const p=profile({semesters:6,courses:[plan("선형대수학","general")]});
  const r=T.recommend(p,[{id:"GEK10081-01"}]);
  assert.match(r.reasons.get("GEK10082"),/^나의 로드맵 계획.*권장 선수 미이수/);
  assert(r.checks.some(x=>x.name==="공학수학" && x.kind==="기존 과목 유지" && x.reason.includes("Calculus 1")));
});

test("직접 계획한 실험은 이수한 강의나 실제 함께 배치한 강의만 병수로 인정",()=>{
  const lab=plan("일반화학실험","general"), lecture=plan("일반화학","general");
  const run=courses=>T.recommend(profile({semesters:6,courses}));
  const later=run([lab,{...lecture,term:15}]);
  assert(!picked(later).includes(lab.name));
  assert(later.checks.some(x=>x.name===lab.name && x.kind==="계획 보류" && x.reason.includes("일반화학")));
  for(const courses of [[lab,lecture],[lecture,lab],[course("일반화학"),lab]]){
    const r=run(courses);
    assert.equal(r.reasons.get("GEK10094"),"나의 로드맵 계획");
    if(courses.every(c=>c.status==="planned")) assert(picked(r).includes(lecture.name));
  }
});

test("기존 2교시와 계획을 합쳐 3연강까지 허용하고 4연강은 명시적으로 허용한 경우만 추가",()=>{
  const fixed=[{id:"GCS10015-01"}]; // 월1·2
  const p=profile({semesters:6,courses:["이공계 글쓰기","AI 이노베이션"].map(n=>plan(n,"general"))});
  for(const allowLongRuns of [undefined,false,"true",true]){
    const r=T.recommend(p,fixed,12,{allowLongRuns,allowNoLunch:true});
    assert(r.reasons.has("GCS10011")); // 월3·목3
    assert.equal(r.reasons.has("GCS10065"),allowLongRuns===true); // 월4·목4
    if(allowLongRuns!==true){
      assert.equal(maxRun([...fixed,...r.items]),3);
      assert(r.checks.some(x=>x.name==="AI 이노베이션" && x.reason.includes("4연강")));
    }
    assert(r.load<=12);
  }
});

test("중간을 채워 4연강이 되면 다른 분반 선택, 기존 4연강은 보존하되 연장 금지",()=>{
  const fixed=[{id:"GCS10015-01"},{id:"GCS10065-01"}]; // 월1·2·4
  const p=profile({semesters:6,courses:[plan("Calculus 1","general")]});
  const r=T.recommend(p,fixed,12);
  assert(r.items.some(i=>i.id==="GEK10095-02")); // 월5·목5, 월3은 제외
  assert(maxRun([...fixed,...r.items])<=3);
  const four=[...fixed,{id:"GCS10011-01"}];
  const longer=T.recommend(profile({semesters:6,courses:[plan("과학기술과 인간정신","general")]}),four);
  assert.deepEqual(longer.existingLongDays,["월"]);
  assert(!longer.reasons.has("GEK10032"));
  assert.equal(maxRun([...four,...longer.items]),4);
  assert(longer.items.length>0);
});

test("한 분반이 4교시를 차지하는 실습도 제한하고 체크 해제 시 기본값으로 복귀",()=>{
  const p=profile({semesters:6,courses:[plan("Urban Studio 1 - 신도시 설계","general")]});
  assert(T.recommend(p,[],18,{allowLongRuns:true}).reasons.has("CUE40069"));
  assert(!T.recommend(p).reasons.has("CUE40069"));
});

test("3·4교시 동시 수강은 점심 허용을 명시한 경우만 가능하고 연강 설정과 독립적",()=>{
  const p=profile({semesters:6,courses:[plan("이공계 글쓰기","general"),plan("AI 이노베이션","general")]});
  for(const allowNoLunch of [undefined,false,"true",true]) for(const allowLongRuns of [false,true]){
    const options={allowNoLunch,allowLongRuns};
    const r=T.recommend(p,[],18,options);
    assert(r.reasons.has("GCS10011"));
    assert.equal(r.reasons.has("GCS10065"),allowNoLunch===true);
    if(allowNoLunch!==true){
      checkLunch(r.items,"점심 보장");
      assert(r.checks.some(x=>x.name==="AI 이노베이션" && x.reason.includes("점심시간")));
    }
    const four=T.recommend(p,[{id:"GCS10015-01"}],18,options);
    assert.equal(four.reasons.has("GCS10065"),allowNoLunch===true && allowLongRuns);
  }
});

test("3·4교시 연속 분반과 기존 분반을 검사하고 가능한 다른 분반을 선택",()=>{
  const p=profile({semesters:6,courses:[plan("대학 글쓰기 기초","general")]});
  assert(!T.recommend(p).reasons.has("GCS10010"));
  assert(T.recommend(p,[],18,{allowNoLunch:true}).reasons.has("GCS10010"));
  const fixed=[{id:"GCS10065-01"}];
  const alt=T.recommend(profile({semesters:6,courses:[plan("Calculus 1","general")]}),fixed);
  assert(alt.reasons.has("GEK10095") && !alt.items.some(i=>i.id==="GEK10095-01"));
  checkLunch([...fixed,...alt.items],"기존 4교시");
  const kept=T.recommend(p,[{id:"GCS10010-01"}]);
  assert.deepEqual(kept.existingNoLunchDays,["월"]);
  assert(kept.items.length>0);
});

test("수요일 3교시 시각과 개인 일정을 반영하고 다른 요일의 점심은 독립적으로 계산",()=>{
  const p=profile({semesters:6,courses:[plan("이공계 글쓰기","general")]});
  const work={name:"근로",days:"수",start:690,end:720};
  const r=T.recommend(p,[work]);
  assert(r.reasons.has("GCS10011"));
  assert(!r.items.some(i=>T.resolve(i).section.slots.includes("수4")));
  assert(T.recommend(p,[work],18,{allowNoLunch:true}).items.some(i=>T.resolve(i).section.slots.includes("수4")));
});

test("1교시 허용은 명시적으로 체크한 경우만 적용하며 점심·연강 설정과 독립적",()=>{
  const p=profile({semesters:6,courses:[plan("토론과 발표","general")]}); // 월1·2
  for(const allowFirstPeriod of [undefined,false,"true",true]){
    for(const allowLongRuns of [false,true]) for(const allowNoLunch of [false,true]){
      const r=T.recommend(p,[],18,{allowFirstPeriod,allowLongRuns,allowNoLunch});
      assert.equal(r.reasons.has("GCS10015"),allowFirstPeriod===true);
      if(allowFirstPeriod!==true){
        checkNoFirst(r.items);
        assert(r.checks.some(x=>x.name==="토론과 발표" && x.kind==="계획 보류" && x.reason.includes("1교시")));
      }
      if(!allowNoLunch) checkLunch(r.items);
      if(!allowLongRuns) assert(maxRun(r.items)<=3);
    }
  }
});

test("강의평이 높아도 1교시 분반 대신 다른 분반을 선택하고 기존 1교시는 유지",()=>{
  const p=profile({semesters:6,courses:[...basics,plan("모바일 앱 개발",cs)],
    targets:{timetable:{tables:[{name:"a",term:T.term,items:[]}],active:0,ratings:{"ECE30002-01":5,"ECE30002-02":1}}}});
  const r=T.recommend(p);
  assert(r.items.some(i=>i.id==="ECE30002-02"));
  const fixed=[{id:"GCS10007-01"}]; // 월1·목1
  const kept=T.recommend(p,fixed);
  assert.deepEqual(kept.existingFirstDays,["월","목"]);
  checkNoFirst(kept.items);
  assert(kept.items.length && kept.items.every(i=>!T.clash(fixed,i)));
  assert.deepEqual(fixed,[{id:"GCS10007-01"}]);
});
