import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=["data.js","academic.js","planner.js"].map(file=>readFileSync(new URL(file,import.meta.url),"utf8"));
const {Planner:P,Academic:A}=new Function(source.join("\n")+";return {Planner,Academic}")();
const profile=(patch={})=>({admissionYear:2022,semesters:4,major:"csee",track:3,total:0,targets:{},version:1,courses:[],...patch});
const course=(name,patch={})=>({name,area:"csee:컴퓨터공학",term:5,status:"done",grade:"A0",credits:3,...patch});

test("학번별 졸업·교양·컴퓨터공학 학점",()=>{
  for(const [year,total,general,credits] of [[2014,140,40,33],[2015,130,52,33],[2016,130,52,33],[2017,130,52,40],[2018,130,52,40],[2019,130,52,45],[2022,130,52,45]]){
    const r=P.requirements(profile({admissionYear:year}));
    assert.deepEqual([r.total,r.general,r.credits,r.second],[total,general,credits,33]);
  }
});
test("심화, 전자공학 연계, 기존 사용자 직접 설정",()=>{
  const solo={degree:{mode:"solo",second:""}};
  assert.equal(P.requirements(profile({targets:solo})).credits,60);
  assert.equal(P.requirements(profile({targets:solo,major:"life",track:0})).credits,66);
  const paired=profile({targets:{degree:{mode:"paired",second:"csee-1"}}});
  assert.equal(P.requirements(A.validate(paired)).credits,33);
  assert.throws(()=>A.validate(profile({targets:{degree:{mode:"paired",second:"biz-1"}}})));
  const legacy=P.requirements(profile({total:144,targets:{"csee:컴퓨터공학":63}}));
  assert.deepEqual([legacy.total,legacy.credits,legacy.mode],[144,63,"manual"]);
});
test("공학인증 심화의 교양 학점",()=>{
  const general=(patch,year=2022)=>P.requirements(profile({admissionYear:year,targets:{general:52,degree:{mode:"solo",second:""}},...patch})).general;
  assert.equal(general({track:3}),58); // AI·컴퓨터공학심화
  assert.equal(general({track:0}),56); // 전자공학심화
  assert.equal(general({track:3},2015),58);
  assert.equal(general({track:3},2014),40);
  assert.equal(general({major:"life",track:0}),52);
  const p=profile({targets:{degree:{mode:"solo",second:""}},courses:[
    course("전공",{credits:30}),course("전공2",{credits:30}),
    ...[26,26,18].map((credits,i)=>course("기타"+i,{credits,area:i<2?"general":"other",grade:"P"}))]});
  const audit=P.graduation(P.progress(A.validate(p)));
  assert(!audit.met);
  assert.equal(audit.rows[1].left,6);
});
test("1전공·심화 선택 범위와 기존 2전공 기록 유지",()=>{
  const credits=(year,code)=>P.choices(year,P.find(code)).map(c=>[c.mode,c.credits]);
  for(const year of [2017,2018]) assert.deepEqual(credits(year,"csee-4"),[["standard",40],["intensive",45],["paired",33],["solo",60]]);
  assert.deepEqual(credits(2016,"csee-4"),[["standard",33],["intensive",45],["solo",60]]);
  assert.deepEqual(credits(2022,"csee-4"),[["standard",45],["paired",33],["solo",60]]);
  for(const code of ["convergence-1","ai-6"])
    assert.deepEqual(credits(2022,code),[["standard",33],["intensive",45],["secondary",33]]);
  for(const code of ["ai-2","ai-3"]) assert.deepEqual(credits(2022,code),[["standard",33],["secondary",33]]);
  for(const code of ["ai-4","ai-5"]) assert.deepEqual(credits(2022,code),[["secondary",33]]);
  for(const [major,track] of [["convergence",0],["ai",1],["ai",5]]){
    const saved=profile({major,track,targets:{degree:{mode:"secondary",second:""}}});
    assert.equal(P.requirements(A.validate(saved)).mode,"secondary");
  }
});
test("승인·자격 조건이 있는 전공 안내",()=>{
  const notes=(first,second)=>P.cautions(P.find(first),P.find(second)).join();
  assert.match(notes("convergence-2"),/외국인/);
  assert.match(notes("biz-1","convergence-2"),/외국인/);
  assert.match(notes("mech-1","csee-1"),/학부장/);
  assert.match(notes("ai-2"),/제한/);
  assert.equal(notes("csee-1","mech-1"),"");
  assert.equal(notes("csee-4","biz-1"),"");
  assert.equal(P.cautions(undefined,undefined).length,0);
});
test("이수·계획 제외, F 재수강, 표기 차이와 대체 과목",()=>{
  const p=profile({courses:[course("데이터 구조"),course("이산수학",{grade:"F"}),course("컴퓨터그래픽스"),
    course("AI 개론",{status:"planned",term:9,grade:""}),course("일반",{area:"general",grade:"P"})]});
  const recs=P.recommend(A.validate(p));
  for(const name of ["데이타구조","AI개론","컴파일러이론 또는 컴퓨터그래픽스"]) assert(!recs.some(r=>r.name===name));
  assert.equal(recs.find(r=>r.name==="운영체제").term,9);
  assert.equal(recs.find(r=>r.retry).term,11);
  const gpa=A.average(p.courses);
  p.courses[1].retryTerm=11;
  const s=P.progress(A.validate(p));
  assert.deepEqual([s.total.earned,s.first.earned,s.general.earned,s.first.after],[9,6,3,33]);
  assert.deepEqual(A.average(p.courses),gpa);
  assert(!P.recommend(p).some(r=>r.retry));
});
test("2전공 독립 집계와 목표 충족 시 선택과목 제외",()=>{
  const p=profile({targets:{degree:{mode:"standard",second:"biz-1"}},
    courses:[course("과목1",{area:"biz:경영학"}),course("과목2",{credits:24}),course("과목3",{credits:21})]});
  const stats=P.progress(A.validate(p));
  assert.equal(stats.second.left,30);
  assert.equal(stats.first.left,0);
  const list=P.recommend(p);
  assert(list.some(r=>r.group==="경영학"));
  assert(!list.some(r=>r.group==="컴퓨터공학" && !r.must));
});
test("학기 구분 없는 과목·계절학기·선수 조건",()=>{
  assert(P.recommend(profile({major:"ai",track:2})).every(r=>r.term===0));
  assert(P.recommend(profile({major:"comm",track:3})).some(r=>!r.term && r.source.includes("계절학기")));
  const p=profile({major:"convergence",track:0});
  const missing=P.recommend(p).find(r=>r.blocked.length);
  assert.equal(missing.term,0);
  p.courses=missing.blocked.map(name=>course(name));
  assert.equal(P.recommend(p).find(r=>r.name===missing.name).term,15); // 4학년 2학기
});
test("전체 트랙의 학기·중복·모드 검사",()=>{
  assert.equal(P.programs.length,65);
  for(const t of P.programs){
    for(const mode of P.choices(2022,t)){
      const second=P.partners(2022,t,mode.mode)[0]?.code||"";
      const p=profile({major:t.major,track:t.track,targets:{degree:{mode:mode.mode,second}}});
      for(const semesters of [0,1,4,7,8,9]){
        p.semesters=semesters;
        const seen=new Set();
        assert(!P.graduation(P.progress(p)).met);
        for(const row of P.recommend(A.validate(p))){
          assert(!row.term || (row.term%2===1 && row.term>semesters*2));
          for(const n of row.names){
            assert(!seen.has(P.key(n)),n);
            seen.add(P.key(n));
          }
        }
      }
    }
  }
});

