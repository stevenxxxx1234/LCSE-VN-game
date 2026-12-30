import { Character, Country, City, Faction, AptitudeStat, RelationshipState } from '../types';
import { parseTieredStatName, getEPForTier } from './systemCalculator';
import { resolveDefaultTemplateSpiritLevelName } from '../domain/templateSpiritDefaults';
import { calculateAptitudeDerivedEP } from '../domain/aptitudeRules';
import { InitialWorldTemplate, TemplateCharacter } from './blueprints';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useEroticStatusStore, createEmptyEroticCard } from '../stores/useEroticStatusStore';
import { syncRelationshipPair } from './authoritativeRelationshipService';
import type { RelationshipPresentationInput } from '../domain/relationshipPresentation';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { getInitialAffinityBonusFromRelationTypes } from '../domain/relationshipBonusRules';
import { createDefaultFactionAdmissionPolicy, createDefaultFactionLearningOffers, createDefaultFactionTechniqueOffers, inferFactionOrganizationType, isCultivationWorldContext } from '../domain/factionAcademyRules';
import { createDefaultFactionLibraryOffers } from '../domain/factionLibraryRules';
import { createDefaultFactionJobOpenings } from '../domain/professionRules';
import '../domain/v213ModelExtensions';
import '../domain/v215ModelExtensions';
import '../domain/v217ModelExtensions';
import { remapInitialFactionSnapshotReferences, templateCharacterFromSnapshot, validateInitialFactionSnapshot } from '../domain/factionSnapshotRules';
import { canonicalizeGeneratedNpcTechniqueReferences } from '../domain/generatedNpcTechniqueRules';
import { mergeTechniqueDefinitionSnapshotBundle } from '../domain/techniqueLibraryRules';
import { mapWorldFactions } from '../domain/worldTerritory';
import { placeTemplateFactionsOnce } from '../domain/factionOrganizationRules';
import { validateFactionCohortWorldGraph } from '../domain/factionCohortRules';

function clampTier(n: unknown, fallback = 1): number {
    const v = typeof n === 'number' ? n : parseInt(String(n ?? ''), 10);
    if (!Number.isFinite(v)) return fallback;
    return Math.max(1, Math.min(5, Math.round(v)));
}

const APT_NAMES: Record<number, string> = {
    1: '普通', 2: '优秀', 3: '精英', 4: '天才', 5: '传说',
};
const MALE_CHARM_NAMES: Record<number, string> = {
    1: '普通容貌资质', 2: '较好容貌资质', 3: '优秀容貌资质', 4: '俊秀容貌资质', 5: '英俊容貌资质',
};
const FEMALE_CHARM_NAMES: Record<number, string> = {
    1: '普通容貌资质', 2: '秀美容貌资质', 3: '美艳容貌资质', 4: '柔美容貌资质', 5: '绝美容貌资质',
};

function apt(tier: number, isCharm = false, isMale = true): AptitudeStat {
    const t = clampTier(tier, 1);
    if (isCharm) {
        const name = isMale ? (MALE_CHARM_NAMES[t] || MALE_CHARM_NAMES[1]) : (FEMALE_CHARM_NAMES[t] || FEMALE_CHARM_NAMES[1]);
        return { name, tier: t };
    }
    return { name: APT_NAMES[t] || '普通', tier: t };
}


/** 仅当文案明确指向与主角关系时才写入「与主角关系」 */
function isProtagonistRelationText(text: string): boolean {
    const t = text.trim();
    if (!t) return false;
    // 排除明显非与主角：母女、姐妹、成员、弟子等纯 NPC 间或势力身份
    if (/母女|父女|父子|姐妹|兄弟|姐弟|兄妹|成员|弟子|长老|宗主|同学|同事/.test(t) && !/主角|你的|玩家|养母|养父|妻子|丈夫|情人|性奴|女友|男友/.test(t)) {
        return false;
    }
    return /主角|你的|玩家|养母|养父|妻子|丈夫|情人|性奴|女友|男友|师父|徒弟|朋友/.test(t) || t.length <= 12;
}

