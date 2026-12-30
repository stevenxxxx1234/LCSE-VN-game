import type { Character, Country, Faction } from '../types';
import './v213ModelExtensions';
import { normalizeWorldGraphIds } from './worldGraphRules';
import { allWorldFactions } from './worldTerritory';

export type FactionOrganizationNodeKind =
  | 'independent'
  | 'headquarters'
  | 'branch'
  | 'subsidiary'
  | 'division';
export type FactionOrganizationControlMode =
  | 'none'
  | 'operational'
  | 'governance'
  | 'full'
  | 'shared';

export interface FactionOrganizationEquityHolding {
  holderKind: 'faction' | 'character';
  holderId: string;
  /** Basis points: 1 = 0.01%, 10,000 = 100%. */
  shareBasisPoints: number;
}

export interface FactionOrganizationStructureV1 {
  schemaVersion: 1;
  nodeKind: FactionOrganizationNodeKind;
  /** Organizational hierarchy only; not a geographic parentRegionId. */
  parentFactionId?: string;
  /** Explicit command/control authority, independent from parent hierarchy and equity. */
  controlMode: FactionOrganizationControlMode;
  controllerFactionIds: string[];
  /** Equity/ownership ledger; never derives controlMode or controllerFactionIds. */
  equityHoldings: FactionOrganizationEquityHolding[];
}

export function createDefaultFactionOrganizationStructure(
  nodeKind: FactionOrganizationNodeKind = 'headquarters',
): FactionOrganizationStructureV1 {
  return {
    schemaVersion: 1,
    nodeKind,
    ...(nodeKind === 'independent' || nodeKind === 'headquarters' ? {} : { parentFactionId: '' }),
    controlMode: 'none',
    controllerFactionIds: [],
    equityHoldings: [],
  };
}

export function cloneFactionOrganizationStructure(
  value: FactionOrganizationStructureV1,
): FactionOrganizationStructureV1 {
  return {
    ...value,
    controllerFactionIds: [...value.controllerFactionIds],
    equityHoldings: value.equityHoldings.map(row => ({ ...row })),
  };
}

export interface FactionOrganizationStructureValidation {
  ok: boolean;
  errors: string[];
  factionCount: number;
  structureCount: number;
}

