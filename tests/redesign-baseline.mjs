import {parse} from 'parse5';import {readFile,writeFile} from 'node:fs/promises';
const baseline=JSON.parse(await readFile('artifacts/redesign-baseline/pages.json','utf8'));
const attr=(n,k)=>n.attrs?.find(a=>a.name===k)?.value||'';
function extract(html){
 const all=[];const walk=n=>{all.push(n);for(const c of n.childNodes||[])walk(c)};walk(parse(html));
 const nodes=t=>all.filter(n=>n.tagName===t);
 const txt=n=>n.nodeName==='#text'?n.value:['script','style'].includes(n.tagName)||attr(n,'class').split(' ').includes('tool-design-head')||attr(n,'id')==='downloadCsvBtn'?'':(n.childNodes||[]).map(txt).join(' ');
 const norm=s=>s.replace(/\s+/g,' ').trim();
 return {title:nodes('title').map(n=>norm(txt(n))),description:nodes('meta').filter(n=>attr(n,'name')==='description').map(n=>attr(n,'content')),h1:nodes('h1').map(n=>norm(txt(n))),canonical:nodes('link').filter(n=>attr(n,'rel')==='canonical').map(n=>attr(n,'href')),hreflang:nodes('link').filter(n=>attr(n,'hreflang')).map(n=>[attr(n,'hreflang'),attr(n,'href')]),robots:nodes('meta').filter(n=>attr(n,'name')==='robots').map(n=>attr(n,'content')),structured:nodes('script').filter(n=>attr(n,'type')==='application/ld+json').map(n=>JSON.parse((n.childNodes||[]).map(c=>c.value||'').join(''))),main:nodes('main').map(n=>norm(txt(n))),links:nodes('a').map(n=>[attr(n,'href'),norm(txt(n))])};
}
const result=[];
for(const row of baseline){
 const path=new URL(row.url).pathname;
 const current=extract(await readFile('dist'+path+'index.html','utf8'));
 const changed=Object.keys(current).filter(k=>JSON.stringify(current[k])!==JSON.stringify(row.local[k]));
 const seo=changed.filter(k=>!['main','links'].includes(k));
 const marker=path==='/'?'What does racine carrée mean?':path==='/fr/'?'Qu’est-ce qu’une racine carrée ?':null;
 const articlePreserved=!marker || (row.local.main[0].includes(marker) && current.main[0].includes(marker)
   && row.local.main[0].slice(row.local.main[0].indexOf(marker))===current.main[0].slice(current.main[0].indexOf(marker)));
 const lost=row.local.links.filter(l=>!current.links.some(c=>JSON.stringify(c)===JSON.stringify(l)));
 result.push({url:row.url,pass:articlePreserved&&seo.length===0&&lost.length===0&&(!changed.includes('main')||['/','/fr/'].includes(path)),changed,lost});
}
await writeFile('artifacts/redesign-preview/baseline-comparison.json',JSON.stringify(result,null,2));
console.log(result.map(r=>[new URL(r.url).pathname,r.pass?'PASS':'FAIL',r.changed,r.lost.length]));
if(result.some(r=>!r.pass))process.exitCode=1;
