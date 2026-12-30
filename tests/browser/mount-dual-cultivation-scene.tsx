import * as React from 'react';
import { createRoot } from 'react-dom/client';
import DualCultivationSceneDialog from '../../components/DualCultivationSceneDialog';
import { createCharacterId } from '../../domain/characterIdentity';
import { createTechniqueEffectProfile } from '../../domain/techniqueRules';
import { ecsManager } from '../../services/ecsManager';
import { useCharacterStore } from '../../stores/useCharacterStore';
import { useGameStore } from '../../stores/useGameStore';
import { useInteractionStore } from '../../stores/useInteractionStore';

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
    characterId, name, gender, age: 20, ageInDays: 20 * 365, lifespanDays: 100 * 365,
    description: '浏览器界面验收人物', height: '170', bodyType: '标准', location: { city: '测试城' },
    personalityTraitsText: '', motivation: '', charm: 50, stats: [], attributes: [],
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
  const ordinaryFemaleAbility = makeAbility('v537-female-ordinary', '女性普通主修心法', '主修心法', { femaleOnly: true, femaleNpcOnly: true });
  const protagonist = makeCharacter('V537 测试主角', '男性', [maleHeart], maleHeart.id);
  const eligibleFemale = makeCharacter('V537 合规女性 NPC', '女性', [femaleHeart, femaleAux], femaleHeart.id);
  const maleNpc = makeCharacter('V537 男性 NPC', '男性', [maleHeart]);
  const ordinaryFemale = makeCharacter('V537 普通女性 NPC', '女性', [ordinaryFemaleAbility], ordinaryFemaleAbility.id);
  fixtureCharacters = [protagonist, eligibleFemale, maleNpc, ordinaryFemale];
  previousProtagonistId = useCharacterStore.getState().protagonistId;
  previousInteractionTargets = [...useInteractionStore.getState().interactionTargets];
  for (const character of fixtureCharacters) {
    ecsManager.addEntity({ id: character.characterId, components: { character: character as any } });
  }
  useCharacterStore.setState({ protagonistId: protagonist.characterId });
  const interactionTargets = [eligibleFemale.name, maleNpc.name, ordinaryFemale.name];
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
    maleNpcName: maleNpc.name,
    ordinaryFemaleName: ordinaryFemale.name,
    femaleHeartName: femaleHeart.name,
    femaleAuxName: femaleAux.name,
    before,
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