const Roadmap = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let major = null, track = null;   // 현재 선택한 전공 id, 트랙 번호(0부터)

  const goTo = (section, heading) => {
    $(section).scrollIntoView();
    if (heading) $(heading).focus({ preventScroll: true });
  };

  /* ---------- 고정 화면 ---------- */
  const total = MAJORS.reduce((n, m) => n + m.tracks.length, 0);
  $("major-count").textContent = MAJORS.length + "개";
  $("track-count").textContent = total + "개";

  $("major-list").innerHTML = MAJORS.map(m =>
    `<li><button type="button" data-major="${m.id}" aria-pressed="false"><strong>${esc(m.name)}</strong><span>${m.tracks.length}개 트랙</span></button></li>`).join("");
  $("menu-list").innerHTML = MAJORS.map(m =>
    `<li><button type="button" data-major="${m.id}">${esc(m.name)}</button></li>`).join("");

  /* ---------- 선택에 따라 바뀌는 화면 ---------- */
  const courseName = c => c.replace(/\*$/, "");
  const course = c => {
    const must = c.endsWith("*");
    return `<li><button type="button" data-course="${esc(courseName(c))}"><span>${esc(courseName(c))}</span>${must ? "<i>필수</i>" : ""}</button></li>`;
  };
  const semester = ([label, list]) =>
    `<div class="sem"><h4>${esc(label)}</h4><ul>${list ? list.split("|").map(course).join("") : '<li class="none">추천 과목 없음</li>'}</ul></div>`;

  const yearCard = card => {
    const year = /^[\d·]+$/.test(card.y) ? card.y + "학년" : card.y;
    return `<li><div class="num"><h3>${esc(year)}</h3></div><div>${card.rows.map(semester).join("")}</div></li>`;
  };

  /* ---------- 과목 검색 ---------- */
  const normalize = s => s.normalize("NFC").toLowerCase().replace(/\s+/g, "");
  const searchTerm = id => {
    const input = $(id);
    document.querySelector(`[data-clear="${id}"]`).hidden = !input.value;
    return normalize(input.value);
  };

  const renderTracks = m => {
    const query = searchTerm("track-search");
    let count = 0;
    // 검색 뒤에도 원래 트랙 번호를 사용해야 공유 주소가 유지됩니다.
    const buttons = m.tracks.map((t, i) => {
      let preview = "";
      if (query) {
        const rows = t.years.flatMap(y => y.rows).concat(t.extra || []);
        const matches = rows.flatMap(([, list]) => list.split("|")).map(courseName)
          .filter(name => normalize(name).includes(query));
        if (!matches.length) return "";
        preview = `<span>${esc([...new Set(matches)].join(" · "))}</span>`;
      }
      count++;
      return `<li><button type="button" data-track="${i}" aria-pressed="${i === track}">${esc(t.name)}${preview}</button></li>`;
    });
    $("tracks-h").textContent = m.name;
    $("track-status").textContent = !query ? "" : count ? `${count}개 트랙` : "해당 과목이 있는 트랙이 없습니다.";
    const groups = [...new Set(m.tracks.map(t => t.group))];
    $("track-list").innerHTML = groups.map(g => {
      const items = buttons.filter((_, i) => m.tracks[i].group === g).join("");
      return items ? `<div class="track-group"><h3>${esc(g)}</h3><ul>${items}</ul></div>` : "";
    }).join("");
  };

  const highlightCourses = () => {
    const query = searchTerm("course-search");
    let count = 0;
    const semesters = new Set();
    for (const name of $("year-list").querySelectorAll(".sem li span")) {
      const match = !!query && normalize(name.textContent).includes(query);
      name.parentElement.classList.toggle("match", match);
      if (match) {
        count++;
        semesters.add(name.closest(".sem"));
      }
    }
    const status = $("course-status");
    if (!query) status.textContent = "";
    else if (!count) status.textContent = "일치하는 과목이 없습니다.";
    else {
      // 역량별 카드와 계절학기도 원본 구분을 그대로 표시합니다.
      const locations = [...semesters].slice(0, 2).map(sem => {
        const card = sem.closest("li").querySelector("h3")?.textContent;
        const label = sem.querySelector("h4").textContent;
        return [card, label === "과목" ? "" : label].filter(Boolean).join(" ");
      });
      const more = semesters.size > 2 ? ` 외 ${semesters.size - 2}곳` : "";
      status.textContent = `${count}건 일치 · ${locations.join(", ")}${more}`;
    }
  };

  const renderRoad = (m, t) => {
    const hasMust = t.years.some(y => y.rows.some(r => r[1].includes("*")));
    $("road-major").textContent = m.name + " " + t.group;
    $("road-h").textContent = t.name;
    $("road-legend").textContent = t.noSem || (hasMust ? "‘필수’는 원본 로드맵에 필수로 표시된 과목입니다." : "");
    const list = $("year-list");
    list.className = "n" + t.years.length;
    list.innerHTML = t.years.map(yearCard).join("") +
      (t.extra ? `<li class="extra">${t.extra.map(semester).join("")}</li>` : "");
    highlightCourses();

    const info = [["함께 들으면 좋은 과목", t.ga], ["추천 자격증", t.cert], ["이어지는 직무", t.job], ["이수할 때 확인할 점", t.note]].filter(x => x[1]);
    $("detail-list").innerHTML = info.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
    $("detail-list").hidden = !info.length;
  };

  const render = () => {
    const m = MAJORS.find(x => x.id === major);
    const t = m && track !== null ? m.tracks[track] : null;
    document.querySelectorAll("#major-list button").forEach(b => b.setAttribute("aria-pressed", b.dataset.major === major));
    document.querySelectorAll("#menu-list button").forEach(b => b.dataset.major === major ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"));
    $("tracks").hidden = !m;
    $("road").hidden = $("detail").hidden = !t;
    $("undated").hidden = !(m && m.undated);
    if (m) renderTracks(m);
    if (t) renderRoad(m, t);
    document.title = (t ? t.name + " | " : m ? m.name + " | " : "") + "한동 전공 로드맵";
  };

  const catalog = new Map();
  for (const m of MAJORS) m.tracks.forEach((t,i) => {
    const rows = t.years.flatMap(y => y.rows).concat(t.extra || []);
    const names = new Set(rows.flatMap(([,list]) => list.split("|")).filter(Boolean).map(courseName));
    for (const name of names) {
      if (!catalog.has(name)) catalog.set(name, []);
      catalog.get(name).push({m,t,i});
    }
  });
  function globalSearch() {
    const query = normalize($("global-search").value);
    const matches = [];
    for (const [name,tracks] of catalog) {
      if (query && normalize(name).includes(query)) {
        for (const {m,t,i} of tracks) matches.push(
          `<button data-result="${m.id}-${i+1}" data-query="${esc(name)}">${esc(name)}<small>${esc(m.name)} · ${esc(t.name)}</small></button>`
        );
      }
    }
    $("results").innerHTML = !query ? "<p>모든 학부의 추천 과목을 검색합니다.</p>"
      : `<p>${matches.length ? matches.length + "건" : "검색 결과가 없습니다."}</p>` + matches.join("");
  }
  function closeDialogs() {
    document.querySelectorAll("dialog[open]").forEach(dialog=>dialog.close());
  }
  function navigate(hash,query="") {
    if (location.hash!==hash) history.pushState(null,"",hash);
    route(query);
  }
  function route(query="") {
    if(location.hash==="#signup") history.replaceState(null,"","#login");
    closeDialogs();
    const hash = location.hash;
    const page = hash.slice(1);
    const personal = ["login","records","plan","timetable","welcome"].includes(page);
    $("explore").hidden = personal;
    for(const id of ["browse","plan","records","timetable"]) {
      const link = $(id+"-nav");
      if (id===page || (id==="browse" && !personal)) link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
    }
    if (Account.page(page)) return;
    const [,id,n] = hash.match(/^#([a-z]+)(?:-(\d+))?$/) || [];
    const m = MAJORS.find(x=>x.id===id);
    if (!m || m.id!==major || !n || query!==$("track-search").value) $("track-search").value="";
    major = m?.id || null;
    track = m && n && m.tracks[n-1] ? n-1 : null;
    $("course-search").value = query;

    render();
    Account.badges();
    if (m) goTo(track===null?"tracks":"road",track===null?"tracks-h":"road-h");
    else if (page==="majors") goTo("majors","majors-h");
    else window.scrollTo(0,0);
  }
  $("global-search").addEventListener("input",globalSearch);
  $("track-search").addEventListener("input",()=>renderTracks(MAJORS.find(m=>m.id===major)));
  $("course-search").addEventListener("input",highlightCourses);
  $("search-btn").onclick=()=>{
    $("global-search").value="";
    globalSearch();
    $("search").showModal();
    $("global-search").focus();
  };
  $("menu-btn").onclick=()=>$("menu").showModal();
  document.addEventListener("click",e=>{
    const b=e.target.closest("button,a");
    if(!b) return;
    const data=b.dataset;
    if (b.matches(".close")) b.closest("dialog").close();
    else if(data.clear){
      const input=$(data.clear);
      input.value="";
      input.dispatchEvent(new Event("input"));
      input.focus();
    } else if(data.result) navigate("#"+data.result,data.query);
    else if(data.major) navigate("#"+data.major);
    else if(data.track) navigate("#"+major+"-"+(Number(data.track)+1),$("track-search").value);
    else if(data.go){e.preventDefault();goTo(data.go,data.go+"-h")}
    else if(b.id==="save-track") Account.choose(major,track);
    else if(data.course){
      const sem=b.closest(".sem");
      const year=sem.closest("li").querySelector("h3")?.textContent || "";
      const label=sem.querySelector("h4").textContent;
      const term=/^[1-4]학년$/.test(year) && /^[12]학기/.test(label)
        ? (Number(year[0])-1)*4+(label[0]==="1"?1:3) : 0;
      Account.course(data.course,major,track,term);
    } else if(b.matches('a[href^="#"]') && !e.metaKey && !e.ctrlKey && !e.shiftKey){
      e.preventDefault();
      navigate(b.hash);
    }
  });
  addEventListener("popstate",()=>route());
  return {navigate,route,normalize,catalog,esc,selection:()=>({major,track})};
})();
