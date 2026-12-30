import type { Character, Item } from '../types';
import type { NpcAgentProfile, NpcGoalRecord, NpcMemoryRecord, NpcGoalType } from './v214ModelExtensions';
import { assertWorldTextAllowed } from './worldContentPolicy';
import { ensureCharacterProfileMemory } from './characterProfileRules';
import { NPC_BEHAVIOR_PROFILE_POLICY_V2 } from './characterProfilePolicy';
import './v216ModelExtensions';
import { resolveNpcPracticeCandidate } from './npcPracticeRules';
import { npcInsightGoalId, resolveNpcInsightCandidate } from './npcInsightRules';
import { reconcileNpcBookStudyGoal, resolveNpcBookStudyCandidate } from './npcBookStudyRules';

const MAX_GOALS = 32;
const MAX_MEMORIES = 200;

function isValidMemorySourceTransactionId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 256
    && value.trim() === value && !/[\\s\\u0000-\\u001f\\u007f]/u.test(value);
}

function stableId(prefix: string, parts: readonly (string | number)[]): string {
  return `${prefix}:${parts.map(value => String(value).replace(/[^\p{L}\p{N}_.-]/gu, '_')).join(':')}`;
}

function makeGoal(type: NpcGoalType, description: string, priority: number, nowHours: number, id: string, targetId?: string): NpcGoalRecord {
  return { id, type, description, priority: Math.max(0, Math.min(100, priority)), status: 'active', createdAtHours: nowHours, ...(targetId ? { targetId } : {}) };
}

