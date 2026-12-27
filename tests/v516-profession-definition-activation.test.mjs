import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const library=require('../.test-build/domain/professionDefinitionLibrary.js');
const commandRuntime=require('../.test-build/domain/gameCommand.js');
const catalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const seed=catalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const seedActivated=library.activateProfessionDefinitionV1({state:library.createEmptyProfessionDefinitionLibraryStateV1(),
  definitionId:seed.id,expectedVersion:1,actorCharacterId:'character.player.v516-01',activatedAtWorldHours:240});
assert.equal(seedActivated.revision,1);
assert.equal(seedActivated.records.length,2,'system seed activation must preserve baseline v1 and append active v2');
assert.equal(seedActivated.records[0].changeKind,'baseline');
assert.equal(seedActivated.records[1].changeKind,'activate');
assert.equal(seedActivated.records[1].definition.definitionVersion,2);
assert.equal(seedActivated.records[1].definition.lifecycle,'active');
assert.deepEqual(seedActivated.records[1].activationEvidence,{approvedByCharacterId:'character.player.v516-01',
  approvedAtWorldHours:240,sourceDefinitionVersion:1});
assert.deepEqual(library.validateProfessionDefinitionLibraryStateV1(seedActivated),[]);
assert.equal(library.resolveCurrentProfessionDefinitionCatalogV1(seedActivated).find(row=>row.id===seed.id).lifecycle,'active');
const customId='profession.custom.v516-01';
const template={...structuredClone(seed),id:customId,lifecycle:'template',
  provenance:{sourceKind:'player-authored',sourceId:customId,createdUnderCatalogVersion:1}};
const created=library.createProfessionDefinitionV1(library.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:template,source:'manual',createdAtWorldHours:12});
assert.throws(()=>library.updateProfessionDefinitionV1({state:created,definitionId:customId,expectedVersion:1,
  candidate:{...template,definitionVersion:2,lifecycle:'active'},source:'manual',updatedAtWorldHours:13}),
  /ACTIVATION_REQUIRES_EVIDENCE_GATE/);
const activated=library.activateProfessionDefinitionV1({state:created,definitionId:customId,expectedVersion:1,
  actorCharacterId:'character.player.v516-01',activatedAtWorldHours:14});
assert.equal(activated.records.length,2);
assert.equal(activated.records[1].definition.lifecycle,'active');
assert.equal(activated.records[1].definition.displayName,template.displayName);
assert.deepEqual(library.validateProfessionDefinitionLibraryStateV1(activated),[]);
assert.throws(()=>library.activateProfessionDefinitionV1({state:activated,definitionId:customId,expectedVersion:1,
  actorCharacterId:'character.player.v516-01',activatedAtWorldHours:15}),/VERSION_CONFLICT/);
assert.throws(()=>library.activateProfessionDefinitionV1({state:created,definitionId:customId,expectedVersion:2,
  actorCharacterId:'character.player.v516-01',activatedAtWorldHours:15}),/VERSION_CONFLICT/);
assert.throws(()=>library.activateProfessionDefinitionV1({state:created,definitionId:customId,expectedVersion:1,
  actorCharacterId:'bad id',activatedAtWorldHours:15}),/APPROVER_INVALID/);
assert.throws(()=>library.activateProfessionDefinitionV1({state:created,definitionId:customId,expectedVersion:1,
  actorCharacterId:'character.player.v516-01',activatedAtWorldHours:-1}),/WORLD_HOUR_INVALID/);
const retired=library.retireProfessionDefinitionV1({state:created,definitionId:customId,expectedVersion:1,retiredAtWorldHours:14});
assert.throws(()=>library.activateProfessionDefinitionV1({state:retired,definitionId:customId,expectedVersion:2,
  actorCharacterId:'character.player.v516-01',activatedAtWorldHours:15}),/CANNOT_ACTIVATE_RETIRED/);
const badEvidence=structuredClone(activated);badEvidence.records[1].activationEvidence.approvedByCharacterId='bad id';
assert.ok(library.validateProfessionDefinitionLibraryStateV1(badEvidence).some(error=>error.includes('ACTIVATION_APPROVER_INVALID')));
const badContent=structuredClone(activated);badContent.records[1].definition.displayName='tampered after approval';
assert.ok(library.validateProfessionDefinitionLibraryStateV1(badContent).some(error=>error.includes('ACTIVATION_MUTATES_DEFINITION_CONTENT')));
const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
const command=readFileSync(new URL('../domain/gameCommand.ts',import.meta.url),'utf8');
const panel=readFileSync(new URL('../components/ProfessionDefinitionLibraryPanel.tsx',import.meta.url),'utf8');
assert.ok(store.includes('activateProfessionDefinition: async input =>'));
assert.ok(store.includes("'world.profession-library.activate'"));
assert.ok(store.includes('world-store:profession-definition:activate'));
assert.ok(store.includes('PROFESSION_LIBRARY_ACTIVATION_APPROVER_NOT_PROTAGONIST'));
assert.ok(store.includes('PROFESSION_LIBRARY_ACTIVATION_APPROVER_NOT_ALIVE'));
assert.ok(store.includes('PROFESSION_LIBRARY_DEPENDENCY_REVISION_CONFLICT'));
assert.ok(store.includes('PROFESSION_LIBRARY_ACTIVATION_READBACK_MISMATCH'));
assert.ok(command.includes("'world.profession-library.activate'"));
assert.equal(commandRuntime.isGameCommandType('world.profession-library.activate'),true,'activation must be accepted by the runtime command allowlist');
assert.ok(panel.includes('主角审批激活'));
assert.ok(panel.includes('activateDefinition({'));
assert.ok(panel.includes('actorCharacterId: protagonistId'));
assert.ok(!panel.includes('setProfessionDefinitionLibrary'));
console.log('V516-01 explicit Profession Definition activation evidence, append-only history, protagonist approval and UI wiring — PASS');
