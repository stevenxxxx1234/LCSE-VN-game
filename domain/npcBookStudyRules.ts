import type { Character, Item } from '../types';
import { BOOK_READING_RULES_V1 } from './numericRulePack';
import { isAbilityBook, normalizeAbilityList, resolveBookAbility, toAbilityRecord, type AbilityRecord } from './abilityCatalog';
import { compareAbilityMastery } from './learningSourceRules';
import { buildAbilityLearningContext, buildTechniqueCapabilityContext, validateAbilityLearning } from './abilityRules';
import type { NpcAgentProfile, NpcGoalRecord } from './v214ModelExtensions';

export const NPC_BOOK_STUDY_TASK_TYPE = 'npc.book-study.execute' as const;
export const NPC_BOOK_STUDY_RULESET_V1 = Object.freeze({
  id: 'npc-book-study-v1', version: 1, maxActionsPerTick: 8, maxBooksPerCandidateScan: 128,
} as const);

export interface NpcBookStudyCandidate {
  actorCharacterId: string;
  goalId: string;
  book: Item;
  ability: AbilityRecord;
  abilityCategory: string;
  abilitySubCategory: string;
  bookTier: number;
  qualityTier: number;
  durationHours: number;
  bookFingerprint: string;
}

export interface NpcBookStudyGoalContract {
  schemaVersion: 1;
  ruleId: typeof NPC_BOOK_STUDY_RULESET_V1.id;
  contractId: string;
  actorCharacterId: string;
  goalId: string;
  bookId: string;
  bookType: string;
  abilityId: string;
  abilityCategory: string;
  abilitySubCategory: string;
  bookTier: number;
  qualityTier: number;
  durationHours: number;
  createdAtWorldHours: number;
  dueAtWorldHours: number;
  cultivationTierAtPlanning: number;
  enlightenmentTierAtPlanning: number;
  /** Required for spirit-technique books; optional for older non-spirit V1 contracts. */
  spiritTierAtPlanning?: number;
  bookFingerprint: string;
}

export type NpcBookStudyVerdict = 'VALID' | 'FALSE' | 'UNKNOWN' | 'CONFLICT';

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) as string;
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}

function hash(value: string): string {
  let left = 0x811c9dc5, right = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    left = Math.imul(left ^ code, 0x01000193) >>> 0;
    right = Math.imul(right ^ (code + index), 0x85ebca6b) >>> 0;
  }
  return `${left.toString(16).padStart(8, '0')}${right.toString(16).padStart(8, '0')}`;
}

function definitionFingerprint(book: Item): string {
  const definition = resolveBookAbility(book);
  return hash(stableStringify({
    bookId: book.id, bookType: book.type, grade: book.grade,
    definition: {
      id: definition.id, name: definition.name, description: definition.description,
      category: definition.category, subCategory: definition.subCategory,
      bookTier: definition.bookTier, qualityTier: definition.qualityTier,
      resourceCost: definition.resourceCost, cooldownHours: definition.cooldownHours,
      requiresCultivation: definition.requiresCultivation,
      prerequisiteAbilityIds: definition.prerequisiteAbilityIds,
      effectProfile: definition.effectProfile, damageMode: definition.damageMode,
      elementalAffinity: definition.elementalAffinity,
      minimumAptitudeTier: definition.minimumAptitudeTier,
      minimumCultivationTier: definition.minimumCultivationTier,
      requiredProfessionCategory: definition.requiredProfessionCategory,
      minimumProfessionTier: definition.minimumProfessionTier,
      minimumEnlightenmentTier: definition.minimumEnlightenmentTier,
    },
  }));
}

export function npcBookStudyGoalId(actorCharacterId: string, bookId: string): string {
  if (!actorCharacterId.trim() || !bookId.trim()) throw new Error('NPC_BOOK_STUDY_IDENTITY_INVALID');
  return `goal:npc-book-study:${hash(`${actorCharacterId}|${bookId}`)}`;
}

