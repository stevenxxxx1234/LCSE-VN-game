import * as React from 'react';
import { createRoot } from 'react-dom/client';
import DualCultivationSceneDialog from '../../components/DualCultivationSceneDialog';
import CharacterScreen from '../../components/CharacterScreen';
import { createCharacterId } from '../../domain/characterIdentity';
import { createTechniqueEffectProfile } from '../../domain/techniqueRules';
import { ecsManager } from '../../services/ecsManager';
import { useCharacterStore } from '../../stores/useCharacterStore';
import { useGameStore } from '../../stores/useGameStore';
import { useInteractionStore } from '../../stores/useInteractionStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useStoryArchiveStore } from '../../stores/useStoryArchiveStore';
import { AIPlatform } from '../../types';

function makeAbility(id: string, name: string, subCategory: string, flags: { femaleOnly?: boolean; femaleNpcOnly?: boolean; dualCultivation?: boolean }) {
  const effectOptions = flags.dualCultivation
    ? (subCategory === '辅助功法' ? { techniqueEffectKind: 'dualCultivation' as const } : { dualCultivation: true })
    : {};
  return {
    id, name, category: 'technique', subCategory, tier: 2, qualityTier: 3, proficiency: 50,
    ...flags,
    effectProfile: createTechniqueEffectProfile({
      category: 'technique', subCategory, tier: 2, qualityTier: 3, proficiency: 50, ...effectOptions,
    }),
  };
}

function makeCharacter(name: string, gender: string, skills: any[], activeCultivationMethodId?: string) {
  const characterId = createCharacterId();
  return {
    characterId, entityVersion: 0, name, gender, age: 20, ageInDays: 20 * 365, lifespanDays: 100 * 365,
    description: '这是用于浏览器界面验收的完整人物背景资料，满足人物资料完整性要求。', height: '170', bodyType: '标准', location: { city: '测试城' },
    personalityTraitsText: '沉稳、专注、谨慎。', motivation: '', charm: 50, stats: [], attributes: [],
    assets: { currency: 0 }, skills, professions: [],
    combatStats: {
      cultivationLevel: { tier: 1, subTier: 1 }, spirit: { tier: 1, subTier: 1 },
      enlightenment: { tier: 1, subTier: 1 }, cultivationEP: 2, spiritEP: 0,
      cultivationAptitude: { tier: 3 }, spiritAptitude: { tier: 1 },
    },
    affinities: [], preferences: { text: '', isLocked: false }, relationships: [],
    equipment: {}, isFollowed: true, activeCultivationMethodId,
  };
}

let root: ReturnType<typeof createRoot> | null = null;
let rootNode: HTMLDivElement | null = null;
let fixtureCharacters: Array<{ characterId: string }> = [];
let previousProtagonistId: string | null = null;
let previousInteractionTargets: string[] = [];

