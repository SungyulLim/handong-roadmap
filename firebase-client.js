// Firebase 웹 앱의 공개 설정입니다. 사용자 데이터 권한은 firestore.rules에서 검사합니다.
const StudentStore = (() => {
  const config={
    apiKey:"AIzaSyCVJ2FWIao-g-QKgg6_lO9Xj1V2LiDsif0",
    authDomain:"handong-roadmap.firebaseapp.com",
    projectId:"handong-roadmap",
    appId:"1:977427586474:web:b96f9ab0255675e6e21fd3"
  };
  const domainError="이메일이 인증된 @handong.ac.kr 학교 Google 계정으로 로그인하세요.";
  const eligible=claims=>claims?.firebase?.sign_in_provider==="google.com" &&
    claims.email_verified===true && /^[^@\s]+@handong\.ac\.kr$/.test(claims.email);
  let auth,db,google,store,provider;
  async function connect(){
    const base="https://www.gstatic.com/firebasejs/13.4.0/";
    const [app,a,f]=await Promise.all(["app","auth","firestore-lite"].map(n=>import(base+"firebase-"+n+".js")));
    const instance=app.initializeApp(config);
    google=a;
    store=f;
    auth=a.getAuth(instance);
    db=f.getFirestore(instance);
    provider=new a.GoogleAuthProvider();
    provider.setCustomParameters({hd:"handong.ac.kr",prompt:"select_account"});
    await auth.authStateReady();
    return auth.currentUser;
  }
  async function load(identity){
    if(!identity) return null;
    const {claims}=await identity.getIdTokenResult();
    if(!eligible(claims)){
      await google.signOut(auth);
      throw new Error(domainError);
    }
    const doc=await store.getDoc(store.doc(db,"users",identity.uid));
    if(auth.currentUser?.uid!==identity.uid) throw new Error("계정이 변경되었습니다. 다시 로그인하세요.");
    const profile=doc.exists()?Academic.validate(doc.data()):null;
    return {uid:identity.uid,name:identity.displayName || claims.email.split("@")[0],profile};
  }
  async function login(){
    const result=await google.signInWithPopup(auth,provider);
    return load(result.user);
  }
  async function save(user,changes){
    if(!user || auth.currentUser?.uid!==user.uid) throw new Error("로그인 상태를 다시 확인하세요.");
    const version=user.profile?.version??0;
    const data=Academic.validate({...user.profile,...changes,version:version+1});
    const ref=store.doc(db,"users",user.uid);
    await store.runTransaction(db,async tx=>{
      const latest=await tx.get(ref);
      if((latest.exists()?latest.data().version:0)!==version)
        throw new Error("다른 창에서 기록이 변경되었습니다. 새로고침 후 다시 시도하세요.");
      tx.set(ref,data);
    });
    return {...user,profile:data};
  }
  // 공개 파일에 두지 않는 분반별 담당 교수를 {"과목코드-분반":이름}으로 읽는다. 등록 전이면 null이다.
  async function professors(term){
    const doc=await store.getDoc(store.doc(db,"professors",term));
    return doc.exists()?JSON.parse(doc.data().names):null;
  }
  function message(e){
    const messages={
      "auth/popup-closed-by-user":"로그인 창이 닫혔습니다. 다시 시도하세요.",
      "auth/cancelled-popup-request":"로그인을 다시 시도하세요.",
      "auth/popup-blocked":"브라우저에서 이 사이트의 팝업을 허용하세요.",
      "auth/unauthorized-domain":"Firebase에 승인된 주소에서 로그인하세요.",
      "permission-denied":"한동 계정과 데이터 접근 권한을 확인하세요.",
      "unavailable":"저장소에 연결하지 못했습니다. 네트워크를 확인하세요.",
      "auth/network-request-failed":"네트워크를 확인하고 다시 로그인하세요."
    };
    return messages[e.code] || (/^[가-힣]/.test(e.message)?e.message:"요청에 실패했습니다. 연결 상태를 확인하고 다시 시도하세요.");
  }
  return {connect,load,login,save,professors,eligible,message,logout:()=>google.signOut(auth),
    observe:listener=>google.onAuthStateChanged(auth,listener)};
})();
