// 이수 기록을 졸업심사 항목별로 대조해 졸업기준·취득학점·판정·비고 행을 만든다.
const Graduation = (() => {
  const {areas,engineering,required}=CURRICULUM;
  const key=name=>Planner.key(name.normalize("NFKC")).replace(/^\(cf\d-[a-z]\)/,"");
  const keys=list=>new Set(list.split("|").filter(Boolean).map(key));
  const byName=new Map();
  for(const [id,{list}] of Object.entries(areas)) for(const k of keys(list)) byName.set(k,id);
  const sets=Object.fromEntries(Object.entries(engineering).map(([id,list])=>[id,keys(list)]));
  const chapel=/^(?:englishchapel|chapel|채플(?:\(.*?\))?)([1-8])$/;
  const community=/^공동체리더십훈련([1-8])$/;
  const service=/^사회봉사([1-5a-d])$/;
  const eap=/^(?:eap(?:$|-)|englishforacademicpurposes)/;

  // 과목명으로 교양 세부 영역을 찾는다. 표에 없는 과목은 빈 문자열이다.
  function detect(name,year=2022){
    const k=key(name);
    if(chapel.test(k)) return "chapel";
    if(community.test(k) || service.test(k)) return "character";
    if(eap.test(k)) return "english1";
    // 컴퓨터그래픽 기초는 2021학번까지 소프트웨어활용으로 인정한다.
    if(k===key("컴퓨터그래픽 기초") && year<=2021) return "software";
    return byName.get(k)||"";
  }
  const isCertified=(rule,year)=>rule.mode==="solo" && rule.credits===60 && year>=2015;
  // 공학인증 심화의 별도 영역. 직접 고른 영역이 있으면 그 값을 우선한다.
  function engineeringOf(c,computer){
    if(["literacy","bsm","ict","free"].includes(c.category)) return c.category==="free"?"":c.category;
    const k=key(c.name);
    return sets.literacy.has(k)?"literacy":sets.science.has(k)?"bsm":(computer?sets.ictComputer:sets.ictElectronic).has(k)?"ict":"";
  }
  // 편집 화면에 보여 줄 자동 분류 결과
  function place(name,p,rule){
    const id=isCertified(rule,p.admissionYear) && engineeringOf({name},rule.t.group==="컴퓨터공학");
    const found=id || detect(name,p.admissionYear);
    return found?areas[found].name:"";
  }
  const categoryOf=(c,year)=>c.category||detect(c.name,year);
  const sum=Academic.sum;
  const has=(list,...names)=>list.some(c=>names.some(n=>key(n)===key(c.name)));
  const round=n=>Math.round(n*2)/2;

  function build(p,stats=Planner.progress(p)){
    const {rule,completed}=stats, {t,partner}=rule, year=p.admissionYear;
    const checks=p.targets.audit||{};
    const modern=year>=2015, manual=rule.mode==="manual";
    const certified=isCertified(rule,year);
    const computer=t?.group==="컴퓨터공학";
    const general=completed.filter(c=>Planner.areaOf(c,rule)==="general");
    const cat=c=>categoryOf(c,year);
    const pick=(...ids)=>general.filter(c=>ids.includes(cat(c)));
    const rows=[], summary=[];
    const names=list=>list.map(c=>c.name);
    // missing이 남아 있으면 학점을 채워도 불합격이다.
    function area(title,target,list,{missing=[],notes=[],cap=false,credits=sum(list),shown}={}){
      const earned=cap?Math.min(credits,target):credits;
      const over=credits-earned;
      rows.push({title,target:String(target),earned:shown||String(earned),state:credits>=target && !missing.length?"pass":"fail",
        notes:[...(credits<target?[round(target-credits)+"학점 부족"]:[]),...(missing.length?["남은 조건: "+missing.join(", ")]:[]),
          ...(over>0?["초과 "+over+"학점은 자유선택(교양)에 반영"]:[]),...notes],courses:names(list),
        short:Math.max(0,target-credits),missing});
      return over;
    }
    const line=(to,title,target,earned,state,notes=[],extra={})=>to.push({title,target,earned,state,notes,courses:[],...extra});

    function faith(cap){
      const list=pick("chapel","faith1","faith2","world1","world2");
      const count=new Set(pick("chapel").map(c=>key(c.name).match(chapel)?.[1]||key(c.name)).filter(n=>!/^[78]$/.test(n))).size;
      const missing=[["faith1","기독교 신앙의 기초1"],["faith2","기독교 신앙의 기초2"],["world1","세계관1"]]
        .filter(([id])=>sum(pick(id))<2).map(([,n])=>n);
      if(count<6) missing.push("채플 "+(6-count)+"회");
      return area("신앙 및 세계관",9,list,{missing,cap});
    }
    function character(cap){
      const list=pick("character"), ks=list.map(c=>key(c.name));
      const training=new Set(ks.map(k=>k.match(community)?.[1]).filter(n=>n && +n<=6)).size;
      // 사회봉사 A~D는 1~4와 같은 과목이며 5는 선택이다.
      const served=new Set(ks.map(k=>k.match(service)?.[1]).filter(n=>n && n!=="5").map(n=>({a:"1",b:"2",c:"3",d:"4"})[n]||n)).size;
      const missing=[];
      if(training<6) missing.push("공동체리더십훈련 "+(6-training)+"과목");
      if(!has(list,"한동인성교육")) missing.push("한동인성교육");
      if(served<2) missing.push("사회봉사 "+(2-served)+"과목");
      return area("인성 및 리더십",6,list,{missing,cap});
    }
    function english(title){
      const list=pick("english1"), done=!!checks.eap || list.some(c=>eap.test(key(c.name)));
      line(rows,title,"EAP 이수 또는 면제",String(sum(list)),done?"pass":"fail",
        ["EF → EC → ERC → EAP 순서이며 시험 결과에 따라 0~12학점","교양 영어강의로는 인정되지 않음"],
        {courses:names(list),check:"eap",checked:!!checks.eap,checkLabel:"EAP를 면제받았어요"});
      return list;
    }

    if(certified) certifiedRows();
    else if(modern && !manual) commonRows();
    else {
      const extra=manual?["직접 설정한 목표입니다. 세부 영역을 보려면 학업 설정에서 이수 방식을 선택하세요."]:
        ["실무영어·한문·전산과 교양 세부 영역은 HISNet에서 확인"];
      if(rule.general) area(manual?"교양":"일반기초교양",rule.general,general,{notes:extra});
      else line(rows,"교양","미설정",String(sum(general)),"check",extra,{courses:names(general)});
      majors();
    }

    // 공통 기준: 영역별 학점은 그대로 보여 주고 52학점은 교양 전체로 판정한다.
    function commonRows(){
      faith(false);
      character(false);
      const h=pick("human","social"), s=pick("science"), missing=[];
      if(sum(h)<3) missing.push("인문학·사회과학 "+(3-sum(h))+"학점");
      if(sum(s)<3) missing.push("자연과학 "+(3-sum(s))+"학점");
      area("기초학문",12,[...h,...s],{missing});
      english("영어1");
      area("소통 및 융복합",4,pick("communication","convergence"));
      const ict=pick("programming","software");
      if([t,partner].some(x=>x?.major==="csee"))
        line(rows,"ICT융합기초","의무 없음",String(sum(ict)),"pass",["컴퓨터공학·전자공학 전공자는 이수 의무 없음"],{courses:names(ict)});
      else if([t,partner].some(x=>x?.code==="ai-2" || x?.code==="ai-3") && year>=2018){
        const four=ict.filter(c=>has([c],"앱 프로그래밍","자바스크립트","C 프로그래밍","R을 이용한 빅데이터 분석","파이썬 프로그래밍"));
        area("ICT융합기초",6,four,{notes:["앱 프로그래밍(자바스크립트), C, R, 파이썬 중 2과목"]});
      }else{
        const need=5-sum(pick("programming"));
        area("ICT융합기초",7,ict,{missing:need>0?["프로그래밍 과정 "+need+"학점"]:[]});
      }
      const rest=general.filter(c=>["","free","literacy","bsm","ict","leadership","explore","arts","sports","special","basics","english2","foreign","korean"].includes(cat(c)));
      line(rows,"교양 자유선택","기준 없음",String(sum(rest)),"info",[],{courses:names(rest)});
      area("교양 합계",rule.general,general,{});
      rows.at(-1).courses=[];
      majors();
    }

    // 공학인증 심화: 과목은 한 영역에만 넣고 기준을 넘은 학점은 자유선택(교양)으로 보낸다.
    function certifiedRows(){
      const used=new Set();
      const take=id=>{const list=general.filter(c=>!used.has(c) && engineeringOf(c,computer)===id);list.forEach(c=>used.add(c));return list};
      let free=faith(true)+character(true);
      for(const c of pick("chapel","faith1","faith2","world1","world2","character")) used.add(c);
      english("실무영어").forEach(c=>used.add(c));
      const literacy=take("literacy");
      const world=pick("world1").filter(c=>key(c.name)===key("기독교세계관"));
      const twice=sum(world), credits=sum(literacy)+twice;
      area("전문교양",5,[...literacy,...world],{credits,cap:true,notes:twice?["기독교세계관 "+twice+"학점은 신앙 및 세계관과 중복 인정, 총 취득학점에는 한 번만 합산"]:[]});
      free+=Math.max(0,credits-5);
      const science=take("bsm");
      const list=science.slice(), missing=[], notes=[];
      const labs=(has(science,"물리학실험1","물리학실험2") && has(science,"물리학개론","물리학1","물리학2"))
        || (has(science,"일반화학") && has(science,"일반화학실험"));
      if(!labs) missing.push("물리학 또는 화학 강의·실험 조합");
      if(computer){
        if(!has(science,"이산수학")) missing.push("이산수학");
        else if(completed.some(c=>c.area!=="general" && has([c],"이산수학"))) notes.push("전공으로 등록한 이산수학은 BSM에 반영. 전공 인정을 별도 신청했다면 결과가 다를 수 있음");
        free+=area("BSM (수학·기초과학)",18,list,{missing,notes,cap:true});
        const ict=take("ict");
        free+=area("ICT융합기초",2,ict,{cap:true,notes:["소프트웨어 입문, 파이썬 프로그래밍, R을 이용한 빅데이터 분석, AI데이터입문 중 선택"]});
      }else{
        if(!has(science,"미분방정식과 응용","공학수학")) missing.push("미분방정식과 응용 또는 공학수학");
        const ict=take("ict"), extra=Math.max(0,sum(ict)-6);
        notes.push("ICT융합기초 과목은 최대 6학점까지 포함");
        const total=sum(science)+Math.min(6,sum(ict));
        free+=extra+area("MSC (수학·기초과학)",18,[...science,...ict],{missing,notes,cap:true,credits:total});
      }
      const rest=general.filter(c=>!used.has(c));
      area("자유선택(교양)",9,rest,{credits:sum(rest)+free,notes:free?["다른 영역의 초과 "+free+"학점 포함"]:[]});
      area("교양 합계",rule.general,general,{});
      rows.at(-1).courses=[];
      const other=completed.filter(c=>Planner.areaOf(c,rule)==="other" || (Planner.areaOf(c,rule)!=="general" && Planner.areaOf(c,rule)!==t.area));
      area("자유선택(교양 또는 비교양)",0,other);
      const major=completed.filter(c=>Planner.areaOf(c,rule)===t.area);
      const design=round(major.reduce((n,c)=>n+(c.design||0),0)), goal=computer?12:10;
      const row={title:"전공주제 ("+(computer?"AI·컴퓨터공학심화":"전자공학심화")+")",target:"60 (설계 "+goal+")",earned:sum(major)+" (설계 "+design+")",
        courses:names(major),notes:[]};
      if(sum(major)<60) row.notes.push(60-sum(major)+"학점 부족");
      if(design<goal) row.notes.push(design?"설계 "+round(goal-design)+"학점 부족":"과목 수정에서 설계학점을 입력하세요");
      row.state=sum(major)>=60 && design>=goal?"pass":sum(major)>=60 && !design?"check":"fail";
      rows.push(row);
    }

    function majors(){
      if(rule.mode==="secondary") line(rows,"1전공","미설정","–","check",["학업 설정에서 1전공을 먼저 선택하면 함께 판정합니다."]);
      const one=rule.mode==="secondary"?"2전공":rule.second?"1전공":"전공";
      const major=(title,x,item,notes)=>area(title+" · "+x.group,item.target,completed.filter(c=>Planner.areaOf(c,rule)===x.area),{notes});
      if(t && t.group!=="특화 프로그램" && stats.first.target) major(one,t,stats.first,[]);
      else line(rows,one,"미설정",String(stats.first.earned),"check",[t?"학위 전공의 학점 기준을 별도로 확인하세요.":"학업 설정에서 전공을 선택하세요."]);
      if(!rule.second) return;
      if(partner) major("2전공",partner,stats.second,rule.mode==="paired"?["17학번부터 전자공학 33학점에 컴퓨터공학 공통 인정 과목 7학점 이상 포함"]:[]);
      else line(rows,"2전공",String(rule.second),"–","check",["학업 설정에서 2전공을 선택하세요."]);
    }

    // 전공필수 목록을 정리한 전공만 과목명으로 대조하고 나머지는 확인 필요로 남긴다.
    function requiredFor(x,first){
      const core=(list,choose)=>({x,core:list,choose});
      const five="알고리듬분석|프로그래밍언어론|데이타베이스|컴퓨터네트워크|소프트웨어공학";
      const three="데이타구조|운영체제|컴퓨터구조|자바프로그래밍언어|알고리듬분석";
      if(year<2015) return null;
      if(x.group==="컴퓨터공학"){
        const electronic=(first?partner:t)?.group==="전자공학";
        if(!first) return electronic?core("",[3,three]):
          core("데이타구조|운영체제",[3,"프로그래밍언어론|소프트웨어공학|알고리듬분석|컴퓨터네트워크|컴퓨터구조|데이타베이스|웹서비스개발|모바일 앱 개발"]);
        if(year<=2016 && rule.credits===33) return electronic?core("",[3,three]):core("데이타구조|컴퓨터구조|운영체제",[2,five]);
        // 심화의 실전프로젝트1과 AI프로젝트입문은 17학번부터 필수다.
        const list=certified && year<=2016?required.computer.replace("|실전프로젝트1/오픈소스 스튜디오|AI프로젝트입문",""):required.computer;
        return core(list,[2,five]);
      }
      if(x.group==="전자공학"){
        if(!certified) return core("");
        return year>=2018?core(required.electronic):null;
      }
      if(first && year>=2019 && x.group==="경영학") return core(rule.credits===45?required.business45:required.business33);
      if(first && year>=2019 && x.group==="경제학") return core(rule.credits===45?required.economics45:"");
      return null;
    }
    if(t && !manual && t.group!=="특화 프로그램"){
      const list=[[t,rule.mode!=="secondary"],...(partner?[[partner,false]]:[])];
      for(const [x,first] of list){
        const title="전공필수 · "+x.group, r=requiredFor(x,first);
        if(!r){
          line(summary,title,"학부 지정 과목","–","check",["학부별 필수 과목을 HISNet 졸업기준에서 확인하세요."]);
          continue;
        }
        const core=r.core?r.core.split("|"):[], [n,list]=r.choose||[0,""];
        if(!core.length && !n){line(summary,title,"없음","–","pass",["지정된 전공필수 과목 없음"]);continue}
        const passed=course=>has(completed,...course.split("/"));
        const missing=core.filter(c=>!passed(c)), options=n?list.split("|"):[];
        const chosen=options.filter(passed), left=Math.max(0,n-chosen.length);
        line(summary,title,core.length+n+"과목",core.length-missing.length+Math.min(n,chosen.length)+"과목",missing.length||left?"fail":"pass",[
          ...(missing.length?["미이수: "+missing.map(c=>c.replace("/"," 또는 ")).join(", ")]:[]),
          ...(left?["선택필수 "+left+"과목 더: "+options.filter(c=>!passed(c)).join(", ")]:[])],
          {short:left,missing});
      }
    }

    const base=rule.total;
    const passFail=sum(completed.filter(c=>c.grade==="P")), limit=round(base*0.3), excess=Math.max(0,passFail-limit);
    if(base) line(summary,"P/F 과목 이수학점","최대 "+limit+" (졸업학점의 30%)",String(passFail),"info",[
      excess?"초과 "+excess+"학점은 졸업학점에서 제외":"","편입·교환·자유학기·군 복무 중 인정 학점은 포함하지 않음"].filter(Boolean));
    const full=completed.filter(c=>community.test(key(c.name)));
    // 공동체리더십훈련의 학점 변경(1 → 0.5)에 따라 총 기준을 조정한다.
    const adjust=manual?0:modern?full.filter(c=>c.credits===1).length*0.5:-full.filter(c=>c.credits===0.5).length*0.5;
    const total=base+adjust+excess, earned=stats.total.earned;
    if(base) line(summary,"총 취득학점",String(total),String(earned),earned>=total?"pass":"fail",[
      earned<total?round(total-earned)+"학점 부족":"",adjust?"공동체리더십훈련 학점 변경에 따라 "+(adjust>0?"+":"")+adjust+"학점 조정":""].filter(Boolean));
    else line(summary,"총 취득학점","미설정",String(earned),"check",["학업 설정에서 졸업 학점을 입력하세요."]);
    const gpa=Academic.average(p.courses);
    line(summary,"평점 평균","2.0 이상",gpa.value,gpa.credits?+gpa.value>=2?"pass":"fail":"check",gpa.credits?[]:["성적을 입력하면 판정합니다."]);
    englishLectures();
    line(summary,"졸업영어시험",t?.group==="국제지역학" || partner?.group==="국제지역학" || t?.group==="영어" || partner?.group==="영어"?
      "전공 기준":"TOEIC 700 · New TEPS 309 · IBT 82 등","–",checks.exam?"pass":"fail",
      ["재학 중 취득한 성적으로 시험일부터 졸업일까지 4년 이내",...([t?.group,partner?.group].includes("영어")?["영어 전공은 TOEIC 850 등 더 높은 기준 적용"]:
        [t?.group,partner?.group].includes("국제지역학")?["국제지역학 전공은 TOEIC 800 등 더 높은 기준 적용"]:[])],
      {check:"exam",checked:!!checks.exam,checkLabel:"성적을 제출해 통과했어요"});
    if(computer && rule.mode!=="secondary" && year>=2017) line(summary,"학부 추가 졸업요건","산학프로젝트 1개 + 캡스톤 결과물 1건","–",checks.extra?"pass":"fail",
      ["결과물은 특허, 논문, SW시제품 중 하나","HISNet 전산전자 학부공지에서 '비교과 졸업요건'을 검색해 서류 제출"],
      {check:"extra",checked:!!checks.extra,checkLabel:"제출을 완료했어요"});
    else if([t,partner].some(x=>["space","mech","life"].includes(x?.major))) line(summary,"졸업논문","학부 기준","–",checks.extra?"pass":"check",
      ["적용 대상과 제출 방법은 학부에서 확인"],{check:"extra",checked:!!checks.extra,checkLabel:"통과했거나 대상이 아니에요"});

    function englishLectures(){
      const tagged=completed.filter(c=>c.english && cat(c)!=="english1");
      const of=x=>sum(tagged.filter(c=>x && Planner.areaOf(c,rule)===x.area));
      const inGeneral=sum(tagged.filter(c=>Planner.areaOf(c,rule)==="general")), all=sum(tagged);
      const major=of(t)+of(partner);
      const shown="전공 "+major+" · 교양 "+inGeneral+" · 기타 "+round(all-major-inGeneral);
      const extra={courses:names(tagged)};
      // 영어 전용 전공, 07학번 이전, 미확정 조합은 기준이 달라 판정하지 않는다.
      const unclear=manual || !t || year<2008 || rule.mode==="secondary" || rule.mode==="program" || (rule.second && !partner)
        || [t,partner].some(x=>x?.group==="국제법" || x?.code==="convergence-2");
      if(unclear) return line(summary,"영어강의 과목 이수","학번·전공별 기준",shown,"check",["적용 기준을 HISNet 졸업기준에서 확인하세요."],extra);
      const need=x=>x.group==="한국법"?0:x.code==="convergence-1"?6:12;
      const goal=rule.mode==="solo"?(rule.credits===60?21:24):need(t)+(partner?need(partner):0);
      const ok=major>=goal && inGeneral>=6 && all>=goal+9;
      const gaps=[major<goal?"전공 "+round(goal-major)+"학점":"",inGeneral<6?"교양 "+round(6-inGeneral)+"학점":""].filter(Boolean);
      line(summary,"영어강의 과목 이수","전공 "+goal+" · 교양 6 · 자유 3",shown,ok?"pass":tagged.length?"fail":"check",[
        ...(ok?[]:!tagged.length?["과목 수정에서 100% 영어강의 과목을 표시하면 판정합니다."]:gaps.length?[gaps.join(", ")+" 부족"]:["자유 영역 포함 "+round(goal+9-all)+"학점 부족"]),
        "영어로 100% 강의한 과목만 인정"],extra);
    }

    const all=[...rows,...summary];
    const count=state=>all.filter(r=>r.state===state).length;
    // 이름으로 분류하지 못한 교양 과목은 사용자가 직접 영역을 고르게 한다.
    const unknown=modern && !manual?general.filter(c=>!cat(c) && !(certified && engineeringOf(c,computer))).map(c=>c.name):[];
    return {rows,summary,unknown,certified,fail:count("fail"),check:count("check"),pass:count("pass"),
      state:count("fail")?"fail":count("check")?"check":"pass"};
  }
  const validExtras=c=>(c.category===undefined || Object.hasOwn(areas,c.category))
    && (c.english===undefined || c.english===true)
    && (c.design===undefined || (typeof c.design==="number" && c.design>0 && c.design<=c.credits && Number.isInteger(c.design*2)));
  const validChecks=a=>!!a && typeof a==="object" && !Array.isArray(a) && Object.entries(a).every(([k,v])=>["eap","exam","extra"].includes(k) && v===true);
  return {areas,detect,place,build,validExtras,validChecks};
})();
