import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const gateModule = require('../.test-build/domain/saveOperationGate.js');
const gate = gateModule.createSaveOperationGate();

let release;
const first = gate.runExclusive('导入存档', () => new Promise(resolve => { release = resolve; }));
assert.equal(gate.isBusy(), true);
assert.equal(gate.currentOperation(), '导入存档');
await assert.rejects(
  gate.runExclusive('恢复备份', async () => 'should-not-run'),
  /尚未完成，不能并发执行/,
  'a second save workflow must be rejected before it can mutate storage',
);
release('imported');
assert.equal(await first, 'imported');
assert.equal(gate.isBusy(), false);
assert.equal(gate.currentOperation(), null);
assert.equal(await gate.runExclusive('导出存档', async () => 'exported'), 'exported');
assert.equal(gate.isBusy(), false, 'gate must release after success');
await assert.rejects(gate.runExclusive('失败操作', async () => { throw new Error('expected'); }), /expected/);
assert.equal(gate.isBusy(), false, 'gate must release after failure');

const manager = fs.readFileSync(path.join(import.meta.dirname, '../services/saveManager.ts'), 'utf8');
assert.match(manager, /runExclusive\('导出存档', exportFullSave\)/);
assert.match(manager, /runExclusive\('导入存档', \(\) => importFullSave\(file\)\)/);
assert.match(manager, /runExclusive\('恢复导入前备份', restoreLatestPreImportBackup\)/);

const settings = fs.readFileSync(path.join(import.meta.dirname, '../components/SettingsModal.tsx'), 'utf8');
assert.match(settings, /from '\.\.\/services\/saveManager'/);
assert.match(settings, /saveManager\.exportSave\(\)/);
assert.match(settings, /saveManager\.importSave\(f\)/);
assert.match(settings, /saveManager\.restoreLatestPreImportBackup\(\)/);
assert.doesNotMatch(settings, /from '\.\.\/services\/persistentStorage'/);
console.log('V20.57.1 save manager exclusive-operation tests passed');
