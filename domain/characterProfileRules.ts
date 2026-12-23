import type { Character } from '../types';
import type { CharacterProfileField, CharacterProfileMemory, CharacterProfileUpdateMode } from './v216ModelExtensions';
import { CHARACTER_PROFILE_POLICY_V1 } from './characterProfilePolicy';

const FIELDS: CharacterProfileField[] = ['description', 'personalityTraitsText', 'preferencesText'];
const clean = (value: unknown, max = CHARACTER_PROFILE_POLICY_V1.maxDescriptionLength): string => typeof value === 'string' ? value.trim().slice(0, max) : '';
const validMode = (value: unknown): value is CharacterProfileUpdateMode => value === 'consolidate' || value === 'evidence-add';

export function ensureCharacterProfileMemory(character: Character, nowHours = Number.MAX_SAFE_INTEGER): CharacterProfileMemory {
  const raw = character.profileMemory as any;
  if (raw?.schemaVersion === 1 && raw.ruleId === 'character-profile-memory-v1' && raw.initial && raw.current) {
    const locked: Record<CharacterProfileField, boolean> = {} as any;
    const updateMode: Record<CharacterProfileField, CharacterProfileUpdateMode> = {} as any;
    for (const field of FIELDS) {
      locked[field] = raw.initial.locked?.[field] === true;
      updateMode[field] = validMode(raw.updateMode?.[field]) ? raw.updateMode[field] : 'consolidate';
    }
    return {
      schemaVersion: 1, ruleId: 'character-profile-memory-v1', policyId: 'character-profile-policy', policyVersion: 1,
      initial: {
        description: clean(raw.initial.description),
        personalityTraitsText: clean(raw.initial.personalityTraitsText, CHARACTER_PROFILE_POLICY_V1.maxTraitLength),
        preferencesText: clean(raw.initial.preferencesText, CHARACTER_PROFILE_POLICY_V1.maxTraitLength), locked,
      },
      current: {
        description: clean(raw.current.description),
        personalityTraitsText: clean(raw.current.personalityTraitsText, CHARACTER_PROFILE_POLICY_V1.maxTraitLength),
        preferencesText: clean(raw.current.preferencesText, CHARACTER_PROFILE_POLICY_V1.maxTraitLength),
      }, updateMode,
      lastProfileUpdateAtHours: Number.isFinite(raw.lastProfileUpdateAtHours)
        ? Math.max(0, Math.min(nowHours, raw.lastProfileUpdateAtHours)) : 0,
    };
  }
  return {
    schemaVersion: 1, ruleId: 'character-profile-memory-v1', policyId: 'character-profile-policy', policyVersion: 1,
    initial: {
      description: clean(character.description),
      personalityTraitsText: clean(character.personalityTraitsText, CHARACTER_PROFILE_POLICY_V1.maxTraitLength),
      preferencesText: clean(character.preferences?.text, CHARACTER_PROFILE_POLICY_V1.maxTraitLength),
      // Legacy lock flags migrate to explicit initial-setting locks.
      locked: {
        description: false,
        personalityTraitsText: false,
        preferencesText: character.preferences?.isLocked === true,
      },
    },
    current: { description: '', personalityTraitsText: '', preferencesText: '' },
    updateMode: {
      description: character.descriptionAddOnly === true ? 'evidence-add' : 'consolidate',
      personalityTraitsText: character.personalityTraitsAddOnly === true ? 'evidence-add' : 'consolidate',
      preferencesText: 'consolidate',
    },
    lastProfileUpdateAtHours: Number.isFinite(nowHours) && nowHours < Number.MAX_SAFE_INTEGER ? Math.max(0, nowHours) : 0,
  };
}

export function combineProfileText(initial: string, current: string): string {
  const a = clean(initial), b = clean(current);
  if (!a) return b;
  if (!b || a === b || a.includes(b)) return a;
  if (b.includes(a)) return b;
  return `${a}\n\n【经历后的现状归纳】\n${b}`;
}

export function buildCharacterBehaviorProfile<T extends Character>(character: T): T {
  const memory = ensureCharacterProfileMemory(character);
  return {
    ...character,
    description: combineProfileText(memory.initial.description, memory.current.description),
    personalityTraitsText: combineProfileText(memory.initial.personalityTraitsText, memory.current.personalityTraitsText),
    preferences: {
      ...(character.preferences || { text: '', isLocked: false }),
      text: combineProfileText(memory.initial.preferencesText, memory.current.preferencesText),
      // Effective behavior context is not blocked by the legacy preference lock.
      isLocked: false,
    },
  };
}

export function extractCurrentProfileText(initial: string, candidate: unknown): string {
  const value = clean(candidate, 6000);
  if (!value) return '';
  const marker = '【经历后的现状归纳】';
  const markerIndex = value.indexOf(marker);
  if (markerIndex >= 0) return value.slice(markerIndex + marker.length).trim();
  const baseline = clean(initial);
  if (baseline && value === baseline) return '';
  if (baseline && value.startsWith(baseline)) return value.slice(baseline.length).replace(/^\s*[。；;，,\n]+\s*/, '').trim();
  // Narrative-turn proposals are generated from the combined baseline+current view.
  // If the baseline prefix disappears, treat it as an unsafe rewrite rather than
  // silently moving the initial definition into the mutable current summary.
  if (baseline) return '';
  return value;
}

export function updateCharacterProfileCurrent(
  character: Character,
  proposed: { description: string; personalityTraitsText: string; preferencesText: string },
  nowHours: number,
): CharacterProfileMemory {
  const memory = ensureCharacterProfileMemory(character, nowHours);
  const current = { ...memory.current };
  for (const field of FIELDS) {
    // Initial locks protect only the baseline snapshot; current-state summaries may still evolve.
    const value = clean(proposed[field], field === 'description' ? CHARACTER_PROFILE_POLICY_V1.maxDescriptionLength : CHARACTER_PROFILE_POLICY_V1.maxTraitLength);
    if (!value) continue;
    // Both modes produce one consolidated current snapshot. evidence-add asks the
    // model to retain supported facts, but never concatenates raw monthly output.
    current[field] = value;
  }
  return { ...memory, current, lastProfileUpdateAtHours: nowHours };
}

export function updateCharacterProfileInitial(
  character: Character,
  field: CharacterProfileField,
  value: string,
  locked?: boolean,
): CharacterProfileMemory {
  const memory = ensureCharacterProfileMemory(character);
  const initial = { ...memory.initial, locked: { ...memory.initial.locked } };
  if (locked !== undefined) initial.locked[field] = locked;
  if (value !== undefined && !initial.locked[field]) initial[field] = clean(value, field === 'description' ? CHARACTER_PROFILE_POLICY_V1.maxDescriptionLength : CHARACTER_PROFILE_POLICY_V1.maxTraitLength);
  return { ...memory, initial };
}

export function updateCharacterProfileMode(
  character: Character,
  field: CharacterProfileField,
  mode: CharacterProfileUpdateMode,
): CharacterProfileMemory {
  const memory = ensureCharacterProfileMemory(character);
  return { ...memory, updateMode: { ...memory.updateMode, [field]: mode } };
}
