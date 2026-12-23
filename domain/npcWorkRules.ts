import type { Character, NpcScheduleBlock, Profession } from '../types';
import { validateNpcWeeklySchedule } from './worldScheduler';
import { isProfessionLinkedToSkill, validateProfessionRoleSkill, type ProfessionSkillProjection } from './professionRules';
import './v214ModelExtensions';

/**
 * V20.71 work-shift evidence gate. This deliberately resolves only a scheduled,
 * contract-bound work presence candidate; it does not claim production, sales,
 * service delivery, or wage settlement.
 */
export const NPC_WORK_RULESET_V1 = Object.freeze({
  id: 'npc-work-shift-v1',
  version: 1,
  acceptedActivityLabels: ['work', '工作', '工作班次'] as const,
  maxContractsPerActor: 1,
  maxActionsPerTick: 32,
} as const);

export interface NpcWorkShiftContract {
  schemaVersion: 1;
  ruleId: typeof NPC_WORK_RULESET_V1.id;
  contractId: string;
  actorCharacterId: string;
  professionId: string;
  employerFactionId: string;
  jobOpeningId: string;
  linkedSkillId: string;
  linkedSkillCategory: string;
  linkedSkillSubCategory: string;
  shiftStartWorldHours: number;
  shiftEndWorldHours: number;
  location: { countryName: string; cityName: string };
  snapshotFingerprint: string;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function sameLocation(a: unknown, b: unknown): boolean {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
  return text(left.countryName) !== null && text(left.cityName) !== null
    && text(left.countryName) === text(right.countryName)
    && text(left.cityName) === text(right.cityName);
}

function activeShift(profession: Profession, worldHour: number): { block: NpcScheduleBlock; start: number; end: number } | null {
  const schedule = profession.schedule;
  if (!schedule || !validateNpcWeeklySchedule(schedule).ok) return null;
  const blocks = (schedule as { blocks: NpcScheduleBlock[] }).blocks;
  const day = Math.floor(worldHour / 24) % 7;
  const hour = worldHour % 24;
  const matches = blocks.flatMap(block => {
    if (!NPC_WORK_RULESET_V1.acceptedActivityLabels.includes(block.activity.trim().toLocaleLowerCase() as typeof NPC_WORK_RULESET_V1.acceptedActivityLabels[number])) return [];
    const startsToday = block.daysOfWeek.includes(day);
    const previousDay = (day + 6) % 7;
    const overnight = block.endHour < block.startHour;
    const active = overnight
      ? (startsToday && hour >= block.startHour) || (block.daysOfWeek.includes(previousDay) && hour < block.endHour)
      : startsToday && hour >= block.startHour && hour < block.endHour;
    if (!active || !block.location) return [];
    const startDay = overnight && hour < block.endHour ? day - 1 : day;
    const start = (Math.floor(worldHour / 24) + (startDay === day ? 0 : -1)) * 24 + block.startHour;
    const end = start + (overnight ? (24 - block.startHour + block.endHour) : block.endHour - block.startHour);
    if (start < 0 || end <= start) return [];
    return [{ block, start, end }];
  });
  if (matches.length !== 1) return null;
  return matches[0];
}

function fingerprint(value: unknown): string {
  const source = JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

export function resolveNpcWorkShiftContract(character: Character, worldHour: number): NpcWorkShiftContract | null {
  if (!character?.characterId || character.lifeStatus !== 'alive' || !Number.isFinite(worldHour) || worldHour < 0) return null;
  const contracts = (character.professions || []).filter(row => row.contractStatus !== 'terminated');
  // Multiple simultaneous contracts need explicit multi-job arbitration; do not guess.
  if (contracts.length !== 1) return null;
  const profession = contracts[0];
  const professionId = text(profession.id), employerFactionId = text(profession.employerFactionId);
  const jobOpeningId = text(profession.jobOpeningId), linkedSkillId = text(profession.linkedSkillId);
  const linkedSkillCategory = text(profession.linkedSkillCategory), linkedSkillSubCategory = text(profession.linkedSkillSubCategory);
  if (!professionId || !employerFactionId || !jobOpeningId || !linkedSkillId || !linkedSkillCategory || !linkedSkillSubCategory) return null;
  const skillMatches = (character.skills || []).filter(skill => skill.id === linkedSkillId);
  if (skillMatches.length !== 1) return null;
  const skill = skillMatches[0] as ProfessionSkillProjection;
  if (!isProfessionLinkedToSkill(profession, skill)) return null;
  const qualification = validateProfessionRoleSkill({ skill, minimumTier: profession.tier,
    requiredCategory: linkedSkillCategory, requiredSubCategory: linkedSkillSubCategory,
    characterCultivationTier: character.combatStats?.cultivationLevel?.tier ?? -1 });
  if (!qualification.ok) return null;
  const shift = activeShift(profession, worldHour);
  if (!shift || !sameLocation(character.location, shift.block.location)) return null;
  const snapshot = { actor: character.characterId, profession, skill: { id: skill.id, tier: skill.tier, type: skill.type,
    category: skill.category, subCategory: skill.subCategory }, shiftStart: shift.start, shiftEnd: shift.end,
    location: shift.block.location };
  return {
    schemaVersion: 1, ruleId: NPC_WORK_RULESET_V1.id,
    contractId: `npc.work.shift:${character.characterId}:${professionId}:${shift.start}`,
    actorCharacterId: character.characterId, professionId, employerFactionId, jobOpeningId,
    linkedSkillId, linkedSkillCategory, linkedSkillSubCategory,
    shiftStartWorldHours: shift.start, shiftEndWorldHours: shift.end,
    location: { countryName: shift.block.location!.countryName.trim(), cityName: shift.block.location!.cityName.trim() },
    snapshotFingerprint: fingerprint(snapshot),
  };
}

export function validateNpcWorkShiftContract(
  character: Character | undefined,
  contract: unknown,
  worldHour: number,
): { ok: true; contract: NpcWorkShiftContract } | { ok: false; state: 'UNKNOWN' | 'FALSE' | 'CONFLICT'; reason: string } {
  if (!character) return { ok: false, state: 'UNKNOWN', reason: 'NPC_WORK_ACTOR_UNKNOWN' };
  if (!contract || typeof contract !== 'object' || Array.isArray(contract)) return { ok: false, state: 'FALSE', reason: 'NPC_WORK_CONTRACT_INVALID' };
  const current = resolveNpcWorkShiftContract(character, worldHour);
  if (!current) return { ok: false, state: 'FALSE', reason: 'NPC_WORK_SHIFT_NOT_ELIGIBLE' };
  const supplied = contract as Partial<NpcWorkShiftContract>;
  if (supplied.schemaVersion !== 1 || supplied.ruleId !== NPC_WORK_RULESET_V1.id
    || supplied.actorCharacterId !== character.characterId || supplied.contractId !== current.contractId
    || supplied.snapshotFingerprint !== current.snapshotFingerprint
    || supplied.professionId !== current.professionId || supplied.employerFactionId !== current.employerFactionId
    || supplied.jobOpeningId !== current.jobOpeningId || supplied.linkedSkillId !== current.linkedSkillId
    || supplied.shiftStartWorldHours !== current.shiftStartWorldHours || supplied.shiftEndWorldHours !== current.shiftEndWorldHours) {
    return { ok: false, state: 'CONFLICT', reason: 'NPC_WORK_CONTRACT_STALE_OR_CONFLICTING' };
  }
  return { ok: true, contract: current };
}

/** Stable semantic identity: one attendance fact per actor and scheduled shift. */
export function createNpcWorkShiftCommandIdentity(contract: NpcWorkShiftContract): { commandId: string; taskId: string } {
  if (!contract?.actorCharacterId?.trim() || !contract.contractId?.trim()) throw new Error('NPC_WORK_SHIFT_IDENTITY_INVALID');
  const taskId = `npc.work.shift:${contract.contractId}`;
  return { taskId, commandId: `npc.work.command:${contract.contractId}` };
}

/** Deterministic rotating admission for bounded work execution; input order is already priority/ID sorted. */
export function selectNpcWorkShiftCandidates<T extends { contract: { actorCharacterId: string } }>(
  candidates: readonly T[], worldHour: number, maxActions = NPC_WORK_RULESET_V1.maxActionsPerTick,
): T[] {
  if (!Number.isFinite(worldHour) || worldHour < 0 || !Number.isSafeInteger(maxActions) || maxActions <= 0 || !candidates.length) return [];
  const limit = Math.min(maxActions, candidates.length);
  if (candidates.length <= limit) return [...candidates];
  const rotation = Math.floor(worldHour) % candidates.length;
  return [...candidates.slice(rotation), ...candidates.slice(0, rotation)].slice(0, limit);
}
