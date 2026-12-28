const GradeImport=(()=>{
  const $=id=>document.getElementById(id);
  const el=(tag,cls,text)=>{
    const e=document.createElement(tag);
    if(cls) e.className=cls;
    if(text) e.textContent=text;
    return e;
  };
  function engine(){
    if(window.Tesseract) return Promise.resolve(window.Tesseract);
    return new Promise((resolve,reject)=>{
      const script=el("script");
      script.src="ocr/tesseract.min.js";
      script.onload=()=>resolve(window.Tesseract);
      script.onerror=reject;
      document.head.append(script);
    });
  }
  // 졸업심사 표의 긴 테두리로 좌우 여백을 보정한다. 연도·코드·과목명 앞부분에
  // 동시에 글자가 있는 띠만 남겨 가운데 정렬된 열 제목과 오른쪽 합계를 뺀다.
  function historyBands(gray,w,h){
    let left=0,width=0;
    for(let y=0;y<h;y++){
      let start=-1,end=0,count=0;
      for(let x=0;x<w;x++){
        if(gray[y*w+x]>=241) continue;
        if(start<0) start=x;
        end=x;count++;
      }
      if(count>w*.65 && end-start>width){left=start;width=end-start}
    }
    if(!width) return [];
    const spans=[[.069,.11],[.19,.285],[.303,.39]].map(pair=>pair.map(f=>Math.round(left+width*f)));
    const bands=[];
    let last=-Infinity;
    for(let y=0;y<h;y++){
      let bits=0;
      spans.forEach(([a,b],i)=>{
        let n=0;
        for(let x=a;x<b;x++) if(gray[y*w+x]<161) n++;
        if(n && n<(b-a)*.9) bits|=1<<i;
      });
      if(!bits) continue;
      if(y-last>width*.006) bands.push({top:y,bits:0});
      const band=bands.at(-1);
      band.bottom=last=y;
      band.bits|=bits;
    }
    return bands.filter(b=>b.bits===7 && b.bottom-b.top>width*.005 && b.bottom-b.top<width*.029)
      .map(b=>({left,width,y:(b.top+b.bottom)/2}));
  }
  function preprocess(canvas,image){
    const ratio=Math.min(2,1800/image.naturalWidth,3400/image.naturalHeight);
    const w=canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
    const h=canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);
    ctx.drawImage(image,0,0,w,h);
    const pixels=ctx.getImageData(0,0,w,h), data=pixels.data;
    const gray=new Uint8Array(w*h);
    let sum=0;
    for(let i=0;i<gray.length;i++){
      gray[i]=(data[4*i]*3+data[4*i+1]*6+data[4*i+2])/10;
      sum+=gray[i];
    }
    const invert=sum/gray.length<120;
    const ink=new Uint8Array(w*h);
    for(let i=0;i<gray.length;i++){
      const value=invert?255-gray[i]:gray[i];
      gray[i]=Math.min(255,Math.max(0,(value-150)*1.32+150));
      ink[i]=gray[i]<220;
    }
    function eraseLines(count,length,stride,step){
      const limit=Math.max(70,Math.round(length*0.14));
      for(let line=0;line<count;line++){
        let start=0;
        const base=line*stride;
        for(let k=0;k<=length;k++){
          if(k<length && ink[base+k*step]) continue;
          if(k-start>=limit) for(let j=start;j<k;j++) gray[base+j*step]=255;
          start=k+1;
        }
      }
    }
    const bands=historyBands(gray,w,h);
    eraseLines(h,w,w,1);
    eraseLines(w,h,1,w);
    for(let i=0;i<gray.length;i++) data[4*i]=data[4*i+1]=data[4*i+2]=gray[i];
    ctx.putImageData(pixels,0,0);
    return bands;
  }
  // OCR이 .5의 점을 누락하면 학점 열의 숫자 왼쪽 아래에 분리된 점이 있는지 확인한다.
  function restoreDecimals(first,canvas){
    const lines=first.text.split("\n");
    const ids=lines.map((s,i)=>s.trim()?i:-1).filter(i=>i>=0);
    const tsv=first.tsv.split("\n").map(s=>s.split("\t"));
    if(tsv.filter(a=>a[0]==="4").length!==ids.length) return first.text;
    let column=null,n=-1;
    for(const a of tsv){
      if(a[0]==="4") n++;
      if(a[0]!=="5" || n<0) continue;
      const [x,y,w,h]=a.slice(6,10).map(Number),word=a[11]?.trim();
      if(word==="학점"){column=x+w/2;continue}
      if(word!=="5" || column===null || Math.abs(x+w/2-column)>h || h<8) continue;
      const pad=Math.ceil(h*0.45), width=w+pad;
      const data=canvas.getContext("2d").getImageData(x-pad,y,width,h).data;
      let digit=false,gap=false,dot=0;
      for(let j=width-1;j>=0;j--){
        let upper=false,lower=0;
        for(let k=0;k<h;k++){
          if(data[4*(k*width+j)]>=165) continue;
          if(k<h*0.7) upper=true;
          else lower++;
        }
        if(upper){if(gap) break;digit=true}
        else if(digit && !lower) gap=true;
        else if(gap) dot+=lower;
      }
      if(dot>=2){
        const line=lines[ids[n]];
        // 가장 오른쪽의 독립된 5만 학점으로 보정해 과목명 속 숫자는 보존한다.
        lines[ids[n]]=line.replace(/^(.*\s)5(?=\s+\S+\s+[\d.,]+(?:\s|$))/,"$1.5");
      }
    }
    return lines.join("\n");
  }
  // 원본의 성적 칸만 3배 확대한다. 읽지 못하면 명암을 조정한 표에서 원래 배율로 재시도한다.
  async function readGradeCell(cell,band,image,table,recognize){
    for(const [source,scale] of [[image,3],[table,1]]){
      const k=(source.naturalWidth||source.width)/table.width;
      const w=Math.round(band.width*.047*k),h=Math.round(band.width*.024*k);
      if(w<1 || h<1) continue;
      const x=Math.round((band.left+band.width*.75)*k-w/2),y=Math.round(band.y*k-h/2);
      cell.width=w*scale;
      cell.height=h*scale;
      cell.getContext("2d").drawImage(source,x,y,w,h,0,0,cell.width,cell.height);
      const grade=Transcript.gradeOf(await recognize(cell));
      if(grade) return grade;
    }
    return "";
  }
  function setup({areas,terms,options,profile,save}){
    const dialog=$("importer"), picker=$("transcript-files"), zone=$("drop-zone");
    const output=$("scan-results"), status=$("scan-status"), error=$("scan-error");
    const submit=$("save-import"), choose=$("choose-files"), close=dialog.querySelector(".close");
    let session=null, busy=false, saving=false;
    const active=s=>session===s && dialog.open && profile()===s.profile;
    function clear(){
      if(!session) return;
      session.stop?.();
      session.urls.forEach(url=>URL.revokeObjectURL(url));
      session=null;
      output.replaceChildren();
      status.textContent=error.textContent=picker.value="";
      busy=saving=close.disabled=choose.disabled=false;
      $("scan-footer").hidden=true;
    }
    dialog.addEventListener("close",()=>{if(!dialog.open) clear()});
    dialog.addEventListener("cancel",e=>{if(saving)e.preventDefault()});
    function open(){
      clear();
      session={profile:profile(),urls:[],count:0};
      dialog.showModal();
      dialog.scrollTop=0;
    }
    function field(tag,label,cls,html){
      const input=el(tag,cls);
      input.setAttribute("aria-label",label);
      if(html) input.innerHTML=html;
      return input;
    }
    function addRow(box,item={}){
      const row=el("div","scan-row");
      const check=field("input","등록 선택","pick");check.type="checkbox";
      const name=field("input","과목명","subject");name.maxLength=150;name.placeholder="과목명";
      name.value=item.name||"";name.setAttribute("list","catalog");
      const area=field("select","이수 구분","area",options([["","구분 선택"],...areas]));area.value=item.area||"";
      const credits=field("input","학점","credits");credits.type="number";credits.step="0.5";credits.min="0";credits.max="30";
      credits.placeholder="학점";credits.value=item.credits??"";
      const grade=field("select","성적","grade",options([["","성적"],...Transcript.grades.map(g=>[g,g])]));
      grade.value=item.grade||"";
      const tip=el("small","scan-tip");
      if(item.code) row.dataset.code=item.code;
      if(item.review) row.dataset.review="1";
      row.append(check,name,area,credits,grade,tip);
      box.append(row);
      if(item.name && !Roadmap.catalog.has(item.name)){
        const key=Planner.key(item.name);
        const {t,partner}=Planner.requirements(session.profile);
        const titles=new Set([t,partner].filter(Boolean).flatMap(track=>track.years.flatMap(y=>
          y.rows.flatMap(([,list])=>list.split("|").map(n=>n.replace(/\*$/,""))))));
        const likely=[...titles].filter(n=>key.length>=3 && Planner.key(n).length>=3 &&
          Planner.key(n).endsWith(key.slice(1)) && Math.abs(Planner.key(n).length-key.length)<=1);
        if(likely.length===1 && ![...titles].some(n=>Planner.key(n)===key)){
          const fix=el("button","suggest-name","추천 이름 적용 · "+likely[0]);
          fix.type="button";
          fix.onclick=()=>{name.value=likely[0];fix.remove();refresh()};
          name.oninput=()=>fix.remove();
          row.append(fix);
        }
      }
      const duplicate=previous(name.value);
      check.checked=duplicate?.status!=="done" && !rows().some(r=>r!==row && item.name && Planner.key(r.querySelector(".subject").value)===Planner.key(item.name));
      return name;
    }
    const previous=name=>session.profile.courses.find(c=>Planner.key(c.name)===Planner.key(name));
    const rows=()=>[...output.querySelectorAll(".scan-row")];
    function values(row){
      const get=cls=>row.querySelector("."+cls).value;
      return {term:row.closest(".scan-group").querySelector(".term").value,name:get("subject"),area:get("area"),credits:get("credits"),grade:get("grade")};
    }
    function refresh(){
      if(!session) return;
      const checked=[],seen=new Set();
      let invalid=false;
      for(const row of rows()){
        const pick=row.querySelector(".pick"),item=values(row);
        const existing=previous(item.name),key=Planner.key(item.name);
        const tip=row.querySelector(".scan-tip");
        const duplicate=pick.checked && seen.has(key);
        const missing=!key || !item.grade || !item.area || item.credits==="" || !row.querySelector(".credits").validity.valid;
        const notes=row.dataset.code?[row.dataset.code]:[];
        if(row.dataset.review) notes.push("원본 대조 필요");
        if(existing) notes.push(existing.status==="planned"?"기존 수강 계획을 이수 기록으로 변경":"기존 기록 있음 · 선택하면 교체");
        if(duplicate) notes.push("과목 중복 · 한 행만 선택하세요");
        if(missing) notes.push("입력 확인");
        tip.textContent=notes.join(" / ");
        row.classList.toggle("omitted",!pick.checked);
        if(!pick.checked) continue;
        checked.push(item);seen.add(key);
        if(duplicate || missing || !item.term) invalid=true;
      }
      const count=checked.length;
      $("scan-footer").hidden=!output.querySelector(".scan-group");
      const preview=checked.map(c=>({...c,credits:Number(c.credits)||0,status:"done"}));
      const total=Academic.sum(preview), average=Academic.average(preview);
      $("scan-summary").textContent=count+"과목 선택 · "+total+"학점"+(average.count?" · 평균 "+average.value:"")+(invalid?" · 학기와 입력값 확인":"");
      submit.disabled=busy || saving || invalid || !count;
      return checked;
    }
    output.addEventListener("input",refresh);
    output.addEventListener("change",refresh);
    function group(section,label,items){
      const box=el("section","scan-group"), top=el("div","scan-group-head");
      const term=field("select","등록 학기","term",options([["","등록 학기 선택"],...terms.slice(1).map((t,i)=>[i+1,t])]));
      const add=el("button","text-link","+ 누락 과목 추가");add.type="button";
      add.onclick=()=>{addRow(box).focus();refresh()};
      top.append(el("strong","",label||"학기 확인"),term,add);
      box.append(top,el("div","scan-labels","선택한 행의 과목명, 이수 구분, 학점, 성적을 확인하세요."));
      section.append(box);
      for(const item of items) addRow(box,item);
    }
    function review(section,rows){
      const groups=new Map();
      if(rows.some(r=>r.code)){
        const passed=rows.filter(r=>r.grade && !Academic.failed(r) && r.credits!=="");
        const total=passed.reduce((n,r)=>n+Number(r.credits),0);
        section.append(el("p","note","이수 "+passed.length+"과목 · "+total+"학점 · 전체 "+rows.length+"행 인식"));
        const flagged=rows.filter(r=>r.review).length;
        if(flagged) section.append(el("p","error",flagged+"개 행은 원본과 대조해 주세요. 학기를 읽지 못한 행은 따로 표시했습니다."));
        rows.sort((a,b)=>a.semester.localeCompare(b.semester));
      }
      for(const row of rows){
        if(!groups.has(row.semester)) groups.set(row.semester,[]);
        groups.get(row.semester).push(row);
      }
      if(!rows.length){
        section.append(el("p","error","과목을 읽지 못했습니다. 표 부분만 다시 찍거나 누락 과목을 추가하세요."));
        group(section,"",[]);
      }else for(const [title,items] of groups) group(section,title,items);
    }
    async function scan(files){
      const s=session;
      if(!s || busy || saving || !files.length) return;
      error.textContent="";
      if(files.length+s.count>8 || files.some(f=>!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>15*1024*1024)){
        error.textContent="JPG, PNG, WebP 사진을 장당 15MB 이하로 최대 8장까지 선택하세요.";return;
      }
      busy=choose.disabled=true;
      refresh();
      let worker,timer,cancel;
      const stopped=new Promise((_,reject)=>{cancel=()=>reject(new Error("stop"))});
      s.stop=()=>{cancel();worker?.terminate()};
      const wait=promise=>{
        clearTimeout(timer);
        timer=setTimeout(cancel,90000);
        return Promise.race([promise,stopped]);
      };
      let phase="인식 도구 준비 중";
      status.textContent=phase+"…";
      try{
        const lib=await wait(engine());
        const assets=new URL("ocr/",location.href).href;
        const start=lib.createWorker("kor+eng",1,{
          workerPath:assets+"worker.min.js",workerBlobURL:false,corePath:assets,langPath:assets,cacheMethod:"none",
          errorHandler:cancel,
          logger:msg=>{
            if(active(s) && msg.status==="recognizing text") status.textContent=phase+" "+Math.round(msg.progress*100)+"%";
          }
        });
        start.then(w=>{if(!active(s) || !s.stop) w.terminate()},()=>{});
        worker=await wait(start);
        for(const [i,file] of files.entries()){
          if(!active(s)) return;
          const url=URL.createObjectURL(file);s.urls.push(url);
          const img=el("img");img.alt="성적표 원본";img.src=url;
          try{await wait(img.decode())}catch{error.textContent="열 수 없는 이미지가 있습니다. 다른 사진을 선택하세요.";continue}
          if(!active(s)) return;
          const canvas=el("canvas");
          const bands=preprocess(canvas,img);
          const opts={tessedit_pageseg_mode:"6",preserve_interword_spaces:"1"};
          const read=async()=> (await wait(worker.recognize(canvas,opts,{text:true,tsv:true}))).data;
          phase=(i+1)+" / "+files.length+"장 · 과목 읽는 중";
          if(i) await wait(worker.reinitialize("kor+eng"));
          const first=await read();
          const text=restoreDecimals(first,canvas);
          let data=Transcript.parse(text,s.profile);
          if((bands.length && /연도|과목코드|20\d\d/.test(text)) || data.some(r=>r.code || !r.grade)){
            phase=(i+1)+" / "+files.length+"장 · 성적 다시 읽는 중";
            await wait(worker.reinitialize("eng"));
            const second=await read();
            data=Transcript.parse(text,s.profile,Transcript.aligned(first,second));
            const grid=Transcript.historyGrid(bands,first,second,s.profile);
            if(grid.length && grid.length>=data.length){
              // 이미 읽힌 등급을 다시 판독하면 작은 P 등이 다른 등급으로 바뀔 수 있다.
              const missing=grid.map((row,j)=>row.grade?-1:j).filter(j=>j>=0);
              const cell=el("canvas"),grades=[];
              const recognize=async crop=>(await wait(worker.recognize(crop,{tessedit_pageseg_mode:"7"},{text:true}))).data.text;
              for(const [n,j] of missing.entries()){
                if(!active(s)) return;
                phase=(i+1)+" / "+files.length+"장 · 성적 확인 중 ("+(n+1)+"/"+missing.length+")";
                grades[j]=await readGradeCell(cell,bands[j],img,canvas,recognize);
              }
              data=missing.length?Transcript.historyGrid(bands,first,second,s.profile,grades):grid;
            }
          }
          canvas.width=canvas.height=0;
          if(!active(s)) return;
          const section=el("section","scan-page");
          const original=el("details","scan-photo");
          original.append(el("summary","", "사진 "+(++s.count)+" · 원본과 비교하기"),img);
          section.append(original);output.append(section);
          review(section,data);
        }
      }catch{
        if(active(s)) error.textContent="사진 인식을 완료하지 못했습니다. 연결 상태를 확인하거나 표 부분만 잘라 다시 시도하세요.";
      }finally{
        clearTimeout(timer);
        worker?.terminate();
        s.stop=null;
        if(active(s)){
          busy=choose.disabled=false;
          status.textContent=rows().length?"이수 내역을 확인한 뒤 휴학과 계절학기를 고려해 각 그룹의 등록 학기를 선택하세요.":"";
          refresh();
        }
      }
    }
    choose.onclick=()=>picker.click();
    picker.onchange=()=>{const files=Array.from(picker.files);picker.value="";scan(files)};
    zone.ondragover=e=>{e.preventDefault();zone.classList.add("dragging")};
    zone.ondragleave=()=>zone.classList.remove("dragging");
    zone.ondrop=e=>{e.preventDefault();zone.classList.remove("dragging");scan([...e.dataTransfer.files])};
    submit.onclick=async()=>{
      const s=session;
      if(!s || !active(s) || busy || saving) return;
      error.textContent="";
      try{
        const items=refresh();
        if(submit.disabled) return;
        const {courses,updated}=Transcript.merge(s.profile,items);
        if(updated && !confirm("기존 기록 또는 계획 "+updated+"개를 포함해 "+items.length+"과목을 등록할까요? 교체된 과목의 이전 성적과 계획은 남지 않습니다.")) return;
        saving=submit.disabled=choose.disabled=close.disabled=true;
        output.inert=true;
        await save({courses},dialog,items.length+"과목을 등록했습니다.");
      }catch(e){
        if(active(s)){error.textContent=StudentStore.message(e);error.scrollIntoView({block:"nearest"})}
      }finally{
        output.inert=false;
        if(s===session){saving=choose.disabled=close.disabled=false;refresh()}
      }
    };
    return {open};
  }
  return {setup,preprocess,restoreDecimals,readGradeCell};
})();
