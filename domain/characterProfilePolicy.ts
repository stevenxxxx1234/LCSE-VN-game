/** Versioned, centralized tuning policy for character profile memory and activity history. */
export interface CharacterProfilePolicyV1 {
  policyId: 'character-profile-policy';
  version: 1;
  annualPeriodHours: number;
  decadeYears: number;
  maxAnnualPeriodsPerTick: number;
  maxSummaryPeriodsPerWorldTick: number;
  maxAiProfileUpdatesPerTick: number;
  maxTimelineEntries: number;
  maxSummaryRecords: number;
  maxKeyEventsPerPeriod: number;
  maxActivityHighlights: number;
  maxEvidenceRowsForProfileRefresh: number;
  maxMemoryRowsForProfileRefresh: number;
  maxSummaryRowsForProfileRefresh: number;
  maxDescriptionLength: number;
  maxTraitLength: number;
  maxSummaryTextLength: number;
}

export const CHARACTER_PROFILE_POLICY_V1: Readonly<CharacterProfilePolicyV1> = Object.freeze({
  policyId: 'character-profile-policy', version: 1,
  // Backward-compatible fallback for persisted timelines created before per-timeline calendar cadence was stored.
  annualPeriodHours: 365 * 24,
  decadeYears: 10,
  maxAnnualPeriodsPerTick: 24,
  maxSummaryPeriodsPerWorldTick: 120,
  maxAiProfileUpdatesPerTick: 4,
  maxTimelineEntries: 240,
  maxSummaryRecords: 120,
  maxKeyEventsPerPeriod: 6,
  maxActivityHighlights: 5,
  maxEvidenceRowsForProfileRefresh: 80,
  maxMemoryRowsForProfileRefresh: 80,
  maxSummaryRowsForProfileRefresh: 10,
  maxDescriptionLength: 6000,
  maxTraitLength: 4000,
  maxSummaryTextLength: 2000,
});

/** Runtime override validator. Invalid/unknown values fall back to the signed-in-code policy. */
export function resolveCharacterProfilePolicy(overrides?: Partial<CharacterProfilePolicyV1>): CharacterProfilePolicyV1 {
  const base = CHARACTER_PROFILE_POLICY_V1;
  if (!overrides) return { ...base };
  const integer = (key: keyof CharacterProfilePolicyV1, min: number, max: number) => {
    const value = overrides[key];
    return Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max
      ? Number(value) : base[key] as number;
  };
  return {
    ...base,
    annualPeriodHours: integer('annualPeriodHours', 24, 24 * 366),
    decadeYears: integer('decadeYears', 2, 50),
    maxAnnualPeriodsPerTick: integer('maxAnnualPeriodsPerTick', 1, 100),
    maxSummaryPeriodsPerWorldTick: integer('maxSummaryPeriodsPerWorldTick', 1, 2000),
    maxAiProfileUpdatesPerTick: integer('maxAiProfileUpdatesPerTick', 0, 16),
    maxTimelineEntries: integer('maxTimelineEntries', 40, 2000),
    maxSummaryRecords: integer('maxSummaryRecords', 20, 500),
    maxKeyEventsPerPeriod: integer('maxKeyEventsPerPeriod', 1, 30),
    maxActivityHighlights: integer('maxActivityHighlights', 1, 20),
    maxEvidenceRowsForProfileRefresh: integer('maxEvidenceRowsForProfileRefresh', 10, 500),
    maxMemoryRowsForProfileRefresh: integer('maxMemoryRowsForProfileRefresh', 10, 500),
    maxSummaryRowsForProfileRefresh: integer('maxSummaryRowsForProfileRefresh', 1, 50),
    maxDescriptionLength: integer('maxDescriptionLength', 500, 12000),
    maxTraitLength: integer('maxTraitLength', 300, 8000),
    maxSummaryTextLength: integer('maxSummaryTextLength', 300, 6000),
  };
}

export type NpcBehaviorGoalType = 'earn_income' | 'improve_ability' | 'cultivate' | 'join_faction' | 'socialize' | 'protect_assets' | 'explore';
export interface NpcBehaviorSignalRuleV1 {
  goalType: NpcBehaviorGoalType;
  positivePhrases: readonly string[];
  negativePhrases: readonly string[];
}

/** Explicit lexical preference signals only; no free-form AI text can directly set goal priority. */
export const NPC_BEHAVIOR_PROFILE_POLICY_V2 = Object.freeze({
  policyId: 'npc-behavior-profile-policy', version: 2,
  initialWeight: 4,
  currentWeight: 8,
  maxPriorityDelta: 20,
  signals: [
    { goalType: 'socialize', positivePhrases: ['外向', '开朗外向', '喜欢社交', '善于社交', '喜欢结识朋友', '热衷交友', '乐于交友', '善于交际', '重视人际关系'], negativePhrases: ['内向', '偏好独处', '不喜社交', '不喜欢社交', '社交回避', '喜欢独处'] },
    { goalType: 'improve_ability', positivePhrases: ['求知', '求知欲强', '好学', '勤奋修炼', '刻苦修炼', '勤学苦练', '热爱学习', '追求变强', '钻研技艺'], negativePhrases: ['厌恶修炼', '不喜欢学习'] },
    { goalType: 'insight', positivePhrases: ['悟性', '善于领悟', '善于钻研', '追求突破', '求知欲强', '勤奋修炼', '刻苦修炼'], negativePhrases: ['厌恶修炼', '不喜欢学习', '拒绝修行'] },
    { goalType: 'cultivate', positivePhrases: ['勤奋修炼', '刻苦修炼', '勤学苦练', '热爱修行', '追求突破', '重视修行'], negativePhrases: ['厌恶修炼', '不喜欢修炼', '拒绝修行'] },
    { goalType: 'earn_income', positivePhrases: ['追求财富', '重视收入', '热衷经营', '善于经商', '善于理财', '精打细算', '赚钱目标'], negativePhrases: ['不重视金钱', '厌恶经商'] },
    { goalType: 'protect_assets', positivePhrases: ['谨慎', '谨慎稳重', '小心谨慎', '重视安全', '保护资产', '风险规避'], negativePhrases: ['冲动行事', '不计风险'] },
    { goalType: 'explore', positivePhrases: ['热爱探索', '喜欢旅行', '喜欢冒险', '好奇心强', '探索未知'], negativePhrases: ['不喜欢远行', '安于现状'] },
    { goalType: 'join_faction', positivePhrases: ['渴望归属', '重视组织', '重视集体', '忠诚', '忠于势力', '集体荣誉'], negativePhrases: ['不愿受约束', '独立行事'] },
  ] as readonly NpcBehaviorSignalRuleV1[],
});