export function templateCharToPartial(tc: TemplateCharacter, cultivationSystemMap?: Record<string, number>): Partial<Character> {
    const age = typeof tc.age === 'number' && tc.age > 0 ? Math.round(tc.age) : 18;
    const levelName = (tc.cultivationLevelName || '凡人').trim();
    const parsed = parseTieredStatName(levelName, cultivationSystemMap);
    const cultTier = parsed.tier;
    const cultSub = parsed.subTier || (cultTier > 0 ? 1 : 0);
    const isMale = !(tc.gender || '').includes('女');
    const spiritLevelName = typeof tc.spiritLevelName === 'string' && tc.spiritLevelName.trim()
        ? tc.spiritLevelName.trim()
        : resolveDefaultTemplateSpiritLevelName(levelName, tc.spiritAptitudeTier, cultivationSystemMap);
    const spiritParsed = parseTieredStatName(spiritLevelName, cultivationSystemMap);
    const spiritTier = spiritParsed.tier;
    const spiritSub = spiritParsed.subTier || (spiritTier > 0 ? 1 : 0);

    const cultivationAptitude = apt(tc.cultivationAptitudeTier ?? 1);
    const spiritAptitude = apt(tc.spiritAptitudeTier ?? 1);
    const enlightenmentAptitude = apt(tc.enlightenmentAptitudeTier ?? 1);
    const strengthAptitude = apt(tc.strengthAptitudeTier ?? 1);
    const agilityAptitude = apt(tc.agilityAptitudeTier ?? 1);
    const constitutionAptitude = apt(tc.constitutionAptitudeTier ?? 1);
    const charmAptitude = apt(tc.charmAptitudeTier ?? 1, true, isMale);
    const elementApts = {
        goldAffinityAptitude: apt(tc.goldAffinityTier ?? 1),
        woodAffinityAptitude: apt(tc.woodAffinityTier ?? 1),
        waterAffinityAptitude: apt(tc.waterAffinityTier ?? 1),
        fireAffinityAptitude: apt(tc.fireAffinityTier ?? 1),
        earthAffinityAptitude: apt(tc.earthAffinityTier ?? 1),
        windAffinityAptitude: apt(tc.windAffinityTier ?? 1),
        thunderAffinityAptitude: apt(tc.thunderAffinityTier ?? 1),
    };

    // 身材：模板优先；描述里有丰乳/细腰等则给女性更合适默认
    let bodyType = (tc.bodyType || '').trim();
    if (!bodyType || bodyType === '普通') {
        const desc = `${tc.description || ''} ${tc.personalityTraitsText || ''}`;
        if (!isMale && /丰乳|细腰|欲腿|修长|曲线|媚|妖娆|曼妙/.test(desc)) {
            bodyType = '曲线迷人';
        } else if (!bodyType) {
            bodyType = '普通';
        }
    }

    const initialDescription = [tc.identity?.trim() ? `身份：${tc.identity.trim()}` : '', (tc.description || '').trim()].filter(Boolean).join('\n');
    const relOnly = (tc.relationToProtagonist || '').trim();

    return {
        name: tc.name.trim(),
        gender: tc.gender || '男',
        age,
        ageInDays: age * 365,
        height: tc.height || '175cm',
        bodyType,
        charm: typeof tc.charm === 'number' ? tc.charm : 40,
        description: initialDescription,
        personalityTraitsText: tc.personalityTraitsText || '',
        motivation: tc.motivation || '',
        preferences: { text: (tc.preferencesText || '').trim(), isLocked: false },
        combatStats: {
            cultivationLevel: {
                name: levelName,
                tier: cultTier,
                subTier: cultSub,
            },
            cultivationEP: getEPForTier(cultTier, cultSub || 1),
            spirit: { name: spiritLevelName, tier: spiritTier, subTier: spiritSub },
            spiritEP: getEPForTier(spiritTier, spiritSub || 1),
            // The chosen spirit dropdown is authoritative, even below aptitude linkage.
            // Keep its signed offset through store sanitization and later growth.
            spiritEPProgressionOffset: getEPForTier(spiritTier, spiritSub || 1)
                - calculateAptitudeDerivedEP(getEPForTier(cultTier, cultSub || 1), spiritAptitude.tier),
            cultivationAptitude,
            spiritAptitude,
            enlightenmentAptitude,
            strengthAptitude,
            agilityAptitude,
            constitutionAptitude,
            charmAptitude,
            ...elementApts,
        } as any,
        isFollowed: true,
        affinities: [],
        relationships: [],
    };
}

/**
 * 地图区域 + 势力 → countries 树
 * 顶层区域 = Country；其子区域/城市 = City；地理树建立完成后，每个势力只登记到一个明确位置。
 */