export function mountDualCultivationSceneDialogFixture() {
  const maleHeart = makeAbility('v537-male-heart', '主角主修心法', '主修心法', {});
  const femaleHeart = makeAbility('v537-female-heart', '女性双修主心法', '主修心法', { femaleOnly: true, femaleNpcOnly: true, dualCultivation: true });
  const femaleAux = makeAbility('v537-female-aux', '女性双修辅助功法', '辅助功法', { femaleOnly: true, femaleNpcOnly: true, dualCultivation: true });
  const secondFemaleHeart = makeAbility('v537-female-heart-2', '第二位女性双修主心法', '主修心法', { femaleOnly: true, femaleNpcOnly: true, dualCultivation: true });
  const secondFemaleAux = makeAbility('v537-female-aux-2', '第二位女性双修辅助功法', '辅助功法', { femaleOnly: true, femaleNpcOnly: true, dualCultivation: true });
  const ordinaryFemaleAbility = makeAbility('v537-female-ordinary', '女性普通主修心法', '主修心法', { femaleOnly: true, femaleNpcOnly: true });
  const protagonist = makeCharacter('V537 测试主角', '男性', [maleHeart], maleHeart.id);
  const eligibleFemale = makeCharacter('V537 合规女性 NPC', '女性', [femaleHeart, femaleAux], femaleHeart.id);
  const secondEligibleFemale = makeCharacter('V537 第二位合规女性 NPC', '女性', [secondFemaleHeart, secondFemaleAux], secondFemaleHeart.id);
  const maleNpc = makeCharacter('V537 男性 NPC', '男性', [maleHeart]);
  const ordinaryFemale = makeCharacter('V537 普通女性 NPC', '女性', [ordinaryFemaleAbility], ordinaryFemaleAbility.id);
  fixtureCharacters = [protagonist, eligibleFemale, secondEligibleFemale, maleNpc, ordinaryFemale];
  previousProtagonistId = useCharacterStore.getState().protagonistId;
  previousInteractionTargets = [...useInteractionStore.getState().interactionTargets];
  for (const character of fixtureCharacters) {
    ecsManager.addEntity({ id: character.characterId, components: { character: character as any } });
  }
  useCharacterStore.setState({ protagonistId: protagonist.characterId });
  const interactionTargets = [eligibleFemale.name, secondEligibleFemale.name, maleNpc.name, ordinaryFemale.name];
  useInteractionStore.setState({ interactionTargets });
  const before = {
    gameTimeInHours: useGameStore.getState().gameTimeInHours,
    worldVersion: useGameStore.getState().worldVersion,
    interactionTargets: [...interactionTargets],
  };
  (window as Window & { __v537DialogCancelled?: boolean }).__v537DialogCancelled = false;
  rootNode = document.createElement('div');
  rootNode.id = 'v537-dual-cultivation-dialog-root';
  document.body.appendChild(rootNode);
  root = createRoot(rootNode);
  root.render(React.createElement(DualCultivationSceneDialog, {
    isOpen: true,
    onCancel: () => {
      (window as Window & { __v537DialogCancelled?: boolean }).__v537DialogCancelled = true;
      root?.unmount();
      root = null;
      rootNode?.remove();
      rootNode = null;
    },
  }));
  return {
    protagonistId: protagonist.characterId,
    eligibleFemaleName: eligibleFemale.name,
    secondEligibleFemaleName: secondEligibleFemale.name,
    maleNpcName: maleNpc.name,
    ordinaryFemaleName: ordinaryFemale.name,
    femaleHeartName: femaleHeart.name,
    femaleAuxName: femaleAux.name,
    secondFemaleHeartName: secondFemaleHeart.name,
    secondFemaleAuxName: secondFemaleAux.name,
    before,
  };
}


export function mountDualCultivationCharacterSkillPanelFixture(characterId: string) {
  if (root) throw new Error('V537 fixture root is already mounted.');
  const character = fixtureCharacters.find(row => row.characterId === characterId);
  if (!character) throw new Error('V537 character skill panel target not found.');
  rootNode = document.createElement('div');
  rootNode.id = 'v537-character-skill-panel-root';
  document.body.appendChild(rootNode);
  root = createRoot(rootNode);
  root.render(React.createElement(CharacterScreen, { onClose: () => unmountDualCultivationCharacterSkillPanelFixture(), initialSelectedCharacterId: characterId }));
  return { characterId, characterName: (character as any).name };
}

export function unmountDualCultivationCharacterSkillPanelFixture() {
  root?.unmount();
  root = null;
  rootNode?.remove();
  rootNode = null;
}

