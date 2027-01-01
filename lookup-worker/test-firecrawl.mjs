import assert from 'node:assert/strict';
import worker from './worker.mjs';
const original=globalThis.fetch;let calls=[];
const response=data=>new Response(JSON.stringify(data));
const env={SERPER_API_KEY:'fixture',FIRECRAWL_ENABLED:'1',FIRECRAWL_API_KEY:'fixture',LOOKUP_LIMITER:{limit:async()=>({success:true})},FIRECRAWL_LIMITER:{limit:async()=>({success:true})}};
const req=body=>new Request('https://lookup.example/',{method:'POST',headers:{Origin:'https://keniz1991.github.io','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify(body)});
const mock=async(url,opts)=>{calls.push(url);if(url.includes('firecrawl')){const body=JSON.parse(opts.body);return response({success:true,data:body.sources[0].type==='images'?{images:[{title:'Example Film (2024) poster',url:'https://www.themoviedb.org/movie/123',imageUrl:'https://image.tmdb.org/t/p/w500/example.jpg',imageWidth:400,imageHeight:600},{title:'Example Film (2024) poster',url:'https://evil.example/movie',imageUrl:'https://evil.example/private.jpg',imageWidth:400,imageHeight:600}]}:{web:[{title:'Example Film | Netflix',url:'https://www.netflix.com/title/12345678',description:'Country: South Korea. Release year: 2024. Episodes: 8.'},{title:'Different Film | Netflix',url:'https://www.netflix.com/title/87654321',description:'Country: South Korea. Release year: 2024. Episodes: 8.'}]}})}return response(url.endsWith('/images')?{images:[]}:{organic:[]})};
try{
 globalThis.fetch=mock;
 let r=await worker.fetch(req({title:'Example Film',country:'Hàn Quốc',year:2024}),{...env,FIRECRAWL_ENABLED:'0'});assert.equal(r.status,200);assert.equal((await r.json()).candidates.length,0);assert.equal(calls.filter(x=>x.includes('firecrawl')).length,0);
 calls=[];r=await worker.fetch(req({title:'Example Film',country:'Hàn Quốc',year:2024}),env);assert.equal(r.status,200);const body=await r.json();assert.equal(body.candidates.length,1);assert.equal(body.candidates[0].country,'Hàn Quốc');assert.equal(body.candidates[0].episodes,8);assert.match(body.status,/Firecrawl/);assert.equal(calls.filter(x=>x.includes('firecrawl')).length,1);
 calls=[];r=await worker.fetch(req({action:'poster',title:'Example Film',year:2024}),env);assert.equal(r.status,200);let posters=(await r.json()).posters;assert.equal(posters.length,1);assert.match(posters[0].url,/image.tmdb.org/);assert.equal(calls.filter(x=>x.includes('firecrawl')).length,1);
 calls=[];r=await worker.fetch(req({action:'poster',title:'Example Film',year:2024}),{...env,FIRECRAWL_LIMITER:{limit:async()=>({success:false})}});assert.equal((await r.json()).posters.length,0);assert.equal(calls.filter(x=>x.includes('firecrawl')).length,0);
 console.log('PASS: Firecrawl metadata, exact title matching, official/catalog sources, poster allowlist, disabled and limited fallback.');
}finally{globalThis.fetch=original}
