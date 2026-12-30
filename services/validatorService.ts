import { findForbiddenFemaleDescriptionTerms, findForbiddenWorldTerms } from '../domain/worldContentPolicy';

export interface ValidationResult {
    isValid: boolean;
    sanitizedText: string;
    errors: string[];
}

// Keep the legacy standalone-"神" rule, while the canonical world policy owns
// all non-human phrases and character-level global bans.
const FORBIDDEN_GOD_REGEX = /(?<![眼精])神(?![经态])/g;

// These two characters were historically included as fragments of the phrases
// “狐狸” and “仙佛”. Preserve their legacy exclusion without treating the
// unrelated characters in “天使” as globally forbidden (e.g. “一天”).
const LEGACY_ENTITY_CHARS_REGEX = /[狸仙佛]/g;
const FEMALE_CONTEXT_REGEX = /她|女人|女性|女子|少女|女修|女NPC|女角色/u;

/**
 * Validates and actively sanitizes AI-generated narrative text.
 *
 * Global content checks are delegated to the same canonical policy used by
 * structured payload validation. Female-only comparison/metaphor checks run
 * only in female-context sentences; mode-specific target-name checks remain
 * enforced by dualModeValidator at the authoritative narrative boundary.
 */
export function validateAndSanitize(text: string): ValidationResult {
    const errors: string[] = [];
    let sanitizedText = text;
    const replacement = '[内容修正]';

    const replaceHits = (hits: string[], message: (hit: string) => string) => {
        for (const hit of [...new Set(hits)].sort((a, b) => b.length - a.length)) {
            if (!sanitizedText.includes(hit)) continue;
            errors.push(message(hit));
            sanitizedText = sanitizedText.replaceAll(hit, replacement);
        }
    };

    // 1. Preserve the established standalone deity-character rule.
    if (FORBIDDEN_GOD_REGEX.test(sanitizedText)) {
        FORBIDDEN_GOD_REGEX.lastIndex = 0;
        errors.push("包含违禁词 '神' (在非 '眼神'/'精神'/'神态' 等允许的语境中)");
        sanitizedText = sanitizedText.replace(FORBIDDEN_GOD_REGEX, replacement);
    }
    FORBIDDEN_GOD_REGEX.lastIndex = 0;

    // 2. Use the canonical global policy rather than a second, narrower and
    // over-broad character set. This keeps “天使” prohibited without banning
    // ordinary uses of “天” or “使”.
    replaceHits(findForbiddenWorldTerms(sanitizedText), hit => `包含全局禁用内容：'${hit}'`);
    replaceHits(sanitizedText.match(LEGACY_ENTITY_CHARS_REGEX) || [], hit => `包含历史禁用实体字：'${hit}'`);

    // 3. Comparison markers and female-description vocabulary are contextual.
    // In particular, 例如/比如/如期/如实/如果/似乎/相似 are not comparisons.
    const femaleSentences = sanitizedText
        .split(/(?<=[。！？!?；;\\n])/u)
        .filter(sentence => FEMALE_CONTEXT_REGEX.test(sentence));
    const femaleHits = femaleSentences.flatMap(sentence => findForbiddenFemaleDescriptionTerms(sentence));
    replaceHits(femaleHits, hit => `检测到女性描述禁用词或比喻：'${hit}'`);

    return {
        isValid: errors.length === 0,
        sanitizedText,
        errors: [...new Set(errors)],
    };
}
