// 개설시간표(offerings.js)의 시간 계산, 겹침 확인, 추천 시간표. 화면은 timetable-view.js가 맡는다.
const Timetable = (() => {
  const DAYS="월화수목금토";
  // 2026-2 학사운영안내의 교시. 수요일은 1~3교시가 30분 빠르다. 토요일은 자료가 없어 평일과 같게 본다.
  const starts=[540,630,720,810,900,990,1080,1170,1260,1350], LENGTH=75;
  const startOf=(day,period)=>starts[period-1]-(day==="수" && period<=3?30:0);
  // 같은 요일의 연속 교시는 한 블록으로 합친다.
  function blocks(slots){
    const list=[...slots.matchAll(/([월화수목금토])(\d{1,2})/g)].map(m=>[m[1],+m[2]])
      .sort((a,b)=>DAYS.indexOf(a[0])-DAYS.indexOf(b[0]) || a[1]-b[1]);
    const result=[];
    for(const [day,period] of list){
      const last=result.at(-1), start=startOf(day,period);
      if(last?.day===day && last.period===period-1){last.end=start+LENGTH;last.period=period}
      else result.push({day,start,end:start+LENGTH,period});
    }
    return result.map(({day,start,end})=>({day,start,end}));
  }
  // 요일마다 한 비트가 한 교시다. 수요일 시각 차이와 여러 교시를 묶은 수업도 교시 번호로 센다.
  function periods(slots){
    const days={};
    for(const [,day,n] of slots.matchAll(/([월화수목금토])(10|[1-9])/g))
      days[day]=(days[day]||0) | (1 << (+n-1));
    return Object.entries(days);
  }
  // 4교시가 연속된 구간의 시작점들. 기존 연강을 늘리거나 새로 만드는 조합만 거른다.
  const longRuns=mask=>mask & (mask>>1) & (mask>>2) & (mask>>3);
  const lunchMask=(1<<2)|(1<<3); // 3·4교시
  const noLunch=mask=>(mask & lunchMask)===lunchMask;
  function conflictsWithLimits(days,day,mask,limits){
    // 새로 담는 분반의 모든 요일을 검사한다. 기존 시간표의 1교시는 그대로 둔다.
    if(limits.skipFirst && (mask & 1)) return true;
    const before=days[day]||0, after=before|mask;
    if(limits.capRuns && longRuns(after)!==longRuns(before)) return true;
    const personal=limits.personal[day]||0;
    return limits.keepLunch && noLunch(after|personal) && !noLunch(before|personal);
  }
  const courses=OFFERINGS.courses.map(([code,name,en,credits,area,dept,list])=>{
    const c={code,name,en,credits,area,dept};
    c.sections=list.map(([no,slots,english])=>({id:code+"-"+no,no,slots,english,periods:periods(slots),blocks:blocks(slots),course:c}));
    return c;
  });
  const sections=new Map(courses.flatMap(c=>c.sections.map(s=>[s.id,s])));

  /* ---------- 저장 형식 ---------- */
  // Firestore는 배열 안의 배열을 저장하지 못하므로 직접 추가한 일정은 요일을 한 문자열로 적는다.
  const MAX_TABLES=8, MAX_ITEMS=40, MAX_RATINGS=300;
  const str=(s,max,min=0)=>typeof s==="string" && s.length<=max && s.trim().length>=min;
  const only=(o,keys)=>!!o && typeof o==="object" && !Array.isArray(o) && Object.keys(o).every(k=>keys.includes(k));
  const minute=n=>Number.isInteger(n) && n>=0 && n<=1440;
  function validItem(i){
    if(i?.memo!==undefined && !str(i.memo,60,1)) return false;
    if(i?.id!==undefined) return only(i,["id","memo"]) && /^[A-Z]{3}\d{5}-\d{2}$/.test(i.id);
    return only(i,["name","days","start","end","memo"]) && str(i.name,60,1) && /^[월화수목금토]{1,6}$/.test(i.days)
      && new Set(i.days).size===i.days.length && minute(i.start) && minute(i.end) && i.end-i.start>=10;
  }
  // 사용자가 에브리타임 등에서 보고 직접 적은 분반별 강의평 점수
  const score=n=>typeof n==="number" && n>=0.5 && n<=5;
  const validRatings=r=>!!r && typeof r==="object" && !Array.isArray(r) && Object.keys(r).length<=MAX_RATINGS
    && Object.entries(r).every(([id,n])=>/^[A-Z]{3}\d{5}-\d{2}$/.test(id) && score(n));
  const valid=v=>only(v,["tables","active","ratings"]) && (v.ratings===undefined || validRatings(v.ratings)) && Array.isArray(v.tables) && v.tables.length>0 && v.tables.length<=MAX_TABLES
    && Number.isInteger(v.active) && v.active>=0 && v.active<v.tables.length
    && v.tables.every(t=>only(t,["name","term","items"]) && str(t.name,30,1) && /^\d{4}-[12]$/.test(t.term)
      && Array.isArray(t.items) && t.items.length<=MAX_ITEMS && t.items.every(validItem));

  // 학기가 지난 시간표의 분반은 현재 자료에 없을 수 있어 section이 비어 있다.
  function resolve(item){
    if(!item.id) return {item,name:item.name,credits:0,blocks:[...item.days].map(day=>({day,start:item.start,end:item.end}))};
    const s=sections.get(item.id);
    return s?{item,section:s,name:s.course.name,credits:s.course.credits,blocks:s.blocks}
      :{item,name:item.id,credits:0,blocks:[],missing:true};
  }
  const overlap=(a,b)=>a.some(x=>b.some(y=>x.day===y.day && x.start<y.end && y.start<x.end));
  // 이미 담은 일정 중 겹치거나 같은 과목인 것을 돌려준다.
  function clash(items,next){
    const n=resolve(next);
    return items.map(resolve).find(o=>overlap(o.blocks,n.blocks)
      || (n.section && o.section?.course===n.section.course)) || null;
  }
  const credits=items=>items.reduce((sum,i)=>sum+resolve(i).credits,0);

  /* ---------- 과목명 대조 ---------- */
  const key=name=>Planner.key(name.normalize("NFKC")).replace(/[^\p{L}\p{N}]/gu,"");
  const book=CURRICULUM.handbook;
  const equivalent=new Map(Object.entries(book.aliases).flatMap(([name,list])=>list.map(n=>[key(n),key(name)])));
  const canonical=name=>equivalent.get(key(name))||key(name);
  const byCode=new Map(courses.map(c=>[c.code,c]));
  // 데이타구조와 Data Structures처럼 언어만 다른 과목을 같은 과목으로 보기 위한 영문 키
  const english=name=>/[가-힣]/.test(name)?"":name.toLowerCase().replace(/^introduction to /,"")
    .replace(/[^a-z0-9]+/g," ").trim().split(" ").map(w=>w.length>3?w.replace(/s$/,""):w).join("");
  const depts={csee:"AI컴퓨터전자",ai:"AI융합",biz:"경영경제",space:"공간환경",intl:"국제어문",law:"법학부",
    welfare:"상담복지",comm:"커뮤니케이션",convergence:"창의융합",life:"생명과학",mech:"기계제어",design:"콘텐츠융합디자인"};
  const inDept=(c,track)=>!!track && c.dept.startsWith(depts[track.major]||"없음");
  const byKey=new Map(), byBase=new Map();
  const put=(map,k,c)=>map.has(k)?map.get(k).push(c):map.set(k,[c]);
  for(const c of courses){
    put(byKey,key(c.name),c);
    if(/\(.*\)$/.test(c.name)) put(byBase,key(c.name.replace(/\(.*\)$/,"")),c);
  }
  // 직업과 진로설계(전산전자)처럼 괄호가 붙은 이름은 같은 학부의 과목일 때만 연결한다.
  function find(name,track){
    if(track?.major==="intl" || track?.major==="law"){
      name=name.replace(/\s*\((?:UIL 전공기초선수과목|한국법 전공기초선수과목|Introduction to Linguistics|Studies in English Grammar|UL)\)$/,"");
    }
    if(track?.major==="ai") name=name.replace(/캡스톤\s*디자인\s*I$/,"캡스톤디자인1");
    if(track?.major==="law" && /^(헌법|형법)1$/.test(name)) name=name.slice(0,-1);
    const exact=byKey.get(key(name))||[];
    // 영문 로드맵 과목은 같은 학부의 개설 영문명과도 대조한다. 다른 학부의 동명 디자인 과목은 제외한다.
    if(track?.major==="design"){
      return exact.find(c=>inDept(c,track)) || courses.find(c=>inDept(c,track) && c.en && canonical(c.en)===canonical(name))
        || exact.find(c=>c.dept==="GLS");
    }
    return exact.find(c=>inDept(c,track)) || exact[0] || (byBase.get(key(name))||[]).find(c=>inDept(c,track));
  }

  // 편람의 조건은 해당 과목코드와 전공에만 적용한다. 미래 계획은 선수 이수의 증거가 아니다.
  function handbook(p,rule,completed){
    const passed=new Set(completed.map(c=>canonical(c.name)));
    for(const c of courses) if(c.en && passed.has(canonical(c.en))) passed.add(canonical(c.name));
    const has=name=>passed.has(canonical(name));
    const missing=list=>(list||"").split("|").filter(n=>n && !n.split("/").some(has));
    const cache=new Map();
    function check(c,track){
      const id=c.code, tag=id+":"+track?.code;
      if(cache.has(tag)) return cache.get(tag);
      const group=track?.group, code=track?.code, year=p.admissionYear;
      let before=book.before[id], prefer=book.prefer[id], priority=false, note="", restriction="";
      // AI컴퓨터전자 4, 6, 18~19쪽. 전자공학의 캡스톤 요건은 컴퓨터공학과 다르다.
      if(id==="ECE30079") before=group==="전자공학"
        ?(year<2017?"공학설계입문|회로이론":"공학설계입문")
        :"공학설계입문|운영체제|컴퓨터구조|데이타구조";
      if(id==="ECE30008" && track===rule.t && group==="컴퓨터공학" && year>=2017) priority=true;
      // AI융합 9, 11, 14쪽. 캡스톤은 분반별 승인 여부를 별도로 확인한다.
      if(["ai-2","ai-3"].includes(code) && ["AIE42002","AIE23007","AIE32003"].includes(id)) before="데이터과학/빅데이터개론";
      if(code==="ai-2" && ["AIE22001","AIE42001","AIE32002"].includes(id)) before="프로그래밍 I";
      if(code==="ai-2" && id==="AIE22003") priority=true;
      if(id==="AIE34002"){
        if(code==="ai-2") before="딥러닝|인터랙티브 비주얼 미디어/인간과 컴퓨터 상호작용/모바일 앱 개발/빅데이터 분석/데이터마이닝 실습";
        if(code==="ai-6") before="기계학습개론|딥러닝";
        note="해당 트랙 캡스톤 사전 허가 확인";
      }
      // 법학 2, 9쪽 및 상담심리사회복지 2~3쪽
      if(group==="국제법" && year>=2015 && id.startsWith("UIL") && id!=="UIL30051") before="Survey of American Law";
      if(id==="UIL50007"){
        if(p.semesters+1<7) restriction="7학기부터 신청 가능";
        note="UIL 책임자 승인 필요";
      }
      // 법학입문은 로드맵 기초 과목이다. 편람 4쪽에는 일괄 신청 제한이 명시되지 않았다.
      if(group==="한국법" && id.startsWith("LAW") && id!=="LAW10004") prefer="법학입문";
      if(id==="UIL50008") note="국제모의재판 대회 출전 확정자만 신청";
      if(group==="한국법" && ["LAW20015","LAW20018","LAW20019"].includes(id)) priority=true;
      if((id==="LAW20017" && year>=2020) || (id==="UIL20013" && year>=2026)) priority=true;
      if(group==="상담심리" && id.startsWith("CSW") && id!=="CSW10003") before="심리학개론";
      if(group==="상담심리" && ["CSW30006","CSW30009","CSW30026","CSW30025"].includes(id)
        && ["상담실습1","심리평가","연구방법론","심리사회통계학"].filter(has).length<2) priority=true;
      // 생명과학 2, 4~5쪽, 기계제어 4쪽, 국제어문 2쪽
      if(group==="생명과학" && (["BFT20002","BFT30001"].includes(id) || id==="BFT20001" && year<2015
        || id==="BFT30004" && year>=2015 || id==="BFT40002" && rule.mode==="solo")) priority=true;
      if(["BFT30059","BFT40055"].includes(id)) note="지도교수 확정 후 학부사무실 신청";
      if(id==="HMM40002" && rule.t?.major==="mech") priority=true;
      if(id==="ISE20088" && year>=2018) priority=true;
      if(id==="CCE40007") note="한국어학·한국어 교육론 영역 이수학점 확인";
      if(id==="CCE42001" || id==="CCE42003") before="교육학개론|교육심리|교육과정 및 평가|기독교교육철학|교육방법 및 교육공학";
      const info={before:missing(before),together:missing(book.together[id]),preferred:missing(prefer),priority,note,restriction};
      cache.set(tag,info);
      return info;
    }
    return {check,has};
  }

  /* ---------- 추천 ---------- */
  const chapel=c=>/^(신앙1|신앙3)$/.test(c.area);
  const training=c=>c.name.startsWith("공동체리더십훈련");
  // 채플 3, Calculus 2처럼 번호로 이어지는 과목의 이름과 번호
  function series(name){
    const m=key(name).match(/^(.*\D)([1-9])$/);
    return m?{base:m[1],n:+m[2]}:null;
  }
  const levelOf=c=>+c.code[3];

  // 보통(3.5점)보다 얼마나 좋은 강의평인지. 점수가 없으면 유불리를 두지 않는다.
  const liking=n=>n===undefined?0:n-3.5;
  const topRating=(c,ratings)=>c.sections.reduce((best,s)=>{
    const n=ratings[s.id];
    return n===undefined || n<=best?best:n;
  },-1);

  // 고른 과목이 모두 들어가는 분반 조합을 찾는다. best면 늦은 시간과 빈 시간이 적은 조합을 고른다.
  function arrange(picked,fixed,periodLimit,best=false,ratings={}){
    const list=picked.map(c=>c.sections).sort((a,b)=>a.length-b.length);
    let answer=null, lowest=Infinity, steps=0;
    function cost(chosen){
      let total=0;
      const all=[...fixed,...chosen.flatMap(s=>s.blocks)];
      for(const s of chosen){
        if(!s.blocks.length) total+=4;
        total-=liking(ratings[s.id])*1.5;
        if(s.english===100 && s.course.sections.some(x=>x.english<100)) total+=0.4;
        for(const b of s.blocks) total+=(b.day==="토"?6:0)+(b.start>=1080?3:0);
      }
      for(const day of DAYS){
        const today=all.filter(b=>b.day===day).sort((a,b)=>a.start-b.start);
        if(today.length) total+=0.5;
        for(let i=1;i<today.length;i++) total+=Math.max(0,today[i].start-today[i-1].end-15)/90;
      }
      return total;
    }
    (function next(i,chosen,busy,days){
      if((!best && answer) || steps++>(best?20000:4000)) return;
      if(i===list.length){
        const value=best?cost(chosen):0;
        if(value<lowest){lowest=value;answer=chosen}
        return;
      }
      for(const s of list[i]){
        if(overlap(s.blocks,busy)) continue;
        let updated=days;
        if(days && s.periods.length){
          if(s.periods.some(([day,mask])=>conflictsWithLimits(days,day,mask,periodLimit))) continue;
          updated={...days};
          for(const [day,mask] of s.periods) updated[day]=(days[day]||0)|mask;
        }
        next(i+1,[...chosen,s],[...busy,...s.blocks],updated);
      }
    })(0,[],fixed,periodLimit?.occupied);
    return answer;
  }

  // 목표 학점을 전공과 교양으로 나눠, 전공은 트랙 추천 과목에서 교양은 부족한 졸업 요건과 트랙 추천 교양에서 고른다.
  // 이미 담은 일정은 그대로 두고 빈 시간에만 넣는다.
  function recommend(p,items=[],limit=18,{allowLongRuns=false,allowNoLunch=false,allowFirstPeriod=false}={}){
    const stats=Planner.progress(p), {rule,completed,plans}=stats, {t,partner}=rule;
    const index=p.semesters+1, half=+OFFERINGS.term.at(-1), year=Math.min(4,Math.ceil(index/2));
    const next=p.semesters*2+1;
    const ratings=p.targets.timetable?.ratings||{};
    // 강의평은 비슷한 순위의 과목끼리만 순서를 바꾼다. 진도 한 학기 차이를 넘지 않게 제한한다.
    const favor=c=>{const n=topRating(c,ratings);return n<0?0:Math.max(-0.6,Math.min(0.6,liking(n)*0.4))};
    const kept=items.map(resolve), fixed=kept.flatMap(k=>k.blocks);
    const occupied={};
    for(const k of kept) for(const [day,mask] of k.section?.periods||[]) occupied[day]=(occupied[day]||0)|mask;
    // 개인 일정도 점심 교시를 차지할 수 있지만 수업 연강에는 포함하지 않는다.
    const personal={};
    for(const k of kept) if(!k.section) for(const {day,start,end} of k.blocks){
      for(const n of [3,4]){
        const from=startOf(day,n);
        if(start<from+LENGTH && end>from) personal[day]=(personal[day]||0)|(1<<(n-1));
      }
    }
    const capRuns=allowLongRuns!==true, keepLunch=allowNoLunch!==true;
    const skipFirst=allowFirstPeriod!==true;
    const periodLimit=capRuns||keepLunch||skipFirst?{occupied,personal,capRuns,keepLunch,skipFirst}:null;
    const existingFirstDays=[...DAYS].filter(day=>occupied[day]&1);
    const existingNoLunchDays=[...DAYS].filter(day=>noLunch(occupied[day]|personal[day]));
    const existingLongDays=Object.keys(occupied).filter(day=>longRuns(occupied[day]));
    const rows=Planner.recommend(p,stats);
    const tracks=[t,partner].filter(Boolean);
    const guide=handbook(p,rule,completed);
    const design=x=>x.major==="design" && partner && tracks.some(t=>t.major!=="design")
      ?book.designCore[x.group]:null;
    // 로드맵과 표기가 다른 과목도 편람의 과목코드로 확인한다. 개설표에 없으면 분반을 만들지 않는다.
    for(const x of tracks){
      const core=design(x);
      for(const [id,name] of Object.entries(core||{})){
        const c=byCode.get(id);
        if(c && !guide.has(name)) rows.unshift({name,names:[c.name],area:x.area,group:x.group,
          source:"2학년 편람 필수",year:2,blocked:[],must:true,course:c});
      }
      if(x.major==="mech" && x===t && byCode.has("HMM40002") && !guide.has("기전융합종합설계")){
        rows.push({name:"기전융합종합설계",names:["기전융합종합설계"],area:x.area,group:x.group,
          source:"기계제어 수강편람",year:4,blocked:[],must:true,course:byCode.get("HMM40002")});
      }
    }
    const generalOnly=c=>c.code==="CSW10003" || c.code==="CSW10005" ||
      c.code==="UIL30051" && p.admissionYear>=2015 || c.code==="LAW10004";
    const roadmap=new Map(), advised=new Map();
    for(const r of rows) for(const name of r.names){
      const track=tracks.find(x=>x.area===r.area), c=r.course||find(name,track);
      // 로드맵에 실린 GLS 기초 교양으로 복수전공의 전공 과목 수를 채우지 않는다.
      if(c && (generalOnly(c) || c.dept==="GLS" && (partner || track.major==="design"))){advised.set(c,track);continue}
      if(c && !roadmap.has(c)) roadmap.set(c,r);
    }
    const plannedAreas=new Map(plans.map(c=>[key(c.name),c.area]));
    const areaOf=c=>generalOnly(c)?"general":plannedAreas.get(key(c.name)) || roadmap.get(c)?.area || tracks.find(x=>inDept(c,x))?.area || (c.area || c.dept==="GLS"?"general":"other");
    const asDone=(c,area=areaOf(c))=>({name:c.name,area,credits:c.credits,term:next,status:"done",grade:"A0"});

    // 다른 학기로 미룬 계획은 이수할 것으로 보고, 이번 학기 계획은 가장 먼저 배치한다.
    const soon=plans.filter(c=>c.term===next || !c.term), later=plans.filter(c=>c.term && c.term!==next);
    const done=[...completed,...later.map(c=>({...c,status:"done",grade:"A0"})),
      ...kept.filter(k=>k.section).map(k=>asDone(k.section.course))];
    const names=new Set(), alias=new Set();
    const note=(name,en="")=>{names.add(canonical(name));for(const e of [english(name),english(en)]) if(e) alias.add(e)};
    done.forEach(c=>note(c.name));
    kept.forEach(k=>k.section && note(k.name,k.section.course.en));
    const taken=c=>guide.has(c.name) || names.has(canonical(c.name)) || alias.has(english(c.name)) || alias.has(english(c.en));
    const fixedCourses=kept.filter(k=>k.section).map(k=>k.section.course);
    const picked=[], reasons=new Map(), rejected=new Set(), planLimits=new Map();
    const trackFor=c=>tracks.find(x=>x.area===areaOf(c)) || tracks.find(x=>inDept(c,x));
    const infoFor=c=>guide.check(c,trackFor(c));
    const missingTogether=info=>info.together.filter(n=>![...fixedCourses,...picked].some(c=>canonical(c.name)===canonical(n)));
    function allowed(c){
      const info=infoFor(c);
      return !info.before.length && !info.restriction && !missingTogether(info).length && ready(c);
    }
    const finished=completed.map(c=>series(canonical(c.name))).filter(Boolean);
    const calculus=completed.some(c=>/^calculus|^수학\d/.test(canonical(c.name)));
    const free=c=>chapel(c) || training(c) || /^사회봉사/.test(c.name);
    const now=new Set(kept.filter(k=>k.section).map(k=>series(k.name)?.base).filter(Boolean));
    // 계획·자동 추천 모두 같은 배치 조건을 사용한다. 이후 학기 계획은 이수 실적이 아니다.
    const labBase=c=>key(c.name).match(/^(.+)실험[12]?$/)?.[1];
    const lectures=completed.map(c=>canonical(c.name));
    function prerequisiteReason(c){
      const s=series(c.name);
      if(s && !free(c)){
        const best=Math.max(0,...finished.filter(f=>f.base===s.base).map(f=>f.n));
        if(s.n<=best) return "이미 같은 단계 이상을 이수했습니다.";
        if(s.n>best+1) return "선이수 필요 · "+c.name.replace(/\d$/,String(s.n-1));
      }
      if(/^(미분방정식과응용|공학수학)$/.test(key(c.name)) && !calculus)
        return "선이수 필요 · Calculus 1 또는 이에 해당하는 수학 과목";
      const lab=labBase(c);
      if(lab){
        const matches=n=>n.startsWith(lab) && !n.includes("실험");
        if(!lectures.some(matches) && ![...fixedCourses,...picked].some(x=>matches(canonical(x.name))))
          return "선이수 또는 같은 학기 수강 필요 · "+c.name.replace(/실험[12]?$/,"").trim();
      }
      return "";
    }
    function ready(c){
      const s=series(c.name);
      return !(s && now.has(s.base)) && !prerequisiteReason(c);
    }

    let load=kept.reduce((n,k)=>n+(k.section && !training(k.section.course)?k.credits:0),0);
    function add(c,reason){
      if(items.length+picked.length>=MAX_ITEMS || rejected.has(c) || !allowed(c)) return false;
      const cost=training(c)?0:c.credits;
      if(load+cost>limit) return false;
      if(!arrange([...picked,c],fixed,periodLimit)){
        if(periodLimit && planned.includes(c)){
          const fits=limits=>arrange([...picked,c],fixed,limits);
          if(fits(null)){
            const only={...periodLimit,skipFirst:false,keepLunch:false,capRuns:false};
            const causes=[];
            if(skipFirst && !fits({...only,skipFirst:true})) causes.push("1교시 제외");
            if(keepLunch && !fits({...only,keepLunch:true})) causes.push("점심시간 확보");
            if(capRuns && !fits({...only,capRuns:true})) causes.push("4연강 이상 제외");
            planLimits.set(c,causes.length?causes.join(" · ")+" 조건으로 보류했습니다.":
              "선택한 시간 조건을 함께 만족하는 분반이 없습니다.");
          }
        }
        rejected.add(c);
        return false;
      }
      picked.push(c);
      const info=infoFor(c);
      reasons.set(c.code,[reason,info.together.length?info.together.join(", ")+" 병수":"",
        info.preferred.length?"권장 선수 미이수 · "+info.preferred.join(", "):"",info.note].filter(Boolean).join(" · "));
      load+=cost;
      done.push(asDone(c));
      note(c.name,c.en);
      const s=series(c.name);
      if(s) now.add(s.base);
      return true;
    }
    const planned=soon.map(plan=>find(plan.name,tracks.find(x=>x.area===plan.area))).filter(Boolean);
    function addPlans(){
      for(const c of planned) if(!taken(c)) add(c,"나의 로드맵 계획");
    }
    addPlans();
    // 병수 조건을 채우는 계획이 뒤에 있어도 원래 순서에 영향받지 않는다.
    addPlans();

    // 과목을 하나 들었다고 가정하고 졸업 요건표를 다시 계산해 실제로 줄어드는 요건을 찾는다.
    const audit=list=>{
      const table=Graduation.build({...p,courses:list});
      return [...table.rows,...table.summary].filter(r=>r.missing && !/^(교양 합계|자유선택|교양$|일반기초교양|1전공|2전공|전공 ·)/.test(r.title));
    };
    function gain(before,c){
      const after=new Map(audit([...done,asDone(c)]).map(r=>[r.title,r]));
      for(const r of before){
        if(r.state!=="fail") continue;
        const a=after.get(r.title);
        if(a && a.missing.join()!==r.missing.join()) return {title:r.title,must:true,short:r.short};
        if(a && a.short<r.short) return {title:r.title,must:false,short:r.short};
      }
      return null;
    }
    // 트랙의 추천 교양. Calculus 2를 권하면 먼저 들어야 하는 Calculus 1도 함께 본다.
    for(const x of tracks) for(const raw of (x.ga||"").split(",").map(n=>n.trim()).filter(Boolean)){
      const name=/^(python|파이썬)(프로그래밍)?$/i.test(raw)?"파이썬 프로그래밍":raw, s=series(name);
      const list=s?Array.from({length:s.n},(_,i)=>s.base+(i+1)):[name];
      for(const n of list){
        const c=find(n,x) || (x.major==="design" && find(n.replace(/\([^)]*\)$/,""),x));
        if(c && !roadmap.has(c) && !advised.has(c)) advised.set(c,x);
      }
    }
    // 전공은 다닌 학기 수가 아니라 트랙에서 이수한 가장 높은 학기의 다음 학기부터 권한다.
    // 4학기 과정까지 들었으면 7학기째여도 5학기 과목이 먼저다. 새 전공은 1학기부터 본다.
    const studied=completed.flatMap(c=>{
      const e=english(c.name);
      // 영어로 들은 과목은 영문명이 같은 한글 과목의 진도로도 인정한다.
      return [c,...(e?courses.filter(x=>english(x.en)===e).map(x=>({...c,name:x.name})):[])];
    });
    const progress=tracks.map(x=>{
      const pace=Planner.trackProgress(x,studied);
      const start=partner && !pace.through;
      const goal=pace.through?pace.through+1:start?1:index;
      return {track:x,...pace,goal:Math.min(8,index,goal),starting:!!start};
    });
    const target=new Map(progress.map(x=>[x.track.area,x.goal]));
    const starting=new Set(progress.filter(x=>x.starting).map(x=>x.track.area));
    const need=new Map([[t?.area,rule.credits],[partner?.area,rule.second]]);
    const leftOf=(area,goal=need.get(area)||0)=>goal-Academic.sum(done.filter(c=>Planner.areaOf(c,rule)===area));
    const placeOf=r=>{const m=r.source.match(/^(\d)학년 ([12])학기/);return m?{year:+m[1],half:+m[2]}:null};
    function inRange(r,c){
      const place=placeOf(r);
      if(!place) return levelOf(c)<=year;
      const reach=starting.has(r.area)?Math.min(4,year*2):target.get(r.area);
      return (place.year-1)*2+place.half<=reach;
    }
    const prep=new Set();
    const prepReason=c=>c.code==="LAW10004"?"한국법 트랙 추천 교양 · 전공 기초":"수강편람 · 다음 전공 과목의 선수과목";
    if(tracks.some(x=>x.group==="한국법")){
      const intro=byCode.get("LAW10004");
      if(intro && !taken(intro)) prep.add(intro);
    }
    for(const c of new Set([...roadmap.keys(),...planned])){
      if(taken(c) || !planned.includes(c) && !inRange(roadmap.get(c),c)) continue;
      const info=infoFor(c);
      for(const n of [...info.before,...info.together]){
        const choices=n.split("/").map(name=>find(name,trackFor(c))).filter(Boolean);
        // 대체 과목이 있으면 여러 경로의 기초 과목을 모두 담지 않는다.
        const candidate=choices.find(x=>!taken(x) && ready(x)) || choices[0];
        if(candidate && !taken(candidate)){
          if(candidate.name==="Calculus 2" && !guide.has("Calculus 1")){
            const first=find("Calculus 1");
            if(first && !taken(first)) prep.add(first);
          }
          prep.add(candidate);
        }
      }
    }
    // 채플·교양 과목은 이름으로 영역을 찾을 수 있는 것만 다룬다. 외국인·신입생 전용 과목은 뺀다.
    const pool=courses.filter(c=>(c.area || c.dept==="GLS") && !/외국인|English Chapel/.test(c.name)
      && (generalOnly(c) && prep.has(c) || !["","korean","english1"].includes(Graduation.detect(c.name,p.admissionYear))) && !(year>1 && c.name==="1학년 세미나"));
    const steps=["englishfoundation","englishcommunication","englishreadingandcomposition","eap"];
    const passedStep=Math.max(-1,...completed.map(c=>steps.findIndex(s=>key(c.name).startsWith(s))));
    const needEnglish=!p.targets.audit?.eap && passedStep<3;
    function generals(before){
      const list=[];
      for(const c of pool){
        if(taken(c) || rejected.has(c) || !allowed(c)) continue;
        const g=gain(before,c);
        if(prep.has(c)){
          list.push({c,must:true,reason:prepReason(c),score:-4});
          continue;
        }
        if(!g) continue;
        const timed=c.sections.some(s=>s.blocks.length);
        const reason=(advised.has(c)?advised.get(c).group+" 트랙 추천 교양 · ":"졸업 요건 · ")+g.title;
        list.push({c,must:g.must,reason,score:(g.must?0:2)-(advised.has(c)?1.5:0)+(levelOf(c)>year?2:0)
          -favor(c)+(infoFor(c).preferred.length?2:0)+(timed || free(c)?0:1.5)+(!g.must && c.credits>g.short?0.3:0)});
      }
      if(needEnglish && passedStep>=0){
        const c=courses.find(c=>key(c.name).startsWith(steps[passedStep+1]));
        // 6학기부터는 영어1 미이수 시 신청 학점이 제한되므로 그전에 마치도록 앞세운다.
        if(c && !taken(c) && !rejected.has(c)) list.push({c,must:true,reason:"졸업 요건 · 영어1 다음 단계",score:index>=5?-0.5:0});
      }
      return list.sort((a,b)=>a.score-b.score);
    }

    const eligible=(c,r)=>!r.blocked.length && allowed(c) &&
      (placeOf(r)?.year||levelOf(c))<=(starting.has(r.area)?Math.min(2,year):year);
    function majors(before,area,early){
      const list=[];
      for(const [c,r] of roadmap){
        if(r.area!==area || taken(c) || rejected.has(c) || !eligible(c,r)) continue;
        const place=placeOf(r);
        const goal=target.get(r.area), at=place?(place.year-1)*2+place.half:0;
        // 공통 입문 과목을 이미 들었거나 1학년 과정이 비어 있으면 2학년 기초까지 탐색한다.
        const reach=Math.min(index,starting.has(area)?4:(goal%2?1:2)===half?goal:goal+1);
        if((at>reach)!==early) continue;
        const required=gain(before.filter(x=>x.title.startsWith("전공필수")),c);
        if(need.get(r.area) && leftOf(r.area)<=0 && !required && !r.must && !r.retry) continue;
        // 듣던 학기의 과목이 남았고 이번에 열리는 학기면 다음 진도보다 먼저 마친다.
        const distance=!place?2:at>goal?(at-goal)*1.5:at===goal-1 && place.half===half?-1:(goal-at)*0.8;
        const info=infoFor(c);
        list.push({c,score:distance-favor(c)-(r.retry?6:0)-(required?.must?0.7:required?0.4:0)-(r.must?0.6:0)
            -(info.priority?0.8:0)-(prep.has(c)?0.5:0)+(info.preferred.length?1:0)
            +(c.sections.some(s=>s.blocks.length)?0:3),
          reason:[r.retry?"재수강":r.group+" 트랙 추천",r.source,required?"전공필수":info.priority?"편람 우선":r.must?"트랙 지정":""].filter(Boolean).join(" · ")});
      }
      return list.sort((a,b)=>a.score-b.score);
    }

    // 이번 시간표에 담긴 분반은 분자에만 넣어 남은 학점에서 두 번 차감하지 않는다.
    const inArea=area=>[...fixedCourses,...picked].filter(c=>c.credits && !training(c) && !chapel(c)
      && Planner.areaOf(asDone(c),rule)===area);
    const assigned=area=>Academic.sum(inArea(area));
    const weight=new Map(tracks.map(x=>[x.area,Math.max(0,leftOf(x.area)+assigned(x.area))]));
    const share=x=>assigned(x.area)/Math.max(1,weight.get(x.area));

    // 한 전공의 첫 선택이 다른 전공의 유일한 분반을 막지 않도록 두 과목을 함께 검토한다.
    function coverBoth(){
      const before=audit(done);
      const open=tracks.filter(x=>!assigned(x.area) && weight.get(x.area)>0);
      const choices=open.map(x=>[...majors(before,x.area,false),...majors(before,x.area,true)]
        .filter(m=>m.c.credits>0 && m.c.credits+load<=limit));
      if(choices.length===2 && items.length+picked.length+2<=MAX_ITEMS){
        for(const a of choices[0]) for(const b of choices[1]){
          if(load+a.c.credits+b.c.credits>limit || key(a.c.name)===key(b.c.name)) continue;
          if(a.c.en && english(a.c.en) && english(a.c.en)===english(b.c.en)) continue;
          const s=series(a.c.name);
          if(s && s.base===series(b.c.name)?.base) continue;
          if(!arrange([...picked,a.c,b.c],fixed,periodLimit)) continue;
          add(a.c,a.reason);
          add(b.c,b.reason);
          return;
        }
      }
      // 한쪽은 이미 충족했거나 두 과목을 함께 넣을 수 없다면 남은 학점이 많은 쪽부터 본다.
      const order=open.map((x,i)=>({area:x.area,options:choices[i]}))
        .sort((a,b)=>weight.get(b.area)-weight.get(a.area));
      for(const {options} of order) if(options.some(m=>add(m.c,m.reason))) break;
    }
    // 입문 분반이 하나뿐이면 다른 전공 선택과목보다 먼저 자리를 확보한다.
    // 이미 채워진 일정과 작은 목표 학점에서는 두 전공의 자리를 우선한다.
    if(limit-load>=12){
      for(const c of prep){
        if(limit-load<9) break;
        if((generalOnly(c) || c.dept==="GLS") && !taken(c))
          add(c,prepReason(c));
      }
    }
    if(partner) coverBoth();
    for(const base of [chapel,training]){
      const x=generals(audit(done)).find(x=>base(x.c));
      if(x) add(x.c,x.reason);
    }
    // 기존 분반과 이번에 고른 과목을 합산한다. 직접 등록한 일정, 채플, 공동체훈련은 별도다.
    function mix(){
      const totals={major:0,general:0,extra:0};
      for(const c of [...fixedCourses,...picked]){
        const area=Planner.areaOf(asDone(c),rule);
        if(chapel(c) || training(c) || !c.credits || area==="other") totals.extra++;
        else if(area==="general") totals.general++;
        else totals.major++;
      }
      return totals;
    }
    function fillTracks(early,maxCourses=5,cap=limit){
      for(let found=true;found && load<limit && mix().major<maxCourses;){
        const before=audit(done);
        found=false;
        for(const x of tracks.slice().sort((a,b)=>share(a)-share(b) || weight.get(b.area)-weight.get(a.area))){
          const pick=majors(before,x.area,early).find(m=>load+m.c.credits<=cap && add(m.c,m.reason));
          if(!pick) continue;
          found=true;
          break;
        }
      }
    }
    // 일반적인 시간표는 전공 4~5개와 교양 2~3개. 작은 학점 목표에는 교양 자리를 남겨 둔다.
    const needGeneral=leftOf("general",rule.general)>0 || generals(audit(done)).length>0;
    const goal=limit>=21?5:4;
    const missingGeneral=needGeneral?Math.max(0,2-mix().general):0;
    const reserve=Math.min(missingGeneral*3,limit>=15?Math.max(missingGeneral,limit-goal*3):Math.floor(limit/3));
    fillTracks(false,goal,limit-reserve);
    // 추천한 전공 과목으로 병수 조건이 충족된 이번 학기 계획을 다시 확인한다.
    addPlans();
    function fillGeneral(maxCourses){
      while(load<limit && mix().general<maxCourses){
        const options=generals(audit(done));
        // 1학점 과목만 연달아 골라 교양 수가 늘지 않도록 남은 자리당 필요한 학점을 고려한다.
        const n=mix().general, space=limit-load;
        const target=n && space<=3?space:Math.min(3,Math.ceil(space/Math.max(1,3-n)));
        // 2~3학점만 남아도 교양 두 과목을 담을 수 있도록 한 자리를 남긴다.
        const fit=c=>!n && space<=3 && c.credits>=space ? -1 : Number(c.credits>=target);
        options.sort((a,b)=>Number(prep.has(b.c))-Number(prep.has(a.c)) || fit(b.c)-fit(a.c));
        if(options.some(x=>add(x.c,x.reason))) continue;
        if(leftOf("general",rule.general)<=0) break;
        const added=[...advised].sort((a,b)=>favor(b[0])-favor(a[0])).some(([c,x])=>
          !taken(c) && !rejected.has(c) && levelOf(c)<=year && add(c,x.group+" 트랙 추천 교양"));
        if(!added) break;
      }
    }
    fillGeneral(2);
    if(mix().major>=4 || limit<=12) fillGeneral(3);
    fillTracks(false);
    fillGeneral(3);
    // 진도보다 앞선 전공은 남은 자리에만 배치한다. 한쪽 후보가 부족하면 가능한 쪽으로 보완한다.
    fillTracks(true);
    if(mix().major<4) fillGeneral(MAX_ITEMS);
    if(mix().general<2){
      fillTracks(false,MAX_ITEMS);
      fillTracks(true,MAX_ITEMS);
    }

    const chosen=arrange(picked,fixed,periodLimit,true,ratings)||[];
    // 지금 진도까지의 과목인데 같은 이름의 과목을 시간표에서 찾지 못한 전공 과목
    const absent=rows.filter(r=>{
      if(partner && !assigned(r.area)) return false;
      const place=placeOf(r);
      return place && place.half===half && (place.year-1)*2+place.half<=target.get(r.area) && !r.blocked.length
        && !r.names.some(n=>find(n,tracks.find(x=>x.area===r.area)));
    }).map(r=>r.name);
    function missingReason(x){
      if(!weight.get(x.area)) return "이수한 과목과 수강 계획으로 전공 목표 학점을 채웠습니다.";
      const matching=[...roadmap].filter(([c,r])=>r.area===x.area && !taken(c));
      if(!matching.length){
        const core=design(x);
        if(core){
          const missing=Object.entries(core).filter(([id,n])=>!guide.has(n) && !byCode.has(id))
            .map(([id,n])=>n+" ("+id+")");
          const choice=x.group==="제품디자인" && !guide.has("색채학 및 산업색채") && !guide.has("Design Thinking");
          if(choice) missing.push("색채학 및 산업색채 또는 Design Thinking 중 1과목");
          if(missing.length) return "이번 개설 자료에서 해당 전공 분반을 찾지 못했습니다. HISNet에서 편람 유형 "
            +(x.group==="제품디자인"?"D":"C")+"의 2학년 과목을 확인하세요. "+missing.join(", ");
        }
        const pending=rows.filter(r=>r.area===x.area && !r.blocked.length && !r.names.some(n=>find(n,x)))
          .sort((a,b)=>a.year-b.year || Number(placeOf(b)?.half===half)-Number(placeOf(a)?.half===half)
            || Number(b.must)-Number(a.must)).slice(0,3).map(r=>r.name);
        return pending.length?"이번 개설 자료에서 전공 분반을 찾지 못했습니다. HISNet에서 "+pending.join(", ")+" 등의 개설 여부를 확인하세요."
          :"이수 내역과 수강 계획을 제외한 전공 후보가 없습니다.";
      }
      const options=matching.filter(([c,r])=>eligible(c,r));
      if(!options.length) return "현재 진도와 선수 조건에 맞는 전공 분반을 찾지 못했습니다.";
      if(options.every(([c])=>c.sections.every(s=>overlap(s.blocks,fixed)))) return "모든 후보 분반이 기존 일정과 겹칩니다.";
      if(skipFirst && options.every(([c])=>!arrange([c],fixed,{...periodLimit,capRuns:false,keepLunch:false})))
        return "기존 일정과 겹치지 않는 분반이 모두 1교시를 포함합니다.";
      if(keepLunch && options.every(([c])=>!arrange([c],fixed,{...periodLimit,capRuns:false,skipFirst:false})))
        return "기존 일정을 유지하면서 3·4교시 중 한 교시를 점심시간으로 비울 수 있는 분반이 없습니다.";
      if(items.length+picked.length>=MAX_ITEMS || options.every(([c])=>load+c.credits>limit))
        return "남은 학점이나 시간표의 빈자리가 부족합니다.";
      return "다른 추천 과목과 함께 배치할 수 있는 분반을 찾지 못했습니다.";
    }
    // 원래 시간표는 보존한다. 이번 계획과 진도에 맞는 후보가 빠진 까닭을 구분해 표시한다.
    const checks=[];
    for(const c of new Set([...fixedCourses,...planned,...roadmap.keys()])){
      const fixed=fixedCourses.includes(c), plan=planned.includes(c);
      if(!fixed && taken(c)) continue;
      if(!fixed && !plan && !inRange(roadmap.get(c),c)) continue;
      const info=infoFor(c), together=missingTogether(info);
      const reason=[info.restriction,
        planLimits.get(c),
        (plan || fixed) && !info.before.length?prerequisiteReason(c):"",
        info.before.length?"선이수 필요 · "+info.before.map(n=>n.replaceAll("/"," 또는 ")).join(", "):"",
        together.length?"선이수 또는 같은 학기 수강 필요 · "+together.join(", "):""].filter(Boolean).join(" / ");
      if(reason) checks.push({name:c.name,kind:fixed?"기존 과목 유지":plan?"계획 보류":"추천 제외",reason});
    }
    const breakdown=progress.map(({track:x,...pace})=>{
      const count=inArea(x.area).length;
      return {name:x.group,track:x.name,...pace,count,credits:assigned(x.area),
        notice:partner && !count?missingReason(x):""};
    });
    return {counts:mix(),progress:breakdown,checks,existingFirstDays,existingLongDays,existingNoLunchDays,allowFirstPeriod:!skipFirst,allowLongRuns:!capRuns,allowNoLunch:!keepLunch,items:chosen.map(s=>({id:s.id})),reasons,absent,index,year:Math.ceil(index/2),half:index%2?1:2,load,limit,
      askEnglish:needEnglish && passedStep<0 && p.admissionYear>=2015};
  }

  return {DAYS,MAX_TABLES,MAX_ITEMS,MAX_RATINGS,score,term:OFFERINGS.term,courses,sections,blocks,valid,resolve,overlap,clash,credits,recommend};
})();
