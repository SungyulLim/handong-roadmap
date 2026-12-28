// 성적표 텍스트를 검토용 행으로 변환한다. 최종 저장에는 과목 필드만 사용한다.
const Transcript = (() => {
  const grades=[...Object.keys(Academic.grades),"P","NP"];
  const clean=s=>s.normalize("NFKC").replace(/[|│┃¦]/g,"  ").replace(/[−–]/g,"-").trim();
  const compact=s=>s.replace(/\s+/g,"");
  const gradeOf=s=>{
    const v=compact(s).toUpperCase().replace(/^(?:PASS|PP)$/,"P").replace(/^(?:FAIL|NONPASS)$/,"NP")
      .replace(/^([ABCD])[OØ°]?$/,(_,letter)=>letter+"0");
    return grades.includes(v)?v:"";
  };
  const creditOf=s=>{
    const v=compact(s).replace(/학점$/,"").replace(",",".").replace(/^\./,"0.");
    return /^\d{1,2}(?:\.[05]0*)?$/.test(v) && +v<=30?String(+v):"";
  };
  const category=/^(?:제?[12]전공(?:필수|선택)?|전공(?:필수|선택|기초)?|전필|전선|교양(?:필수|선택|선필|선택필수)?|교필|교선|실무(?:필수|선택)?|자유선택|일반선택|자선|기타)$/;
  const isCode=s=>/^[A-Z]{2,6}[- ]?\d{3,6}(?:[-_]\d{1,3})?$/i.test(s);
  function areaOf(type,name,profile){
    const {t,partner}=Planner.requirements(profile);
    if(/^(교|실무)/.test(type)) return "general";
    if(/^(기타|일반|자)/.test(type)) return "other";
    if(/^제?2전공/.test(type)) return partner?.area||"";
    if(/^제?1전공/.test(type)) return t?.area||"";
    const prior=profile.courses.find(c=>Planner.key(c.name)===Planner.key(name));
    if(prior) return prior.area;
    const matches=[t,partner].filter(Boolean).filter(x=>x.years.some(y=>y.rows.some(([,list])=>
      list.split("|").some(v=>Planner.key(v.replace(/\*$/,""))===Planner.key(name)))));
    if(matches.length===1) return matches[0].area;
    if(/^전/.test(type) && !partner) return t?.area||"";
    return "";
  }
  function heading(line){
    const m=compact(line).match(/^(?:[\[(<【])?((?:19|20)\d{2})(?:학년도?|년도?|[-.\/])제?(1|2|여름|겨울|하계|동계)(?:계절)?(?:학기|(?=$|[\])>】]))/);
    return m?m[1]+"년 "+m[2]+"학기":"";
  }
  function columns(line){
    const cells=line.split(/\s{2,}|\t/).map(compact).filter(Boolean);
    const idx=re=>cells.findIndex(x=>re.test(x));
    const name=idx(/^(?:교과목명|과목명|강좌명|교과목|과목|coursetitle|coursename)$/i);
    const credit=idx(/^(?:학점|이수학점|취득학점|credits?)$/i);
    const grade=idx(/^(?:등급|성적|학점등급|평가|grade)$/i);
    const type=idx(/^(?:구분|이수구분|이수영역|영역|분류)$/);
    return Math.min(name,credit,grade)>=0?{name,credit,grade,type,length:cells.length}:null;
  }
  // 한동 성적조회 표에는 빈 재이수 칸이 있고 학점과 분반이 붙어 보일 수 있다.
  // 과목코드와 분반을 기준으로 과목명을 자르고, 평점 바로 앞에서 등급을 읽는다.
  function schoolRow(line,english){
    const match=line.match(/^(.{0,14}?)\s*([a-z]{2,6}\s*[-]?\d{4,6})\s+(.+?)\s+(\d{1,2}(?:[.,]\d+)?|[.,]5)\s+([0-9O]{2})\s+(.+)$/i);
    if(!match) return null;
    const [,prefix,,title,credit,,tail]=match;
    const readGrade=s=>{
      const m=s?.match(/(?:^|\s)(NP|P|F|[ABCD]\s*[+0O]?)(?:\s+\d(?:[.,]?\d+)?(?:\s|$)|$)/i);
      return m?gradeOf(m[1]):"";
    };
    const name=title.replace(/\s+/g," ").trim();
    if(!/[가-힣A-Za-z]/.test(name) || name.length>150) return null;
    return {name,type:compact(prefix),credits:creditOf(credit),grade:readGrade(tail)||readGrade(english)};
  }
  // 학기별 조회에서는 뒤쪽 재이수·비고 칸이 자주 비어 있다.
  // 행 길이와 관계없이 이수구분 뒤의 세 칸을 학점, 성적, 평점 순으로 읽는다.
  function termRow(line,english){
    const cells=line.split(/\s{2,}|\t/).map(x=>x.trim()).filter(Boolean);
    let name,type,credit,letter,point;
    if(cells.length>=4 && category.test(compact(cells[2]))){
      [,name,type,credit,letter,point]=cells;
      type=compact(type);
    }else{
      const parts=line.split(/\s+/);
      const at=parts.findIndex((s,i)=>i>=2 && category.test(s));
      if(at<2){
        if(cells.length<4 || !isCode(cells[0])) return null;
        [,name,,credit,letter,point]=cells;
        type="";
      }else{
        name=parts.slice(1,at).join(" ");
        [type,credit,letter,point]=parts.slice(at);
      }
    }
    const credits=creditOf(credit||"");
    let grade=gradeOf(letter||"");
    if(!grade && english){
      const m=english.match(/(?:^|\s)[.,\d]+\s+(NP|PP?|F|[ABCD][+0O]?)\s+[.,\d]+(?:\s|$)/i);
      if(m) grade=gradeOf(m[1]);
    }
    // 0점만으로는 P, NP, F를 구분할 수 없다. 양수 평점만 등급 복구에 쓴다.
    const score=Number(point?.replace(",",".").replace(/^([1-4])5$/,"$1.5"));
    const inferred=score>0 && Object.keys(Academic.grades).find(g=>Academic.grades[g]===score);
    if(!grade && inferred) grade=inferred;
    else if(grade && (inferred || score===0) && (Academic.grades[grade]??0)!==score) grade="";
    return {name,type,credits,grade};
  }
  function parseLine(line,head,english){
    const cells=line.split(/\s{2,}|\t/).map(x=>x.trim()).filter(Boolean);
    let name="",type="",credits="",grade="";
    if(head && cells.length===head.length){
      name=cells[head.name];
      type=compact(cells[head.type]||"");
      credits=creditOf(cells[head.credit]);
      grade=gradeOf(cells[head.grade]);
    }
    if(!name || (!credits && !grade)){
      const tokens=line.replace(/(\d)([ABCDPF][+0O]?|NP)(?=\s|$)/gi,"$1 $2")
        .replace(/([ABCD])\s+\+/gi,"$1+").split(/\s+/);
      if(tokens.length<3) return null;
      let ci=-1,gi=-1;
      for(let i=tokens.length-1;i>0;i--){
        const g=gradeOf(tokens[i]);
        if(!g && !/^(?:8[0O+]|『)$/i.test(tokens[i])) continue;
        for(const j of [i-1,i+1,i-2]){
          if(j>0 && j<tokens.length && creditOf(tokens[j])!==""){
            ci=j;gi=i;grade=g;credits=creditOf(tokens[j]);break;
          }
        }
        if(gi>=0) break;
      }
      if(ci<0) return null;
      const prefix=tokens.slice(0,Math.min(ci,gi));
      if(/^\d{1,2}[.)]?$/.test(prefix[0]) && prefix.length>1) prefix.shift();
      name=prefix.filter(x=>{
        if(category.test(x)){type=x;return false}
        return !isCode(x);
      }).join(" ");
    }
    if(!grade && english){
      const e=english.split(/\s+/);
      for(let i=e.length-1;i>0;i--){
        if(gradeOf(e[i]) && /^\d/.test(e[i-1])){grade=gradeOf(e[i]);break}
      }
    }
    name=name.replace(/\s+/g," ").trim();
    if(!/[가-힣A-Za-z]/.test(name) || isCode(name) || name.length>150 || (!credits && !grade)) return null;
    return {name,type,credits,grade};
  }
  // 졸업심사표는 한 영역 안에도 여러 학기가 있다. 연도와 학기는 각 행에서 읽는다.
  const historyPattern=/^(.{0,16}?)((?:19|20)\d{2})\s+([1-4])\s+([a-z0-9<]{2,6}\s*\d{4,6})\s+(.+)$/i;
  const historyCells=line=>clean(line).replace(/[_~、]+/g," ").trim().match(historyPattern);
  function historyRow(line,english,profile){
    const m=historyCells(line);
    if(!m) return null;
    const [,prefix,year,half,rawCode,tail]=m;
    const alt=historyCells(english||"");
    const same=alt && alt[2]===year && alt[3]===half;
    const codes=[rawCode,...(same?[alt[4]]:[])].map(s=>compact(s).toUpperCase());
    const catalog=typeof OFFERINGS==="undefined"?[]:OFFERINGS.courses;
    const course=codes.map(code=>catalog.find(c=>c[0]===code)).find(Boolean);
    const code=course?.[0]||codes.find(c=>isCode(c))||codes[0];
    const split=s=>s.replace(/\s+/g," ").replace(/([ABCD])\s+\+/gi,"$1+").replace(/(\d)([ABCDPFN])/gi,"$1 $2").match(/^(.+)\s+(\d{1,2}(?:[.,][05])?|[.,]5)(?:\s*[(]\d+(?:\.\d+)?[)])?\s+(\S{1,5})(?:\s+.*)?$/);
    const cells=split(tail),other=same && split(alt[5]);
    if(!cells && !course) return null;
    let name=cells?.[1].trim()||course[1];
    const type=compact(prefix).replace(/[^\uac00-\ud7a3\d]/g,"");
    if(course && Planner.key(name)===Planner.key(course[1])) name=course[1];
    const area=areaOf(type,name,profile) || (course?.[4] && !/^전/.test(type)?"general":"");
    const grade=gradeOf(cells?.[3]||"") || gradeOf(other?.[3]||"");
    const credits=creditOf(cells?.[2]||"");
    return {name,type,area,credits,grade,semester:year+"년 "+half+"학기",code};
  }
  // 두 인식 결과를 글자 위치로 합친다. 읽지 못한 행도 별도의 검토 항목으로 유지한다.
  function historyGrid(bands,first,second,profile,cellGrades=[]){
    const catalog=typeof OFFERINGS==="undefined"?[]:OFFERINGS.courses;
    const words=tsv=>tsv.split("\n").map(s=>s.split("\t")).filter(a=>a[0]==="5")
      .map(a=>({x:+a[6]+a[8]/2,y:+a[7]+a[9]/2,text:a[11]||""}));
    const sources=[words(first.tsv),words(second.tsv)];
    let anchors=0;
    const rows=bands.map(({left,width,y},index)=>{
      const [ko,en]=sources.map(list=>{
        const cells=Array.from({length:7},()=>[]);
        for(const word of list){
          if(Math.abs(word.y-y)>width*.015) continue;
          const x=(word.x-left)/width;
          const col=[.059,.119,.178,.296,.662,.721,.78].findIndex(edge=>x<edge);
          if(col>=0) cells[col].push(word);
        }
        return cells.map((cell,i)=>cell.sort((a,b)=>a.x-b.x).map(w=>w.text).join(i===4?" ":"")
          .replace(/[_~、ㆍ]+/g,"").trim());
      });
      const values=i=>[ko[i],en[i]].map(s=>s.toUpperCase());
      const year=values(1).find(s=>/^(19|20)\d{2}$/.test(s));
      const half=values(2).map(s=>s.replace(/^[ㅣI|L!]$/,"1")).find(s=>/^[1-4]$/.test(s));
      const codes=values(3).map(s=>s.replace(/^([A-Z]{3})(.{5})$/,(_,p,n)=>p+n.replace(/[IL!|]/g,"1").replace(/O/g,"0")));
      const type=ko[0],raw=ko[4].replace(/\s+/g," ");
      const byCode=codes.map(code=>catalog.find(c=>c[0]===code)).find(Boolean);
      const matches=!byCode && raw?catalog.filter(c=>Planner.key(c[1])===Planner.key(raw)):[];
      const course=byCode || (matches.length===1?matches[0]:null);
      const code=course?.[0]||codes.find(isCode)||codes[0];
      if(year && half && isCode(code)) anchors++;
      const name=course?.[1]||raw;
      const corrected=course && (!byCode || Planner.key(raw)!==Planner.key(name));
      const area=areaOf(type,name,profile) || (course?.[4] && !/^전/.test(type)?"general":"");
      const tableGrade=values(6).map(s=>gradeOf(s.replace(/^([ABCD])O?D$/,(_,letter)=>letter+"0"))).find(Boolean)||"";
      // 동일한 행에서 유효한 두 등급이 충돌하면 사용자가 원본을 확인하도록 비운다.
      const cellGrade=cellGrades[index];
      const grade=tableGrade && cellGrade && tableGrade!==cellGrade?"":tableGrade||cellGrade||"";
      const credits=values(5).map(s=>creditOf(s.replace(/\(.*$/,"").replace(/^05$/,"0.5").replace(/^[OQ]$/,"0"))).find(Boolean)??"";
      const semester=year && half?year+"년 "+half+"학기":"학기 확인 · "+(index+1)+"번째 행";
      return {name,type,code,area,credits,grade,semester,review:!!corrected || !year || !half || !isCode(code) || !name || !credits || !grade || !area};
    });
    return anchors?rows:[];
  }
  function parse(text,profile,english=[]){
    const lines=text.split(/\r?\n/);
    const history=lines.map((line,i)=>historyRow(line,english[i],profile) ||
      (english[i] && historyRow(english[i],"",profile))).filter(Boolean);
    if(history.length) return history;
    let head=null,semester="";
    const rows=[];
    lines.forEach((raw,i)=>{
      const line=clean(raw);
      if(!line) return;
      const title=heading(line);
      if(title){semester=title;head=null;return}
      if(/학점분반/.test(compact(line)) && /담당교수|재이수|세부성적/.test(compact(line))){
        head={school:true};return;
      }
      if(/과목명이수구분학점성적평점/.test(compact(line))){
        head={term:true};return;
      }
      const header=columns(line);
      if(header){head=header;return}
      if(/학번|성명|생년월일|평점평균|평균평점|신청학점|취득학점|이수학점|총학점|총계|합계|백분율|석차|누계|과목명|학기성적|성적표|GPA|TOTAL/i.test(compact(line))) return;
      const school=head?.school || (!head && /재이수|선택$|^(전공|교양).*?[A-Za-z]{2,6}\d{4,6}\s+.+\s+[.0-9]+\s+\d{2}\s+/.test(line));
      const row=head?.term?termRow(line,english[i]):school?schoolRow(line,english[i]):parseLine(line,head,english[i]);
      if(!row) return;
      row.area=areaOf(row.type,row.name,profile);
      rows.push({...row,semester});
    });
    return rows;
  }
  // 영문 모델로 다시 읽은 등급은 동일한 높이의 행에서만 보완한다.
  function aligned(first,second){
    const bands=tsv=>tsv.split("\n").map(s=>s.split("\t")).filter(a=>a[0]==="4")
      .map(a=>({id:a.slice(1,5).join(":"),y:+a[7]+a[9]/2,h:+a[9]}));
    const lines=bands(first.tsv),other=bands(second.tsv);
    const textLines=first.text.split("\n");
    if(lines.length!==textLines.filter(s=>s.trim()).length) return [];
    const words=new Map();
    for(const s of second.tsv.split("\n")){
      const a=s.split("\t");
      if(a[0]!=="5") continue;
      const id=a.slice(1,5).join(":");
      words.set(id,((words.get(id)||"")+" "+a[11]).trim());
    }
    let n=0;
    return textLines.map(s=>{
      if(!s.trim()) return "";
      const l=lines[n++];
      const matches=other.filter(o=>Math.abs(o.y-l.y)<Math.max(l.h,o.h)*0.45);
      return matches.length===1?words.get(matches[0].id):"";
    });
  }
  function merge(profile,items){
    const courses=profile.courses.slice(), keys=new Set();
    let updated=0;
    for(const row of items){
      const name=row.name.trim().normalize("NFC"), key=Planner.key(name);
      if(!name || !(+row.term>0) || !row.area || !grades.includes(row.grade) || creditOf(String(row.credits))==="")
        throw new Error("선택한 과목의 학기, 과목명, 이수 구분, 학점과 성적을 확인하세요.");
      if(keys.has(key)) throw new Error("같은 과목을 두 번 선택했습니다. 한 행만 남겨 주세요.");
      keys.add(key);
      const idx=courses.findIndex(c=>Planner.key(c.name)===key);
      const course={name,credits:+row.credits,grade:row.grade,area:row.area,term:+row.term,status:"done"};
      // 사진에 없는 졸업심사 정보는 이수 구분이 같을 때 기존 기록에서 이어받는다.
      const old=courses[idx];
      if(old?.area===course.area){
        for(const k of ["category","english"]) if(old[k]) course[k]=old[k];
        if(old.design && old.design<=course.credits) course.design=old.design;
      }
      if(idx<0) courses.push(course);
      else {courses[idx]=course;updated++}
    }
    if(!items.length) throw new Error("등록할 과목을 선택하세요.");
    Academic.validate({...profile,courses});
    return {courses,updated};
  }
  return {parse,historyGrid,gradeOf,aligned,merge,grades};
})();
