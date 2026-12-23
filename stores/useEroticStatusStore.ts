import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { EroticStatusCard, Character } from '../types';
import { idbStorage } from '../services/persistentStorage';
import { assertFemaleContentPayload, sanitizeLegacyFemaleContentPayload } from '../domain/worldContentPolicy';
import { buildCharacterBehaviorProfile } from '../domain/characterProfileRules';
import '../domain/v216ModelExtensions';

interface EroticStatusState {
    cards: Record<string, EroticStatusCard>;
    getCard: (name: string) => EroticStatusCard | null;
    upsertCard: (card: EroticStatusCard) => void;
    resetSceneCounters: () => void;
    clearAll: () => void;
}

const emptyBody = () => ({
    lips: '',
    breasts: '',
    vagina: '',
    hips: '',
    anus: '',
    legs: '',
    pose: '',
});

const emptyStats = () => ({
    totalOrgasmsWithProtagonist: 0,
    sceneOrgasms: 0,
    totalCreampies: 0,
    sceneCreampies: 0,
});

export function createEmptyEroticCard(name: string, partial?: Partial<EroticStatusCard>): EroticStatusCard {
    return {
        characterName: name,
        identity: partial?.identity || '',
        appearance: partial?.appearance || '',
        attire: partial?.attire || '',
        personality: partial?.personality || '',
        fetishes: partial?.fetishes || '',
        currentMood: partial?.currentMood || '',
        currentThought: partial?.currentThought || '',
        desireValue: typeof partial?.desireValue === 'number' ? partial.desireValue : 20,
        bodyDetails: { ...emptyBody(), ...(partial?.bodyDetails || {}) },
        stats: { ...emptyStats(), ...(partial?.stats || {}) },
        updatedAtSegmentId: partial?.updatedAtSegmentId,
    };
}

/** 从角色面板同步外貌/性格/身份等底层字段 */
export function buildCardFromCharacter(ch: Character, prev?: EroticStatusCard | null): EroticStatusCard {
    ch = buildCharacterBehaviorProfile(ch);
    const base = prev || createEmptyEroticCard(ch.name);
    const appearance = [
        ch.height ? `身高${ch.height}` : '',
        ch.bodyType ? `身材：${ch.bodyType}` : '',
        ch.description || '',
    ].filter(Boolean).join('。');
    const identity = (ch.preferences?.text || '').replace(/^身份[:：]\s*/, '') || base.identity;
    return {
        ...base,
        characterName: ch.name,
        identity: identity || base.identity,
        appearance: appearance || base.appearance,
        personality: ch.personalityTraitsText || base.personality,
        // attire / mood / thought / body 由场景文本更新，这里不抹掉已有值
        attire: base.attire,
        fetishes: base.fetishes,
        currentMood: base.currentMood,
        currentThought: base.currentThought,
        desireValue: base.desireValue,
        bodyDetails: { ...emptyBody(), ...base.bodyDetails },
        stats: { ...emptyStats(), ...base.stats },
    };
}

