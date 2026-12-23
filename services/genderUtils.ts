import { FEMALE_GENDER_MARKERS, isFemaleGenderLabel } from '../domain/genderRules';

/**
 * 二元性别体系：仅「男性」「女性」。
 * 识别不依赖死板枚举「女/女性」，亲属称谓、职业前缀、外貌描写均可推断。
 */

export type SexKind = 'male' | 'female';
export type CanonicalGender = '男性' | '女性';

/** 强男性标记 */
const MALE_STRONG = [
    '男性', '男的', '男人', '男子', '少年', '小伙', '先生', '帅哥',
    '爸爸', '父亲', '爸', '爹', '叔叔', '舅舅', '伯父', '姑父', '公公', '岳父',
    '哥哥', '弟弟', '哥', '弟',
    '丈夫', '老公', '男友', '男朋友',
    '儿子', '孙子', '侄子', '外甥',
    '男老师', '男教师', '男老板', '男上司', '男同事', '男同学', '男学生',
    '男保安', '男医生', '警察叔叔',
    '他',
];

export function normalizeSex(gender: string | undefined | null): SexKind {
    const g = (gender || '').trim();
    if (!g) return 'male'; // 缺省按男性，避免错误进入女性情爱链路
    if (isFemaleSex(g)) return 'female';
    return 'male';
}

export function isMaleSex(gender: string | undefined | null): boolean {
    return normalizeSex(gender) === 'male';
}

export function isFemaleSex(gender: string | undefined | null): boolean {
    return isFemaleGenderLabel(gender);
}

export function areOppositeSex(a: string | undefined | null, b: string | undefined | null): boolean {
    return normalizeSex(a) !== normalizeSex(b);
}

/** 强制规范为游戏唯一允许的两个性别文案 */
export function canonicalizeGender(gender: string | undefined | null): CanonicalGender {
    return isFemaleSex(gender) ? '女性' : '男性';
}

/**
 * 从角色名 + 上下文推断性别。
 * 优先级：显式性别词 > 亲属/职业标记 > 「她/他」指代 > 外貌词 > 默认男性
 */
export function inferGenderFromText(name: string, contextText: string): CanonicalGender {
    const nameTrim = (name || '').trim();
    const ctx = contextText || '';
    // 取名字附近窗口 + 全文弱信号
    const idx = ctx.indexOf(nameTrim);
    const window = idx >= 0
        ? ctx.slice(Math.max(0, idx - 40), Math.min(ctx.length, idx + nameTrim.length + 80))
        : '';
    const blob = `${nameTrim} ${window} ${ctx}`;

    let femaleScore = 0;
    let maleScore = 0;

    for (const k of FEMALE_GENDER_MARKERS) {
        if (blob.includes(k)) femaleScore += k.length >= 2 ? 2 : 1;
    }
    for (const k of MALE_STRONG) {
        if (blob.includes(k)) maleScore += k.length >= 2 ? 2 : 1;
    }

    // 名字本身含女/男
    if (/女|姐|妹|妈|娘|姨|妇|婆|妃|姬/.test(nameTrim)) femaleScore += 3;
    if (/男|爷|哥|弟|爹|叔|伯/.test(nameTrim)) maleScore += 3;

    if (femaleScore > maleScore) return '女性';
    if (maleScore > femaleScore) return '男性';
    // 窗口内「她」多于「他」
    const her = (window.match(/她/g) || []).length;
    const him = (window.match(/他/g) || []).length;
    if (her > him) return '女性';
    if (him > her) return '男性';
    return '男性';
}

/** AI 叙事协议：首次出场必须带性别标识（写入 system 提示） */
export const GENDER_NARRATIVE_PROTOCOL = `
【性别硬性协议——仅人类男性/女性，禁止第三性、非人、妖兽、变性】
1. 每个首次出场的具名角色必须在 charactersInScene 中给出 gender，且只能是「男性」或「女性」。
2. 正文必须有与性别一致的标识性表述：
   - 女性：如「女老师」「女老板」「他的妹妹/妈妈」等，并应有符合女性的外貌特征描写（面容、身材、双乳曲线等，适度）。
   - 男性：如「男保安」「男学生」或直接写明男性即可，不必过多外貌描写。
3. 禁止出现非人类、妖兽、机械性转、无性别等设定。
4. 系统侧会把所有性别归一为「男性」或「女性」；亲属称谓（妹妹/妈妈/小姨等）视为女性强特征。
`;