function assertInitialTemplateCohortGraph(countries: Country[]): Country[] {
    const validation = validateFactionCohortWorldGraph(countries);
    if (!validation.ok) throw new Error('初始世界势力 Cohort 图谱无效：' + validation.errors.join('；'));
    return countries;
}
export function templateToCountries(template: InitialWorldTemplate): Country[] {
    // The Country row is the actual top-level geographic identity. Every
    // descendant is retained as a City projection with a stable parent link;
    // no synthetic centre is allowed to replace the root itself.
    const hasMapRegions = Array.isArray(template.mapRegions) && template.mapRegions.length > 0;
    type RawRegionRow = {
        id?: string;
        name?: string;
        parentId?: string;
        parentName?: string;
        level?: string;
        description?: string;
    };
    // Normalize the two legacy/new input shapes before traversing the graph.
    // This keeps parent references optional only at the boundary; the graph
    // builder below operates exclusively on complete, stable region rows.
    const rawRows: RawRegionRow[] = hasMapRegions
        ? (template.mapRegions || []).map(row => ({
            id: row.id, name: row.name, parentId: row.parentId,
            parentName: row.parentName, level: row.level, description: row.description,
        }))
        : (template.cities || []).map(city => ({
            name: city.name, parentName: (city.region || '').trim(),
            level: city.region ? '城市' : '地区', description: city.description || '',
        }));
    const sourceRows = rawRows.map((row, index) => ({
        id: String(row.id || `tpl-region-${index}-${crypto.randomUUID()}`),
        name: String(row.name || '').trim(),
        parentId: String(row.parentId || '').trim(),
        parentName: String(row.parentName || '').trim(),
        level: String(row.level || '地区'),
        description: String(row.description || ''),
    })).filter((row): row is {
        id: string; name: string; parentId: string; parentName: string; level: string; description: string;
    } => !!row.name);

    const factionsFromTpl = (template.factions || []).filter(row => row?.name?.trim());
    const cultivationWorld = isCultivationWorldContext({ powerSystemName: template.powerSystemName, worldRules: template.worldRules });
    const makeFaction = (f: typeof factionsFromTpl[number]): Faction => {
        if (f.initialSnapshot) {
            const validated = validateInitialFactionSnapshot(f.initialSnapshot);
            if (!validated.ok || !validated.snapshot) throw new Error(validated.error || `势力「${f.name}」初始快照无效。`);
            return { ...validated.snapshot.faction, initialSnapshot: validated.snapshot } as Faction;
        }
        const id = crypto.randomUUID();
        const name = f.name.trim();
        const description = [f.description, f.territory ? `疆域：${f.territory}` : ''].filter(Boolean).join('\n');
        const organizationType = inferFactionOrganizationType(name);
        const idPrefix = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
        const learningOffers = createDefaultFactionLearningOffers({ idPrefix, organizationType, factionName: name, factionDescription: description });
        const techniqueOffers = createDefaultFactionTechniqueOffers({ idPrefix, organizationType, factionName: name, factionDescription: description, factionTier: Number(f.tier) || 1, forceCultivation: cultivationWorld });
        return {
            id, name, tier: Math.min(12, Math.max(1, Number(f.tier) || 1)), description,
            leader: '', members: [], assets: {}, diplomacy: [], organizationType,
            admissionPolicy: createDefaultFactionAdmissionPolicy({ organizationType, factionName: name, tier: Number(f.tier) || 1, administrativeLevel: 3 }),
            learningOffers, techniqueOffers,
            libraryOffers: createDefaultFactionLibraryOffers({ idPrefix, learningOffers: [...learningOffers, ...techniqueOffers] }),
            jobOpenings: createDefaultFactionJobOpenings({ idPrefix, organizationType, factionName: name, factionDescription: description, factionTier: Math.min(12, Math.max(1, Number(f.tier) || 1)) }),
            applications: [], enrollments: [], memberCharacterIds: [],
        } as Faction;
    };

    if (!sourceRows.length) {
        const root: Country = {
            id: crypto.randomUUID(), name: template.worldTitle || '初始地域',
            description: template.worldRules || '', level: '最高地域', factions: [],
            cities: [{ id: crypto.randomUUID(), name: '初始地区', description: '故事开始之地', population: 10000, factions: [], parentRegionId: '', level: '地区', depth: 1 }],
        };
        root.cities[0].parentRegionId = root.id;
        root.factions = factionsFromTpl.map(makeFaction);
        return assertInitialTemplateCohortGraph([root]);
    }

    const byId = new Map<string, typeof sourceRows[number]>();
    const byName = new Map<string, typeof sourceRows>();
    for (const row of sourceRows) {
        if (byId.has(row.id)) throw new Error(`模板地域 ID 重复：${row.id}。`);
        byId.set(row.id, row);
        byName.set(row.name, [...(byName.get(row.name) || []), row]);
    }
    const parentById = new Map<string, string>();
    for (const row of sourceRows) {
        let parentId = row.parentId;
        if (!parentId && row.parentName) {
            const matches = byName.get(row.parentName) || [];
            if (!matches.length && !hasMapRegions) parentId = ''; // legacy TemplateCity.region was often descriptive text, not a stable parent reference
            else if (matches.length !== 1) throw new Error(matches.length ? `地域「${row.name}」的上级「${row.parentName}」重名，无法确定唯一父节点。` : `地域「${row.name}」指定的上级「${row.parentName}」不存在。`);
            else parentId = matches[0].id;
        }
        if (parentId && !byId.has(parentId)) throw new Error(`地域「${row.name}」引用了不存在的上级地域 ID：${parentId}。`);
        if (parentId === row.id) throw new Error(`地域「${row.name}」不能将自身设为上级。`);
        if (parentId) parentById.set(row.id, parentId);
    }
    const roots = sourceRows.filter(row => !parentById.has(row.id));
    if (!roots.length) throw new Error('地域树没有最高根节点，检测到循环或所有节点均被错误指定了上级。');
    const depthById = new Map<string, number>();
    const rootById = new Map<string, typeof sourceRows[number]>();
    for (const row of sourceRows) {
        let cursor = row;
        let depth = 0;
        const seen = new Set<string>([row.id]);
        while (parentById.has(cursor.id)) {
            const parentId = parentById.get(cursor.id)!;
            if (seen.has(parentId)) throw new Error(`地域层级存在循环引用：${row.name}。`);
            seen.add(parentId);
            cursor = byId.get(parentId)!;
            depth += 1;
        }
        rootById.set(row.id, cursor);
        depthById.set(row.id, depth);
    }

    const countries: Country[] = roots.map(root => ({
        id: root.id, name: root.name,
        description: `【最高地域｜${root.level}】${root.description}`,
        level: root.level, factions: [],
        cities: sourceRows.filter(row => row.id !== root.id && rootById.get(row.id)?.id === root.id).sort((left, right) => (depthById.get(left.id) || 0) - (depthById.get(right.id) || 0)).map(row => ({
            id: row.id, name: row.name, description: `【${row.level}】${row.description}`,
            population: 10000, factions: [], parentRegionId: parentById.get(row.id) || root.id,
            level: row.level, depth: depthById.get(row.id) || 1,
        })),
    }));

    const placedCountries = placeTemplateFactionsOnce(countries, factionsFromTpl.map(factionTemplate => ({
        faction: makeFaction(factionTemplate),
        territoryText: String(factionTemplate.territory || '').trim(),
    })));
    return assertInitialTemplateCohortGraph(placedCountries);
}