/** 根据当前场景文本补全情欲分项（不全空着） */
export function mergeCardFromSceneText(card: EroticStatusCard, storyText: string): EroticStatusCard {
    const text = storyText || '';
    const desireBump = /高潮|内射|插入|呻吟|湿|发情|情欲|做爱|双修|吞吐|摩擦/.test(text) ? 10 : 3;
    const orgasm = /高潮/.test(text) ? 1 : 0;
    const cream = /内射|中出/.test(text) ? 1 : 0;

    // 粗提取：用整段场景作情绪，并尽量拆出着装关键词
    const attireHint = (text.match(/(?:穿着|身穿|穿著)([^。！？\n]{4,40})/) || [])[1]
        || (text.match(/((?:蕾丝|丝袜|睡裙|内衣|旗袍|制服)[^。！？\n]{0,30})/) || [])[1]
        || card.attire
        || '见当前场景描写';

    const thoughtHint = (text.match(/(?:心想|内心|暗想)[：:「『]?([^」』。\n]{4,40})/) || [])[1]
        || card.currentThought
        || '（沉浸在当下的情欲与关系张力中）';

    const fetishHint = card.fetishes
        || (/丝袜|足|乳|调教|露出|母子|禁忌/.test(text + card.appearance + card.personality)
            ? '从性格与场景中流露出的禁忌与感官偏好（随剧情细化）'
            : '尚待剧情进一步揭示');

    const pick = (re: RegExp, fallback: string) => {
        const m = text.match(re);
        return (m && m[1]) ? m[1].trim() : fallback;
    };

    return {
        ...card,
        attire: attireHint,
        fetishes: fetishHint,
        currentMood: text.slice(0, 220) || card.currentMood || '情绪随场景变化',
        currentThought: thoughtHint,
        desireValue: Math.max(0, Math.min(100, (card.desireValue || 20) + desireBump)),
        bodyDetails: {
            lips: pick(/(唇[^。！？\n]{2,30}|口红[^。！？\n]{2,20})/, card.bodyDetails?.lips || '唇瓣状态随场景变化'),
            breasts: pick(/(乳[^。！？\n]{2,40}|胸[^。！？\n]{2,30})/, card.bodyDetails?.breasts || '胸部状态随场景与情欲变化'),
            vagina: pick(/(穴[^。！？\n]{2,40}|蜜[^。！？\n]{2,30}|下体[^。！？\n]{2,30})/, card.bodyDetails?.vagina || '私处状态随情欲与动作变化'),
            hips: pick(/(臀[^。！？\n]{2,40})/, card.bodyDetails?.hips || '臀部线条与动作随场景变化'),
            anus: pick(/(肛[^。！？\n]{2,30}|后庭[^。！？\n]{2,30})/, card.bodyDetails?.anus || '后庭状态视互动而定'),
            legs: pick(/(腿[^。！？\n]{2,40}|丝袜[^。！？\n]{2,40}|足[^。！？\n]{2,30})/, card.bodyDetails?.legs || '腿与足部装扮/姿态见场景'),
            pose: pick(/(姿势[^。！？\n]{2,40}|跪[^。！？\n]{2,20}|躺[^。！？\n]{2,20}|坐[^。！？\n]{2,20})/, card.bodyDetails?.pose || '姿态见当前场景描写'),
        },
        stats: {
            totalOrgasmsWithProtagonist: (card.stats?.totalOrgasmsWithProtagonist || 0) + orgasm,
            sceneOrgasms: (card.stats?.sceneOrgasms || 0) + orgasm,
            totalCreampies: (card.stats?.totalCreampies || 0) + cream,
            sceneCreampies: (card.stats?.sceneCreampies || 0) + cream,
        },
    };
}

export const useEroticStatusStore = create<EroticStatusState>()(
    persist(
        (set, get) => ({
            cards: {},
            getCard: (name) => get().cards[name] || null,
            upsertCard: (card) => {
                assertFemaleContentPayload(card, `女性状态卡 ${card.characterName} Store 写入`);
                set(state => ({ cards: { ...state.cards, [card.characterName]: card } }));
            },
            resetSceneCounters: () => set(state => {
                const next: Record<string, EroticStatusCard> = {};
                for (const [k, c] of Object.entries(state.cards)) {
                    next[k] = {
                        ...c,
                        stats: { ...c.stats, sceneOrgasms: 0, sceneCreampies: 0 },
                    };
                }
                return { cards: next };
            }),
            clearAll: () => set({ cards: {} }),
        }),
        {
            name: 'visualNovelEroticStatus_v9',
            storage: {
                getItem: async (name) => {
                    const str = await idbStorage.getItem(name);
                    if (!str) return null;
                    try {
                        const parsed = JSON.parse(str);
                        const persistedState = parsed?.state;
                        if (persistedState?.cards && typeof persistedState.cards === 'object') {
                            const safeCards: Record<string, EroticStatusCard> = {};
                            for (const [key, card] of Object.entries(persistedState.cards as Record<string, EroticStatusCard>)) {
                                try {
                                    assertFemaleContentPayload({ characterName: key }, `女性状态卡旧档索引[${key}]`);
                                    const safe = sanitizeLegacyFemaleContentPayload(card, `女性状态卡旧档[${key}]`);
                                    assertFemaleContentPayload(safe, `女性状态卡旧档[${key}]`);
                                    if (safe.characterName !== key) throw new Error('状态卡索引与角色名称不一致');
                                    safeCards[key] = safe;
                                } catch { /* Invalid historical card is excluded, never rehydrated into active state. */ }
                            }
                            parsed.state = { ...persistedState, cards: safeCards };
                        }
                        return parsed;
                    } catch { return null; }
                },
                setItem: async (name, value) => {
                    const cards = (value as any)?.state?.cards;
                    if (cards && typeof cards === 'object') {
                        for (const [key, card] of Object.entries(cards as Record<string, EroticStatusCard>)) {
                            assertFemaleContentPayload({ characterName: key }, `女性状态卡索引 ${key} 持久化校验`);
                            assertFemaleContentPayload(card, `女性状态卡 ${key} 持久化校验`);
                        }
                    }
                    await idbStorage.setItem(name, JSON.stringify(value));
                },
                removeItem: async (name) => { await idbStorage.removeItem(name); },
            },
        }
    )
);
