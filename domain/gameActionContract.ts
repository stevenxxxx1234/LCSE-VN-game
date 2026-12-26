import type { Goal } from '../types';
import type { DualCultivationSceneRequest } from './dualCultivationSceneRules';
import { STORY_CRUISE_RULESET_V1 } from './storyCruiseRules';

/**
 * Versioned application contract for player-facing game actions.
 * This describes which interaction entry point was used; it does not define
 * character relationships, affinity rules, narrative rules, or adult-mode rules.
 */
// UI terminology: `story` means 剧情互动模式; `erotic` means 情爱交互模式.
// These are request entry points only. They share the same characters, affinity records,
// relationship types, progression and RelationEdge store; mode never partitions social data.
export type GameActionMode = 'story' | 'erotic';

export type GameActionSource =
    | 'main-input'
    | 'story-quick-choice'
    | 'story-panel-action'
    | 'story-map-action'
    | 'story-cruise'
    | 'erotic-main-input'
    | 'erotic-quick-choice'
    | 'erotic-panel-action'
    | 'faction-interview-panel'
    | 'system';

export type GameActionKind = 'standard' | 'story-cruise';

export interface GameActionRequest {
    schemaVersion: 2;
    actionKind: GameActionKind;
    requestId: string;
    mode: GameActionMode;
    source: GameActionSource;
    prompt: string;
    generateText: boolean;
    hoursToAdvance: number;
    trackedGoal: Goal | null;
    /** UI selection only: chosen targets are not separate character or relationship entities. */
    targetNames: string[];
    /** Stable IDs resolved at submission time; names remain a legacy/display projection. */
    targetCharacterIds: string[];
    createdAt: number;
    /** Typed scene-only payload; omitted on every ordinary interaction. */
    dualCultivationScene?: DualCultivationSceneRequest;
}

export interface GameActionRequestInput {
    mode: GameActionMode;
    source: GameActionSource;
    actionKind?: GameActionKind;
    prompt: string;
    generateText: boolean;
    hoursToAdvance: number;
    trackedGoal?: Goal | null;
    /** Optional immutable request-scoped target override; does not write the global UI selection stores. */
    targetNames?: string[];
    /** Internal caller may join a pre-captured transaction for setup + scene atomicity. */
    turnTransactionId?: string;
    /** Runs after the narrative segment is prepared but before its enclosing TurnTransaction commits. */
    onNarrativePrepared?: (receipt: { segmentId: string; storyText: string }) => void | Promise<void>;
    /** Selected female-NPC dual techniques and requested scene duration. */
    dualCultivationScene?: DualCultivationSceneRequest;
}

export interface ModeTargetSelection {
    /** Targets selected in the story interaction panel. */
    storyInteractionTargets: readonly string[];
    /** Targets selected in the existing erotic interaction panel. */
    interactionTargets: readonly string[];
}

