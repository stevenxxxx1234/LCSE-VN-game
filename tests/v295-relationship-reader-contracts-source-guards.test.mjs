import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = file => fs.readFileSync(file, 'utf8');
const relationStore = read('stores/useRelationStore.ts');
const characterScreen = read('components/CharacterScreen.tsx');
const abilityService = read('services/abilityService.ts');
const policyService = read('services/characterPolicyService.ts');
const pairService = read('services/authoritativeRelationshipService.ts');

const between = (source, start, end) => {
  const a = source.indexOf(start); assert.notEqual(a, -1, `missing source anchor: ${start}`);
  const b = source.indexOf(end, a + start.length); assert.notEqual(b, -1, `missing source end anchor: ${end}`);
  return source.slice(a, b);
};

const directedReader = between(relationStore, 'export function getDirectedAffinity(', '\n}');
assert.match(directedReader, /getEdge\(from, to\)/);
assert.match(directedReader, /from === e\.a \? e\.aToB : e\.bToA/);
const setAffinity = between(relationStore, 'setAffinity: (from, to, value) =>', 'setAffinityProjection:');
assert.match(setAffinity, /met:\s*true/);
const setAffinityProjection = between(relationStore, 'setAffinityProjection: (from, to, value) =>', 'removeEdge:');
assert.match(setAffinityProjection, /Unlike setAffinity[\s\S]*preserves an existing met flag/);
assert.match(setAffinityProjection, /\.\.\.stripLegacyTrackMetadata\(prev\)/);
const affinityProjectionNext = between(setAffinityProjection, 'const next: RelationEdge = {', 'set(s => ({ edges: { ...s.edges, [id]: next } }));');
assert.doesNotMatch(affinityProjectionNext, /met\s*:/, 'projection updates must not overwrite an existing met flag');
assert.match(relationStore, /listFor: \(name\) => Object\.values\(get\(\)\.edges\)\.filter\(e => e\.met &&/);
assert.match(relationStore, /setTags: \(a, b, tags\) =>/);

// Empty relationship labels are modal-only drafts; the write path requires a non-empty saved label.
assert.match(characterScreen, /Empty labels stay in local modal state only; this draft never enters either character's persisted relationship rows/);
assert.match(characterScreen, /type: row\?\.type \|\| ''/);
assert.match(characterScreen, /if \(!shortName\) \{/);
assert.match(characterScreen, /await syncRelationshipPair\(/);
assert.match(pairService, /normalizeRelationshipTypeLabels\(relationTypes\)/);

// Ability learning deliberately reads edge tags OR the teacher->learner directed affinity, not a symmetric score.
assert.match(abilityService, /const relationship = relationStore\.getEdge\(teacher\.name, recipient\.name\)/);
assert.match(abilityService, /relationship\?\.tags\.some/);
assert.match(abilityService, /getDirectedAffinity\(teacher\.name, recipient\.name\)/);
assert.match(abilityService, /!spouseOrPartner && directedAffinity < 60/);

// Enabling protagonist-exclusive clears both Character projections and the corresponding edge inside the policy transaction.
assert.match(policyService, /for \(const male of current\.getAllCharacters\(\)\)/);
assert.match(policyService, /exclusive-clear-female-link/);
assert.match(policyService, /exclusive-clear-male-link/);
assert.match(policyService, /useRelationStore\.getState\(\)\.removeEdge\(female\.name, male\.name\)/);

console.log('V20.61.20 relationship reader source guards passed: directional mapping, met semantics, modal draft boundary, ability reader and exclusive cleanup.');
