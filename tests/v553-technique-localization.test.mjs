import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  getTechniqueEffectKindLabel,
  getTechniqueEffectModeLabel,
} = require('../.test-build/domain/techniqueLocalization.js');

const effectKinds = {
  amplification: '增幅效果',
  escape: '遁法效果',
  longevity: '延寿效果',
  dualCultivation: '双修效果',
  enlightenment: '悟性效果',
  aptitude: '资质效果',
  burst: '爆发效果',
};
for (const [id, label] of Object.entries(effectKinds)) {
  assert.equal(getTechniqueEffectKindLabel(id), label, `localized effect kind: ${id}`);
  assert.notEqual(label, id, `player-facing effect kind must not expose internal enum: ${id}`);
}
const effectModes = { state: '纯状态', active: '主动', passive: '被动' };
for (const [id, label] of Object.entries(effectModes)) {
  assert.equal(getTechniqueEffectModeLabel(id), label, `localized effect mode: ${id}`);
  assert.notEqual(label, id, `player-facing effect mode must not expose internal enum: ${id}`);
}
assert.equal(getTechniqueEffectKindLabel('unknown-kind'), '未识别效果类型');
assert.equal(getTechniqueEffectModeLabel('unknown-mode'), '未识别效果模式');

const panel = readFileSync('components/TechniqueLibraryPanel.tsx', 'utf8');
assert.ok(panel.includes("import { getTechniqueEffectKindLabel, getTechniqueEffectModeLabel } from '../domain/techniqueLocalization';"));
assert.ok(panel.includes('value={value}>{getTechniqueEffectModeLabel(value)}</option>'));
assert.ok(panel.includes('value={value}>{getTechniqueEffectKindLabel(value)}</option>'));
assert.ok(!panel.includes("value={value}>{value}</option>"), 'technique editor must not render raw internal values in these dropdowns');

console.log('PRE-01/V553 technique effect kind and mode localization; stable internal identifiers preserved — PASS');
