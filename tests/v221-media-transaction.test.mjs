import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

const recovery = await import('../.test-build/domain/characterMediaRecovery.js');
const decide = recovery.decideCharacterMediaRecovery;
const decideOwnership = recovery.decideCharacterMediaOwnership;
const validateEntry = recovery.isValidCharacterMediaJournalEntry;
const original = { characterId: 'char-1', name: 'Lin', entityVersion: 7 };
const renamed = { characterId: 'char-1', name: 'Lin New' };
const reusedName = { characterId: 'char-2', name: 'Lin' };

assert.equal(decide({ kind: 'rename', characterId: 'char-1', characterName: 'Lin', newName: 'Lin New' }, [renamed]), 'commit');
assert.equal(decide({ kind: 'rename', characterId: 'char-1', characterName: 'Lin', newName: 'Lin New' }, [original]), 'rollback');
assert.equal(decide({ kind: 'rename', characterId: 'char-1', characterName: 'Lin', newName: 'Lin New' }, []), 'discard');
assert.equal(decide({ kind: 'rename', characterId: 'char-1', characterName: 'Lin', newName: 'Lin New' }, [reusedName]), 'discard');
assert.equal(decide({ kind: 'delete', characterId: 'char-1', characterName: 'Lin' }, []), 'commit');
assert.equal(decide({ kind: 'delete', characterId: 'char-1', characterName: 'Lin' }, [original]), 'rollback');
assert.equal(decide({ kind: 'delete', characterId: 'char-1', characterName: 'Lin' }, [renamed]), 'preserve');
assert.equal(decide({ kind: 'replace', characterId: 'char-1', characterName: 'Lin', entityVersionBefore: 6, entityVersionAfter: 7 }, [original]), 'commit');
assert.equal(decide({ kind: 'replace', characterId: 'char-1', characterName: 'Lin', entityVersionBefore: 6, entityVersionAfter: 7 }, [{ ...original, entityVersion: 6 }]), 'rollback');
assert.equal(decide({ kind: 'replace', characterId: 'char-1', characterName: 'Lin', entityVersionBefore: 6, entityVersionAfter: 7 }, [{ ...original, entityVersion: 9 }]), 'commit');
assert.equal(decide({ kind: 'replace', characterId: 'char-1', characterName: 'Lin', entityVersionBefore: 6, entityVersionAfter: 7 }, [{ ...original, entityVersion: 8 }]), 'commit');
assert.equal(decide({ kind: 'replace', characterId: 'char-1', characterName: 'Lin' }, [original]), 'preserve');
assert.equal(decide({ kind: 'replace', characterId: 'char-1', characterName: 'Lin', entityVersionBefore: 6, entityVersionAfter: 7 }, []), 'discard');
assert.equal(decide({ kind: 'replace', characterId: 'char-1', characterName: 'Lin', entityVersionBefore: 6, entityVersionAfter: 7 }, [reusedName]), 'discard');

assert.equal(decideOwnership({ characterId: 'char-1', displayName: 'Lin' }, [original]), 'keep');
assert.equal(decideOwnership({ characterId: 'char-1', displayName: 'Lin' }, [renamed]), 'remove');
assert.equal(decideOwnership({ characterId: 'char-1', displayName: 'Lin' }, [reusedName]), 'remove');
assert.equal(decideOwnership({ displayName: 'Lin' }, [reusedName]), 'remove');

const validReplaceJournal = { id: 'op-1', kind: 'replace', characterId: 'char-1', characterName: 'Lin', imageTypes: ['portrait'], beforeImages: {}, entityVersionBefore: 6, entityVersionAfter: 7, createdAt: 10 };
assert.equal(validateEntry(validReplaceJournal), true);
assert.equal(validateEntry({ ...validReplaceJournal, entityVersionAfter: 9 }), false);
assert.equal(validateEntry({ ...validReplaceJournal, imageTypes: ['portrait', 'portrait'] }), false);
assert.equal(validateEntry({ ...validReplaceJournal, characterId: '' }), false);

const db = read('services/dbService.ts');
assert.match(db, /DB_VERSION\s*=\s*6/);
assert.match(db, /PORTRAIT_ASSET_STORE_NAME/);
assert.match(db, /createObjectStore\(PORTRAIT_ASSET_STORE_NAME[\s\S]*?autoIncrement:\s*true/);
assert.match(db, /CHARACTER_IMAGE_JOURNAL_STORE_NAME/);
assert.match(db, /opened\.onversionchange\s*=/);
assert.match(db, /数据库升级被其他游戏窗口阻止/);
assert.match(db, /}, 8000\)/);
assert.match(db, /transaction\.oncomplete\s*=\s*\(\)\s*=>/);
assert.match(db, /transaction\.onabort\s*=\s*\(\)\s*=>/);