export function ranksToCultivationMap(ranks: string[]): Record<string, number> {
    const map: Record<string, number> = {};
    (ranks || []).forEach((name, i) => {
        if (name && name.trim()) map[name.trim()] = Math.min(12, i + 1);
    });
    return map;
}


/** sanitize 之后再次强制写回模板境界与资质，防止被默认白板覆盖 */
function forceTemplateCombatStats(char: Character, tc: TemplateCharacter, cultMap: Record<string, number>): Character {
    const partial = templateCharToPartial(tc, cultMap);
    const cs = partial.combatStats as any;
    if (!cs) return char;
    char.combatStats = {
        ...char.combatStats,
        ...cs,
        cultivationLevel: cs.cultivationLevel || char.combatStats.cultivationLevel,
        cultivationAptitude: cs.cultivationAptitude || char.combatStats.cultivationAptitude,
        spiritAptitude: cs.spiritAptitude || char.combatStats.spiritAptitude,
        enlightenmentAptitude: cs.enlightenmentAptitude || char.combatStats.enlightenmentAptitude,
        strengthAptitude: cs.strengthAptitude || char.combatStats.strengthAptitude,
        agilityAptitude: cs.agilityAptitude || char.combatStats.agilityAptitude,
        constitutionAptitude: cs.constitutionAptitude || char.combatStats.constitutionAptitude,
        charmAptitude: cs.charmAptitude || char.combatStats.charmAptitude,
        cultivationEP: cs.cultivationEP ?? char.combatStats.cultivationEP,
        spirit: cs.spirit || char.combatStats.spirit,
        spiritEP: cs.spiritEP ?? char.combatStats.spiritEP,
        goldAffinityAptitude: cs.goldAffinityAptitude || char.combatStats.goldAffinityAptitude,
        woodAffinityAptitude: cs.woodAffinityAptitude || char.combatStats.woodAffinityAptitude,
        waterAffinityAptitude: cs.waterAffinityAptitude || char.combatStats.waterAffinityAptitude,
        fireAffinityAptitude: cs.fireAffinityAptitude || char.combatStats.fireAffinityAptitude,
        earthAffinityAptitude: cs.earthAffinityAptitude || char.combatStats.earthAffinityAptitude,
        windAffinityAptitude: cs.windAffinityAptitude || char.combatStats.windAffinityAptitude,
        thunderAffinityAptitude: cs.thunderAffinityAptitude || char.combatStats.thunderAffinityAptitude,
    };
    if (typeof tc.charm === 'number' && Number.isFinite(tc.charm)) {
        char.charm = Math.max(0, Math.min(100, Math.round(tc.charm)));
    }
    if (partial.bodyType) char.bodyType = partial.bodyType as any;
    if (partial.height) char.height = partial.height as any;
    if (typeof partial.age === 'number') {
        char.age = partial.age;
        char.ageInDays = partial.age * 365;
    }
    return char;
}