export function ensureNpcAgentProfile(character: Character, nowHours: number, ownedBooks?: readonly Item[]): NpcAgentProfile {
  if (!character.characterId || !Number.isFinite(nowHours) || nowHours < 0) throw new Error('NPC 自主代理缺少稳定身份或有效世界时间');
  const current = character.npcAgent;
  if (current && current.schemaVersion === 1 && Array.isArray(current.goals) && Array.isArray(current.memories)) {
    const goalIds = new Set<string>();
    const goals = current.goals.slice(0, MAX_GOALS).flatMap((row: any) => {
      if (!row || typeof row.id !== 'string' || !row.id.trim() || goalIds.has(row.id)
        || !['earn_income', 'improve_ability', 'cultivate', 'insight', 'join_faction', 'socialize', 'protect_assets', 'explore'].includes(row.type)
        || typeof row.description !== 'string' || !Number.isFinite(row.priority) || !Number.isFinite(row.createdAtHours)
        || row.createdAtHours < 0 || row.createdAtHours > nowHours
        || !['active', 'completed', 'abandoned'].includes(row.status)) return [];
      try {
        goalIds.add(row.id);
        const safeGoal = { ...row, description: assertWorldTextAllowed(row.description, 'NPC 目标说明'), priority: Math.max(0, Math.min(100, row.priority)) };
        if (row.targetId !== undefined) safeGoal.targetId = assertWorldTextAllowed(String(row.targetId), 'NPC 目标对象');
        return [safeGoal];
      } catch { return []; }
    }) as NpcGoalRecord[];
    const memoryIds = new Set<string>();
    const memories = current.memories.slice(0, MAX_MEMORIES).flatMap((row: any) => {
      if (!row || typeof row.id !== 'string' || !row.id.trim() || memoryIds.has(row.id)
        || !['life_event', 'relationship', 'profession', 'learning', 'faction', 'combat', 'economy', 'world'].includes(row.type)
        || typeof row.description !== 'string' || !Number.isFinite(row.occurredAtHours) || row.occurredAtHours < 0
        || row.occurredAtHours > nowHours || !Array.isArray(row.relatedCharacterIds)
        || row.relatedCharacterIds.length > 100 || !Number.isFinite(row.importance)
        || (row.sourceTransactionId !== undefined && !isValidMemorySourceTransactionId(row.sourceTransactionId))) return [];
      try {
        memoryIds.add(row.id);
        return [{ ...row, description: assertWorldTextAllowed(row.description, 'NPC 长期记忆'),
          relatedCharacterIds: row.relatedCharacterIds.filter((id: unknown) => typeof id === 'string' && id.trim()).slice(0, 100),
          importance: Math.max(0, Math.min(100, row.importance)) }];
      } catch { return []; }
    }) as NpcMemoryRecord[];
    const practiceCandidate = resolveNpcPracticeCandidate(character);
    const practiceGoalId = practiceCandidate
      ? stableId('goal', [character.characterId, 'cultivate', practiceCandidate.ability.id]) : null;
    const insightCandidate = resolveNpcInsightCandidate(character);
    const insightGoalId = insightCandidate ? npcInsightGoalId(character.characterId, insightCandidate) : null;
    const reconciledGoals = goals.map(row => (row.type === 'cultivate' && row.status === 'active'
      && row.id !== practiceGoalId) || (row.type === 'insight' && row.status === 'active'
      && row.id !== insightGoalId) ? { ...row, status: 'abandoned' as const } : row);
    if (insightCandidate && insightGoalId) {
      const existingInsightIndex = reconciledGoals.findIndex(row => row.id === insightGoalId);
      const refreshedGoal = makeGoal('insight', `通过悟道领会${insightCandidate.subCategory}`,
        insightCandidate.category === 'technique' ? 75 : 62, nowHours, insightGoalId,
        `${insightCandidate.category}:${insightCandidate.subCategory}`);
      if (existingInsightIndex >= 0 && reconciledGoals[existingInsightIndex].status !== 'active') {
        reconciledGoals[existingInsightIndex] = refreshedGoal;
      } else if (existingInsightIndex < 0) {
        if (reconciledGoals.length >= MAX_GOALS) {
          const inactiveIndex = reconciledGoals.findIndex(row => row.status !== 'active');
          if (inactiveIndex >= 0) reconciledGoals.splice(inactiveIndex, 1);
        }
        if (reconciledGoals.length < MAX_GOALS) reconciledGoals.push(refreshedGoal);
      }
    }
    if (practiceCandidate && practiceGoalId && !reconciledGoals.some(row => row.id === practiceGoalId)) {
      if (reconciledGoals.length >= MAX_GOALS) {
        const inactiveIndex = reconciledGoals.findIndex(row => row.status !== 'active');
        if (inactiveIndex >= 0) reconciledGoals.splice(inactiveIndex, 1);
      }
      if (reconciledGoals.length < MAX_GOALS) {
        reconciledGoals.push(makeGoal('cultivate', `修炼${practiceCandidate.ability.name}`, 68, nowHours, practiceGoalId, practiceCandidate.ability.id));
      }
    }
    const lastDecision = Number.isFinite(current.lastDecisionAtHours)
      ? Math.min(nowHours, Math.max(0, current.lastDecisionAtHours)) : 0;
    const intent = current.currentIntent && typeof current.currentIntent.goalId === 'string'
      && reconciledGoals.some(row => row.id === current.currentIntent!.goalId && row.status === 'active')
      && ['work', 'study', 'cultivate', 'insight', 'socialize', 'search_job', 'wait'].includes(current.currentIntent.action)
      && Number.isFinite(current.currentIntent.decidedAtHours) && current.currentIntent.decidedAtHours >= 0
      && current.currentIntent.decidedAtHours <= nowHours
      ? current.currentIntent : undefined;
    let profile: NpcAgentProfile = { schemaVersion: 1, goals: reconciledGoals, memories, lastDecisionAtHours: lastDecision, currentIntent: intent, behaviorPolicyId: 'npc-behavior-profile-policy', behaviorPolicyVersion: NPC_BEHAVIOR_PROFILE_POLICY_V2.version };
    if (ownedBooks !== undefined) profile = reconcileNpcBookStudyGoal(profile,
      resolveNpcBookStudyCandidate(character, ownedBooks, nowHours), nowHours);
    return profile;
  }
  const goals: NpcGoalRecord[] = [];
  const firstProfession = character.professions?.find(profession => profession.contractStatus !== 'terminated');
  if (!firstProfession) goals.push(makeGoal('earn_income', '寻找稳定职业与收入来源', 70, nowHours, stableId('goal', [character.characterId, 'earn_income'])));
  else goals.push(makeGoal('improve_ability', `提升与${firstProfession.name}相关的专业能力`, 60, nowHours, stableId('goal', [character.characterId, 'profession', firstProfession.id])));
  const insightCandidate = resolveNpcInsightCandidate(character);
  if (insightCandidate) goals.push(makeGoal('insight', `通过悟道领会${insightCandidate.subCategory}`, insightCandidate.category === 'technique' ? 75 : 62, nowHours,
    npcInsightGoalId(character.characterId, insightCandidate), `${insightCandidate.category}:${insightCandidate.subCategory}`));
  const practiceCandidate = resolveNpcPracticeCandidate(character);
  if (practiceCandidate) goals.push(makeGoal('cultivate', `修炼${practiceCandidate.ability.name}`, 68, nowHours,
    stableId('goal', [character.characterId, 'cultivate', practiceCandidate.ability.id]), practiceCandidate.ability.id));
  goals.push(makeGoal('socialize', '维持重要人际关系', 30, nowHours, stableId('goal', [character.characterId, 'socialize'])));
  let profile: NpcAgentProfile = { schemaVersion: 1, goals: goals.slice(0, MAX_GOALS), memories: [], lastDecisionAtHours: 0, behaviorPolicyId: 'npc-behavior-profile-policy', behaviorPolicyVersion: NPC_BEHAVIOR_PROFILE_POLICY_V2.version };
  if (ownedBooks !== undefined) profile = reconcileNpcBookStudyGoal(profile,
    resolveNpcBookStudyCandidate(character, ownedBooks, nowHours), nowHours);
  return profile;
}