for (const file of ['services/imageService.ts', 'services/audioService.ts', 'services/videoService.ts']) {
  const source = read(file);
  assert.match(source, /runMediaTransaction/);
  assert.match(source, /delete(?:Images|Audios|Videos)/);
}
const imageMedia = read('services/characterImageService.ts');
for (const api of ['stageCharacterImageRename', 'stageCharacterImageDeletion', 'stageCharacterImageReplacement', 'commitCharacterImageOperation', 'rollbackCharacterImageOperation', 'recoverCharacterImageOperations']) {
  assert.ok(imageMedia.includes(api), `${api} missing from character media service`);
}
assert.match(imageMedia, /decideCharacterMediaRecovery\(operation, characters\)/);
assert.match(imageMedia, /decideCharacterMediaOwnership\(\{ characterId: record\.characterId, displayName \}, characters\)/);
assert.match(imageMedia, /Never fall back to display-name equality/);
assert.match(imageMedia, /entityVersionBefore: expectedEntityVersion/);
assert.match(imageMedia, /entityVersionAfter: expectedEntityVersion \+ 1/);
assert.match(imageMedia, /if \(!characterId \|\| record\?\.characterId !== characterId\) return complete\(null\)/);
assert.match(imageMedia, /migrated: 0/);
const settlement = imageMedia.slice(imageMedia.indexOf('async function settleCharacterImageOperation'), imageMedia.indexOf('export const commitCharacterImageOperation'));
assert.match(settlement, /current\?\.characterId === characterId/);
assert.match(settlement, /current && current\.characterId !== characterId[\s\S]*?恢复日志已保留/);
assert.match(settlement, /Commit\/discard never writes to the name key, which may already belong to a new identity/);
assert.match(imageMedia, /renameCharacterImages = async \(oldName: string, newName: string, characterId: string\)/);
assert.match(imageMedia, /satisfies StoredCharacterImage/);
assert.match(imageMedia, /existing && existing\.characterId !== ownerId[\s\S]*?拒绝覆盖/);
assert.match(imageMedia, /rawBefore && rawBefore\.characterId !== id[\s\S]*?拒绝替换/);
assert.match(imageMedia, /current && current\.characterId !== characterId[\s\S]*?恢复日志已保留/);

const lifecycle = read('services/characterLifecycle.ts');
assert.match(lifecycle, /stageCharacterImageDeletion\(target\.characterId/);
assert.match(lifecycle, /rollbackCharacterImageOperation\(stagedMediaOperationId\)/);
assert.match(lifecycle, /commitCharacterImageOperation\(stagedMediaOperationId\)/);
assert.match(lifecycle, /reconcileCharacterImageOwnership/);
assert.match(lifecycle, /mediaRollbackError[\s\S]*?_setLoading\(true, '角色图片恢复未完成/);
const actionHandler = read('services/actionHandler.ts');
assert.match(actionHandler, /stageCharacterImageRename\(/);
assert.match(actionHandler, /stageCharacterImageReplacement\([\s\S]*?character\.entityVersion \|\| 0/);
assert.match(actionHandler, /beginTurnTransaction\('story'\)/);
assert.match(actionHandler, /rollbackCharacterImageOperation\(stagedMediaOperationId\)/);
assert.match(actionHandler, /reconcileCharacterImageOwnership/);
const app = read('App.tsx');
assert.match(app, /recoverCharacterImageOperations\(useCharacterStore\.getState\(\)\.getAllCharacters\(\)\)/);
assert.match(app, /if \(mediaRecovery\.pending > 0\)[\s\S]*?throw new Error/);
assert.doesNotMatch(app, /character-media recovery could not finish; journal retained/);
const interaction = read('stores/useInteractionStore.ts');
assert.match(interaction, /videoService\.deleteVideos\(ids\)/);
assert.match(interaction, /imageService\.deleteImages\(ids\)/);
assert.match(interaction, /audioService\.deleteAudios\(ids\)/);
const characterStore = read('stores/useCharacterStore.ts');
assert.match(characterStore, /revokeManagedObjectURL\(current\.portraitUrl\)/);
assert.match(characterStore, /fullBodyPortraitUrl: nextFullBodyUrl/);
assert.match(characterStore, /_cleanupUnusedManagedObjectURLs: \(\) =>/);
assert.match(actionHandler, /mediaRollbackFailed[\s\S]*?leave the turn[\s\S]*?恢复日志与回合快照已保留/);
assert.match(actionHandler, /mediaRollbackError[\s\S]*?_setLoading\(true, '角色图片恢复未完成/);
assert.match(actionHandler, /_cleanupUnusedManagedObjectURLs\(\)/);


// Verify that IndexedDB request success is not treated as a committed write:
// the helper resolves only on transaction.oncomplete and rejects on a later abort.
const mediaDb = await import('../.test-build/services/dbService.js');
let lastTransaction = null;
globalThis.indexedDB = {
  open() {
    const request = {};
    queueMicrotask(() => {
      request.result = {
        transaction() {
          const tx = {
            error: null,
            oncomplete: null,
            onabort: null,
            onerror: null,
            abort() { queueMicrotask(() => this.onabort?.()); },
          };
          lastTransaction = tx;
          return tx;
        },
      };
      request.onsuccess?.({ target: request });
    });
    return request;
  },
};
let committed = false;
const committedPromise = mediaDb.runMediaTransaction('test', 'readwrite', (_tx, complete) => complete('durable-result'))
  .then(value => { committed = true; return value; });
await new Promise(resolve => setImmediate(resolve));
assert.equal(committed, false, 'IndexedDB helper must wait for transaction.oncomplete');
lastTransaction.oncomplete();
assert.equal(await committedPromise, 'durable-result');

const abortedPromise = mediaDb.runMediaTransaction('test', 'readwrite', (tx, complete) => {
  complete('must-not-commit');
  queueMicrotask(() => { tx.error = new Error('injected transaction abort'); tx.onabort?.(); });
});
await assert.rejects(abortedPromise, /injected transaction abort/, 'a late transaction abort must defeat earlier request success');

const explicitFailPromise = mediaDb.runMediaTransaction('test', 'readwrite', (_tx, _complete, fail) => fail(new Error('injected request failure')));
await assert.rejects(explicitFailPromise, /injected request failure/);

console.log('V20.21 media transaction tests: stable-identity recovery, staged rename/delete/replace, atomic CRUD and batch deletion guards — all passed.');