const ID_PATTERN = /^[a-zA-Z0-9:._-]{3,180}$/;
const NODE_KINDS: readonly FactionOrganizationNodeKind[] = [
  'independent', 'headquarters', 'branch', 'subsidiary', 'division',
];
const CONTROL_MODES: readonly FactionOrganizationControlMode[] = [
  'none', 'operational', 'governance', 'full', 'shared',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function collectFactionMap(worldCountries: readonly Country[]): Map<string, Faction> {
  const map = new Map<string, Faction>();
  for (const row of allWorldFactions(worldCountries)) {
    if (!row.id || map.has(row.id)) throw new Error('FACTION_ORGANIZATION_DUPLICATE_FACTION_ID');
    map.set(row.id, row);
  }
  return map;
}

function findCycle(graph: Map<string, string[]>): string[] | undefined {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];
  const visit = (id: string): string[] | undefined => {
    if (visiting.has(id)) {
      const start = stack.indexOf(id);
      return [...stack.slice(start), id];
    }
    if (visited.has(id)) return undefined;
    visiting.add(id);
    stack.push(id);
    for (const next of graph.get(id) || []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    stack.pop();
    visiting.delete(id);
    visited.add(id);
    return undefined;
  };
  for (const id of graph.keys()) {
    const cycle = visit(id);
    if (cycle) return cycle;
  }
  return undefined;
}

function validateStructure(faction: Faction, factionMap: Map<string, Faction>): string[] {
  const value = (faction as Faction & { organizationStructure?: unknown }).organizationStructure;
  if (value === undefined) return [];
  if (!isRecord(value) || value.schemaVersion !== 1
    || Object.keys(value).some(key => ![
      'schemaVersion', 'nodeKind', 'parentFactionId', 'controlMode', 'controllerFactionIds', 'equityHoldings',
    ].includes(key))
    || !NODE_KINDS.includes(value.nodeKind as FactionOrganizationNodeKind)
    || !CONTROL_MODES.includes(value.controlMode as FactionOrganizationControlMode)
    || !Array.isArray(value.controllerFactionIds)
    || !Array.isArray(value.equityHoldings)) {
    return ['FACTION_ORGANIZATION_STRUCTURE_INVALID'];
  }

  const row = value as unknown as FactionOrganizationStructureV1;
  const errors: string[] = [];
  const isRoot = row.nodeKind === 'independent' || row.nodeKind === 'headquarters';
  if (isRoot && row.parentFactionId !== undefined) errors.push('FACTION_ORGANIZATION_ROOT_HAS_PARENT');
  if (!isRoot && (!row.parentFactionId || !ID_PATTERN.test(row.parentFactionId))) {
    errors.push('FACTION_ORGANIZATION_CHILD_PARENT_REQUIRED');
  }
  if (row.parentFactionId === faction.id) errors.push('FACTION_ORGANIZATION_SELF_PARENT');
  if (row.parentFactionId && !factionMap.has(row.parentFactionId)) errors.push('FACTION_ORGANIZATION_PARENT_NOT_FOUND');
  if (row.parentFactionId && factionMap.has(row.parentFactionId)) {
    const parentStructure = (factionMap.get(row.parentFactionId) as Faction & { organizationStructure?: FactionOrganizationStructureV1 }).organizationStructure;
    if (!parentStructure) errors.push('FACTION_ORGANIZATION_PARENT_STRUCTURE_NOT_CONFIGURED');
    if (row.nodeKind === 'branch'
      && !['headquarters', 'branch', 'subsidiary'].includes(String(parentStructure?.nodeKind))) {
      errors.push('FACTION_ORGANIZATION_BRANCH_PARENT_MUST_BE_HEADQUARTERS_BRANCH_OR_SUBSIDIARY');
    }
    if (row.nodeKind === 'division'
      && !['headquarters', 'branch', 'subsidiary'].includes(String(parentStructure?.nodeKind))) {
      errors.push('FACTION_ORGANIZATION_DIVISION_PARENT_MUST_BE_HEADQUARTERS_BRANCH_OR_SUBSIDIARY');
    }
  }

  const controllers = new Set<string>();
  for (const id of row.controllerFactionIds) {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) errors.push('FACTION_ORGANIZATION_CONTROLLER_ID_INVALID');
    else if (id === faction.id) errors.push('FACTION_ORGANIZATION_SELF_CONTROL');
    else if (!factionMap.has(id)) errors.push('FACTION_ORGANIZATION_CONTROLLER_NOT_FOUND');
    if (typeof id === 'string' && controllers.has(id)) errors.push('FACTION_ORGANIZATION_CONTROLLER_DUPLICATE');
    if (typeof id === 'string') controllers.add(id);
  }
  if (row.controlMode === 'none' && row.controllerFactionIds.length) {
    errors.push('FACTION_ORGANIZATION_CONTROL_NONE_HAS_CONTROLLERS');
  }
  if (row.controlMode !== 'none' && !row.controllerFactionIds.length) {
    errors.push('FACTION_ORGANIZATION_CONTROL_MODE_REQUIRES_CONTROLLER');
  }
  if (row.nodeKind === 'branch') {
    if (!row.parentFactionId || !row.controllerFactionIds.includes(row.parentFactionId)
      || !['operational', 'full', 'shared'].includes(row.controlMode)) {
      errors.push('FACTION_ORGANIZATION_BRANCH_REQUIRES_PARENT_OPERATIONAL_CONTROL');
    }
    if (row.equityHoldings.length) errors.push('FACTION_ORGANIZATION_BRANCH_CANNOT_ISSUE_EQUITY');
  }
  if (row.nodeKind === 'division' && row.equityHoldings.length) {
    errors.push('FACTION_ORGANIZATION_DIVISION_CANNOT_ISSUE_EQUITY');
  }

  const holders = new Set<string>();
  let totalShares = 0;
  for (const holding of row.equityHoldings as unknown[]) {
    if (!isRecord(holding) || !['faction', 'character'].includes(String(holding.holderKind))
      || typeof holding.holderId !== 'string' || !ID_PATTERN.test(holding.holderId)
      || !Number.isSafeInteger(holding.shareBasisPoints)
      || Number(holding.shareBasisPoints) <= 0 || Number(holding.shareBasisPoints) > 10_000) {
      errors.push('FACTION_ORGANIZATION_EQUITY_HOLDING_INVALID');
      continue;
    }
    if (holding.holderKind === 'faction') {
      if (!factionMap.has(holding.holderId)) errors.push('FACTION_ORGANIZATION_EQUITY_HOLDER_NOT_FOUND');
      if (holding.holderId === faction.id) errors.push('FACTION_ORGANIZATION_SELF_EQUITY_HOLDER');
    }
    const key = `${holding.holderKind}:${holding.holderId}`;
    if (holders.has(key)) errors.push('FACTION_ORGANIZATION_EQUITY_HOLDER_DUPLICATE');
    holders.add(key);
    totalShares += Number(holding.shareBasisPoints);
  }
  if (totalShares > 10_000) errors.push('FACTION_ORGANIZATION_EQUITY_EXCEEDS_100_PERCENT');
  return [...new Set(errors)];
}

