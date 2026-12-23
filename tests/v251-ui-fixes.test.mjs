import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

const shortcut = read('../components/EroticShortcutPanel.tsx');
const dialog = read('../components/InteractionInstructionDialog.tsx');
const player = read('../components/VideoPlayer.tsx');
const social = read('../components/SocialGraphScreen.tsx');
const character = read('../components/CharacterScreen.tsx');
const game = read('../components/GameScreen.tsx');
const settings = read('../stores/useSettingsStore.ts');
const equipRules = read('../domain/equipmentRules.ts');
const itemTransaction = read('../domain/itemTransaction.ts');
const inventory = read('../components/InventoryScreen.tsx');
const itemService = read('../services/itemTransactionService.ts');

// Shortcut confirmation: trigger local playback synchronously, dispatch story
// progression independently, and return immediately so the dialog unmounts.
const confirmStart = shortcut.indexOf('const confirmAction =');
const confirmEnd = shortcut.indexOf('\n    };', confirmStart) + 7;
const confirm = shortcut.slice(confirmStart, confirmEnd);
assert.match(confirm, /const confirmAction = \(prompt: string\): boolean/);
assert.ok(confirm.indexOf('triggerEroticVideoFromUi(') < confirm.indexOf('void handleInteractionAction('));
assert.match(confirm, /void handleInteractionAction\([\s\S]*?\.catch\(/);
assert.match(confirm, /return true;/);
assert.doesNotMatch(confirm, /await\s+handleInteractionAction/);
assert.match(dialog, /const accepted = await onConfirm\(combinedPrompt\);[\s\S]*?onCancel\(\);/);

// Player is portaled above every app overlay. The full-screen surface is
// transparent and pointer-transparent; only the video rectangle receives input.
assert.match(player, /createPortal\(/);
assert.match(player, /document\.body/);
assert.match(player, /z-\[10000\]/);
assert.match(player, /bg-transparent/);
assert.match(player, /pointerEvents: 'none'/);
assert.match(player, /pointerEvents: 'auto'/);
assert.doesNotMatch(player, /bg-black\/30|backdrop-blur/);

// Relationship detail is scoped to the profile that opened it, excludes self,
// removes erotic checkboxes, and keeps name-click navigation to that person's sheet.
assert.match(social, /subjectCharacterId\?/);
assert.match(social, /subjectName\?/);
assert.match(social, /const subject = allCharacters\.find/);
assert.match(social, /isSameCharacter\(target, subject\)/);
assert.match(social, /isSameCharacter\(character, subject\)/);
assert.match(social, /onSelectCharacter\(character\.characterId \|\| null, character\.name\)/);
assert.doesNotMatch(social, /toggleInteractionTarget|interactionTargets|type="checkbox"|情爱交互/);
assert.match(character, /setSocialGraphSubject\(character\.characterId \|\| null, character\.name\)/);
assert.match(game, /subjectCharacterId=\{socialGraphSubjectCharacterId\}/);
assert.match(game, /subjectName=\{socialGraphSubjectName\}/);
assert.match(game, /initialSelectedCharacterId=\{characterScreenInitialCharacterId\}/);
assert.match(game, /setCharacterScreenInitialTarget\(characterId, characterName\)/);
assert.match(character, /initialTargetIsProtagonist[\s\S]*?setActiveMainTab\('protagonist'\)/);
assert.match(settings, /socialGraphSubjectCharacterId: string \| null/);
assert.match(settings, /characterScreenInitialCharacterId: string \| null/);
assert.doesNotMatch(settings.slice(settings.indexOf('partialize:'), settings.indexOf('}),\n        }')), /socialGraphSubject|characterScreenInitial/);

// Slots are created only for female NPCs and always remain visible regardless
// of charm. Charm is an equip gate, not a visibility gate. Player/male remain barred.
assert.match(character, /const canWearEroticAttire = !isProtagonist && isFemaleSex\(character\.gender\)/);
assert.match(character, /const charmRequirementMet = !isEroticAttireSlot\(slot\) \|\| Number\(character\.charm\) >= 70/);
assert.match(character, /character\.characterId \|\| character\.name, item, inventorySlot/);
assert.match(equipRules, /Number\(character\.charm\) >= 70/);
assert.match(equipRules, /isFemaleSex\(character\.gender\)/);
assert.match(itemTransaction, /Number\(target\.charm\) < 70/);
assert.match(itemTransaction, /charm\?: number/);
assert.match(inventory, /await onEquip\(item\);\s*onClose\(\);/);
assert.match(inventory, /catch \(error\) \{\s*setEquipError/);
assert.match(inventory, /装备失败：\{equipError\}/);
assert.match(itemService, /planEquipItem\(\{ state, characters, protagonistId, targetCharacterId: targetId/);
assert.match(itemService, /const targetId = target\.characterId \|\| ''/);
assert.match(itemService, /const idMatches = characters\.filter\(character => character\.characterId === characterIdentifier\)/);
assert.match(itemService, /idMatches\.length > 0 \? idMatches : characters\.filter\(character => character\.name === characterIdentifier\)/);

console.log('V20.51 regression: shortcut modal timing, unobstructed topmost video, character-scoped relationship list, and female-NPC charm-gated equipment passed.');
