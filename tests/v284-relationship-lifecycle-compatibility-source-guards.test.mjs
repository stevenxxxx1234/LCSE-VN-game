import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const action = read('services/actionHandler.ts');
const renameStart = action.indexOf('export async function renameCharacter');
const renameEnd = action.indexOf('export async function renameItem', renameStart);
assert.ok(renameStart >= 0 && renameEnd > renameStart, 'rename function boundaries must remain discoverable');
const rename = action.slice(renameStart, renameEnd);
assert.match(rename, /renameRelationEdgeEndpoints\(relationState\.edges, oldName, newName\)/);
assert.doesNotMatch(rename, /synchronizeRelationEdgesFromCharacters\s*\(/);
assert.match(rename, /Rename is an endpoint re-key, not a relationship-source adjudication/);

const service = read('services/authoritativeRelationshipService.ts');
assert.match(service, /mergeRelationshipPresentationFields\(prior, detail, 'A_TO_B'\)/);
assert.match(service, /mergeRelationshipPresentationFields\(prior, detail, 'B_TO_A'\)/);
const presentation = read('domain/relationshipPresentation.ts');
assert.match(presentation, /selfIdentity: selfIdentity \?\? prior\?\.selfIdentity \?\? ''/);
assert.match(presentation, /otherIdentity: otherIdentity \?\? prior\?\.otherIdentity \?\? ''/);
assert.match(presentation, /detail\.fullDescription \?\? prior\?\.fullDescription \?\? ''/);

assert.match(presentation, /findMirroredRelationshipPresentationConflicts/);
assert.match(presentation, /group\.aIdentities\.size > 1 \|\| group\.bIdentities\.size > 1 \|\| group\.descriptions\.size > 1/);
assert.match(presentation, /if \(group\.conflicted\) continue/);

const ui = read('components/CharacterScreen.tsx');
assert.match(ui, /liveConflicts/);
assert.match(ui, /conflictAcknowledged/);
assert.match(ui, /首次点击保存只确认此差异/);

const readiness = read('domain/relationshipLifecycleAuthorityReadiness.ts');
assert.match(readiness, /改名前已存在的 Character\/Edge 不一致仍未裁决/);

const pkg = JSON.parse(read('package.json'));
assert.match(pkg.scripts['test:v284-relationship-lifecycle-compatibility'], /v284-relationship-lifecycle-compatibility\.test\.mjs/);
assert.match(pkg.scripts['test:v284-relationship-lifecycle-compatibility'], /v284-relationship-lifecycle-compatibility-source-guards/);
console.log('V20.61.10 relationship lifecycle source guards passed');
