/** AI output is a proposal; only allow-listed, validated patches may be committed. */
export interface CharacterProfilePatch {
  description?: string;
  personalityTraitsText?: string;
  motivation?: string;
}

export interface ActionProposal {
  schemaVersion: 1;
  proposalId: string;
  requestId: string;
  mode: 'story' | 'erotic';
  intent: string;
  narrativeDraft: string;
  changes: Array<{
    kind: 'character.profile.patch';
    targetCharacterId: string;
    patch: CharacterProfilePatch;
  }>;
  uncertainties: string[];
  createdAt: number;
}

export interface ActionProposalValidation { ok: boolean; errors: string[] }

function makeId(): string {
  const cryptoApi = globalThis.crypto;
  return cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? `proposal_${cryptoApi.randomUUID()}`
    : `proposal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function cleanText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const result = value.trim();
  return result ? result.slice(0, maxLength) : undefined;
}

/** Adapt legacy provider output to a narrow, non-authoritative proposal. */
export function createNarrativeActionProposal(input: {
  requestId: string;
  mode: 'story' | 'erotic';
  intent: string;
  narrativeDraft: string;
  targetCharacterId: string;
  /** Narrow legacy input projection: only these profile fields can become a proposal. */
  legacyCharacterUpdate?: {
    description?: unknown;
    personalityTraitsText?: unknown;
    motivation?: unknown;
  } | null;
  createdAt?: number;
  proposalId?: string;
}): ActionProposal {
  const incoming = input.legacyCharacterUpdate ?? {};
  const patch: CharacterProfilePatch = {};
  const description = cleanText(incoming.description, 6000);
  const personalityTraitsText = cleanText(incoming.personalityTraitsText, 4000);
  const motivation = cleanText(incoming.motivation, 2000);
  if (description) patch.description = description;
  if (personalityTraitsText) patch.personalityTraitsText = personalityTraitsText;
  if (motivation) patch.motivation = motivation;

  return {
    schemaVersion: 1,
    proposalId: input.proposalId ?? makeId(),
    requestId: input.requestId,
    mode: input.mode,
    intent: input.intent.slice(0, 2000),
    narrativeDraft: input.narrativeDraft.slice(0, 20000),
    changes: Object.keys(patch).length ? [{ kind: 'character.profile.patch', targetCharacterId: input.targetCharacterId, patch }] : [],
    uncertainties: [],
    createdAt: input.createdAt ?? Date.now(),
  };
}

export function validateActionProposal(value: unknown, knownCharacterIds: readonly string[]): ActionProposalValidation {
  const errors: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, errors: ['ActionProposal must be an object'] };
  const proposal = value as Record<string, any>;
  if (proposal.schemaVersion !== 1) errors.push('Unsupported ActionProposal schema version');
  if (typeof proposal.proposalId !== 'string' || !proposal.proposalId.trim()) errors.push('Missing proposalId');
  if (typeof proposal.requestId !== 'string' || !proposal.requestId.trim()) errors.push('Missing requestId');
  if (proposal.mode !== 'story' && proposal.mode !== 'erotic') errors.push('Invalid proposal mode');
  if (typeof proposal.intent !== 'string' || proposal.intent.length > 2000) errors.push('Invalid proposal intent');
  if (typeof proposal.narrativeDraft !== 'string' || proposal.narrativeDraft.length > 20000) errors.push('Invalid narrative draft');
  if (!Array.isArray(proposal.changes)) errors.push('changes must be an array');
  else for (const change of proposal.changes) {
    if (!change || typeof change !== 'object' || change.kind !== 'character.profile.patch') { errors.push('Unsupported proposed change'); continue; }
    if (typeof change.targetCharacterId !== 'string' || !knownCharacterIds.includes(change.targetCharacterId)) errors.push('Unknown proposal target characterId');
    if (!change.patch || typeof change.patch !== 'object' || Array.isArray(change.patch)) { errors.push('Invalid profile patch'); continue; }
    const allowed = new Set(['description', 'personalityTraitsText', 'motivation']);
    for (const [key, item] of Object.entries(change.patch)) {
      if (!allowed.has(key)) errors.push(`Forbidden profile field: ${key}`);
      if (typeof item !== 'string' || !item.trim()) errors.push(`Invalid profile field: ${key}`);
    }
  }
  if (!Array.isArray(proposal.uncertainties) || !proposal.uncertainties.every((x: unknown) => typeof x === 'string')) errors.push('Invalid uncertainties');
  if (!Number.isFinite(proposal.createdAt) || proposal.createdAt < 0) errors.push('Invalid createdAt');
  return { ok: errors.length === 0, errors };
}

export function applyActionProposalProfilePatch<T extends { characterId?: string }>(character: T, proposal: ActionProposal): T {
  const change = proposal.changes.find(item => item.kind === 'character.profile.patch' && item.targetCharacterId === character.characterId);
  return change ? { ...character, ...change.patch } : character;
}