interface TemplateRelationshipPairPlan {
    aName: string;
    bName: string;
    types: string[];
    details: RelationshipPresentationInput[];
}

/**
 * Convert template declarations into the existing pair-level relationship write
 * contract. The template is the candidate editor; the authoritative service
 * remains the only writer for live Character/RelationEdge projections.
 */
function buildTemplateRelationshipPairPlans(
    template: InitialWorldTemplate,
    protagonistName: string,
    aiProtagonistRelationships: Character['relationships'] = [],
): TemplateRelationshipPairPlan[] {
    const characters = (template.characters || []).filter(item => !!item?.name?.trim());
    const names = new Set(characters.map(item => item.name.trim()));
    if (!names.has(protagonistName)) throw new Error('开局关系模板中的主角端点不存在');
    const pairs = new Map<string, { aName: string; bName: string; types: string[]; details: Map<string, RelationshipPresentationInput> }>();

    const add = (sourceNameRaw: string, targetNameRaw: string, typeRaw: string, sourceIdentity?: string, targetIdentity?: string, fullDescription?: string) => {
        const sourceName = sourceNameRaw.trim();
        const targetName = targetNameRaw.trim();
        const type = typeRaw.trim();
        if (!type) return; // Empty editor rows are drafts, not relationships.
        if (!sourceName || !targetName || sourceName === targetName) throw new Error('开局关系不能缺少双方人物或指向自身');
        if (!names.has(sourceName) || !names.has(targetName)) throw new Error(`开局关系“${sourceName}—${targetName}”引用了不存在的模板人物`);
        if (type.length > 64) throw new Error('开局关系简称不能超过64个字符');
        const [aName, bName] = [sourceName, targetName].sort();
        const key = JSON.stringify([aName, bName]);
        let pair = pairs.get(key);
        if (!pair) {
            pair = { aName, bName, types: [], details: new Map() };
            pairs.set(key, pair);
        }
        if (!pair.types.includes(type)) {
            if (pair.types.length >= 32) throw new Error(`开局关系“${aName}—${bName}”超过现有关系服务允许的32种标签上限`);
            pair.types.push(type);
        }
        const isForward = sourceName === aName;
        const detail: RelationshipPresentationInput = {
            type,
            aIdentity: (isForward ? sourceIdentity : targetIdentity) || '',
            bIdentity: (isForward ? targetIdentity : sourceIdentity) || '',
            fullDescription: fullDescription || '',
        };
        const existing = pair.details.get(type);
        if (!existing) {
            pair.details.set(type, detail);
            return;
        }
        const mergeField = (field: 'aIdentity' | 'bIdentity' | 'fullDescription') => {
            const currentValue = String(existing[field] || '').trim();
            const nextValue = String(detail[field] || '').trim();
            if (currentValue && nextValue && currentValue !== nextValue) {
                throw new Error(`开局关系“${aName}—${bName} / ${type}”的双方描述互相冲突，请在模板中统一填写`);
            }
            return currentValue || nextValue;
        };
        pair.details.set(type, {
            type,
            aIdentity: mergeField('aIdentity'),
            bIdentity: mergeField('bIdentity'),
            fullDescription: mergeField('fullDescription'),
        });
    };

    for (const character of characters) {
        const sourceName = character.name.trim();
        for (const relation of character.relationships || []) {
            if (!relation || typeof relation.with !== 'string' || typeof relation.type !== 'string') continue;
            add(sourceName, relation.with, relation.type, relation.selfIdentity, relation.otherIdentity, relation.fullDescription);
        }
        if (!character.isProtagonist) {
            const legacy = (character.relationToProtagonist || '').trim();
            if (legacy && isProtagonistRelationText(legacy)) add(sourceName, protagonistName, legacy);
        }
    }

    // Initial-game AI may also supply protagonist relationship candidates. Treat
    // them as untrusted template proposals: only known template endpoints are
    // admitted, and the same pair planner mirrors their identity descriptions.
    for (const relation of aiProtagonistRelationships || []) {
        if (!relation || typeof relation.with !== 'string' || typeof relation.type !== 'string') continue;
        const targetName = relation.with.trim();
        const type = relation.type.trim();
        if (!names.has(targetName) || !type || type.length > 64) continue;
        add(protagonistName, targetName, type, relation.selfIdentity, relation.otherIdentity, relation.fullDescription);
    }

    return [...pairs.values()].map(pair => ({
        aName: pair.aName,
        bName: pair.bName,
        types: pair.types,
        details: [...pair.details.values()],
    }));
}

