# 한동 전공 로드맵: 프로젝트 안내

이 문서는 코드를 수정하는 에이전트(Codex 등)와 개발자를 위한 안내입니다. 답변과 화면 문구는 한국어로 씁니다.

## 1. 개요

- 한동대학교 학생이 **전공 → 트랙** 순서로 고르면 **학기별 추천 과목**을 보여 주는 한 페이지 웹사이트입니다.
- 12개 학부, 65개 트랙이 들어 있습니다.
- 순수 HTML/CSS/JavaScript입니다. 프레임워크, 패키지 설치, 빌드 과정이 없습니다.
- Vercel에 정적 사이트로 배포할 예정입니다.
- 과목 자료의 출처는 한동대학교 대학일자리플러스센터 「전공별 로드맵」 PDF입니다. 학교의 공식 페이지가 아닙니다.

## 2. 파일

| 파일 | 역할 |
| --- | --- |
| `index.html` | 고정된 화면 구조와 문구. 목록이 들어갈 자리는 비어 있음 |
| `style.css` | 디자인 전체. 색과 글꼴은 맨 위 `:root` 변수 |
| `data.js` | 전공·트랙·과목 데이터. 전역 상수 `MAJORS`와 도우미 함수 `S` |
| `curriculum.js` | 교양 과목의 졸업심사 영역, 공학인증 과목군, 전공필수 목록과 전공 수강편람의 시간표 추천 기준. 전역 상수 `CURRICULUM` |
| `graduation.js` | 영역별 졸업 요건 판정. 전역 상수 `Graduation` |
| `app.js` | 선택 상태, 화면 그리기, 주소(hash) 처리 |
| `academic.js`, `planner.js` | 학업 기록 검증, 평점 계산, 학번별 학점과 트랙 추천 |
| `account.js`, `firebase-client.js` | 개인 로드맵, 수강 기록, Google 인증과 Firestore 저장 |
| `offerings.js` | 개설 과목과 분반 시간. `build-offerings.mjs`가 만들며 직접 고치지 않음. 전역 상수 `OFFERINGS` |
| `timetable.js`, `timetable-view.js` | 시간 계산·겹침·추천(`Timetable`)과 나의 시간표 화면(`TimetableView`) |
| `server.mjs` | 로컬 서버 및 공개 파일 목록 |
| `transcript.js`, `importer.js` | 성적표 행 해석, 브라우저 사진 인식, 검토 및 일괄 등록 |
| `ocr/` | 자체 제공하는 Tesseract.js, 워커, 코어, 한글·영문 모델과 라이선스 |
| `planner.test.mjs`, `transcript.test.mjs`, `graduation.test.mjs`, `timetable.test.mjs` | 학점, 추천, 성적표, 졸업 요건, 시간표 회귀 검사 |

개인 로드맵은 `node server.mjs`로 실행하고 `node --test *.test.mjs`로 계산 결과를 검사합니다. 브라우저 파일은 data → curriculum → offerings → academic → planner → graduation → timetable → firebase-client → app → transcript → importer → timetable-view → account 순으로 불러옵니다. Firebase 인증과 저장에는 인터넷 연결이 필요합니다.

수강편람 자료는 `curriculum.js`의 `CURRICULUM.handbook`에서 관리합니다. 과목코드별로 `before`는 선이수, `together`는 기이수 또는 병수, `prefer`는 권장 조건입니다. 과목명을 `|`로 나누면 모두 필요하고 `/`로 나누면 하나를 선택합니다. 학번·전공별 분기는 `timetable.js`의 `handbook()`에서 확인합니다. 편람을 갱신하면 기준 학기와 과목코드, 개설시간표와의 대응을 함께 점검하세요.

