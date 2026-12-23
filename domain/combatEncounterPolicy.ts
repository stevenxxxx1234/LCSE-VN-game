/**
 * Versioned policy contracts for encounter intent, escape, defeat settlement and
 * battle-skill growth. These rules are deliberately separate from cultivation EP,
 * ability tier/quality and ability proficiency. V1 defaults are an explicit,
 * versioned project ruleset and can be replaced only by another validated version.
 */
export type CombatEncounterIntent = 'standard' | 'sparring';
export type CombatDefeatDisposition = 'release' | 'ransom' | 'capture' | 'kill';

export interface DirectedAffinityPair {
  initiatorToOpponent: number;
  opponentToInitiator: number;
}

export function assertCombatEncounterIntent(input: {
  intent: CombatEncounterIntent;
  affinity: DirectedAffinityPair;
}): void {
  if (input.intent !== 'standard' && input.intent !== 'sparring') throw new Error('未知战斗意图。');
  if (input.intent !== 'sparring') return;
  const { initiatorToOpponent, opponentToInitiator } = input.affinity;
  if (!Number.isFinite(initiatorToOpponent) || !Number.isFinite(opponentToInitiator)) {
    throw new Error('切磋准入缺少双方有效的权威好感度记录。');
  }
  if (initiatorToOpponent < 30 || opponentToInitiator < 30) {
    throw new Error('切磋要求双方相互好感度均达到 30。');
  }
}

export const COMBAT_POLICY_DEFAULTS_V1 = Object.freeze({
  schemaVersion: 1 as const,
  ruleId: 'vn-combat-policy-v1.0.0',
  escape: {
    schemaVersion: 1 as const,
    ruleId: 'vn-agility-escape-v1.0.0',
    // Agility score = main tier * 5 + sub-tier. Difference is actor minus pursuer.
    bands: [
      { minDifference: -100, maxDifference: -6, successBasisPoints: 500 },
      { minDifference: -5, maxDifference: -3, successBasisPoints: 1500 },
      { minDifference: -2, maxDifference: 0, successBasisPoints: 3000 },
      { minDifference: 1, maxDifference: 2, successBasisPoints: 5000 },
      { minDifference: 3, maxDifference: 5, successBasisPoints: 7000 },
      { minDifference: 6, maxDifference: 100, successBasisPoints: 9000 },
    ],
  },
  battleSkill: {
    schemaVersion: 1 as const,
    ruleId: 'vn-battle-skill-growth-v1.0.0',
    tierThresholds: [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200, 4000, 4900],
    masteryThresholds: [0, 1000, 2500, 4500, 7000],
    masteryNames: ['初识', '熟练', '精通', '化境', '宗师'],
    xpAwards: {
      standard: { win: 24, loss: 16, draw: 12, escaped: 8 },
      sparring: { win: 10, loss: 10, draw: 8, escaped: 0 },
    },
  },
  sparring: { minimumAffinity: 30, stopHealthPercent: 30, affinityBaseGain: 2, affinityMaximumGain: 6 },
  ransom: {
    schemaVersion: 1 as const, ruleId: 'vn-ransom-willingness-v1.0.0',
    personResourceSharePercent: 25, factionAvailableSharePercent: 10, certainAcceptanceAtOrBelowCeilingPercent: 50,
  },
});


/** Canonical zero-based progression projection: 0 XP is already tier 1 / 初识. */
export function getBattleSkillTierProjection(experience: number): { tier: number; masteryRealm: number } {
  if (!Number.isSafeInteger(experience) || experience < 0) throw new Error('战斗技巧经验数据无效。');
  const tier = COMBAT_POLICY_DEFAULTS_V1.battleSkill.tierThresholds.filter(threshold => experience >= threshold).length;
  const masteryRealm = COMBAT_POLICY_DEFAULTS_V1.battleSkill.masteryThresholds.filter(threshold => experience >= threshold).length;
  return { tier: Math.max(1, tier), masteryRealm: Math.max(1, masteryRealm) };
}

export interface EscapeRulePackV1 {
  schemaVersion: 1;
  ruleId: string;
  /** Sorted non-overlapping agility-difference bands with success chance in basis points. */
  bands: Array<{ minDifference: number; maxDifference: number | null; successBasisPoints: number }>;
}

