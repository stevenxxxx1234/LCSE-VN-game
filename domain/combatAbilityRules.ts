import { DamageType } from '../types';
import type { AbilityCategory, AbilityDamageMode, AbilityRecord, ElementalAffinity } from './abilityCatalog';

/**
 * A combat channel is derived from the learned ability itself. UI controls may
 * select an ability, but may never override its damage channel.
 */
export type CombatChannel =
  | 'physical'
  | 'elemental_energy'
  | 'pure_energy'
  | 'mental'
  | 'hybrid'
  | 'utility'
  | 'unresolved';

export interface CombatAbilityProfile {
  abilityId: string;
  abilityName: string;
  channel: CombatChannel;
  damageTypes: DamageType[];
  elementalAffinity: ElementalAffinity[];
  isAttack: boolean;
  requiresConfiguration: boolean;
  explanation: string;
}

const ATTACK_CHANNELS = new Set<CombatChannel>(['physical', 'elemental_energy', 'pure_energy', 'mental', 'hybrid']);
const VALID_EXPLICIT_CHANNELS = new Set<CombatChannel>([
  'physical', 'elemental_energy', 'pure_energy', 'mental', 'hybrid', 'utility',
]);

function explicitChannel(effectProfile: AbilityRecord['effectProfile']): CombatChannel | undefined {
  const value = effectProfile?.combatChannel;
  return typeof value === 'string' && VALID_EXPLICIT_CHANNELS.has(value as CombatChannel)
    ? value as CombatChannel : undefined;
}

function classifyByDamageMode(mode: AbilityDamageMode | undefined, affinity: ElementalAffinity[]): CombatChannel {
  if (mode === 'physical') return 'physical';
  if (mode === 'dual') return 'hybrid';
  if (mode === 'energy') return affinity.length > 0 ? 'elemental_energy' : 'pure_energy';
  return 'unresolved';
}

export function resolveCombatAbilityProfile(ability: Pick<AbilityRecord,
  'id' | 'name' | 'category' | 'subCategory' | 'damageMode' | 'elementalAffinity' | 'effectProfile'>): CombatAbilityProfile {
  if (!ability || typeof ability.id !== 'string' || !ability.id.trim()) throw new Error('战斗能力必须具有稳定 AbilityId。');
  const affinity = Array.isArray(ability.elementalAffinity)
    ? [...new Set(ability.elementalAffinity.filter((value): value is ElementalAffinity => ['金', '木', '水', '火', '土', '风', '雷'].includes(value)))]
    : [];
  let channel: CombatChannel;
  let explanation = '';

  const explicit = explicitChannel(ability.effectProfile);
  if (explicit) {
    channel = explicit === 'elemental_energy' && affinity.length === 0 ? 'unresolved' : explicit;
    explanation = channel === 'unresolved'
      ? '该能力声明了元素能量通道，但没有配置元素亲和。'
      : '使用能力定义中明确配置的战斗通道。';
  } else if (ability.category === 'spirit_technique' && ability.subCategory === '精神攻击'
    || ability.category === 'combat' && ability.subCategory === '精神攻防') {
    channel = 'mental';
    explanation = '精神攻击由精神防御与精神生命通道结算。';
  } else if (ability.category === 'combat' && ability.subCategory === '元素攻防' && affinity.length === 0) {
    channel = 'unresolved';
    explanation = '元素攻击必须指定至少一种元素亲和，不能默认为普通能量。';
  } else if (ability.category === 'spirit_technique') {
    channel = 'utility';
    explanation = '精神修炼、防御、探查或屏蔽属于非直接伤害能力。';
  } else if ((ability.category === 'combat' && ['身法', '防御', '治疗与支援', '控制与反制'].includes(ability.subCategory))
    || (ability.category === 'technique' && ['身法', '防御', '主修心法', '辅助功法'].includes(ability.subCategory))
    || ability.category === 'life_profession' || ability.category === 'cultivation_profession') {
    channel = 'utility';
    explanation = '该能力属于位移、防御、支援、控制或职业用途，不应被当作直接伤害。';
  } else if (ability.category === 'combat' && ['兵器', '徒手'].includes(ability.subCategory) && !ability.damageMode) {
    channel = 'physical';
    explanation = '兵器与徒手基础战技按物理通道处理。';
  } else if ((ability.category === 'combat' && ['能量攻防', '元素攻防', '兵器', '徒手'].includes(ability.subCategory))
    || (ability.category === 'technique' && ability.subCategory === '杀法')) {
    channel = classifyByDamageMode(ability.damageMode, affinity);
    explanation = channel === 'unresolved'
      ? '攻击能力缺少有效攻击模式，需要作者补充能力定义。'
      : channel === 'elemental_energy' ? `元素能量攻击：${affinity.join('、')}。`
        : channel === 'pure_energy' ? '纯能量攻击。'
          : channel === 'hybrid' ? '混合攻击，按能力配置的物理与能量比例分别结算。'
            : '物理攻击。';
  } else if (ability.category === 'secret_art' && ability.subCategory === '延寿') {
    channel = 'utility';
    explanation = '延寿类绝学通过既有寿命领域规则生效，不属于直接战斗攻击。';
  } else if (ability.category === 'secret_art') {
    channel = 'unresolved';
    explanation = '绝学/秘术需要显式配置攻击通道或标记为非攻击能力，系统不会猜测。';
  } else {
    channel = 'utility';
    explanation = '未定义直接伤害行为，按非攻击能力处理。';
  }

  const damageTypes = channel === 'physical' ? [DamageType.PHYSICAL]
    : channel === 'elemental_energy' || channel === 'pure_energy' ? [DamageType.ENERGY]
      : channel === 'mental' ? [DamageType.MENTAL]
        : channel === 'hybrid' ? [DamageType.PHYSICAL, DamageType.ENERGY] : [];
  return {
    abilityId: ability.id,
    abilityName: ability.name,
    channel,
    damageTypes,
    elementalAffinity: affinity,
    isAttack: ATTACK_CHANNELS.has(channel),
    requiresConfiguration: channel === 'unresolved',
    explanation,
  };
}

export function formatCombatChannel(profile: CombatAbilityProfile): string {
  const label: Record<CombatChannel, string> = {
    physical: '物理', elemental_energy: '元素能量', pure_energy: '纯能量',
    mental: '精神', hybrid: '混合', utility: '非直接攻击', unresolved: '待配置',
  };
  const element = profile.channel === 'elemental_energy' && profile.elementalAffinity.length
    ? `（${profile.elementalAffinity.join('、')}）` : '';
  return `${label[profile.channel]}${element}`;
}

export function assertCombatAbilityConfigured(ability: Parameters<typeof resolveCombatAbilityProfile>[0]): CombatAbilityProfile {
  const profile = resolveCombatAbilityProfile(ability);
  if (profile.requiresConfiguration) throw new Error(`能力“${ability.name}”的战斗通道尚未配置：${profile.explanation}`);
  return profile;
}
