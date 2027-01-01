import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
const origin='http://127.0.0.1:5178';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5178','--strictPort'],{stdio:['ignore','pipe','pipe'],env:{...process.env,CI:'true'}});let output='';server.stdout.on('data',x=>output+=String(x));server.stderr.on('data',x=>output+=String(x));
async function waitServer(){const end=Date.now()+60000;while(Date.now()<end){if(server.exitCode!==null)throw new Error('Vite exited early: '+output);try{if((await fetch(origin)).ok)return;}catch{}await delay(250);}throw new Error('Vite did not start: '+output);}
let browser;try{await waitServer();browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>{const t=document.body?.innerText||'';return t.trim().length>0&&!t.includes('正在检查存档并恢复未完成的游戏操作...');},null,{timeout:60000});
const fixture=await page.evaluate(async()=>{const h=await import('/tests/browser/mount-dual-cultivation-scene.tsx');return h.mountDualCultivationSceneDispatchFixture();});
await page.locator('#v537-dual-cultivation-dialog-root').getByRole('button',{name:'关闭'}).click();
async function inspectCharacter(characterId,expectedNames,excludedNames){await page.evaluate(async id=>{const h=await import('/tests/browser/mount-dual-cultivation-scene.tsx');h.mountDualCultivationCharacterSkillPanelFixture(id);},characterId);for(const name of expectedNames)await page.getByText(name,{exact:true}).first().waitFor({timeout:30000});for(const name of excludedNames)assert.equal(await page.getByText(name,{exact:true}).count(),0,'other characters skills must not leak into this character panel: '+name);const body=await page.locator('#v537-character-skill-panel-root').innerText();assert.ok(body.includes('技能')||body.includes('功法'));await page.evaluate(async()=>{const h=await import('/tests/browser/mount-dual-cultivation-scene.tsx');h.unmountDualCultivationCharacterSkillPanelFixture();});}
await inspectCharacter(fixture.eligibleFemaleCharacterId,[fixture.femaleHeartName,fixture.femaleAuxName],[fixture.secondFemaleHeartName,fixture.secondFemaleAuxName]);
await inspectCharacter(fixture.secondEligibleFemaleCharacterId,[fixture.secondFemaleHeartName,fixture.secondFemaleAuxName],[fixture.femaleHeartName,fixture.femaleAuxName]);
await inspectCharacter(fixture.maleNpcCharacterId,['主角主修心法'],[fixture.femaleHeartName,fixture.femaleAuxName,fixture.secondFemaleHeartName,fixture.secondFemaleAuxName]);
await page.evaluate(async()=>{const h=await import('/tests/browser/mount-dual-cultivation-scene.tsx');h.cleanupDualCultivationSceneDialogFixture();});assert.deepEqual(errors,[]);console.log('PRE-FIX-U03/V583 CharacterScreen per-character dual-skill library visibility/isolation for two female NPCs and male control — PASS');
}finally{if(browser)await browser.close();server.kill('SIGTERM');}