기존 사용자 문서의 `targets`에 `degree`(이수 방식 mode, 2전공 트랙 코드 second)와 `general`(교양 목표)을 저장합니다. 과목의 `retryTerm`은 F·NP 재수강 계획이 있을 때만 사용합니다. 과목의 선택 필드 `category`(직접 지정한 교양 세부 영역), `design`(전공 설계학점), `english`(100% 영어강의)와 `targets.audit`(사용자가 확인한 EAP 면제 `eap`, 졸업영어 `exam`, 학부 추가 요건 `extra`)은 졸업 요건 판정에만 씁니다. `targets.timetable`에는 나의 시간표를 `{tables:[{name,term,items}],active,ratings?}`로 저장합니다. 항목은 개설 분반 `{id:"과목코드-분반",memo?}` 또는 직접 추가한 일정 `{name,days,start,end,memo?}`입니다. Firestore는 배열 안의 배열을 저장하지 못하고 규칙이 최상위 필드를 제한하므로 이 형식을 유지합니다. `ratings`는 사용자가 직접 적은 `{"과목코드-분반":점수}`이며 에브리타임에서 수집하지 않습니다. 저장소와 사이트가 공개되어 있으므로 `offerings.js`에 교수명과 강의실을 넣지 않습니다. 담당 교수는 인증된 한동 계정만 읽을 수 있는 Firestore 문서 `sectionInstructors/{학기}`의 `sections` JSON 문자열에서 분반 ID로 찾습니다. 트랙의 선택 속성 `requires`는 원본 유의점에 명시된 선수과목만 연결합니다. 학점 자료의 출처와 적용 범위는 README에 기록합니다.
| `README.md` | 사람을 위한 짧은 사용법과 배포 방법 |

- `index.html`은 `data.js`를 먼저, `app.js`를 나중에 불러옵니다. 이 순서를 바꾸면 동작하지 않습니다.
- `file://`로 열어도 동작해야 합니다. 그래서 `type="module"`과 `fetch()`를 쓰지 않습니다.
- 외부에서 불러오는 것은 Google Fonts(Anton, Black Han Sans, Noto Sans KR)뿐입니다.

성적표는 HTTP(S)에서 사진을 선택할 때만 같은 출처의 인식 도구를 불러옵니다. 이미지와 인식 원문을 저장소나 로그에 남기지 않습니다. 회귀 검사는 가상 데이터로 작성합니다.

## 3. 화면 흐름

| 순서 | 요소 | 바탕 | 보이는 때 |
| --- | --- | --- | --- |
| 1 | `#top` 첫 화면(제목, 계단 그림, 안내) | 흰색 | 항상 |
| 2 | `#majors` 전공 목록 | 검정 | 항상 |
| 3 | `#tracks` 트랙 목록 | 흰색 | 전공을 고른 뒤 |
| 4 | `#road` 학년별 계단 카드와 학기별 과목 | 검정 | 트랙을 고른 뒤 |
| 5 | `#detail` 추천 교양, 자격증, 직무, 유의점 | 흰색 | 트랙을 고른 뒤 |
| 6 | `footer` 출처 | 검정 | 항상 |

화면 오른쪽의 고정 버튼 `#menu-btn`은 전공 메뉴(`<dialog id="menu">`)를 엽니다.

## 4. app.js 동작

- 상태는 두 변수뿐입니다. `major`는 전공 `id`, `track`은 트랙 번호(0부터)이고, 고르지 않았으면 `null`입니다.
- 상태를 바꾼 뒤에는 `render()` → `setHash()` → `goTo()` 순서로 호출합니다.
- 클릭은 `document`에 건 리스너 하나가 `data-major`, `data-track`, `data-go` 속성을 보고 처리합니다.
- 주소 형식: `#csee`는 학부, `#csee-4`는 그 학부의 **네 번째** 트랙입니다. 주소의 번호는 1부터, `track` 변수는 0부터 셉니다.
- 뒤로 가기와 주소 직접 입력은 `fromHash()`가 처리합니다.
- 데이터 문자열을 `innerHTML`에 넣을 때는 반드시 `esc()`를 거칩니다.

