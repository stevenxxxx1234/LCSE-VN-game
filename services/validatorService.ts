export interface ValidationResult {
    isValid: boolean;
    sanitizedText: string;
    errors: string[];
}

// Rule: Forbid '神' as a standalone entity, but allow in specific compound words.
// (?<!...) is a negative lookbehind. It asserts that the preceding characters do not match the given pattern.
// (?!...) is a negative lookahead. It asserts that the following characters do not match the given pattern.
// This regex will match '神' unless it is preceded by '眼' or '精', or followed by '经' or '态'.
const FORBIDDEN_GOD_REGEX = /(?<![眼精])神(?![经态])/g;

// Rule: Forbid characters representing animals and non-human entities.
// This list is curated from the user's rules. '神' is removed and handled by its specific regex.
// Object/plant words are removed because the rule is about *metaphors*, not the words themselves.
const FORBIDDEN_ENTITY_CHARS_REGEX = /[龙蛇马虎豹猿猫狗猪牛羊鼠狐狸妖魔鬼怪仙佛天使]/g;

// Rule: Forbid specific metaphor-implying words when used for comparison, but allow them in common idioms.
// The regex for '似' allows it within '相似' and '似曾相识'.
const FORBIDDEN_METAPHOR_SIMILAR_REGEX = /(?<![相曾])似(?!曾)/g;
const FORBIDDEN_METAPHOR_WORDS_REGEX = /(像|如|仿佛)/g;

// Rule: Forbid specific descriptive words that are tied to non-human concepts.
const FORBIDDEN_DESCRIPTIVE_WORDS: string[] = [
    '妖艳',
    '慵懒',
    '魔鬼身材',
    '天使容颜',
    '缠',
];

/**
 * Validates and actively sanitizes AI-generated text based on the user's strict rules.
 * Instead of relying on AI to retry, this function directly removes/replaces forbidden content.
 * @param text The raw text from the AI.
 * @returns A ValidationResult object containing the outcome and the purified text.
 */
export function validateAndSanitize(text: string): ValidationResult {
    const errors: string[] = [];
    let sanitizedText = text;
    const replacement = '[内容修正]';

    // 1. Sanitize '神' in forbidden contexts.
    if (FORBIDDEN_GOD_REGEX.test(sanitizedText)) {
        errors.push("包含违禁词 '神' (在非 '眼神'/'精神'/'神态' 等允许的语境中)");
        sanitizedText = sanitizedText.replace(FORBIDDEN_GOD_REGEX, replacement);
    }

    // 2. Sanitize forbidden animal/entity characters.
    const entityMatch = sanitizedText.match(FORBIDDEN_ENTITY_CHARS_REGEX);
    if (entityMatch) {
        const uniqueChars = [...new Set(entityMatch)];
        errors.push(`包含违禁实体字符: ${uniqueChars.join(', ')}`);
        sanitizedText = sanitizedText.replace(FORBIDDEN_ENTITY_CHARS_REGEX, replacement);
    }

    // 3. Sanitize forbidden metaphor words.
    // 3.1. Specific check for '似' to allow common idioms.
    if (FORBIDDEN_METAPHOR_SIMILAR_REGEX.test(sanitizedText)) {
        errors.push(`检测到潜在的违规比喻 (使用 '似')`);
        sanitizedText = sanitizedText.replace(FORBIDDEN_METAPHOR_SIMILAR_REGEX, replacement);
    }
    // 3.2. General check for other common metaphor words.
    const metaphorMatch = sanitizedText.match(FORBIDDEN_METAPHOR_WORDS_REGEX);
    if (metaphorMatch) {
        const uniqueWords = [...new Set(metaphorMatch)];
        errors.push(`检测到潜在的违规比喻 (使用: ${uniqueWords.join(', ')})`);
        sanitizedText = sanitizedText.replace(FORBIDDEN_METAPHOR_WORDS_REGEX, replacement);
    }

    // 4. Sanitize forbidden descriptive words.
    for (const word of FORBIDDEN_DESCRIPTIVE_WORDS) {
        if (sanitizedText.includes(word)) {
            errors.push(`包含违禁描述词: '${word}'`);
            sanitizedText = sanitizedText.replace(new RegExp(word, 'g'), replacement);
        }
    }

    return {
        isValid: errors.length === 0,
        sanitizedText: sanitizedText,
        errors: [...new Set(errors)], // Return unique errors
    };
}