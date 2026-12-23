import { calculateAptitudeDerivedEP } from './aptitudeRules';
import { getEPForTier, getTierFromEP } from './numericCalculationRules';

const DEFAULT_TIER_NAMES = ['凡人', '炼体', '开光', '融合', '心动', '金丹', '元婴', '出窍', '分神', '合体', '大乘', '渡劫'];
const SUB_TIER_NAMES = ['', '初期', '中期', '后期', '圆满'];

/**
 * Resolve the spirit dropdown's uncommitted default from cultivation realm ×
 * spirit aptitude. A concrete TemplateCharacter.spiritLevelName remains an
 * explicit choice and takes precedence; this helper never writes to the draft.
 */
export function resolveDefaultTemplateSpiritLevelName(
  cultivationLevelName: string,
  spiritAptitudeTier: number | undefined,
  cultivationSystemMap?: Record<string, number>,
): string {
  const name = String(cultivationLevelName || '').trim();
  const mapEntries = Object.entries(cultivationSystemMap || {}).sort((a, b) => b[0].length - a[0].length);
  const matched = mapEntries.find(([rankName]) => name.includes(rankName));
  const fallbackRankIndex = DEFAULT_TIER_NAMES.findIndex(rankName => name.includes(rankName));
  const cultivationTier = matched
    ? Math.max(0, Math.min(12, Math.trunc(matched[1])))
    : fallbackRankIndex >= 0 ? fallbackRankIndex + 1 : 0;
  const cultivationSubTier = name.includes('中期') ? 2
    : name.includes('后期') ? 3
      : name.includes('圆满') ? 4
        : cultivationTier > 0 ? 1 : 0;
  const cultivationEP = getEPForTier(cultivationTier, cultivationSubTier);
  const linkedSpiritEP = calculateAptitudeDerivedEP(cultivationEP, spiritAptitudeTier);
  const spirit = getTierFromEP(linkedSpiritEP);
  if (spirit.tier <= 0) return '未入阶';

  const customRank = Object.entries(cultivationSystemMap || {}).find(([, tier]) => tier === spirit.tier)?.[0];
  const rankName = customRank || DEFAULT_TIER_NAMES[spirit.tier - 1] || `${spirit.tier}阶`;
  return `${rankName} (${SUB_TIER_NAMES[spirit.subTier] || '初期'})`;
}