export function resolveCombatEscape(input: {
  actorAgility: number;
  pursuerAgility: number;
  deterministicRollBasisPoints: number;
  rules: EscapeRulePackV1;
}): { escaped: boolean; agilityDifference: number; ruleId: string } {
  const { actorAgility, pursuerAgility, deterministicRollBasisPoints, rules } = input;
  if (!Number.isFinite(actorAgility) || !Number.isFinite(pursuerAgility)
    || !Number.isInteger(deterministicRollBasisPoints) || deterministicRollBasisPoints < 0 || deterministicRollBasisPoints >= 10_000) {
    throw new Error('逃脱判定输入无效。');
  }
  if (!rules || rules.schemaVersion !== 1 || !rules.ruleId?.trim() || !Array.isArray(rules.bands) || !rules.bands.length) {
    throw new Error('当前世界未配置版本化逃脱规则，拒绝猜测成功率。');
  }
  const difference = actorAgility - pursuerAgility;
  const sorted = [...rules.bands].sort((a, b) => a.minDifference - b.minDifference);
  for (let i = 0; i < sorted.length; i++) {
    const band = sorted[i];
    if (!Number.isFinite(band.minDifference) || (band.maxDifference !== null && !Number.isFinite(band.maxDifference))
      || !Number.isInteger(band.successBasisPoints) || band.successBasisPoints < 0 || band.successBasisPoints > 10_000
      || (band.maxDifference !== null && band.maxDifference < band.minDifference)
      || (i > 0 && (sorted[i - 1].maxDifference === null || sorted[i - 1].maxDifference! >= band.minDifference))) {
      throw new Error('逃脱规则区间重叠或数值无效。');
    }
  }
  const match = sorted.find(b => difference >= b.minDifference && (b.maxDifference === null || difference <= b.maxDifference));
  if (!match) throw new Error('逃脱规则未覆盖当前敏捷差值，拒绝推断。');
  return { escaped: deterministicRollBasisPoints < match.successBasisPoints, agilityDifference: difference, ruleId: rules.ruleId };
}

export interface BattleSkillProgressionRulePackV1 {
  schemaVersion: 1;
  ruleId: string;
  /** Twelve battle-skill tiers, each with an explicit cumulative XP threshold. */
  tierThresholds: number[];
  /** Five mastery realms, each with an explicit cumulative XP threshold. */
  masteryThresholds: number[];
  /** Explicit XP award for this authoritative combat result; never sourced from cultivation EP. */
  xpAward: number;
}

export function resolveBattleSkillProgression(input: {
  currentExperience: number;
  rules: BattleSkillProgressionRulePackV1;
}): { experience: number; tier: number; masteryRealm: number; ruleId: string } {
  const { currentExperience, rules } = input;
  if (!Number.isSafeInteger(currentExperience) || currentExperience < 0) throw new Error('战斗技巧经验数据无效。');
  if (!rules || rules.schemaVersion !== 1 || !rules.ruleId?.trim()
    || !Array.isArray(rules.tierThresholds) || rules.tierThresholds.length !== 12
    || !Array.isArray(rules.masteryThresholds) || rules.masteryThresholds.length !== 5
    || !Number.isSafeInteger(rules.xpAward) || rules.xpAward < 0) {
    throw new Error('战斗技巧十二阶/五重精通规则尚未完整配置；不得借用修为 EP 或猜测成长数值。');
  }
  const validateThresholds = (values: number[]) => values.every((value, i) => Number.isSafeInteger(value) && value >= 0 && (i === 0 || value > values[i - 1]));
  if (!validateThresholds(rules.tierThresholds) || !validateThresholds(rules.masteryThresholds)) throw new Error('战斗技巧成长阈值必须为严格递增的非负安全整数。');
  const experience = currentExperience + rules.xpAward;
  if (!Number.isSafeInteger(experience)) throw new Error('战斗技巧经验超出安全整数范围。');
  return {
    experience,
    tier: rules.tierThresholds.filter(threshold => experience >= threshold).length,
    masteryRealm: rules.masteryThresholds.filter(threshold => experience >= threshold).length,
    ruleId: rules.ruleId,
  };
}

export function assertCombatDefeatDisposition(input: {
  intent: CombatEncounterIntent;
  disposition: CombatDefeatDisposition;
  defeatedCharacterPreventDeath?: boolean;
}): void {
  if (input.intent === 'sparring') throw new Error('切磋仅记录胜负，不开放放人、赎金、俘虏或杀死处置。');
  if (!['release', 'ransom', 'capture', 'kill'].includes(input.disposition)) throw new Error('未知战败处置。');
  if (input.disposition === 'kill' && input.defeatedCharacterPreventDeath) throw new Error('该角色受保护，不能执行杀死处置。');
}

export interface RansomOfferV1 {
  currency: number;
  /** Asset IDs and their currently verified realizable values; caller must revalidate ownership at commit. */
  assets: Array<{ assetId: string; verifiedOwnerCharacterId: string; verifiedValue: number }>;
  factions: Array<{ factionId: string; verifiedOwnerCharacterId: string; verifiedAvailableValue: number }>;
}

