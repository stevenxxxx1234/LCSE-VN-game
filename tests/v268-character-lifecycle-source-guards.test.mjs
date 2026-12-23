import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const service = read('services/structureContractSnapshotService.ts');
const snapshot = read('domain/structureContractSnapshot.ts');
const view = read('domain/structureContractView.ts');
const contracts = read('domain/identityContracts.ts');
const ecs = read('services/ecsManager.ts');
const characterStore = read('stores/useCharacterStore.ts');
const lifecycle = read('services/characterLifecycle.ts');
const inheritance = read('services/inheritanceService.ts');
const actionHandler = read('services/actionHandler.ts');
const worldRules = read('domain/worldGraphRules.ts');

assert.match(service, /ecsManager\.getAllEntitiesWithComponent\('character'\)/);
assert.match(service, /runtimeEntityId:\s*entity\.id/);
assert.match(service, /sourcePath:\s*`ecsManager\.getAllEntitiesWithComponent/);
assert.match(service, /useWorldStore\.countries\[\$\{countryIndex\}\]/);
assert.match(service, /factions:\s*\(city\.factions\s*\|\|\s*\[\]\)\.map/);
assert.doesNotMatch(service, /executeAuthoritativeMutation|dispatchGameAction|setState\s*\(/,
  'provenance adapter must remain read-only');
assert.match(snapshot, /runtimeEntityId, sourcePath, lifeStatus, deceasedAtHours/);
assert.match(view, /ECS Entity\.id ↔ Character\.characterId/);
assert.match(view, /lifecycleObservation/);
assert.match(view, /Character\.entityVersion/);
assert.match(view, /不是 schemaVersion/);
assert.match(view, /不构成跨时间身份连续性证明/);
assert.match(contracts, /CHARACTER_RUNTIME_ID_MISMATCH/);
assert.match(contracts, /CHARACTER_LIFECYCLE_STATE_INVALID/);
assert.match(contracts, /CHARACTER_ENTITY_VERSION_INVALID/);

// The candidate must not rewrite any protected gameplay/lifecycle implementation.
assert.match(ecs, /createLegacyCharacterId\(legacyKey, sourceCharacter\.name\)/);
assert.match(ecs, /this\.entities = nextEntities/);
assert.match(characterStore, /A previously deceased character remains deceased forever/);
assert.match(characterStore, /createCharacterId\(\)/);
assert.match(lifecycle, /purgeCharacterCompletely/);
assert.match(inheritance, /planInheritanceDistribution/);
assert.match(actionHandler, /createInheritanceEstate/);
assert.match(actionHandler, /_internal_clearAllCharacters\(\)/);
assert.match(worldRules, /normalizeWorldGraphIds/);
console.log('V20.58.6 source guards passed: read-only ECS/world provenance, no gameplay lifecycle rewrite.');
