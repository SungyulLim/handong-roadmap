// HISNet 「개설시간표」 다운로드 파일(.xls 확장자의 EUC-KR HTML)을 앱에서 쓰는 offerings.js로 바꾼다.
// 사용법: node build-offerings.mjs 개설시간표.xls
// 저장소와 사이트가 공개되어 있으므로 담당 교수, 강의실, 정원은 일부러 옮기지 않는다.
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";

const input=process.argv[2];
if(!input) throw new Error("사용법: node build-offerings.mjs <개설시간표.xls>");
const html=new TextDecoder("euc-kr").decode(readFileSync(input));
// 파일 본문에는 학기 표시가 없고 강의계획서 링크에만 연도와 학기가 있다.
const terms=new Set([...html.matchAll(/kang_yy=(\d{4})&kang_hakgi=(\d)/g)].map(m=>m[1]+"-"+m[2]));
if(terms.size!==1) throw new Error("학기를 하나로 확인할 수 없습니다: "+[...terms]);

const text=s=>s.replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
const [head,...body]=html.split(/<tr\b[^>]*>/i).slice(1)
  .map(tr=>[...tr.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>m[1].split(/<br\s*\/?>/i).map(text)));
if(head.length!==16 || head[1][0]!=="과목코드" || !head[6][0].startsWith("시간")) throw new Error("표 양식이 바뀌었습니다.");

const courses=new Map(), seen=new Set(), instructors={};
const term=[...terms][0];
body.forEach((c,i)=>{
  if(c.length!==16) throw new Error(`${i+2}행의 열 수가 다릅니다.`);
  const flat=n=>c[n].join(" ").trim();
  const code=flat(1), section=flat(2), credits=Number(flat(4)), id=code+"-"+section;
  if(!/^[A-Z]{3}\d{5}$/.test(code) || !/^\d{2}$/.test(section) || !Number.isFinite(credits) || seen.has(id)) throw new Error("과목 확인 필요: "+id);
  seen.add(id);
  if(head[5][0]!=="개설정보" || c[5].length>2) throw new Error("개설정보 양식 확인 필요: "+id);
  const teacher=(c[5][1]||"").replace(/\s*외\s*(\d+)명$/, " 외 $1명");
  if(teacher && !/^(미정|미배정|TBA|-)$/.test(teacher)) instructors[id]=teacher;
  // 둘째 줄의 영문 시간은 원본에서 잘려 있으므로 첫 줄의 한글 시간만 쓴다.
  const slots=c[6][0].replace(/[,\s]/g,"");
  if(!/^([월화수목금토]([1-9]|10))*$/.test(slots)) throw new Error(`${id} 시간 해석 실패: ${slots}`);
  const info=[code,c[3][0],c[3].slice(1).join(" ").trim().replace(/^\(\s*|\s*\)$/g,""),credits,flat(11),c[5][0].replace(/\s*주간$/,"")];
  if(!courses.has(code)) courses.set(code,[...info,[]]);
  const course=courses.get(code);
  if([1,3,4].some(n=>course[n]!==info[n])) throw new Error("분반마다 과목 정보가 다릅니다: "+id);
  course[6].push([section,slots,parseInt(flat(10))||0]);
});
// 이 파일은 공개하지 않는다. Firestore의 해당 학기 문서에만 등록한다.
if(process.argv.includes("--instructors")){
  const dir=new URL(".private/",import.meta.url);
  mkdirSync(dir,{recursive:true,mode:0o700});
  writeFileSync(new URL(`instructors-${term}.json`,dir),JSON.stringify(instructors),{mode:0o600});
  console.log(`담당 교수 정보 ${Object.keys(instructors).length}개 분반`);
}
writeFileSync(new URL("offerings.js",import.meta.url),
`// HISNet 「개설시간표」에서 build-offerings.mjs로 만든 자료. 직접 고치지 않는다.
// [과목코드, 과목명, 영문명, 학점, 교양 영역, 개설 학부, [[분반, 요일·교시, 영어강의 %], ...]]
const OFFERINGS={term:"${[...terms][0]}",courses:[
${[...courses.values()].map(c=>JSON.stringify(c)).join(",\n")}
]};
`);
console.log(`${[...terms][0]}: ${courses.size}개 과목, ${seen.size}개 분반`);
