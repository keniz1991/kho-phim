import {firecrawlEnabled,firecrawlSearch} from "./firecrawl.mjs";
// Kho Phim metadata, poster & season lookup 3.2. Secret SERPER_API_KEY stays server-side; legacy tokens remain supported.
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
// Search Google with each major provider and grouped long-tail domains.
/** @type {[string, string, RegExp][]} */
const SITES=[["FPT Play","fptplay.vn",/\/xem-video\//i],["Netflix","netflix.com",/\/(?:title|watch)\/\d+/i],["VieON","vieon.vn",/\/[^/]+\.html$/i],["iQIYI","iq.com",/\/(?:play|album)\//i],["WeTV","wetv.vip",/\/(?:play|album)\//i],["TV360","tv360.vn",/\/(?:movie|phim|video|series|xem)\//i],["K+","kplus.vn",/\/(?:phim|movie|watch)\//i],["Disney+","disneyplus.com",/\/(?:movies|series|browse)\//i],["Prime Video","primevideo.com",/\/(?:detail|dp)\//i],["Viki","viki.com",/\/tv\//i],["YouTube","youtube.com",/\/(?:watch|playlist)$/i]];
function official(link){
 try{const u=new URL(link),h=host(link),s=SITES.find(x=>h===x[1]||h.endsWith("."+x[1]));
 if(u.protocol!=="https:"||u.username||u.password||u.port||!s||!s[2].test(u.pathname))return null;
 // YouTube search alone can't establish licensed availability.
 if(s[0]==="YouTube")return null;
 if(s[0]==="Netflix"){const id=u.pathname.match(/\/(?:title|watch)\/(\d+)/i)?.[1];if(!id)return null;const vn=/^\/vn(?:-\w+)?\//i.test(u.pathname);return {platform:s[0],url:"https://www.netflix.com/"+(vn?"vn/":"")+"title/"+id,domain:h,vn}}
 return {platform:s[0],url:u.origin+u.pathname,domain:h,vn:["FPT Play","VieON","TV360","K+"].includes(s[0])};
 }catch{return null}
}
function titleAliases(t){
 return unique(String(t||"").split(/\s*[|｜]\s*|\s+[–—]\s+|\s+-\s+/).map(v=>v.trim().replace(/\s*\((?:[^)]*\b(?:film|series|drama|phim)\b[^)]*|(?:19|20)\d{2})\)\s*$/i,"").replace(/^(?:watch|xem(?: phim)?)\s+/i,"")).filter(v=>v.length>=2&&!/^(?:tập\s*\d|episode\s*\d|season\s*\d|phần\s*\d|trang web netflix|netflix|fpt play|vieon|phim (?:hài|hành động|tình cảm|kinh dị|truyền hình|điện ảnh)|watch online|xem phim|phim online|motchill|wikipedia|imdb|mydramalist|asianwiki|kbs world|\d{4}$)/i.test(v)));
}

// Season data: only explicit counts and matched title pages. 0 means unknown.
const seasonCount=v=>Number.isInteger(Number(v))&&Number(v)>=1&&Number(v)<=100?Number(v):0;
function explicitSeasons(s){
 const text=String(s||"").replace(/<[^>]+>/g," ");
 const nums=unique([...text.matchAll(/(?:\b(?:number of seasons|seasons|số (?:mùa|phần)|tổng số (?:mùa|phần))\s*[:：]\s*(\d{1,3})\b|\b(\d{1,3})\s*(?:seasons?\b|(?:mùa|phần)(?!\p{L})))/giu)].map(m=>seasonCount(m[1]||m[2])));
 return nums.length===1?nums[0]:0;
}
function schemaSeasons(item,html=""){
 const types=[item?.["@type"]].flat();if(types.includes("Movie"))return {seasons:1,seasonEpisodes:[{season:1,episodes:1}]};
 const parts=[item?.containsSeason||item?.season||[]].flat().filter(x=>x&&typeof x==="object");
 const rows=parts.map(x=>({season:seasonCount(x.seasonNumber),episodes:episodes(x.numberOfEpisodes)})).filter(x=>x.season&&x.episodes);
 const max=Math.max(0,...parts.map(x=>seasonCount(x.seasonNumber))),count=seasonCount(item?.numberOfSeasons)||max;
 // Netflix's actual title page often has a dedicated season-count element.
 let shown=0;
 for(const m of String(html).matchAll(/<(?:div|span)\b[^>]*(?:data-uia=["'][^"']*(?:number-of-seasons|season-count)[^"']*["']|class=["'][^"']*\b(?:title-info-metadata-item|duration)\b[^"']*["'])[^>]*>([^<]{1,100})<\/(?:div|span)>/gi)){
  const v=explicitSeasons(m[1]);if(v)shown=Math.max(shown,v);
 }
 const seasons=count||shown;
 if(seasons===1&&!rows.length&&episodes(item?.numberOfEpisodes))rows.push({season:1,episodes:episodes(item.numberOfEpisodes)});
 return {seasons,seasonEpisodes:rows.filter(x=>!seasons||x.season<=seasons)};
}
async function seasonCatalog(title,alias,country,year,signal){
 const names=unique([title,alias].map(norm)).filter(x=>x.length>=3),rows=[];
 await Promise.all(unique([title,alias]).slice(0,2).map(async term=>{try{const r=await fetch("https://api.tvmaze.com/search/shows?q="+encodeURIComponent(term),{signal});if(r.ok)rows.push(...await r.json())}catch{}}));
 const countryCodes={"Hàn Quốc":"KR","Trung Quốc":"CN","Nhật Bản":"JP","Việt Nam":"VN","Thái Lan":"TH","Mỹ":"US","Anh":"GB"};
 const hits=rows.map(x=>x.show).filter(x=>x&&names.includes(norm(x.name))&&(!year||Number(String(x.premiered||"").slice(0,4))===year)&&(!countryCodes[country]||[x.network?.country?.code,x.webChannel?.country?.code].includes(countryCodes[country])));
 const ids=unique(hits.map(x=>x.id));if(ids.length!==1)return null;
 try{const r=await fetch("https://api.tvmaze.com/shows/"+Number(ids[0])+"/seasons",{signal});if(!r.ok)return null;const list=await r.json();const parts=list.map(x=>({season:seasonCount(x.number),episodes:episodes(x.episodeOrder)})).filter(x=>x.season);const n=Math.max(0,...parts.map(x=>x.season));if(n&&parts.length===n)return {seasons:n,seasonEpisodes:parts,source:"TVmaze"};}catch{}
 return null;
}

function metadata(row,title,countryHint,yearHint,kind){
 const titleText=String(row.title||""),snippet=String(row.snippet||""),attrs=Object.entries(row.attributes||{}).map(([k,v])=>k+": "+v).join(". ");
 const evidence=titleText+" "+snippet+" "+attrs, q=norm(title);
 const aliases=titleAliases(titleText), exact=aliases.some(a=>norm(a)===q);
 const domain=host(row.link), verified=official(row.link);
 if(!q||(!exact&&!new RegExp("(?:^| )"+escapeRE(q)+"(?: |$)").test(norm(titleText))))return null;
 // Require an exact title segment on official pages; don't credit a loose keyword hit.
 if(!exact&&verified)return null;
 if(!verified&&!/phim|drama|television|tv series|series|episodes?|tập|season|film|movie/i.test(evidence))return null;
 // Explicit country labels win; don't treat a Vietnamese UI or subtitles as production country.
 const labelled=evidence.match(/(?:quốc gia|nước sản xuất|country of origin|country)\s*:\s*([^.;|]{1,50})/i)?.[1]||"";
 const cs=COUNTRIES.filter(x=>x[1].test(labelled||evidence)&&!(x[0]==="Việt Nam"&&!labelled&&!/phim việt nam|phim việt\b|vietnamese (?:drama|series|film)/i.test(evidence))).map(x=>x[0]);
 const country=cs.length===1?cs[0]:"";
 if(countryHint&&country&&country!==countryHint)return null;
 const yr=unique([...titleText.matchAll(/\((19\d{2}|20\d{2})\)|(?:^|[|–—])\s*(19\d{2}|20\d{2})\s*(?:[|–—]|$)/g),...evidence.matchAll(/\b(19\d{2}|20\d{2})\s+(?:(?:south )?korean|chinese|japanese|thai|american|british|vietnamese)\s+(?:television|drama|series|film)/gi),...evidence.matchAll(/(?:năm(?: (?:phát hành|sản xuất))?|release(?: date| year)?|premiered|first episode date|ngày phát sóng)\s*[:–-]?\s*(?:[^.;]{0,24}?\b)?(19\d{2}|20\d{2})\b/gi)].map(m=>safeYear(m[1]||m[2])));
 const year=yr.length===1?yr[0]:0;
 if(yearHint&&year&&year!==yearHint)return null;
 const ranges=[...evidence.matchAll(/(?:tập|episodes?)\s*1\s*[-–—]\s*(\d{1,4})(?!\d)|(?:^|\s)(\d{1,4})\s*\/\s*(\d{1,4})\s*(?:tập|episodes?)/gi)].map(m=>episodes(m[1]||m[3]));
 const counts=[...evidence.matchAll(/(?:tổng số tập|số tập(?: dự kiến)?|number of episodes|episodes)\s*[:–-]\s*(\d{1,4})\b|(?:^|\s)(\d{1,4})\s*(?:tập|episodes?)(?=\s|[.,;|)]|$)/gi)].map(m=>episodes(m[1]||m[2]));
 const ep=unique(ranges.length?ranges:counts);if(!ep.length&&/(?:phim lẻ|phim điện ảnh|feature film|live.action film)/i.test(evidence))ep.push(1);
 const platform=verified&&exact?verified.platform:PROVIDERS.find(p=>new RegExp("(?:network|original network|phát hành trên|ra mắt trên|phát sóng trên|đài phát sóng|streaming platform)\\s*[:–-]?\\s*"+escapeRE(p),"i").test(evidence))||"";
 if(!country&&!year&&!ep.length&&!platform&&!(exact&&aliases.length>1))return null;
 // Aliases are only extracted from structured title segments on exact-match pages.
 const names=exact?unique([...aliases,title]):[title];
 return {seasons:exact?explicitSeasons(snippet+" "+attrs):0,seasonEpisodes:[],poster:verified&&exact?safePosterURL(row.imageUrl||row.thumbnailUrl||row.image):"",name:exact&&verified?aliases[0]||title:title,alias:names.find(a=>norm(a)!==q&&/^[a-zA-Z][a-zA-Z0-9 '\-:]+$/.test(a))||title,aliases:names,country,year,episodes:ep.length===1?ep[0]:0,platform,source:kind+(domain?": "+domain:""),url:verified&&exact?verified.url:"",verifiedVN:!!(verified&&exact&&verified.vn),officialMatch:!!(verified&&exact),exactMatch:exact};
}
function collect(data,title,country,year,kind){
 const rows=(Array.isArray(data?.organic)?data.organic:[]).slice(0,12);
 if(kind==="Motchill (Google)")return rows.filter(r=>/(?:^|\.)motchill[\w-]*\./i.test(host(r.link))).map(r=>metadata(r,title,country,year,kind)).filter(Boolean);
 const kg=data?.knowledgeGraph;
 return [...(kg?[{...kg,snippet:kg.description||"",link:kg.website||""}]:[]),...rows].map(r=>metadata(r,title,country,year,kind)).filter(Boolean);
}
function mergeEvidence(rows,title,country,year){
 const names=m=>unique([m.name,m.alias,...(m.aliases||[])]).map(norm);
 const compatible=(a,b)=>(!a.country||!b.country||a.country===b.country)&&(!a.year||!b.year||a.year===b.year)&&names(a).some(n=>names(b).includes(n));
 const groups=[];
 for(const m of rows.filter(x=>x.officialMatch||x.exactMatch&&x.country&&x.year).sort((a,b)=>Number(b.officialMatch)-Number(a.officialMatch))){
  // Never mix distinct complete candidates, or attach an ambiguous partial record to several.
  const matches=groups.filter(g=>g.every(x=>compatible(x,m)));
  if(matches.length===1)matches[0].push(m);else if(matches.length===0)groups.push([m]);
 }
 for(const m of rows.filter(x=>!x.officialMatch&&!(x.exactMatch&&x.country&&x.year))){
  const matches=groups.filter(g=>g.every(x=>compatible(x,m)));
  if(matches.length===1&&m.exactMatch)matches[0].push(m);
 }
 return groups.map(g=>{
  const vals=k=>unique(g.map(x=>x[k])), known=g.find(x=>x.officialMatch)||g[0], officialRows=g.filter(x=>x.officialMatch);
  const ep=unique((officialRows.some(x=>x.episodes)?officialRows:g).map(x=>x.episodes));
  const pl=unique((officialRows.length?officialRows:g).map(x=>x.platform));
  const structured=g.find(x=>x.seasonEpisodes?.length&&x.seasons), seasonValues=unique((officialRows.some(x=>x.seasons)?officialRows:g).map(x=>x.seasons));
  const seasons=structured?.seasons||(seasonValues.length===1?seasonValues[0]:0);
  const alias=unique(g.flatMap(x=>x.aliases||[]));
  return {...known,seasons,seasonEpisodes:structured?.seasonEpisodes||[],poster:officialRows.find(x=>x.poster)?.poster||"",alias:alias.find(x=>norm(x)!==norm(title)&&/^[a-zA-Z][a-zA-Z0-9 '\-:]+$/.test(x))||known.alias,aliases:alias,country:vals("country").length===1?vals("country")[0]:"",year:vals("year").length===1?vals("year")[0]:0,episodes:ep.length===1?ep[0]:0,platform:pl.join(", "),source:unique(g.map(x=>x.source)).slice(0,4).join(" + "),url:(g.find(x=>x.verifiedVN&&x.url)||known).url,verifiedVN:g.some(x=>x.verifiedVN)};
 }).filter(m=>(!country||!m.country||m.country===country)&&(!year||!m.year||m.year===year)).slice(0,8);
}


// Use public, official title pages. Only allow known platform endpoints, and never follow redirects.
function decodeAttr(s){return String(s||"").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&#(\d+);/g,(_,n)=>{const v=Number(n);return v>0&&v<=0x10ffff?String.fromCodePoint(v):""})}
function attrs(tag){const out={};for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))out[m[1].toLowerCase()]=decodeAttr(m[2]??m[3]??m[4]);return out}
function flattenImage(v){return typeof v==="string"?[v]:Array.isArray(v)?v.flatMap(flattenImage):v&&typeof v==="object"?flattenImage(v.url||v.contentUrl||v.thumbnailUrl):[]}
function sameOfficial(a,b){return !!(a&&b&&a.platform===b.platform&&(a.url===b.url||(a.platform==="Netflix"&&a.url.split("/").pop()===b.url.split("/").pop())))}
function parseOfficialPage(html,candidate,title){
 const source=official(candidate.url);if(!source)return null;
 const names=unique([title,candidate.name,candidate.alias,...(candidate.aliases||[])].filter(x=>typeof x==="string")).map(norm).filter(n=>n.length>=3&&!/^(?:phim|movie|film|series|drama|vietsub|netflix|fpt play|watch|xem phim)$/.test(n));
 const matches=name=>titleAliases(name).some(n=>names.includes(norm(n)));
 const list=[];
 for(const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{const obj=JSON.parse(m[1]);list.push(...(Array.isArray(obj)?obj:[obj]),...(Array.isArray(obj["@graph"])?obj["@graph"]:[]))}catch{}}
 const metas={};for(const m of html.matchAll(/<meta\b[^>]*>/gi)){const a=attrs(m[0]),k=(a.property||a.name||"").toLowerCase();if(k&&a.content&&!metas[k])metas[k]=a.content}
 if(metas["og:url"]){const canon=official(metas["og:url"]);if(canon&&!sameOfficial(source,canon))return null}
 const item=list.find(v=>v&&[v["@type"]].flat().some(t=>["Movie","TVSeries","TVSeason","VideoObject"].includes(t))&&[v.name,...[v.alternateName].flat()].some(n=>typeof n==="string"&&matches(n)));
 const pageTitle=decodeAttr(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"");
 if(!item&&!matches(metas["og:title"])&&!matches(metas["twitter:title"])&&!matches(pageTitle))return null;
 const year=safeYear(String(item?.datePublished||item?.dateCreated||"").slice(0,4));if(year&&candidate.year&&year!==Number(candidate.year))return null;
 let urls=[...flattenImage(item?.image),...flattenImage(item?.thumbnailUrl),metas["og:image:secure_url"],metas["og:image"],metas["twitter:image"]];
 for(const m of html.matchAll(/<img\b[^>]*>/gi)){const a=attrs(m[0]);if(matches(a.alt)&&!/(?:logo|icon|avatar|profile)/i.test((a.class||"")+" "+(a.id||"")))urls.push(a.src,a["data-src"])}
 const posters=unique(urls.map(safePosterURL)).slice(0,4).map(url=>({url,source:source.platform,wide:true,official:true}));
 return {item,posters,...schemaSeasons(item,html)};
}
async function fetchOfficialPage(candidate,title,signal){
 const of=official(candidate.url);if(!of)return null;
 try{const res=await fetch(of.url,{redirect:"manual",headers:{"Accept":"text/html","Accept-Language":"vi,en;q=0.8"},signal});
 if(!res.ok||!String(res.headers.get("content-type")||"").includes("text/html"))return null;
 const reader=res.body?.getReader();if(!reader)return null;const decoder=new TextDecoder();let html="",total=0;
 try{while(total<1000000){const {value,done}=await reader.read();if(done)break;total+=value.length;html+=decoder.decode(value,{stream:true});if(html.includes("</body>"))break}}finally{await reader.cancel().catch(()=>{})}
 return parseOfficialPage(html,candidate,title);
 }catch{return null}
}
async function officialMetadata(candidate,title,signal){
 const found=await fetchOfficialPage(candidate,title,signal);if(!found)return null;
 const item=found.item||{},year=safeYear(String(item.datePublished||item.dateCreated||"").slice(0,4));
 const type=[item["@type"]].flat();
 const countryCodes={KR:"Hàn Quốc",CN:"Trung Quốc",JP:"Nhật Bản",VN:"Việt Nam",TH:"Thái Lan",US:"Mỹ",GB:"Anh"};
 const origin=JSON.stringify(item.countryOfOrigin||item.genre||"");
 const cs=unique([...COUNTRIES.filter(c=>c[1].test(origin)).map(c=>c[0]),...Object.entries(countryCodes).filter(([k])=>origin.includes('"'+k+'"')).map(([,v])=>v)]);
 const names=unique([...(candidate.aliases||[]),item.name,...[item.alternateName].flat()].filter(x=>typeof x==="string"));
 return {...candidate,seasons:found.seasons||candidate.seasons||0,seasonEpisodes:found.seasonEpisodes||[],aliases:names,alias:names.find(x=>norm(x)!==norm(title)&&/^[A-Za-z][A-Za-z0-9 ':!&.-]+$/.test(x))||candidate.alias,country:cs.length===1?cs[0]:candidate.country,year:year||candidate.year,episodes:type.includes("Movie")?1:episodes(item.numberOfEpisodes)||candidate.episodes,poster:found.posters[0]?.url||candidate.poster||"",source:official(candidate.url).platform+" (trang phim chính thức)"};
}

async function googleSearch(q,env,signal,gl="vn",hl="vi"){
 const res=await fetch("https://google.serper.dev/search",{method:"POST",headers:{"X-API-KEY":env.SERPER_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({q,gl,hl,num:10}),signal});
 if(!res.ok)throw Error("search unavailable");
 return res.json();
}

// Google Images returns links to public poster images. Keep only portrait art
// with exact title evidence from recognized catalogs/official platforms.
// Never fetch arbitrary image URLs from the Worker.
const imageHosts=["image.tmdb.org","images.justwatch.com","m.media-amazon.com","ia.media-imdb.com","upload.wikimedia.org","nflximg.net","nflximg.com","fptplay.vn","vieon.vn","iq.com","wetv.vip","asianwiki.com","mydramalist.com","koreanfilm.or.kr","kocowa.com","viki.com","nflxso.net","nflxvideo.net","viki.io","rakuten.com","galaxyplay.vn","cdn.fptplay.vn","tv360.vn","kplus.vn","disneyplus.com","media-amazon.com","gstatic.com"];
const catalogHosts=["themoviedb.org","imdb.com","justwatch.com","wikipedia.org","wikimedia.org","asianwiki.com","mydramalist.com","koreanfilm.or.kr","netflix.com",...SITES.map(x=>x[1])];
const inHosts=(h,domains)=>domains.some(d=>h===d||h.endsWith("."+d));
function safePosterURL(s){try{const u=new URL(String(s));return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&inHosts(host(u.href),imageHosts)&&(!inHosts(host(u.href),["gstatic.com"])||/^encrypted-tbn\d*\.gstatic\.com$/.test(host(u.href)))&&!/\.(?:svg|ico)(?:$|[?#])/i.test(u.href)?u.href:""}catch{return ""}}
function imageCandidates(data,names,year,officialUrl){
 const expected=official(officialUrl),terms=unique(names.map(norm)).filter(n=>n.length>=3),out=[];
 for(const row of (Array.isArray(data?.images)?data.images:[]).slice(0,30)){
  const w=Number(row.imageWidth),h=Number(row.imageHeight),txt=norm(row.title), same=sameOfficial(expected,official(row.link));
  const exact=terms.some(n=>(" "+txt+" ").includes(" "+n+" "));
  if(!same&&!exact)continue;
  const years=unique(String(row.title||"").match(/\b(?:19|20)\d{2}\b/g)||[]);
  if(year&&years.length&&!years.includes(String(year))&&!same)continue;
  const portrait=!w||!h||(w>=120&&h>=170&&w/h>=.45&&w/h<=.90);
  if(!portrait&&!same)continue;
  const trusted=inHosts(host(row.link),catalogHosts);
  if(!same&&!trusted&&!(year&&years.includes(String(year))&&/poster|áp phích/i.test(row.title||"")))continue;
  if(!same&&year&&!years.includes(String(year))&&!/\b(?:poster|film|movie|phim|drama|series)\b/i.test(row.title||"")&&!trusted)continue;
  const score=(same?120:0)+(portrait?50:0)+(year&&years.includes(String(year))?35:0)+(/poster/i.test(row.title||"")?15:0)+(trusted?10:0);
  const original=safePosterURL(row.imageUrl),thumb=safePosterURL(row.thumbnailUrl);
  for(const [url,penalty] of [[original,0],[thumb,18]])if(url&&!out.some(x=>x.url===url))out.push({url,score:score-Number(penalty),source:host(row.link),wide:same,official:same});
 }
 return out.sort((a,b)=>b.score-a.score).slice(0,6).map(({url,source,wide,official})=>({url,source,wide,official}));
}
async function searchPosters(title,alias,year,country,officialUrl,env,signal){
 const clean=s=>String(s||"").replace(/["\r\n]/g,"").trim();
 const term=alias&&norm(alias)!==norm(title)?alias:title;
 const eng=COUNTRIES.find(c=>c[0]===country)?.[2]||"";
 const q=clean(term)+" "+(year||"")+" "+eng+" poster";
 const jobs=[fetch("https://google.serper.dev/images",{method:"POST",headers:{"X-API-KEY":env.SERPER_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({q,gl:"vn",hl:"vi",num:24}),signal}).then(async res=>{if(!res.ok)throw Error("Image search unavailable");return imageCandidates(await res.json(),[title,alias],year,officialUrl)})];
 if(official(officialUrl))jobs.push(fetchOfficialPage({name:title,alias,aliases:[title,alias],year,url:officialUrl},title,signal).then(x=>x?.posters||[]));
 const results=await Promise.allSettled(jobs),officialPics=results[1]?.status==="fulfilled"?results[1].value:[],googlePics=results[0].status==="fulfilled"?results[0].value:[];
 // Search only when trusted existing poster sources failed; keep existing image allowlists.
 let extra=[];
 if(!officialPics.length&&!googlePics.length&&!signal.aborted&&firecrawlEnabled(env)){
  const hits=await firecrawlSearch(q,"images",env,fetch,signal);
  extra=imageCandidates({images:hits.map(x=>({...x,link:x.url}))},[title,alias],year,officialUrl);
 }
 if(!officialPics.length&&!extra.length&&results[0].status!=="fulfilled")throw Error("Image search unavailable");
 return [...officialPics,...googlePics,...extra].filter((p,i,a)=>a.findIndex(v=>v.url===p.url)===i).slice(0,8);
}
async function equal(a,b){
 if(!a||!b||a.length>180||b.length>180)return false;
 const bytes=new TextEncoder(),[x,y]=await Promise.all([crypto.subtle.digest("SHA-256",bytes.encode(a)),crypto.subtle.digest("SHA-256",bytes.encode(b))]);
 let diff=0;const u=new Uint8Array(x),v=new Uint8Array(y);for(let i=0;i<u.length;i++)diff|=u[i]^v[i];return diff===0;
}
export default {
 async fetch(request,env,ctx){
  const origin=request.headers.get("Origin"),cors={"Access-Control-Allow-Origin":APP_ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, X-Lookup-Token","Vary":"Origin","Cache-Control":"no-store"};
  const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8"}});
  if(origin!==APP_ORIGIN)return reply({error:"Forbidden"},403);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(request.method!=="POST")return reply({error:"Method not allowed"},405);
  if(!env.SERPER_API_KEY)return reply({error:"Not configured"},503);
  // The public app no longer needs a token. Restrict browser access to the app origin,
  // preserve legacy authenticated clients, and fail closed on anonymous requests if
  // the Cloudflare rate-limiter is unavailable. Origin is not authentication.
  const token=request.headers.get("X-Lookup-Token");
  const legacy=!!token&&(await equal(token,env.LOOKUP_TOKEN)||await equal(token,env.LOOKUP_TOKEN_V28));
  if(token&&!legacy)return reply({error:"Unauthorized"},401);
  const ip=request.headers.get("CF-Connecting-IP");
  if(!env.LOOKUP_LIMITER||!ip)return reply({error:"Lookup protection unavailable"},503);
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type")||""))return reply({error:"JSON required"},415);
  if(Number(request.headers.get("Content-Length")||0)>1024)return reply({error:"Too large"},413);
  let body;try{const raw=await request.text();if(raw.length>1024)return reply({error:"Too large"},413);body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"Bad request"},400)}catch{return reply({error:"Bad request"},400)}
  const limited=async key=>{try{return !(await env.LOOKUP_LIMITER.limit({key})).success}catch{return null}};
  if(body.action==="activate"){
   if(!legacy)return reply({error:"Unauthorized"},401);
   return reply({activated:true});
  }
  if(typeof body.title!=="string")return reply({error:"Invalid title"},400);
  const title=body.title.trim(),country=COUNTRIES.some(c=>c[0]===body.country)?body.country:"",year=safeYear(body.year);
  if(title.length<3||title.length>180||norm(title).length<3||/[\x00-\x1f\x7f]/.test(title))return reply({error:"Invalid title"},400);
  const posterOnly=body.action==="poster",seasonOnly=body.action==="seasons";
  const alias=(posterOnly||seasonOnly)&&typeof body.alias==="string"&&body.alias.length<=180&&!/[\x00-\x1f\x7f]/.test(body.alias)?body.alias.trim():"";
  const officialUrl=(posterOnly||seasonOnly)&&typeof body.url==="string"&&body.url.length<=400?body.url:"";
  const perIP=await limited("lookup-ip:"+ip);
  if(perIP===null)return reply({error:"Lookup protection unavailable"},503);
  if(perIP)return reply({error:"Slow down"},429);
  // Share metadata-only results (no user data) across identical searches in a region.
  // Cache API and rate limiting are location-local, not an exact global billing cap.
  const cache=typeof caches!=="undefined"?caches.default:null;
  let cacheKey=null;
  if(cache){try{
   const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode((firecrawlEnabled(env)&&!seasonOnly?"fc-v1|":"")+JSON.stringify(posterOnly||seasonOnly?[posterOnly?"poster":"seasons",norm(title),norm(alias),country,year,official(officialUrl)?.url||"",seasonOnly&&body.search===true]:[norm(title),country,year])));
   cacheKey=new Request(new URL((posterOnly?"/cache/v31/poster/":seasonOnly?"/cache/v32/seasons/":"/cache/v32/metadata/")+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join(""),request.url).href);
   const cached=await cache.match(cacheKey);
   if(cached){const data=await cached.json();return reply({...data,status:data.status+" (kết quả lưu tạm)."})}
  }catch{cacheKey=null}}
  const shared=await limited("lookup-shared-v29");
  if(shared===null)return reply({error:"Lookup protection unavailable"},503);
  if(shared)return reply({error:"Slow down"},429);
  if(seasonOnly){
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),7200);
   try{
    const jobs=[seasonCatalog(title,alias,country,year,ctrl.signal)];
    if(official(officialUrl))jobs.push(fetchOfficialPage({name:title,alias,aliases:[title,alias],year,url:officialUrl},title,ctrl.signal).then(x=>x?.seasons?{seasons:x.seasons,seasonEpisodes:x.seasonEpisodes,source:official(officialUrl).platform}:null));
    const found=await Promise.allSettled(jobs),catalog=found[0]?.status==="fulfilled"?found[0].value:null,page=found[1]?.status==="fulfilled"?found[1].value:null;
    let result=page||catalog;
    if(page&&catalog&&page.seasons===catalog.seasons&&catalog.seasonEpisodes?.length)result={...page,seasonEpisodes:catalog.seasonEpisodes,source:page.source+" + TVmaze"};
    if(!result&&body.search===true&&!ctrl.signal.aborted){
     // One search only, explicitly requested by the user. Do not guess season count from a season number.
     try{const term=(alias||title).replace(/["\r\n]/g,""), data=await googleSearch('"'+term+'" '+(year||"")+" "+country+" tổng số phần number of seasons",env,ctrl.signal);
      const hits=collect(data,title,country,year,"Google (số phần)").concat(alias?collect(data,alias,country,year,"Google (số phần)"):[]);
      const exact=hits.filter(x=>x.exactMatch&&x.seasons&&((country&&x.country===country)||(year&&x.year===year)||x.officialMatch));
      const counts=unique(exact.map(x=>x.seasons));if(counts.length===1)result={seasons:counts[0],seasonEpisodes:[],source:"Google"};
     }catch{}
    }
    const data=result?{...result,status:"Đã tìm số phần."}:{seasons:0,seasonEpisodes:[],status:"Chưa xác minh số phần."};
    if(result&&cache&&cacheKey){const write=cache.put(cacheKey,new Response(JSON.stringify(data),{headers:{"Content-Type":"application/json","Cache-Control":"public, max-age=21600"}})).catch(()=>{});if(ctx?.waitUntil)ctx.waitUntil(write);else await write}
    return reply(data);
   }finally{clearTimeout(timer)}
  }
  if(posterOnly){
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500);
   try{
    const posters=await searchPosters(title,alias,year,country,officialUrl,env,ctrl.signal);
    const data={posters,status:posters.length?"Đã tìm ảnh từ các nguồn tra cứu được phép.":"Chưa tìm thấy poster đủ khớp."};
    if(cache&&cacheKey&&posters.length){
     const write=cache.put(cacheKey,new Response(JSON.stringify(data),{headers:{"Content-Type":"application/json","Cache-Control":"public, max-age=21600"}})).catch(()=>{});
     if(ctx?.waitUntil)ctx.waitUntil(write);else await write;
    }
    return reply(data);
   }catch{return reply({error:"Image search unavailable"},502)}finally{clearTimeout(timer)}
  }
  const bare=title.replace(/"/g,""),q=bare+" "+country+" "+(year||"");
  const domains=SITES.map(x=>x[1]);
  const group=(ds)=>"("+ds.map(d=>"site:"+d).join(" OR ")+") "+bare;
  const primary=[["Netflix (Google)","site:netflix.com "+bare],["FPT Play (Google)","site:fptplay.vn "+bare],["VieON (Google)","site:vieon.vn "+bare],["Nền tảng châu Á (Google)",group(["iq.com","wetv.vip","viki.com"])],["Nền tảng khác (Google)",group(["tv360.vn","kplus.vn","disneyplus.com","primevideo.com"])]];
  const fallback=[["Google",q+" phim thông tin số tập"],["Motchill (Google)",q+" Motchill thông tin phim số tập"]];
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),13500);
  try{
   let ok=0,attempted=0,more=0;
   const rows=[];
   async function runSearches(searches,ms){
    const local=new AbortController(),abort=()=>local.abort(),short=setTimeout(abort,ms);
    ctrl.signal.addEventListener("abort",abort,{once:true});
    try{const results=await Promise.allSettled(searches.map(x=>googleSearch(x[1],env,local.signal)));attempted+=searches.length;
    results.forEach((r,i)=>{if(r.status==="fulfilled"){ok++;rows.push(...collect(r.value,title,country,year,searches[i][0]))}});return results}
    finally{clearTimeout(short);ctrl.signal.removeEventListener("abort",abort)}
   }
   await runSearches(primary,5200);
   let first=mergeEvidence(rows,title,country,year),trusted=first.filter(x=>x.officialMatch);
   const enrich=async(candidate)=>{
    const local=new AbortController(),short=setTimeout(()=>local.abort(),2600);
    try{const found=await officialMetadata(candidate,title,local.signal);if(found)rows.push(found)}finally{clearTimeout(short)}
   };
   // A matching platform is enough to show the user; only broaden the search when needed.
   if(trusted.length===1)await enrich(trusted[0]);
   first=mergeEvidence(rows,title,country,year);trusted=first.filter(x=>x.officialMatch);
   if(!trusted.length||trusted.length>1||!trusted[0].country||!trusted[0].year||!trusted[0].episodes){
    const known=trusted.length===1?trusted[0]:null;
    const netflixId=known?.url?.match(/^https:\/\/www\.netflix\.com\/(?:vn\/)?title\/(\d+)$/)?.[1];
    const alias=known?.aliases?.find(x=>norm(x)!==norm(title)&&/^[A-Za-z][A-Za-z0-9 ':!&.-]+$/.test(x));
    const rest=known?[...fallback]:fallback;
    if(netflixId)rest.push(["Netflix (cùng mã phim)","site:netflix.com/title/"+netflixId]);
    else if(alias)rest.push(["Google (tên khác)",'"'+alias.replace(/"/g,"")+'" phim']);
    const local=new AbortController(),short=setTimeout(()=>local.abort(),4500);
    const extra=await Promise.allSettled(rest.map((x,i)=>googleSearch(x[1],env,local.signal,netflixId&&i===2?"us":"vn",netflixId&&i===2?"en":"vi")));clearTimeout(short);attempted+=rest.length;
    extra.forEach((r,i)=>{if(r.status!=="fulfilled")return;ok++;more++;rows.push(...collect(r.value,title,country,year,rest[i][0]));
     if(netflixId&&i===2)for(const row of (r.value?.organic||[]).slice(0,12)){const of=official(row.link);if(!of||of.platform!=="Netflix"||of.url.split("/").pop()!==netflixId)continue;
      const names=titleAliases(row.title);if(!names.length)continue;const m=metadata(row,names[0],country,year,"Netflix (cùng mã phim)");if(m)rows.push({...m,name:known.name,alias:names[0],aliases:unique([...known.aliases,...names,title]),url:known.url,verifiedVN:known.verifiedVN});
     }
    });
    if(!known){const matches=mergeEvidence(rows,title,country,year).filter(x=>x.officialMatch);if(matches.length===1&&!ctrl.signal.aborted)await enrich(matches[0])}
   }
   // One bounded fallback after existing sources; do not override conflicting evidence.
   const beforeFirecrawl=mergeEvidence(rows,title,country,year);
   let usedFirecrawl=false;
   if(!ctrl.signal.aborted&&firecrawlEnabled(env)&&(!beforeFirecrawl.length||!beforeFirecrawl.some(x=>x.officialMatch&&x.country&&x.year&&x.episodes))){
    const hits=await firecrawlSearch(q.trim().slice(0,200)+" phim số tập năm phát hành","web",env,fetch,ctrl.signal);
    const safeHits=hits.filter(x=>inHosts(host(x.url),catalogHosts)).map(x=>({title:x.title,link:x.url,snippet:x.description||""}));
    const extra=collect({organic:safeHits},title,country,year,"Firecrawl").filter(x=>x.exactMatch&&(x.officialMatch||x.country&&x.year));
    if(extra.length){rows.push(...extra);usedFirecrawl=true}
   }
   if(!ok&&!usedFirecrawl)return reply({error:"Search unavailable"},502);
   const candidates=mergeEvidence(rows,title,country,year);
   const status="Đã ưu tiên Netflix, FPT Play, VieON và các nền tảng ("+ok+"/"+attempted+" nhóm thành công). "+(more?"Đã bổ sung dữ liệu từ Google.":ok?"Không cần chờ Google tổng hợp.":"Google chưa trả kết quả.")+(usedFirecrawl?" Đã bổ sung nguồn Firecrawl.":"");
   const data={candidates,status};
   // Only cache positive, fully successful searches; failures and empty results can retry.
   if(cache&&cacheKey&&ok===attempted&&candidates.length){
    const write=cache.put(cacheKey,new Response(JSON.stringify(data),{headers:{"Content-Type":"application/json","Cache-Control":"public, max-age=21600"}})).catch(()=>{});
    if(ctx?.waitUntil)ctx.waitUntil(write);else await write;
   }
   return reply(data);
  }finally{clearTimeout(timer)}
 }
};
export {metadata,collect,mergeEvidence,imageCandidates,parseOfficialPage,explicitSeasons,schemaSeasons};
