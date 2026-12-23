/**
 * Canonical PRE-01 technique category/mode/scope contract.
 *
 * This module validates identity and usage boundaries only. Numeric effect
 * payloads remain owned by techniqueRules and its versioned effect schema.
 * It is deliberately independent of UI and AI-generated narrative.
 */
export const TECHNIQUE_TEMPLATE_SCHEMA_VERSION = 1 as const;

export type TechniqueEffectMode = 'state' | 'active' | 'passive';
export type TechniqueEffectScope =
  | 'cultivation'
  | 'spirit_cultivation'
  | 'combat'
  | 'movement'
  | 'general_runtime'
  | 'dual_scene'
  | 'utility';

export interface TechniqueDefinitionMetadata {
  templateId: string;
  templateVersion: number;
  effectMode: TechniqueEffectMode;
  effectScope: TechniqueEffectScope;
  femaleOnly: boolean;
  dualCultivation: boolean;
  femaleNpcOnly: boolean;
}

export interface TechniqueTemplateRule {
  templateId: string;
  category: string;
  subCategory: string;
  defaultMode: TechniqueEffectMode;
  allowedModes: readonly TechniqueEffectMode[];
  defaultScope: TechniqueEffectScope;
  dualMarkerAllowed: boolean;
  femaleOnlyAllowed: boolean;
}

const modes = (...values: TechniqueEffectMode[]) => Object.freeze(values);

const FIXED_TEMPLATES: readonly TechniqueTemplateRule[] = Object.freeze([
  { templateId: 'technique.main-heart.v1', category: 'technique', subCategory: '主修心法',
    defaultMode: 'state', allowedModes: modes('state'), defaultScope: 'cultivation', dualMarkerAllowed: true, femaleOnlyAllowed: true },
  { templateId: 'technique.killing.v1', category: 'technique', subCategory: '杀法',
    defaultMode: 'active', allowedModes: modes('active'), defaultScope: 'combat', dualMarkerAllowed: false, femaleOnlyAllowed: true },
  { templateId: 'technique.movement.v1', category: 'technique', subCategory: '身法',
    defaultMode: 'passive', allowedModes: modes('passive'), defaultScope: 'movement', dualMarkerAllowed: false, femaleOnlyAllowed: true },
  { templateId: 'technique.defense.v1', category: 'technique', subCategory: '防御',
    defaultMode: 'passive', allowedModes: modes('passive'), defaultScope: 'combat', dualMarkerAllowed: false, femaleOnlyAllowed: true },
  { templateId: 'spirit-technique.practice.v1', category: 'spirit_technique', subCategory: '精神修炼',
    defaultMode: 'state', allowedModes: modes('state'), defaultScope: 'spirit_cultivation', dualMarkerAllowed: false, femaleOnlyAllowed: true },
  { templateId: 'spirit-technique.attack.v1', category: 'spirit_technique', subCategory: '精神攻击',
    defaultMode: 'active', allowedModes: modes('active'), defaultScope: 'combat', dualMarkerAllowed: false, femaleOnlyAllowed: true },
  { templateId: 'spirit-technique.mental-defense.v1', category: 'spirit_technique', subCategory: '精神防御',
    defaultMode: 'passive', allowedModes: modes('passive'), defaultScope: 'combat', dualMarkerAllowed: false, femaleOnlyAllowed: true },
  { templateId: 'spirit-technique.elemental-defense.v1', category: 'spirit_technique', subCategory: '元素能量防御',
    defaultMode: 'passive', allowedModes: modes('passive'), defaultScope: 'combat', dualMarkerAllowed: false, femaleOnlyAllowed: true },
]);

const AUXILIARY_KINDS = new Set(['amplification', 'escape', 'longevity', 'dualCultivation', 'enlightenment']);
const SECRET_ART_RULES: Readonly<Record<string, {
  kind: string; defaultMode: TechniqueEffectMode; allowedModes: readonly TechniqueEffectMode[];
  scope: TechniqueEffectScope; dual: boolean;
}>> = Object.freeze({
  '增幅秘术': { kind: 'amplification', defaultMode: 'state', allowedModes: modes('state'), scope: 'general_runtime', dual: false },
  '遁法秘术': { kind: 'escape', defaultMode: 'state', allowedModes: modes('state'), scope: 'movement', dual: false },
  '延寿': { kind: 'longevity', defaultMode: 'state', allowedModes: modes('state'), scope: 'general_runtime', dual: false },
  '双修': { kind: 'dualCultivation', defaultMode: 'state', allowedModes: modes('state', 'active', 'passive'), scope: 'dual_scene', dual: true },
  '悟性秘术': { kind: 'enlightenment', defaultMode: 'state', allowedModes: modes('state'), scope: 'general_runtime', dual: false },
  '增强资质': { kind: 'aptitude', defaultMode: 'state', allowedModes: modes('state'), scope: 'general_runtime', dual: false },
  '爆发绝招': { kind: 'burst', defaultMode: 'active', allowedModes: modes('state', 'active', 'passive'), scope: 'combat', dual: false },
});

