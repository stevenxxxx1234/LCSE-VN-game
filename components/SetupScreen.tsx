import { APP_VERSION, SCHEMA_VERSION, OPT_PLAN_REF } from '../domain/version';
import React, { useState, useEffect } from 'react';
import AIConfigPanel from './AIConfigPanel';
import { useSettingsStore } from '../stores/useSettingsStore';
import * as actionHandler from '../services/actionHandler';
import * as aiService from '../services/aiService';
import { InitialWorldTemplate, TemplateCharacter, TemplateRelationship, TemplateFaction, TemplateCity } from '../services/blueprints';
import { useGameStore } from '../stores/useGameStore';
import { GamePhase, MaleBodyTypeOptions, FemaleBodyTypeOptions } from '../types';
import LoadingIndicator from './LoadingIndicator';
import { idbStorage } from '../services/persistentStorage';
import { INITIAL_FACTION_SNAPSHOT_LIBRARY_KEY, INITIAL_WORLD_SETUP_SETTINGS_KEY, INITIAL_WORLD_TEMPLATE_LIBRARY_KEY, validateInitialFactionSnapshot } from '../domain/factionSnapshotRules';
import type { InitialFactionSnapshotV1 } from '../domain/v217ModelExtensions';
import { resolveDefaultTemplateSpiritLevelName } from '../domain/templateSpiritDefaults';
import GeneratedWorldSlotsPanel from './GeneratedWorldSlotsPanel';
import SettingsModal from './SettingsModal';

const SETTINGS_KEY = INITIAL_WORLD_SETUP_SETTINGS_KEY;
const TEMPLATE_LIBRARY_KEY = INITIAL_WORLD_TEMPLATE_LIBRARY_KEY;

interface SavedInitialWorldTemplate {
    id: string;
    name: string;
    savedAt: string;
    sparkText: string;
    storyDirectives: string;
    template: InitialWorldTemplate;
}

const emptyChar = (isProtagonist = false): TemplateCharacter => ({
    name: isProtagonist ? '主角' : '',
    gender: '男',
    age: 18,
    height: '175cm',
    bodyType: '普通',
    charm: 40,
    cultivationLevelName: '未入阶',
    preferencesText: '',
    goldAffinityTier: 1, woodAffinityTier: 1, waterAffinityTier: 1, fireAffinityTier: 1, earthAffinityTier: 1, windAffinityTier: 1, thunderAffinityTier: 1,
    description: '',
    personalityTraitsText: '',
    motivation: '',
    isProtagonist,
    identity: '',
    relationships: [],
});


/** AI 失败时的本地兜底：保证一定能进入模板页，不卡在火花页 */
function buildLocalTemplateFromSpark(spark: string): InitialWorldTemplate {
    const lines = spark.split(/\n+/).map(s => s.trim()).filter(Boolean);
    const characters: TemplateCharacter[] = [];
    // 粗提人名：名为X / 主角X / 「X」
    const nameHits = Array.from(spark.matchAll(/(?:名为|名字[:：]?|主角[:：]?|养母|角色)\s*([^\s，,。、；;：:]{1,12})/g)).map(m => m[1]);
    let uniqueNames = Array.from(new Set(nameHits.map(n => n.replace(/[的是]$/, '')))).slice(0, 8);
    if (uniqueNames.length === 0) uniqueNames.push('主角');

    uniqueNames.forEach((name, i) => {
        const slice = spark.includes(name) ? spark.slice(Math.max(0, spark.indexOf(name) - 20), spark.indexOf(name) + 120) : spark.slice(0, 160);
        const ageM = slice.match(/(\d{1,3})\s*岁/);
        const heightM = slice.match(/(\d{2,3})\s*cm/i);
        const isFemale = /女|她|养母|姑娘|少女/.test(slice) && !/男|他|少年/.test(slice);
        characters.push({
            name,
            gender: isFemale ? '女' : '男',
            age: ageM ? parseInt(ageM[1], 10) : 18,
            height: heightM ? `${heightM[1]}cm` : (isFemale ? '168cm' : '175cm'),
            bodyType: isFemale ? '普通' : '普通',
            charm: 50,
            cultivationLevelName: '未入阶',
            preferencesText: '',
            goldAffinityTier: 1, woodAffinityTier: 1, waterAffinityTier: 1, fireAffinityTier: 1, earthAffinityTier: 1, windAffinityTier: 1, thunderAffinityTier: 1,
            description: slice || spark.slice(0, 200),
            personalityTraitsText: '',
            motivation: '',
            isProtagonist: i === 0,
            identity: '',
        });
    });
    if (!characters.some(c => c.isProtagonist)) characters[0].isProtagonist = true;

    return {
        worldTitle: (spark.match(/[《「](.+?)[》」]/) || [null, '未命名世界'])[1] || '未命名世界',
        era: (spark.match(/(\d{3,4})\s*年/) || [''])[0] || '',
        powerSystemName: /修仙|仙侠/.test(spark) ? '修仙' : (/高武|武道/.test(spark) ? '高武' : '通用修炼'),
        cultivationRankNames: ['凡人','炼体','开光','融合','心动','金丹','元婴','出窍','分神','合体','大乘','渡劫'],
        worldRules: spark.slice(0, 800),
        openingHint: '从日常生活场景自然开场，引入主要人物。',
        characters,
        factions: [],
        cities: [],
    };
}

const fieldCls = 'w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500';
const labelCls = 'block text-sm font-medium text-gray-300 mb-1';

const SUB_TIER_LABELS = ['初期', '中期', '后期', '圆满'];
const DEFAULT_CULTIVATION_RANKS = ['凡人','炼体','开光','融合','心动','金丹','元婴','出窍','分神','合体','大乘','渡劫'];
function normalizeCultivationRankNames(values: unknown): string[] {
    const provided = Array.isArray(values) ? values.map(value => String(value || '').trim()) : [];
    const used = new Set<string>();
    return Array.from({ length: 12 }, (_, index) => {
        const candidate = provided[index] || DEFAULT_CULTIVATION_RANKS[index];
        if (candidate && !used.has(candidate)) { used.add(candidate); return candidate; }
        const fallback = DEFAULT_CULTIVATION_RANKS.find(name => !used.has(name)) || `第${index + 1}阶`;
        used.add(fallback); return fallback;
    });
}
function cultivationDropdownOptions(rankNames: string[]) {
    const ranks = normalizeCultivationRankNames(rankNames);
    return [{ value: '未入阶', label: '未入门' }, ...ranks.flatMap((rank, index) => SUB_TIER_LABELS.map((phase, phaseIndex) => ({
        value: `${rank} (${phase})`, label: `${rank} · ${phase}（${index + 1}阶/${phaseIndex + 1}/4）`,
    })))];
}
function validBodyType(gender: string, current: string) {
    const options = gender.includes('女') ? FemaleBodyTypeOptions : MaleBodyTypeOptions;
    return options.includes(current as never) ? current : options[0];
}
function normalizeCultivationSelection(value: string, rankNames: string[]) {
    const raw = String(value || '').trim();
    if (!raw || /未入阶|未入门|未修炼/.test(raw)) return '未入阶';
    const matchedRank = normalizeCultivationRankNames(rankNames).find(rank => rank && (raw === rank || raw.includes(rank)));
    if (!matchedRank) return '未入阶';
    const phase = raw.includes('初期') ? '初期' : raw.includes('中期') ? '中期' : raw.includes('后期') ? '后期' : '圆满';
    return `${matchedRank} (${phase})`;
}

