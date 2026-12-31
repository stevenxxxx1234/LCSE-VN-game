import { Character, AIConfig, AIPlatform, WorldEvent, Goal, Country, StorySegment } from '../types';
import { IAIProvider } from './IAiProvider';
import { GeminiProvider } from './geminiProvider';
import { OpenAICompatibleProvider } from './openAICompatibleProvider';
import { useWorldStore } from '../stores/useWorldStore';
import { CharacterSpark, WorldContext, InitialWorldTemplate } from './blueprints';
import { EROTIC_STATUS_PROTOCOL, EroticStatusAiPayload } from './eroticStatusProtocol';
import { assertGeneratedWorldPayload, assertFemaleDescriptionPayload, assertFemaleContentPayload } from '../domain/worldContentPolicy';
import { validateRelationshipProposals } from '../domain/relationshipPresentation';
import { buildCharacterBehaviorProfile, ensureCharacterProfileMemory } from '../domain/characterProfileRules';
import '../domain/v216ModelExtensions';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';
import { validatePlayerJobInterviewStrategyAssessmentContextV1, validatePlayerJobInterviewStrategyTextAssessmentV1, type PlayerJobInterviewStrategyAssessmentContextV1, type PlayerJobInterviewStrategyTextAssessmentV1 } from '../domain/playerJobInterviewAssessmentRules';
import { validatePlayerJobInterviewRoundThoughtContextV1, validatePlayerJobInterviewRoundThoughtSetV1, type PlayerJobInterviewRoundThoughtContextV1, type PlayerJobInterviewRoundThoughtSetV1 } from '../domain/playerJobInterviewRoundResultRules';
import { assertTechniqueDefinitionSuggestionSeeds, validateTechniqueDefinitionTextSuggestions, type TechniqueDefinitionSuggestionSeed, type TechniqueDefinitionTextSuggestion } from '../domain/techniqueLibraryImportRules';
import {
    validateProfessionDefinitionSuggestionSeedsV1,
    validateProfessionDefinitionTextSuggestionsV1,
    type ProfessionDefinitionSuggestionSeedV1,
    type ProfessionDefinitionTextSuggestionV1,
} from '../domain/professionDefinitionAiProposalRules';
import {
    validatePlayerJobInterviewGenerationContextV1,
    validatePlayerJobInterviewerCandidateSeedsV1,
    type PlayerJobInterviewGenerationContextV1,
    type PlayerJobInterviewerCandidateSeedV1,
} from '../domain/playerJobInterviewRules';


// Every provider response crosses this second application-layer guard before
// any caller can build or commit a game-state mutation. Provider checks remain
// in place as the first boundary; this one prevents alternate providers/adapters
// from bypassing the world-content contract.
function validateAiResponse<T>(value: T, source: string): T {
    return assertGeneratedWorldPayload(value, source);
}

// ==================================
//  AI Provider Factory
// ==================================

/**
 * A factory function that selects and returns the appropriate AI provider 
 * based on the provided AI configuration.
 * This acts as the central dispatcher for all AI-related tasks.
 * @param aiConfig The current AI configuration from settings.
 * @returns An instance of a class that implements the IAIProvider interface.
 * @throws {Error} If an unknown AI platform is specified.
 */
function getAiProvider(aiConfig: AIConfig): IAIProvider {
    switch (aiConfig.platform) {
        case AIPlatform.GEMINI:
            return new GeminiProvider(aiConfig);
        case AIPlatform.AIHUBMIX:
        case AIPlatform.TOKENFLUX:
        case AIPlatform.CUSTOM:
            return new OpenAICompatibleProvider(aiConfig);
        default:
            throw new Error(`Unknown AI platform specified in config.`);
    }
}

// ==================================
//  Public Orchestrator Functions
// ==================================
// These functions are the public interface for the rest of the application.
// They use the provider factory to delegate the actual work to the
// currently configured AI platform's implementation.

export async function generateInitialGameData(
    characterDesc: string,
    worldDesc: string,
    storyDirectives: string,
    isNsfw: boolean,
    webSearchEnabled: boolean,
    aiConfig: AIConfig
): Promise<{ storySegment: Omit<import("../types").StorySegment, "id">; protagonist: Character; }> {
    const provider = getAiProvider(aiConfig);
    // Narrative candidates are validated/repaired by the single five-round action-layer gate.
    return await provider.generateInitialGameData(characterDesc, worldDesc, storyDirectives, isNsfw, webSearchEnabled);
}

