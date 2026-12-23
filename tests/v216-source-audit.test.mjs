import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const read = async path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [action, relation, legacyRelation, world, game, character, lifecycle, turn, storage, indexedDbCore, relationStore, interactionEngine, journal, recovery, app, baseline] = await Promise.all([
  read('services/actionHandler.ts'), read('services/authoritativeRelationshipService.ts'), read('services/relationshipSync.ts'), read('stores/useWorldStore.ts'),
  read('stores/useGameStore.ts'), read('stores/useCharacterStore.ts'), read('services/characterLifecycle.ts'),
  read('services/turnTransaction.ts'), read('services/persistentStorage.ts'), read('services/indexedDbCore.ts'), read('stores/useRelationStore.ts'),
  read('services/interactionEngine.ts'), read('services/domainEventJournal.ts'), read('domain/domainEventRecovery.ts'), read('App.tsx'), read('UPGRADE_BASELINE_V20.34.0.json').then(JSON.parse),
]);
assert.match(action, /export async function advanceTimeAndWorld\(hoursToAdvance: number, options: \{ commandId\?: string \} = \{\}\): Promise<void>[\s\S]*?executeAuthoritativeMutation\(/,
  'World clock must use the authoritative transaction boundary');
assert.equal((action.match(/\.\_advanceTime\(/g) || []).length, 1,
  'World clock may only be mutated by the transactional time-advance core');
assert.match(action, /applyPassiveAffinityDrift[\s\S]{0,240}synchronizeChangedAffinityEdgesFromCharacters\(beforePassiveDrift\)/,
  'Passive affinity drift must project only changed directed values and preserve existing Edge metadata');
assert.match(action, /async function projectCommittedNarrativeRelationships[\s\S]*?updateAffinitiesFromStory\([\s\S]*?synchronizeChangedAffinityEdgesFromCharacters\(beforeAffinityProjection\)/,
  'Story interaction affinity changes must project only changed directions in an isolated post-commit projection');
assert.match(relation, /export async function syncRelationshipPair[\s\S]*?executeAuthoritativeMutation\(/,
  'Relationship pairs must use the authoritative command coordinator');
assert.match(relation, /export async function markCharactersAsMet[\s\S]*?executeAuthoritativeMutation\(/,
  'First-meeting edges must be command audited');
assert.match(relation, /export async function synchronizeRelationEdgesFromCharacters[\s\S]*?executeAuthoritativeMutation\(/,
  'New-world Character relationship bootstrap must be transactional');
assert.match(relation, /export async function synchronizeChangedAffinityEdgesFromCharacters[\s\S]*?executeAuthoritativeMutation\(/,
  'Runtime affinity deltas must be transactionally projected without rewriting tags or met state');
assert.match(world, /async function commitWorldCommand[\s\S]*?executeAuthoritativeMutation\(/,
  'World/faction mutators must share the same command boundary');
for (const method of ['_internal_addWorldEvents', 'addRumorEvent', 'removeWorldEvent', 'confirmWorldEvent', 'addManualWorldEvent', 'confirmAllRumors', '_internal_setCultivationSystemMap', '_internal_setCountries', 'reset']) {
  assert.ok(world.includes(`${method}: async`), `${method} must await its authoritative command commit`);
}
assert.match(character, /旧版角色存档迁移失败；保留原始存档并停止自动覆盖/,
  'Malformed legacy character data must not be treated as an empty save');
assert.match(game, /setItem: async \(name, value\) => \{[\s\S]*?await idbStorage\.setItem\(name, JSON\.stringify\(payload\)\);[\s\S]*?throw e;/,
  'Game persistence adapter must propagate write failures');
assert.match(storage, /IndexedDB 读取失败/,
  'IndexedDB read failures must fail closed rather than hydrate stale mirror values');
assert.match(indexedDbCore, /VN_SIMULATOR_TOMBSTONE_PREFIX = '__vn_deleted__:'/,
  'Shared IndexedDB core must retain the tombstone namespace');
assert.match(indexedDbCore, /persistentTombstoneKey[\s\S]*?VN_SIMULATOR_TOMBSTONE_PREFIX/,
  'Shared IndexedDB core must derive tombstone keys from the stable namespace');
assert.match(storage, /store\.put\(true, tombstoneKey\(key\)\)/,
  'Intentional IndexedDB deletion must tombstone the key before any legacy localStorage fallback can resurrect it');
assert.match(storage, /fromIdb\.tombstoned \|\| fromIdb\.value !== null/,
  'A tombstoned key must bypass localStorage fallback');
assert.match(journal, /parseAuthoritativeEventJournal\(raw\)[\s\S]*?throw error;/,
  'Corrupt authoritative event journals must not silently hydrate as empty');
assert.match(recovery, /领域事件日志损坏，已拒绝以空日志启动/,
  'Only an absent journal key may be interpreted as empty');
assert.match(app, /startupRecoveryBlocked[\s\S]*?锁定游戏写入/,
  'Startup recovery failure must block world creation and further writes');
assert.match(turn, /relations: \{ edges: relations\.edges \}/,
  'Transaction snapshot must include canonical relationship edges');
assert.match(turn, /countries: world\.countries/,
  'Transaction snapshot must include faction/world state');
assert.match(turn, /gameTimeInHours: game\.gameTimeInHours/,
  'Transaction snapshot must include world clock');
assert.match(turn, /await flushPendingStorageWrites\(\)/,
  'Transaction commit and recovery must cross the persistence barrier');
assert.ok(relationStore.includes('edges: Record<string, RelationEdge>'), 'Story and erotic modes must keep one shared relation-edge store');
assert.ok(legacyRelation.includes('syncProtagonistRelations'), 'Protected legacy shared relationship adapter must remain intact');
const v20_36ApprovedExceptions = {
  'services/relationshipSync.ts': {
    sha256: 'f99ad5fe19975b4579eb24c634810530fda2f517d3512c48a2ee1d9bd3ecdda2',
    reason: 'Remove the legacy mode track from the relationship compatibility adapter while preserving one shared directed affinity value.',
  },
  'services/interactionEngine.ts': {
    sha256: '2a21b16961bb13711b131c013d444ab1befb720dbd32d6b863eb6d908906e091',
    reason: 'Apply mode-specific affinity deltas to the same relationship value and restrict erotic scaling to the protagonist-female NPC pair; passive drift updates the shared value.',
  },
  'stores/useRelationStore.ts': {
    sha256: 'aee4de56122ff32fa1bab4e9c272ebb9567312c99976b674b18c31ecbff4c06a',
    reason: 'Remove legacy directional track metadata from the single shared RelationEdge store and migrate old persisted edges.',
  },
  'services/dualModeValidator.ts': {
    sha256: '29a41f938a99acc2c18625ada25275bb52947b5a110be121b66940523f794806',
    reason: 'Scope female metaphor/body-description vocabulary to female context while retaining global animal, non-human, occult, corpse and gore prohibitions.',
  },
  'types.ts': {
    sha256: '8eb11cd95ce94947adbbbd5f40cefa0f83ab54c9ce405f9c876632c02475a307',
    reason: 'V20.61.9 adds backward-compatible optional direction labels and full-description metadata to Character relationship rows, plus typed durable relationship candidates; existing affinity and mode contracts remain unchanged.',
  },
  'stores/useEroticStatusStore.ts': {
    sha256: '2b04c48a56cd79f36a4cda890cb112a963315170974cb726367a8020dcf43cb1',
    reason: 'Retain the V20.35 final Store-level female content validator and legacy-card scrub unchanged.',
  },
};
const v20_37ApprovedExceptions = {
  'stores/useRelationStore.ts': {
    sha256: '1115ee8f563929d26a3e3df94186bbd8120ea3ac5ef3bbd7e49ace94ff9ba192',
    reason: 'Centralize relation-type initial bonuses to kinship +10, romantic/sexual +10, marriage +20, and ordinary social ties +0; preserve one shared RelationEdge.',
  },
};
const v20_61_13ApprovedExceptions = {
  'stores/useRelationStore.ts': {
    sha256: '08111dd698e8393d751cffbf5d8834394c662e37aaa8123670a417312fb4355c',
    reason: 'Add a directed affinity projection-only writer that preserves an existing edge met flag and its tags/sources while retaining the historical explicit setAffinity behavior.',
  },
};
const v20_72_6ApprovedExceptions = {
  'services/interactionEngine.ts': {
    sha256: 'd637f05d2fc00fe104111ab3a256b0fb1e9319116dac0bc2f5c8209ece8fbf02',
    reason: 'Pin the accumulated V20.72.5 narrative interaction engine that retains shared directed affinity and existing mode-specific interaction scaling.',
  },
  'stores/useEroticStatusStore.ts': {
    sha256: 'e63beb7c9261fa051c39af33abd9b0b30bed228d4be698ae10301f24384ef93b',
    reason: 'Pin the exact V20.72.5 status-store implementation; no changes to its lifecycle or content validation were made in V20.72.6.',
  },
  'types.ts': {
    sha256: '98efd7a82b6814f263fc015125ac02fe5e062385add9ccf05f88e3a327e3f6fd',
    reason: 'Pin the V20.72.7 follow-up Character typing that accepts the signed-offset migration markers v2 and v4; this is an already-reviewed predecessor change and remains byte-identical in the V20.72.8 baseline.',
  },
};
const v20_45ApprovedExceptions = {
  'components/EroticPactPanel.tsx': {
    sha256: '45ad31e1d92e64b716360d65c98d65de700f8d8cc5dc484b5fc86a62de4bf543',
    reason: 'Start uploaded video directly from the relation-confirm UI and guard repeated clicks; AI relationship failure cannot control the local playback session.',
  },
  'components/EroticInteractionPanel.tsx': {
    sha256: '1465195bbdc02a1724d482e2946bd1073f07046aecda7e4d8e7620a7d1c0904f',
    reason: 'Keep the legacy erotic interaction panel using the same local UI-owned player rather than tying playback to AI dispatch.',
  },
};
for (const [file, expected] of Object.entries(baseline.protected_file_hashes)) {
  const bytes = await readFile(new URL(`../${file}`, import.meta.url));
  const actual = createHash('sha256').update(bytes).digest('hex');
  const approvedException = baseline.approved_file_exceptions?.[file];
  const currentReleaseException = v20_72_6ApprovedExceptions[file] || v20_61_13ApprovedExceptions[file] || v20_45ApprovedExceptions[file] || v20_37ApprovedExceptions[file] || v20_36ApprovedExceptions[file];
  if (currentReleaseException) {
    assert.equal(actual, currentReleaseException.sha256, `Approved release exception changed unexpectedly: ${file}`);
    assert.ok(currentReleaseException.reason.length > 20, `Approved exception requires a written rationale: ${file}`);
  } else if (approvedException) {
    assert.equal(actual, approvedException.sha256_v20_34_0, `Approved V20.34 exception changed unexpectedly: ${file}`);
    assert.ok(approvedException.reason?.length > 20, `Approved exception requires a written rationale: ${file}`);
  } else {
    assert.equal(actual, expected.sha256_v20_33_0, `Protected file changed: ${file}`);
  }
}
assert.deepEqual(Object.keys(v20_36ApprovedExceptions), ['services/relationshipSync.ts', 'services/interactionEngine.ts', 'stores/useRelationStore.ts', 'services/dualModeValidator.ts', 'types.ts', 'stores/useEroticStatusStore.ts'],
  'Only the six reviewed relationship/policy files may differ from the historical protected-file baseline in V20.36.0');
assert.deepEqual(Object.keys(v20_37ApprovedExceptions), ['stores/useRelationStore.ts'],
  'V20.37.0 may change only the reviewed relationship bonus classifier in the protected relation store');
assert.deepEqual(Object.keys(v20_45ApprovedExceptions), ['components/EroticPactPanel.tsx', 'components/EroticInteractionPanel.tsx'],
  'V20.45.0 may change only the reviewed relationship confirmation UI for the video/AI decoupling repair');
assert.deepEqual(Object.keys(v20_61_13ApprovedExceptions), ['stores/useRelationStore.ts'],
  'V20.61.13 may change only the reviewed projection-only affinity writer in the shared RelationEdge store');
assert.match(lifecycle, /commandType: 'character\.purge'[\s\S]*?await scrubReferencesTo\(characterName\)/,
  'Character purge must be aggregate-commanded and clean both relation directions');
// Legacy interaction entry points remain intact; V20.36 shared-relationship and scoped-policy exceptions are separately hash-pinned.
assert.ok(interactionEngine.includes('applyPassiveAffinityDrift') && interactionEngine.includes('updateAffinitiesFromStory'));
console.log('V20.16 authoritative write-path and recovery source audit passed');
