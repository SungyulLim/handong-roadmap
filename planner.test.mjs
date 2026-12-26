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
