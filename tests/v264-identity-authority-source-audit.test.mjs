import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const characterIdentity = read('domain/characterIdentity.ts');
assert.match(characterIdentity, /char_\[A-Za-z0-9_\-\]\{8,80\}/, 'CharacterId format is frozen');
assert.match(characterIdentity, /createLegacyCharacterId\(legacyEntityKey: string, characterName: string\)/, 'legacy CharacterId input contract is retained');
assert.match(characterIdentity, /legacyEntityKey\}\\u0000\$\{characterName\}/, 'legacy CharacterId remains deterministic over entity key + name');

const characterStore = read('stores/useCharacterStore.ts');
assert.match(characterStore, /ecsManager\.addEntity\(\{ id: targetId, components: \{ character: committed \} \}\)/, 'Character aggregate writes through ECS component');
assert.match(characterStore, /delete \(safeUpdates as any\)\.characterId/, 'ordinary updates cannot replace CharacterId');
assert.match(characterStore, /delete \(safeUpdates as any\)\.name/, 'ordinary updates cannot bypass dedicated rename');
assert.match(characterStore, /commandType: 'character\.rename'/, 'rename remains a dedicated command');

const itemOwnership = read('domain/itemOwnership.ts');
assert.match(itemOwnership, /validateUniqueItemOwnership\(/, 'item ownership validator remains present');
for (const marker of ['主角背包', '系统物品池', '个人背包', '装备槽']) {
  assert.ok(itemOwnership.includes(marker), `item ownership coverage retains ${marker}`);
}
assert.match(itemOwnership, /previousJson !== currentJson/, 'conflicting same-ID item records fail closed');

const factionRules = read('domain/factionIdentityRules.ts');
assert.match(factionRules, /ownerCharacterId/, 'Faction owner identity remains explicit');
assert.match(factionRules, /controllerCharacterId/, 'Faction controller identity remains explicit');
assert.match(factionRules, /roleKind === 'owner'/, 'owner role remains distinct');
assert.match(factionRules, /roleKind === 'controller'/, 'controller role remains distinct');

const worldRules = read('domain/worldGraphRules.ts');
assert.match(worldRules, /legacy-\$\{kind\}-\$\{hash32\(path\)\}/, 'legacy world IDs remain deterministic path projections');
assert.match(worldRules, /countryIds|cityIds|factionIds/, 'world graph keeps per-kind identity collision sets');
assert.match(worldRules, /throw new Error\(`发现重复的\$\{kind\} ID/, 'duplicate world IDs fail closed');

const worldStore = read('stores/useWorldStore.ts');
assert.match(worldStore, /normalizeWorldGraphIds\(safeCountries\)/, 'world IDs normalize before Store commit');
assert.match(worldStore, /world\.countries\.set/, 'world graph uses the existing authoritative command');

const relationshipStore = read('stores/useRelationStore.ts');
assert.match(relationshipStore, /return \[a, b\]\.sort\(\)\.join\('::'\)/, 'persisted relationship key remains sorted name pair');
assert.match(relationshipStore, /from === next\.a\) next\.aToB = v/, 'directed affinity remains attached to from endpoint');
assert.match(relationshipStore, /from === next\.a\) next\.aToB = v;\s*else next\.bToA = v/, 'reverse direction maps to bToA');

const relationshipProjection = read('domain/relationshipProjection.ts');
assert.match(relationshipProjection, /const \[a, b\] = \[left, right\]\.sort/, 'projection retains canonical sorted pair');
assert.match(relationshipProjection, /pair\.aToB =/, 'projection retains a-to-b affinity');
assert.match(relationshipProjection, /pair\.bToA =/, 'projection retains b-to-a affinity');
assert.match(relationshipProjection, /directionUnchanged \? edge\.aToB : edge\.bToA/, 'rename preserves direction when endpoint order changes');

const identityContracts = read('domain/identityContracts.ts');
assert.match(identityContracts, /status: 'VALID' \| 'INCOMPLETE' \| 'CONFLICT'/, 'inspector distinguishes incomplete evidence from conflict');
assert.match(identityContracts, /SNAPSHOT_DOMAIN_NOT_PROVIDED/, 'missing domains remain explicit');
assert.match(identityContracts, /LOCATION_REFERENCE_AMBIGUOUS/, 'ambiguous name-pair location remains explicit');

console.log('V20.58.1 identity authority source audit passed (read-only; no runtime or persisted schema changes).');
