const Account = (() => {
  const $ = id => document.getElementById(id);
  const {esc,normalize,navigate} = Roadmap;
  const majorById = id => MAJORS.find(m=>m.id===id);
  const welcome=$("welcome-form"), settings=$("settings-form"), editor=$("course-form");
  const terms=["학기 미지정"];
  const {grades,failed,average,sum}=Academic;
  const label = c=>c.status==="planned"?"계획":failed(c)?"미이수":"이수";
  const field=(id,track)=>id && Number.isInteger(track)?id+":"+majorById(id).tracks[track].group:"";
  const areas=new Map([["general","교양"],["other","기타"]]);
  for(const m of MAJORS) for(const t of m.tracks) areas.set(m.id+":"+t.group,"전공 · "+t.group);
  let user=null, next=null, editing=-1, timer, ready=false;
  let loginError="";
  const options=items=>items.map(([key,text])=>`<option value="${esc(String(key))}">${esc(text)}</option>`).join("");
  const majorOptions=MAJORS.map(m=>{
    const groups=[...new Set(m.tracks.map(t=>t.group))];
    return '<optgroup label="'+esc(m.name)+'">'+options(groups.map(g=>[m.id+":"+g,g]))+'</optgroup>';
  }).join("");
  editor.elements.area.innerHTML='<option value="">이수 구분 선택</option>'+options([...areas]);
  editor.elements.category.innerHTML=options([["","자동 분류"],...Object.entries(Graduation.areas).map(([id,a])=>[id,a.name])]);
  function buildTerms(p){
    const lastTerm=Math.max(0,...p.courses.map(c=>Math.max(c.term,c.retryTerm||0)));
    const years=Math.max(4,Math.ceil(lastTerm/4),Math.ceil((p.semesters+1)/2));
    terms.length=1;
    for(let y=1;y<=years;y++) for(const name of ["1학기","여름 계절학기","2학기","겨울 계절학기"])
      terms.push(y+"학년 "+name);
    editor.elements.term.innerHTML=options(terms.map((t,i)=>[i,t]));
    editor.elements.retryTerm.innerHTML=options(terms.map((t,i)=>[i,i?t:"계획 없음"]));
  }

  // 첫 등록과 학업 설정이 같은 선택지와 계산식을 사용한다.
  function schoolForm(form) {
    form.querySelector(".school-fields").append($("school-inputs").content.cloneNode(true));
    const f=form.elements;
    const {admissionYear,semesters,major,track,mode,second}=f;
    const now=Academic.currentYear();
    admissionYear.innerHTML='<option value="">입학년도 선택</option>'+options(
      Array.from({length:now-1995+1},(_,i)=>[now-i,(now-i)+"년"]));
    major.innerHTML='<option value="">아직 정하지 않았어요</option>'+majorOptions;
    const selected=()=>Planner.programs.find(t=>t.area===major.value && t.track===+track.value);
    const year=()=>+admissionYear.value || now;
    const show=(control,visible)=>{control.parentElement.hidden=!visible;control.disabled=!visible};
    function updateTerms(){
      const old=semesters.value;
      const max=admissionYear.value?Academic.maxTerms(year()):-1;
      semesters.innerHTML='<option value="">이수 학기 선택</option>'+options(
        Array.from({length:max+1},(_,i)=>[i,i+"학기"]));
      semesters.disabled=max<0;
      if(old!=="" && +old<=max) semesters.value=old;
    }
    function preview(profile){
      const t=selected(), manual=mode.value==="manual";
      const rule=Planner.choices(year(),t).find(c=>c.mode===mode.value);
      const box=form.querySelector(".degree-preview");
      form.querySelector(".manual-fields").hidden=!manual;
      for(const k of ["total","target","general"]) f[k].disabled=!manual;
      f.target.disabled=!manual || !t;
      box.hidden=!admissionYear.value || manual;
      if(manual){
        if(profile){
          f.total.value=profile.total||"";
          f.target.value=profile.targets[t?.area]||"";
          f.general.value=profile.targets.general||"";
        }
        return;
      }
      const modern=year()>=2015;
      const base=Planner.base(year(),rule);
      f.total.value=base.total;
      f.general.value=base.general;
      f.target.value=rule.credits||"";
      const detail=[(modern?"교양 ":"일반기초교양 ")+f.general.value];
      if(rule.credits) detail.push(esc(t.group)+" "+rule.credits);
      if(rule.second) detail.push(esc(Planner.find(second.value)?.group||"2전공")+" 33");
      let hint="";
      if(!modern) hint="14학번까지는 140학점 기준입니다. 130학점 전환자와 실무 영역은 별도 확인하세요.";
      else if(rule.mode==="secondary") hint="2전공 기준입니다. 1전공과 함께 보려면 1전공을 먼저 선택하세요.";
      else if(rule.mode==="program") hint="특화 프로그램은 학위 전공 학점을 자동 적용하지 않습니다.";
      else if(rule.mode==="solo" && rule.credits===60) hint="공학교육인증 기준 교양 학점입니다. 전문교양·수학·기초과학의 세부 요건은 별도로 확인하세요.";
      else if(t?.area==="csee:컴퓨터공학" && year()>=2017 && rule.mode!=="paired")
        hint="전자공학 2전공자는 이수 방식에서 33 + 33을 선택할 수 있어요.";
      const notes=[hint,...Planner.cautions(t,Planner.find(second.value))].filter(Boolean);
      box.innerHTML='<b>'+year()+'학번 · 졸업 '+f.total.value+'학점</b><span>'+detail.join(" · ")+'학점</span>'+notes.map(n=>'<small>'+esc(n)+'</small>').join("");
    }
    function updateSecond(code,profile){
      const list=Planner.partners(year(),selected(),mode.value);
      second.innerHTML=(mode.value==="paired"?"":'<option value="">아직 정하지 않았어요</option>')+
        options(list.map(t=>[t.code,t.group+" · "+t.name]));
      if(list.some(t=>t.code===code)) second.value=code;
      show(second,!!list.length);
      preview(profile);
    }
    function updateModes(choice,partner,profile){
      mode.innerHTML=options([...Planner.choices(year(),selected()).map(c=>[c.mode,c.label]),["manual","직접 설정"]]);
      if(choice && Array.from(mode.options).some(o=>o.value===choice)) mode.value=choice;
      updateSecond(partner,profile);
    }
    function updateTracks(t,rule,p){
      const list=Planner.programs.filter(x=>x.area===major.value);
      track.innerHTML=options(list.map(x=>[x.track,x.name]));
      if(t) track.value=String(t.track);
      show(track,!!list.length);
      updateModes(rule?.mode,rule?.partner?.code,p);
    }
    admissionYear.onchange=()=>{updateTerms();updateModes(mode.value==="manual"?undefined:mode.value,second.value)};
    major.onchange=()=>updateTracks();
    track.onchange=()=>updateModes(mode.value,second.value);
    mode.onchange=()=>updateSecond(second.value);
    second.onchange=()=>preview();
    function reset(p,t=p && Planner.selected(p)){
      form.reset();
      form.querySelector(".error").textContent="";
      admissionYear.value=p?String(p.admissionYear):"";
      updateTerms();
      semesters.value=p?String(p.semesters):"";
      major.value=t?.area||"";
      const same=p && Planner.selected(p)?.area===t?.area;
      updateTracks(t,same?Planner.requirements(p):null,p);
    }
    function read(p){
      const t=selected();
      const targets={...p?.targets,general:+f.general.value,degree:{mode:mode.value,second:second.value}};
      if(t) targets[t.area]=+f.target.value;
      // 1전공이 바뀌면 이전 학부의 추가 요건 제출 여부는 이어받지 않는다.
      if(targets.audit?.extra && p.major!==t?.major){targets.audit={...targets.audit};delete targets.audit.extra}
      if(second.value) targets[Planner.find(second.value).area]=33;
      const total=+f.total.value;
      if(total && ((t && +f.target.value>total) || targets.general>total))
        throw new Error("영역별 목표 학점은 졸업 학점보다 클 수 없습니다.");
      return {admissionYear:+admissionYear.value,semesters:+semesters.value,major:t?.major||"",
        track:t?.track??null,total,targets};
    }
    reset();
    return {reset,read};
  }
  const initialForm=schoolForm(welcome), profileForm=schoolForm(settings);
  editor.elements.grade.innerHTML=options([["","미입력"], ...[...Object.keys(grades),"P","NP"].map(g=>[g,g])]);
  $("catalog").innerHTML=[...Roadmap.catalog.keys()].sort((a,b)=>a.localeCompare(b,"ko")).map(n=>`<option value="${esc(n)}"></option>`).join("");

  function toast(text) {
    clearTimeout(timer);
    $("notice").hidden=false;
    $("notice").textContent=text;
    timer=setTimeout(()=>$("notice").hidden=true,3500);
  }
  function header() {
    $("guest").hidden=!!user;
    $("member").hidden=!user;
    $("user-link").textContent=user?user.name+"님":"";
    if(!user?.profile){
      $("school-summary").textContent="";
      initialForm.reset();
      profileForm.reset();
      $("guidance").replaceChildren();
      $("degree-summary").replaceChildren();
      suggestions=[];
      $("entries").replaceChildren();
      $("metrics").replaceChildren();
      $("my-track").textContent="";
      editor.reset();
      timetable.clear();
    }
  }
  function badges(){
    const byName=new Map((user?.profile?.courses||[]).map(c=>[normalize(c.name),c]));
    document.querySelectorAll("[data-course]").forEach(b=>{
      const c=byName.get(normalize(b.dataset.course));
      if(c) b.dataset.state=failed(c)?"failed":c.status;
      else delete b.dataset.state;
      b.setAttribute("aria-label",b.dataset.course+(b.querySelector("i")?" 필수":"")+(c?" · "+label(c)+" 기록 수정":" 추가"));
    });
    const {major,track}=Roadmap.selection();
    $("save-track").textContent=user?.profile && major && user.profile.major===major && user.profile.track===track?"학업 설정":"내 트랙으로 설정";
  }
  function page(key) {
    const personal=["plan","records","timetable"].includes(key), schedule=key==="timetable";
    const pending=user && !user.profile;
    if(pending && key!=="welcome"){
      if(personal) next={hash:"#"+key};
      history.replaceState(null,"","#welcome");
      Roadmap.route();
      return true;
    }
    if(user?.profile && ["login","welcome"].includes(key)){
      history.replaceState(null,"","#plan");
      Roadmap.route();
      return true;
    }
    const login=!user && (personal || key==="login" || key==="welcome");
    $("auth").hidden=!login;
    $("onboarding").hidden=!pending;
    $("personal").hidden=!personal || schedule || !user?.profile;
    $("schedule").hidden=!schedule || !user?.profile;
    if(!login && !pending) next=null;
    if(!login && !pending && !personal) return false;
    $("undated").hidden=true;
    if(login){
      if(personal) next={hash:"#"+key};
      $("auth-error").textContent=loginError;
    } else if(schedule) timetable.render();
    else if(personal) dashboard(key);
    const title=$(login?"auth-title":pending?"welcome-title":schedule?"schedule-title":"my-title");
    document.title=title.textContent+" | 한동 전공 로드맵";
    window.scrollTo(0,0);
    title.focus({preventScroll:true});
    return true;
  }
  function requireLogin(task){
    if(user?.profile) return task();
    next={hash:location.hash||"#top",task};
    navigate(user?"#welcome":"#login");
  }
  async function submit(form,task) {
    const error=form.querySelector(".error");
    error.textContent="";
    const controls=form.querySelectorAll("button");
    controls.forEach(b=>b.disabled=true);
    try {await task()} catch(e){error.textContent=StudentStore.message(e)}
    finally {controls.forEach(b=>b.disabled=false)}
  }
  function finishLogin(){
    header();
    if(!user.profile) {
      history.replaceState(null,"","#welcome");
      Roadmap.route();
      return;
    }
    buildTerms(user.profile);
    const dest=next;
    next=null;
    history.replaceState(null,"",dest?.hash||"#plan");
    Roadmap.route();
    if(dest?.task) dest.task();
  }
  $("auth-submit").onclick=async()=>{
    if(!ready){location.reload();return}
    $("auth-submit").disabled=true;
    $("auth-error").textContent=loginError="";
    try {
      user=await StudentStore.login();
      finishLogin();
    }catch(e){
      $("auth-error").textContent=loginError=StudentStore.message(e);
    }finally{$("auth-submit").disabled=false}
  };
  welcome.onsubmit=e=>{
    e.preventDefault();
    submit(welcome,async()=>{
      const updated=await StudentStore.save(user,{...initialForm.read(),courses:[]});
      if(user?.uid!==updated.uid) return;
      user=updated;
      finishLogin();
      if(location.hash==="#plan") toast(user.profile.major?"학업 정보를 저장했습니다. 이수 과목을 등록하면 추천이 갱신됩니다.":"학업 설정에서 전공을 선택하면 과목을 추천해 드립니다.");
    });
  };
  function clearSession(){
    user=null;next=null;loginError="";
    opened.clear();
    header();navigate("#top");
  }
  $("logout").onclick=async()=>{
    try {
      await StudentStore.logout();
      if(user) clearSession();
      toast("로그아웃했습니다.");
    } catch(e){toast(StudentStore.message(e))}
  };
  async function save(changes,dialog,message) {
    const updated=await StudentStore.save(user,changes);
    if(user?.uid!==updated.uid) return;
    user=updated;
    buildTerms(user.profile);
    dialog.close();
    badges();
    if(!$("personal").hidden) dashboard(location.hash.slice(1));
    if(!$("schedule").hidden) timetable.render();
    toast(message);
  }
  const importer=GradeImport.setup({areas,terms,options,profile:()=>user?.profile,save});
  const timetable=TimetableView.setup({profile:()=>user?.profile,save,submit,toast,openSettings:()=>openSettings()});
  $("open-import").onclick=()=>{if(user?.profile && location.hash==="#records") importer.open()};
  function openSettings(major=user.profile.major,track=user.profile.track){
    profileForm.reset(user.profile,Planner.selected({major,track}));
    $("settings").showModal();
  }
  $("settings-btn").onclick=()=>openSettings();
  settings.onsubmit=e=>{
    e.preventDefault();
    submit(settings,()=>save(profileForm.read(user.profile),$("settings"),"학업 설정을 저장했습니다."));
  };

  let suggestions=[];
  // 수강 기록에서 펼친 학기. 과목을 저장해 목록을 다시 그려도 펼친 상태를 유지한다.
  const opened=new Set();
  function openCourse(name="",area="",term=0,status="done"){
    const p=user.profile;
    editing=p.courses.findIndex(c=>normalize(c.name)===normalize(name));
    const c=p.courses[editing] || {name,area:area||field(p.major,p.track),credits:"",term,status,grade:""};
    editor.reset();
    editor.querySelector(".error").textContent="";
    editor.elements.course.value=c.name;
    for(const k of ["area","credits","term","status","grade"]) editor.elements[k].value=String(c[k]);
    $("editor-h").textContent=editing<0?"과목 추가":"과목 수정";
    $("remove-course").hidden=editing<0;
    editor.elements.retryTerm.value=String(c.retryTerm||0);
    editor.elements.category.value=c.category||"";
    editor.elements.design.value=c.design||"";
    editor.elements.english.checked=!!c.english;
    updateGrade();
    updateArea();
    $("editor").showModal();
  }
  function updateGrade(){
    const f=editor.elements;
    $("grade-label").hidden=f.status.value==="planned";
    $("retry-label").hidden=f.status.value==="planned" || !failed({grade:f.grade.value});
  }
  // 교양은 과목명으로 세부 영역을 찾고, 설계학점은 공학인증 심화의 전공 과목에만 입력한다.
  function updateArea(){
    const f=editor.elements, p=user.profile, rule=Planner.requirements(p);
    const found=Graduation.place(f.course.value,p,rule);
    f.category.options[0].textContent="자동 분류 · "+(found||"찾지 못함");
    $("category-label").hidden=f.area.value!=="general";
    $("design-label").hidden=!(rule.mode==="solo" && rule.credits===60 && f.area.value===rule.t?.area);
    f.design.disabled=$("design-label").hidden;
  }
  editor.elements.area.onchange=editor.elements.course.oninput=updateArea;
  editor.elements.status.onchange=editor.elements.grade.onchange=updateGrade;
  $("add-course").onclick=()=>openCourse("","",0,location.hash==="#plan"?"planned":"done");
  editor.onsubmit=e=>{
    e.preventDefault();
    submit(editor,async()=>{
      const f=editor.elements;
      const name=f.course.value.trim().normalize("NFC");
      const courses=user.profile.courses.slice();
      if(!name) throw new Error("과목명을 입력하세요.");
      if(courses.some((c,i)=>i!==editing && normalize(c.name)===normalize(name))) throw new Error("이미 추가한 과목입니다. 기존 과목을 수정하세요.");
      const status=f.status.value;
      const course={name,term:+f.term.value,area:f.area.value,credits:+f.credits.value,status,grade:status==="done"?f.grade.value:""};
      if(course.area==="general" && f.category.value) course.category=f.category.value;
      const design=f.design.disabled?courses[editing]?.design:+f.design.value;
      if(design) course.design=design;
      if(f.english.checked) course.english=true;
      if(failed(course) && +f.retryTerm.value) course.retryTerm=+f.retryTerm.value;
      courses[editing<0?courses.length:editing]=course;
      if(status==="done") opened.add(course.term);
      await save({courses},$("editor"),status==="done"?"수강 기록을 저장했습니다.":"수강 계획을 저장했습니다.");
    });
  };
  $("remove-course").onclick=()=>{
    if(editing<0 || !confirm("이 과목을 기록에서 삭제할까요?")) return;
    submit(editor,()=>save({courses:user.profile.courses.filter((_,i)=>i!==editing)},$("editor"),"과목을 삭제했습니다."));
  };
  const semesters=()=>[...$("entries").querySelectorAll(".semester")];
  function updateToggleAll(){
    const button=$("entries").querySelector(".toggle-all");
    if(button) button.textContent=semesters().every(d=>d.open)?"모두 접기":"모두 펼치기";
  }
  // toggle 이벤트는 버블링되지 않아 캡처 단계에서 받는다.
  $("entries").addEventListener("toggle",e=>{
    if(!e.target.matches(".semester")) return;
    const term=+e.target.dataset.semester;
    if(e.target.open) opened.add(term); else opened.delete(term);
    updateToggleAll();
  },true);
  $("entries").onclick=e=>{
    if(e.target.closest(".toggle-all")){
      const list=semesters(), open=!list.every(d=>d.open);
      list.forEach(d=>{d.open=open});
      return;
    }
    const pick=e.target.closest("[data-pick]");
    if(pick){
      const row=suggestions[+pick.dataset.pick];
      openCourse(row.retry?.name || row.names[+pick.dataset.choice],row.area,row.term,"planned");
      if(row.retry){
        editor.elements.retryTerm.value=String(row.term);
        $("editor-h").textContent="재수강 계획";
        editor.elements.retryTerm.focus();
      }
      return;
    }
    const slot=e.target.closest("[data-term]");
    if(slot) return openCourse("","",+slot.dataset.term,"planned");
    const button=e.target.closest("[data-edit]");
    if(button) openCourse(user.profile.courses[button.dataset.edit].name);
  };

  const verdicts={pass:"합격",fail:"불합격",check:"확인 필요",info:"–"};
  function graduationPanel(stats){
    const audit=Graduation.build(user.profile,stats);
    const {tracks}=Planner.graduation(stats);
    const row=r=>`<tr>
      <th scope="row">${esc(r.title)}</th>
      <td data-label="졸업기준">${esc(r.target)}</td>
      <td data-label="취득">${esc(r.earned)}</td>
      <td class="verdict ${r.state}">${verdicts[r.state]}</td>
      <td class="remarks">${r.notes.map(n=>`<p>${esc(n)}</p>`).join("")}
        ${r.check?`<label class="check"><input type="checkbox" data-check="${r.check}"${r.checked?" checked":""}>${esc(r.checkLabel)}</label>`:""}
        ${r.courses.length?`<details><summary>반영 과목 ${r.courses.length}개</summary><p>${esc(r.courses.join(", "))}</p></details>`:""}</td>
    </tr>`;
    const status={pass:"입력한 기록 기준 합격",fail:"불합격 항목 있음",check:"확인 필요"}[audit.state];
    const required=tracks.map(({group,total,missing})=>
      `<details><summary>${esc(group)} 트랙 필수 표시 과목 · ${total-missing.length}/${total}과목 이수</summary>
        <p>${missing.length?"미이수 · "+esc(missing.join(", ")):"표시된 과목을 모두 이수했습니다."}</p>
        <p>로드맵의 필수 표시에는 선수과목도 포함됩니다. 학번과 이수 방식에 따른 적용 여부를 확인하세요.</p></details>`).join("");
    const setup=!stats.rule.t || (stats.rule.second && !stats.rule.partner) || stats.rule.mode==="secondary" || !stats.rule.total;
    return `<section class="graduation" aria-labelledby="graduation-heading">
      <div class="audit-head"><h2 id="graduation-heading">${audit.certified?"공학인증 졸업 요건":"졸업 요건"}</h2>
        <strong class="${audit.state}">${status}</strong>
        <span>합격 ${audit.pass} · 불합격 ${audit.fail} · 확인 필요 ${audit.check}</span></div>
      ${setup?'<button class="choose-program">학업 설정에서 전공과 학점 기준 선택하기 →</button>':""}
      ${audit.unknown.length?`<div class="unsorted"><p>세부 영역을 찾지 못한 교양 ${audit.unknown.length}과목입니다. 과목을 눌러 영역을 선택하세요.</p>
        ${audit.unknown.map(n=>`<button type="button" data-sort="${esc(n)}">${esc(n)}</button>`).join("")}</div>`:""}
      <table>
        <thead><tr><th scope="col">구분</th><th scope="col">졸업기준</th><th scope="col">취득학점</th><th scope="col">판정</th><th scope="col">비고</th></tr></thead>
        <tbody>${audit.rows.map(row).join("")}</tbody>
        <tbody class="overall">${audit.summary.map(row).join("")}</tbody>
      </table>
      ${required}
      ${Planner.cautions(stats.rule.t,stats.rule.partner).map(n=>`<p>${esc(n)}</p>`).join("")}
      <p>입력한 이수 기록과 2026년 2월 졸업심사기준표로 계산한 예상 결과입니다. 계획 과목은 포함하지 않습니다. 편입생·외국인 학생 등은 기준이 다릅니다. 최종 판정은
        <a href="https://hisnet.handong.edu/" target="_blank" rel="noopener">HISNet</a>의 졸업관리에서 확인하세요.</p>
    </section>`;
  }
  $("degree-summary").addEventListener("click",e=>{
    const button=e.target.closest("[data-sort]");
    if(button) openCourse(button.dataset.sort);
  });
  $("degree-summary").addEventListener("change",async e=>{
    const box=e.target.closest("[data-check]");
    if(!box) return;
    const id=box.dataset.check, audit={...user.profile.targets.audit};
    if(box.checked) audit[id]=true; else delete audit[id];
    box.disabled=true;
    try{
      await save({targets:{...user.profile.targets,audit}},{close(){}},"졸업 요건을 저장했습니다.");
      $("degree-summary").querySelector(`[data-check="${id}"]`)?.focus();
    }catch(error){
      box.checked=!box.checked;
      box.disabled=false;
      toast(StudentStore.message(error));
    }
  });

  function dashboard(key){
    const p=user.profile;
    const plan=key==="plan";
    const stats=Planner.progress(p);
    const {rule,completed,plans}=stats, {t,partner}=rule;
    $("my-title").textContent=plan?"나의 로드맵":"수강 기록·성적";
    $("my-track").textContent=t?t.group+" · "+t.name:"전공별 추천 과목 둘러보기";
    $("my-track").href=t?"#"+t.code:"#majors";
    $("school-summary").textContent=p.admissionYear+"년 입학 · 정규학기 "+p.semesters+"학기 이수 · "+rule.label;
    const gpa=average(p.courses);
    const metric=(title,{earned,planned,target,left,after})=>{
      const remaining=target?"남은 "+left+"학점":"목표 미설정";
      const projection=target && planned && plan?`<small>계획대로 이수하면 ${after}학점 남음</small>`:"";
      return `<div class="metric"><strong>${esc(title)}</strong><b>${earned}${target?" / "+target:""}학점</b><span>${remaining} · 계획 ${planned}학점</span>
        ${target?`<progress aria-label="${esc(title)}" value="${Math.min(earned,target)}" max="${target}"></progress>`:""}${projection}</div>`;
    };
    const majorGpa=average(p.courses.filter(c=>c.area===t?.area));
    $("metrics").innerHTML=metric("전체 이수",stats.total)+metric(t?t.group+" 이수":"전공 이수",stats.first)+
      `<div class="metric"><strong>평균 평점</strong><b>${gpa.value} / 4.5</b><span>평점 반영 ${gpa.count}과목 · ${gpa.credits}학점</span>${t?`<small>전공 평점 ${majorGpa.value} / 4.5</small>`:""}</div>`;
    const line=(title,x)=>`<div class="requirement"><b>${esc(title)}</b><span>${x.earned} / ${x.target}학점</span><strong>남은 ${x.left}학점</strong>${x.planned?`<small>계획 반영 후 ${x.after}학점 남음</small>`:""}</div>`;
    const secondary=partner?line("2전공 · "+partner.group,stats.second):rule.second?
      '<button class="choose-program">2전공 '+rule.second+'학점 · 전공을 선택해 이수 학점 확인하기 →</button>':"";
    const general=rule.general?line(p.admissionYear<2015 && rule.mode!=="manual"?"일반기초교양":"교양",stats.general):"";
    const gap=stats.general.after+stats.first.after+(partner?stats.second.after:0);
    const warning=stats.total.target && gap>stats.total.after?
      `<p>계획을 모두 이수해도 영역별 최소 학점을 채우려면 ${gap}학점이 더 필요합니다.</p>`:"";
    $("degree-summary").innerHTML=plan?general+secondary+warning:graduationPanel(stats);
    const choose=$("degree-summary").querySelector(".choose-program");
    if(choose) choose.onclick=()=>openSettings();
    $("calculation").textContent=(rule.mode==="manual"?"직접 설정한 목표입니다. ":p.admissionYear<2015?"140학점 체제 기준입니다. 실무 영역과 130학점 전환 여부를 확인하세요. ":"학교의 공통 학점 기준입니다. ")+
      (plan?"교양 세부 영역·영어강의·전공필수 판정은 수강 기록·성적의 졸업 요건에서 확인하세요.":"계획·F·NP는 이수 학점에서, P·NP·성적 미입력은 평점에서 제외합니다.");
    $("open-import").hidden=plan;
    $("list-title").textContent=plan?"학기별 추천과 수강 계획":"학기별 성적";
    $("other-page").href=plan?"#records":"#plan";
    $("other-page").textContent=plan?"수강 기록·성적 보기":"나의 로드맵 보기";
    const items=plan?plans:p.courses.map((c,i)=>({...c,i})).filter(c=>c.status==="done");
    const order=[...terms.keys()].slice(1).concat(0);
    const entry=c=>`<button class="entry" data-edit="${c.i}"><span><strong>${esc(c.name)}</strong><small>${esc(areas.get(c.area))}${c.grade?" · "+esc(c.grade):""}${failed(c)?" · 미이수":""}${c.retryTerm?" · 재수강 계획":""}</small></span><b>${c.credits}학점</b><em>수정</em></button>`;
    suggestions=plan?Planner.recommend(p,stats):[];
    const guide=$("guidance");
    guide.hidden=!plan;
    if(plan){
      const hint=!t?'학업 설정에서 전공을 선택하면 남은 과목을 추천합니다.':
        !suggestions.length?'현재 트랙에서 더 추천할 과목이 없습니다. 졸업 요건은 별도로 확인하세요.':
        '이수·계획 과목을 뺀 트랙 추천입니다. 과목을 눌러 이수 구분과 학점을 확인한 뒤 계획에 담으세요.';
      const notes=[t,partner].filter(x=>x?.note).map(x=>'<p>'+esc(x.note)+'</p>').join("");
      const priorities=new Map(suggestions.filter(r=>r.priority).map(r=>[r.group,r.year]));
      const focus=[...priorities].map(([group,year])=>
        `<p class="focus-note"><strong>${esc(group)} · ${year}학년 과목 우선 추천</strong>이수한 전공 과목이 로드맵의 ${year-1}학년 과정까지 있어요. ${year}학년 과목을 1·2학기에 맞춰 먼저 보여 드립니다.</p>`).join("");
      guide.innerHTML=focus+'<p>'+hint+'</p>'+(t?'<p>필수 표시는 원본 로드맵 기준입니다. 실제 개설 학기와 선수과목을 확인하세요.</p>':"")+
        (notes?'<details><summary>트랙 이수 시 유의사항</summary>'+notes+'</details>':"")+
        (!completed.length?'<a href="#records" class="text-link">지금까지 들은 과목 등록하기</a>':"");
    }
    function suggested(term){
      const visible=[], earlier=[], advanced=[];
      suggestions.forEach((r,i)=>{
        if(r.term!==term) return;
        const tags=[partner?r.group:"",r.must?"필수":"",r.retry?"재수강":"",r.priority?r.source+" · 우선 추천":r.moved?r.source+" · 개설 확인":"",!term?r.source:""].filter(Boolean);
        const names=r.retry?[r.retry.name]:r.names;
        if(r.blocked.length){
          visible.push('<div class="proposal"><b>'+esc(r.name)+'</b><small>먼저 이수 · '+esc(r.blocked.join(", "))+'</small></div>');
          return;
        }
        const dest=r.advanced?advanced:term && r.moved && !r.priority && !r.must && !r.retry?earlier:visible;
        dest.push('<div class="proposal">'+(tags.length?'<small>'+esc(tags.join(" · "))+'</small>':"")+
          names.map((name,j)=>`<button data-pick="${i}" data-choice="${j}"><span>${esc(name)}</span><b aria-hidden="true">＋</b></button>`).join('<small>또는</small>')+'</div>');
      });
      const folded=(label,list)=>list.length?'<details><summary>'+label+' '+list.length+'개</summary>'+list.join("")+'</details>':"";
      const extra=folded("상위 학년 선택 과목",advanced)+folded("지난 학기 미이수 과목",earlier);
      const title=term?"추천 과목":"개설 학기·선수과목 확인";
      return visible.length || extra?'<div class="proposals"><strong>'+title+'</strong>'+visible.join("")+extra+'</div>':"";
    }
    $("entries").classList.toggle("timeline",plan);
    const next=p.semesters*2+1;
    const ordered=plan?[...order.filter(n=>n>=next),...order.filter(n=>n<next)]:order;
    $("entries").innerHTML=ordered.map(term=>{
      const list=items.filter(c=>c.term===term);
      const picks=plan?suggested(term):"";
      if(!list.length && !picks && (!plan || term%2===0 || term<next)) return "";
      const load=sum(list.filter(c=>!failed(c)));
      if(!plan) return `<details class="semester" data-semester="${term}"${opened.has(term)?" open":""}>
        <summary><h3>${terms[term]}</h3><span>${list.length}과목 · ${load}학점</span><b>평균 ${average(list).value} / 4.5</b></summary>
        ${list.map(entry).join("")}</details>`;
      const done=sum(completed.filter(c=>c.term===term));
      return `<section class="slot${term===next?" upcoming":""}"><h3>${terms[term]}${term===next?" · 다음 학기":""}<small>${done?"이수 "+done+" · ":""}계획 ${load}학점</small></h3>
        ${list.map(entry).join("")}${picks}<button class="slot-add" data-term="${term}" aria-label="${terms[term]} 계획 추가">+ 계획 추가</button></section>`;
    }).join("") || '<p class="empty">아직 수강 기록이 없어요. 과목을 직접 추가하거나 전공 로드맵에서 선택하세요.</p>';
    if(!plan && semesters().length>1){
      $("entries").insertAdjacentHTML("afterbegin",'<button type="button" class="toggle-all"></button>');
      updateToggleAll();
    }
  }
  async function init(){
    Roadmap.route();
    try{
      const identity=await StudentStore.connect();
      ready=true;
      user=await StudentStore.load(identity);
      if(user?.profile) buildTerms(user.profile);
      if(user) {
        header();
        Roadmap.route();
      }
    }catch(e){
      loginError=ready?StudentStore.message(e):"로그인 서비스에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.";
      $("auth-error").textContent=loginError;
      if(!ready) $("auth-submit").textContent="다시 연결하기";
    }finally{
      if(ready) StudentStore.observe(identity=>{
        if(user && identity?.uid!==user.uid) clearSession();
      });
      $("auth-submit").disabled=false;
    }
  }
  return {init,page,badges,choose:(major,track)=>requireLogin(()=>openSettings(major,track)),
    course:(name,major,track,term)=>requireLogin(()=>openCourse(name,field(major,track),term,"planned"))};
})();
Account.init();