## 5. data.js 형식

```js
{ id: "csee",                 // 주소에 쓰임. 영문 소문자만 가능
  name: "AI컴퓨터전자공학부",
  undated: true,              // 선택. 원본에 연도가 없다는 안내를 하단에 표시
  tracks: [ {
    name: "임베디드/IoT",     // 필수
    group: "전자공학",        // 필수. 트랙 목록을 묶는 이름
    years: S("1-1", "1-2", "2-1", "2-2", "3-1", "3-2", "4-1", "4-2"),  // 필수
    ga: "추천 교양",          // 이하 선택. 없으면 해당 칸이 표시되지 않음
    cert: "추천 자격증",
    job: "직무",
    note: "이수할 때 확인할 점",
    noSem: "학기 구분이 없는 이유 안내",
    extra: [["여름 계절학기", "과목"]]   // 계절학기
  } ] }
```

과목 문자열 규칙:

- 과목은 `|`로 구분합니다. 쉼표는 과목명 안에 쓰일 수 있어 구분자로 쓰지 않습니다(예: `건축, 도시계획법규`).
- 끝에 `*`를 붙이면 화면에 "필수"로 표시됩니다.
- 빈 문자열 `""`은 "추천 과목 없음"으로 표시됩니다.
- `S(...)`는 1학년 1학기부터 4학년 2학기까지 8개를 받아 학년 카드 4개를 만듭니다.

학기 구분이 다른 트랙은 `S` 대신 카드를 직접 적습니다.

```js
years: [ { y: "2·3", rows: [["학기 구분 없음", "교육심리|기독교교육철학"]] } ]
```

`y`가 숫자(또는 `2·3`)이면 큰 숫자 카드, 글자이면 글자 카드가 됩니다.

원본에 학기 구분이 없어 직접 적은 트랙:

| 전공 `id` | 트랙 | 구분 기준 |
| --- | --- | --- |
| `ai` | AI융합 ACE 트랙 | 역량 4개 |
| `ai` | 경영경제-AI융합 | 학년 + 경영학/경제학 |
| `convergence` | 글로벌한국학 한국언어문화 | 학년 + 영역 |
| `convergence` | TEP 기독교사 특화 프로그램 | 2·3학년만 학기 없음 |
| `design` | 제품디자인 | 1학년만 학기 없음 |

`biz`의 비즈니스 애널리틱스는 학기 구분이 있지만, 학기마다 경영·컴공·ICT융합으로 나뉘어 직접 적었습니다.

주의할 점:

- `welfare`, `design`, `life`는 배열에 `.map()`을 적용해 공통 `note`를 붙입니다. 이 안의 트랙에 `note`를 따로 적어도 덮어씌워집니다.
- `welfare`의 트랙은 `[이름, 과목 8개, ga, cert, job]` 순서의 배열로 적혀 있습니다.
- 트랙 순서를 바꾸거나 중간에 끼워 넣으면 이미 공유된 `#csee-4` 같은 링크가 다른 트랙을 가리킵니다. 새 트랙은 맨 뒤에 추가합니다.

## 6. 데이터 원칙

- 과목명과 학기는 원본 PDF를 화면으로 확인해 옮긴 값입니다. **추측으로 과목을 추가하거나 학기를 배정하지 않습니다.** 근거가 없으면 사용자에게 확인합니다.
- 같은 과목이 1·2학기에 모두 나오는 것은 원본 그대로이며 중복 오류가 아닙니다.
- `데이타구조`, `알고리듬분석`은 학교의 공식 표기이므로 고치지 않습니다.
- 명백한 원본 오타만 바로잡았습니다(예: `Suvey` → `Survey`, `스마스` → `스마트`, `미적방정식` → `미분방정식`).
- 법학부의 국제법률, 국제행정, 법무/인사/노무는 원본이 1학년 과목 하나를 두 학기에 걸쳐 적어, 양쪽 학기에 같은 과목을 넣고 `note`로 알렸습니다.
- 하단의 출처와 "학교의 공식 페이지가 아닙니다" 문구는 유지합니다.

