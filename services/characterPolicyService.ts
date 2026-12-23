import type { Character } from '../types';
import { isFemaleSex, isMaleSex } from './genderUtils';
import { isRelationshipBlockedByProtagonistExclusive } from '../domain/characterPolicyRules';
export { isRelationshipBlockedByProtagonistExclusive } from '../domain/characterPolicyRules';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useRelationStore } from '../stores/useRelationStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { ensureNpcAgentProfile, addNpcMemory } from '../domain/npcAgentRules';
import { useGameStore } from '../stores/useGameStore';

export async function setCharacterPreventDeath(characterId: string, enabled: boolean): Promise<void> {
  if (!characterId) throw new Error('缺少角色稳定身份，无法设置禁止死亡。');
  const state = useCharacterStore.getState();
  const target = state.getAllCharacters().find(character => character.characterId === characterId);
  if (!target) throw new Error('目标角色不存在，禁止死亡设置未生效。');
  if (enabled && target.lifeStatus === 'deceased') throw new Error('正常死亡人物保留历史与继承记录，不能通过禁止死亡设置复活。');
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'character.update',
    actorId: state.getProtagonist()?.characterId || 'system', targetId: characterId,
    origin: 'character-policy:prevent-death',
    parameters: { characterId, preventDeath: enabled },
    mutate: () => {
      const latest = useCharacterStore.getState().getAllCharacters().find(character => character.characterId === characterId);
      if (!latest) throw new Error('角色在设置禁止死亡时已不存在。');
      if (enabled && latest.lifeStatus === 'deceased') throw new Error('角色已正常死亡，不能复活。');
      useCharacterStore.getState()._internal_updateCharacter(characterId, { preventDeath: enabled }, {
        origin: 'character-policy:prevent-death:store', parameters: { preventDeath: enabled },
      });
      return { characterId, preventDeath: enabled };
    },
  });
}

export async function setCharacterProtagonistExclusive(characterId: string, enabled: boolean): Promise<void> {
  if (!characterId) throw new Error('缺少角色稳定身份，无法设置主角专属。');
  const initialState = useCharacterStore.getState();
  const initial = initialState.getAllCharacters().find(character => character.characterId === characterId);
  if (!initial) throw new Error('目标角色不存在，主角专属设置未生效。');
  if (initialState.getProtagonist()?.characterId === characterId) throw new Error('主角不能设置为主角专属 NPC。');
  if (!isFemaleSex(initial.gender)) throw new Error('主角专属规则仅适用于女性 NPC。');
  const protagonistId = initialState.protagonistId;

  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'character.update',
    actorId: protagonistId || 'system', targetId: characterId,
    origin: 'character-policy:protagonist-exclusive',
    parameters: { characterId, protagonistExclusive: enabled },
    mutate: () => {
      const current = useCharacterStore.getState();
      const female = current.getAllCharacters().find(character => character.characterId === characterId);
      if (!female || !isFemaleSex(female.gender) || current.protagonistId === characterId) {
        throw new Error('目标角色身份或性别在提交前变化，已拒绝设置主角专属。');
      }
      if (enabled) {
        const protagonist = current.getProtagonist();
        const now = useGameStore.getState().gameTimeInHours || 0;
        // The rule is enforced in both directions: clear existing male NPC links, not only future proposals.
        for (const male of current.getAllCharacters()) {
          if (!isMaleSex(male.gender) || male.characterId === protagonistId || male.characterId === female.characterId) continue;
          const hasFemaleLink = (female.affinities || []).some(row => row.targetName === male.name)
            || (female.relationships || []).some(row => row.with === male.name);
          const hasMaleLink = (male.affinities || []).some(row => row.targetName === female.name)
            || (male.relationships || []).some(row => row.with === female.name);
          if (hasFemaleLink) current._internal_updateCharacter(characterId, {
            affinities: (current.getAllCharacters().find(row => row.characterId === characterId)?.affinities || []).filter(row => row.targetName !== male.name),
            relationships: (current.getAllCharacters().find(row => row.characterId === characterId)?.relationships || []).filter(row => row.with !== male.name),
          }, { origin: 'character-policy:exclusive-clear-female-link', parameters: { otherCharacterId: male.characterId } });
          if (hasMaleLink) current._internal_updateCharacter(male.characterId || male.name, {
            affinities: (current.getAllCharacters().find(row => row.characterId === male.characterId)?.affinities || []).filter(row => row.targetName !== female.name),
            relationships: (current.getAllCharacters().find(row => row.characterId === male.characterId)?.relationships || []).filter(row => row.with !== female.name),
          }, { origin: 'character-policy:exclusive-clear-male-link', parameters: { otherCharacterId: female.characterId } });
          useRelationStore.getState().removeEdge(female.name, male.name);
        }
        const latestFemale = current.getAllCharacters().find(row => row.characterId === characterId);
        if (latestFemale?.characterId) {
          let agent = ensureNpcAgentProfile(latestFemale, now);
          agent = addNpcMemory(agent, {
            id: `memory:exclusive:${characterId}:${now}`,
            type: 'relationship',
            description: '已将个人交往边界设为主角专属；对其他男性保持礼貌距离，不建立相识、亲密或性关系。',
            occurredAtHours: now, relatedCharacterIds: [], importance: 75,
          });
          current._internal_updateCharacter(characterId, {
            protagonistExclusive: true,
            npcAgent: agent,
            currentActivity: '保持个人边界，仅接受主角的进一步接触',
          }, { origin: 'character-policy:exclusive-memory', parameters: { protagonistId: protagonist?.characterId || null } });
        }
      } else {
        current._internal_updateCharacter(characterId, { protagonistExclusive: false }, {
          origin: 'character-policy:protagonist-exclusive:store', parameters: { enabled: false },
        });
      }
      return { characterId, protagonistExclusive: enabled };
    },
  });
}