export async function generateNextGameData(
    storyHistory: string,
    playerChoice: string,
    protagonist: Character,
    followedNPCs: Character[],
    storyDirectives: string,
    isNsfw: boolean,
    webSearchEnabled: boolean,
    aiConfig: AIConfig,
    interactionTargets: Character[],
    isInteraction: boolean,
    trackedGoal: Goal | null,
    hoursToAdvance: number,
    storyInteractionTargets: Character[], // 法则归正: 新增剧情互动目标
    protocolPrefix?: string
): Promise<{ storySegment: Omit<import("../types").StorySegment, "id">; protagonist: Character; }> {
    const provider = getAiProvider(aiConfig);
    return await provider.generateNextGameData(storyHistory, playerChoice, buildCharacterBehaviorProfile(protagonist), followedNPCs.map(buildCharacterBehaviorProfile), storyDirectives, isNsfw, webSearchEnabled, interactionTargets.map(buildCharacterBehaviorProfile), isInteraction, trackedGoal, hoursToAdvance, storyInteractionTargets.map(buildCharacterBehaviorProfile), protocolPrefix);
}

export async function generateStoryCruiseGameData(
    storyHistory: string,
    playerChoice: string,
    protagonist: Character,
    followedNPCs: Character[],
    storyDirectives: string,
    isNsfw: boolean,
    webSearchEnabled: boolean,
    aiConfig: AIConfig,
    trackedGoal: Goal | null,
    hoursToAdvance: number,
    storyInteractionTargets: Character[],
    protocolPrefix?: string
): Promise<{ storySegments: Omit<StorySegment, "id">[]; protagonist: Character; }> {
    const provider = getAiProvider(aiConfig);
    return await provider.generateStoryCruiseGameData(storyHistory, playerChoice, buildCharacterBehaviorProfile(protagonist), followedNPCs.map(buildCharacterBehaviorProfile), storyDirectives, isNsfw, webSearchEnabled, trackedGoal, hoursToAdvance, storyInteractionTargets.map(buildCharacterBehaviorProfile), protocolPrefix);
}

export async function simulateWorldAction(
    prompt: string,
    daysToAdvance: number,
    protagonist: Character,
    aiConfig: AIConfig
): Promise<{ protagonistUpdate: Partial<Character>, worldUpdate: any, newNpcs: Character[], message: string }> {
    const provider = getAiProvider(aiConfig);
    const world = useWorldStore.getState();
    const worldState = {
        countries: world.countries,
        // Only current active immutable definitions are candidates for newly
        // generated abilities; historical versions remain resolvable for
        // existing characters but are not offered as new acquisition choices.
        techniqueLibrary: (world.techniqueLibrary || []).filter(row => row.status === 'active'),
    };
    return validateAiResponse(await provider.simulateWorldAction(prompt, daysToAdvance, buildCharacterBehaviorProfile(protagonist), worldState), 'AI 世界模拟完整响应');
}


export async function adjudicateInteractionAction(
    prompt: string,
    protagonist: Character,
    targets: Character[],
    aiConfig: AIConfig
): Promise<{ protagonistUpdate: Partial<Character>, targetsUpdate: Partial<Character>[], message: string }> {
    const provider = getAiProvider(aiConfig);
    return validateAiResponse(await provider.adjudicateInteractionAction(prompt, buildCharacterBehaviorProfile(protagonist), targets.map(buildCharacterBehaviorProfile)), 'AI 互动裁定完整响应');
}


export async function fetchUpdatedCharacterInfo(character: Character, fullStory: string, aiConfig: AIConfig): Promise<{ description: string; personalityTraitsText: string; preferencesText: string; }> {
    const provider = getAiProvider(aiConfig);
    const memory = ensureCharacterProfileMemory(character);
    const profileCandidate = {
        ...character,
        description: memory.current.description,
        personalityTraitsText: memory.current.personalityTraitsText,
        preferences: { ...(character.preferences || { text: '', isLocked: false }), text: memory.current.preferencesText, isLocked: false },
        descriptionAddOnly: memory.updateMode.description === 'evidence-add',
        personalityTraitsAddOnly: memory.updateMode.personalityTraitsText === 'evidence-add',
        profileMemory: memory,
    };
    const details = validateAiResponse(await provider.fetchUpdatedCharacterInfo(profileCandidate, fullStory), 'AI 人物资料更新完整响应');
    if (character.gender === '女性') assertFemaleDescriptionPayload(details, `AI 女性角色 ${character.name} 资料`);
    return details;
}

