import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = file => fs.readFileSync(file, 'utf8');
const store = read('stores/useCharacterStore.ts');
const lifecycle = read('services/characterLifecycle.ts');
const relation = read('services/authoritativeRelationshipService.ts');
const action = read('services/actionHandler.ts');
const ui = read('components/CharacterScreen.tsx');
const scene = read('components/GameScreen.tsx');
const gemini = read('services/geminiProvider.ts');
const openai = read('services/openAICompatibleProvider.ts');
const policy = read('services/characterPolicyService.ts');

assert.match(store, /assertUniqueCharacterDisplayName\(get\(\)\.getAllCharacters\(\), char\.name\)/);
assert.match(store, /lifespanBonusDays:\s*Number\.isFinite\(merged\.lifespanBonusDays\)/,
  'sanitization must preserve existing longevity grants');
assert.match(store, /assertCharacterDeathTransitionAllowed\(char, updates\)/,
  'every official character update rejects death transitions for protected living people');
assert.match(store, /assertCharacterPolicyMutationAllowed/,
  'AI or generic profile updates cannot toggle player-owned no-death/exclusive policies');
assert.match(store, /preventDeath:\s*existingCharacter\s*\?\s*existingCharacter\.preventDeath\s*===\s*true\s*:\s*false/,
  'new AI-generated characters start without player-owned protection flags while existing characters preserve their owned setting');
assert.match(store, /protagonistExclusive:\s*existingCharacter\s*\?\s*existingCharacter\.protagonistExclusive\s*===\s*true\s*:\s*false/);
assert.match(store, /preventDeath:\s*protectedFromDeath/);
assert.match(store, /protagonistExclusive:\s*!isMale\s*&&\s*merged\.protagonistExclusive\s*===\s*true/);
assert.match(store, /assertExclusivePolicyTargetAllowed/,
  'store write paths prevent assigning the female-NPC-only exclusive policy to the protagonist or male characters');
assert.match(store, /assertCharacterRelationshipProjectionAllowed/,
  'every official relationship projection update enforces exclusive boundaries');
assert.match(store, /preventDeath:\s*protectedFromDeath/,
  'a previously deceased character cannot be resurrected by a stale no-death flag');
assert.match(store, /wasAlreadyDeceased/);
assert.match(fs.readFileSync('services/ecsManager.ts', 'utf8'), /normalizeNameKey/,
  'ECS runtime index must enforce normalized full-name uniqueness');
assert.match(fs.readFileSync('services/ecsManager.ts', 'utf8'), /重复姓名.*规范化后同名/,
  'legacy saves with Unicode-normalized duplicates fail closed');
assert.match(lifecycle, /assertUniqueCharacterDisplayName\(getAllCharacters\(\), opts\.name\)/);
assert.match(lifecycle, /scrubCharacterPurgeReferences/);
assert.match(lifecycle, /scrubFactionLedger/);
assert.match(lifecycle, /purge-all-survivor-references/, 'purge cleans residual character identity references');
assert.match(lifecycle, /fully purged identity leaves no name reservation/,
  'fully purged character names are released and may be reused');
assert.doesNotMatch(lifecycle, /新人物不得沿用已删除旧人物的显示姓名/);
assert.match(lifecycle, /matchesAtCommit[\s\S]*?已拒绝覆盖[\s\S]*?assertUniqueCharacterDisplayName\(latestCharacters, name\)/,
  'AI generation rechecks normalized name uniqueness at the final commit and rejects concurrent overwrite');
assert.match(relation, /isRelationshipBlockedByProtagonistExclusive\(a, b, state\.protagonistId\)/);
assert.match(action, /filterAllowedAffinityChanges\(segment\.affinityChanges/,
  'AI affinity proposals are filtered before the protected legacy interaction engine runs');
assert.match(relation, /!isRelationshipBlockedByProtagonistExclusive\(a, b, protagonistId\)/,
  'same-scene acquaintance creation filters prohibited pairs');
assert.match(action, /preventDeath:\s*char\.preventDeath === true/);
assert.match(action, /lifeTransition\.protectedBoundaryCrossed/);
assert.match(action, /memory:\$\{support\.id\}/,
  'a protected NPC lifespan boundary creates a durable life-event memory');
assert.match(policy, /setCharacterPreventDeath/);
assert.match(policy, /setCharacterProtagonistExclusive/);
assert.match(policy, /removeEdge\(female\.name, male\.name\)/,
  'enabling protagonist-exclusive clears old male NPC relationship edges');
assert.match(ui, /人物总登记/);
assert.match(ui, /matchesCharacterRegistrySearch/);
assert.match(ui, /\{!isProtagonist && \(character\.isFollowed[\s\S]*?actionHandler\.unfollowNpc[\s\S]*?不再关注[\s\S]*?actionHandler\.followNewNpc[\s\S]*?可关注/,
  'NPC detail view toggles between follow and unfollow based on actual state');
assert.match(ui, /setCharacterPreventDeath/);
assert.match(ui, /setCharacterProtagonistExclusive/);
assert.match(scene, /\{isFemaleSex\(npc\.gender\) && <button onClick=\{\(\) => handleInteractClick\(npc\)\}/,
  'the existing erotic interaction action remains female-NPC-only');
assert.match(gemini, /不可覆盖的角色政策/);
assert.match(openai, /不可覆盖的角色政策/);
assert.match(gemini, /preventDeath: protagonist\.preventDeath/);
assert.match(openai, /preventDeath: protagonist\.preventDeath/);
console.log('V20.32 character policy, UI navigation, AI prompt and female-only erotic action source guards passed');
