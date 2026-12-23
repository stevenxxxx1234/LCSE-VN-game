import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const action = read('services/actionHandler.ts');
const service = read('services/authoritativeRelationshipService.ts');
const projection = read('domain/relationshipProjection.ts');
const relationStore = read('stores/useRelationStore.ts');

// The full Character->Edge reconciliation is now bootstrap-only after world reset.
const fullSyncCallsites = [...action.matchAll(/synchronizeRelationEdgesFromCharacters\(\)/g)].map(match => match.index);
assert.equal(fullSyncCallsites.length, 1, 'only world.initialize may perform full Character->Edge bootstrap');
const initialize = action.slice(action.indexOf("commandType: 'world.initialize'"), action.indexOf("commandType: 'world.initialize'") + 16000);
assert.match(initialize, /useRelationStore\.getState\(\)\.reset\(\)[\s\S]*?synchronizeRelationEdgesFromCharacters\(\)/,
  'initialization must reset RelationStore before rebuilding the initial graph');

// Story/Interaction, passive drift and Cruise synchronize only changed affinity directions.
assert.match(action, /applyPassiveAffinityDrift\([\s\S]*?synchronizeChangedAffinityEdgesFromCharacters\(beforePassiveDrift\)/);
assert.match(action, /projectCommittedNarrativeRelationships[\s\S]*?updateAffinitiesFromStory\([\s\S]*?synchronizeChangedAffinityEdgesFromCharacters\(beforeAffinityProjection\)/);
assert.match(action, /combinedSegmentForAffinityUpdate[\s\S]*?synchronizeChangedAffinityEdgesFromCharacters\(beforeCruiseAffinityProjection\)/);

// Delta writes run through the existing authoritative command boundary and fail closed on stale snapshots.
assert.match(service, /export async function synchronizeChangedAffinityEdgesFromCharacters[\s\S]*?executeAuthoritativeMutation\(/);
assert.match(service, /relationship:project-changed-affinity-directions/);
assert.match(service, /buildChangedAffinityPairProjections\(previousCharacters, liveCharacters\)/);
assert.match(service, /拒绝写入过期关系投影/);
assert.match(service, /if \(existingEdge\)[\s\S]*?setAffinityProjection[\s\S]*?continue/);
assert.match(service, /if \(!changes\.length\) return 0/);
assert.match(service, /buildChangedAffinityPairProjections\(previousCharacters, liveCharacters\)/);
assert.match(service, /JSON\.stringify\(\[pair\.a, pair\.b\]\)/);
assert.match(service, /tags: bootstrap\?\.tags \|\| \[\], met: true/);

// A delta helper compares stable Character identity and never emits affinity removals or tag mutations.
assert.match(projection, /export function buildChangedAffinityPairProjections/);
assert.match(projection, /projectionCharacterIdentity/);
assert.match(projection, /endpointIdentityChanged/);
assert.match(projection, /endpointNameAmbiguous/);
assert.match(projection, /JSON\.stringify\(\[a, b\]\)/);
assert.match(service, /if \(change\.endpointNameAmbiguous\)[\s\S]*?已拒绝好感投影/);
assert.match(service, /if \(change\.endpointIdentityChanged\)[\s\S]*?已拒绝将旧边关联到新人物/);
assert.doesNotMatch(projection.slice(projection.indexOf('export function buildChangedAffinityPairProjections'), projection.indexOf('export function pruneOrphanedRelationEdgeIds')), /relationships\s*:/,
  'affinity delta computation must not turn relationship labels or presentation metadata into numeric changes');

// Projection-only value writes retain an existing met flag; explicit setAffinity keeps its historical met=true semantics.
assert.match(relationStore, /setAffinityProjection: \(from: string, to: string, value: number\) => void/);
const projectionSetter = relationStore.slice(relationStore.indexOf('setAffinityProjection: (from, to, value) =>'), relationStore.indexOf('removeEdge: (a, b)'));
assert.match(projectionSetter, /\.\.\.stripLegacyTrackMetadata\(prev\)/);
const projectedNext = projectionSetter.slice(projectionSetter.indexOf('const next: RelationEdge'), projectionSetter.indexOf('set(s =>'));
assert.doesNotMatch(projectedNext, /met\s*:/, 'updates to an existing edge must not overwrite its met flag');
assert.match(projectionSetter, /sources: \[\s*'affinity-projection'\s*\]/, 'a missing edge may be bootstrapped as a fresh projection');
const explicitSetter = relationStore.slice(relationStore.indexOf('setAffinity: (from, to, value) =>'), relationStore.indexOf('setAffinityProjection: (from, to, value) =>'));
assert.match(explicitSetter, /met: true/);

console.log('V20.61.13 runtime affinity projection source guards passed: bootstrap-only full reconcile, scoped Story/Interaction/Cruise/drift updates, transactional readback guard and met/tag preservation.');
