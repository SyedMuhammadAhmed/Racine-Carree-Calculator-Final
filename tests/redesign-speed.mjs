import puppeteer from 'puppeteer-core';import {writeFile} from 'node:fs/promises';
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const samples=[];
try{for(const path of ['', 'fr/'])for(let i=0;i<5;i++)for(const [version,port] of [['baseline',4336],['preview',4326]]){
 const p=await browser.newPage();await p.setCacheEnabled(false);
 await p.goto('http://127.0.0.1:'+port+'/'+path,{waitUntil:'networkidle0'});
 const m=await p.evaluate(()=>({fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,dom:performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,bytes:performance.getEntriesByType('navigation')[0].transferSize+performance.getEntriesByType('resource').reduce((s,r)=>s+r.transferSize,0)}));
 samples.push({path,version,...m});await p.close();
}
await writeFile('artifacts/redesign-preview/speed.json',JSON.stringify(samples,null,2));
for(const path of ['', 'fr/'])for(const version of ['baseline','preview']){
 const a=samples.filter(s=>s.path===path&&s.version===version);
 const median=k=>a.map(s=>s[k]).sort((x,y)=>x-y)[2];
 console.log(path||'en',version,{fcp:median('fcp'),dom:median('dom'),bytes:median('bytes')});
}
}finally{await browser.close()}