/**
 * Validates a multi-level organizational group independently from geographic
 * Country/City containment, A/B/C membership and professional employment.
 * Parent hierarchy, explicit command control and equity are three separate graphs.
 */
export function validateFactionOrganizationStructure(
  worldCountries: readonly Country[],
): FactionOrganizationStructureValidation {
  let normalized: Country[];
  try {
    normalized = normalizeWorldGraphIds([...worldCountries]);
  } catch {
    return {
      ok: false,
      errors: ['FACTION_ORGANIZATION_WORLD_GRAPH_INVALID'],
      factionCount: 0,
      structureCount: 0,
    };
  }
  let factions: Map<string, Faction>;
  try {
    factions = collectFactionMap(normalized);
  } catch {
    return {
      ok: false,
      errors: ['FACTION_ORGANIZATION_DUPLICATE_FACTION_ID'],
      factionCount: 0,
      structureCount: 0,
    };
  }

  const errors: string[] = [];
  const parentGraph = new Map<string, string[]>();
  const controlGraph = new Map<string, string[]>();
  let structureCount = 0;
  for (const faction of factions.values()) {
    const structure = (faction as Faction & { organizationStructure?: FactionOrganizationStructureV1 }).organizationStructure;
    if (!structure) continue;
    structureCount += 1;
    errors.push(...validateStructure(faction, factions));
    if (structure.parentFactionId) {
      parentGraph.set(faction.id, [structure.parentFactionId]);
    }
    if (structure.controllerFactionIds?.length) {
      controlGraph.set(faction.id, structure.controllerFactionIds);
    }
  }

  const parentCycle = findCycle(parentGraph);
  if (parentCycle) errors.push(`FACTION_ORGANIZATION_PARENT_CYCLE:${parentCycle.join('->')}`);
  const controlCycle = findCycle(controlGraph);
  if (controlCycle) errors.push(`FACTION_ORGANIZATION_CONTROL_CYCLE:${controlCycle.join('->')}`);

  const uniqueErrors = [...new Set(errors)];
  return {
    ok: uniqueErrors.length === 0,
    errors: uniqueErrors,
    factionCount: factions.size,
    structureCount,
  };
}

/**
 * Resolves direct group/command relationships only. Equity is returned separately;
 * a majority holding never manufactures operational or governance control.
 */
export function getFactionOrganizationStructure(
  worldCountries: readonly Country[],
  factionId: string,
): FactionOrganizationStructureV1 | undefined {
  const validation = validateFactionOrganizationStructure(worldCountries);
  if (!validation.ok) throw new Error(`FACTION_ORGANIZATION_STRUCTURE_INVALID:${validation.errors.join(';')}`);
  const factions = collectFactionMap(normalizeWorldGraphIds([...worldCountries]));
  const faction = factions.get(factionId);
  if (!faction) throw new Error('FACTION_ORGANIZATION_TARGET_NOT_FOUND');
  const structure = (faction as Faction & { organizationStructure?: FactionOrganizationStructureV1 }).organizationStructure;
  return structure ? {
    ...structure,
    controllerFactionIds: [...structure.controllerFactionIds],
    equityHoldings: structure.equityHoldings.map(row => ({ ...row })),
  } : undefined;
}

/**
 * Validate every persisted FactionId edge before a save/undo graph can be
 * restored. Organizational parent/control/equity rules remain in their
 * existing validator; this adds headquarters and diplomacy target closure.
 */
