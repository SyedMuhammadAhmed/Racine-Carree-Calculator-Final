import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const dir='artifacts/redesign-preview';await mkdir(dir,{recursive:true});
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const report=[];
try{
for(const lang of ['en','fr'])for(const width of [1040,390])for(const theme of ['light','dark']){
 const page=await browser.newPage();await page.setViewport({width,height:width===390?850:780});
 await page.evaluateOnNewDocument(t=>localStorage.setItem('theme',t),theme);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4326/'+(lang==='fr'?'fr/':''),{waitUntil:'networkidle0'});
 assert.ok(await page.$('.square-workspace'));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:dir+'/'+lang+'-'+width+'-'+theme+'.png'});
 for(const [input,answer] of [['72','6√2'],['9/16','3/4'],['2/3','√6/3'],['-16','4i'],['2,25','1.5'],['0','0'],['abc',null],['1/0',null]]){
  await page.$eval('#sqrtInput',(e,v)=>e.value=v,input);
  await page.$eval('#sqrtCalcBtn',e=>e.click());
  const result=await page.$eval('#sqrtResult',e=>({answer:e.querySelector('.result-answer > span')?.textContent.trim()??null,error:!!e.querySelector('.result-error-text')}));
  if(answer===null)assert.ok(result.error);
  else if(input==='2,25')assert.ok(['1.5','1,5'].includes(result.answer));
  else assert.equal(result.answer,answer,lang+' '+input);
 }
 await page.$eval('#sqrtInput',e=>e.value='144');await page.$eval('#sqrtCalcBtn',e=>e.click());
 assert.ok(await page.$eval('#sqrtHistoryList',e=>e.children.length>0));
 await page.$eval('#sqrtHistoryList button',e=>e.click());
 assert.equal(await page.$eval('#sqrtInput',e=>e.value),'144');
 await page.$eval('#sqrtClearHistory',e=>e.click());
 assert.equal(await page.$eval('#sqrtHistoryList',e=>e.children.length),0);
 assert.ok(await page.$eval('.square-share',e=>!!e));
 assert.deepEqual(errors,[]);
 report.push({lang,width,theme,status:'PASS'});await page.close();
}
await writeFile(dir+'/tests.json',JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close()}
