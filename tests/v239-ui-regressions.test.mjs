import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const editor = read('components/FactionOrganizationEditor.tsx');
const factionScreen = read('components/FactionScreen.tsx');
const factionService = read('services/factionIdentityService.ts');
const academyService = read('services/factionAcademyService.ts');
const rules = read('domain/factionAcademyRules.ts');
const interactionStore = read('stores/useInteractionStore.ts');
const playbackStore = read('stores/useEroticVideoPlaybackStore.ts');
const gameScreen = read('components/GameScreen.tsx');
const characterScreen = read('components/CharacterScreen.tsx');

for (const field of [
  '仅女性', '仅男性', '年龄至少（以上）', '年龄至多（以下）', '年龄区间', '最低身高',
  '女性魅力值至少', '女性魅力资质至少', '修为资质至少', '悟性资质至少', '精神资质至少',
  '力量资质至少', '敏捷资质至少', '体质资质至少', '金元素亲和至少', '木元素亲和至少',
  '水元素亲和至少', '火元素亲和至少', '土元素亲和至少', '风元素亲和至少', '雷元素亲和至少',
  '修为等阶至少', '精神等阶至少',
]) assert.ok(editor.includes(field), `Faction editor exposes ${field}`);
assert.match(editor, /learningOffers: offers, techniqueOffers: techniques, jobOpenings, admissionPolicy/,
  'the editor submits admission rules with its ordinary faction edit transaction');
assert.match(editor, /原有组织类型、修为和职业技能审核继续保留/);
assert.match(factionService, /validateFactionAdmissionPolicy/);
assert.match(factionService, /admissionPolicy: \{ \.\.\.admissionPolicy \}/);
assert.match(factionService, /JSON\.stringify\(committed\.admissionPolicy/);
assert.match(factionService, /stableCommandHash\(input\.update\)/);
assert.match(academyService, /resolveFactionAdmission\(/,
  'application workflow must use the authoritative domain admission checker');
assert.match(rules, /所有已填写的自定义条件均须同时满足|statGates/);
assert.match(rules, /characterHasGender/);
assert.match(rules, /parseCharacterHeightCm/);
assert.match(factionScreen, /describeFactionAdmissionPolicy\(selectedFaction\)/,
  'faction detail exposes effective admission rules to applicants');

// Video switching and end-of-clip continuation are media-only operations.
const playNextBody = playbackStore.match(/playNextVideo: \(\) => \{([\s\S]*?)\n    \},\n\n    \/\/ Closing/);
assert.ok(playNextBody, 'playNextVideo implementation remains present');
assert.match(playNextBody[1], /selectVideoForSceneAttempt/);
assert.doesNotMatch(playNextBody[1], /dispatchGameAction|handleInteractionAction|actionHandler/,
  'switching a clip cannot advance the story or trigger a plot action');
assert.match(playbackStore, /handleVideoEnded: \(\) => \{[\s\S]*?get\(\)\.playNextVideo\(\)/);
assert.doesNotMatch(playbackStore, /useGameStore|useInteractionStore|actionHandler|aiService|generateSpeech|useEroticStatusStore/);
assert.doesNotMatch(gameScreen, /isInteractionSegment[\s\S]{0,240}(?:Video|triggerEroticVideoFromUi)/,
  'AI-generated segment flags cannot start local video playback');
assert.doesNotMatch(gameScreen, /if \(!isInteracting \|\| !lastSegment\.isInteractionSegment\)/,
  'target selection state must not gate or trigger the media side-effect');
assert.match(gameScreen, /triggerEroticVideoFromUi/);
assert.doesNotMatch(gameScreen, /stopSceneVideoSession|syncVideoForScene|bindSceneVideoToSegment/);

// Portrait presentation change is scoped to female NPC details, not protagonist/male views.
assert.match(characterScreen, /!isProtagonist && !isMale \? \(/);
assert.match(characterScreen, /className="flex flex-col gap-6"/);
assert.match(characterScreen, /aspect-\[3\/4\] w-full/);
assert.match(characterScreen, /aspect-\[9\/16\] w-full/);
assert.match(characterScreen, /角色上半身立绘/);
assert.match(characterScreen, /角色全身立绘/);
assert.match(characterScreen, /上半身立绘/);
assert.match(characterScreen, /全身立绘/);
console.log('V20.39.0 faction editor, V20.37 dual-mode preservation, video switch and original portrait frame guards passed');
