import type { ProfessionQualificationCredentialV1 } from './professionQualificationRules';
import {
  resolveProfessionQualificationCredentialStatusV1,
  revokeProfessionQualificationCredentialV1,
  validateProfessionQualificationCredentialV1,
} from './professionQualificationRules';

export const MAX_CHARACTER_PROFESSION_CREDENTIALS_V1 = 512 as const;
export type CharacterProfessionCredentialLedgerResultV1 =
  | { ok: true; credentials: ProfessionQualificationCredentialV1[]; errors: [] }
  | { ok: false; credentials: []; errors: string[] };

const validWorldHour = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Validate one Character's immutable credential history at a fixed world-hour snapshot. */
export function validateCharacterProfessionCredentialLedgerV1(input: {
  characterId: string;
  credentials: readonly ProfessionQualificationCredentialV1[];
  nowWorldHours: number;
}): CharacterProfessionCredentialLedgerResultV1 {
  const errors: string[] = [];
  if (typeof input?.characterId !== 'string' || !input.characterId.trim()) errors.push('CHARACTER_CREDENTIAL_LEDGER:OWNER_ID_INVALID');
  if (!Array.isArray(input?.credentials)) errors.push('CHARACTER_CREDENTIAL_LEDGER:NOT_ARRAY');
  if (!validWorldHour(input?.nowWorldHours)) errors.push('CHARACTER_CREDENTIAL_LEDGER:WORLD_HOUR_INVALID');
  if (!Array.isArray(input?.credentials)) return { ok: false, credentials: [], errors: [...new Set(errors)] };
  if (input.credentials.length > MAX_CHARACTER_PROFESSION_CREDENTIALS_V1) errors.push('CHARACTER_CREDENTIAL_LEDGER:CAPACITY_EXCEEDED');

  const seenIds = new Set<string>(), activeQualificationIds = new Set<string>();
  for (const credential of input.credentials) {
    if (!credential || typeof credential !== 'object') {
      errors.push('CHARACTER_CREDENTIAL_LEDGER:CREDENTIAL_INVALID'); continue;
    }
    if (credential.characterId !== input.characterId) errors.push('CHARACTER_CREDENTIAL_LEDGER:OWNER_MISMATCH:' + String(credential.credentialId || '*'));
    if (typeof credential.credentialId !== 'string' || !credential.credentialId.trim()) {
      errors.push('CHARACTER_CREDENTIAL_LEDGER:CREDENTIAL_ID_INVALID');
    } else if (seenIds.has(credential.credentialId)) errors.push('CHARACTER_CREDENTIAL_LEDGER:CREDENTIAL_ID_DUPLICATE:' + credential.credentialId);
    else seenIds.add(credential.credentialId);
    errors.push(...validateProfessionQualificationCredentialV1(credential));
    if (validWorldHour(input.nowWorldHours)
      && resolveProfessionQualificationCredentialStatusV1(credential, input.nowWorldHours) === 'active') {
      if (activeQualificationIds.has(credential.qualificationId)) {
        errors.push('CHARACTER_CREDENTIAL_LEDGER:ACTIVE_QUALIFICATION_DUPLICATE:' + credential.qualificationId);
      }
      activeQualificationIds.add(credential.qualificationId);
    }
  }
  const uniqueErrors = [...new Set(errors)];
  return uniqueErrors.length
    ? { ok: false, credentials: [], errors: uniqueErrors }
    : { ok: true, credentials: structuredClone(input.credentials) as ProfessionQualificationCredentialV1[], errors: [] };
}

/**
 * Append a V475-issued credential after its separate issuer/evidence transaction succeeds.
 * This primitive verifies record integrity and owner identity; it does not authenticate an issuer.
 */
export function appendCharacterProfessionQualificationCredentialV1(input: {
  characterId: string;
  current: readonly ProfessionQualificationCredentialV1[];
  credential: ProfessionQualificationCredentialV1;
  nowWorldHours: number;
}): ProfessionQualificationCredentialV1[] {
  const current = validateCharacterProfessionCredentialLedgerV1({
    characterId: input.characterId, credentials: input.current, nowWorldHours: input.nowWorldHours,
  });
  if (!current.ok) throw new Error('CHARACTER_CREDENTIAL_LEDGER_CURRENT_INVALID:' + current.errors.join('|'));
  if (input.credential.characterId !== input.characterId) throw new Error('CHARACTER_CREDENTIAL_LEDGER_OWNER_MISMATCH');
  if (current.credentials.some(row => row.credentialId === input.credential.credentialId)) {
    throw new Error('CHARACTER_CREDENTIAL_LEDGER_CREDENTIAL_ALREADY_EXISTS');
  }
  if (!validWorldHour(input.nowWorldHours)
    || resolveProfessionQualificationCredentialStatusV1(input.credential, input.nowWorldHours) !== 'active') {
    throw new Error('CHARACTER_CREDENTIAL_LEDGER_NEW_CREDENTIAL_NOT_ACTIVE');
  }
  if (current.credentials.some(row => row.qualificationId === input.credential.qualificationId
    && resolveProfessionQualificationCredentialStatusV1(row, input.nowWorldHours) === 'active')) {
    throw new Error('CHARACTER_CREDENTIAL_LEDGER_QUALIFICATION_ALREADY_ACTIVE');
  }
  const next = [...current.credentials, structuredClone(input.credential)];
  const result = validateCharacterProfessionCredentialLedgerV1({
    characterId: input.characterId, credentials: next, nowWorldHours: input.nowWorldHours,
  });
  if (!result.ok) throw new Error('CHARACTER_CREDENTIAL_LEDGER_APPEND_INVALID:' + result.errors.join('|'));
  return result.credentials;
}

export function revokeCharacterProfessionQualificationCredentialV1(input: {
  characterId: string;
  current: readonly ProfessionQualificationCredentialV1[];
  credentialId: string;
  revokedAtWorldHours: number;
  revokedByCharacterId: string;
  reason: string;
  requestId: string;
}): ProfessionQualificationCredentialV1[] {
  const current = validateCharacterProfessionCredentialLedgerV1({
    characterId: input.characterId, credentials: input.current, nowWorldHours: input.revokedAtWorldHours,
  });
  if (!current.ok) throw new Error('CHARACTER_CREDENTIAL_LEDGER_CURRENT_INVALID:' + current.errors.join('|'));
  const indices = current.credentials.map((row, index) => row.credentialId === input.credentialId ? index : -1)
    .filter(index => index >= 0);
  if (indices.length !== 1) throw new Error('CHARACTER_CREDENTIAL_LEDGER_CREDENTIAL_NOT_UNIQUE');
  const next = current.credentials.slice();
  next[indices[0]] = revokeProfessionQualificationCredentialV1({
    credential: next[indices[0]], revokedAtWorldHours: input.revokedAtWorldHours,
    revokedByCharacterId: input.revokedByCharacterId, reason: input.reason, requestId: input.requestId,
  });
  const result = validateCharacterProfessionCredentialLedgerV1({
    characterId: input.characterId, credentials: next, nowWorldHours: input.revokedAtWorldHours,
  });
  if (!result.ok) throw new Error('CHARACTER_CREDENTIAL_LEDGER_REVOCATION_INVALID:' + result.errors.join('|'));
  return result.credentials;
}