export async function generateCharacterSpark(
    name: string,
    gender: string,
    context: WorldContext,
    aiConfig: AIConfig,
): Promise<Omit<CharacterSpark, 'name' | 'gender'>> {
    const provider = getAiProvider(aiConfig);
    const spark = validateAiResponse(await provider.generateCharacterSpark(name, gender, context), 'AI 人物生成完整响应');
    if (gender === '女性' || gender === '女') assertFemaleDescriptionPayload(spark, `AI 女性角色 ${name} 生成资料`);
    const rawCandidates = Array.isArray((spark as any).relationshipCandidates)
        ? (spark as any).relationshipCandidates.map((item: any) => ({
            source: name,
            target: item?.with,
            type: item?.type,
            sourceIdentity: item?.selfIdentity,
            targetIdentity: item?.otherIdentity,
            fullDescription: item?.fullDescription,
            evidence: item?.evidence,
        }))
        : [];
    const verifiedCandidates = validateRelationshipProposals(
        rawCandidates,
        context.fullStory,
        [...new Set([name, ...(context.existingNames || [])])],
    );
    return {
        ...spark,
        relationshipCandidates: verifiedCandidates.map(item => ({
            with: item.target,
            type: item.type,
            selfIdentity: item.sourceIdentity,
            otherIdentity: item.targetIdentity,
            fullDescription: item.fullDescription,
            evidence: item.evidence,
        })),
    };
}

export async function generateWorldEvents(
    fullStory: string,
    protagonist: Character,
    followedNPCs: Character[],
    aiConfig: AIConfig
): Promise<string[]> {
    const provider = getAiProvider(aiConfig);
    return validateAiResponse(await provider.generateWorldEvents(fullStory, buildCharacterBehaviorProfile(protagonist), followedNPCs.map(buildCharacterBehaviorProfile)), 'AI 世界事件完整响应');
}

export async function generateGoalsAndRumors(
    fullStory: string,
    protagonist: Character,
    worldEvents: WorldEvent[],
    aiConfig: AIConfig
): Promise<{ goals: string[]; rumors: string[]; }> {
    const provider = getAiProvider(aiConfig);
    return validateAiResponse(await provider.generateGoalsAndRumors(fullStory, buildCharacterBehaviorProfile(protagonist), worldEvents), 'AI 目标与传闻完整响应');
}

export async function generatePlayerJobInterviewCandidateSeeds(
    context: PlayerJobInterviewGenerationContextV1,
    aiConfig: AIConfig,
): Promise<PlayerJobInterviewerCandidateSeedV1[]> {
    const validatedContext = validatePlayerJobInterviewGenerationContextV1(context);
    const provider = getAiProvider(aiConfig);
    const response = validateAiResponse(
        await provider.generatePlayerJobInterviewCandidates(validatedContext),
        'AI 玩家求职面试官候选响应',
    );
    return validatePlayerJobInterviewerCandidateSeedsV1(response, validatedContext);
}

export async function generateProfessionDefinitionSuggestionsV1(
    seeds: ProfessionDefinitionSuggestionSeedV1[],
    aiConfig: AIConfig,
): Promise<ProfessionDefinitionTextSuggestionV1[]> {
    const validatedSeeds = validateProfessionDefinitionSuggestionSeedsV1(seeds);
    const provider = getAiProvider(aiConfig);
    const raw = await provider.generateProfessionDefinitionSuggestionsV1(validatedSeeds);
    return validateProfessionDefinitionTextSuggestionsV1(validatedSeeds, raw);
}

export async function generateTechniqueDefinitionSuggestions(
    seeds: TechniqueDefinitionSuggestionSeed[],
    aiConfig: AIConfig,
): Promise<TechniqueDefinitionTextSuggestion[]> {
    if (!Array.isArray(seeds) || seeds.length < 1 || seeds.length > 20) {
        throw new Error('AI 功法完善每批仅支持 1–20 个模板候选。');
    }
    assertTechniqueDefinitionSuggestionSeeds(seeds);
    for (let index = 0; index < seeds.length; index += 1) {
        const references = seeds[index].referenceExamples;
        if (references === undefined) continue;
        if (!Array.isArray(references) || references.length > 2) {
            throw new Error(`TECHNIQUE_AI_REFERENCE_EXAMPLES_INVALID:${index}`);
        }
        for (const reference of references) {
            if (!reference || typeof reference.name !== 'string' || !reference.name.trim() || reference.name.length > 100
                || typeof reference.description !== 'string' || !reference.description.trim() || reference.description.length > 600) {
                throw new Error(`TECHNIQUE_AI_REFERENCE_EXAMPLES_INVALID:${index}`);
            }
            assertWorldTextAllowed(reference.name, `AI 功法参考范例名称[${index}]`);
            assertWorldTextAllowed(reference.description, `AI 功法参考范例说明[${index}]`);
        }
    }
    const provider = getAiProvider(aiConfig);
    const candidates = await provider.generateTechniqueDefinitionSuggestions(seeds);
    return validateTechniqueDefinitionTextSuggestions(seeds, candidates);
}