async function applyConfirmedTemplateInternal(template: InitialWorldTemplate, aiProtagonist?: Partial<Character>): Promise<Character> {
    const { sanitizeAndCalculateStats, _internal_setProtagonist, _internal_addOrUpdateCharacter } = useCharacterStore.getState();

    // Preflight all locked faction snapshots and their technique references before
    // any world/character write. Old snapshots without a definition bundle remain
    // readable only when their referenced versions are already in this world.
    const validatedFactionSnapshots = (template.factions || []).map(row => {
        const validated = row.initialSnapshot ? validateInitialFactionSnapshot(row.initialSnapshot) : null;
        if (validated && !validated.ok) throw new Error(validated.error || `势力「${row.name}」初始快照无效。`);
        return validated?.snapshot || null;
    });
    const snapshotMembersRaw = validatedFactionSnapshots.flatMap(snapshot => snapshot?.memberCharacterSnapshots || []);
    const snapshotDefinitionBundle = validatedFactionSnapshots.flatMap(snapshot => snapshot?.techniqueDefinitions || []);
    const currentTechniqueLibrary = useWorldStore.getState().techniqueLibrary || [];
    const mergedTechniqueLibrary = mergeTechniqueDefinitionSnapshotBundle(currentTechniqueLibrary, snapshotDefinitionBundle);
    const canonicalizedSnapshotMembers = canonicalizeGeneratedNpcTechniqueReferences(
        snapshotMembersRaw,
        mergedTechniqueLibrary,
        { requireReferences: false },
    );
    if (canonicalizedSnapshotMembers.errors.length) {
        throw new Error(`初始势力快照角色功法引用无法闭合：${canonicalizedSnapshotMembers.errors.join('；')}`);
    }
    const snapshotMembers = canonicalizedSnapshotMembers.npcs;
    const templateCharactersRaw = [...(template.characters || [])];
    const templateSnapshotCharacters = templateCharactersRaw.map(row => row.characterSnapshot || null);
    const templateSnapshotBatch = templateSnapshotCharacters.filter((row): row is Character => !!row);
    const canonicalizedTemplateSnapshots = canonicalizeGeneratedNpcTechniqueReferences(
        templateSnapshotBatch,
        mergedTechniqueLibrary,
        { requireReferences: false },
    );
    if (canonicalizedTemplateSnapshots.errors.length) {
        throw new Error(`模板人物快照功法引用无法闭合：${canonicalizedTemplateSnapshots.errors.join('；')}`);
    }
    let templateSnapshotIndex = 0;
    const chars = templateCharactersRaw.map(row => ({
        ...row,
        characterSnapshot: row.characterSnapshot ? canonicalizedTemplateSnapshots.npcs[templateSnapshotIndex++] : undefined,
    }));
    if (snapshotDefinitionBundle.length > 0) {
        await useWorldStore.getState().importTechniqueDefinitionSnapshots(snapshotDefinitionBundle);
    }

    const mapFromRanks = ranksToCultivationMap(template.cultivationRankNames || []);
    if (Object.keys(mapFromRanks).length > 0) {
        await useWorldStore.getState()._internal_setCultivationSystemMap(mapFromRanks, isCultivationWorldContext({ powerSystemName: template.powerSystemName, worldRules: template.worldRules }));
    }
    const initialCountries = templateToCountries(template);
    const initialFactionIds = new Set(initialCountries.flatMap(country => [...(country.factions || []), ...(country.cities || []).flatMap(city => city.factions || [])]).map(faction => faction.id));
    const reconcileFaction = (faction: Faction): Faction => ({ ...faction, diplomacy: (faction.diplomacy || []).filter(relation => initialFactionIds.has(relation.targetFactionId)), headquartersFactionId: faction.headquartersFactionId && initialFactionIds.has(faction.headquartersFactionId) ? faction.headquartersFactionId : undefined });
    const reconciledCountries = initialCountries.map(country => ({
        ...country,
        factions: (country.factions || []).map(reconcileFaction),
        cities: (country.cities || []).map(city => ({
            ...city,
            factions: (city.factions || []).map(reconcileFaction),
        })),
    }));
    await useWorldStore.getState()._internal_setCountries(reconciledCountries);

    const snapshotMemberMap = new Map<string, Character>();
    for (const member of snapshotMembers) {
        const existing = snapshotMemberMap.get(member.name.trim());
        if (existing && (existing.characterId !== member.characterId || JSON.stringify(existing) !== JSON.stringify(member))) {
            throw new Error(`成员「${member.name}」在多个锁定势力快照中存在不同状态，无法构建一致的初始世界。`);
        }
        snapshotMemberMap.set(member.name.trim(), member);
    }
    for (const member of snapshotMemberMap.values()) {
        const matches = chars.filter(row => row.name.trim() === member.name.trim());
        if (matches.length > 1) throw new Error(`初始势力成员「${member.name}」与模板人物重名，无法安全绑定。`);
        if (matches.length === 0) chars.push(templateCharacterFromSnapshot(member));
        else matches[0].characterSnapshot = member;
    }
    const heroTpl = chars.find(c => c.isProtagonist) || chars[0];
    if (!heroTpl) throw new Error('模板中没有主角');

    const cultMap = ranksToCultivationMap(template.cultivationRankNames || []);
    const relationshipPairPlans = buildTemplateRelationshipPairPlans(template, heroTpl.name.trim(), aiProtagonist?.relationships || []);
    let heroPartial: Partial<Character> = heroTpl.characterSnapshot ? { ...heroTpl.characterSnapshot, characterId: undefined, entityVersion: undefined, name: heroTpl.name.trim(), relationships: [], affinities: [] } : templateCharToPartial(heroTpl, cultMap);
    if (aiProtagonist && !heroTpl.characterSnapshot) {
        heroPartial = {
            ...aiProtagonist,
            ...heroPartial,
            name: heroTpl.name.trim(),
            gender: heroTpl.gender || aiProtagonist.gender,
            relationships: [], // all initial relationship candidates are committed through syncRelationshipPair below
            affinities: aiProtagonist.affinities || [],
            assets: aiProtagonist.assets,
            location: aiProtagonist.location,
        };
    }
    let hero = sanitizeAndCalculateStats(heroPartial, {});
    if (!heroTpl.characterSnapshot) hero = forceTemplateCombatStats(hero, heroTpl, cultMap);
    // Normal template characters receive the established cultivation-rank override; locked snapshot members retain their captured combat state.
    hero = sanitizeAndCalculateStats(hero, hero);
    if (!heroTpl.characterSnapshot) hero = forceTemplateCombatStats(hero, heroTpl, cultMap);
    _internal_setProtagonist(hero);

    const erotic = useEroticStatusStore.getState();
    for (const tc of chars) {
        if (!tc.name?.trim() || tc.isProtagonist) continue;
        const partial = tc.characterSnapshot ? {
            ...tc.characterSnapshot,
            characterId: undefined,
            entityVersion: undefined,
            name: tc.name.trim(),
            gender: tc.gender || tc.characterSnapshot.gender,
            relationships: [],
            affinities: [],
            combatSessions: undefined,
            activeCombatSession: undefined,
        } as Partial<Character> : templateCharToPartial(tc, cultMap);
        // Identity and relationship projections are rebuilt in the new world; faction roster data is rebound by name to fresh CharacterIds.
        let npc = sanitizeAndCalculateStats(partial, {});
        if (!tc.characterSnapshot) npc = forceTemplateCombatStats(npc, tc, cultMap);
        npc = sanitizeAndCalculateStats(npc, npc);
        if (!tc.characterSnapshot) npc = forceTemplateCombatStats(npc, tc, cultMap);
        _internal_addOrUpdateCharacter(npc);

        if ((tc.gender || '').includes('女')) {
            erotic.upsertCard(createEmptyEroticCard(tc.name.trim(), {
                identity: (tc.identity || '').trim(),
                appearance: [tc.height ? `身高${tc.height}` : '', tc.bodyType ? `身材${tc.bodyType}` : '', tc.description].filter(Boolean).join('，'),
                personality: (tc.personalityTraitsText || '').split(/性癖|癖好/)[0].trim(),
                fetishes: ((tc.personalityTraitsText || '').match(/(?:性癖|癖好)[:：]?([^。；]+)/) || [])[1]?.trim() || '',
                attire: '',
                currentMood: '',
                currentThought: '',
                desireValue: 15,
                bodyDetails: {
                    lips: '', breasts: '', vagina: '', hips: '', anus: '', legs: '', pose: '',
                },
            }));
        }
    }

    if (snapshotMembers.length > 0) {
        const liveCharacters = useCharacterStore.getState().getAllCharacters();
        const rebindFaction = (faction: Faction): Faction => {
            if (!faction.initialSnapshot) return faction;
            const rebound = remapInitialFactionSnapshotReferences(faction.initialSnapshot, liveCharacters);
            return { ...rebound, initialSnapshot: faction.initialSnapshot } as Faction;
        };
        const nextCountries = (useWorldStore.getState().countries || []).map(country => ({
            ...country,
            factions: (country.factions || []).map(rebindFaction),
            cities: (country.cities || []).map(city => ({ ...city, factions: (city.factions || []).map(rebindFaction) })),
        }));
        await useWorldStore.getState()._internal_setCountries(nextCountries);
    }
    for (const pair of relationshipPairPlans) {
        await syncRelationshipPair(pair.aName, pair.bName, pair.types, pair.details);
    }
    return hero;
}