export function validateFactionOrganizationReferenceClosure(
  worldCountries: readonly Country[],
  worldCharacters?: readonly Pick<Character, 'characterId'>[],
): FactionOrganizationStructureValidation {
  const structureValidation = validateFactionOrganizationStructure(worldCountries);
  if (!structureValidation.ok) return structureValidation;

  let factions: Map<string, Faction>;
  try {
    factions = collectFactionMap(normalizeWorldGraphIds([...worldCountries]));
  } catch {
    return {
      ok: false,
      errors: ['FACTION_ORGANIZATION_WORLD_GRAPH_INVALID'],
      factionCount: 0,
      structureCount: structureValidation.structureCount,
    };
  }

  const errors: string[] = [];
  const characterIds = worldCharacters
    ? new Set(worldCharacters.map(character => character?.characterId).filter((id): id is string => typeof id === 'string' && !!id.trim()))
    : undefined;
  for (const faction of factions.values()) {
    const headquartersFactionId = (faction as Faction & { headquartersFactionId?: unknown }).headquartersFactionId;
    if (headquartersFactionId !== undefined && headquartersFactionId !== null && headquartersFactionId !== '') {
      if (typeof headquartersFactionId !== 'string' || !ID_PATTERN.test(headquartersFactionId)) {
        errors.push('FACTION_ORGANIZATION_HEADQUARTERS_ID_INVALID');
      } else if (!factions.has(headquartersFactionId)) {
        errors.push('FACTION_ORGANIZATION_HEADQUARTERS_NOT_FOUND');
      }
    }

    const structure = (faction as Faction & { organizationStructure?: FactionOrganizationStructureV1 }).organizationStructure;
    if (characterIds && Array.isArray(structure?.equityHoldings)) {
      for (const holding of structure.equityHoldings) {
        if (holding.holderKind === 'character' && !characterIds.has(holding.holderId)) {
          errors.push('FACTION_ORGANIZATION_EQUITY_CHARACTER_HOLDER_NOT_FOUND');
        }
      }
    }

    const diplomacy = (faction as Faction & { diplomacy?: unknown }).diplomacy;
    if (diplomacy !== undefined && diplomacy !== null) {
      if (!Array.isArray(diplomacy)) {
        errors.push('FACTION_ORGANIZATION_DIPLOMACY_INVALID');
        continue;
      }
      for (const edge of diplomacy as unknown[]) {
        if (!isRecord(edge) || typeof edge.targetFactionId !== 'string' || !ID_PATTERN.test(edge.targetFactionId)) {
          errors.push('FACTION_ORGANIZATION_DIPLOMACY_TARGET_INVALID');
        } else if (!factions.has(edge.targetFactionId)) {
          errors.push('FACTION_ORGANIZATION_DIPLOMACY_TARGET_NOT_FOUND');
        }
      }
    }
  }

  const uniqueErrors = [...new Set(errors)];
  return {
    ...structureValidation,
    ok: uniqueErrors.length === 0,
    errors: uniqueErrors,
  };
}

export type FactionOrganizationReferenceKind =
  | 'parent'
  | 'controller'
  | 'equity-holder'
  | 'headquarters'
  | 'diplomacy-target';

export interface FactionOrganizationReferenceBlocker {
  sourceFactionId: string;
  sourceFactionName: string;
  targetFactionId: string;
  relationKind: FactionOrganizationReferenceKind;
}

/**
 * Find incoming FactionId references that would become dangling if a faction
 * were removed. Parent hierarchy, control, equity, headquarters and diplomacy
 * remain separate relationship types.
 */
export function findFactionOrganizationReferenceBlockers(
  worldCountries: readonly Country[],
  targetFactionId: string,
): FactionOrganizationReferenceBlocker[] {
  if (typeof targetFactionId !== 'string' || !targetFactionId.trim()) {
    throw new Error('FACTION_ORGANIZATION_REFERENCE_TARGET_INVALID');
  }
  const blockers: FactionOrganizationReferenceBlocker[] = [];
  for (const faction of allWorldFactions(worldCountries)) {
    if (faction.id === targetFactionId) continue;
    const structure = (faction as Faction & { organizationStructure?: FactionOrganizationStructureV1 }).organizationStructure;
    const push = (relationKind: FactionOrganizationReferenceKind) => blockers.push({
      sourceFactionId: faction.id,
      sourceFactionName: faction.name,
      targetFactionId,
      relationKind,
    });
    if (structure?.parentFactionId === targetFactionId) push('parent');
    if (Array.isArray(structure?.controllerFactionIds)
      && structure.controllerFactionIds.includes(targetFactionId)) push('controller');
    if (Array.isArray(structure?.equityHoldings)
      && structure.equityHoldings.some(row => row.holderKind === 'faction' && row.holderId === targetFactionId)) {
      push('equity-holder');
    }
    if ((faction as Faction & { headquartersFactionId?: string }).headquartersFactionId === targetFactionId) {
      push('headquarters');
    }
    if ((faction.diplomacy || []).some(edge => edge.targetFactionId === targetFactionId)) {
      push('diplomacy-target');
    }
  }
  return blockers.sort((a, b) =>
    a.sourceFactionId.localeCompare(b.sourceFactionId)
    || a.relationKind.localeCompare(b.relationKind),
  );
}
export interface FactionOrganizationCharacterReferenceBlocker {
  sourceFactionId: string;
  sourceFactionName: string;
  targetCharacterId: string;
  relationKind: 'equity-holder';
}