export function addNpcMemory(profile: NpcAgentProfile, memory: NpcMemoryRecord): NpcAgentProfile {
  if (!memory || typeof memory !== 'object' || typeof memory.id !== 'string' || !memory.id.trim()
    || !['life_event', 'relationship', 'profession', 'learning', 'faction', 'combat', 'economy', 'world'].includes(memory.type)
    || typeof memory.description !== 'string' || !Number.isFinite(memory.occurredAtHours) || memory.occurredAtHours < 0
    || !Number.isFinite(memory.importance) || memory.importance < 0 || memory.importance > 100
    || !Array.isArray(memory.relatedCharacterIds) || memory.relatedCharacterIds.length > 100
    || memory.relatedCharacterIds.some(id => typeof id !== 'string' || !id.trim())
    || (memory.sourceTransactionId !== undefined && !isValidMemorySourceTransactionId(memory.sourceTransactionId))) throw new Error('NPC 记忆记录无效');
  const previous = profile.memories.find(row => row.id === memory.id);
  if (previous) {
    if (JSON.stringify(previous) !== JSON.stringify(memory)) throw new Error(`NPC 记忆幂等 ID 冲突：${memory.id}`);
    return profile;
  }
  return { ...profile, memories: [...profile.memories, { ...memory, description: assertWorldTextAllowed(memory.description, 'NPC 长期记忆'), relatedCharacterIds: [...new Set(memory.relatedCharacterIds)] }]
    .sort((a, b) => b.importance - a.importance || b.occurredAtHours - a.occurredAtHours).slice(0, MAX_MEMORIES) };
}

export interface NpcDecision {
  profile: NpcAgentProfile;
  goal: NpcGoalRecord;
  action: 'work' | 'study' | 'cultivate' | 'insight' | 'socialize' | 'search_job' | 'wait';
  shouldExecute: boolean;
}

/** Deterministic NPC intention only. It never fabricates successful outcomes. */
export function decideNpcIntent(character: Character, nowHours: number, ownedBooks?: readonly Item[]): NpcDecision {
  if (character.lifeStatus === 'deceased') throw new Error('已故角色不能产生新的 NPC 行动意图');
  if (!Number.isFinite(nowHours) || nowHours < 0) throw new Error('NPC 决策时间无效');
  const profile = ensureNpcAgentProfile(character, nowHours, ownedBooks);
  const due = nowHours - profile.lastDecisionAtHours >= 6;
  const profileMemory = ensureCharacterProfileMemory(character, nowHours);
  const activeGoals = profile.goals.filter(row => row.status === 'active');
  const goalPriority = (goal: NpcGoalRecord): number => {
    const rule = NPC_BEHAVIOR_PROFILE_POLICY_V2.signals.find(item => item.goalType === goal.type);
    if (!rule) return goal.priority;
    const initialFields = [profileMemory.initial.description, profileMemory.initial.personalityTraitsText, profileMemory.initial.preferencesText];
    const currentFields = [profileMemory.current.description, profileMemory.current.personalityTraitsText, profileMemory.current.preferencesText];
    const currentOnly = currentFields.map((value, index) => {
      const current = value.trim(), initial = initialFields[index].trim();
      if (!current || current === initial) return '';
      return initial && current.includes(initial) ? current.replace(initial, '').trim() : current;
    });
    const initialText = initialFields.join(' ');
    const currentText = currentOnly.join(' ');
    const count = (text: string, phrases: readonly string[]) => phrases.filter(phrase => text.includes(phrase)).length;
    const modifier = (count(initialText, rule.positivePhrases) - count(initialText, rule.negativePhrases)) * NPC_BEHAVIOR_PROFILE_POLICY_V2.initialWeight
      + (count(currentText, rule.positivePhrases) - count(currentText, rule.negativePhrases)) * NPC_BEHAVIOR_PROFILE_POLICY_V2.currentWeight;
    return goal.priority + Math.max(-NPC_BEHAVIOR_PROFILE_POLICY_V2.maxPriorityDelta, Math.min(NPC_BEHAVIOR_PROFILE_POLICY_V2.maxPriorityDelta, modifier));
  };
  const activeGoal = activeGoals.sort((a, b) => goalPriority(b) - goalPriority(a) || b.priority - a.priority || a.id.localeCompare(b.id))[0];
  const fallbackGoal = activeGoal ? null
    : makeGoal('socialize', '维持重要人际关系', 10, nowHours, stableId('goal', [character.characterId || character.name, 'fallback']));
  const goal = activeGoal || fallbackGoal!;
  let action: NpcDecision['action'] = 'wait';
  if (goal.type === 'earn_income') action = character.professions?.some(row => row.contractStatus !== 'terminated') ? 'work' : 'search_job';
  else if (goal.type === 'improve_ability') action = 'study';
  else if (goal.type === 'cultivate') action = 'cultivate';
  else if (goal.type === 'insight') action = 'insight';
  else if (goal.type === 'socialize') action = 'socialize';
  else if (goal.type === 'protect_assets') action = 'work';
  return {
    profile: due ? { ...profile,
      goals: fallbackGoal ? [...profile.goals.filter(row => row.id !== fallbackGoal.id), fallbackGoal].slice(-MAX_GOALS) : profile.goals,
      lastDecisionAtHours: nowHours, currentIntent: { goalId: goal.id, action, decidedAtHours: nowHours } } : profile,
    goal, action, shouldExecute: due && action !== 'wait',
  };
}