export function validateRansomOffer(input: {
  payerCharacterId: string;
  requiredValue: number;
  offer: RansomOfferV1;
}): number {
  if (!input.payerCharacterId?.trim() || !Number.isSafeInteger(input.requiredValue) || input.requiredValue < 0
    || !input.offer || !Number.isSafeInteger(input.offer.currency) || input.offer.currency < 0) throw new Error('赎金报价无效。');
  const seen = new Set<string>();
  let total = input.offer.currency;
  for (const asset of input.offer.assets || []) {
    if (!asset.assetId?.trim() || seen.has(`asset:${asset.assetId}`) || asset.verifiedOwnerCharacterId !== input.payerCharacterId
      || !Number.isSafeInteger(asset.verifiedValue) || asset.verifiedValue < 0) throw new Error('赎金资产归属、估值或唯一性校验失败。');
    seen.add(`asset:${asset.assetId}`); total += asset.verifiedValue;
  }
  for (const faction of input.offer.factions || []) {
    if (!faction.factionId?.trim() || seen.has(`faction:${faction.factionId}`) || faction.verifiedOwnerCharacterId !== input.payerCharacterId
      || !Number.isSafeInteger(faction.verifiedAvailableValue) || faction.verifiedAvailableValue < 0) throw new Error('赎金势力资源归属、可用性或唯一性校验失败。');
    seen.add(`faction:${faction.factionId}`); total += faction.verifiedAvailableValue;
  }
  if (!Number.isSafeInteger(total) || total < input.requiredValue) throw new Error('可核验赎金资产不足。');
  return total;
}


export function getDefaultCombatSkillAward(intent: CombatEncounterIntent, outcome: 'win' | 'loss' | 'draw' | 'escaped'): number {
  return COMBAT_POLICY_DEFAULTS_V1.battleSkill.xpAwards[intent][outcome];
}

export function resolveSparringStop(input: {
  attackerExternal: number; attackerInternal: number; attackerMaxExternal: number; attackerMaxInternal: number;
  defenderExternal: number; defenderInternal: number; defenderMaxExternal: number; defenderMaxInternal: number;
}): { stop: boolean; attackerReached: boolean; defenderReached: boolean; attackerExternal: number; attackerInternal: number; defenderExternal: number; defenderInternal: number } {
  const values = Object.values(input);
  if (values.some(value => !Number.isFinite(value) || value < 0)) throw new Error('切磋生命资源无效。');
  if (input.attackerMaxExternal <= 0 || input.attackerMaxInternal <= 0 || input.defenderMaxExternal <= 0 || input.defenderMaxInternal <= 0) throw new Error('切磋生命上限无效。');
  const floor = (max: number) => Math.max(1, Math.ceil(max * COMBAT_POLICY_DEFAULTS_V1.sparring.stopHealthPercent / 100));
  const attackerReached = input.attackerExternal <= floor(input.attackerMaxExternal) || input.attackerInternal <= floor(input.attackerMaxInternal);
  const defenderReached = input.defenderExternal <= floor(input.defenderMaxExternal) || input.defenderInternal <= floor(input.defenderMaxInternal);
  return { stop: attackerReached || defenderReached, attackerReached, defenderReached,
    attackerExternal: Math.max(floor(input.attackerMaxExternal), input.attackerExternal),
    attackerInternal: Math.max(floor(input.attackerMaxInternal), input.attackerInternal),
    defenderExternal: Math.max(floor(input.defenderMaxExternal), input.defenderExternal),
    defenderInternal: Math.max(floor(input.defenderMaxInternal), input.defenderInternal) };
}

export function resolveSparringAffinityGain(input: { actorInterest: number; recipientInterest: number }): { actorGain: number; recipientGain: number } {
  const clamp = (value: number) => Math.max(0, Math.min(100, value));
  if (![input.actorInterest, input.recipientInterest].every(Number.isFinite)) throw new Error('切磋意愿输入无效。');
  const base = COMBAT_POLICY_DEFAULTS_V1.sparring.affinityBaseGain;
  const maximum = COMBAT_POLICY_DEFAULTS_V1.sparring.affinityMaximumGain;
  // Interest is a normalized 0..100 directed preference. Higher interest receives more gain.
  return { actorGain: Math.round(base + (maximum - base) * clamp(input.actorInterest) / 100),
    recipientGain: Math.round(base + (maximum - base) * clamp(input.recipientInterest) / 100) };
}