/** Template replacement is a compound world + character + relationship transaction. */
export async function applyConfirmedTemplate(template: InitialWorldTemplate, aiProtagonist?: Partial<Character>): Promise<Character> {
    let hero: Character | null = null;
    const names = (template.characters || []).map(item => String(item?.name || '').trim()).filter(Boolean);
    return executeAuthoritativeMutation({
        mode: 'story', commandType: 'world.initialize', actorId: 'system',
        origin: 'template:apply-confirmed',
        parameters: { worldTitle: template.worldTitle || '', characterNames: names, factionNames: (template.factions || []).map(item => item.name).filter(Boolean) },
        beforeExecute: async () => { hero = await applyConfirmedTemplateInternal(template, aiProtagonist); },
        mutate: () => {
            if (!hero) throw new Error('开局模板事务没有产生主角实体');
            return hero;
        },
    });
}

/** 场景角色名加入势力已知成员 */
export async function registerSceneActorsToFactions(actorNames: string[]): Promise<void> {
    const { countries, _internal_setCountries } = useWorldStore.getState() as any;
    if (!countries?.length || !actorNames?.length) return;
    const nameSet = new Set(actorNames.filter(Boolean));
    const next = mapWorldFactions(countries as Country[], faction => {
        const members = Array.from(new Set([...(faction.members || []), ...actorNames.filter(name => nameSet.has(name))]));
        return { ...faction, members };
    });
    // 更合理：仅当文本/关系暗示时加入——这里简化为：已关注角色进入任意势力成员池需在调用方过滤
    await _internal_setCountries(next);
}


