/**
 * V20.73 character runtime-extension projection.
 *
 * CharacterStore intentionally rebuilds the canonical Character object instead of
 * spreading arbitrary input fields. Every supported extension that must survive
 * that rebuild therefore has to pass through this explicit, versioned projection.
 * This module preserves only contracts with a declared runtime consumer and
 * normalizes them without changing their domain rules.
 */
import type { Character } from '../types';
import './v214ModelExtensions';
import './v216ModelExtensions';
import './v217ModelExtensions';
import './v423ModelExtensions';
import { validateTerritorialAffiliationRecords } from './territorialAffiliationRules';
import { ensureCharacterProfileMemory } from './characterProfileRules';
import { ensureCharacterActivityTimeline } from './characterTimelineRules';
import { normalizeTechniqueLoadout, techniqueRuntimeSlotForAbility } from './techniqueRules';
import { COMBAT_POLICY_DEFAULTS_V1, getBattleSkillTierProjection } from './combatEncounterPolicy';

type RuntimeExtensionProjection = Pick<Character,
  | 'profileMemory'
  | 'activityTimeline'
  | 'activeCultivationMethodId'
  | 'activeSpiritMethodId'
  | 'activeDefenseTechniqueId'
  | 'activeMovementTechniqueId'
  | 'activeTechniqueLoadout'
  | 'battleSkillProgression'
  | 'sparringInterest'
  | 'captivity'
  | 'combatDispositionReceiptId'
  | 'receivedRansomAssetCredentials'
  | 'territorialAffiliations'
>;

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function projectActiveMethodId(
  source: Partial<Character>,
  projected: Character,
  slot: 'cultivation' | 'spirit' | 'defense' | 'movement',
  field: 'activeCultivationMethodId' | 'activeSpiritMethodId' | 'activeDefenseTechniqueId' | 'activeMovementTechniqueId',
): string | undefined {
  const id = nonEmptyString(source[field]);
  if (!id) return undefined;
  const skills = Array.isArray(projected.skills) ? projected.skills as unknown as Array<Record<string, unknown>> : [];
  const matching = skills.filter(skill => skill.id === id);
  if (matching.length !== 1 || techniqueRuntimeSlotForAbility(matching[0]) !== slot) return undefined;
  return id;
}

function projectBattleSkillProgression(source: Partial<Character>): Character['battleSkillProgression'] {
  const raw = source.battleSkillProgression as any;
  if (!raw || raw.schemaVersion !== 1
    || !Number.isSafeInteger(raw.experience) || raw.experience < 0
    || !Array.isArray(raw.settlementReceipts) || raw.settlementReceipts.length > 200
    || (raw.ruleId !== undefined && raw.ruleId !== COMBAT_POLICY_DEFAULTS_V1.battleSkill.ruleId)) return undefined;
  const receipts: string[] = [];
  const seen = new Set<string>();
  for (const value of raw.settlementReceipts) {
    const id = nonEmptyString(value);
    if (!id || seen.has(id)) return undefined;
    seen.add(id);
    receipts.push(id);
  }
  const projection = getBattleSkillTierProjection(raw.experience);
  return {
    schemaVersion: 1,
    ruleId: COMBAT_POLICY_DEFAULTS_V1.battleSkill.ruleId,
    experience: raw.experience,
    // Tier/mastery are deterministic projections of XP, never independent inputs.
    tier: projection.tier,
    masteryRealm: projection.masteryRealm,
    settlementReceipts: receipts,
  };
}

function projectCaptivity(source: Partial<Character>, projected: Character): Character['captivity'] {
  const raw = source.captivity as any;
  if (!raw || raw.schemaVersion !== 1 || raw.status !== 'captured'
    || !nonEmptyString(raw.captorCharacterId)
    || raw.captorCharacterId === projected.characterId
    || !Number.isFinite(raw.capturedAtHours) || raw.capturedAtHours < 0
    || !['captor-residence', 'future-facility'].includes(raw.custodyLocationKind)
    || !nonEmptyString(raw.custodyLocationId)
    || typeof raw.rescueEligible !== 'boolean'
    || (raw.captureId !== undefined && !nonEmptyString(raw.captureId))) return undefined;
  return {
    schemaVersion: 1,
    ...(raw.captureId ? { captureId: raw.captureId } : {}),
    captorCharacterId: raw.captorCharacterId,
    capturedAtHours: raw.capturedAtHours,
    status: 'captured',
    custodyLocationKind: raw.custodyLocationKind,
    custodyLocationId: raw.custodyLocationId,
    rescueEligible: raw.rescueEligible,
  };
}