test("4학년 1학기에도 2학년까지 이수한 전공은 3학년 과목부터 추천",()=>{
  const p=profile({semesters:6,courses:[
    course("데이터 구조",{term:11}),course("논리설계"),
    course("이산수학",{grade:"P"}),course("운영체제",{grade:"F"}),
    course("AI 개론",{term:13,status:"planned",grade:""}),
    course("컴퓨터보안",{area:"general"})
  ]});
  const list=P.recommend(A.validate(p));
  const get=name=>list.find(x=>x.name===name);
  assert.equal(get("AI개론"),undefined);
  assert.equal(get("데이타구조"),undefined);
  assert(get("운영체제").retry && get("운영체제").priority);
  assert.equal(get("데이타베이스").term,13);
  assert.equal(get("컴퓨터네트워크").term,15);
  assert(get("소프트웨어 공학").advanced);
  for(const term of [13,15]){
    const picks=list.filter(r=>r.term===term && r.priority);
    assert(picks.length && picks.every(r=>r.year===3));
    assert.equal(list.find(r=>r.term===term).year,3);
  }
  p.courses.push(course("알고리즘분석",{term:11}));
  assert(!P.recommend(p).some(r=>r.priority || r.advanced));
});

test("진도는 전공별로 독립적이며 기록이 없으면 원래 학기 기준",()=>{
  const p=profile({semesters:6,targets:{degree:{mode:"standard",second:"biz-1"}}});
  assert(!P.recommend(p).some(r=>r.priority));
  p.courses=[course("컴퓨터구조"),course("경영학입문",{area:"biz:경영학"})];
  const list=P.recommend(p);
  assert(list.some(r=>r.group==="경영학" && r.year===2 && r.priority));
  assert(list.some(r=>r.group==="컴퓨터공학" && r.year===3 && r.priority));
  p.semesters=7;
  assert(P.recommend(p).filter(r=>r.priority).every(r=>r.term===15));
});

test("졸업 학점 판정은 총학점, 교양, 두 전공의 실제 이수만 반영",()=>{
  const p=profile({targets:{degree:{mode:"standard",second:"biz-1"}}});
  for(const [area,units] of [["general",[26,26]],["csee:컴퓨터공학",[24,21]],["biz:경영학",[30,3]]]){
    units.forEach((credits,i)=>p.courses.push(course(area+i,{area,credits,grade:"P"})));
  }
  const check=()=>P.graduation(P.progress(A.validate(p)));
  assert(check().met);
  const last=p.courses.at(-1);
  p.courses.push(course("추가선택",{area:"other"}));
  for(const [grade,status] of [["F","done"],["NP","done"],["","planned"]]){
    Object.assign(last,{grade,status});
    const audit=check();
    assert(audit.rows[0].met);
    assert(!audit.met && !audit.needsSetup);
    assert.equal(audit.rows[3].left,3);
  }
  p.targets.degree.second="";
  assert(check().needsSetup && !check().met);
});

test("단수심화, 전공 미정, 직접 설정 및 트랙 필수 과목 점검",()=>{
  const audit=patch=>P.graduation(P.progress(A.validate(profile(patch))));
  const solo=audit({targets:{degree:{mode:"solo",second:""}}});
  assert.deepEqual(solo.rows.map(r=>r.target),[130,58,60]);
  assert(audit({major:"",track:null}).needsSetup);
  assert(audit({targets:{degree:{mode:"manual",second:""}}}).needsSetup);
  const [track]=audit({major:"biz",track:4,courses:[
    course("미시경제학",{area:"biz:경제학"}),course("경제수학",{area:"biz:경제학",grade:"NP"})
  ]}).tracks;
  assert(!track.missing.includes("미시경제학"));
  assert(track.missing.includes("경제수학"));
});