/** Restore older locally saved drafts without dropping fields introduced by newer templates. */
function normalizeSavedInitialWorldTemplate(value: unknown): InitialWorldTemplate | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const raw = value as Record<string, any>;
    const normalizedRanks = normalizeCultivationRankNames(raw.cultivationRankNames);
    if (!Array.isArray(raw.characters) || raw.characters.length === 0) return null;
    const characters = raw.characters
        .filter((entry: unknown) => !!entry && typeof entry === 'object' && !Array.isArray(entry))
        .map((entry: Record<string, any>, index: number) => ({
            ...entry,
            name: String(entry.name || `角色${index + 1}`),
            gender: String(entry.gender || '男'),
            age: Number.isFinite(Number(entry.age)) && Number(entry.age) > 0 ? Number(entry.age) : 18,
            height: String(entry.height || '175cm'),
            bodyType: validBodyType(String(entry.gender || '男'), String(entry.bodyType || '普通')),
            charm: Number.isFinite(Number(entry.charm)) ? Math.max(0, Math.min(100, Number(entry.charm))) : 40,
            cultivationLevelName: normalizeCultivationSelection(String(entry.cultivationLevelName || '未入阶'), normalizedRanks),
            spiritLevelName: typeof entry.spiritLevelName === 'string' && entry.spiritLevelName.trim()
                ? normalizeCultivationSelection(entry.spiritLevelName, normalizedRanks)
                : undefined,
            preferencesText: String(entry.preferencesText || ''),
            goldAffinityTier: Math.max(1, Math.min(5, Number(entry.goldAffinityTier) || 1)),
            woodAffinityTier: Math.max(1, Math.min(5, Number(entry.woodAffinityTier) || 1)),
            waterAffinityTier: Math.max(1, Math.min(5, Number(entry.waterAffinityTier) || 1)),
            fireAffinityTier: Math.max(1, Math.min(5, Number(entry.fireAffinityTier) || 1)),
            earthAffinityTier: Math.max(1, Math.min(5, Number(entry.earthAffinityTier) || 1)),
            windAffinityTier: Math.max(1, Math.min(5, Number(entry.windAffinityTier) || 1)),
            thunderAffinityTier: Math.max(1, Math.min(5, Number(entry.thunderAffinityTier) || 1)),
            description: String(entry.description || ''),
            personalityTraitsText: String(entry.personalityTraitsText || ''),
            motivation: String(entry.motivation || ''),
            isProtagonist: entry.isProtagonist === true,
            identity: String(entry.identity || ''),
        }));
    if (!characters.length) return null;
    const protagonistIndex = Math.max(0, characters.findIndex(entry => entry.isProtagonist));
    const normalizedCharacters = characters.map((entry, index) => ({ ...entry, isProtagonist: index === protagonistIndex }));
    return {
        ...raw,
        worldTitle: String(raw.worldTitle || '未命名世界'),
        era: String(raw.era || ''),
        powerSystemName: String(raw.powerSystemName || '通用修炼'),
        cultivationRankNames: normalizedRanks,
        worldRules: String(raw.worldRules || ''),
        openingHint: String(raw.openingHint || '从日常生活场景自然开场。'),
        characters: normalizedCharacters,
        factions: Array.isArray(raw.factions) ? raw.factions.filter((entry: unknown) => !!entry && typeof entry === 'object' && !Array.isArray(entry)).map((entry: Record<string, any>) => {
            const snapshotResult = entry.initialSnapshot ? validateInitialFactionSnapshot(entry.initialSnapshot) : null;
            if (snapshotResult && (!snapshotResult.ok || !snapshotResult.snapshot)) throw new Error(snapshotResult.error || '初始势力快照校验失败。');
            return {
                ...entry, name: String(entry.name || ''), tier: Number.isFinite(Number(entry.tier)) ? Math.max(1, Math.min(12, Number(entry.tier))) : 1,
                description: String(entry.description || ''), territory: String(entry.territory || ''),
                ...(snapshotResult?.snapshot ? { initialSnapshot: snapshotResult.snapshot } : {}),
            };
        }) : [],
        cities: Array.isArray(raw.cities) ? raw.cities.filter((entry: unknown) => !!entry && typeof entry === 'object' && !Array.isArray(entry)).map((entry: Record<string, any>) => ({
            ...entry, name: String(entry.name || ''), region: String(entry.region || ''), description: String(entry.description || ''),
        })) : [],
        ...(Array.isArray(raw.mapRegions) ? { mapRegions: raw.mapRegions.filter((entry: unknown) => !!entry && typeof entry === 'object' && !Array.isArray(entry)).map((entry: Record<string, any>) => ({
            ...entry, name: String(entry.name || ''), parentName: String(entry.parentName || ''), level: String(entry.level || '地区'), description: String(entry.description || ''),
        })) } : {}),
    } as InitialWorldTemplate;
}

