const Academic = (() => {
  const grades={"A+":4.5,A0:4,"B+":3.5,B0:3,"C+":2.5,C0:2,"D+":1.5,D0:1,F:0};
  const currentYear=()=>new Date().getFullYear();
  const maxTerms=year=>2*(currentYear()-year+1);
  const sum=items=>items.reduce((total,c)=>total+c.credits,0);
  const failed=c=>c.grade==="F" || c.grade==="NP";
  const passed=c=>c.status==="done" && !failed(c);
  function average(items){
    const graded=items.filter(c=>c.status==="done" && Object.hasOwn(grades,c.grade) && c.credits>0);
    const credits=sum(graded);
    const points=graded.reduce((total,c)=>total+grades[c.grade]*c.credits,0);
    return {value:credits?(Math.floor(points*100/credits)/100).toFixed(2):"–",count:graded.length,credits};
  }
  function validSchool(year,n){
    return Number.isInteger(year) && year>=1995 && year<=currentYear()
      && Number.isInteger(n) && n>=0 && n<=maxTerms(year);
  }
  function validate(p){
    const m=MAJORS.find(m=>m.id===p.major);
    const okNumber=(n,max)=>typeof n==="number" && n>=0 && n<=max && Number.isInteger(n*2);
    const areas=new Set(["general","other",...MAJORS.flatMap(m=>m.tracks.map(t=>m.id+":"+t.group))]);
    if(!validSchool(p.admissionYear,p.semesters)) throw new Error("입학년도와 이수 학기 수를 확인하세요.");
    if((p.major==="" ? p.track!==null : !m || !Number.isInteger(p.track) || !m.tracks[p.track])
      || !okNumber(p.total,500) || !p.targets || typeof p.targets!=="object" || Array.isArray(p.targets)
      || !Object.entries(p.targets).every(([k,v])=>k==="degree" || (k==="audit" && Graduation.validChecks(v)) || (k==="timetable" && Timetable.valid(v)) || (areas.has(k)&&okNumber(v,500)))
      || !Planner.validDegree(p)
      || !Number.isInteger(p.version) || p.version<1
      || !Array.isArray(p.courses) || p.courses.length>500)
      throw new Error("학업 설정이나 수강 기록 형식을 확인하세요.");
    const seen=new Set();
    for(const c of p.courses){
      if(typeof c?.name!=="string" || !c.name.trim() || c.name.length>150 || !areas.has(c.area)
        || !okNumber(c.credits,30) || !Number.isInteger(c.term) || c.term<0 || c.term>Math.max(16,4*(currentYear()-1995+2))
        || (c.retryTerm!==undefined && (!failed(c) || !Number.isInteger(c.retryTerm) || c.retryTerm<1 || c.retryTerm>4*(currentYear()-1995+2)))
        || !["done","planned"].includes(c.status) || typeof c.grade!=="string"
        || (c.grade && (c.status!=="done" || ![...Object.keys(grades),"P","NP"].includes(c.grade))))
        throw new Error("과목명, 학점, 학기와 성적을 확인하세요.");
      if((c.category!==undefined || c.english!==undefined || c.design!==undefined) && !Graduation.validExtras(c))
        throw new Error("교양 세부 영역과 설계학점을 확인하세요. 설계학점은 과목 학점보다 클 수 없습니다.");
      const key=c.name.normalize("NFC").toLowerCase().replace(/\s+/g,"");
      if(seen.has(key)) throw new Error("이미 추가한 과목입니다.");
      seen.add(key);
    }
    return p;
  }
  return {grades,currentYear,maxTerms,sum,failed,passed,average,validSchool,validate};
})();