/** Only already-owned books that add a new ability or strictly improve mastery are candidates. */
export function resolveNpcBookStudyCandidate(
  character: Character,
  ownedBooks: readonly Item[],
  nowWorldHours: number,
  options: { checkRemainingLifespan?: boolean } = {},
): NpcBookStudyCandidate | null {
  if (!character.characterId || character.lifeStatus !== 'alive' || !Number.isFinite(nowWorldHours) || nowWorldHours < 0
    || !Array.isArray(ownedBooks)) return null;
  const skills = normalizeAbilityList(character.skills as unknown[], nowWorldHours);
  const candidates: NpcBookStudyCandidate[] = [];
  const scanBooks = ownedBooks.filter(book => book && typeof book.id === 'string' && !!book.id.trim() && isAbilityBook(book))
    .slice().sort((a, b) => a.id.localeCompare(b.id)).slice(0, NPC_BOOK_STUDY_RULESET_V1.maxBooksPerCandidateScan);
  for (const book of scanBooks) {
    if (!book || typeof book.id !== 'string' || !book.id.trim() || !isAbilityBook(book)) continue;
    try {
      const definition = resolveBookAbility(book);
      const existing = skills.find(skill => skill.id === definition.id);
      if (existing?.sourceBookIds.includes(book.id)
        || existing?.learningSources?.some(row => row.kind === 'book' && row.sourceId === book.id)) continue;
      if (existing && (existing.category !== definition.category || existing.subCategory !== definition.subCategory)) continue;
      if (existing && compareAbilityMastery(existing, { tier: definition.bookTier, potentialTier: definition.bookTier, qualityTier: definition.qualityTier }) <= 0) continue;
      const ability = toAbilityRecord({ book, definition, existing, gameTimeInHours: nowWorldHours, capabilityContext: buildTechniqueCapabilityContext(character) });
      const validation = validateAbilityLearning(ability, buildAbilityLearningContext(character, skills, true));
      if (!validation.ok) continue;
      const durationHours = definition.bookTier * BOOK_READING_RULES_V1.daysPerBookTier * 24;
      const remainingLifeHours = Math.max(0, (character.lifespanDays - character.ageInDays) * 24);
      if (options.checkRemainingLifespan !== false && Number.isFinite(remainingLifeHours) && durationHours >= remainingLifeHours) continue;
      candidates.push({
        actorCharacterId: character.characterId,
        goalId: npcBookStudyGoalId(character.characterId, book.id),
        book, ability, abilityCategory: definition.category, abilitySubCategory: definition.subCategory,
        bookTier: definition.bookTier, qualityTier: definition.qualityTier, durationHours,
        bookFingerprint: definitionFingerprint(book),
      });
    } catch { /* malformed or unsupported book data is not an executable candidate */ }
  }
  return candidates.sort((a, b) => b.bookTier - a.bookTier || b.qualityTier - a.qualityTier || a.book.id.localeCompare(b.book.id))[0] || null;
}

export function reconcileNpcBookStudyGoal(
  profile: NpcAgentProfile,
  candidate: NpcBookStudyCandidate | null,
  nowWorldHours: number,
): NpcAgentProfile {
  const prefix = 'goal:npc-book-study:';
  let goals = profile.goals.map(goal => goal.id.startsWith(prefix) && goal.status === 'active'
    && (!candidate || goal.id !== candidate.goalId) ? { ...goal, status: 'abandoned' as const } : goal);
  if (!candidate) return goals === profile.goals ? profile : { ...profile, goals };
  const existingIndex = goals.findIndex(goal => goal.id === candidate.goalId);
  const nextGoal: NpcGoalRecord = {
    id: candidate.goalId, type: 'improve_ability',
    description: `研修已持有书籍《${candidate.ability.name}》`, priority: 71,
    status: 'active', createdAtHours: existingIndex >= 0 ? goals[existingIndex].createdAtHours : nowWorldHours,
    targetId: candidate.book.id,
  };
  if (existingIndex >= 0) {
    goals = goals.map((goal, index) => index === existingIndex ? nextGoal : goal);
  } else {
    if (goals.length >= 32) {
      const inactiveIndex = goals.findIndex(goal => goal.status !== 'active');
      if (inactiveIndex >= 0) goals = goals.filter((_, index) => index !== inactiveIndex);
    }
    if (goals.length < 32) goals = [...goals, nextGoal];
  }
  return { ...profile, goals };
}

