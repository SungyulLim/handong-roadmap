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
  const courses=OFFERINGS.courses.map(([code,name,en,credits,area,dept,list])=>{
    const c={code,name,en,credits,area,dept};
    c.sections=list.map(([no,slots,english])=>({id:code+"-"+no,no,slots,english,blocks:blocks(slots),course:c}));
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
    const exact=byKey.get(key(name))||[];
    // 영문 로드맵 과목은 같은 학부의 개설 영문명과도 대조한다. 다른 학부의 동명 디자인 과목은 제외한다.
    if(track?.major==="design"){
      return exact.find(c=>inDept(c,track)) || courses.find(c=>inDept(c,track) && c.en && key(c.en)===key(name))
        || exact.find(c=>c.dept==="GLS");
    }
    return exact.find(c=>inDept(c,track)) || exact[0] || (byBase.get(key(name))||[]).find(c=>inDept(c,track));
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
  function arrange(picked,fixed,best=false,ratings={}){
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
    (function next(i,chosen,busy){
      if((!best && answer) || steps++>(best?20000:4000)) return;
      if(i===list.length){
        const value=best?cost(chosen):0;
        if(value<lowest){lowest=value;answer=chosen}
        return;
      }
      for(const s of list[i]) if(!overlap(s.blocks,busy)) next(i+1,[...chosen,s],[...busy,...s.blocks]);
    })(0,[],fixed);
    return answer;
  }

  // 목표 학점을 전공과 교양으로 나눠, 전공은 트랙 추천 과목에서 교양은 부족한 졸업 요건과 트랙 추천 교양에서 고른다.
  // 이미 담은 일정은 그대로 두고 빈 시간에만 넣는다.
  function recommend(p,items=[],limit=18){
    const stats=Planner.progress(p), {rule,completed,plans}=stats, {t,partner}=rule;
    const index=p.semesters+1, half=+OFFERINGS.term.at(-1), year=Math.min(4,Math.ceil(index/2));
    const next=p.semesters*2+1;
    const ratings=p.targets.timetable?.ratings||{};
    // 강의평은 비슷한 순위의 과목끼리만 순서를 바꾼다. 진도 한 학기 차이를 넘지 않게 제한한다.
    const favor=c=>{const n=topRating(c,ratings);return n<0?0:Math.max(-0.6,Math.min(0.6,liking(n)*0.4))};
    const kept=items.map(resolve), fixed=kept.flatMap(k=>k.blocks);
    const rows=Planner.recommend(p,stats);
    const tracks=[t,partner].filter(Boolean);
    const roadmap=new Map(), advised=new Map();
    for(const r of rows) for(const name of r.names){
      const track=tracks.find(x=>x.area===r.area), c=find(name,track);
      // 로드맵에 실린 GLS 기초 교양으로 복수전공의 전공 과목 수를 채우지 않는다.
      if(c?.dept==="GLS" && (partner || track.major==="design")){advised.set(c,track);continue}
      if(c && !roadmap.has(c)) roadmap.set(c,r);
    }
    const plannedAreas=new Map(plans.map(c=>[key(c.name),c.area]));
    const areaOf=c=>plannedAreas.get(key(c.name)) || roadmap.get(c)?.area || tracks.find(x=>inDept(c,x))?.area || (c.area || c.dept==="GLS"?"general":"other");
    const asDone=(c,area=areaOf(c))=>({name:c.name,area,credits:c.credits,term:next,status:"done",grade:"A0"});

    // 다른 학기로 미룬 계획은 이수할 것으로 보고, 이번 학기 계획은 가장 먼저 배치한다.
    const soon=plans.filter(c=>c.term===next || !c.term), later=plans.filter(c=>c.term && c.term!==next);
    const done=[...completed,...later.map(c=>({...c,status:"done",grade:"A0"})),
      ...kept.filter(k=>k.section).map(k=>asDone(k.section.course))];
    const names=new Set(), alias=new Set();
    const note=(name,en="")=>{names.add(key(name));for(const e of [english(name),english(en)]) if(e) alias.add(e)};
    done.forEach(c=>note(c.name));
    kept.forEach(k=>k.section && note(k.name,k.section.course.en));
    const taken=c=>names.has(key(c.name)) || alias.has(english(c.name)) || alias.has(english(c.en));
    const finished=completed.map(c=>series(c.name)).filter(Boolean);
    const free=c=>chapel(c) || training(c) || /^사회봉사/.test(c.name);
    const now=new Set(kept.filter(k=>k.section).map(k=>series(k.name)?.base).filter(Boolean));
    function ready(c){
      const s=series(c.name);
      if(s){
        if(now.has(s.base)) return false;
        if(!free(c)){
          const best=Math.max(0,...finished.filter(f=>f.base===s.base).map(f=>f.n));
          if(s.n<=best || s.n>best+1) return false;
        }
      }
      // 미분을 배우기 전에는 이어지는 수학 과목을 권하지 않는다.
      if(/^(미분방정식과응용|공학수학)$/.test(key(c.name)) && ![...names].some(n=>/^calculus|^수학\d/.test(n))) return false;
      // 실험은 같은 이름의 강의를 먼저 들었거나 함께 담을 때만 추천한다.
      const lab=key(c.name).match(/^(.+)실험[12]?$/);
      return !lab || [...names].some(n=>n.startsWith(lab[1]) && !n.includes("실험"));
    }

    const picked=[], reasons=new Map(), rejected=new Set();
    let load=kept.reduce((n,k)=>n+(k.section && !training(k.section.course)?k.credits:0),0);
    function add(c,reason){
      if(items.length+picked.length>=MAX_ITEMS || rejected.has(c)) return false;
      const cost=training(c)?0:c.credits;
      if(load+cost>limit) return false;
      if(!arrange([...picked,c],fixed)){rejected.add(c);return false}
      picked.push(c);
      reasons.set(c.code,reason);
      load+=cost;
      done.push(asDone(c));
      note(c.name,c.en);
      const s=series(c.name);
      if(s) now.add(s.base);
      return true;
    }
    for(const plan of soon){
      const c=find(plan.name,tracks.find(x=>x.area===plan.area));
      if(c && !taken(c)) add(c,"나의 로드맵 계획");
    }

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
    // 채플·교양 과목은 이름으로 영역을 찾을 수 있는 것만 다룬다. 외국인·신입생 전용 과목은 뺀다.
    const pool=courses.filter(c=>(c.area || c.dept==="GLS") && !/외국인|English Chapel/.test(c.name)
      && !["","korean","english1"].includes(Graduation.detect(c.name,p.admissionYear)) && !(year>1 && c.name==="1학년 세미나"));
    const steps=["englishfoundation","englishcommunication","englishreadingandcomposition","eap"];
    const passedStep=Math.max(-1,...completed.map(c=>steps.findIndex(s=>key(c.name).startsWith(s))));
    const needEnglish=!p.targets.audit?.eap && passedStep<3;
    function generals(before){
      const list=[];
      for(const c of pool){
        if(taken(c) || rejected.has(c) || !ready(c)) continue;
        const g=gain(before,c);
        if(!g) continue;
        const timed=c.sections.some(s=>s.blocks.length);
        list.push({c,must:g.must,reason:(advised.has(c)?advised.get(c).group+" 트랙 추천 교양 · ":"졸업 요건 · ")+g.title,score:(g.must?0:2)-(advised.has(c)?1.5:0)+(levelOf(c)>year?2:0)
          -favor(c)+(timed || free(c)?0:1.5)+(!g.must && c.credits>g.short?0.3:0)});
      }
      if(needEnglish && passedStep>=0){
        const c=courses.find(c=>key(c.name).startsWith(steps[passedStep+1]));
        // 6학기부터는 영어1 미이수 시 신청 학점이 제한되므로 그전에 마치도록 앞세운다.
        if(c && !taken(c) && !rejected.has(c)) list.push({c,must:true,reason:"졸업 요건 · 영어1 다음 단계",score:index>=5?-0.5:0});
      }
      return list.sort((a,b)=>a.score-b.score);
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
    const eligible=(c,r)=>!r.blocked.length && ready(c) &&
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
        list.push({c,score:distance-favor(c)-(r.retry?6:0)-(required?.must?0.7:required?0.4:0)-(r.must?0.6:0)
            +(c.sections.some(s=>s.blocks.length)?0:3),
          reason:[r.retry?"재수강":r.group+" 트랙 추천",r.source,required?"전공필수":r.must?"필수":""].filter(Boolean).join(" · ")});
      }
      return list.sort((a,b)=>a.score-b.score);
    }

    // 이번 시간표에 담긴 분반은 분자에만 넣어 남은 학점에서 두 번 차감하지 않는다.
    const fixedCourses=kept.filter(k=>k.section).map(k=>k.section.course);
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
          if(!arrange([...picked,a.c,b.c],fixed)) continue;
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
    function fillGeneral(maxCourses){
      while(load<limit && mix().general<maxCourses){
        const options=generals(audit(done));
        // 1학점 과목만 연달아 골라 교양 수가 늘지 않도록 남은 자리당 필요한 학점을 고려한다.
        const n=mix().general, space=limit-load;
        const target=n && space<=3?space:Math.min(3,Math.ceil(space/Math.max(1,3-n)));
        // 2~3학점만 남아도 교양 두 과목을 담을 수 있도록 한 자리를 남긴다.
        const fit=c=>!n && space<=3 && c.credits>=space ? -1 : Number(c.credits>=target);
        options.sort((a,b)=>fit(b.c)-fit(a.c));
        if(options.some(x=>add(x.c,x.reason))) continue;
        if(leftOf("general",rule.general)<=0) break;
        const added=[...advised].sort((a,b)=>favor(b[0])-favor(a[0])).some(([c,x])=>
          !taken(c) && !rejected.has(c) && levelOf(c)<=year && ready(c) && add(c,x.group+" 트랙 추천 교양"));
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

    const chosen=arrange(picked,fixed,true,ratings)||[];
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
        const pending=rows.filter(r=>r.area===x.area && !r.blocked.length && !r.names.some(n=>find(n,x)))
          .sort((a,b)=>a.year-b.year || Number(placeOf(b)?.half===half)-Number(placeOf(a)?.half===half)
            || Number(b.must)-Number(a.must)).slice(0,3).map(r=>r.name);
        return pending.length?"이번 개설 자료에서 전공 분반을 찾지 못했습니다. HISNet에서 "+pending.join(", ")+" 등의 개설 여부를 확인하세요."
          :"이수 내역과 수강 계획을 제외한 전공 후보가 없습니다.";
      }
      const options=matching.filter(([c,r])=>eligible(c,r));
      if(!options.length) return "현재 진도와 선수 조건에 맞는 전공 분반을 찾지 못했습니다.";
      if(options.every(([c])=>c.sections.every(s=>overlap(s.blocks,fixed)))) return "모든 후보 분반이 기존 일정과 겹칩니다.";
      if(items.length+picked.length>=MAX_ITEMS || options.every(([c])=>load+c.credits>limit))
        return "남은 학점이나 시간표의 빈자리가 부족합니다.";
      return "다른 추천 과목과 함께 배치할 수 있는 분반을 찾지 못했습니다.";
    }
    const breakdown=progress.map(({track:x,...pace})=>{
      const count=inArea(x.area).length;
      return {name:x.group,track:x.name,...pace,count,credits:assigned(x.area),
        notice:partner && !count?missingReason(x):""};
    });
    return {counts:mix(),progress:breakdown,items:chosen.map(s=>({id:s.id})),reasons,absent,index,year:Math.ceil(index/2),half:index%2?1:2,load,limit,
      askEnglish:needEnglish && passedStep<0 && p.admissionYear>=2015};
  }

  return {DAYS,MAX_TABLES,MAX_ITEMS,MAX_RATINGS,score,term:OFFERINGS.term,courses,sections,blocks,valid,resolve,overlap,clash,credits,recommend};
})();