function projectRansomCredentials(source: Partial<Character>): Character['receivedRansomAssetCredentials'] {
  const raw = source.receivedRansomAssetCredentials as any;
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) return undefined;
  const result: NonNullable<Character['receivedRansomAssetCredentials']> = [];
  const seen = new Set<string>();
  for (const value of raw.slice(-200)) {
    if (!value || value.schemaVersion !== 1 || value.ruleId !== 'ransom-asset-transfer-v1'
      || !nonEmptyString(value.credentialId) || seen.has(value.credentialId)
      || !['real_estate', 'owned_faction', 'territory'].includes(value.assetKind)
      || !nonEmptyString(value.assetId)
      || !nonEmptyString(value.issuerCharacterId)
      || !nonEmptyString(value.beneficiaryCharacterId)
      || !nonEmptyString(value.captiveCharacterId)
      || !Number.isFinite(value.issuedAtHours) || value.issuedAtHours < 0
      || !['issued', 'redeemed', 'rejected', 'expired'].includes(value.status)
      || !['asset-ownership', 'faction-ownership', 'territory-control'].includes(value.transferAuthority)
      || (value.regionId !== undefined && !nonEmptyString(value.regionId))) continue;
    seen.add(value.credentialId);
    result.push({
      schemaVersion: 1,
      credentialId: value.credentialId,
      assetKind: value.assetKind,
      assetId: value.assetId,
      ...(value.regionId ? { regionId: value.regionId } : {}),
      issuerCharacterId: value.issuerCharacterId,
      beneficiaryCharacterId: value.beneficiaryCharacterId,
      captiveCharacterId: value.captiveCharacterId,
      issuedAtHours: value.issuedAtHours,
      status: value.status,
      ruleId: 'ransom-asset-transfer-v1',
      transferAuthority: value.transferAuthority,
    });
  }
  return result;
}

function projectTerritorialAffiliations(source: Partial<Character>): Character['territorialAffiliations'] {
  const raw = source.territorialAffiliations;
  if (raw === undefined) return undefined;
  const errors = validateTerritorialAffiliationRecords(raw);
  if (errors.length) {
    // Identity history is authoritative: reject the character rebuild instead of
    // silently dropping malformed citizenship/residency/military evidence.
    throw new Error(`CHARACTER_TERRITORIAL_AFFILIATIONS_INVALID:${errors.join(';')}`);
  }
  return raw.map(record => ({ ...record }));
}

/**
 * Preserve and validate declared Character extensions after the core Character
 * has been reconstructed and sanitized. `source` is the pre-rebuild merged state;
 * `projected` is the canonical core Character, including normalized skills and NPC
 * memories. This prevents the core projection from silently erasing later modules.
 */
export function projectCharacterRuntimeExtensions(
  source: Partial<Character>,
  projected: Character,
  nowHours: number,
): RuntimeExtensionProjection {
  const profileInput = { ...projected, profileMemory: source.profileMemory } as Character;
  const timelineInput = { ...projected, activityTimeline: source.activityTimeline } as Character;
  const rawSparringInterest = source.sparringInterest;
  const sparringInterest = typeof rawSparringInterest === 'number' && Number.isFinite(rawSparringInterest)
    && rawSparringInterest >= 0 && rawSparringInterest <= 100 ? rawSparringInterest : undefined;
  const dispositionReceipt = nonEmptyString(source.combatDispositionReceiptId);

  return {
    profileMemory: ensureCharacterProfileMemory(profileInput, nowHours),
    activityTimeline: ensureCharacterActivityTimeline(timelineInput, nowHours),
    activeCultivationMethodId: projectActiveMethodId(source, projected, 'cultivation', 'activeCultivationMethodId'),
    activeSpiritMethodId: projectActiveMethodId(source, projected, 'spirit', 'activeSpiritMethodId'),
    activeDefenseTechniqueId: projectActiveMethodId(source, projected, 'defense', 'activeDefenseTechniqueId'),
    activeMovementTechniqueId: projectActiveMethodId(source, projected, 'movement', 'activeMovementTechniqueId'),
    activeTechniqueLoadout: normalizeTechniqueLoadout(source.activeTechniqueLoadout, projected.skills as unknown[], {
      activeCultivationMethodId: source.activeCultivationMethodId,
      activeDefenseTechniqueId: source.activeDefenseTechniqueId,
      activeMovementTechniqueId: source.activeMovementTechniqueId,
    }),
    battleSkillProgression: projectBattleSkillProgression(source),
    sparringInterest,
    captivity: projectCaptivity(source, projected),
    combatDispositionReceiptId: dispositionReceipt,
    receivedRansomAssetCredentials: projectRansomCredentials(source),
    territorialAffiliations: projectTerritorialAffiliations(source),
  };
}
