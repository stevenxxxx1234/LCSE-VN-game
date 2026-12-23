import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const pkg = JSON.parse(read('package.json'));
const types = read('types.ts');
const service = read('services/authoritativeRelationshipService.ts');
const ui = read('components/CharacterScreen.tsx');
const setup = read('components/SetupScreen.tsx');
const template = read('services/templateApplier.ts');
const action = read('services/actionHandler.ts');
const aiService = read('services/aiService.ts');
const lifecycle = read('services/characterLifecycle.ts');
const gemini = read('services/geminiProvider.ts');
const openai = read('services/openAICompatibleProvider.ts');

// Backward-compatible row structure: with/type stay required, descriptors are optional.
assert.match(types, /interface CharacterRelationshipRecord[\s\S]{0,700}with:\s*string;[\s\S]{0,700}type:\s*string;[\s\S]{0,700}selfIdentity\?:\s*string;[\s\S]{0,700}otherIdentity\?:\s*string;[\s\S]{0,700}fullDescription\?:\s*string;/);
assert.match(types, /relationshipChanges\?:\s*RelationshipChangeCandidate\[\]/);

// The existing authoritative writer remains the only path to live tags and both character projections.
assert.match(service, /export async function syncRelationshipPair\([\s\S]{0,260}presentationDetails\?/);
assert.match(service, /normalizeRelationshipPresentations\(types,\s*presentationDetails\)/);
assert.match(service, /export function collectCurrentRelationshipPairTypes\([\s\S]*?a\?\.relationships[\s\S]*?b\?\.relationships[\s\S]*?edgeTypes/);
assert.match(service, /const existingTypes = collectCurrentRelationshipPairTypes\(source\.name, target\.name\)/);
assert.match(service, /mergeRelationshipPresentationFields\(prior, detail, 'A_TO_B'\)/);
assert.match(service, /mergeRelationshipPresentationFields\(prior, detail, 'B_TO_A'\)/);
assert.match(service, /mergeRelationshipPresentationFields/);
assert.match(service, /mergeRelationshipPresentationFields/);
assert.match(service, /const nextAAffinities = preserveAffinity \? \(latestA\.affinities \|\| \[\]\) : bumpAffinity\(latestA\.affinities \|\| \[\], bName, bonus\)/);
assert.match(service, /const nextBAffinities = preserveAffinity \? \(latestB\.affinities \|\| \[\]\) : bumpAffinity\(latestB\.affinities \|\| \[\], aName, bonus\)/);
assert.match(service, /affinities:\s*nextAAffinities/);
assert.match(service, /affinities:\s*nextBAffinities/);
assert.match(service, /relations\.setTags\(aName,\s*bName,\s*types\)/);
assert.match(service, /const previousEdge = relations\.getEdge\(aName, bName\)/);
assert.match(service, /previousAToB/);
assert.match(service, /previousBToA/);
assert.match(service, /previousEdge \? \(previousAToB \?\? 0\) : \(nextAaffinity\?\.affinityValue \?\? 0\)/);
assert.match(service, /previousEdge \? \(previousBToA \?\? 0\) : \(nextBaffinity\?\.affinityValue \?\? 0\)/);
assert.match(service, /getMarriageExclusivityError/);
assert.match(service, /isRelationshipBlockedByProtagonistExclusive/);

// The Character panel renders compact label buttons and an edit dialog; writes remain authoritative.
assert.match(ui, /onClick=\{\(\)\s*=>\s*startRelationshipEditor\(other,\s*row\)\}/);
assert.match(ui, /title="点击查看或编辑双方身份称谓与完整关系说明"/);
assert.match(ui, /relationshipOnlyGroups/);
assert.match(ui, /已建立关系（未单独记录好感）/);
assert.match(ui, /vn-open-relationship-editor/);
assert.doesNotMatch(ui, /value=\{rel\.type\}[\s\S]{0,180}onChange=\{\(e\) => \{/,
  'Legacy protagonist relationship inputs must not bypass the shared pill editor');
assert.match(ui, /人物A：/);
assert.match(ui, /人物B：/);
assert.match(ui, /完整关系说明/);
assert.match(ui, /await syncRelationshipPair\([\s\S]{0,260}relationshipEditor\.otherName[\s\S]{0,220}nextTypes[\s\S]{0,180}affinityPolicy: relationshipEditor\.originalType \? 'preserve-current'/);
assert.match(ui, /collectCurrentRelationshipPairTypes\(character\.name, relationshipEditor\.otherName\)/);
assert.match(ui, /for \(const reverseRow of otherCharacter\.relationships \|\| \[\]\)/);
assert.match(ui, /selfIdentity: existing\.selfIdentity \|\| row\?\.selfIdentity/);
assert.match(ui, /otherIdentity: existing\.otherIdentity \|\| row\?\.otherIdentity/);
assert.match(ui, /fullDescription: existing\.fullDescription \|\| row\?\.fullDescription/);
assert.doesNotMatch(ui, /关系类型，逗号分隔/);

// Initial template edits are drafts until they enter the same pair writer.
assert.match(setup, /添加关系/);
assert.match(setup, /人物A/);
assert.match(setup, /人物B/);
assert.match(template, /buildTemplateRelationshipPairPlans/);
assert.match(template, /aiProtagonist\?\.relationships/);
assert.match(template, /await syncRelationshipPair\(pair\.aName,\s*pair\.bName,\s*pair\.types,\s*pair\.details\)/);
assert.match(template, /超过现有关系服务允许的32种标签上限/);

// AI candidates are evidence-gated and all live writes use syncRelationshipPair.
assert.match(aiService, /validateRelationshipProposals\(/);
assert.match(aiService, /context\.fullStory/);
assert.match(aiService, /context\.existingNames/);
assert.match(action, /validateRelationshipProposals\(segment\.relationshipChanges/);
assert.match(action, /mode === 'story' && !segment\.isInteractionSegment/);
assert.match(action, /await applyNarrativeRelationshipChanges\(committedSegment\)/);
assert.match(action, /relationships:\s*\[\], \/\/ relationships are mirrored through the pair writer below/);
assert.match(action, /affinityPolicy:\s*'preserve-current'/);
assert.match(action, /collectCurrentRelationshipPairTypes\(source\.name, target\.name\)/);
assert.match(action, /for \(const \[targetName, plan\] of relationshipPlans\)/);
assert.match(action, /interactionChoices/);
assert.match(lifecycle, /await import\('\.\/authoritativeRelationshipService'\)/);
assert.match(lifecycle, /forgeCharacterWithRelationshipCandidates/);
assert.match(gemini, /relationshipChanges/);
assert.match(gemini, /evidence必须逐字复制本段story中完整的确立关系语句/);
assert.match(gemini, /巡航模式/);
assert.match(openai, /relationshipChanges/);
assert.match(openai, /evidence必须从本段story逐字摘录完整确立关系语句/);
assert.doesNotMatch(gemini, /将该关系添加至['\"]protagonist\.relationships['\"]数组/);
assert.doesNotMatch(openai, /将该关系添加至['\"]protagonist\.relationships['\"]数组/);
assert.match(gemini, /不要直接修改 protagonist\.relationships 或 protagonist\.affinities/);
assert.match(openai, /不要直接修改 protagonist\.relationships 或 protagonist\.affinities/);
assert.match(ui, /nextTypes\.length > 32/);

// Do not fork the affinity engine, mode semantics, or marriage/protagonist policy.
assert.match(read('services/interactionEngine.ts'), /updateAffinitiesFromStory/);
assert.match(read('services/characterLifecycle.ts'), /affinityBonusFromRelationTypes/);
assert.match(read('domain/relationshipBonusRules.ts'), /isMarriageRelationshipType/);
assert.match(read('domain/characterPolicyRules.ts'), /isRelationshipBlockedByProtagonistExclusive/);
assert.match(pkg.scripts['test:v283-relationship-presentation'], /relationshipPresentation\.ts/);
assert.match(ui, /findMirroredRelationshipPresentationConflicts/);
assert.match(ui, /conflictAcknowledged/);
assert.match(ui, /首次点击保存只确认此差异/);
console.log('V20.61.10 relationship presentation source guards passed');