export function createNpcBookStudyGoalContract(
  character: Character,
  goalId: string,
  book: Item,
  createdAtWorldHours: number,
): NpcBookStudyGoalContract | null {
  const candidate = resolveNpcBookStudyCandidate(character, [book], createdAtWorldHours);
  if (!candidate || candidate.goalId !== goalId) return null;
  const cultivationTier = character.combatStats.cultivationLevel.tier;
  const enlightenmentTier = character.combatStats.enlightenment.tier;
  const spiritTier = candidate.abilityCategory === 'spirit_technique'
    ? character.combatStats.spirit?.tier : undefined;
  const identity = `${character.characterId}|${goalId}|${book.id}|${createdAtWorldHours}|${candidate.bookFingerprint}|${candidate.bookTier}|${candidate.qualityTier}${spiritTier !== undefined ? `|${spiritTier}` : ''}`;
  return {
    schemaVersion: 1, ruleId: NPC_BOOK_STUDY_RULESET_V1.id,
    contractId: `npc.book-study.contract:${hash(identity)}`,
    actorCharacterId: character.characterId!, goalId, bookId: book.id, bookType: book.type,
    abilityId: candidate.ability.id, abilityCategory: candidate.abilityCategory,
    abilitySubCategory: candidate.abilitySubCategory, bookTier: candidate.bookTier,
    qualityTier: candidate.qualityTier, durationHours: candidate.durationHours,
    createdAtWorldHours, dueAtWorldHours: createdAtWorldHours + candidate.durationHours,
    cultivationTierAtPlanning: cultivationTier, enlightenmentTierAtPlanning: enlightenmentTier,
    ...(Number.isInteger(spiritTier) ? { spiritTierAtPlanning: Number(spiritTier) } : {}),
    bookFingerprint: candidate.bookFingerprint,
  };
}

