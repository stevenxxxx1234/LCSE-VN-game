/** OPT-PLAN-V2.0 §D — 权威字段（AI 默认不可覆盖） */
export const CHARACTER_AUTHORITY_FIELDS = [
  'age', 'ageInDays', 'height', 'bodyType', 'charm',
  'description', 'personalityTraitsText',
] as const;

export const COMBAT_AUTHORITY_KEYS = [
  'cultivationLevel', 'cultivationAptitude', 'spiritAptitude', 'enlightenmentAptitude',
  'strengthAptitude', 'agilityAptitude', 'constitutionAptitude', 'charmAptitude',
] as const;
