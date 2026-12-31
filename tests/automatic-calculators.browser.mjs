import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
const browser = await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const cases = [
 ['', ['sqrtInput'], 'sqrtResult', ['72'], ['abc']],
 ['racine-cubique-calculator/', ['cbrtInput'], 'cbrtResult', ['54'], ['abc']],
 ['nth-root-calculator/', ['nthDegree','nthValue'], 'nthResult', ['4','32'], ['4','abc']],
 ['square-root-chart/', ['rangeStart','rangeEnd','rangeStep'], 'chartResultsWrapper', ['1','5','1'], ['abc','5','1']],
 ['perfect-square-calculator/', ['perfectInput'], 'perfectResult', ['1764'], ['abc']],
 ['perfect-cube-calculator/', ['cubeInput'], 'cubeResult', ['-343'], ['abc']]
];
let failures = 0;
try {
for (const lang of ['','fr/']) for (const [path,ids,result,valid,invalid] of cases) {
 const page = await browser.newPage(); await page.setViewport({width:390,height:850});
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 try {
  await page.goto('http://127.0.0.1:4346/'+lang+path,{waitUntil:'networkidle0'});
  const visible = () => page.evaluate(result => {
   const el = document.getElementById(result);
   const area = result === 'sqrtResult' ? el.closest('.square-grid') :
    result === 'chartResultsWrapper' ? el : el.closest('.calc-step--results');
   return !!area && getComputedStyle(area).display !== 'none';
  }, result);
  assert.equal(await visible(), false, 'Results should start hidden');
  for (const [values,bad] of [[valid,false],[invalid,true]]) {
   await page.evaluate((ids,values)=>ids.forEach((id,i)=>{
    const el=document.getElementById(id); if(!el) throw Error('Missing '+id);
    el.value=values[i]; el.dispatchEvent(new Event('input',{bubbles:true}));
   }),ids,values);
   await new Promise(r=>setTimeout(r,650));
   const state=await page.evaluate(result=>{
    const el=document.getElementById(result);
    if(!el) return {missing:true};
    if(result==='chartResultsWrapper') return {valid:el.style.display!=='none'&&!!document.querySelector('#chartTableBody tr'),error:!document.getElementById('chartInputError').hidden};
    return {valid:!!el.querySelector('.result-filled'),error:!!el.querySelector('.result-error')||el.classList.contains('error')};
   },result);
   assert.equal(state[bad?'error':'valid'],true,JSON.stringify({lang,path,values,state}));
   if (!bad) assert.equal(await visible(), true, 'Valid results should show');
  }
  await page.evaluate(ids => ids.forEach(id => {
   const el = document.getElementById(id); el.value = ''; el.dispatchEvent(new Event('input', {bubbles:true}));
  }), ids);
  await new Promise(r => setTimeout(r, 400));
  assert.equal(await visible(), false, 'Results should hide after clearing');
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  console.log('PASS',lang+path);
 } catch(e) {failures++; console.log('FAIL',lang+path,e.message,errors);}
 await page.close();
}
} finally {await browser.close()}
if(failures) process.exitCode=1;