/** Find incoming character equity references that would dangle on character removal. */
export function findCharacterOrganizationReferenceBlockers(
  worldCountries: readonly Country[],
  targetCharacterId: string,
): FactionOrganizationCharacterReferenceBlocker[] {
  if (typeof targetCharacterId !== 'string' || !targetCharacterId.trim()) {
    throw new Error('FACTION_ORGANIZATION_CHARACTER_REFERENCE_TARGET_INVALID');
  }
  const blockers: FactionOrganizationCharacterReferenceBlocker[] = [];
  for (const faction of allWorldFactions(worldCountries)) {
    const structure = (faction as Faction & { organizationStructure?: FactionOrganizationStructureV1 }).organizationStructure;
    if (Array.isArray(structure?.equityHoldings)
      && structure.equityHoldings.some(row => row.holderKind === 'character' && row.holderId === targetCharacterId)) {
      blockers.push({
        sourceFactionId: faction.id,
        sourceFactionName: faction.name,
        targetCharacterId,
        relationKind: 'equity-holder',
      });
    }
  }
  return blockers.sort((a, b) => a.sourceFactionId.localeCompare(b.sourceFactionId));
}


export type FactionOrganizationOverviewStatusV1 = 'READY' | 'UNCONFIGURED' | 'INVALID' | 'NOT_FOUND';

export interface FactionOrganizationOverviewHoldingV1 {
  holderKind: 'faction' | 'character';
  holderId: string;
  holderName: string;
  shareBasisPoints: number;
}

export interface FactionOrganizationOverviewControllerV1 {
  factionId: string;
  factionName: string;
}

export interface FactionOrganizationOverviewChildV1 {
  factionId: string;
  factionName: string;
  nodeKind: FactionOrganizationNodeKind;
  controlMode: FactionOrganizationControlMode;
  controllers: FactionOrganizationOverviewControllerV1[];
  equityHoldings: FactionOrganizationOverviewHoldingV1[];
  isControlledByCurrentFaction: boolean;
}

export interface FactionOrganizationOverviewV1 {
  status: FactionOrganizationOverviewStatusV1;
  factionId: string;
  errors: string[];
  nodeKind?: FactionOrganizationNodeKind;
  parent?: {
    factionId: string;
    factionName: string;
    nodeKind: FactionOrganizationNodeKind;
    isExplicitController: boolean;
  };
  controlMode?: FactionOrganizationControlMode;
  controllers: FactionOrganizationOverviewControllerV1[];
  equityHoldings: FactionOrganizationOverviewHoldingV1[];
  children: FactionOrganizationOverviewChildV1[];
}

function organizationOverviewHolding(
  holding: FactionOrganizationEquityHolding,
  factions: Map<string, Faction>,
  characters: Map<string, Pick<Character, 'characterId' | 'name'>>,
): FactionOrganizationOverviewHoldingV1 {
  const holderName = holding.holderKind === 'faction'
    ? factions.get(holding.holderId)?.name
    : characters.get(holding.holderId)?.name;
  return {
    holderKind: holding.holderKind,
    holderId: holding.holderId,
    holderName: holderName || holding.holderId,
    shareBasisPoints: holding.shareBasisPoints,
  };
}

/**
 * Build a read-only organization overview from authoritative stable IDs.
 * It deliberately does not infer command authority from parentage or equity.
 * An invalid graph is returned as INVALID with no partial/guessed relationships.
 */