export function validateNpcBookStudyGoalContract(
  character: Character | undefined,
  raw: unknown,
  ownedBooks: readonly Item[],
  nowWorldHours: number,
): { ok: true; state: 'VALID'; contract: NpcBookStudyGoalContract; book: Item } | { ok: false; state: Exclude<NpcBookStudyVerdict, 'VALID'>; reason: string } {
  if (!character) return { ok: false, state: 'UNKNOWN', reason: 'NPC_BOOK_STUDY_ACTOR_UNKNOWN' };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, state: 'FALSE', reason: 'NPC_BOOK_STUDY_CONTRACT_INVALID' };
  const value = raw as Partial<NpcBookStudyGoalContract>;
  if (value.schemaVersion !== 1 || value.ruleId !== NPC_BOOK_STUDY_RULESET_V1.id
    || value.actorCharacterId !== character.characterId || typeof value.goalId !== 'string' || !value.goalId.trim()
    || typeof value.bookId !== 'string' || !value.bookId.trim() || typeof value.bookType !== 'string'
    || typeof value.abilityId !== 'string' || !value.abilityId.trim() || typeof value.abilityCategory !== 'string' || !value.abilityCategory.trim()
    || typeof value.abilitySubCategory !== 'string' || !value.abilitySubCategory.trim() || !Number.isSafeInteger(value.bookTier) || Number(value.bookTier) < 1 || Number(value.bookTier) > 12
    || !Number.isSafeInteger(value.qualityTier) || Number(value.qualityTier) < 1 || Number(value.qualityTier) > 5
    || !Number.isSafeInteger(value.durationHours) || Number(value.durationHours) !== Number(value.bookTier) * BOOK_READING_RULES_V1.daysPerBookTier * 24
    || !Number.isFinite(value.createdAtWorldHours) || Number(value.createdAtWorldHours) < 0
    || !Number.isFinite(value.dueAtWorldHours) || Number(value.dueAtWorldHours) !== Number(value.createdAtWorldHours) + Number(value.durationHours)
    || !Number.isSafeInteger(value.cultivationTierAtPlanning) || Number(value.cultivationTierAtPlanning) < 0 || Number(value.cultivationTierAtPlanning) > 12
    || !Number.isSafeInteger(value.enlightenmentTierAtPlanning) || Number(value.enlightenmentTierAtPlanning) < 0 || Number(value.enlightenmentTierAtPlanning) > 12
    || (value.spiritTierAtPlanning !== undefined && (!Number.isSafeInteger(value.spiritTierAtPlanning)
      || Number(value.spiritTierAtPlanning) < 0 || Number(value.spiritTierAtPlanning) > 12))
    || value.abilityCategory === 'spirit_technique' && !Number.isSafeInteger(value.spiritTierAtPlanning)
    || typeof value.bookFingerprint !== 'string' || !/^[0-9a-f]{16}$/.test(value.bookFingerprint)
    || typeof value.contractId !== 'string' || !/^npc\.book-study\.contract:[0-9a-f]{16}$/.test(value.contractId)
    || !Number.isFinite(nowWorldHours) || nowWorldHours < 0) {
    return { ok: false, state: 'FALSE', reason: 'NPC_BOOK_STUDY_IDENTITY_OR_TASK_CONTRACT_INVALID' };
  }
  const identity = value.spiritTierAtPlanning === undefined
    ? `${value.actorCharacterId}|${value.goalId}|${value.bookId}|${value.createdAtWorldHours}|${value.bookFingerprint}|${value.bookTier}|${value.qualityTier}`
    : `${value.actorCharacterId}|${value.goalId}|${value.bookId}|${value.createdAtWorldHours}|${value.bookFingerprint}|${value.bookTier}|${value.qualityTier}|${value.spiritTierAtPlanning}`;
  if (value.contractId !== `npc.book-study.contract:${hash(identity)}`
    || value.goalId !== npcBookStudyGoalId(value.actorCharacterId as string, value.bookId as string)) {
    return { ok: false, state: 'CONFLICT', reason: 'NPC_BOOK_STUDY_STABLE_IDENTITY_MISMATCH' };
  }
  if (nowWorldHours < Number(value.dueAtWorldHours)) return { ok: false, state: 'UNKNOWN', reason: 'NPC_BOOK_STUDY_NOT_DUE' };
  if (character.lifeStatus !== 'alive') return { ok: false, state: 'FALSE', reason: 'NPC_BOOK_STUDY_ACTOR_NOT_ALIVE' };
  const goal = character.npcAgent?.goals?.find(row => row.id === value.goalId);
  if (!goal || goal.type !== 'improve_ability' || goal.status !== 'active' || goal.targetId !== value.bookId) {
    return { ok: false, state: 'CONFLICT', reason: 'NPC_BOOK_STUDY_GOAL_NO_LONGER_ACTIVE' };
  }
  const matches = ownedBooks.filter(book => book?.id === value.bookId);
  if (matches.length === 0) return { ok: false, state: 'FALSE', reason: 'NPC_BOOK_STUDY_BOOK_NOT_OWNED' };
  if (matches.length !== 1) return { ok: false, state: 'CONFLICT', reason: 'NPC_BOOK_STUDY_BOOK_OWNERSHIP_AMBIGUOUS' };
  const book = matches[0];
  let fingerprint: string;
  try { fingerprint = definitionFingerprint(book); }
  catch { return { ok: false, state: 'CONFLICT', reason: 'NPC_BOOK_STUDY_BOOK_DEFINITION_INVALID' }; }
  if (book.type !== value.bookType || fingerprint !== value.bookFingerprint) {
    return { ok: false, state: 'CONFLICT', reason: 'NPC_BOOK_STUDY_BOOK_SNAPSHOT_STALE' };
  }
  if (character.combatStats.cultivationLevel.tier !== value.cultivationTierAtPlanning
    || character.combatStats.enlightenment.tier !== value.enlightenmentTierAtPlanning
    || value.spiritTierAtPlanning !== undefined
      && character.combatStats.spirit?.tier !== value.spiritTierAtPlanning) {
    return { ok: false, state: 'CONFLICT', reason: 'NPC_BOOK_STUDY_ACTOR_QUALIFICATION_SNAPSHOT_STALE' };
  }
  const candidate = resolveNpcBookStudyCandidate(character, [book], nowWorldHours, { checkRemainingLifespan: false });
  if (!candidate || candidate.ability.id !== value.abilityId || candidate.abilityCategory !== value.abilityCategory
    || candidate.abilitySubCategory !== value.abilitySubCategory || candidate.bookTier !== value.bookTier
    || candidate.qualityTier !== value.qualityTier || candidate.durationHours !== value.durationHours) {
    return { ok: false, state: 'CONFLICT', reason: 'NPC_BOOK_STUDY_CANDIDATE_NO_LONGER_ELIGIBLE' };
  }
  return { ok: true, state: 'VALID', contract: value as NpcBookStudyGoalContract, book };
}

export function createNpcBookStudyTaskIdentity(actorCharacterId: string, goalId: string, tickId: string): { taskId: string; idempotencyKey: string } {
  const identity = `${actorCharacterId}|${goalId}|${tickId}`;
  const key = hash(identity);
  return { taskId: `npc.book-study:${key}`, idempotencyKey: `npc.book-study:${key}` };
}
