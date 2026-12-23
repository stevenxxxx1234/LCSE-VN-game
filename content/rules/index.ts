import { eroticInteractionRules } from './eroticInteractionRules';
import { storyInteractionRules } from './storyInteractionRules';

export { eroticInteractionRules, storyInteractionRules };

/** OPT-PLAN-V2.0 §E：按模式取完整规则正文 */
export function getDualModeRulesText(isEroticInteraction: boolean): string {
  return isEroticInteraction ? eroticInteractionRules : storyInteractionRules;
}