export function getFactionOrganizationOverviewV1(input: {
  worldCountries: readonly Country[];
  worldCharacters: readonly Pick<Character, 'characterId' | 'name'>[];
  factionId: string;
}): FactionOrganizationOverviewV1 {
  const empty = (status: FactionOrganizationOverviewStatusV1, errors: string[] = []): FactionOrganizationOverviewV1 => ({
    status,
    factionId: input.factionId,
    errors,
    controllers: [],
    equityHoldings: [],
    children: [],
  });
  if (!Array.isArray(input.worldCountries) || !Array.isArray(input.worldCharacters)
    || typeof input.factionId !== 'string' || !input.factionId.trim()) {
    return empty('INVALID', ['FACTION_ORGANIZATION_OVERVIEW_INPUT_INVALID']);
  }
  const validation = validateFactionOrganizationReferenceClosure(input.worldCountries, input.worldCharacters);
  if (!validation.ok) return empty('INVALID', validation.errors);
  let factions: Map<string, Faction>;
  try {
    factions = collectFactionMap(normalizeWorldGraphIds([...input.worldCountries]));
  } catch {
    return empty('INVALID', ['FACTION_ORGANIZATION_WORLD_GRAPH_INVALID']);
  }
  const faction = factions.get(input.factionId);
  if (!faction) return empty('NOT_FOUND', ['FACTION_ORGANIZATION_OVERVIEW_FACTION_NOT_FOUND']);
  const structure = (faction as Faction & { organizationStructure?: FactionOrganizationStructureV1 }).organizationStructure;
  if (!structure) return empty('UNCONFIGURED');

  const characters = new Map<string, Pick<Character, 'characterId' | 'name'>>();
  for (const character of input.worldCharacters) {
    if (typeof character.characterId === 'string' && character.characterId.trim()) {
      characters.set(character.characterId, character);
    }
  }
  const controllersFor = (ids: readonly string[]): FactionOrganizationOverviewControllerV1[] => ids
    .map(id => factions.get(id))
    .filter((row): row is Faction => !!row)
    .map(row => ({ factionId: row.id, factionName: row.name }))
    .sort((a, b) => a.factionName.localeCompare(b.factionName, 'zh-Hans') || a.factionId.localeCompare(b.factionId));
  const holdingsFor = (rows: readonly FactionOrganizationEquityHolding[]): FactionOrganizationOverviewHoldingV1[] => rows
    .map(row => organizationOverviewHolding(row, factions, characters))
    .sort((a, b) => a.holderName.localeCompare(b.holderName, 'zh-Hans')
      || a.holderKind.localeCompare(b.holderKind) || a.holderId.localeCompare(b.holderId));

  const parentFaction = structure.parentFactionId ? factions.get(structure.parentFactionId) : undefined;
  const parentStructure = parentFaction
    ? (parentFaction as Faction & { organizationStructure?: FactionOrganizationStructureV1 }).organizationStructure
    : undefined;
  const children = [...factions.values()]
    .filter(row => (row as Faction & { organizationStructure?: FactionOrganizationStructureV1 }).organizationStructure?.parentFactionId === faction.id)
    .map(row => {
      const childStructure = (row as Faction & { organizationStructure?: FactionOrganizationStructureV1 }).organizationStructure!;
      return {
        factionId: row.id,
        factionName: row.name,
        nodeKind: childStructure.nodeKind,
        controlMode: childStructure.controlMode,
        controllers: controllersFor(childStructure.controllerFactionIds),
        equityHoldings: holdingsFor(childStructure.equityHoldings),
        isControlledByCurrentFaction: childStructure.controllerFactionIds.includes(faction.id),
      };
    })
    .sort((a, b) => a.factionName.localeCompare(b.factionName, 'zh-Hans') || a.factionId.localeCompare(b.factionId));

  return {
    status: 'READY',
    factionId: faction.id,
    errors: [],
    nodeKind: structure.nodeKind,
    ...(parentFaction && parentStructure ? {
      parent: {
        factionId: parentFaction.id,
        factionName: parentFaction.name,
        nodeKind: parentStructure.nodeKind,
        isExplicitController: structure.controllerFactionIds.includes(parentFaction.id),
      },
    } : {}),
    controlMode: structure.controlMode,
    controllers: controllersFor(structure.controllerFactionIds),
    equityHoldings: holdingsFor(structure.equityHoldings),
    children,
  };
}
