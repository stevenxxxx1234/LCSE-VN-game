/**
 * Read-only coherence check for the existing three relationship projections.
 * This does not assign authority or migrate the legacy data model; it only
 * verifies that one just-written pair is mutually observable before commit.
 */
export interface RelationshipPairReadbackInput {
  aName: string;
  bName: string;
  expectedTypes: readonly string[];
  aRelationships: readonly { with: string; type: string }[];
  bRelationships: readonly { with: string; type: string }[];
  edge?: {
    a: string;
    b: string;
    tags: readonly string[];
    aToB: number;
    bToA: number;
  } | null;
  aAffinity?: number;
  bAffinity?: number;
}

export interface RelationshipPairReadbackReport {
  ok: boolean;
  issues: string[];
}

function normalizedTypes(values: readonly unknown[]): string[] {
  return [...new Set(values.map(value => String(value ?? '').trim()).filter(Boolean))].sort();
}

export function inspectRelationshipPairReadback(
  input: RelationshipPairReadbackInput,
): RelationshipPairReadbackReport {
  const issues: string[] = [];
  if (!input.aName || !input.bName || input.aName === input.bName) {
    return { ok: false, issues: ['INVALID_ENDPOINTS'] };
  }

  const expected = normalizedTypes(input.expectedTypes);
  const aTypes = normalizedTypes(input.aRelationships
    .filter(row => row.with === input.bName).map(row => row.type));
  const bTypes = normalizedTypes(input.bRelationships
    .filter(row => row.with === input.aName).map(row => row.type));
  if (JSON.stringify(aTypes) !== JSON.stringify(expected)) issues.push('A_CHARACTER_RELATIONSHIP_MISMATCH');
  if (JSON.stringify(bTypes) !== JSON.stringify(expected)) issues.push('B_CHARACTER_RELATIONSHIP_MISMATCH');

  const edge = input.edge;
  if (!edge) {
    issues.push('RELATION_EDGE_MISSING');
  } else {
    const endpointsMatch = (edge.a === input.aName && edge.b === input.bName)
      || (edge.a === input.bName && edge.b === input.aName);
    if (!endpointsMatch) issues.push('RELATION_EDGE_ENDPOINT_MISMATCH');
    if (JSON.stringify(normalizedTypes(edge.tags)) !== JSON.stringify(expected)) {
      issues.push('RELATION_EDGE_TAGS_MISMATCH');
    }
    if (endpointsMatch) {
      const aToB = edge.a === input.aName ? edge.aToB : edge.bToA;
      const bToA = edge.a === input.aName ? edge.bToA : edge.aToB;
      if (input.aAffinity !== undefined && aToB !== input.aAffinity) issues.push('A_AFFINITY_PROJECTION_MISMATCH');
      if (input.bAffinity !== undefined && bToA !== input.bAffinity) issues.push('B_AFFINITY_PROJECTION_MISMATCH');
    }
  }

  return { ok: issues.length === 0, issues };
}

export function assertRelationshipPairReadback(input: RelationshipPairReadbackInput): void {
  const report = inspectRelationshipPairReadback(input);
  if (!report.ok) {
    throw new Error(`关系对提交前读回校验失败：${report.issues.join(', ')}`);
  }
}
