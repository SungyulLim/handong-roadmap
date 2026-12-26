// 로컬 정적 파일 전용 서버. 계정과 학업 기록은 Firebase에서만 처리합니다.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';

const port = Number(process.env.PORT || 8000);
const files = new Map([
  ['/index.html','text/html'], ['/style.css','text/css'], ['/mark.svg','image/svg+xml'],
  ...['data','curriculum','graduation','planner','app','account','firebase-client','academic','transcript','importer','offerings','timetable','timetable-view'].map(n=>['/'+n+'.js','text/javascript'])
]);
for(const entry of ["tesseract.min.js","worker.min.js","tesseract-core-lstm.wasm.js","tesseract-core-simd-lstm.wasm.js","eng.traineddata.gz","kor.traineddata.gz"]){
  files.set("/ocr/"+entry,entry.endsWith(".gz")?"application/gzip":"text/javascript");
}
const csp = [
  "default-src 'self'", "img-src 'self' blob:", "worker-src 'self'", "script-src 'self' https://www.gstatic.com https://apis.google.com",
  "connect-src 'self' https://www.gstatic.com https://*.googleapis.com https://handong-roadmap.firebaseapp.com",
  "frame-src https://handong-roadmap.firebaseapp.com https://accounts.google.com",
  "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'"
].join('; ');
createServer(async (req,res)=>{
  const path=req.url.split('?')[0];
  const file=path==='/'?'/index.html':path;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cross-Origin-Opener-Policy','same-origin-allow-popups');
  res.setHeader('Content-Security-Policy',file==='/ocr/worker.min.js'?"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'":csp);
  if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host)) return res.writeHead(403).end();
  if(!files.has(file) || !['GET','HEAD'].includes(req.method)) return res.writeHead(404).end();
  try{
    const data=await readFile(new URL(file.slice(1),import.meta.url));
    res.writeHead(200,{'Content-Type':files.get(file)+'; charset=utf-8'});
    res.end(data);
  }catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('한동 전공 로드맵  http://127.0.0.1:'+port));