export function mountDualCultivationSceneDispatchFixture() {
  const base = mountDualCultivationSceneDialogFixture();
  useSettingsStore.getState().setAiConfig({
    platform: AIPlatform.CUSTOM,
    config: {
      textApiUrl: 'https://v542.mock/v1',
      textApiKey: 'v542-test-key',
      textModel: 'v542-test-model',
      temperature: 0,
    },
  });
  const protagonist = fixtureCharacters[0] as any;
  const eligibleFemale = fixtureCharacters[1] as any;
  const secondEligibleFemale = fixtureCharacters[2] as any;
  const maleNpc = fixtureCharacters[3] as any;
  const ordinaryFemale = fixtureCharacters[4] as any;
  const archive = useStoryArchiveStore.getState();
  return {
    ...base,
    protagonist,
    eligibleFemaleCharacterId: eligibleFemale.characterId,
    secondEligibleFemaleCharacterId: secondEligibleFemale.characterId,
    maleNpcCharacterId: maleNpc.characterId,
    ordinaryFemaleCharacterId: ordinaryFemale.characterId,
    femaleHeartId: eligibleFemale.skills[0].id,
    femaleAuxId: eligibleFemale.skills[1].id,
    secondFemaleHeartId: secondEligibleFemale.skills[0].id,
    secondFemaleAuxId: secondEligibleFemale.skills[1].id,
    beforeArchiveCursor: archive.cursor,
    beforeProtagonistCultivationEP: protagonist.combatStats.cultivationEP,
    beforeFemaleCultivationEP: eligibleFemale.combatStats.cultivationEP,
    beforeSecondFemaleCultivationEP: secondEligibleFemale.combatStats.cultivationEP,
    beforeMaleNpcCultivationEP: maleNpc.combatStats.cultivationEP,
    beforeOrdinaryFemaleCultivationEP: ordinaryFemale.combatStats.cultivationEP,
  };
}

export function readDualCultivationSceneDispatchFixtureState(ids: {
  protagonistId: string;
  eligibleFemaleCharacterId: string;
  secondEligibleFemaleCharacterId: string;
  maleNpcCharacterId: string;
  ordinaryFemaleCharacterId: string;
}) {
  const game = useGameStore.getState();
  const characters = useCharacterStore.getState().getAllCharacters();
  const archive = useStoryArchiveStore.getState();
  const protagonist = characters.find(character => character.characterId === ids.protagonistId);
  const eligibleFemale = characters.find(character => character.characterId === ids.eligibleFemaleCharacterId);
  const secondEligibleFemale = characters.find(character => character.characterId === ids.secondEligibleFemaleCharacterId);
  const maleNpc = characters.find(character => character.characterId === ids.maleNpcCharacterId);
  const ordinaryFemale = characters.find(character => character.characterId === ids.ordinaryFemaleCharacterId);
  const sceneSegment = [...(game.storyHistory || [])].reverse().find(segment => segment.dualCultivationScene);
  const archivedSegment = sceneSegment
    ? archive.segments.find(segment => segment.id === sceneSegment.id)
    : undefined;
  return {
    gameTimeInHours: game.gameTimeInHours,
    worldVersion: game.worldVersion,
    storyHistory: game.storyHistory || [],
    sceneSegment: sceneSegment || null,
    archivedSegment: archivedSegment || null,
    archiveCursor: archive.cursor,
    archiveHydrated: archive.hydrated,
    pendingArchiveSegments: archive.pendingSegments.length,
    protagonistCultivationEP: protagonist?.combatStats?.cultivationEP ?? null,
    femaleCultivationEP: eligibleFemale?.combatStats?.cultivationEP ?? null,
    secondFemaleCultivationEP: secondEligibleFemale?.combatStats?.cultivationEP ?? null,
    maleNpcCultivationEP: maleNpc?.combatStats?.cultivationEP ?? null,
    ordinaryFemaleCultivationEP: ordinaryFemale?.combatStats?.cultivationEP ?? null,
    interactionTargets: [...useInteractionStore.getState().interactionTargets],
    storyInteractionTargets: [...useInteractionStore.getState().storyInteractionTargets],
  };
}

export function readDualCultivationSceneDialogFixtureState() {
  return {
    cancelled: Boolean((window as Window & { __v537DialogCancelled?: boolean }).__v537DialogCancelled),
    gameTimeInHours: useGameStore.getState().gameTimeInHours,
    worldVersion: useGameStore.getState().worldVersion,
    interactionTargets: useInteractionStore.getState().interactionTargets,
  };
}

export function cleanupDualCultivationSceneDialogFixture() {
  root?.unmount();
  root = null;
  rootNode?.remove();
  rootNode = null;
  for (const character of fixtureCharacters) ecsManager.removeEntity(character.characterId);
  fixtureCharacters = [];
  useCharacterStore.setState({ protagonistId: previousProtagonistId });
  useInteractionStore.setState({ interactionTargets: previousInteractionTargets });
  previousProtagonistId = null;
  previousInteractionTargets = [];
}