function createRequestId(): string {
    const cryptoApi = globalThis.crypto;
    if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
    return `game-action-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Selects the target list belonging to the active interaction entry point.
 * No character/relationship data is copied, partitioned, or changed here.
 */
export function selectTargetsForMode(mode: GameActionMode, selection: ModeTargetSelection): string[] {
    const source = mode === 'erotic' ? selection.interactionTargets : selection.storyInteractionTargets;
    const seen = new Set<string>();
    const result: string[] = [];
    for (const candidate of source) {
        if (typeof candidate !== 'string') continue;
        const name = candidate.trim();
        if (!name || seen.has(name)) continue;
        seen.add(name);
        result.push(name);
    }
    return result;
}

/** Resolve an explicit per-request target snapshot without mutating either persisted UI target list. */
export function selectTargetsForGameAction(
    input: GameActionRequestInput,
    selection: ModeTargetSelection,
): string[] {
    if (input.targetNames === undefined) return selectTargetsForMode(input.mode, selection);
    if (!Array.isArray(input.targetNames)
        || input.targetNames.some(name => typeof name !== 'string')) {
        throw new Error('行动目标覆盖必须是字符串数组');
    }
    const scoped: ModeTargetSelection = input.mode === 'erotic'
        ? { storyInteractionTargets: [], interactionTargets: input.targetNames }
        : { storyInteractionTargets: input.targetNames, interactionTargets: [] };
    return selectTargetsForMode(input.mode, scoped);
}

export function createGameActionRequest(
    input: GameActionRequestInput,
    selection: ModeTargetSelection,
    now = Date.now(),
    requestId = createRequestId(),
    targetCharacterIds: string[] = [],
): GameActionRequest {
    return {
        schemaVersion: 2,
        actionKind: input.actionKind ?? 'standard',
        requestId,
        mode: input.mode,
        source: input.source,
        prompt: input.prompt,
        generateText: input.generateText,
        hoursToAdvance: input.hoursToAdvance,
        trackedGoal: input.trackedGoal ?? null,
        targetNames: selectTargetsForGameAction(input, selection),
        targetCharacterIds: [...targetCharacterIds],
        createdAt: now,
        ...(input.dualCultivationScene ? { dualCultivationScene: {
            durationHours: input.dualCultivationScene.durationHours,
            participants: input.dualCultivationScene.participants.map(row => ({
                characterId: row.characterId, abilityIds: [...row.abilityIds],
            })),
        } } : {}),
    };
}

export interface GameActionRequestValidation {
    ok: boolean;
    errors: string[];
}

export function validateGameActionRequest(value: unknown): GameActionRequestValidation {
    const errors: string[] = [];
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return { ok: false, errors: ['行动请求必须是对象'] };
    }
    const request = value as Record<string, unknown>;
    if (request.schemaVersion !== 2) errors.push('不支持的行动请求版本');
    if (request.actionKind !== 'standard' && request.actionKind !== 'story-cruise') errors.push('无效的行动类型');
    if (typeof request.requestId !== 'string' || !request.requestId.trim()) errors.push('缺少行动请求 ID');
    if (request.mode !== 'story' && request.mode !== 'erotic') errors.push('无效的交互入口模式');
    const allowedSources: GameActionSource[] = [
        'main-input', 'story-quick-choice', 'story-panel-action', 'story-map-action', 'story-cruise',
        'erotic-main-input', 'erotic-quick-choice', 'erotic-panel-action', 'faction-interview-panel', 'system',
    ];
    if (typeof request.source !== 'string' || !allowedSources.includes(request.source as GameActionSource)) {
        errors.push('无效的行动来源');
    } else if (request.mode === 'story' && request.source.startsWith('erotic-')) {
        errors.push('情爱交互来源不能提交为剧情模式行动');
    } else if (request.mode === 'erotic' && request.source.startsWith('story-')) {
        errors.push('剧情互动来源不能提交为情爱模式行动');
    } else if (request.mode === 'erotic' && request.source === 'main-input') {
        errors.push('剧情主输入来源不能提交为情爱模式行动');
    }
    if (request.actionKind === 'story-cruise' && request.mode !== 'story') errors.push('天道巡航只能从剧情模式发起');
    if (request.actionKind === 'story-cruise' && request.source !== 'story-cruise') errors.push('天道巡航行动来源不匹配');
    if (request.source === 'story-cruise' && request.actionKind !== 'story-cruise') errors.push('巡航来源必须使用巡航行动类型');
    if (typeof request.prompt !== 'string' || !request.prompt.trim()) errors.push('行动内容不能为空');
    if (typeof request.generateText !== 'boolean') errors.push('generateText 必须是布尔值');
    if (request.actionKind === 'story-cruise' && request.generateText !== true) errors.push('天道巡航必须使用故事生成通道');
    if (typeof request.hoursToAdvance !== 'number' || !Number.isFinite(request.hoursToAdvance) || request.hoursToAdvance < 0) {
        errors.push('推进时间必须是大于或等于零的有限数值');
    }
    if (request.actionKind === 'story-cruise'
        && (typeof request.hoursToAdvance !== 'number'
            || !Number.isSafeInteger(request.hoursToAdvance)
            || request.hoursToAdvance <= 0
            || request.hoursToAdvance > STORY_CRUISE_RULESET_V1.maxDurationHours)) {
        errors.push(`巡航跨度必须为正整数小时且不超过 ${STORY_CRUISE_RULESET_V1.maxDurationYears} 个游戏年（每年 ${STORY_CRUISE_RULESET_V1.daysPerYear} 天）`);
    }
    if (!Array.isArray(request.targetNames) || !request.targetNames.every(name => typeof name === 'string' && !!name.trim())) {
        errors.push('行动目标必须是有效的人物名称数组');
    } else if (new Set(request.targetNames as string[]).size !== request.targetNames.length) {
        errors.push('行动目标不能重复');
    } else if (request.mode === 'erotic' && request.targetNames.length === 0) {
        errors.push('情爱交互行动必须具有已选择的互动目标');
    }
    if (!Array.isArray(request.targetCharacterIds) || !request.targetCharacterIds.every(id => typeof id === 'string' && /^char_[A-Za-z0-9_-]{8,80}$/.test(id))) {
        errors.push('行动稳定目标 ID 必须是有效的数组');
    } else if (new Set(request.targetCharacterIds as string[]).size !== request.targetCharacterIds.length) {
        errors.push('行动稳定目标 ID 不能重复');
    } else if (Array.isArray(request.targetNames) && request.targetCharacterIds.length !== request.targetNames.length) {
        errors.push('行动目标姓名和稳定 ID 数量不一致');
    }
    if (request.dualCultivationScene !== undefined) {
        const scene = request.dualCultivationScene as Record<string, unknown>;
        if (!scene || typeof scene !== 'object' || Array.isArray(scene)) {
            errors.push('双修场景结构无效');
        } else {
            if (request.mode !== 'erotic' || request.actionKind !== 'standard'
                || request.source !== 'erotic-panel-action' || request.generateText !== true) {
                errors.push('双修场景只能通过既有情爱快捷互动文本入口提交');
            }
            if (typeof scene.durationHours !== 'number' || !Number.isInteger(scene.durationHours)
                || scene.durationHours <= 0 || scene.durationHours > 24 * 365 * 10
                || scene.durationHours !== request.hoursToAdvance) {
                errors.push('双修场景时长必须为正整数小时，并与本轮时间推进量一致');
            }
            if (!Array.isArray(scene.participants) || scene.participants.length < 1 || scene.participants.length > 32) {
                errors.push('双修场景参与者数量无效');
            } else {
                const ids: string[] = [];
                for (const value of scene.participants) {
                    if (!value || typeof value !== 'object' || Array.isArray(value)) {
                        errors.push('双修参与者结构无效');
                        continue;
                    }
                    const participant = value as Record<string, unknown>;
                    if (typeof participant.characterId !== 'string'
                        || !/^char_[A-Za-z0-9_-]{8,80}$/.test(participant.characterId)) {
                        errors.push('双修参与者必须具有稳定 CharacterId');
                    } else ids.push(participant.characterId);
                    if (!Array.isArray(participant.abilityIds) || participant.abilityIds.length < 1
                        || participant.abilityIds.length > 32
                        || !participant.abilityIds.every(id => typeof id === 'string' && !!id.trim())
                        || new Set(participant.abilityIds as string[]).size !== participant.abilityIds.length) {
                        errors.push('每位双修参与者必须选择至少一项不重复的双修功法');
                    }
                }
                if (new Set(ids).size !== ids.length) errors.push('双修参与者不能重复');
                if (Array.isArray(request.targetCharacterIds) && ids.length === scene.participants.length) {
                    const targetIds = [...request.targetCharacterIds as string[]].sort();
                    const selectedIds = [...ids].sort();
                    if (targetIds.length !== selectedIds.length
                        || selectedIds.some((id, index) => id !== targetIds[index])) {
                        errors.push('双修参与者必须与本轮情爱互动目标完全一致');
                    }
                }
            }
        }
    }
    if (typeof request.createdAt !== 'number' || !Number.isFinite(request.createdAt) || request.createdAt < 0) {
        errors.push('创建时间无效');
    }
    if (request.trackedGoal !== null && request.trackedGoal !== undefined) {
        const goal = request.trackedGoal as Record<string, unknown>;
        if (typeof goal !== 'object' || Array.isArray(goal) || typeof goal.id !== 'string' || typeof goal.description !== 'string') {
            errors.push('追踪目标结构无效');
        }
    }
    return { ok: errors.length === 0, errors };
}