function stableTemplateSnapshot(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(stableTemplateSnapshot).join(',')}]`;
    if (value && typeof value === 'object') {
        const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
        return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableTemplateSnapshot(entry)}`).join(',')}}`;
    }
    return JSON.stringify(value) ?? 'null';
}

function composeFromTemplate(t: InitialWorldTemplate): { characterDesc: string; worldDesc: string } {
    const ranks = (t.cultivationRankNames || []).join('、');
    const worldDesc = [
        `世界名称：${t.worldTitle}`,
        t.era ? `时代：${t.era}` : '',
        `力量体系：${t.powerSystemName}`,
        ranks ? `修为十二阶称谓：${ranks}` : '',
        `世界规则：${t.worldRules}`,
        t.openingHint ? `开场要求：${t.openingHint}` : '',
        (t.cities || []).length ? `城市：${t.cities.map(c => `${c.name}${c.region ? '(' + c.region + ')' : ''}`).join('；')}` : '',
        (t.factions || []).length ? `势力：${t.factions.map(f => `${f.name}(${f.tier}阶)`).join('；')}` : '',
    ].filter(Boolean).join('\n');

    const chars = t.characters || [];
    const characterDesc = chars.map(c => {
        const tag = c.isProtagonist ? '【主角】' : '【配角】';
        return [
            `${tag}${c.name}`,
            `性别：${c.gender}`,
            `年龄：${c.age}岁`,
            `身高：${c.height}`,
            `身材：${c.bodyType}`,
            `魅力：${c.charm}`,
            `修为境界：${c.cultivationLevelName}`,
            `精神境界：${c.spiritLevelName || resolveDefaultTemplateSpiritLevelName(c.cultivationLevelName || '未入阶', c.spiritAptitudeTier, Object.fromEntries((t.cultivationRankNames || []).map((rank, index) => [rank, index + 1])))}`,
            c.identity ? `身份：${c.identity}` : '',
            c.preferencesText ? `人物喜好：${c.preferencesText}` : '',
            `七系元素亲和：金${c.goldAffinityTier ?? 1}阶、木${c.woodAffinityTier ?? 1}阶、水${c.waterAffinityTier ?? 1}阶、火${c.fireAffinityTier ?? 1}阶、土${c.earthAffinityTier ?? 1}阶、风${c.windAffinityTier ?? 1}阶、雷${c.thunderAffinityTier ?? 1}阶`,
            c.personalityTraitsText ? `性格：${c.personalityTraitsText}` : '',
            c.description ? `背景：${c.description}` : '',
            c.isProtagonist ? '【数值锁定】请严格使用以上主角年龄、身高、身材、魅力、修为、精神境界、七系元素亲和与喜好，禁止统一默认。' : '',
        ].filter(Boolean).join('\n');
    }).join('\n\n');

    return { characterDesc, worldDesc };
}

const SetupScreen: React.FC = () => {
  const _buildTag = `${APP_VERSION}|s${SCHEMA_VERSION}|${OPT_PLAN_REF}`;

    const {
        isNsfw, setIsNsfw,
        storyDirectives, setStoryDirectives,
        webSearchEnabled, setWebSearchEnabled,
        aiConfig, setAiConfig
    } = useSettingsStore();
    const { _setLoading, _setError, clearError, gamePhase, storyHistory, _setGamePhase } = useGameStore();

    const [step, setStep] = useState<'spark' | 'template'>('spark');
    const [settingsVisible, setSettingsVisible] = useState(false);
    const [sparkText, setSparkText] = useState('');
    const [template, setTemplate] = useState<InitialWorldTemplate | null>(null);
    const [genBusy, setGenBusy] = useState(false);
    const [savedTemplates, setSavedTemplates] = useState<SavedInitialWorldTemplate[]>([]);
    const [lockedFactionSnapshots, setLockedFactionSnapshots] = useState<InitialFactionSnapshotV1[]>([]);
    const [showTemplateManager, setShowTemplateManager] = useState(false);

    useEffect(() => {
        let active = true;
        void idbStorage.getItem(INITIAL_FACTION_SNAPSHOT_LIBRARY_KEY).then(raw => {
            const parsed = raw ? JSON.parse(raw) : [];
            const snapshots = Array.isArray(parsed) ? parsed.flatMap(value => {
                const result = validateInitialFactionSnapshot(value);
                return result.ok && result.snapshot ? [result.snapshot] : [];
            }) : [];
            if (active) setLockedFactionSnapshots(snapshots.slice(-200));
        }).catch(() => { if (active) setLockedFactionSnapshots([]); });
        return () => { active = false; };
    }, []);

    const writeSessionDraft = (nextTemplate: InitialWorldTemplate | null, nextSpark = sparkText) => {
        try {
            sessionStorage.setItem('vn_setup_spark', nextSpark);
            if (nextTemplate) {
                sessionStorage.setItem('vn_setup_step', 'template');
                sessionStorage.setItem('vn_setup_template', JSON.stringify(nextTemplate));
            } else {
                sessionStorage.setItem('vn_setup_step', 'spark');
                sessionStorage.removeItem('vn_setup_template');
            }
        } catch { /* IndexedDB remains authoritative. */ }
    };

    const refreshTemplateLibrary = async () => {
        const raw = await idbStorage.getItem(TEMPLATE_LIBRARY_KEY);
        let records: SavedInitialWorldTemplate[] = [];
        if (raw !== null) {
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) throw new Error('已保存世界模板库结构无效');
            records = parsed.filter((entry: any) => entry && typeof entry === 'object'
                && typeof entry.id === 'string' && typeof entry.name === 'string'
                && entry.template && typeof entry.template === 'object') as SavedInitialWorldTemplate[];
        } else {
            // One-time migration: expose the legacy single-template save in the new manager.
            const legacyRaw = await idbStorage.getItem(SETTINGS_KEY);
            if (legacyRaw) {
                const legacy = JSON.parse(legacyRaw);
                const restored = normalizeSavedInitialWorldTemplate(legacy?.template);
                if (restored) {
                    records = [{ id: 'legacy-current-template', name: '上次保存的模板', savedAt: '旧版存档',
                        sparkText: String(legacy.sparkText || ''), storyDirectives: String(legacy.storyDirectives || ''), template: restored }];
                    await idbStorage.setItem(TEMPLATE_LIBRARY_KEY, JSON.stringify(records));
                }
            }
        }
        setSavedTemplates(records);
        return records;
    };

    useEffect(() => {
        let mounted = true;
        const loadSetup = async () => {
            try {
                const raw = await idbStorage.getItem(SETTINGS_KEY);
                const hasAuthoritativeSnapshot = raw !== null;
                if (raw !== null) {
                    const saved = JSON.parse(raw);
                    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw new Error('开局设置存档结构无效');
                    if (mounted && typeof saved.sparkText === 'string') setSparkText(saved.sparkText);
                    if (mounted && typeof saved.storyDirectives === 'string') setStoryDirectives(saved.storyDirectives);
                    const restored = normalizeSavedInitialWorldTemplate(saved.template);
                    if (mounted && restored) { setTemplate(restored); setStep('template'); }
                    else if (mounted && saved.template === null) { setTemplate(null); setStep('spark'); }
                }
                if (!mounted) return;
                // An IndexedDB snapshot (including template:null) is authoritative.
                // Session storage is a fallback only when no durable snapshot exists.
                if (!hasAuthoritativeSnapshot) {
                    const stepSaved = sessionStorage.getItem('vn_setup_step');
                    const tplSaved = sessionStorage.getItem('vn_setup_template');
                    const sparkSaved = sessionStorage.getItem('vn_setup_spark');
                    if (sparkSaved) setSparkText(sparkSaved);
                    if (stepSaved === 'template' && tplSaved) {
                        const restored = normalizeSavedInitialWorldTemplate(JSON.parse(tplSaved));
                        if (restored) { setTemplate(restored); setStep('template'); }
                    }
                }
                await refreshTemplateLibrary();
            } catch (error) {
                console.warn('读取开局设定失败；不会用旧会话草稿覆盖权威存档', error);
            }
        };
        void loadSetup();
        return () => { mounted = false; };
    }, [setStoryDirectives]);

    const saveLocal = async () => {
        try {
            await idbStorage.setItem(SETTINGS_KEY, JSON.stringify({ sparkText, storyDirectives, template }));
            writeSessionDraft(template);
            alert(template ? '初始世界与人物模板已保存到本地' : '灵感与风格设定已保存到本地');
        } catch {
            alert('保存失败（存储空间可能不足）');
        }
    };

    const saveTemplateToLibrary = async () => {
        if (!template) { alert('请先进入完整初始世界面板，再保存模板。'); return; }
        const proposedName = window.prompt('请为这份完整初始世界模板命名：', template.worldTitle || '我的世界');
        if (proposedName === null) return;
        const name = proposedName.trim();
        if (!name) { alert('模板名称不能为空。'); return; }
        try {
            const raw = await idbStorage.getItem(TEMPLATE_LIBRARY_KEY);
            const existing = raw !== null ? JSON.parse(raw) : await refreshTemplateLibrary();
            if (!Array.isArray(existing)) throw new Error('模板库结构无效');
            const record: SavedInitialWorldTemplate = {
                id: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `template-${Date.now()}`,
                name, savedAt: new Date().toISOString(), sparkText, storyDirectives,
                template: JSON.parse(JSON.stringify(template)),
            };
            const next = [record, ...existing.filter((entry: any) => entry && entry.id !== record.id)];
            await idbStorage.setItem(TEMPLATE_LIBRARY_KEY, JSON.stringify(next));
            setSavedTemplates(next);
            writeSessionDraft(template);
            // The named library record is the durable save. Updating the one-slot
            // convenience snapshot is secondary and must not turn a successful
            // library save into a misleading failure.
            try { await idbStorage.setItem(SETTINGS_KEY, JSON.stringify({
                sparkText, storyDirectives, template, templateLibraryRecordId: record.id,
            })); }
            catch (error) { console.warn('命名模板已保存；最近使用模板快捷快照未更新', error); }
            alert(`已保存模板「${name}」，可在灵感火花页直接载入并跳过 AI 补全。`);
        } catch (error) {
            alert(`保存模板失败：${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const loadSavedTemplate = async (record: SavedInitialWorldTemplate) => {
        const restored = normalizeSavedInitialWorldTemplate(record.template);
        if (!restored) { alert(`模板「${record.name}」结构损坏，无法载入；原记录保留，可删除。`); return; }
        const nextSpark = String(record.sparkText || '');
        const nextDirectives = String(record.storyDirectives || '');
        setTemplate(restored);
        setSparkText(nextSpark);
        setStoryDirectives(nextDirectives);
        setStep('template');
        writeSessionDraft(restored, nextSpark);
        try { await idbStorage.setItem(SETTINGS_KEY, JSON.stringify({
            sparkText: nextSpark, storyDirectives: nextDirectives, template: restored,
            templateLibraryRecordId: record.id,
        })); }
        catch (error) { console.warn('模板已载入当前界面，但最近使用状态未能持久化', error); }
        setShowTemplateManager(false);
    };

    const deleteSavedTemplate = async (record: SavedInitialWorldTemplate) => {
        if (!window.confirm(`确定删除已保存模板「${record.name}」？此操作不会影响当前正在编辑的模板。`)) return;
        try {
            // Clear any pointer/duplicate single-slot snapshot first. If that write
            // fails, keep the library record intact so the template is not partially deleted.
            const raw = await idbStorage.getItem(SETTINGS_KEY);
            if (raw !== null) {
                const current = JSON.parse(raw);
                if (!current || typeof current !== 'object' || Array.isArray(current)) {
                    throw new Error('最近使用模板快照结构无效；已保留模板库记录');
                }
                const sameLatestRecord = current.templateLibraryRecordId === record.id;
                const sameRecentSnapshot = stableTemplateSnapshot(normalizeSavedInitialWorldTemplate(current.template))
                    === stableTemplateSnapshot(normalizeSavedInitialWorldTemplate(record.template));
                if (sameLatestRecord || sameRecentSnapshot) {
                    await idbStorage.setItem(SETTINGS_KEY, JSON.stringify({
                        sparkText: String(current.sparkText || ''),
                        storyDirectives: String(current.storyDirectives || ''),
                        template: null,
                        templateLibraryRecordId: null,
                    }));
                    try {
                        sessionStorage.setItem('vn_setup_step', 'spark');
                        sessionStorage.removeItem('vn_setup_template');
                    } catch { /* IndexedDB remains authoritative. */ }
                }
            }

            const next = savedTemplates.filter(item => item.id !== record.id);
            await idbStorage.setItem(TEMPLATE_LIBRARY_KEY, JSON.stringify(next));
            setSavedTemplates(next);
        } catch (error) {
            alert(`删除失败：${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const openTemplateManager = async () => {
        try {
            await refreshTemplateLibrary();
            setShowTemplateManager(true);
        } catch (error) {
            alert(`读取已保存世界模板失败：${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const templateManager = showTemplateManager ? (
        <div className="fixed inset-0 z-[80] bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="已保存世界模板管理">
            <div className="w-full max-w-2xl max-h-[80vh] overflow-y-auto bg-gray-900 border border-gray-700 rounded-xl p-5 shadow-2xl">
                <div className="flex items-center justify-between gap-3 mb-4">
                    <h3 className="text-lg font-bold text-indigo-200">已保存的完整世界模板</h3>
                    <button type="button" onClick={() => setShowTemplateManager(false)} className="px-3 py-1 rounded bg-gray-700 text-white">关闭</button>
                </div>
                <p className="text-xs text-gray-400 mb-3">载入后直接进入完整世界与人物面板，不调用灵感火花阶段的 AI。删除只影响模板库，不影响当前正在编辑的模板或已生成的游戏世界。</p>
                {savedTemplates.length === 0 ? <p className="text-sm text-gray-400 py-6 text-center">暂时没有已保存模板。进入完整面板后使用“另存为模板”。</p> : (
                    <div className="space-y-2">
                        {savedTemplates.map(record => (
                            <div key={record.id} className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-lg bg-gray-800 border border-gray-700">
                                <div className="flex-1 min-w-0"><div className="font-semibold text-gray-100 truncate">{record.name}</div><div className="text-xs text-gray-500">{record.savedAt === '旧版存档' ? record.savedAt : new Date(record.savedAt).toLocaleString()}</div><div className="text-xs text-gray-400 truncate">{record.template?.worldTitle || '未命名世界'} · {Array.isArray(record.template?.characters) ? record.template.characters.length : 0} 名角色</div></div>
                                <button type="button" onClick={() => void loadSavedTemplate(record)} className="px-3 py-2 rounded bg-indigo-700 text-white hover:bg-indigo-600">载入</button>
                                <button type="button" onClick={() => void deleteSavedTemplate(record)} className="px-3 py-2 rounded bg-red-900/80 text-red-100 hover:bg-red-800">删除</button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    ) : null;

    const loadLocal = async () => {
        let saved: Record<string, any> = {};
        let hasSavedSettings = false;
        try {
            const raw = await idbStorage.getItem(SETTINGS_KEY);
            if (raw !== null) {
                const parsed = JSON.parse(raw);
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                    throw new Error('IndexedDB 开局设置快照结构无效');
                }
                saved = parsed;
                hasSavedSettings = true;
            }
        } catch (error) {
            console.warn('读取本地开局模板失败；为避免旧会话草稿覆盖权威数据，已停止载入', error);
            alert('读取本地模板失败，未载入旧会话草稿。请稍后重试，避免覆盖较新的模板。');
            return;
        }

        let templateValue: unknown = saved.template;
        let sessionSpark = '';
        if (!hasSavedSettings) {
            try {
                sessionSpark = sessionStorage.getItem('vn_setup_spark') || '';
                const sessionTemplate = sessionStorage.getItem('vn_setup_template');
                if (sessionTemplate) templateValue = JSON.parse(sessionTemplate);
            } catch (error) {
                console.warn('读取会话开局草稿失败', error);
            }
        }

        if (typeof saved.sparkText === 'string') setSparkText(saved.sparkText);
        else if (!hasSavedSettings && sessionSpark) setSparkText(sessionSpark);
        if (typeof saved.storyDirectives === 'string') setStoryDirectives(saved.storyDirectives);

        const restored = normalizeSavedInitialWorldTemplate(templateValue);
        if (restored) {
            setTemplate(restored);
            setStep('template');
            try {
                sessionStorage.setItem('vn_setup_step', 'template');
                sessionStorage.setItem('vn_setup_template', JSON.stringify(restored));
                sessionStorage.setItem('vn_setup_spark', typeof saved.sparkText === 'string' ? saved.sparkText : sessionSpark);
            } catch { /* IndexedDB remains the durable source. */ }
            alert('已载入上次保存的初始世界与人物模板，可继续编辑后确认生成。');
            return;
        }
        if (typeof saved.sparkText === 'string' || sessionSpark) {
            setStep('spark');
            alert('已载入保存的灵感与风格设定，但没有找到已保存的完整世界/人物模板。');
            return;
        }
        alert('没有找到已保存的初始世界与人物模板。请先生成或填写模板，再点击“保存模板”。');
    };

        const handleAiFillTemplate = async () => {
        if (!sparkText.trim()) {
            alert('请先填写灵感火花（可包含世界、多个角色等）');
            return;
        }
        setGenBusy(true);
        // 仅用本地 busy，避免全局 isLoading 卸载本页（历史 bug）
        clearError();
        const input = sparkText + (storyDirectives ? `\n风格指令：${storyDirectives}` : '');
        let t: InitialWorldTemplate | null = null;
        let warning = '';
        try {
            t = await aiService.generateInitialWorldTemplate(input, aiConfig);
        } catch (e) {
            console.error('AI 模板生成失败，改用本地兜底模板', e);
            warning = e instanceof Error ? e.message : 'AI 调用失败';
            t = buildLocalTemplateFromSpark(sparkText);
        }
        try {
            if (!t) t = buildLocalTemplateFromSpark(sparkText);
            const resolvedTemplate: InitialWorldTemplate = t;
            resolvedTemplate.cultivationRankNames = normalizeCultivationRankNames(resolvedTemplate.cultivationRankNames);
            if (!resolvedTemplate.characters?.length) {
                resolvedTemplate.characters = [emptyChar(true)];
            }
            resolvedTemplate.characters = resolvedTemplate.characters.map((c, i) => ({
                ...c,
                name: c.name || `角色${i + 1}`,
                gender: c.gender || '男',
                age: typeof c.age === 'number' && c.age > 0 ? c.age : 18,
                height: c.height || '175cm',
                bodyType: validBodyType(c.gender || '男', c.bodyType || '普通'),
                charm: typeof c.charm === 'number' ? c.charm : 40,
                cultivationLevelName: normalizeCultivationSelection(c.cultivationLevelName || '未入阶', resolvedTemplate.cultivationRankNames),
                spiritLevelName: typeof c.spiritLevelName === 'string' && c.spiritLevelName.trim()
                    ? normalizeCultivationSelection(c.spiritLevelName, resolvedTemplate.cultivationRankNames)
                    : undefined,
                preferencesText: c.preferencesText || '',
                goldAffinityTier: Math.max(1, Math.min(5, Number(c.goldAffinityTier) || 1)), woodAffinityTier: Math.max(1, Math.min(5, Number(c.woodAffinityTier) || 1)),
                waterAffinityTier: Math.max(1, Math.min(5, Number(c.waterAffinityTier) || 1)), fireAffinityTier: Math.max(1, Math.min(5, Number(c.fireAffinityTier) || 1)),
                earthAffinityTier: Math.max(1, Math.min(5, Number(c.earthAffinityTier) || 1)), windAffinityTier: Math.max(1, Math.min(5, Number(c.windAffinityTier) || 1)), thunderAffinityTier: Math.max(1, Math.min(5, Number(c.thunderAffinityTier) || 1)),
                description: c.description || '',
                personalityTraitsText: c.personalityTraitsText || '',
                motivation: c.motivation || '',
                isProtagonist: !!c.isProtagonist,
                identity: c.identity || '',
                relationships: Array.isArray(c.relationships) ? c.relationships : [],
            }));
            if (!resolvedTemplate.characters.some(c => c.isProtagonist)) {
                resolvedTemplate.characters[0].isProtagonist = true;
            }
            resolvedTemplate.factions = Array.isArray(resolvedTemplate.factions) ? resolvedTemplate.factions : [];
            resolvedTemplate.cities = Array.isArray(resolvedTemplate.cities) ? resolvedTemplate.cities : [];
            resolvedTemplate.worldTitle = resolvedTemplate.worldTitle || '未命名世界';
            resolvedTemplate.worldRules = resolvedTemplate.worldRules || sparkText.slice(0, 500);
            resolvedTemplate.powerSystemName = resolvedTemplate.powerSystemName || '通用修炼';
            resolvedTemplate.openingHint = resolvedTemplate.openingHint || '从日常生活场景开场。';
            resolvedTemplate.era = resolvedTemplate.era || '';

            setTemplate(resolvedTemplate);
            setStep('template');
            try {
                sessionStorage.setItem('vn_setup_step', 'template');
                sessionStorage.setItem('vn_setup_template', JSON.stringify(resolvedTemplate));
                sessionStorage.setItem('vn_setup_spark', sparkText);
            } catch { /* ignore */ }
            if (warning) {
                _setError(`AI 未成功（${warning}）。已用本地规则生成可编辑模板，请核对后继续。`);
            }
        } catch (e) {
            console.error(e);
            _setError(e instanceof Error ? e.message : '模板处理失败');
        } finally {
            setGenBusy(false);
        }
    };

    const updateChar = (idx: number, patch: Partial<TemplateCharacter>) => {
        if (!template) return;
        const characters = template.characters.map((c, i) => i === idx ? { ...c, ...patch } : c);
        if (patch.isProtagonist) {
            characters.forEach((c, i) => { if (i !== idx) c.isProtagonist = false; });
        }
        setTemplate({ ...template, characters });
    };

    const updateCharacterRelationship = (idx: number, relationIdx: number, patch: Partial<TemplateRelationship>) => {
        if (!template) return;
        const characters = template.characters.map((character, i) => i === idx ? {
            ...character,
            relationships: (character.relationships || []).map((relationship, j) => j === relationIdx ? { ...relationship, ...patch } : relationship),
        } : character);
        setTemplate({ ...template, characters });
    };

    const addCharacterRelationship = (idx: number) => {
        if (!template) return;
        const character = template.characters[idx];
        const target = template.characters.find((candidate, i) => i !== idx && candidate.name.trim());
        if (!target) {
            alert('请先填写至少另一个角色的姓名。');
            return;
        }
        updateChar(idx, { relationships: [...(character.relationships || []), { with: target.name, type: '', selfIdentity: '', otherIdentity: '', fullDescription: '' }] });
    };

    const addChar = () => {
        if (!template) return;
        setTemplate({ ...template, characters: [...template.characters, emptyChar(false)] });
    };

    const removeChar = (idx: number) => {
        if (!template || template.characters.length <= 1) return;
        const characters = template.characters.filter((_, i) => i !== idx);
        if (!characters.some(c => c.isProtagonist)) characters[0].isProtagonist = true;
        setTemplate({ ...template, characters });
    };

    const updateFaction = (idx: number, patch: Partial<TemplateFaction>) => {
        if (!template) return;
        const factions = template.factions.map((f, i) => i === idx ? { ...f, ...patch } : f);
        setTemplate({ ...template, factions });
    };

    const handleFinalGenerate = () => {
        if (!template) return;
        const hero = template.characters.find(c => c.isProtagonist) || template.characters[0];
        if (!hero?.name?.trim()) {
            alert('请指定主角姓名');
            return;
        }
        const { characterDesc, worldDesc } = composeFromTemplate(template);
        actionHandler.startGame(characterDesc, worldDesc, template);
    };

    if (step === 'template' && template) {
        return (
            <>
            <div className="max-w-4xl mx-auto mb-3 flex justify-end"><button type="button" onClick={() => setSettingsVisible(true)} className="rounded bg-gray-700 px-3 py-2 text-xs text-white">设置 / 存档导入导出</button></div>
            <div className="max-w-4xl mx-auto mb-3"><GeneratedWorldSlotsPanel compact /></div>
            <div className="bg-gray-800 bg-opacity-70 backdrop-blur-sm p-6 rounded-lg shadow-2xl max-w-4xl mx-auto animate-fade-in">
                <div className="text-center text-[10px] text-gray-500 py-1">{_buildTag} · 旧档可续；模板新规建议新开局</div>
                <h2 className="text-2xl font-bold mb-1 text-center text-indigo-300">初始世界与人物模板</h2>
                <p className="text-xs text-gray-400 text-center mb-4">AI 已按游戏固定架构填空。请修改至满意后，再「确认最终生成」。</p>

                <section className="space-y-3 p-4 border border-gray-700 rounded-lg mb-4">
                    <h3 className="text-indigo-200 font-semibold">世界</h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>世界名称</label>
                            <input className={fieldCls} value={template.worldTitle || ''} onChange={e => setTemplate({ ...template, worldTitle: e.target.value })} />
                        </div>
                        <div>
                            <label className={labelCls}>时代</label>
                            <input className={fieldCls} value={template.era || ''} onChange={e => setTemplate({ ...template, era: e.target.value })} />
                        </div>
                        <div>
                            <label className={labelCls}>世界力量体系（宇宙观通用，非单人）</label>
                            <input className={fieldCls} value={template.powerSystemName || ''} onChange={e => setTemplate({ ...template, powerSystemName: e.target.value })} placeholder="如：修仙 / 高武 / 虚空修炼" />
                        </div>
                        <div>
                            <label className={labelCls}>十二阶称谓（顿号分隔）</label>
                            <input className={fieldCls} value={(template.cultivationRankNames || []).join('、')} onChange={e => setTemplate({ ...template, cultivationRankNames: e.target.value.split(/[、,，]/).map(s => s.trim()).filter(Boolean) })} />
                        </div>
                    </div>
                    <div>
                        <label className={labelCls}>世界规则 / 背景</label>
                        <textarea className={fieldCls + ' h-24'} value={template.worldRules || ''} onChange={e => setTemplate({ ...template, worldRules: e.target.value })} />
                    </div>
                    <div>
                        <label className={labelCls}>开场提示</label>
                        <input className={fieldCls} value={template.openingHint || ''} onChange={e => setTemplate({ ...template, openingHint: e.target.value })} />
                    </div>
                </section>

                <section className="space-y-3 p-4 border border-gray-700 rounded-lg mb-4">
                    <div className="flex justify-between items-center">
                        <h3 className="text-indigo-200 font-semibold">人物</h3>
                        <button type="button" onClick={addChar} className="text-sm px-3 py-1 bg-indigo-700 rounded text-white">添加角色</button>
                    </div>
                    {template.characters.map((c, idx) => (
                        <div key={idx} className="p-3 bg-gray-900/50 rounded border border-gray-700 space-y-2">
                            <div className="flex flex-wrap gap-2 items-center justify-between">
                                <label className="flex items-center gap-2 text-sm text-gray-300">
                                    <input type="checkbox" checked={!!c.isProtagonist} onChange={e => updateChar(idx, { isProtagonist: e.target.checked })} />
                                    设为主角
                                </label>
                                {template.characters.length > 1 && (
                                    <button type="button" className="text-xs text-red-400" onClick={() => removeChar(idx)}>删除</button>
                                )}
                            </div>
                            <div className="grid sm:grid-cols-3 gap-2">
                                <input className={fieldCls} placeholder="姓名" value={c.name} onChange={e => updateChar(idx, { name: e.target.value })} />
                                <select className={fieldCls} value={c.gender} onChange={e => updateChar(idx, { gender: e.target.value, bodyType: validBodyType(e.target.value, c.bodyType) })}>
                                    <option value="男">男</option>
                                    <option value="女">女</option>
                                    <option value="其他">其他</option>
                                </select>
                                <input className={fieldCls} placeholder="身份备注" value={c.identity || ''} onChange={e => updateChar(idx, { identity: e.target.value })} />
                                <input className={fieldCls} placeholder="与主角关系(如养母，无可空)" value={c.relationToProtagonist || ''} onChange={e => updateChar(idx, { relationToProtagonist: e.target.value })} />
                                <input className={fieldCls} placeholder="年龄" value={c.age} onChange={e => updateChar(idx, { age: parseInt(e.target.value, 10) || 0 })} />
                                <input className={fieldCls} placeholder="身高" value={c.height} onChange={e => updateChar(idx, { height: e.target.value })} />
                                <select className={fieldCls} value={validBodyType(c.gender, c.bodyType)} onChange={e => updateChar(idx, { bodyType: e.target.value })}>{(c.gender.includes('女') ? FemaleBodyTypeOptions : MaleBodyTypeOptions).map(option => <option key={option} value={option}>{option}</option>)}</select>
                                <input className={fieldCls} placeholder="魅力0-100" value={c.charm} onChange={e => updateChar(idx, { charm: parseInt(e.target.value, 10) || 0 })} />
                                <select className={fieldCls} value={normalizeCultivationSelection(c.cultivationLevelName || '未入阶', template.cultivationRankNames || [])} onChange={e => updateChar(idx, { cultivationLevelName: e.target.value })}>{cultivationDropdownOptions(template.cultivationRankNames || []).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select><select className={fieldCls} value={normalizeCultivationSelection(c.spiritLevelName || resolveDefaultTemplateSpiritLevelName(c.cultivationLevelName || '未入阶', c.spiritAptitudeTier, Object.fromEntries((template.cultivationRankNames || []).map((rank, index) => [rank, index + 1]))), template.cultivationRankNames || [])} onChange={e => updateChar(idx, { spiritLevelName: e.target.value })}>{cultivationDropdownOptions(template.cultivationRankNames || []).map(option => <option key={option.value} value={option.value}>{`精神 · ${option.label}`}</option>)}</select>
                            </div>
                            <div className="rounded-md border border-pink-900/50 bg-gray-950/40 p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-pink-200">该角色与其他人物的关系</span>
                                    <button type="button" className="rounded bg-pink-900/70 px-2 py-1 text-xs text-pink-100" onClick={() => addCharacterRelationship(idx)}>添加关系</button>
                                </div>
                                {(c.relationships || []).length === 0 ? <p className="text-[11px] text-gray-500">可在这里添加姐妹、师徒、亲属、同门等人物关系，并分别填写双方身份。</p> : (c.relationships || []).map((relation, relationIdx) => (
                                    <div key={`${idx}-${relationIdx}`} className="rounded border border-gray-700 p-2 space-y-2">
                                        <div className="flex gap-2">
                                            <select className={fieldCls + ' flex-1'} value={relation.with} onChange={e => updateCharacterRelationship(idx, relationIdx, { with: e.target.value })}>
                                                <option value="">选择关系对象</option>
                                                {template.characters.filter((candidate, candidateIdx) => candidateIdx !== idx && candidate.name.trim()).map(candidate => <option key={candidate.name} value={candidate.name}>{candidate.name}</option>)}
                                            </select>
                                            <input className={fieldCls + ' flex-1'} maxLength={64} placeholder="关系简称，如姐妹" value={relation.type || ''} onChange={e => updateCharacterRelationship(idx, relationIdx, { type: e.target.value })} />
                                            <button type="button" className="px-2 text-xs text-red-400" onClick={() => updateChar(idx, { relationships: (c.relationships || []).filter((_, j) => j !== relationIdx) })}>移除</button>
                                        </div>
                                        <div className="grid sm:grid-cols-2 gap-2">
                                            <input className={fieldCls} maxLength={80} placeholder={`人物A（${c.name || '当前角色'}）的身份，如姐姐`} value={relation.selfIdentity || ''} onChange={e => updateCharacterRelationship(idx, relationIdx, { selfIdentity: e.target.value })} />
                                            <input className={fieldCls} maxLength={80} placeholder="人物B的身份，如妹妹" value={relation.otherIdentity || ''} onChange={e => updateCharacterRelationship(idx, relationIdx, { otherIdentity: e.target.value })} />
                                        </div>
                                        <textarea className={fieldCls + ' h-14'} maxLength={600} placeholder="完整关系说明" value={relation.fullDescription || ''} onChange={e => updateCharacterRelationship(idx, relationIdx, { fullDescription: e.target.value })} />
                                    </div>
                                ))}
                            </div>
                            <p className="text-xs text-gray-500">资质 1–5（1普通 2优秀 3精英 4天才 5传说）。元素亲和未填时开局随机 1–3 项。</p>
                            <div className="grid sm:grid-cols-4 gap-2">
                                <label className="text-xs text-gray-400">修为<input className={fieldCls} type="number" min={1} max={5} value={c.cultivationAptitudeTier ?? 1} onChange={e => updateChar(idx, { cultivationAptitudeTier: Math.min(5, Math.max(1, parseInt(e.target.value, 10) || 1)) })} /></label>
                                <label className="text-xs text-gray-400">精神<input className={fieldCls} type="number" min={1} max={5} value={c.spiritAptitudeTier ?? 1} onChange={e => updateChar(idx, { spiritAptitudeTier: Math.min(5, Math.max(1, parseInt(e.target.value, 10) || 1)) })} /></label>
                                <label className="text-xs text-gray-400">悟性<input className={fieldCls} type="number" min={1} max={5} value={c.enlightenmentAptitudeTier ?? 1} onChange={e => updateChar(idx, { enlightenmentAptitudeTier: Math.min(5, Math.max(1, parseInt(e.target.value, 10) || 1)) })} /></label>
                                <label className="text-xs text-gray-400">魅力<input className={fieldCls} type="number" min={1} max={5} value={c.charmAptitudeTier ?? 1} onChange={e => updateChar(idx, { charmAptitudeTier: Math.min(5, Math.max(1, parseInt(e.target.value, 10) || 1)) })} /></label>
                                <label className="text-xs text-gray-400">力量<input className={fieldCls} type="number" min={1} max={5} value={c.strengthAptitudeTier ?? 1} onChange={e => updateChar(idx, { strengthAptitudeTier: Math.min(5, Math.max(1, parseInt(e.target.value, 10) || 1)) })} /></label>
                                <label className="text-xs text-gray-400">敏捷<input className={fieldCls} type="number" min={1} max={5} value={c.agilityAptitudeTier ?? 1} onChange={e => updateChar(idx, { agilityAptitudeTier: Math.min(5, Math.max(1, parseInt(e.target.value, 10) || 1)) })} /></label>
                                <label className="text-xs text-gray-400">体质<input className={fieldCls} type="number" min={1} max={5} value={c.constitutionAptitudeTier ?? 1} onChange={e => updateChar(idx, { constitutionAptitudeTier: Math.min(5, Math.max(1, parseInt(e.target.value, 10) || 1)) })} /></label>
                            </div>

                            <div className="grid sm:grid-cols-4 gap-2">{([['金','goldAffinityTier'],['木','woodAffinityTier'],['水','waterAffinityTier'],['火','fireAffinityTier'],['土','earthAffinityTier'],['风','windAffinityTier'],['雷','thunderAffinityTier']] as const).map(([label, key]) => (<label key={key} className="text-xs text-gray-400">{label}元素亲和<select className={fieldCls} value={c[key] ?? 1} onChange={e => updateChar(idx, { [key]: Number(e.target.value) } as Partial<TemplateCharacter>)}>{[1,2,3,4,5].map(tier => <option key={tier} value={tier}>{tier}阶</option>)}</select></label>))}</div>
                            <textarea className={fieldCls + ' h-16'} placeholder="人物喜好（对应游戏人物面板中的人物喜好）" value={c.preferencesText || ''} onChange={e => updateChar(idx, { preferencesText: e.target.value })} />
                            <textarea className={fieldCls + ' h-16'} placeholder="性格" value={c.personalityTraitsText} onChange={e => updateChar(idx, { personalityTraitsText: e.target.value })} />
                            <textarea className={fieldCls + ' h-20'} placeholder="人物简介 / 背景描述" value={c.description} onChange={e => updateChar(idx, { description: e.target.value })} />
                        </div>
                    ))}
                </section>

                <section className="space-y-3 p-4 border border-gray-700 rounded-lg mb-4">
                    <div className="flex justify-between items-center">
                        <h3 className="text-indigo-200 font-semibold">势力（1-12阶）</h3>
                        <button type="button" className="text-sm px-3 py-1 bg-indigo-700 rounded text-white" onClick={() => setTemplate({ ...template, factions: [...(template.factions || []), { name: '', tier: 1, description: '', territory: '' }] })}>添加势力</button>
                    </div>
                    {(template.factions || []).map((f, idx) => (
                        <div key={idx} className="grid sm:grid-cols-4 gap-2 rounded border border-gray-700 p-2">
                            <input className={fieldCls} placeholder="名称" value={f.name} disabled={!!f.initialSnapshot} onChange={e => updateFaction(idx, { name: e.target.value })} />
                            <input className={fieldCls} type="number" min={1} max={12} placeholder="阶" value={f.tier} disabled={!!f.initialSnapshot} onChange={e => updateFaction(idx, { tier: Math.min(12, Math.max(1, parseInt(e.target.value, 10) || 1)) })} />
                            <input className={fieldCls} placeholder="疆域/领地" value={f.territory || ''} disabled={!!f.initialSnapshot} onChange={e => updateFaction(idx, { territory: e.target.value })} />
                            <input className={fieldCls} placeholder="简介" value={f.description} disabled={!!f.initialSnapshot} onChange={e => updateFaction(idx, { description: e.target.value })} />
                            <label className="sm:col-span-4 text-xs text-gray-400">绑定已锁定的初始势力快照
                                <select className={fieldCls} value={f.initialSnapshot?.snapshotId || ''} onChange={e => {
                                    const snapshot = lockedFactionSnapshots.find(row => row.snapshotId === e.target.value);
                                    if (!snapshot) updateFaction(idx, { initialSnapshot: undefined });
                                    else updateFaction(idx, { initialSnapshot: snapshot, name: snapshot.faction.name, tier: snapshot.faction.tier, description: snapshot.faction.description });
                                }}>
                                    <option value="">不绑定快照（按世界模板自动生成势力基础内容）</option>
                                    {lockedFactionSnapshots.map(snapshot => <option key={snapshot.snapshotId} value={snapshot.snapshotId}>{snapshot.faction.name} · {snapshot.faction.tier}阶 · 成员{snapshot.memberCharacterSnapshots.length}人 · 第{snapshot.capturedAtHours}小时</option>)}
                                </select>
                            </label>
                            {f.initialSnapshot && <p className="sm:col-span-4 text-[11px] text-red-300">已绑定锁定快照：初始开局将复制锁定时的势力状态、功法课程、资产与成员状态；当前势力后续变化不会影响该快照。</p>}
                        </div>
                    ))}
                </section>

                <section className="space-y-3 p-4 border border-gray-700 rounded-lg mb-4">
                    <div className="flex justify-between items-center">
                        <h3 className="text-indigo-200 font-semibold">地图区域（下级归属上级）</h3>
                        <button type="button" className="text-sm px-3 py-1 bg-indigo-700 rounded text-white" onClick={() => setTemplate({
                            ...template,
                            mapRegions: [...(template.mapRegions || []), { name: '', parentName: '', level: '城市', description: '' }],
                            cities: template.cities || [],
                        })}>添加区域</button>
                    </div>
                    <p className="text-xs text-gray-500">地理包含关系（不是权力上下级）。多个帝国互不隶属时：各自「上级区域」留空，即为平级顶层。仅当城属于省、省属于国时，才填写上级区域名称（必须与已有区域名完全一致）。</p>
                    {(template.mapRegions || []).map((r, idx) => (
                        <div key={idx} className="grid sm:grid-cols-4 gap-2">
                            <input className={fieldCls} placeholder="区域名" value={r.name} onChange={e => {
                                const mapRegions = (template.mapRegions || []).map((x, i) => i === idx ? { ...x, name: e.target.value } : x);
                                setTemplate({ ...template, mapRegions });
                            }} />
                            <input className={fieldCls} placeholder="上级区域名(平级帝国务必留空)" value={r.parentName || ''} onChange={e => {
                                const mapRegions = (template.mapRegions || []).map((x, i) => i === idx ? { ...x, parentName: e.target.value } : x);
                                setTemplate({ ...template, mapRegions });
                            }} />
                            <input className={fieldCls} placeholder="层级(地区/城市/国家…)" value={r.level || ''} onChange={e => {
                                const mapRegions = (template.mapRegions || []).map((x, i) => i === idx ? { ...x, level: e.target.value } : x);
                                setTemplate({ ...template, mapRegions });
                            }} />
                            <input className={fieldCls} placeholder="简介" value={r.description || ''} onChange={e => {
                                const mapRegions = (template.mapRegions || []).map((x, i) => i === idx ? { ...x, description: e.target.value } : x);
                                setTemplate({ ...template, mapRegions });
                            }} />
                        </div>
                    ))}
                </section>

                <div className="flex flex-col sm:flex-row gap-3">
                    <button type="button" onClick={() => setStep('spark')} className="flex-1 py-3 border border-gray-600 rounded text-gray-300 hover:bg-gray-700">返回灵感</button>
                    <button type="button" onClick={() => { void openTemplateManager(); }} className="flex-1 py-3 border border-gray-600 rounded text-gray-300 hover:bg-gray-700">管理已存世界</button>
                    <button type="button" onClick={saveLocal} className="flex-1 py-3 border border-gray-600 rounded text-gray-300 hover:bg-gray-700">保存最近模板</button>
                    <button type="button" onClick={saveTemplateToLibrary} className="flex-1 py-3 border border-indigo-600 rounded text-indigo-200 hover:bg-indigo-900/50">另存为模板</button>
                    <button type="button" onClick={handleFinalGenerate} className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded font-semibold shadow-lg">确认最终生成</button>
                </div>
            </div>
            {templateManager}
            {settingsVisible && <SettingsModal onClose={() => setSettingsVisible(false)} />}
            </>
        );
    }

    return (
        <>
        <div className="max-w-2xl mx-auto mb-3 flex justify-end"><button type="button" onClick={() => setSettingsVisible(true)} className="rounded bg-gray-700 px-3 py-2 text-xs text-white">设置 / 存档导入导出</button></div>
        <div className="max-w-2xl mx-auto mb-3"><GeneratedWorldSlotsPanel compact /></div>
        {genBusy && <LoadingIndicator message="正在调用 AI 按游戏模板拆解并填写初始世界与人物…" />}
        <div className="bg-gray-800 bg-opacity-70 backdrop-blur-sm p-8 rounded-lg shadow-2xl max-w-2xl mx-auto animate-fade-in">
            <h2 className="text-2xl font-bold mb-2 text-center text-indigo-300">灵感火花</h2>
            <p className="text-xs text-gray-400 text-center mb-6">写下世界、主角与其他角色的灵感。下一步由 AI 按游戏固定模板拆解填写，你再修订确认。</p>
            <div className="space-y-6">
                <AIConfigPanel aiConfig={aiConfig} onAiConfigChange={setAiConfig} />
                <div>
                    <label className={labelCls}>灵感火花（可含多个角色、世界观、势力等）</label>
                    <textarea className={fieldCls + ' h-40'} value={sparkText} onChange={e => setSparkText(e.target.value)} placeholder="例如：2525年虚空修炼时代。主角夜临17岁，身高178…养母欲情依30岁…" />
                </div>
                <div>
                    <label className={labelCls}>故事风格指令（可选）</label>
                    <textarea className={fieldCls + ' h-20'} value={storyDirectives} onChange={e => setStoryDirectives(e.target.value)} />
                </div>
                <div className="space-y-2">
                    <label className="flex items-center gap-2 text-gray-300">
                        <input type="checkbox" checked={webSearchEnabled} onChange={e => setWebSearchEnabled(e.target.checked)} /> 启用网络搜索
                    </label>
                    <label className="flex items-center gap-2 text-gray-300">
                        <input type="checkbox" checked={isNsfw} onChange={e => setIsNsfw(e.target.checked)} /> 启用 NSFW
                    </label>
                </div>
                {storyHistory.length > 0 && (
                    <button type="button" onClick={() => _setGamePhase(GamePhase.PLAYING)} className="w-full py-3 bg-emerald-700 hover:bg-emerald-600 text-white rounded font-semibold">
                        继续上次游戏（已检测到存档）
                    </button>
                )}
                <div className="flex flex-wrap gap-3">
                    <button type="button" onClick={() => { void openTemplateManager(); }} className="flex-1 py-3 border border-indigo-600 rounded text-indigo-200">管理/载入已存世界</button>
                    <button type="button" onClick={loadLocal} className="flex-1 py-3 border border-gray-600 rounded text-gray-300">载入已保存模板（最近）</button>
                    <button type="button" onClick={saveLocal} className="flex-1 py-3 border border-gray-600 rounded text-gray-300">保存设定</button>
                    <button type="button" disabled={genBusy || !sparkText.trim()} onClick={handleAiFillTemplate} className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded font-semibold disabled:opacity-50">
                        {genBusy ? '生成中…' : 'AI 填写初始模板'}
                    </button>
                </div>
            </div>
        </div>
        {templateManager}
        {settingsVisible && <SettingsModal onClose={() => setSettingsVisible(false)} />}
        </>
    );
};

export default SetupScreen;
