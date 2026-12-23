/** Shared gender-label classification for policy preflight and authoritative character normalization. */
export const FEMALE_GENDER_MARKERS: readonly string[] = Object.freeze([
    '女性', '女的', '女人', '女子', '女郎', '少女', '姑娘', '小姐', '女士', '淑女',
    '妈妈', '母亲', '妈', '娘', '姨妈', '舅妈', '姑妈', '婶婶', '婆婆', '岳母',
    '姐姐', '妹妹', '姐', '妹', '小姨', '大姨', '姑姑', '阿姨',
    '妻子', '老婆', '媳妇', '夫人', '女友', '女朋友', '恋人',
    '女儿', '孙女', '侄女', '外甥女',
    '女老师', '女教师', '女老板', '女上司', '女同事', '女同学', '女学生', '女秘书',
    '女护士', '女医生', '女警', '空姐', '模特', '明星',
    '她', '双乳', '美乳', '胸部丰满', '裙', '丝袜', '长发披肩',
]);

/**
 * Keep content-policy scoping and the game's canonical sex resolver identical.
 * Explicit male labels win unless the value explicitly contains a female marker,
 * matching the existing two-sex game rule.
 */
export function isFemaleGenderLabel(value: unknown): boolean {
    const gender = String(value || '').trim().normalize('NFKC').toLocaleLowerCase();
    if (!gender) return false;
    if (/^男|男性|男的|男人/u.test(gender) && !/女/u.test(gender)) return false;
    if (/女|female|woman/u.test(gender)) return true;
    return FEMALE_GENDER_MARKERS.some(token => gender.includes(token.toLocaleLowerCase()));
}
