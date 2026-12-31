import {readdir,readFile,writeFile} from 'node:fs/promises';import {join} from 'node:path';import {parse} from 'parse5';
const baseline=process.env.TEMP+'/racine-baseline-dir.txt';
const old=(await readFile(baseline,'utf8')).replace(/^\uFEFF/,'').trim()+'/dist';
async function walk(dir,rel=''){let out=[];for(const e of await readdir(dir,{withFileTypes:true})){const r=join(rel,e.name);if(e.isDirectory())out.push(...await walk(join(dir,e.name),r));else if(e.name==='index.html')out.push(r)}return out}
function robots(html){let found=[];function visit(n){if(n.tagName==='meta'&&n.attrs?.some(a=>a.name==='name'&&a.value==='robots'))found.push(n.attrs.find(a=>a.name==='content')?.value);for(const c of n.childNodes||[])visit(c)}visit(parse(html));return found.join(',')}
const files=await walk('dist'), counts={},changes=[];
for(const f of files){const r=robots(await readFile(join('dist',f),'utf8'));counts[r]=(counts[r]||0)+1;try{const previous=robots(await readFile(join(old,f),'utf8'));if(previous!==r)changes.push([f,previous,r])}catch{changes.push([f,'missing',r])}}
const normalizeAssetNames=s=>s.replace(/\/_astro\/[^"']+\.js/g,'/_astro/bundle.js');
const sitemap={};for(const f of ['sitemap.xml','sitemap-0.xml','sitemap/index.html'])sitemap[f]=normalizeAssetNames(await readFile(join('dist',f),'utf8'))===normalizeAssetNames(await readFile(join(old,f),'utf8'));
const result={counts,changes,sitemap};console.log(result);await writeFile('artifacts/redesign-preview/indexing.json',JSON.stringify(result,null,2));
if(changes.length||Object.values(sitemap).some(v=>!v))process.exitCode=1;
