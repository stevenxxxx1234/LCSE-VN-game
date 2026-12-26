import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const panel=read('components/ProfessionResourceLibraryPanel.tsx'),parent=read('components/ProfessionDefinitionLibraryPanel.tsx');
for(const kind of ['Book','Tool']){
 for(const op of ['createProfession'+kind+'DefinitionsBulk','updateProfession'+kind+'Definition','duplicateProfession'+kind+'Definition','activateProfession'+kind+'Definition','retireProfession'+kind+'Definition'])assert.ok(panel.includes('w.'+op+'('),op);
}
for(const kind of ['book','tool'])assert.ok(parent.includes("setResourceKind('"+kind+"')"));
assert.ok(parent.includes('<ProfessionResourceLibraryPanel kind={resourceKind}'));
assert.ok(panel.includes('registered(owner,newId.trim())'));
assert.ok(panel.includes('resolveCurrentProfessionBookCatalogV1')&&panel.includes('resolveCurrentProfessionToolCatalogV1'));
console.log('PRE-09 RES-04 resource library UI wiring — PASS');
