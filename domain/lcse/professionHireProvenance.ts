import { MAX_PROGRESSION_TIER, MIN_PROGRESSION_TIER } from '../../domain/numericRulePack';
import type { LcseOperationRun } from './persistence';
import type { PersistedProvenanceBinding } from './persistedProvenance';
import type { DomainEvent } from '../domainEvent';
import { assertWorldTextAllowed } from '../worldContentPolicy';

function isNonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function fitsDomainEventSummary(value: unknown, depth = 0): boolean {
  if (depth > 5) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.length <= 500;
  if (Array.isArray(value)) return value.length <= 50 && value.every(row => fitsDomainEventSummary(row, depth + 1));
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.length <= 80 && entries.every(([key, row]) => key.length <= 500 && fitsDomainEventSummary(row, depth + 1));
  }
  return false;
}

function normalizeScheduleForCommandSummary(value: unknown): unknown | null {
  if (value === undefined || value === null) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !Array.isArray((value as Record<string, unknown>).blocks)) return null;
  const schedule = value as Record<string, unknown>;
  const blocks = schedule.blocks as unknown[];
  if (blocks.length > 50) return null;
  const normalized = blocks.map(block => {
    if (!block || typeof block !== 'object' || Array.isArray(block)) return null;
    const row = block as Record<string, unknown>;
    if (!Array.isArray(row.daysOfWeek) || row.daysOfWeek.length < 1 || row.daysOfWeek.length > 7
      || row.daysOfWeek.some(day => !Number.isInteger(day) || Number(day) < 0 || Number(day) > 6)
      || new Set(row.daysOfWeek).size !== row.daysOfWeek.length
      || !Number.isInteger(row.startHour) || Number(row.startHour) < 0 || Number(row.startHour) > 23
      || !Number.isInteger(row.endHour) || Number(row.endHour) < 0 || Number(row.endHour) > 24
      || row.startHour === row.endHour) return null;
    try {
      return { ...row, activity: assertWorldTextAllowed(String(row.activity || '工作'), '岗位排班活动') };
    } catch { return null; }
  });
  if (normalized.some(row => row === null)) return null;
  const result = { ...schedule, blocks: normalized };
  return fitsDomainEventSummary(result) ? result : null;
}

/** Domain binding for profession.hire. The generic Resolver remains domain-neutral. */
export function createProfessionHireProvenanceBinding(run: LcseOperationRun): PersistedProvenanceBinding | null {
  if (run.operationType !== 'profession.hire' || !run.requestInput || typeof run.requestInput !== 'object') return null;
  const input = run.requestInput as Record<string, unknown>;
  const requiredText = ['contractId', 'characterId', 'factionId', 'skillId', 'positionName', 'description',
    'requiredSkillCategory', 'requiredSkillSubCategory'] as const;
  if (requiredText.some(key => !isNonEmpty(input[key]))
    || !Number.isSafeInteger(input.annualSalary) || Number(input.annualSalary) < 0
    || !Number.isInteger(input.tier) || Number(input.tier) < MIN_PROGRESSION_TIER || Number(input.tier) > MAX_PROGRESSION_TIER) return null;
  const contractId = input.contractId as string;
  const characterId = input.characterId as string;
  let normalizedPositionName: string;
  let normalizedDescription: string;
  try {
    normalizedPositionName = assertWorldTextAllowed((input.positionName as string).trim(), '岗位名称');
    normalizedDescription = assertWorldTextAllowed((input.description as string).trim(), '岗位说明');
  } catch { return null; }
  const expectedParameters: Record<string, unknown> = {
    contractId,
    factionId: input.factionId,
    skillId: input.skillId,
    requiredSkillCategory: input.requiredSkillCategory,
    requiredSkillSubCategory: input.requiredSkillSubCategory,
    jobOpeningId: isNonEmpty(input.jobOpeningId) ? input.jobOpeningId : null,
    tier: input.tier,
    annualSalary: input.annualSalary,
    positionName: normalizedPositionName,
    description: normalizedDescription,
  };
  if (input.schedule !== undefined && input.schedule !== null) {
    const normalizedSchedule = normalizeScheduleForCommandSummary(input.schedule);
    if (normalizedSchedule === null) return null;
    expectedParameters.schedule = normalizedSchedule;
  }
  if (!fitsDomainEventSummary(expectedParameters) || run.actorId !== characterId) return null;
  return {
    policyRef: 'profession.hire.persisted-provenance',
    policyVersion: '1.0.0',
    operationType: 'profession.hire',
    commandType: 'profession.hire',
    commandId: `profession-hire:${contractId}`,
    origin: 'profession:hire',
    actorId: characterId,
    targetId: characterId,
    expectedParameters,
    expectedReceiptId: (event: DomainEvent) => `receipt:${event.eventId}`,
    matchesRunCommand: candidate => candidate.operationType === 'profession.hire'
      && candidate.requestInput?.contractId === contractId,
    expectedReadback: [
      { predicateRefId: 'hire.result.profession-active', sourceRef: `character-store:${characterId}`,
        scope: `profession.hire:${contractId}:hire.result.profession-active`, owner: 'game', sourceVersionPolicy: 'ENTITY_SNAPSHOT_INCREMENT',
        sourceStructureId: characterId, entityVersionIncrement: 1 },
      { predicateRefId: 'hire.result.faction-member', sourceRef: `world-store:faction:${String(input.factionId)}`,
        scope: `profession.hire:${contractId}:hire.result.faction-member`, owner: 'game', sourceVersionPolicy: 'WORLD_REPORT_VERSION' },
      { predicateRefId: 'hire.result.faction-enrollment', sourceRef: `world-store:faction:${String(input.factionId)}:enrollments`,
        scope: `profession.hire:${contractId}:hire.result.faction-enrollment`, owner: 'game', sourceVersionPolicy: 'WORLD_REPORT_VERSION' },
      { predicateRefId: 'hire.result.opening-capacity-decremented', sourceRef: `world-store:job-opening:${String(input.jobOpeningId)}`,
        scope: `profession.hire:${contractId}:hire.result.opening-capacity-decremented`, owner: 'game', sourceVersionPolicy: 'WORLD_REPORT_VERSION' },
    ],
    requireTransactionId: true,
  };
}
