import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const dir='artifacts/tools-preview';await mkdir(dir,{recursive:true});
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const cases=[
 ['', ['sqrtInput'],'sqrtCalcBtn','sqrtResult',[['72'],['9/16'],['2/3'],['-16'],['abc'],['1/0']]],
 ['racine-cubique-calculator/',['cbrtInput'],'cbrtCalcBtn','cbrtResult',[['54'],['2/3'],['-8'],['abc'],['1/0']]],
 ['nth-root-calculator/',['nthDegree','nthValue'],'nthCalcBtn','nthResult',[['4','32'],['3','-8'],['2','-4'],['0','32'],['4','abc']]],
 ['square-root-chart/',['rangeStart','rangeEnd','rangeStep'],'generateChartBtn','chartResultsWrapper',[['1','100','1'],['0','5','0.5'],['abc','100','1'],['1','100','0']]],
 ['perfect-square-calculator/',['perfectInput'],'perfectCalcBtn','perfectResult',[['1764'],['100'],['-1'],['abc'],['0']]],
 ['perfect-cube-calculator/',['cubeInput'],'cubeCalcBtn','cubeResult',[['1728'],['100'],['-343'],['abc'],['0']]]
];
const reports=[];
async function run(page,ids,btn,result,values,chart){
 const out=[];
 for(const vals of values){
  await page.evaluate((ids,btn,vals)=>{ids.forEach((id,i)=>document.getElementById(id).value=vals[i]);document.getElementById(btn).click()},ids,btn,vals);
  await new Promise(r=>setTimeout(r,35));
  out.push(await page.evaluate((id,chart)=>{
   if(chart){return {error:!document.getElementById('chartInputError').hidden,rows:[...document.querySelectorAll('#chartTableBody tr')].map(r=>[...r.cells].map(c=>c.textContent.trim()))};}
   const e=document.getElementById(id);
   return {error:!!e.querySelector('.result-error,.result-error-text')||e.classList.contains('error'),
    answer:e.querySelector('.result-answer > span')?.textContent.trim()||null,
    verdict:e.querySelector('.verdict-hero-title')?.textContent.trim()||null,
    radical:e.querySelector('.result-simplified-value')?.textContent.trim()||null,
    decimal:e.querySelector('.result-decimal-line')?.textContent.trim()||null};
  },result,chart));
 }
 return out;
}
try{
 for(const lang of ['en','fr'])for(const [path,ids,btn,result,values] of cases){
  const suffix=(lang==='fr'?'fr/':'')+path, chart=path==='square-root-chart/';
  const base=await browser.newPage();await base.goto('http://127.0.0.1:4336/'+suffix,{waitUntil:'networkidle0'});
  const expected=await run(base,ids,btn,result,values,chart);await base.close();
  for(const width of [1040,390])for(const theme of ['light','dark']){
   const page=await browser.newPage();await page.setViewport({width,height:width===390?850:780});
   await page.evaluateOnNewDocument(t=>localStorage.setItem('theme',t),theme);
   const errors=[], external=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>{if(/fonts\.googleapis|fonts\.gstatic/.test(r.url()))external.push(r.url())});
   await page.goto('http://127.0.0.1:4326/'+suffix,{waitUntil:'networkidle0'});
   const actual=await run(page,ids,btn,result,values,chart);
   for(let i=0;i<actual.length;i++) {
    if(!path && i===0) { assert.equal(actual[i].answer,'6√2'); continue; }
    if ((path==='racine-cubique-calculator/' || path==='nth-root-calculator/') && expected[i].radical && actual[i].decimal) {
      assert.equal(actual[i].answer,expected[i].radical,suffix+' radical');
      assert.ok(actual[i].decimal.includes(expected[i].answer),suffix+' decimal');
      assert.equal(actual[i].error,expected[i].error);
    } else assert.deepEqual(actual[i],expected[i],suffix+' '+width+' '+theme+' '+values[i]);
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,suffix+' overflow');
   assert.deepEqual(errors,[],suffix+' errors');assert.deepEqual(external,[]);
   // Capture a real valid result, with the page scrolled to the top.
   await page.evaluate((ids,btn,vals)=>{ids.forEach((id,i)=>document.getElementById(id).value=vals[i]);document.getElementById(btn).click()},ids,btn,values[0]);
   await new Promise(r=>setTimeout(r,800));await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   const slug=path.replace(/\/$/,'')||'square-root';
   await page.screenshot({path:dir+'/'+lang+'-'+slug+'-'+width+'-'+theme+'.png'});
   reports.push({url:'/'+suffix,width,theme,status:'PASS'});await page.close();
  }
  console.log('PASS',lang,path||'/');
 }
 await writeFile(dir+'/tests.json',JSON.stringify(reports,null,2));
}finally{await browser.close()}