export type RansomPayerV1 = { kind: 'character' | 'faction'; id: string };
export interface RansomContributionV1 {
  payer: RansomPayerV1;
  currency: number;
  assets: Array<{ assetId: string; owner: RansomPayerV1; verifiedValue: number }>;
}

/**
 * Explicit payer model: the defeated person, their faction, or both may contribute.
 * Every asset must be owned by the exact payer that contributes it; this is a
 * preflight contract only, and callers must repeat the same checks at commit.
 */
export function validateRansomContributions(input: {
  requiredValue: number;
  allowedPayers: readonly RansomPayerV1[];
  contributions: readonly RansomContributionV1[];
}): number {
  if (!Number.isSafeInteger(input.requiredValue) || input.requiredValue < 0 || !Array.isArray(input.allowedPayers)
    || !Array.isArray(input.contributions) || !input.contributions.length) throw new Error('赎金付款主体或报价结构无效。');
  const payerKey = (payer: RansomPayerV1) => `${payer.kind}:${payer.id}`;
  const allowed = new Set(input.allowedPayers.map(payer => {
    if (!payer || !['character', 'faction'].includes(payer.kind) || !payer.id?.trim()) throw new Error('赎金允许付款主体身份无效。');
    return payerKey(payer);
  }));
  const paidBy = new Set<string>();
  const assets = new Set<string>();
  let total = 0;
  for (const contribution of input.contributions) {
    if (!contribution?.payer || !allowed.has(payerKey(contribution.payer)) || paidBy.has(payerKey(contribution.payer))
      || !Number.isSafeInteger(contribution.currency) || contribution.currency < 0 || !Array.isArray(contribution.assets)) {
      throw new Error('赎金付款主体重复、未获授权或贡献数值无效。');
    }
    paidBy.add(payerKey(contribution.payer));
    total += contribution.currency;
    for (const asset of contribution.assets) {
      if (!asset?.assetId?.trim() || assets.has(asset.assetId) || !asset.owner
        || payerKey(asset.owner) !== payerKey(contribution.payer)
        || !Number.isSafeInteger(asset.verifiedValue) || asset.verifiedValue < 0) {
        throw new Error('赎金资产必须属于实际付款主体，且资产 ID 不得重复。');
      }
      assets.add(asset.assetId);
      total += asset.verifiedValue;
    }
    if (!Number.isSafeInteger(total)) throw new Error('赎金总额超出安全整数范围。');
  }
  if (total < input.requiredValue) throw new Error('本人及势力可核验赎金贡献不足。');
  return total;
}

/** Deterministic ransom acceptance: high demands relative to combined payer resources are refused. */
export function resolveRansomAcceptance(input: {
  demandedValue: number;
  payerLiquidCurrency: number;
  payerAssetValue: number;
  factionAvailableValue: number;
  deterministicRollBasisPoints: number;
}): { accepted: boolean; willingnessCeiling: number; acceptanceBasisPoints: number } {
  const values = [input.demandedValue, input.payerLiquidCurrency, input.payerAssetValue, input.factionAvailableValue];
  if (values.some(value => !Number.isSafeInteger(value) || value < 0)
    || !Number.isInteger(input.deterministicRollBasisPoints) || input.deterministicRollBasisPoints < 0 || input.deterministicRollBasisPoints >= 10_000) {
    throw new Error('赎金接受判定输入无效。');
  }
  const personResources = input.payerLiquidCurrency + input.payerAssetValue;
  const ransomPolicy = COMBAT_POLICY_DEFAULTS_V1.ransom;
  const willingnessCeiling = Math.floor(personResources * ransomPolicy.personResourceSharePercent / 100
    + input.factionAvailableValue * ransomPolicy.factionAvailableSharePercent / 100);
  if (!Number.isSafeInteger(willingnessCeiling)) throw new Error('赎金承受能力超出安全整数范围。');
  if (input.demandedValue > willingnessCeiling || willingnessCeiling === 0) return { accepted: false, willingnessCeiling, acceptanceBasisPoints: 0 };
  // At/below the configured fraction of the ceiling, acceptance is certain;
  // above it, willingness declines linearly to zero at the ceiling.
  const certainRatio = ransomPolicy.certainAcceptanceAtOrBelowCeilingPercent / 100;
  const ratio = input.demandedValue / willingnessCeiling;
  const acceptanceBasisPoints = ratio <= certainRatio ? 10_000
    : Math.max(0, Math.min(10_000, Math.round(((1 - ratio) / (1 - certainRatio)) * 10_000)));
  return { accepted: input.deterministicRollBasisPoints < acceptanceBasisPoints, willingnessCeiling, acceptanceBasisPoints };
}
