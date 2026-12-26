import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const code=["data","academic","planner","transcript"].map(n=>readFileSync(new URL(n+".js",import.meta.url),"utf8")).join("\n");
const {Transcript:T,Academic:A}=new Function(code+";return {Transcript,Academic}")();
const profile={admissionYear:2022,semesters:4,major:"csee",track:3,total:130,version:1,targets:{},courses:[]};
const header="이수구분   과목코드   과목명   학점 분반   담당교수   재이수 _ 성적   평점   세부성적";

test("성적조회 표의 분반, 교수, 재이수, 평점과 과목명 끝의 숫자를 구분",()=>{
  const rows=T.parse([header,
    "전공선택 ECE12345 예시 실습 2 3 01 담당자 재이수 AO 4 선택",
    "교양선택필수 GEK31234 예시 교양 2 03 Guest Teacher A+ 45 선택",
    "교양필수 GEK43210 실습(한국어) 1 0 01 재이수 P 0 선택",
    "교양필수 GEK54321 실습2 .5 01 P 0 선택",
    "교양필수 GEK54322 실습3 1 01 담당자 ㅅ0 4 선택"
  ].join("\n"),profile,[,,,,,"anything AO 4 MEH"]);
  assert.deepEqual(rows.map(r=>[r.name,r.credits,r.grade,r.area]),[
    ["예시 실습 2","3","A0","csee:컴퓨터공학"],["예시 교양","2","A+","general"],
    ["실습(한국어) 1","0","P","general"],["실습2","0.5","P","general"],["실습3","1","A0","general"]
  ]);
  const {courses}=T.merge(profile,rows.map(r=>({...r,term:"1"})));
  assert.equal(A.sum(courses),6.5);
  assert.deepEqual(A.average(courses),{value:"4.17",credits:6,count:3});
  assert.deepEqual(Object.keys(courses[0]).sort(),["area","credits","grade","name","status","term"]);
});

test("학기별 제목, 요약 제외, 영문명과 미이수 처리",()=>{
  const rows=T.parse("2024학년도 1학기\n성명 예시\n교양 Calculus 1 3 B0\n전공필수 자료구조 3 F\n총학점 6 A+\n2024년 2학기\n교양 체육 1 NP",profile);
  assert.deepEqual(rows.map(r=>[r.semester,r.name,r.grade]),[
    ["2024년 1학기","Calculus 1","B0"],["2024년 1학기","자료구조","F"],["2024년 2학기","체육","NP"]
  ]);
});

test("성적을 못 읽은 행은 검토용으로 유지하고 저장을 차단",()=>{
  const [row]=T.parse(header+"\n교양필수 GEK12345 가상과목 1 01 담당자 ? 0 선택",profile);
  assert.equal(row.grade,"");
  assert.throws(()=>T.merge(profile,[{...row,term:1}]),/확인/);
  for(const patch of [{term:"0"},{grade:"?"},{area:""},{credits:""},{credits:"0.3"}]){
    assert.throws(()=>T.merge(profile,[{...row,term:1,grade:"P",...patch}]));
  }
});

test("기존 계획 전환과 중복 거부는 원본을 수정하지 않음",()=>{
  const planned={name:"데이터구조",area:"csee:컴퓨터공학",term:5,grade:"",credits:3,status:"planned"};
  const p={...profile,courses:[planned]};
  const row={...planned,name:"데이타 구조",term:3,grade:"B+"};
  assert.throws(()=>T.merge(p,[row,{...row,name:"데이터구조"}]),/두 번/);
  assert.throws(()=>T.merge(p,[]),/선택/);
  const result=T.merge(p,[row]);
  assert.equal(result.updated,1);
  assert.deepEqual(result.courses,[{...row,status:"done"}]);
  assert.equal(p.courses[0].status,"planned");
});

test("다른 높이의 영문 OCR 결과로 성적을 채우지 않음",()=>{
  const band=y=>"4\t1\t1\t1\t1\t0\t12\t"+y+"\t50\t24";
  const first={text:"test\n",tsv:band(100)};
  const word="5\t1\t1\t1\t1\t1\t12\t100\t50\t24\t90\tB0";
  assert.equal(T.aligned(first,{tsv:band(101)+"\n"+word})[0],"B0");
  assert.equal(T.aligned(first,{tsv:band(155)+"\n"+word})[0],"");
});
