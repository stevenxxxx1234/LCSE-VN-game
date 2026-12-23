import { useCharacterStore } from '../stores/useCharacterStore';
import { canonicalizeGender } from '../services/genderUtils';

export type PostcheckResult = { ok: boolean; issues: string[] };

/** OPT-PLAN-V2.0：写后回读不变量 */
export function postcheckWorld(): PostcheckResult {
  const issues: string[] = [];
  try {
    const characterState = useCharacterStore.getState();
    const chars = characterState.getAllCharacters();
    const protagonistId = characterState.protagonistId;
    const heroes = protagonistId ? chars.filter(c => c.characterId === protagonistId || c.name === protagonistId) : [];
    if (heroes.length !== 1) issues.push(`protagonist_count=${heroes.length}`);
    const seenNames = new Set<string>();
    for (const c of chars) {
      if (seenNames.has(c.name)) issues.push(`duplicate_character_name:${c.name}`);
      seenNames.add(c.name);
    }
    for (const c of chars) {
      const g = canonicalizeGender(c.gender || '');
      if (g !== '男性' && g !== '女性') issues.push(`gender_invalid:${c.name}`);
      if (!c.name?.trim()) issues.push('empty_name');
    }
  } catch (e: any) {
    issues.push('postcheck_error:' + (e?.message || e));
  }
  return { ok: issues.length === 0, issues };
}
