import type { TechniqueEffectKind } from './techniqueRules';
import type { TechniqueEffectMode } from './techniqueTemplateRules';

/**
 * Player-facing labels for persisted technique effect identifiers.
 * Keep these identifiers stable: only the presentation layer is localized.
 */
const EFFECT_KIND_LABELS: Readonly<Record<TechniqueEffectKind, string>> = Object.freeze({
  amplification: '增幅效果',
  escape: '遁法效果',
  longevity: '延寿效果',
  dualCultivation: '双修效果',
  enlightenment: '悟性效果',
  aptitude: '资质效果',
  burst: '爆发效果',
});

const EFFECT_MODE_LABELS: Readonly<Record<TechniqueEffectMode, string>> = Object.freeze({
  state: '纯状态',
  active: '主动',
  passive: '被动',
});

export function getTechniqueEffectKindLabel(value: string): string {
  return EFFECT_KIND_LABELS[value as TechniqueEffectKind] || '未识别效果类型';
}

export function getTechniqueEffectModeLabel(value: string): string {
  return EFFECT_MODE_LABELS[value as TechniqueEffectMode] || '未识别效果模式';
}