function isMode(value: unknown): value is TechniqueEffectMode {
  return value === 'state' || value === 'active' || value === 'passive';
}
function isScope(value: unknown): value is TechniqueEffectScope {
  return ['cultivation', 'spirit_cultivation', 'combat', 'movement', 'general_runtime', 'dual_scene', 'utility'].includes(String(value));
}

export function resolveTechniqueTemplateRule(
  category: string, subCategory: string, effectKind?: unknown,
): TechniqueTemplateRule | null {
  const fixed = FIXED_TEMPLATES.find(row => row.category === category && row.subCategory === subCategory);
  if (fixed) return fixed;
  if (category === 'technique' && subCategory === '辅助功法') {
    if (effectKind !== undefined && !AUXILIARY_KINDS.has(String(effectKind))) return null;
    const kind = String(effectKind ?? 'amplification');
    const dual = kind === 'dualCultivation';
    return {
      templateId: `technique.auxiliary.${kind}.v1`, category, subCategory,
      defaultMode: dual ? 'state' : 'state',
      // Auxiliary amplification/escape/enlightenment/longevity are pure
      // status techniques. Only dual branches may carry a scene-local skill.
      allowedModes: dual ? modes('state', 'active', 'passive') : modes('state'),
      defaultScope: dual ? 'dual_scene' : kind === 'escape' ? 'movement' : 'general_runtime',
      dualMarkerAllowed: dual, femaleOnlyAllowed: true,
    };
  }
  if (category === 'secret_art') {
    const rule = SECRET_ART_RULES[subCategory];
    if (!rule || effectKind !== undefined && String(effectKind) !== rule.kind) return null;
    return {
      templateId: `secret-art.${subCategory}.${rule.kind}.v1`, category, subCategory,
      defaultMode: rule.defaultMode, allowedModes: rule.allowedModes,
      defaultScope: rule.scope, dualMarkerAllowed: rule.dual, femaleOnlyAllowed: true,
    };
  }
  // 探查与屏蔽探查 is deliberately not registered until its awareness and
  // counter-detection consumer is implemented; no empty ability is emitted.
  return null;
}

export function resolveTechniqueDefinitionMetadata(input: {
  category: string;
  subCategory: string;
  effectKind?: unknown;
  templateId?: unknown;
  templateVersion?: unknown;
  effectMode?: unknown;
  effectScope?: unknown;
  femaleOnly?: unknown;
  dualCultivation?: unknown;
  femaleNpcOnly?: unknown;
}): TechniqueDefinitionMetadata {
  const rule = resolveTechniqueTemplateRule(input.category, input.subCategory, input.effectKind);
  if (!rule) throw new Error('TECHNIQUE_TEMPLATE_NOT_REGISTERED');
  if (input.templateId !== undefined && input.templateId !== rule.templateId) {
    throw new Error('功法模板身份与类别/分支不一致。');
  }
  if (input.templateVersion !== undefined && input.templateVersion !== TECHNIQUE_TEMPLATE_SCHEMA_VERSION) {
    throw new Error('功法模板结构版本不受支持。');
  }
  const effectMode = input.effectMode === undefined ? rule.defaultMode : input.effectMode;
  const effectScope = input.effectScope === undefined ? rule.defaultScope : input.effectScope;
  const femaleOnly = input.femaleOnly === true;
  const inferredDual = input.dualCultivation === true
    || input.effectKind === 'dualCultivation'
    || rule.defaultScope === 'dual_scene' && input.dualCultivation === undefined;
  if (inferredDual && input.femaleOnly === false) {
    throw new Error('双修标记必须显式同时声明女性专属。');
  }
  if (inferredDual && input.femaleNpcOnly === false) {
    throw new Error('双修标记必须显式同时声明女性 NPC 专属。');
  }
  const dualCultivation = inferredDual;
  const femaleNpcOnly = input.femaleNpcOnly === true
    || dualCultivation && input.femaleNpcOnly === undefined;
  const metadata: TechniqueDefinitionMetadata = {
    templateId: rule.templateId,
    templateVersion: TECHNIQUE_TEMPLATE_SCHEMA_VERSION,
    effectMode: isMode(effectMode) ? effectMode : rule.defaultMode,
    effectScope: isScope(effectScope) ? effectScope : rule.defaultScope,
    femaleOnly: femaleOnly || dualCultivation,
    dualCultivation,
    femaleNpcOnly,
  };
  const errors = validateTechniqueDefinitionMetadata({
    ...metadata, category: input.category, subCategory: input.subCategory, effectKind: input.effectKind,
  });
  if (errors.length) throw new Error(errors.join('；'));
  return metadata;
}

