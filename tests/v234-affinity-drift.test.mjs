import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planPassiveAffinityDrift } from '../.test-build/domain/affinityDriftRules.js';

const initial = [
  { targetName: '男性甲', affinityValue: 10, state: '平淡' },
  { targetName: '男性乙', affinityValue: 20, state: '平淡' },
  { targetName: '男性丙', affinityValue: 35, state: '友善' },
  { targetName: '陌生男性', affinityValue: 5, state: '平淡' },
];
const candidates = [
  { femaleCharacterId: 'char_female0001', targetName: '男性甲', maleCharm: 90, femalePrefersStrength: true, affinities: initial },
  { femaleCharacterId: 'char_female0001', targetName: '男性乙', maleCharm: 50, femalePrefersStrength: true, affinities: initial },
  { femaleCharacterId: 'char_female0001', targetName: '男性丙', maleCharm: 90, femalePrefersStrength: true, affinities: initial },
  // There is no existing affinity link, so no relationship may be invented.
  { femaleCharacterId: 'char_female0001', targetName: '陌生男性', maleCharm: 100, femalePrefersStrength: true, affinities: initial.slice(0, 3) },
];

const result = planPassiveAffinityDrift(candidates, 10);
const rows = result.get('char_female0001');
assert.ok(rows, 'one female aggregate is emitted');
assert.equal(rows.find(row => row.targetName === '男性甲').affinityValue, 11,
  'the first male link is preserved when later male links are processed');
assert.equal(rows.find(row => row.targetName === '男性乙').affinityValue, 19,
  'the second male link receives its own drift');
assert.equal(rows.find(row => row.targetName === '男性丙').affinityValue, 36,
  'all existing relationship links share the same passive drift regardless of which interaction mode created them');
assert.notEqual(rows.find(row => row.targetName === '男性丙'), initial[2],
  'shared relationship values are updated in place through the returned immutable projection');
assert.equal(rows.find(row => row.targetName === '陌生男性').state, '普通',
  'unrelated values retain their number while state labels are normalized to the shared relationship scale');
assert.equal(rows.find(row => row.targetName === '陌生男性').affinityValue, 5,
  'passive drift leaves an existing unrelated baseline row unchanged when no pair candidate exists');
assert.equal(initial[0].affinityValue, 10, 'the input projection is not mutated');

const reversed = planPassiveAffinityDrift([...candidates].reverse(), 10).get('char_female0001');
assert.deepEqual(reversed, rows, 'pair iteration order cannot overwrite or change the aggregate result');

const clamped = planPassiveAffinityDrift([
  { femaleCharacterId: 'char_female0002', targetName: '高魅力', maleCharm: 100_000, femalePrefersStrength: false,
    affinities: [{ targetName: '高魅力', affinityValue: 99, state: '相熟' }] },
], 3650).get('char_female0002');
assert.equal(clamped[0].affinityValue, 100, 'the aggregate is clamped only after summing drift');
assert.equal(planPassiveAffinityDrift(candidates, 0).size, 0);
assert.equal(planPassiveAffinityDrift(candidates, Number.NaN).size, 0);
assert.equal(planPassiveAffinityDrift([
  { femaleCharacterId: 'char_female0003', targetName: '非法数值', maleCharm: Number.NaN, femalePrefersStrength: false,
    affinities: [{ targetName: '非法数值', affinityValue: 10, state: '平淡' }] },
], 30).size, 0, 'non-finite charm inputs are ignored');
const collapsedLegacy = planPassiveAffinityDrift([
  { femaleCharacterId: 'char_female0004', targetName: '双轨旧档目标', maleCharm: 70, femalePrefersStrength: false,
    affinities: [
      { targetName: '双轨旧档目标', affinityValue: 55, state: '亲密', track: 'erotic' },
      { targetName: '双轨旧档目标', affinityValue: 10, state: '平淡', track: 'normal' },
    ] },
], 20).get('char_female0004');
assert.equal(collapsedLegacy.length, 1, 'legacy mode-specific duplicate rows collapse to one relationship');
assert.equal(collapsedLegacy[0].affinityValue, 12, 'last-write legacy projection is retained then receives shared passive drift');
assert.equal('track' in collapsedLegacy[0], false, 'normalized relationship rows no longer persist mode track metadata');

const interaction = readFileSync(new URL('../services/interactionEngine.ts', import.meta.url), 'utf8');
assert.match(interaction, /planPassiveAffinityDrift\(candidates, daysPassed\)/,
  'the simulation service uses the aggregate domain policy');
assert.match(interaction, /isRelationshipBlockedByProtagonistExclusive\(female, male, protagonistId\)/,
  'protagonist-exclusive women are screened before passive social drift');
assert.match(interaction, /_internal_updateCharacter\(femaleCharacterId, \{ affinities: nextAffinities \}/,
  'commits by stable CharacterId once per female aggregate');
assert.match(interaction, /record === originalAffinities\[index\]/,
  'unchanged shared relation records retain their prior projection');
assert.doesNotMatch(interaction, /_internal_updateCharacter\(female\.name, \{ affinities: femaleAffinities \}/,
  'stale per-pair writes are removed');

console.log('V20.36 shared-affinity drift: multi-link accumulation, legacy duplicate collapse, stable-ID aggregate writes, order independence, policy screening, stranger isolation and bounds passed');
