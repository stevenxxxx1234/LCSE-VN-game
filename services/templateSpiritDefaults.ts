import { calculateAptitudeDerivedEP } from '../domain/aptitudeRules';
import { getTierFromEP } from '../domain/numericCalculationRules';
import { generateTieredStatName, getEPForTier, parseTieredStatName } from './systemCalculator';

/**
 * Resolve the spirit dropdown's uncommitted default from the initial character's
 * cultivation realm and spirit aptitude. An explicit user selection is stored
 * on TemplateCharacter and always takes precedence over this projection.
 */
export function resolveDefaultTemplateSpiritLevelName(
  cultivationLevelName: string,
  spiritAptitudeTier: number | undefined,
  cultivationSystemMap?: Record<string, number>,
): string {
  const cultivation = parseTieredStatName(cultivationLevelName || '未入阶', cultivationSystemMap);
  const cultivationEP = getEPForTier(cultivation.tier, cultivation.subTier || (cultivation.tier > 0 ? 1 : 0));
  const linkedSpiritEP = calculateAptitudeDerivedEP(cultivationEP, spiritAptitudeTier);
  const spirit = getTierFromEP(linkedSpiritEP);
  return generateTieredStatName(spirit.tier, spirit.subTier, cultivationSystemMap);
}