/**
 * Resolves the runtime mode. New/template-authored records must carry a mode
 * accepted by their category. Legacy records are handled by an explicit
 * compatibility mapping rather than silently adopting a new default.
 */
export function resolveTechniqueEffectModeForAbility(input: {
  category: string; subCategory: string; effectKind?: unknown;
  effectMode?: unknown; dualCultivation?: boolean; legacy?: boolean;
}): TechniqueEffectMode | null {
  const rule = resolveTechniqueTemplateRule(input.category, input.subCategory, input.effectKind);
  if (!rule) return null;
  if (input.legacy === true && input.effectMode === undefined) {
    if (input.category === 'technique' && ['主修心法'].includes(input.subCategory)) return 'state';
    if (input.category === 'spirit_technique' && input.subCategory === '精神修炼') return 'state';
    if (input.category === 'technique' && ['杀法'].includes(input.subCategory)) return 'active';
    if (input.category === 'spirit_technique' && input.subCategory === '精神攻击') return 'active';
    if (input.category === 'technique' && ['身法', '防御'].includes(input.subCategory)) return 'passive';
    if (input.category === 'spirit_technique' && ['精神防御', '元素能量防御'].includes(input.subCategory)) return 'passive';
    if (input.category === 'secret_art' && input.subCategory === '爆发绝招') return 'active';
    if (input.dualCultivation === true || input.subCategory === '双修'
      || input.effectKind === 'dualCultivation') return 'state';
    // Legacy auxiliary/general secret-art records were equipped and projected
    // as passive effects. Preserve that behavior until the user explicitly
    // edits or re-acquires them under a versioned template.
    return 'passive';
  }
  const value = input.effectMode === undefined ? rule.defaultMode : input.effectMode;
  return isMode(value) && rule.allowedModes.includes(value) ? value : null;
}

export function validateTechniqueDefinitionMetadata(input: {
  category: string;
  subCategory: string;
  effectKind?: unknown;
  templateId?: unknown;
  templateVersion?: unknown;
  effectMode?: unknown;
  effectScope?: unknown;
  femaleOnly?: unknown;
  dualCultivation?: unknown;
  femaleNpcOnly?: unknown;
}): string[] {
  const rule = resolveTechniqueTemplateRule(input.category, input.subCategory, input.effectKind);
  if (!rule) return ['功法模板未注册，禁止创建无确定性运行模板的能力。'];
  const errors: string[] = [];
  if (input.templateVersion !== undefined && input.templateVersion !== TECHNIQUE_TEMPLATE_SCHEMA_VERSION) {
    errors.push('功法模板结构版本不受支持。');
  }
  if (input.templateId !== undefined && input.templateId !== rule.templateId) {
    errors.push('功法模板身份与类别/分支不一致。');
  }
  const mode = input.effectMode ?? rule.defaultMode;
  if (!isMode(mode) || !rule.allowedModes.includes(mode)) errors.push('功法主动/被动/纯状态模式与该类别模板不匹配。');
  const scope = input.effectScope ?? rule.defaultScope;
  if (!isScope(scope) || scope !== rule.defaultScope) errors.push('功法效果作用范围与正式模板不匹配。');
  const femaleOnly = input.femaleOnly === true;
  const dual = input.dualCultivation === true;
  const femaleNpcOnly = input.femaleNpcOnly === true;
  if (femaleOnly && !rule.femaleOnlyAllowed) errors.push('该功法类别不允许女性专属标记。');
  if (dual && !rule.dualMarkerAllowed) errors.push('该功法类别/分支不允许双修标记。');
  if (dual && (!femaleOnly || !femaleNpcOnly)) errors.push('双修标记必须同时具有女性专属与女性 NPC 专属限制。');
  if (femaleNpcOnly && !dual) errors.push('女性 NPC 专属标记只能用于带双修标记的功法。');
  if (dual && rule.defaultScope === 'combat') errors.push('双修功法禁止进入任何对敌或战斗作用范围。');
  if (input.category === 'technique' && input.subCategory === '主修心法' && dual && mode !== 'state') {
    errors.push('带双修标记的女性主修心法只能是纯状态模式。');
  }
  return errors;
}
