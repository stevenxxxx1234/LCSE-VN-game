import { allWorldFactions } from '../../domain/worldTerritory';
import type { Character, Country } from '../../types';
import type { FactionJobOpening } from '../v215ModelExtensions';
import type { LcseOperationRequest } from './adapter';
import { useCharacterStore } from '../../stores/useCharacterStore';
import { useGameStore } from '../../stores/useGameStore';
import { useWorldStore } from '../../stores/useWorldStore';
import { professionHireLcseAdapter, PROFESSION_HIRE_OPERATION } from './professionHireAdapter';
import { evaluateProfessionHireUnifiedDomainShadow } from './professionHireKernelBridge';
import {
  captureProfessionHireAdapterShadow,
  parseProfessionHireShadowInput,
  runProfessionHireShadow,
  type ProfessionHireFrozenSource,
  type ProfessionHireShadowAdapterPort,
} from './professionHireShadow';

function locateFactions(countries: readonly Country[], factionId: string) {
  return allWorldFactions(countries).filter(row => row.id === factionId);
}

function projectProfessions(character: Character) {
  return (character.professions || []).map(row => ({
    id: row.id,
    annualSalary: row.annualSalary,
    ...(row.employerFactionId !== undefined ? { employerFactionId: row.employerFactionId } : {}),
    ...(row.contractStatus !== undefined ? { contractStatus: row.contractStatus } : {}),
  }));
}

function projectSkill(skill: Character['skills'][number]) {
  const fields = skill as Character['skills'][number] & { category?: string; subCategory?: string };
  return {
    id: fields.id, tier: fields.tier, type: fields.type,
    ...(fields.category !== undefined ? { category: fields.category } : {}),
    ...(fields.subCategory !== undefined ? { subCategory: fields.subCategory } : {}),
  };
}

function professionHireReadOnlyAdapterPort(): ProfessionHireShadowAdapterPort {
  const adapter = professionHireLcseAdapter;
  return {
    adapterVersion: adapter.adapterVersion,
    createContracts: request => adapter.createContracts(request),
    prepare: (request, contracts) => adapter.prepare(request, contracts),
    independentCheck: (prepared, request) => adapter.independentCheck(prepared, request),
  };
}

/**
 * Captures the minimum read-only Store projection required by the profession.hire
 * evaluator. It deliberately does not invoke hireCharacterToFaction or any writer.
 */
export function captureProfessionHireFrozenStoreSource(request: LcseOperationRequest): ProfessionHireFrozenSource {
  if (request.operationType !== PROFESSION_HIRE_OPERATION) throw new Error('PROFESSION_HIRE_SHADOW_OPERATION_MISMATCH');
  const input = parseProfessionHireShadowInput(request.input);
  const characterStore = useCharacterStore.getState();
  const allCharacters = characterStore.getAllCharacters();
  const characters = allCharacters.filter(row => row.characterId === input.characterId);
  if (characters.length !== 1) throw new Error(characters.length ? 'LCSE_HIRE_CHARACTER_ID_AMBIGUOUS' : 'LCSE_HIRE_CHARACTER_NOT_FOUND');
  const character = characters[0];
  const skills = (character.skills || []).filter(row => row.id === input.skillId);
  if (skills.length !== 1) throw new Error(skills.length ? 'LCSE_HIRE_SKILL_ID_AMBIGUOUS' : 'LCSE_HIRE_SKILL_NOT_FOUND');
  const factions = locateFactions(useWorldStore.getState().countries || [], input.factionId);
  if (factions.length !== 1) throw new Error(factions.length ? 'LCSE_HIRE_FACTION_ID_AMBIGUOUS' : 'LCSE_HIRE_FACTION_NOT_FOUND');
  const faction = factions[0];
  const openings = (faction.jobOpenings || []).filter(row => row.id === input.jobOpeningId);
  if (openings.length !== 1) throw new Error(openings.length ? 'LCSE_HIRE_OPENING_ID_AMBIGUOUS' : 'LCSE_HIRE_OPENING_NOT_FOUND');
  const opening = openings[0];
  // The requested character was selected by this exact stable ID above;
  // use the validated command identity rather than propagating an optional legacy field.
  const payrollCharacters = allCharacters.flatMap(row => {
    if (!row.characterId) {
      const hasActiveEmployerContract = (row.professions || []).some(profession =>
        profession.contractStatus === 'active' && !!profession.employerFactionId);
      if (hasActiveEmployerContract) throw new Error('LCSE_HIRE_PAYROLL_CHARACTER_ID_MISSING');
      return [];
    }
    return [{ characterId: row.characterId, professions: projectProfessions(row) }];
  });
  const game = useGameStore.getState();
  const protagonist = characterStore.getProtagonist();
  return {
    schemaVersion: 1,
    worldVersion: game.worldVersion || 0,
    worldTime: game.gameTimeInHours || 0,
    currentProtagonistCharacterId: protagonist?.characterId ?? null,
    characterMatchCount: characters.length,
    factionMatchCount: factions.length,
    openingMatchCount: openings.length,
    skillMatchCount: skills.length,
    character: {
      characterId: input.characterId,
      lifeStatus: typeof (character as Character & { lifeStatus?: unknown }).lifeStatus === 'string'
        ? (character as Character & { lifeStatus: string }).lifeStatus : null,
      entityVersion: character.entityVersion ?? 0,
      cultivationTier: Number.isInteger(character.combatStats?.cultivationLevel?.tier)
        ? character.combatStats.cultivationLevel.tier : null,
      professions: projectProfessions(character),
      skillIds: (character.skills || []).map(row => row.id),
    },
    skill: projectSkill(skills[0]),
    faction: {
      id: faction.id,
      tier: faction.tier,
      employerBalance: faction.assets?.currency ?? 0,
      memberCharacterIds: [...(faction.memberCharacterIds || [])],
      enrollmentCharacterIds: (faction.enrollments || []).map(row => row.characterId),
    },
    opening: structuredClone(opening),
    payrollCharacters,
  };
}

/**
 * Production-bound read-only capture. The adapter port supplied here exposes only
 * createContracts/prepare/independentCheck to the core Shadow function; execute,
 * readback, recovery and Permit methods are not reachable through this entrypoint.
 */
export async function captureLiveProfessionHireShadow(request: LcseOperationRequest) {
  return captureProfessionHireAdapterShadow(request, professionHireReadOnlyAdapterPort(), captureProfessionHireFrozenStoreSource);
}

/** Fixed-order live shadow: real Adapter read-only capture followed by pure evaluator. */
export async function runLiveProfessionHireShadow(request: LcseOperationRequest) {
  const result = await runProfessionHireShadow(request, professionHireReadOnlyAdapterPort(), captureProfessionHireFrozenStoreSource);
  const unifiedDomainOperation = evaluateProfessionHireUnifiedDomainShadow(result.capture, result.evaluation);
  return { ...result, unifiedDomainOperation };
}
