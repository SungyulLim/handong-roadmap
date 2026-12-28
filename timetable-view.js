// 나의 시간표 화면. 시간표는 학업 기록 문서의 targets.timetable에 함께 저장한다.
const TimetableView = (() => {
  const $=id=>document.getElementById(id);
  const {esc,normalize}=Roadmap, T=Timetable;
  const COLORS=10, SHOWN=60;
  const termName=term=>term.replace("-","학년도 ")+"학기";
  const clock=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
  const when=blocks=>blocks.map(b=>b.day+" "+clock(b.start)+"–"+clock(b.end)).join(", ")||"시간 미정";
  const blank=name=>({name,term:T.term,items:[]});

  function setup({profile,save,submit,toast,openSettings}){
    let result=null, undo=null, editing=-1, busy=false;
    const saved=()=>profile().targets.timetable || {tables:[blank("시간표 1")],active:0};
    const current=()=>{const v=saved();return v.tables[v.active]};
    const noDialog={close(){}};
    const store=(timetable,message,dialog=noDialog)=>
      save({targets:{...profile().targets,timetable}},dialog,message);
    function change(patch,message,dialog){
      const v=saved();
      return store({...v,tables:v.tables.map((t,i)=>i===v.active?{...t,...patch}:t)},message,dialog);
    }
    // 저장이 끝나기 전에 다시 누르면 버전이 어긋나므로 한 번에 하나만 처리한다.
    async function run(task){
      if(busy) return;
      busy=true;
      $("schedule").setAttribute("aria-busy","true");
      try{await task()}catch(e){toast(StudentStore.message(e))}
      finally{busy=false;$("schedule").removeAttribute("aria-busy")}
    }
    let instructors=null, request=null, loadFailed=false;
    const instructor=s=>s && current().term===T.term?instructors?.get(s.id)||"":"";
    const instructorLabel=s=>instructor(s) || (loadFailed?"교수 정보 조회 실패":instructors?"담당 교수 미정":"교수 정보 확인 중");
    async function loadInstructors(){
      if(instructors || request || current().term!==T.term) return;
      const pending=request=StudentStore.instructors(T.term);
      try{
        const names=await pending;
        if(request!==pending) return;
        instructors=names;
        loadFailed=false;
      }catch{
        if(request!==pending) return;
        loadFailed=true;
      }
      request=null;
      if(!profile() || current().term!==T.term) return;
      grid(current().items);
      if($("tt-search").open) options();
      if($("tt-item").open) itemInfo(T.resolve(current().items[editing]));
      if(result) resultPanel();
    }
    const ratingOf=id=>saved().ratings?.[id];
    // 점수를 잇달아 적어도 빠지지 않도록 앞선 저장이 끝난 뒤 차례로 저장한다.
    let queue=Promise.resolve();
    function rate(input){
      const id=input.dataset.rate, text=input.value.trim(), n=Number(text);
      if(text && !T.score(n)){toast("강의평은 0.5~5점으로 입력하세요.");input.value=ratingOf(id)||"";return}
      queue=queue.then(async()=>{
        while(busy) await new Promise(r=>setTimeout(r,50));
        if(!profile()) return;
        await run(async()=>{
          const ratings={...saved().ratings};
          if(text) ratings[id]=n; else delete ratings[id];
          if(Object.keys(ratings).length>T.MAX_RATINGS) throw new Error("강의평은 "+T.MAX_RATINGS+"개까지 저장할 수 있습니다.");
          await store({...saved(),ratings},text?"강의평을 저장했습니다.":"강의평을 지웠습니다.");
        });
      });
    }
    const forget=()=>{result=undo=null};

    /* ---------- 시간표 ---------- */
    function grid(items){
      const list=items.map(T.resolve), all=list.flatMap(x=>x.blocks);
      const days=[...T.DAYS].filter(d=>d!=="토" || all.some(b=>b.day==="토"));
      const from=Math.min(9,...all.map(b=>Math.floor(b.start/60))), to=Math.max(18,...all.map(b=>Math.ceil(b.end/60)));
      const hours=Array.from({length:to-from},(_,i)=>from+i);
      const root=$("tt-grid");
      root.innerHTML=`<div class="tt-head"><span></span>${days.map(d=>`<span>${d}</span>`).join("")}</div>
        <div class="tt-body"><div class="tt-hours" aria-hidden="true">${hours.map(h=>`<span><i>${h<12?"오전":"오후"} </i>${h>12?h-12:h}<i>시</i></span>`).join("")}</div>
        ${days.map(day=>`<ul class="tt-day" aria-label="${day}요일">${list.flatMap((x,i)=>x.blocks.filter(b=>b.day===day).map(b=>
          `<li data-start="${b.start}" data-end="${b.end}"><button type="button" class="tt-block c${i%COLORS}${instructor(x.section)?" has-teacher":""}" data-item="${i}">
            <strong>${esc(x.name)}</strong>${instructor(x.section)?`<span>${esc(instructor(x.section))}</span>`:""}${x.item.memo?`<span>${esc(x.item.memo)}</span>`:""}<small>${clock(b.start)}–${clock(b.end)}</small></button></li>`)).join("")}</ul>`).join("")}</div>`;
      // CSP가 style 속성을 막으므로 위치는 스크립트로 지정한다.
      root.style.setProperty("--days",days.length);
      root.style.setProperty("--rows",hours.length);
      for(const li of root.querySelectorAll("li")){
        li.style.setProperty("--top",(li.dataset.start-from*60)/60);
        li.style.setProperty("--size",(li.dataset.end-li.dataset.start)/60);
      }
      const loose=list.map((x,i)=>({x,i})).filter(({x})=>!x.blocks.length);
      $("tt-loose").innerHTML=loose.length?`<h3>시간 미정</h3><div>${loose.map(({x,i})=>
        `<button type="button" class="tt-chip c${i%COLORS}" data-item="${i}"><strong>${esc(x.name)}</strong><small>${x.missing?"개설 정보 없음":esc([instructor(x.section),x.credits+"학점"].filter(Boolean).join(" · "))}</small></button>`).join("")}</div>`:"";
    }
    function resultPanel(){
      const box=$("tt-result");
      if(!result){box.innerHTML="";return}
      const {added,data}=result;
      const termText=n=>Math.ceil(n/2)+"학년 "+(n%2?1:2)+"학기";
      const dual=data.progress.length===2;
      const pace=data.progress.map((x,i)=>{
        const basis=x.matched?"이수 기록 "+x.matched+"과목 일치":"일치하는 이수 기록 없음";
        const detail=x.last!==x.through?" · 앞서 들은 한 과목은 진도에서 제외":"";
        const goal=x.starting?"기초 과목 우선":x.goal+"학기("+termText(x.goal)+") 우선";
        if(!dual) return `<p><strong>${esc(x.name)} · ${goal}</strong><br>${esc(x.track)} · ${basis}${detail}</p>`;
        return `<section><strong>${i+1}전공 · ${esc(x.name)}</strong>
          <b>${x.count}과목 · ${x.credits}학점</b>
          <p>${esc(x.track)}<br>${goal} · ${basis}${detail}</p>
          ${x.notice?`<p class="tt-notice">${esc(x.notice)}</p>`:""}</section>`;
      }).join("");
      const {major,general,extra}=data.counts;
      const balanced=major>=4 && major<=5 && general>=2 && general<=3;
      const split=`<p class="tt-mix">전공 ${major}과목 · 교양 ${general}과목${extra?" · 별도 "+extra+"과목":""}</p>`;
      const setup=!Planner.selected(profile())?'<button type="button" class="text-link" id="tt-profile">학업 설정에서 트랙을 선택하면 트랙 추천 과목으로 만듭니다</button>':"";
      box.innerHTML=`<section class="tt-reason"><div><h2>${added.length?added.length+"과목을 추천해 담았어요":"더 추천할 과목이 없어요"}</h2>
          ${undo?'<button type="button" id="tt-undo">추천 취소</button>':""}<button type="button" id="tt-dismiss">닫기</button></div>
        ${split}
        <p>${data.allowFirstPeriod?"1교시 수업을 허용했습니다.":"추천에서 1교시 수업을 제외했습니다."} ${data.allowLongRuns?"4연강 이상을 허용했습니다.":"추천에 최대 3연강 제한을 적용했습니다."} ${data.allowNoLunch?"점심시간 없이 수업을 허용했습니다.":"3·4교시 중 한 교시를 점심시간으로 확보하도록 추천했습니다."}</p>
        ${!data.allowFirstPeriod && data.existingFirstDays.length?`<p>기존 ${data.existingFirstDays.join("·")}요일 1교시 수업은 그대로 두었습니다.</p>`:""}
        ${!data.allowNoLunch && data.existingNoLunchDays.length?`<p>${data.existingNoLunchDays.join("·")}요일은 기존 일정으로 3·4교시가 모두 차 있습니다. 점심시간을 확보하려면 기존 일정을 변경하세요.</p>`:""}
        ${!data.allowLongRuns && data.existingLongDays.length?`<p>기존 ${data.existingLongDays.join("·")}요일의 4연강 이상 수업은 그대로 두었습니다. 해당 연강을 줄이려면 기존 분반을 변경하세요.</p>`:""}
        <p>다음 학기는 ${data.index}번째 학기입니다. 기존 과목을 포함해 목표 ${data.limit}학점 중 ${data.load}학점을 담았습니다.</p>
        ${dual?`<section class="tt-majors" aria-label="전공별 시간표 구성">${pace}</section>`:pace}
        ${!balanced && added.length?"<p>남은 졸업 요건과 개설 분반, 시간 및 학점 제한에 맞춰 과목 수를 조정했습니다.</p>":""}
        ${extra?"<p>채플·공동체리더십훈련과 기타 과목은 별도로 셉니다. 공동체리더십훈련은 목표 학점에서 제외합니다.</p>":""}
        ${added.length?`<details><summary>추천 이유 보기</summary><ul>${added.map(s=>`<li><strong>${esc(s.course.name)}</strong><span>${s.course.credits}학점${ratingOf(s.id)?" · ★ "+ratingOf(s.id):""}</span><small>${s.no}분반 · ${esc(instructorLabel(s))}</small><small>${esc(data.reasons.get(s.course.code)||"")}</small></li>`).join("")}</ul></details>`
          :"<p>이미 목표 학점을 채웠거나, 빈 시간에 넣을 수 있는 과목이 없습니다. 목표 학점을 늘리거나 과목을 빼고 다시 눌러 보세요.</p>"}
        <p>${esc(termName(CURRICULUM.handbook.term))} 수강편람과 이수 기록을 대조했습니다. 시험 면제, 개별 승인과 분반별 제한은 HISNet에서 확인하세요.</p>
        ${data.checks.length?`<details><summary>수강 조건 확인 · ${data.checks.length}과목</summary><ul>${data.checks.map(x=>`<li><strong>${esc(x.name)}</strong><span>${esc(x.kind)}</span><small>${esc(x.reason)}</small></li>`).join("")}</ul></details>`:""}
        ${data.askEnglish?"<p>영어1은 배치고사 결과에 따라 달라 추천에서 뺐습니다. 해당하는 과목을 직접 추가하세요.</p>":""}
        ${data.absent.length?`<p>로드맵 과목 중 ${esc(data.absent.join(", "))}은(는) 이번 개설시간표에서 같은 이름을 찾지 못했습니다. 영어 과목명이나 HISNet을 확인하세요.</p>`:""}
        ${setup}</section>`;
    }
    function resetPermissions(){
      for(const id of ["tt-first-period","tt-long-runs","tt-no-lunch"]) $(id).checked=false;
    }
    function render(){
      const v=saved(), table=current();
      const toggle=$("tt-long-runs");
      if(toggle.dataset.table!==String(v.active)){
        resetPermissions();
        toggle.dataset.table=String(v.active);
      }
      loadInstructors();
      $("tt-term").textContent=termName(table.term);
      $("tt-name").textContent=table.name;
      const load=T.credits(table.items);
      $("tt-load").innerHTML=`<b>${load}</b>학점 · ${table.items.length}개`;
      $("tt-tables").innerHTML=v.tables.map((t,i)=>`<li><button type="button" data-table="${i}"${i===v.active?' aria-current="true"':""}>
        <strong>${esc(t.name)}</strong><span>${T.credits(t.items)}학점</span></button></li>`).join("");
      $("tt-new").hidden=v.tables.length>=T.MAX_TABLES;
      $("tt-note").textContent=termName(T.term)+" 개설시간표(확정 전 자료) 기준입니다. 분반과 시간은 바뀔 수 있으니 수강신청 전에 HISNet에서 확인하세요. 추천에는 "+termName(CURRICULUM.handbook.term)+" 전공 수강편람에서 확인한 선수·병수 조건과 권장 순서를 반영합니다."
        +(table.items.flatMap(i=>T.resolve(i).blocks).some(b=>b.day==="토")?" 토요일 교시는 평일 시각으로 표시합니다.":"");
      grid(table.items);
      resultPanel();
      if($("tt-search").open) options();
    }
    function clear(){
      resetPermissions();
      instructors=request=null;
      loadFailed=false;
      $("tt-query").value="";
      forget();
      for(const id of ["tt-grid","tt-loose","tt-tables","tt-result","tt-name","tt-load","tt-options","tt-item-info","tt-item-h"]) $(id).replaceChildren();
      for(const id of ["tt-form","tt-item-form","tt-table-form"]) $(id).reset();
    }

    $("tt-recommend").onclick=()=>run(async()=>{
      const table=current();
      if(table.term!==T.term) throw new Error("지난 학기 시간표에는 추천할 수 없습니다. 새 시간표를 만들어 주세요.");
      const data=T.recommend(profile(),table.items,+$("tt-limit").value,{
        allowFirstPeriod:$("tt-first-period").checked,
        allowLongRuns:$("tt-long-runs").checked,allowNoLunch:$("tt-no-lunch").checked
      });
      const room=T.MAX_ITEMS-table.items.length, items=data.items.slice(0,room);
      const before=table.items;
      result={added:items.map(i=>T.sections.get(i.id)),data};
      undo=items.length?before:null;
      if(!items.length){render();return}
      try{await change({items:[...before,...items]},"추천 시간표를 넣었습니다.")}
      catch(e){forget();throw e}
      $("tt-result").scrollIntoView({block:"nearest"});
    });
    $("tt-result").onclick=e=>{
      const id=e.target.closest("button")?.id;
      if(id==="tt-profile") openSettings();
      if(id==="tt-dismiss"){forget();render()}
      if(id==="tt-undo") run(async()=>{
        await change({items:undo},"추천을 취소했습니다.");
        forget();
        render();
      });
    };
    $("tt-tables").onclick=e=>{
      const b=e.target.closest("[data-table]");
      if(!b || +b.dataset.table===saved().active) return;
      run(async()=>{forget();await store({...saved(),active:+b.dataset.table},"시간표를 바꿨습니다.")});
    };
    $("tt-new").onclick=()=>run(async()=>{
      const v=saved();
      let n=v.tables.length+1;
      while(v.tables.some(t=>t.name==="시간표 "+n)) n++;
      forget();
      await store({...v,tables:[...v.tables,blank("시간표 "+n)],active:v.tables.length},"새 시간표를 만들었습니다.");
    });

    /* ---------- 과목 찾기 ---------- */
    const depts=[...new Set(T.courses.filter(c=>!c.area).map(c=>c.dept))].sort((a,b)=>a.localeCompare(b,"ko"));
    const areas=[...new Set(T.courses.map(c=>c.area).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ko"));
    const option=(kind,x)=>`<option value="${kind}:${esc(x)}">${esc(x)}</option>`;
    $("tt-area").innerHTML='<option value="">전체 과목</option><optgroup label="학부">'+depts.map(d=>option("dept",d)).join("")
      +'</optgroup><optgroup label="교양 영역">'+areas.map(a=>option("area",a)).join("")+"</optgroup>";
    $("tt-days").innerHTML=[...T.DAYS].map(d=>`<label><input type="checkbox" name="day" value="${d}"><span>${d}</span></label>`).join("");
    function options(){
      const query=normalize($("tt-query").value), value=$("tt-area").value, at=value.indexOf(":");
      const kind=value.slice(0,at), pick=value.slice(at+1), fit=$("tt-fit").checked, items=current().items;
      const list=[];
      for(const c of T.courses){
        if(value && c[kind]!==pick) continue;
        const match=!query || [c.name,c.en,c.code].some(s=>normalize(s).includes(query));
        const sections=c.sections.filter(s=>match || normalize(instructor(s)).includes(query))
          .map(s=>({s,clash:T.clash(items,{id:s.id})})).filter(x=>!fit || !x.clash);
        if(sections.length) list.push({c,sections});
      }
      $("tt-count").textContent=list.length?list.length+"과목"+(list.length>SHOWN?" 중 "+SHOWN+"과목만 표시합니다. 과목명을 입력해 좁혀 보세요.":""):"검색 결과가 없습니다.";
      // 다시 그려도 입력하던 점수 칸과 값을 유지한다.
      const typing=document.activeElement?.dataset?.rate, draft=typing && document.activeElement.value;
      $("tt-options").innerHTML=list.slice(0,SHOWN).map(({c,sections})=>`<section><h3>${esc(c.name)}</h3>
        <p>${esc([c.code,c.credits+"학점",c.dept,c.area].filter(Boolean).join(" · "))}</p>${sections.map(({s,clash})=>{
          const own=items.some(i=>i.id===s.id);
          const state=own?"담음":clash?clash.section?.course===c?"다른 분반 담음":"겹침 · "+clash.name:"추가";
          return `<div class="tt-option"><button type="button" data-section="${s.id}"${clash?" disabled":""}><span><b>${s.no}분반</b> · ${esc(instructorLabel(s))}<small>${esc(when(s.blocks))}${s.english===100?" · 영어강의":""}</small></span><em>${esc(state)}</em></button><input data-rate="${s.id}" type="number" min="0.5" max="5" step="0.01" inputmode="decimal" placeholder="강의평" value="${ratingOf(s.id)||""}" aria-label="${esc(c.name)} ${s.no}분반 강의평 점수"></div>`;
        }).join("")}</section>`).join("");
      const input=typing && $("tt-options").querySelector(`[data-rate="${typing}"]`);
      if(input){input.value=draft;input.focus()}
    }
    $("tt-options").onchange=e=>{if(e.target.dataset.rate) rate(e.target)};
    $("tt-query").oninput=$("tt-area").onchange=$("tt-fit").onchange=options;
    $("tt-add").onclick=()=>{
      if(current().term!==T.term){toast("지난 학기 시간표입니다. 새 시간표를 만들어 주세요.");return}
      $("tt-query").value="";
      if(loadFailed) loadInstructors();
      $("tt-form").querySelector(".error").textContent="";
      options();
      $("tt-search").showModal();
      $("tt-query").focus();
    };
    // 겹치는 일정은 담지 않고 어떤 과목과 겹치는지 알려 준다.
    function append(item,message){
      const items=current().items, clash=T.clash(items,item);
      if(clash) throw new Error("이미 담은 "+clash.name+"와(과) 겹칩니다.");
      if(items.length>=T.MAX_ITEMS) throw new Error("한 시간표에는 "+T.MAX_ITEMS+"개까지 담을 수 있습니다.");
      forget();
      return change({items:[...items,item]},message);
    }
    $("tt-options").onclick=e=>{
      const id=e.target.closest("[data-section]")?.dataset.section;
      if(id) run(async()=>{
        await append({id},T.sections.get(id).course.name+" 과목을 담았습니다.");
        $("tt-query").focus();
      });
    };
    $("tt-form").onsubmit=e=>{
      e.preventDefault();
      const form=e.target, f=form.elements;
      submit(form,async()=>{
        const minutes=s=>{const [h,m]=s.split(":").map(Number);return h*60+m};
        const item={name:f.title.value.trim(),days:[...form.querySelectorAll("[name=day]:checked")].map(x=>x.value).join(""),
          start:minutes(f.start.value),end:minutes(f.end.value)};
        if(!item.name) throw new Error("일정 이름을 입력하세요.");
        if(!item.days) throw new Error("요일을 하나 이상 선택하세요.");
        if(item.end-item.start<10) throw new Error("종료 시각은 시작보다 10분 이상 늦어야 합니다.");
        if(f.memo.value.trim()) item.memo=f.memo.value.trim();
        await append(item,"일정을 추가했습니다.");
        form.reset();
        $("tt-search").close();
      });
    };

    /* ---------- 담은 과목과 시간표 설정 ---------- */
    function itemInfo(x){
      const s=x.section;
      const info=s?[["과목코드",s.id],["담당 교수",current().term===T.term?instructorLabel(s):""],["시간",when(x.blocks)],["학점",x.credits+"학점"],["개설",[s.course.dept,s.course.area].filter(Boolean).join(" · ")],["영어강의",s.english?s.english+"%":""]]
        :[["시간",x.missing?"현재 개설시간표에 없는 분반입니다.":when(x.blocks)]];
      $("tt-item-info").innerHTML=info.filter(r=>r[1]).map(([k,v])=>`<p><b>${k}</b><span>${esc(v)}</span></p>`).join("");
    }
    function openItem(e){
      const b=e.target.closest("[data-item]");
      if(!b) return;
      editing=+b.dataset.item;
      const x=T.resolve(current().items[editing]), s=x.section;
      $("tt-item-h").textContent=x.name;
      itemInfo(x);
      const form=$("tt-item-form");
      form.querySelector(".error").textContent="";
      form.elements.memo.value=x.item.memo||"";
      form.elements.rating.value=s && ratingOf(s.id)||"";
      $("tt-rating").hidden=form.elements.rating.disabled=!s;
      $("tt-item").showModal();
    }
    $("tt-grid").onclick=$("tt-loose").onclick=openItem;
    $("tt-item-form").onsubmit=e=>{
      e.preventDefault();
      submit(e.target,()=>{
        const memo=e.target.elements.memo.value.trim(), rating=e.target.elements.rating.value;
        const v=saved(), id=current().items[editing].id, ratings={...v.ratings};
        if(rating && !T.score(+rating)) throw new Error("강의평은 0.5~5점으로 입력하세요.");
        if(id){if(rating) ratings[id]=+rating; else delete ratings[id]}
        if(Object.keys(ratings).length>T.MAX_RATINGS) throw new Error("강의평은 "+T.MAX_RATINGS+"개까지 저장할 수 있습니다.");
        const items=current().items.map((item,i)=>{
          if(i!==editing) return item;
          const {memo:_,...rest}=item;
          return memo?{...rest,memo}:rest;
        });
        return store({...v,ratings,tables:v.tables.map((t,i)=>i===v.active?{...t,items}:t)},"저장했습니다.",$("tt-item"));
      });
    };
    $("tt-remove").onclick=()=>submit($("tt-item-form"),()=>{
      forget();
      return change({items:current().items.filter((_,i)=>i!==editing)},"시간표에서 뺐습니다.",$("tt-item"));
    });
    $("tt-settings").onclick=()=>{
      const form=$("tt-table-form");
      form.querySelector(".error").textContent="";
      form.elements.title.value=current().name;
      $("tt-delete").hidden=saved().tables.length<2;
      $("tt-table").showModal();
    };
    $("tt-table-form").onsubmit=e=>{
      e.preventDefault();
      submit(e.target,()=>{
        const name=e.target.elements.title.value.trim();
        if(!name) throw new Error("시간표 이름을 입력하세요.");
        return change({name},"이름을 바꿨습니다.",$("tt-table"));
      });
    };
    $("tt-empty").onclick=()=>{
      if(!confirm("이 시간표의 과목을 모두 뺄까요?")) return;
      submit($("tt-table-form"),()=>{forget();return change({items:[]},"시간표를 비웠습니다.",$("tt-table"))});
    };
    $("tt-delete").onclick=()=>{
      if(!confirm("이 시간표를 삭제할까요?")) return;
      submit($("tt-table-form"),()=>{
        const v=saved();
        forget();
        return store({...v,tables:v.tables.filter((_,i)=>i!==v.active),active:Math.max(0,v.active-1)},"시간표를 삭제했습니다.",$("tt-table"));
      });
    };
    return {render,clear};
  }
  return {setup};
})();
