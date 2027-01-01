// Optional, server-side, bounded Firecrawl v2 search. Never expose the API key.
export const firecrawlEnabled=env=>env?.FIRECRAWL_ENABLED==="1"&&typeof env.FIRECRAWL_API_KEY==="string"&&env.FIRECRAWL_API_KEY.length>0&&!!env.FIRECRAWL_LIMITER;
export async function firecrawlSearch(query,source,env,fetcher=fetch,outer){
 if(!firecrawlEnabled(env)||outer?.aborted||typeof query!=="string"||query.length<3||query.length>240||/[\x00-\x1f\x7f]/.test(query)||!["web","images"].includes(source))return [];
 const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,2800);
 outer?.addEventListener("abort",abort,{once:true});if(outer?.aborted)abort();
 try{
  // Rate limit is regional, not a global billing cap. Enable only on a verified free/no-refill account.
  if(!(await env.FIRECRAWL_LIMITER.limit({key:"fallback"})).success||controller.signal.aborted)return [];
  const res=await fetcher("https://api.firecrawl.dev/v2/search",{
   method:"POST",headers:{"Authorization":"Bearer "+env.FIRECRAWL_API_KEY,"Content-Type":"application/json"},
   body:JSON.stringify({query,limit:5,sources:[{type:source}],lane:"instant",domainTools:false,country:"VN",safe:true,highlights:false,timeout:2500}),
   signal:controller.signal
  });
  if(!res.ok)return [];
  const data=await res.json();
  if(data?.success!==true||!Array.isArray(data.data?.[source]))return [];
  return data.data[source].slice(0,5).filter(x=>x&&typeof x==="object"&&typeof x.title==="string"&&typeof x.url==="string");
 }catch{return []}finally{clearTimeout(timer);outer?.removeEventListener("abort",abort)}
}