/** 开局后再次把模板境界/资质打进已存在角色 */
async function forceReapplyTemplateStatsInternal(template: InitialWorldTemplate): Promise<void> {
    const { getAllCharacters, _internal_updateCharacter, sanitizeAndCalculateStats } = useCharacterStore.getState();
    const cultMap = ranksToCultivationMap(template.cultivationRankNames || []);
    if (Object.keys(cultMap).length) {
        await useWorldStore.getState()._internal_setCultivationSystemMap(cultMap);
    }
    for (const tc of template.characters || []) {
        if (!tc.name?.trim()) continue;
        const existing = getAllCharacters().find(c => c.name === tc.name.trim());
        if (!existing) continue;
        let next = forceTemplateCombatStats({ ...existing }, tc, cultMap);
        next = sanitizeAndCalculateStats(next, next);
        next = forceTemplateCombatStats(next, tc, cultMap);
        // 背景关系 → 初始好感
        const rel = (tc.relationToProtagonist || tc.identity || '').trim();
        const hero = (template.characters || []).find(c => c.isProtagonist);
        if (rel && hero?.name) {
            const bonus = getInitialAffinityBonusFromRelationTypes([rel]);
            if (bonus > 0) {
                const ha = [...(next.affinities || [])];
                const idx = ha.findIndex(a => a.targetName === hero.name.trim());
                if (idx >= 0) ha[idx] = { ...ha[idx], affinityValue: Math.max(ha[idx].affinityValue, bonus) };
                else ha.push({ targetName: hero.name.trim(), affinityValue: bonus, state: RelationshipState.GOODWILL });
                next.affinities = ha;
            }
        }
        _internal_updateCharacter(next.name, next);
    }
}

/** Reapply confirmed numeric template values under the same authoritative transaction boundary. */
export async function forceReapplyTemplateStats(template: InitialWorldTemplate): Promise<void> {
  const names = (template.characters || []).map(item => String(item?.name || '').trim()).filter(Boolean);
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'character.update', actorId: 'system', origin: 'template:reapply-stats',
    parameters: { characterNames: names, operation: 'reapply-confirmed-template-stats' },
    beforeExecute: async () => { await forceReapplyTemplateStatsInternal(template); },
    mutate: () => undefined,
  });
}