export async function generateCultivationSystemMap(worldDesc: string, aiConfig: AIConfig): Promise<Record<string, number>> {
    const provider = getAiProvider(aiConfig);
    return validateAiResponse(await provider.generateCultivationSystemMap(worldDesc), 'AI 修炼地图完整响应');
}


/**
 * Public function to test the text generation connection for OpenAI-compatible providers.
 * This is a special case that doesn't fit the IAIProvider interface, so it lives here.
 * @param config The configuration for the OpenAI-compatible provider.
 * @returns A promise that resolves to a connection test result.
 */
export async function testAIHubMixTextConnection(config: { apiUrl: string; apiKey: string; model: string; }): Promise<{ success: boolean; message: string }> {
    return OpenAICompatibleProvider.testConnection(config);
}

/**
 * 用 AI 将玩家灵感火花填入固定游戏模板，生成可编辑的初始世界与人物草案。
 */
export async function generateInitialWorldTemplate(
    sparkText: string,
    aiConfig: AIConfig
): Promise<InitialWorldTemplate> {
    const fallback = (): InitialWorldTemplate => ({
        worldTitle: '未命名世界',
        era: '',
        powerSystemName: '通用修炼',
        cultivationRankNames: ['凡人','炼体','开光','融合','心动','金丹','元婴','出窍','分神','合体','大乘','渡劫'],
        worldRules: sparkText.slice(0, 800),
        openingHint: '从日常生活场景开始。',
        characters: [{
            name: '主角', gender: '男', age: 18, height: '175cm', bodyType: '普通', charm: 40,
            cultivationLevelName: '凡人', description: sparkText.slice(0, 200), personalityTraitsText: '',
            motivation: '', isProtagonist: true,
        }],
        factions: [],
        cities: [],
    });

    try {
        const provider = getAiProvider(aiConfig);
        if (typeof (provider as any).generateInitialWorldTemplate !== 'function') {
            return validateAiResponse(fallback(), 'AI 世界模板本地回退');
        }
        const data = await (provider as any).generateInitialWorldTemplate(sparkText);
        if (!data || typeof data !== 'object') return validateAiResponse(fallback(), 'AI 世界模板本地回退');
        return validateAiResponse(data as InitialWorldTemplate, 'AI 初始世界模板完整响应');
    } catch (e) {
        // 向上抛出，由 UI 决定是否改用本地模板并提示
        throw e;
    }
}



/** AI 按固定协议归纳性爱状态卡（仅女性） */
export async function updateEroticStatusCard(
    character: Character,
    sceneText: string,
    previousCardJson: string,
    aiConfig: AIConfig,
): Promise<EroticStatusAiPayload> {
    const provider = getAiProvider(aiConfig) as any;
    character = buildCharacterBehaviorProfile(character);
    const userPrompt = `【角色面板】
姓名: ${character.name}
性别: ${character.gender}
年龄: ${character.age}
身高: ${character.height}
身材: ${character.bodyType}
简介: ${character.description}
性格及特点(可能含性癖，请拆分到 personality 与 fetishes): ${character.personalityTraitsText}
喜好/备注: ${character.preferences?.text || ''}
关系记录: ${JSON.stringify(character.relationships || [])}

【当前/最近情爱场景文本】
${sceneText || '（刚进入情爱模式，请根据角色面板合理补全，禁止写待更新）'}

【上一张状态卡JSON】
${previousCardJson || '{}'}

严格按协议输出完整 JSON。`;
    if (typeof provider.generateJsonWithSystem !== 'function') {
        throw new Error('当前 AI 提供方不支持 JSON 协议生成');
    }
    const data = await provider.generateJsonWithSystem(EROTIC_STATUS_PROTOCOL, userPrompt);
    const validated = validateAiResponse(data as EroticStatusAiPayload, 'AI 情爱状态卡完整响应') as EroticStatusAiPayload;
    return assertFemaleContentPayload(validated, `AI 女性角色 ${character.name} 状态卡`) as EroticStatusAiPayload;
}