## 7. 디자인 원칙

흑백 편집 디자인 느낌이 핵심입니다.

- 색은 `--ink`(#050505), `--paper`(#f6f6f6)와 회색만 씁니다. 포인트 색을 넣지 않습니다.
- 검은 바탕과 흰 패널이 번갈아 나옵니다.
- 모서리는 각지게 두고 그림자를 쓰지 않습니다.
- 큰 영문과 숫자는 Anton, 한글 제목은 Black Han Sans, 본문은 Noto Sans KR입니다.
- 로드맵은 1학년이 가장 낮고 4학년이 가장 높은 계단 배치입니다. 높이 차이는 `.road`의 `--step`과 카드의 `--down`으로 정합니다.
- 카드의 큰 숫자가 가장자리에서 잘리는 것은 의도한 디자인입니다.
- 참고한 이미지의 브랜드명(HAUS)과 사진은 쓰지 않습니다.

반응형 기준:

| 너비 | 로드맵 배치 |
| --- | --- |
| 861px 이상 | 4열 계단. 트랙 제목은 왼쪽 위 빈 공간에 `absolute`로 배치 |
| 561–860px | 2열 |
| 560px 이하 | 한 줄에 숫자 카드와 과목 목록 |

넓은 화면에서 트랙 제목이나 `noSem` 문구가 길어지면 1·2학년 카드와 겹칠 수 있으니 확인합니다.

접근성: 키보드 포커스 표시, `aria-pressed`, 제목으로의 포커스 이동, `prefers-reduced-motion` 처리를 유지합니다.

## 8. 실행과 확인

```bash
python3 -m http.server 8000    # http://localhost:8000
```

`data.js`를 고친 뒤에는 아래로 형식을 검사합니다. 정상이면 `12개 학부, 65개 트랙`이 나옵니다.

```bash
node -e '
const M = new Function(require("fs").readFileSync("data.js", "utf8") + ";return MAJORS")();
let n = 0;
for (const m of M) for (const t of m.tracks) {
  n++;
  if (!/^[a-z]+$/.test(m.id) || !t.name || !t.group || !t.years?.length) console.log("항목 누락:", m.id, t.name);
  for (const y of t.years) for (const [label, list] of y.rows)
    if (list && list.split("|").some(c => !c.trim())) console.log("빈 과목:", t.name, y.y, label);
}
console.log(`${M.length}개 학부, ${n}개 트랙`);
'
node --check app.js
```

화면을 고친 뒤에는 다음을 확인합니다.

1. 1440px, 800px, 390px 너비에서 가로 스크롤이 생기지 않는다.
2. `#csee-4`(긴 제목), `#ai-3`(글자 카드), `#convergence-3`(2·3학년), `#biz-2`(항목이 많음), `#comm-4`(계절학기)가 정상으로 보인다.
3. 전공 선택, 트랙 선택, 뒤로 가기, 메뉴 버튼이 동작한다.
4. 브라우저 콘솔에 오류가 없다.

## 9. 배포

```bash
npx vercel          # 미리보기
npx vercel --prod   # 실제 배포
```

GitHub 연동 시 Framework Preset은 `Other`, Build Command와 Output Directory는 비워 둡니다. 사용자가 요청하기 전에는 배포하지 않습니다.

## 10. 작업 규칙

- 요청받은 부분만 고치고, 프레임워크나 빌드 도구로 옮기는 일은 먼저 확인을 받습니다.
- 로드맵 과목 수정은 `data.js`, 졸업심사 영역별 과목 수정은 `curriculum.js`에서만 합니다. `app.js`에 과목명을 직접 쓰지 않습니다.
- 파일 구조나 데이터 형식을 바꾸면 이 문서와 `README.md`도 함께 고칩니다.
