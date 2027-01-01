import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
const origin='http://127.0.0.1:5181';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5181','--strictPort'],{stdio:['ignore','pipe','pipe'],env:{...process.env,CI:'true'}});
let output='';server.stdout.on('data',x=>output+=String(x));server.stderr.on('data',x=>output+=String(x));
async function waitServer(){const end=Date.now()+60000;while(Date.now()<end){if(server.exitCode!==null)throw new Error('Vite exited: '+output);try{if((await fetch(origin)).ok)return;}catch{}await delay(250);}throw new Error('Vite startup timeout: '+output);}
let browser,page;
try{
 await waitServer();browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});page=await browser.newPage();
 const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
 let responseIndex=0;
 await page.route('**/chat/completions',async route=>{
  const body=route.request().postDataJSON();const user=body.messages.filter(x=>x.role==='user').at(-1)?.content||'';
  const marker=user.indexOf('{');const payload=JSON.parse(user.slice(marker));const seeds=payload.proposals;
  const suggestions=seeds.map((seed,index)=>({index,displayName:'PRE U05 AI提案 '+(++responseIndex),description:'负责专业资料整理、业务流程协调、质量核验、设施运行审查与工作成果记录。'}));
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({choices:[{message:{content:JSON.stringify({suggestions})}}]})});
 });
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>{const t=document.body?.innerText||'';return t.trim().length>0&&!t.includes('正在检查存档并恢复未完成的游戏操作...');},null,{timeout:60000});
 const fixture=await page.evaluate(async()=>{const m=await import('/tests/browser/mount-profession-definition-library.tsx');m.mountProfessionDefinitionLibraryPanel();return m.readProfessionDefinitionLibraryFixtureState();});
 const sourceBefore=fixture.definitions.find(x=>x.id==='profession.life.legal-services');
 const femaleCountBefore=fixture.definitions.filter(x=>x.femaleOnly).length;
 await page.getByLabel('新职业 ID').fill('profession.custom.preu05.female.clone');
 await page.getByLabel('新职业名称').fill('女性专属资料合规顾问');
 await page.getByLabel(/女性专属职业（仅女性可入门/).check();
 await page.getByRole('button',{name:'创建单个模板'}).click();
 await page.getByText('职业定义已创建。').waitFor({timeout:30000});
 let state=await page.evaluate(async()=>{const m=await import('/tests/browser/mount-profession-definition-library.tsx');return m.readProfessionDefinitionLibraryFixtureState();});
 const clone=state.definitions.find(x=>x.id==='profession.custom.preu05.female.clone');
 assert.ok(clone,'female-only clone must be created');
 assert.equal(clone.femaleOnly,true);assert.equal(clone.templateClass,'female-exclusive');assert.equal(clone.entryRequirements.genderEligibility,'female-only');
 assert.equal(clone.provenance.sourceId,'profession.life.legal-services');
 assert.deepEqual(state.definitions.find(x=>x.id==='profession.life.legal-services'),sourceBefore,'source template must remain unchanged');
 assert.equal(state.definitions.filter(x=>x.femaleOnly).length,femaleCountBefore+1,'female-only classification is additive, not a panel/category mutation');
 const revisionBeforeAi=state.revision;
 await page.getByLabel(/女性专属职业（仅女性可入门/).uncheck();
 await page.getByRole('button',{name:'AI 一键完善单个职业（普通职业路径，仅预览）'}).click();
 await page.getByText(/AI 已按普通职业文本路径生成 1 个文本提案预览/u).waitFor({timeout:30000});
 state=await page.evaluate(async()=>{const m=await import('/tests/browser/mount-profession-definition-library.tsx');return m.readProfessionDefinitionLibraryFixtureState();});
 assert.equal(state.revision,revisionBeforeAi,'AI preview must not mutate the authoritative profession library');
 await page.getByLabel(/女性专属职业（仅女性可入门/).check();
 await page.getByRole('button',{name:'AI 一键完善单个职业（情爱模式，仅预览）'}).click();
 await page.getByText(/AI 已按女性专属情爱文本路径生成 1 个文本提案预览/u).waitFor({timeout:30000});
 await page.getByText('女性专属门槛继承').waitFor({timeout:10000});
 state=await page.evaluate(async()=>{const m=await import('/tests/browser/mount-profession-definition-library.tsx');return m.readProfessionDefinitionLibraryFixtureState();});
 assert.equal(state.revision,revisionBeforeAi,'erotic-route AI preview must also remain non-authoritative');
 await page.getByRole('button',{name:'明确导入全部提案（保留为 proposed）'}).click();
 await page.getByText(/AI 职业提案已导入为 proposed 候选/u).waitFor({timeout:30000});
 state=await page.evaluate(async()=>{const m=await import('/tests/browser/mount-profession-definition-library.tsx');return m.readProfessionDefinitionLibraryFixtureState();});
 assert.equal(state.revision,revisionBeforeAi+1);
 const importedFemale=state.definitions.find(x=>x.displayName==='PRE U05 AI提案 2');
 assert.ok(importedFemale);assert.equal(importedFemale.lifecycle,'proposed');assert.equal(importedFemale.femaleOnly,true);assert.equal(importedFemale.templateClass,'female-exclusive');
 const multiLabels=()=>[...document.querySelectorAll('label')].filter(label=>label.querySelector('input[type="checkbox"]'));
 await page.evaluate(()=>{
  for(const id of ['profession.life.legal-services','profession.cultivation.energy-array-designer']){
   const label=[...document.querySelectorAll('label')].find(x=>x.textContent?.includes(id)&&x.querySelector('input[type="checkbox"]'));
   if(!label)throw new Error('multi-template checkbox not found: '+id);
   const input=label.querySelector('input[type="checkbox"]');if(!input.checked)input.click();
  }
 });
 await page.getByRole('button',{name:'AI 多模板同步完善（剧情互动，仅预览，2 项）'}).click();
 await page.getByText(/AI 已按多模板路径为 2 个不同职业模板逐项生成文本提案预览/u).waitFor({timeout:30000});
 state=await page.evaluate(async()=>{const m=await import('/tests/browser/mount-profession-definition-library.tsx');return m.readProfessionDefinitionLibraryFixtureState();});
 assert.equal(state.revision,revisionBeforeAi+1,'multi-template preview must not mutate library before explicit import');
 await page.getByRole('button',{name:'明确导入全部提案（保留为 proposed）'}).click();
 await page.getByText(/AI 职业提案已导入为 proposed 候选/u).waitFor({timeout:30000});
 state=await page.evaluate(async()=>{const m=await import('/tests/browser/mount-profession-definition-library.tsx');return m.readProfessionDefinitionLibraryFixtureState();});
 assert.equal(state.revision,revisionBeforeAi+2);
 assert.ok(state.definitions.some(x=>x.displayName==='PRE U05 AI提案 3'&&x.lifecycle==='proposed'));
 assert.ok(state.definitions.some(x=>x.displayName==='PRE U05 AI提案 4'&&x.lifecycle==='proposed'));
 assert.equal(state.definitions.find(x=>x.id==='profession.life.legal-services').displayName,sourceBefore.displayName);
 assert.deepEqual(pageErrors,[],'browser errors: '+pageErrors.join(' | '));
 console.log('PRE-U05 browser acceptance: female-only clone isolation; story and erotic single-template AI preview; explicit proposed import; distinct multi-template preview/import — PASS');
}finally{
 if(page){try{await page.evaluate(async()=>{const m=await import('/tests/browser/mount-profession-definition-library.tsx');m.unmountProfessionDefinitionLibraryPanel();});}catch{}}
 if(browser)await browser.close();server.kill('SIGTERM');
}
