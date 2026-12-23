/**
 * OPT-PLAN-V2.0 §L1-1 RuleProtocol — 每回合任务契约
 * 术语约束：AI 仅为剧情架构师/工具，不扮演任何角色；
 * NPC 各自有完整逻辑边界。禁止使用「演员」等表演语义。
 */
import { CHARACTER_AUTHORITY_FIELDS } from '../domain/psCatalog';
import { eroticInteractionRules } from '../content/rules/eroticInteractionRules';
import { storyInteractionRules } from '../content/rules/storyInteractionRules';

export type GameMode = 'story' | 'erotic' | 'cruise';

export type RuleProtocol = {
  version: string;
  mode: GameMode;
  intent: string;
  forbiddenOverwrite: string[];
  maxRetries: number;
  systemRulesText: string;
  schemaHint: string;
  /** 当前场景应被描述的人物姓名列表（在场人物，非「演员」） */
  scenePresence: string[];
  authoritySummary: string;
  architectNote: string;
};

export function buildRuleProtocol(opts: {
  mode: GameMode;
  intent: string;
  scenePresence?: string[];
  /** @deprecated 使用 scenePresence；保留兼容旧调用 */
  actors?: string[];
  authoritySummary?: string;
}): RuleProtocol {
  const isErotic = opts.mode === 'erotic';
  const presence = opts.scenePresence || opts.actors || [];
  return {
    version: '1.1',
    mode: opts.mode,
    intent: opts.intent || '',
    forbiddenOverwrite: [
      ...CHARACTER_AUTHORITY_FIELDS,
      'cultivationLevel',
      'cultivationAptitude',
      'spiritAptitude',
      'enlightenmentAptitude',
      'strengthAptitude',
      'agilityAptitude',
      'constitutionAptitude',
      'charmAptitude',
    ],
    maxRetries: 2,
    systemRulesText: isErotic ? eroticInteractionRules : storyInteractionRules,
    schemaHint:
      '输出 JSON：story, options, charactersInScene, itemsInScene, affinityChanges；禁止覆盖权威字段。AI 仅为架构师工具，不扮演任何人物。',
    scenePresence: presence,
    authoritySummary: opts.authoritySummary || '',
    architectNote:
      '你是剧情架构师工具，不是扮演者。每个 NPC 有独立逻辑边界；你只根据其设定与情境生成符合边界的描述与反应，玩家指令仅作催化剂。',
  };
}

export function protocolSystemPrefix(p: RuleProtocol): string {
  return [
    `【RuleProtocol v${p.version} mode=${p.mode}】`,
    p.architectNote,
    `意图：${p.intent}`,
    `禁止覆盖字段：${p.forbiddenOverwrite.join('、')}`,
    p.scenePresence.length ? `在场人物：${p.scenePresence.join('、')}` : '',
    p.authoritySummary ? `权威摘要：${p.authoritySummary}` : '',
    p.schemaHint,
  ]
    .filter(Boolean)
    .join('\n');
}
