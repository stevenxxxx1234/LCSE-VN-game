import { NUMERIC_RULE_PACK_V2_ID } from './numericRulePack';

export interface NumericRuleProvenanceInput {
  evaluatorRef: string;
  sourceRefs: readonly string[];
  inputEntityVersions?: Readonly<Record<string, number>>;
  roundingPolicy: string;
}

/** Compact, deterministic provenance for a numeric projection; it is not a proof of source authenticity. */
export interface NumericRuleProvenance {
  schemaVersion: 1;
  rulePackId: typeof NUMERIC_RULE_PACK_V2_ID;
  evaluatorRef: string;
  sourceRefs: string[];
  inputEntityVersions: Record<string, number>;
  roundingPolicy: string;
}

/** Provenance is returned beside a calculation, never injected into authoritative game state. */
export interface NumericCalculationResult<T> {
  value: T;
  provenance: NumericRuleProvenance;
}

export function createNumericCalculationResult<T>(
  value: T,
  input: NumericRuleProvenanceInput,
): NumericCalculationResult<T> {
  return { value, provenance: createNumericRuleProvenance(input) };
}

export function createNumericRuleProvenance(input: NumericRuleProvenanceInput): NumericRuleProvenance {
  if (!input || typeof input !== 'object' || typeof input.evaluatorRef !== 'string' || !input.evaluatorRef.trim()) {
    throw new Error('NUMERIC_PROVENANCE_EVALUATOR_REF_INVALID');
  }
  if (!Array.isArray(input.sourceRefs) || input.sourceRefs.length > 128
    || input.sourceRefs.some(ref => typeof ref !== 'string' || !ref.trim() || ref.length > 240)) {
    throw new Error('NUMERIC_PROVENANCE_SOURCE_REFS_INVALID');
  }
  if (typeof input.roundingPolicy !== 'string' || !input.roundingPolicy.trim() || input.roundingPolicy.length > 240) {
    throw new Error('NUMERIC_PROVENANCE_ROUNDING_POLICY_INVALID');
  }
  const versions: Record<string, number> = {};
  for (const [id, version] of Object.entries(input.inputEntityVersions ?? {})) {
    if (!id.trim() || !Number.isSafeInteger(version) || version < 0) throw new Error('NUMERIC_PROVENANCE_ENTITY_VERSION_INVALID');
    versions[id] = version;
  }
  return {
    schemaVersion: 1,
    rulePackId: NUMERIC_RULE_PACK_V2_ID,
    evaluatorRef: input.evaluatorRef.trim(),
    sourceRefs: [...new Set(input.sourceRefs.map(ref => ref.trim()))].sort(),
    inputEntityVersions: Object.fromEntries(Object.entries(versions).sort(([a], [b]) => a.localeCompare(b))),
    roundingPolicy: input.roundingPolicy.trim(),
  };
}

export function validateNumericRuleProvenance(value: unknown): value is NumericRuleProvenance {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  if (row.schemaVersion !== 1 || row.rulePackId !== NUMERIC_RULE_PACK_V2_ID
    || typeof row.evaluatorRef !== 'string' || !row.evaluatorRef.trim()
    || typeof row.roundingPolicy !== 'string' || !row.roundingPolicy.trim()
    || !Array.isArray(row.sourceRefs) || row.sourceRefs.length > 128
    || row.sourceRefs.some(ref => typeof ref !== 'string' || !ref.trim())) return false;
  if (!row.inputEntityVersions || typeof row.inputEntityVersions !== 'object' || Array.isArray(row.inputEntityVersions)) return false;
  return Object.entries(row.inputEntityVersions as Record<string, unknown>)
    .every(([id, version]) => !!id.trim() && Number.isSafeInteger(version) && Number(version) >= 0);
}
