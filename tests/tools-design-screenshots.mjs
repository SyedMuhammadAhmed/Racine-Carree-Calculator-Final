import puppeteer from 'puppeteer-core';import assert from 'node:assert/strict';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';
const dir='artifacts/tools-preview', downloads=join(tmpdir(),'racine-chart-download-'+Date.now());await mkdir(downloads,{recursive:true});
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const cases=[
 ['', ['sqrtInput'],'sqrtCalcBtn','sqrtResult',['72']],
 ['racine-cubique-calculator/',['cbrtInput'],'cbrtCalcBtn','cbrtResult',['54']],
 ['nth-root-calculator/',['nthDegree','nthValue'],'nthCalcBtn','nthResult',['4','32']],
 ['square-root-chart/',['rangeStart','rangeEnd','rangeStep'],'generateChartBtn','chartResultsWrapper',['1','100','1']],
 ['perfect-square-calculator/',['perfectInput'],'perfectCalcBtn','perfectResult',['1764']],
 ['perfect-cube-calculator/',['cubeInput'],'cubeCalcBtn','cubeResult',['100']]
];
const report=[];
try {
 await browser.defaultBrowserContext().overridePermissions('http://127.0.0.1:4326',['clipboard-read','clipboard-write']);
 for(const lang of ['en','fr'])for(const [path,ids,btn,result,values] of cases)for(const width of [1040,390]){
  const page=await browser.newPage();await page.setViewport({width,height:width===390?850:780});
  await page.evaluateOnNewDocument(()=>localStorage.setItem('theme','light'));
  await page.goto('http://127.0.0.1:4326/'+(lang==='fr'?'fr/':'')+path,{waitUntil:'networkidle0'});
  await page.evaluate((ids,btn,values)=>{ids.forEach((id,i)=>document.getElementById(id).value=values[i]);document.getElementById(btn).click()},ids,btn,values);
  await new Promise(r=>setTimeout(r,650));
  if(path==='square-root-chart/'){
   await page.$eval('#chartJump',e=>{e.value='50';e.dispatchEvent(new Event('input',{bubbles:true}))});
   assert.ok((await page.$eval('.tool-chart-jump output',e=>e.textContent)).includes(lang==='fr'?'7,':'7.'));
   if(lang==='en'&&width===1040){
    const client=await page.createCDPSession();await client.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
    await page.$eval('#downloadCsvBtn',e=>e.click());
    let files=[];for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,100));files=await readdir(downloads);if(files.some(f=>f.endsWith('.csv')))break}
    const file=files.find(f=>f.endsWith('.csv'));assert.ok(file,'CSV download');
    assert.ok((await readFile(join(downloads,file),'utf8')).split('\n').length===101);
   }
  } else {
   await page.$eval('.square-share, .square-result-actions .tool-action:last-child',e=>e.click());
   await new Promise(r=>setTimeout(r,180));
   const link=await page.evaluate(()=>navigator.clipboard.readText());assert.ok(link.includes('#value='),link);
   assert.ok(link.includes('degree=4')||path!=='nth-root-calculator/');
   await page.goto(link,{waitUntil:'domcontentloaded'});assert.equal(await page.$eval('#'+ids.at(-1),e=>e.value),values.at(-1));
   await page.goto('http://127.0.0.1:4326/'+(lang==='fr'?'fr/':'')+path,{waitUntil:'networkidle0'});
   await page.evaluate((ids,btn,values)=>{ids.forEach((id,i)=>document.getElementById(id).value=values[i]);document.getElementById(btn).click()},ids,btn,values);
   await new Promise(r=>setTimeout(r,650));
  }
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  const bottom=await page.evaluate(id=>{
   const result=document.getElementById(id), side=document.querySelector('.tool-side-panel,.square-side');
   return Math.max(result?.getBoundingClientRect().bottom+scrollY||0,side?.getBoundingClientRect().bottom+scrollY||0);
  },result);
  const height=Math.min(width===390?1500:1050,Math.max(width===390?850:780,Math.ceil(bottom+20)));
  const slug=path.replace(/\/$/,'')||'square-root';
  await page.screenshot({path:dir+'/'+lang+'-'+slug+'-'+width+'-calculator.png',clip:{x:0,y:0,width,height},captureBeyondViewport:true});
  report.push({lang,path,width,status:'PASS'});await page.close();
 }
 await writeFile(dir+'/features.json',JSON.stringify(report,null,2));console.log('PASS share links, chart jump and CSV; 24 calculator screenshots');
}finally{await browser.close()}