/** AI evaluates only strategy text and profile targeting; deterministic code owns all game-state scores. */
export async function generatePlayerJobInterviewStrategyTextAssessment(
  contextInput: PlayerJobInterviewStrategyAssessmentContextV1,
  strategyRequestFingerprint: string,
  aiConfig: AIConfig,
): Promise<PlayerJobInterviewStrategyTextAssessmentV1> {
  const context=validatePlayerJobInterviewStrategyAssessmentContextV1(contextInput);
  assertGeneratedWorldPayload(context,'玩家求职面试策略评估上下文');
  if(typeof strategyRequestFingerprint!=='string'||!/^[a-f0-9]{8}$/.test(strategyRequestFingerprint))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_FINGERPRINT_INVALID');
  const provider=getAiProvider(aiConfig) as any;
  if(typeof provider.generateJsonWithSystem!=='function')throw new Error('当前 AI 提供方不支持结构化策略评估。');
  const systemPrompt=`你是玩家求职面试的策略文本评估器，不是世界状态写入器，也不是最终录用裁决器。
输入包含明确的 roundNumber（1–7）。只评估该轮新提交的策略相对于前序面试轮次的适配，不得把新一轮当作首轮，也不得臆造前序策略内容；只依据输入的岗位、组织、面试官公开面板信息和玩家策略文本，评估逻辑、因果链、岗位目标匹配、针对性，以及可选物品/资金/情爱分支是否与目标一致。
禁止猜测或修改人物好感度、技能等阶、职业资格、余额、物品所有权、股权、组织资产、真实内心状态、关系变化或录用结果；这些均由确定性领域规则或后续实际场景系统处理。
所有 evidenceQuotes 必须逐字引用输入中的至少四个字符的连续片段，不得伪造。没有依据的主张应降低分数并指出风险。
严格返回 JSON：schemaVersion=1、applicationId、strategyRequestFingerprint、overall{logicScore,causalScore,jobAlignmentScore,targetSpecificityScore,summary,evidenceQuotes}、interviewerReviews[{characterId,targetingScore,summary,evidenceQuotes}]、可选 itemOfferReview{relevanceScore,summary,evidenceQuotes}、可选 cashOfferReview{purposeFitScore,summary,evidenceQuotes}、可选 affectionOfferReview{coherenceScore,summary,evidenceQuotes}、riskFlags[]。分数必须是0到100整数；面试官评估必须与输入面试官逐一对应；不存在的分支不得输出评估。不得输出额外字段。
本阶段只评估，不得生成剧情、对话或场景文本，不得输出好感变化、录用/拒绝、转账或物品转移指令。`;
  const raw=await provider.generateJsonWithSystem(systemPrompt,JSON.stringify({strategyRequestFingerprint,context}));
  const safe=validateAiResponse(raw,'AI 玩家求职面试策略评估完整响应');
  return validatePlayerJobInterviewStrategyTextAssessmentV1(safe,context,strategyRequestFingerprint);
}


export async function generatePlayerJobInterviewRoundThoughtHypotheses(
 contextInput:PlayerJobInterviewRoundThoughtContextV1,aiConfig:AIConfig,
):Promise<PlayerJobInterviewRoundThoughtSetV1>{
 const context=validatePlayerJobInterviewRoundThoughtContextV1(contextInput);
 const provider=getAiProvider(aiConfig) as any;
 if(typeof provider.generateJsonWithSystem!=='function')throw new Error('当前 AI 提供方不支持结构化面试心声假设生成。');
 const systemPrompt=`你是叙事辅助模型，只为已经发生的面试场景生成每位面试官的“可能内心想法”，用于虚拟主体拟合的文学表现。
这些内容必须是 AI_HYPOTHESIS：非权威、非事实、非持久的人物心理假设，不代表 NPC 的真实意识、已形成记忆、长期信念或关系变化。必须谨慎，允许写“目前无法确定”。
只能依据输入的面试官面板资料和当前 sceneText，不得补写未发生的场景。
禁止输出：好感度/关系数值、技能/属性数值、金钱、物品所有权、薪资、股权、组织成员身份、就业/录用结论、权限或任何世界状态变化。不得建议写入或修改 NPC 的 memory、personality、preferences、relationships。
严格 JSON：schemaVersion=1、applicationId、roundNumber、sceneSegmentId、thoughts 数组。每位输入面试官恰好一条，元素包含 characterId、kind:"AI_HYPOTHESIS"、hypothesisText（≤1000字）、evidenceQuotes（1–3条，必须逐字复制当前 sceneText 的连续片段）、epistemicNotice:"non-authoritative-fictional-hypothesis"。不得输出额外字段。不得输出面试通过/失败或轮次决策；这些由确定性规则计算。`;
 const raw=await provider.generateJsonWithSystem(systemPrompt,JSON.stringify(context));
 return validatePlayerJobInterviewRoundThoughtSetV1(raw,context);
}
