import puppeteer from 'puppeteer-core';import {writeFile} from 'node:fs/promises';
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const paths=['','racine-cubique-calculator/','nth-root-calculator/','square-root-chart/','perfect-square-calculator/','perfect-cube-calculator/'];
const samples=[];
try {
 for(const lang of ['','fr/'])for(const path of paths)for(let run=0;run<5;run++)for(const version of run%2?['preview','baseline']:['baseline','preview']){
  const page=await browser.newPage();await page.setCacheEnabled(false);
  const fonts=[];page.on('request',r=>{if(/\.woff2(?:\?|$)/.test(r.url()))fonts.push(new URL(r.url()).pathname)});
  await page.goto('http://127.0.0.1:4340/'+version+'/'+lang+path,{waitUntil:'load'});
  await page.evaluate(()=>document.fonts.ready);await new Promise(r=>setTimeout(r,120));
  const data=await page.evaluate(()=>({fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
   dom:performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,
   bytes:performance.getEntriesByType('navigation')[0].decodedBodySize+performance.getEntriesByType('resource').reduce((s,r)=>s+r.decodedBodySize,0)}));
  samples.push({lang,path,run,version,...data,fonts});await page.close();
 }
 await writeFile('artifacts/tools-preview/speed-same-server.json',JSON.stringify(samples,null,2));
 for(const lang of ['','fr/'])for(const path of paths){
  const med=(version,key)=>samples.filter(x=>x.lang===lang&&x.path===path&&x.version===version).map(x=>x[key]).sort((a,b)=>a-b)[2];
  console.log(lang+path||'/', 'FCP',med('baseline','fcp'),'→',med('preview','fcp'),'ms', 'decoded bytes',med('baseline','bytes'),'→',med('preview','bytes'));
 }
}finally{await browser.close()}
