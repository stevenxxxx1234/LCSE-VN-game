import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const target = path.join(root, 'domain/structureProfileCompleteness.ts');
const source = fs.readFileSync(target, 'utf8');

assert.match(source, /主体完整逻辑边界/);
assert.match(source, /内在规则构成/);
assert.match(source, /本身特质呈现/);
assert.match(source, /位格/);
assert.match(source, /事实\/事态关系/);
assert.match(source, /SATISFIED_WITHIN_PROFILE/);
assert.match(source, /UNKNOWN\/DEFERRED/);
assert.match(source, /SOURCE_DEFINED_NOT_RUNTIME_VERIFIED/);
assert.match(source, /planTransferItem/);
assert.match(source, /canQuickGiftBetween/);
assert.match(source, /state\.systemInventory/);

assert.doesNotMatch(source, /from\s+['"]\.\.\/stores\//);
assert.doesNotMatch(source, /useCharacterStore|useInventoryStore|useRelationStore/);
assert.doesNotMatch(source, /\.setState\s*\(/);
assert.doesNotMatch(source, /^\s*import\s/m, 'The static profile module must have no runtime imports.');
assert.doesNotMatch(source, /localStorage|indexedDB|crypto\.randomUUID/);

// No runtime production module may consume this draft/evidence layer.
const productionFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.test-build' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name) && !full.includes(`${path.sep}tests${path.sep}`)) productionFiles.push(full);
  }
}
walk(root);
const consumers = productionFiles.filter(file => file !== target && /structureProfileCompleteness/.test(fs.readFileSync(file, 'utf8')));
assert.deepEqual(consumers, [], `Read-only task profile catalog must not be consumed by production modules: ${consumers.join(', ')}`);

const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.match(packageJson.scripts['test:v273-structure-profile-completeness'], /v273-structure-profile-completeness\.test\.mjs/);

console.log('V20.60.0 source guards passed: read-only profile metadata only, no Store/command/ID minting, no production consumers, and exact five-dimension terminology.');
