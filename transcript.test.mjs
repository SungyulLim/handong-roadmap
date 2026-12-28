import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const code=["data","academic","planner","transcript","importer"].map(n=>readFileSync(new URL(n+".js",import.meta.url),"utf8")).join("\n");
const {Transcript:T,Academic:A,GradeImport:G}=new Function(code+";return {Transcript,Academic,GradeImport}")();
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
  assert.deepEqual(A.average(courses),{value:"4.16",credits:6,count:3});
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

const termHeader="과목코드  과목명  이수구분  학점  성적  평점  재이수  비고";
test("학기별 표의 빈 비고, 잘못 읽은 성적, P와 평점 절사",()=>{
  const text=["2024-1 학기 성적",termHeader,
    "ABC10001  첫 과목  교양선택필수  3  다  2.5",
    "ABC10002  둘째  교양필수  3  A+  45",
    "ABC10003  Test Course 2  교양필수  2  8+  3.5",
    "ABC10004  넷째  교양선택  3  AO  4",
    "ABC10005  실습  교양필수  .5  Pp  0",
    "ABC10006  봉사  교양필수  0  일  0",
    "ABC10007  선택  교양필수  4  P  0"
  ].join("\n");
  const rows=T.parse(text,profile,{7:"ABC10006 example 0 Pp 0"});
  assert.deepEqual(rows.map(r=>r.grade),["C+","A+","B+","A0","P","P","P"]);
  const {courses}=T.merge(profile,rows.map(r=>({...r,term:1})));
  assert.equal(A.sum(courses),15.5);
  assert.deepEqual(A.average(courses),{value:"3.63",credits:11,count:4});
});

test("0점만 남거나 등급이 평점과 모순되면 검토 전 저장하지 않음",()=>{
  const rows=T.parse([termHeader,"ABC10010  실험  교양필수  1  ?  0","ABC10011  실험2  교양필수  3  A0  2.5"].join("\n"),profile);
  assert.deepEqual(rows.map(r=>r.grade),["",""]);
  assert.throws(()=>T.merge(profile,rows.map(r=>({...r,term:3}))),/확인/);
});

test("학점 칸의 분리된 소수점만 복원하고 일반 5학점은 유지",()=>{
  const first={text:"학점\n실습 5  교양필수  5  P  0",tsv:"4\n5\t1\t1\t1\t1\t1\t10\t2\t12\t10\t90\t학점\n4\n5\t1\t1\t1\t2\t1\t12\t25\t8\t10\t85\t5"};
  const data=new Uint8Array(13*10*4).fill(255);
  const canvas={getContext:()=>({getImageData:()=>({data})})};
  for(let y=0;y<10;y++) data[(13*y+8)*4]=0;
  assert.equal(G.restoreDecimals(first,canvas),first.text);
  data[(13*9+5)*4]=data[(13*8+5)*4]=0;
  assert.equal(G.restoreDecimals(first,canvas),"학점\n실습 5  교양필수  .5  P  0");
});

test("졸업심사 영역별 표에서 학기, 과목명 숫자, 0·0.5학점과 영문 성적을 분리",()=>{
  const heading="구분 연도 학기 과목코드 과목명 학점(설계) 성적 비고";
  const rows=T.parse([heading,"교필 _ 2022 1 66<10001 _ 실습(한국어) 1 0 p",
    "교선필 2023 2 GEK91001 예시 과목 2 8+","합계 : 2 학점","인성및리더십",heading,
    "교필 2022 1 GEK91002 훈련1 0.5 P","교선필 2023 4 GEK91003 봉사2 1 P",
    "교선필 2026 3 GCS91004 English Reading and Composition 3 AO","합계 : 4.5 학점"
  ].join("\n"),profile,["","x 2022 1 GEK10001 test 1 0 P","x 2023 2 GEK91001 test 2 B+"]);
  assert.deepEqual(rows.map(r=>[r.semester,r.name,r.credits,r.grade]),[
    ["2022년 1학기","실습(한국어) 1","0","P"],["2023년 2학기","예시 과목","2","B+"],
    ["2022년 1학기","훈련1","0.5","P"],["2023년 4학기","봉사2","1","P"],
    ["2026년 3학기","English Reading and Composition","3","A0"]]);
  assert.ok(rows.every(r=>r.area==="general"));
  assert.equal(rows[0].code,"GEK10001");
});

test("셀 위치로 오독된 학기·코드와 소수점을 복구하고 OCR에서 사라진 행도 검토용으로 유지",()=>{
  const bands=[20,53,86,119].map(y=>({y,width:1000,left:0}));
  const cells=(y,values)=>values.map((v,i)=>[5,1,1,1,1,i+1,[30,90,150,238,400,690,750][i]-5,y-5,10,10,90,v].join("\t")).join("\n");
  const first={tsv:[cells(20,["교필","2022","ㅣ","GEKIO009","실습 1","05","P"]),
    cells(53,["교선","2023","2","깨짐","교양 예시","3","8+"]),
    cells(119,["교선","2024","?","GEK91007","과목명","2","A0"])].join("\n")};
  const second={tsv:cells(53,["","2023","2","GEK91001","","3","B+"])};
  const rows=T.historyGrid(bands,first,second,profile);
  assert.equal(rows.length,4);
  assert.equal(rows[0].semester,"2022년 1학기");
  assert.equal(rows[0].code,"GEK10009");
  assert.equal(rows[0].credits,"0.5");
  assert.equal(rows[1].name,"교양 예시");
  assert.equal(rows[1].grade,"B+");
  assert.equal(rows[2].review,true);
  assert.equal(rows[2].name,"");
  assert.equal(rows[3].review,true);
  assert.notEqual(rows[2].semester,rows[3].semester);
  assert.deepEqual(T.historyGrid(bands,{tsv:""},{tsv:""},profile),[]);
});

test("원본 성적 칸을 3배 확대하고 실패하면 전처리 표에서 재시도",async()=>{
  const draws=[],cell={getContext:()=>({drawImage:(...args)=>draws.push(args)})};
  const band={left:10,width:1000,y:100},img={naturalWidth:510},table={width:1020};
  const read=async(...texts)=>G.readGradeCell(cell,band,img,table,async()=>texts.shift());
  assert.equal(await read("AO\n"),"A0");
  assert.deepEqual(draws[0],[img,368,44,24,12,0,0,72,36]);
  assert.equal(await read("3","p"),"P");
  assert.deepEqual(draws[2],[table,737,88,47,24,0,0,47,24]);
  assert.equal(await read("AQ","3"),"");
});

test("성적 보완은 해당 행만 적용하며 서로 다른 등급이면 자동 확정하지 않음",()=>{
  const bands=[20,53,86].map(y=>({y,width:1000,left:0}));
  const tsv=bands.flatMap(({y},j)=>["교필","2023","1","GEK9100"+j,"실습"+j,"2",["AQ","3","B+"][j]]
    .map((v,i)=>[5,1,1,1,1,i+1,[30,90,150,238,400,690,750][i]-5,y-5,10,10,90,v].join("\t"))).join("\n");
  const rows=T.historyGrid(bands,{tsv},{tsv},profile,["A0","P","A+"]);
  assert.deepEqual(rows.map(r=>[r.grade,r.review]),[["A0",false],["P",false],["",true]]);
});
