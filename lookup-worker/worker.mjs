// Kho Phim metadata lookup. Secrets: SERPER_API_KEY and LOOKUP_TOKEN.
// Returns metadata only; never returns playback URLs from unverified websites.
const APP_ORIGIN="https://keniz1991.github.io";
const PROVIDERS=["Coupang Play","Netflix","FPT Play","VieON","iQIYI","WeTV","Disney+","Prime Video","Galaxy Play","Viki","Apple TV+","TVING","Wavve","TV360","K+"];
/** @type {[string, RegExp, string][]} */
const COUNTRIES=[["Hàn Quốc",/hàn quốc|south korea(?:n)?|korean (?:drama|series|film|television)/i,"Korean"],["Trung Quốc",/trung quốc|china|chinese (?:drama|series|film)/i,"Chinese"],["Nhật Bản",/nhật bản|japan(?:ese)?/i,"Japanese"],["Việt Nam",/việt nam|vietnam(?:ese)?/i,"Vietnamese"],["Thái Lan",/thái lan|thailand|thai (?:drama|series|film)/i,"Thai"],["Mỹ",/quốc gia:\s*mỹ|united states|american (?:drama|series|film|television)/i,"American"],["Anh",/quốc gia:\s*anh|united kingdom|british (?:drama|series|film|television)/i,"British"]];
const norm=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/đ/g,"d").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const escapeRE=v=>v.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const safeYear=v=>Number(v)>=1888&&Number(v)<=2100?Number(v):0;
const episodes=v=>Number.isInteger(Number(v))&&Number(v)>0&&Number(v)<=10000?Number(v):0;
const unique=a=>[...new Set(a.filter(Boolean))];
function host(link){try{return new URL(link).hostname.toLowerCase().replace(/^www\./,"")}catch{return ""}}
function metadata(row,title,countryHint,yearHint,kind){
 const titleText=String(row.title||""),snippet=String(row.snippet||""),attrs=Object.entries(row.attributes||{}).map(([k,v])=>k+": "+v).join(". ");
 const evidence=titleText+" "+snippet+" "+attrs;
 const q=norm(title);
 if(!q||!new RegExp("(?:^| )"+escapeRE(q)+"(?: |$)").test(norm(titleText)))return null;
 // Require evidence of media, and don't infer country from the search query itself.
 if(!/phim|drama|television|tv series|series|episodes?|\btập\b|season|film|movie/i.test(evidence))return null;
 const cs=COUNTRIES.filter(x=>x[1].test(evidence)).map(x=>x[0]);
 const country=cs.length===1?cs[0]:"";
 if(countryHint&&country&&country!==countryHint)return null;
 const yr=unique([...titleText.matchAll(/\((19\d{2}|20\d{2})\)/g),...evidence.matchAll(/(?:năm (?:phát hành|sản xuất)|release(?: date| year)?|premiered|first episode date|ngày phát sóng)\s*[:–-]?\s*(?:[^.;]{0,24}?\b)?(19\d{2}|20\d{2})\b/gi)].map(m=>safeYear(m[1])));
 const year=yr.length===1?yr[0]:0;
 if(yearHint&&year&&year!==yearHint)return null;
 // Do not collapse multiple seasons/episode counts to a guess.
 const ep=unique([...evidence.matchAll(/(?:số tập|tổng số tập|episodes|number of episodes)\s*[:–-]\s*(\d{1,4})\b/gi),...evidence.matchAll(/\b(\d{1,4})\s*(?:tập|episodes?)\b/gi),...evidence.matchAll(/\b(\d{1,4})\s*episodes?\b/gi)].map(m=>episodes(m[1])));
 const platform=PROVIDERS.find(p=>new RegExp("(?:network|original network|phát hành trên|ra mắt trên|phát sóng trên|đài phát sóng|streaming platform)\\s*[:–-]?\\s*"+escapeRE(p),"i").test(evidence))||"";
 const domain=host(row.link);
 if(!country&&!year&&!ep.length&&!platform)return null;
 return {name:title,alias:title,country,year,episodes:ep.length===1?ep[0]:0,platform,source:kind+(domain?": "+domain:""),url:""};
}
function collect(data,title,country,year,kind){
 const rows=(Array.isArray(data?.organic)?data.organic:[]).slice(0,12);
 if(kind==="Motchill (Google)")return rows.filter(r=>/(?:^|\.)motchill[\w-]*\./i.test(host(r.link))).map(r=>metadata(r,title,country,year,kind)).filter(Boolean);
 const kg=data?.knowledgeGraph;
 return [...(kg?[{...kg,snippet:kg.description||"",link:kg.website||""}]:[]),...rows].map(r=>metadata(r,title,country,year,kind)).filter(Boolean);
}
function mergeEvidence(rows,title,country,year){
 const groups=new Map();
 // Only combine fields when a result identifies the title's country and year.
 for(const m of rows.filter(x=>x.country&&x.year)){
  const key=m.country+"|"+m.year;
  const existing=groups.get(key)||[];existing.push(m);groups.set(key,existing);
 }
 return [...groups.values()].map(g=>{
  const vals=k=>unique(g.map(x=>x[k]));
  const ep=vals("episodes"),pl=vals("platform");
  return {name:title,alias:title,country:g[0].country,year:g[0].year,episodes:ep.length===1?ep[0]:0,platform:pl.length===1?pl[0]:"",source:unique(g.map(x=>x.source)).slice(0,3).join(" + "),url:""};
 }).filter(m=>(!country||m.country===country)&&(!year||m.year===year)).slice(0,8);
}
async function googleSearch(q,env,signal){
 const res=await fetch("https://google.serper.dev/search",{method:"POST",headers:{"X-API-KEY":env.SERPER_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({q,gl:"vn",hl:"vi",num:10}),signal});
 if(!res.ok)throw Error("search unavailable");
 return res.json();
}
async function equal(a,b){
 if(!a||!b||a.length>180||b.length>180)return false;
 const bytes=new TextEncoder(),[x,y]=await Promise.all([crypto.subtle.digest("SHA-256",bytes.encode(a)),crypto.subtle.digest("SHA-256",bytes.encode(b))]);
 let diff=0;const u=new Uint8Array(x),v=new Uint8Array(y);for(let i=0;i<u.length;i++)diff|=u[i]^v[i];return diff===0;
}
export default {
 async fetch(request,env){
  const origin=request.headers.get("Origin"),cors={"Access-Control-Allow-Origin":APP_ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, X-Lookup-Token","Vary":"Origin","Cache-Control":"no-store"};
  const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8"}});
  if(origin!==APP_ORIGIN)return reply({error:"Forbidden"},403);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(request.method!=="POST")return reply({error:"Method not allowed"},405);
  if(!env.SERPER_API_KEY||!env.LOOKUP_TOKEN)return reply({error:"Not configured"},503);
  if(!await equal(request.headers.get("X-Lookup-Token"),env.LOOKUP_TOKEN))return reply({error:"Unauthorized"},401);
  // Optional Cloudflare native rate-limit binding: 10 lookups per minute per device IP.
  if(env.LOOKUP_LIMITER){const {success}=await env.LOOKUP_LIMITER.limit({key:request.headers.get("CF-Connecting-IP")||"default"});if(!success)return reply({error:"Slow down"},429)}
  let body;try{const raw=await request.text();if(raw.length>1024)return reply({error:"Too large"},413);body=JSON.parse(raw);if(!body||typeof body!=="object")return reply({error:"Bad request"},400)}catch{return reply({error:"Bad request"},400)}
  const title=String(body.title||"").trim(),country=COUNTRIES.some(c=>c[0]===body.country)?body.country:"",year=safeYear(body.year);
  if(title.length<3||title.length>180||/[\x00-\x1f\x7f]/.test(title))return reply({error:"Invalid title"},400);
  const english=COUNTRIES.find(x=>x[0]===country)?.[2]||"";
  const q='"'+title.replace(/"/g,"")+'" '+english+" "+(year||"")+" (film OR TV series OR drama) episodes release year";
  const mot='"'+title.replace(/"/g,"")+'" '+country+" "+(year||"")+" Motchill thông tin phim số tập";
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),9000);
  try{
   const [a,b]=await Promise.allSettled([googleSearch(q,env,ctrl.signal),googleSearch(mot,env,ctrl.signal)]);
   if(a.status!=="fulfilled"&&b.status!=="fulfilled")return reply({error:"Search unavailable"},502);
   const google=a.status==="fulfilled"?collect(a.value,title,country,year,"Google"):[];
   const motchill=b.status==="fulfilled"?collect(b.value,title,country,year,"Motchill (Google)"):[];
   const candidates=mergeEvidence([...google,...motchill],title,country,year);
   const status=(a.status==="fulfilled"?"Đã tìm Google.":"Google không truy cập được.")+" "+(b.status==="fulfilled"?(motchill.length?"Có thông tin đối chiếu từ Motchill.":"Chưa có dữ liệu Motchill đủ rõ."):"Tra cứu Motchill không truy cập được.");
   return reply({candidates,status});
  }finally{clearTimeout(timer)}
 }
};
export {metadata,collect,mergeEvidence};
