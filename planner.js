// 한동대학교 학사 안내의 졸업학점 구성과 학부별 전공선택 허용 범위표.
// 트랙 번호는 data.js의 순서를 따르며, 학점은 전공 그룹별로 합산한다.
const Planner = (() => {
  const programs=MAJORS.flatMap(m=>m.tracks.map((t,i)=>({
    code:m.id+"-"+(i+1), area:m.id+":"+t.group, major:m.id, track:i, ...t
  })));
  const find=code=>programs.find(p=>p.code===code);
  const selected=p=>find(p.major+"-"+(p.track+1));
  const cs="csee:컴퓨터공학", ee="csee:전자공학";
  const double=(credits,mode="standard")=>({mode,credits,second:33,label:"복수전공 "+credits+" + 33"});
  // 공학인증 심화는 교양 합계가 공통 기준보다 많으므로 general로 따로 지정한다.
  const single=(credits,general)=>({mode:"solo",credits,second:0,...(general && {general}),
    label:"단수심화 "+credits+(general?" · 공학인증":"")});
  const base=(year,rule)=>year>=2015?{total:130,general:rule?.general||52}:{total:140,general:40};
  function choices(year,t) {
    if(!t) return [{mode:"undecided",credits:0,second:0,label:"전공 미정"}];
    if(t.group==="특화 프로그램") return [{mode:"program",credits:0,second:0,label:"특화 프로그램 · 학위 전공 별도 확인"}];
    if(t.area===cs){
      const result=[double(year>=2019?45:year>=2017?40:33)];
      if(year<2019) result.push(double(45,"intensive"));
      if(year>=2017) result.push({...double(33,"paired"),label:"컴퓨터공학 33 + 전자공학 33"});
      return [...result,single(60,58)];
    }
    if(t.area===ee) return [double(33),single(60,56)];
    const secondary={mode:"secondary",credits:33,second:0,label:"2전공 33 · 1전공 별도 확인"};
    if(t.code==="ai-4" || t.code==="ai-5") return [secondary];
    // 1전공을 기본으로 하되, 이미 2전공 기준으로 저장한 기록도 유지되도록 선택지를 남긴다.
    if(t.code==="convergence-1" || t.group==="데이터사이언스") return [double(33),double(45,"intensive"),secondary];
    if(t.group==="AI융합") return [double(33),secondary];
    const result=[double(33)];
    if(["biz","intl","law","welfare","comm","mech","design","life"].includes(t.major)) result.push(double(45,"intensive"));
    if(t.major==="life") result.push(single(66));
    return result;
  }
  function partners(year,t,mode) {
    if(!t || !choices(year,t).find(c=>c.mode===mode)?.second) return [];
    return programs.filter(x=>{
      if(x.area===t.area || x.group==="특화 프로그램") return false;
      if(mode==="paired") return x.area===ee;
      if(t.area===cs && (["AI융합","데이터사이언스"].includes(x.group) ||
          (year<=2018 && !["경영학","창업","글로벌한국학","전자공학"].includes(x.group)))) return false;
      if(t.area===ee && x.group==="전자제어공학") return false;
      if(x.area===cs && ["AI융합","데이터사이언스"].includes(t.group)) return false;
      if(x.code==="ai-4" && t.major!=="biz" || x.code==="ai-5" && t.major!=="life") return false;
      return true;
    });
  }
  // 학점만으로 판정할 수 없는 전공 선택 조건. 학사운영안내의 복수전공 허용범위를 따른다.
  function cautions(t,partner) {
    const picked=[t,partner].filter(Boolean), notes=[];
    if(picked.some(x=>x.code==="convergence-2"))
      notes.push("글로벌한국학 한국언어문화는 외국인 학생만 전공으로 선택할 수 있습니다.");
    if(picked.some(x=>x.code==="ai-2" || x.code==="ai-3"))
      notes.push("AI융합 ICT·ACE 트랙은 함께 이수할 수 있는 전공이 제한됩니다. HISNet 전공변경 공지를 확인하세요.");
    if(t?.group==="기계공학" && partner?.group==="전자공학")
      notes.push("기계공학 1전공과 전자공학 2전공은 양쪽 학부장의 승인이 있어야 합니다.");
    return notes;
  }
  function requirements(p) {
    const t=selected(p), year=p.admissionYear;
    const {total}=base(year);
    const modes=choices(year,t), saved=p.targets.degree;
    const target=t?p.targets[t.area]||0:0;
    // 이전 버전의 직접 입력값은 자동 기준과 다를 때 보존한다.
    const legacy=!saved && ((p.total && p.total!==total) || (target && target!==modes[0].credits));
    if(legacy || saved?.mode==="manual")
      return {t,mode:"manual",label:"직접 설정",total:p.total,credits:target,general:p.targets.general||0,second:0};
    const rule=modes.find(c=>c.mode===saved?.mode)||modes[0];
    const list=partners(year,t,rule.mode);
    const partner=list.find(x=>x.code===saved?.second) || (rule.mode==="paired"?list[0]:null);
    return {...rule,...base(year,rule),t,partner};
  }
  function validDegree(p){
    const d=p.targets.degree;
    if(d===undefined) return true;
    if(!d || typeof d.second!=="string") return false;
    const t=selected(p);
    return (d.mode==="manual" || choices(p.admissionYear,t).some(c=>c.mode===d.mode))
      && (!d.second || partners(p.admissionYear,t,d.mode).some(x=>x.code===d.second));
  }
  // 공학인증 심화는 등록한 구분과 관계없이 이산수학을 BSM(교양), C프로그래밍을 전공으로 심사한다.
  const languageC=["c프로그래밍","c프로그래밍(전산전자)","cprogramming"];
  function areaOf(c,rule){
    if(rule.t?.area!==cs || rule.mode!=="solo" || rule.general!==58) return c.area;
    if(c.area===cs && key(c.name)==="이산수학") return "general";
    return c.area==="general" && !c.category && languageC.includes(key(c.name))?cs:c.area;
  }
  function progress(p) {
    const rule=requirements(p);
    const completed=p.courses.filter(Academic.passed);
    const plans=p.courses.flatMap((c,i)=>{
      if(c.status==="planned") return [{...c,i}];
      return c.retryTerm?[{...c,i,status:"planned",grade:"",term:c.retryTerm}]:[];
    });
    function count(area,target){
      const matches=c=>area===undefined || areaOf(c,rule)===area;
      const earned=Academic.sum(completed.filter(matches)), planned=Academic.sum(plans.filter(matches));
      const left=Math.max(0,target-earned);
      return {target,earned,planned,left,after:Math.max(0,left-planned)};
    }
    return {rule,plans,completed,total:count(undefined,rule.total),general:count("general",rule.general),
      first:count(rule.t?.area||"",rule.credits),second:count(rule.partner?.area||"",rule.second)};
  }

  const key=name=>name.normalize("NFC").toLowerCase().replace(/\s+/g,"").replace(/데이타/g,"데이터").replace(/알고리듬/g,"알고리즘");
  const alternatives=name=>name.split(/\s+또는\s+/);
  function graduation(stats){
    const {rule,completed,total,general,first,second}=stats;
    const {t,partner}=rule;
    const rows=[];
    function add(title,item,configured=true){
      const known=!!item.target && configured;
      rows.push({...item,title,known,met:known && item.left===0});
    }
    add("총 이수",total);
    add(rule.mode!=="manual" && rule.total===140?"일반기초교양":"교양",general);
    if(rule.mode==="secondary") add("1전공",{target:0},false);
    const title=rule.mode==="secondary"?"2전공":rule.second?"1전공":"전공";
    add(title+(t?" · "+t.group:""),first,!!t && t.group!=="특화 프로그램");
    if(rule.second) add("2전공"+(partner?" · "+partner.group:""),second,!!partner);

    const needsSetup=rows.some(row=>!row.known);
    const met=rows.every(row=>row.met);
    // 트랙의 별표에는 필수선수 등도 포함되므로 학점 판정과 구분해 안내한다.
    const passed=new Set(completed.map(c=>key(c.name)));
    const tracks=[];
    for(const track of [t,partner].filter(Boolean)){
      const required=new Map();
      for(const [,list] of [...track.years.flatMap(y=>y.rows),...(track.extra||[])]){
        for(const raw of list.split("|")){
          if(!raw.endsWith("*")) continue;
          const name=raw.slice(0,-1).trim();
          required.set(key(name),name);
        }
      }
      const missing=[...required.values()].filter(name=>!alternatives(name).some(n=>passed.has(key(n))));
      if(required.size) tracks.push({group:track.group,total:required.size,missing});
    }
    return {rows,needsSetup,met,tracks};
  }

  // 수강한 시점이 아니라 트랙에 적힌 권장 학년을 기준으로 전공별 진도를 구한다.
  function nextLevel(track,completed){
    const passed=new Set(completed.filter(c=>c.area===track.area).map(c=>key(c.name)));
    const matched=new Set();
    let latest=0;
    for(const {y,rows} of track.years){
      if(!/^[1-4]$/.test(y)) continue;
      for(const [,list] of rows){
        for(const raw of list.split("|")){
          for(const name of alternatives(raw.replace(/\*$/,""))){
            const k=key(name);
            if(passed.has(k) && !matched.has(k)){
              matched.add(k);
              latest=Math.max(latest,+y);
            }
          }
        }
      }
    }
    return latest?latest+1:0;
  }

  // 동일 과목과 대체 과목은 첫 권장 학기에 한 번만 센다. 계획과 미이수는 진도를 올리지 않는다.
  function trackProgress(track,completed){
    const passed=new Set(completed.filter(c=>c.area===track.area && Academic.passed(c)).map(c=>key(c.name)));
    const seen=new Set(), hits=Array(9).fill(0);
    for(const {y,rows} of track.years){
      if(!/^[1-4]$/.test(y)) continue;
      for(const [label,list] of rows){
        if(!/^[12]학기/.test(label)) continue;
        const at=(+y-1)*2+Number(label[0]);
        for(const raw of list.split("|").filter(Boolean)){
          const keys=alternatives(raw.replace(/\*$/,"")).map(key);
          if(keys.some(k=>passed.has(k) && !seen.has(k))) hits[at]++;
          keys.forEach(k=>seen.add(k));
        }
      }
    }
    const terms=hits.map((n,i)=>n?i:0).filter(Boolean);
    const last=terms.at(-1)||0, prior=terms.at(-2)||0;
    // 중간 학기를 건너뛰고 상위 과목 하나만 미리 들은 경우 그 한 과목으로 진도를 건너뛰지 않는다.
    const isolated=prior>=3 && last>prior+1 && hits[last]===1;
    return {last,through:isolated?prior:last,matched:hits.reduce((a,b)=>a+b,0)};
  }
  const lastTerm=(track,completed)=>trackProgress(track,completed).last;

  function recommend(p,stats=progress(p)){
    const {rule,plans,completed}=stats;
    const used=new Set([...completed,...plans].flatMap(c=>alternatives(c.name).map(key)));
    const failed=new Map(p.courses.filter(Academic.failed).map(c=>[key(c.name),c]));
    const next=p.semesters*2+1;
    const end=Math.max(15,Math.ceil((p.semesters+1)/2)*4-1);
    const results=[];
    for(const [t,gap] of [[rule.t,stats.first],[rule.partner,stats.second]]){
      if(!t) continue;
      const level=nextLevel(t,completed);
      const rows=new Map();
      function collect(list,term,source){
        for(const raw of list.split("|").filter(Boolean)){
          const name=raw.replace(/\*$/,"").trim();
          const names=alternatives(name), keys=names.map(key);
          if(keys.some(k=>used.has(k))) continue;
          const retry=keys.map(k=>failed.get(k)).find(Boolean);
          const must=raw.endsWith("*");
          if(gap.target && !gap.after && !must && !retry) continue;
          // 지난 학기 과목은 같은 학기 구분의 다음 기회로 이동하고 개설 확인을 표시한다.
          let when=term;
          if(when && when<next) when+=4*Math.ceil((next-when)/4);
          if(when>end) when=0;
          const year=Math.ceil(term/4);
          const priority=!!when && year===level && year<Math.ceil(when/4);
          const score=when===0?1000:when+(priority?-0.25:term<next?0.25:0);
          const old=rows.get(key(name));
          if(old && old.score<=score){old.must ||= must;continue}
          rows.set(key(name),{name,names,area:t.area,group:t.group,term:when,source,score,year,priority,
            moved:!!term && term<next,must:must||!!old?.must,retry});
        }
      }
      for(const {y,rows:courseRows} of t.years) for(const [label,list] of courseRows){
        const dated=/^[1-4]$/.test(y) && /^[12]학기/.test(label);
        if(t.code==="ai-4" && t===rule.partner && label!==rule.t.group) continue;
        const term=dated?(+y-1)*4+(label[0]==="1"?1:3):0;
        const source=(/^[\d·]+$/.test(y)?y+"학년":y)+" "+label;
        collect(list,term,source);
      }
      for(const [label,list] of t.extra||[]) collect(list,0,label);
      for(const row of rows.values()){
        const keys=row.names.map(key);
        if(keys.some(k=>used.has(k))) continue;
        const prior=t.requires?.[row.name]||[];
        row.blocked=prior.filter(name=>!completed.some(c=>key(c.name)===key(name))
          && !plans.some(c=>key(c.name)===key(name) && c.term>0 && c.term<row.term));
        if(row.blocked.length){row.term=0;row.priority=false}
        keys.forEach(k=>used.add(k));
        results.push(row);
      }
    }
    // 우선 추천이 실제로 있는 학기에만 같은 전공의 상위 학년 선택 과목을 접어 둔다.
    const focus=new Map(results.filter(r=>r.priority).map(r=>[r.area+"/"+r.term,r.year]));
    for(const r of results){
      const level=focus.get(r.area+"/"+r.term);
      r.advanced=!!level && r.year>level && !r.must && !r.retry;
    }
    return results.sort((a,b)=>Number(b.must)-Number(a.must)||Number(!!b.retry)-Number(!!a.retry)
      ||Number(b.priority)-Number(a.priority)||Number(a.advanced)-Number(b.advanced)||Number(a.moved)-Number(b.moved));
  }
  return {programs,find,selected,base,choices,partners,cautions,requirements,areaOf,validDegree,progress,graduation,recommend,trackProgress,lastTerm,key};
})();
