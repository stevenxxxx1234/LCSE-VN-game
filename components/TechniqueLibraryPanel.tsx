import React, { useEffect, useMemo, useState } from 'react';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { ABILITY_CATEGORY_CATALOG, ELEMENTAL_AFFINITIES, type AbilityCategory } from '../domain/abilityCatalog';
import { resolveTechniqueTemplateRule, type TechniqueEffectMode } from '../domain/techniqueTemplateRules';
import { getTechniqueEffectKindLabel, getTechniqueEffectModeLabel } from '../domain/techniqueLocalization';
import type { TechniqueDefinitionRecord, TechniqueDefinitionSource } from '../domain/techniqueLibraryRules';
import type { CreateTechniqueDefinitionInput, TechniqueDefinitionReference } from '../domain/techniqueLibraryRules';
import { isEroticTechniqueDefinitionSuggestionEligible, parseTechniqueDefinitionBatchJson, type TechniqueDefinitionCompletionMode } from '../domain/techniqueLibraryImportRules';
import { generateTechniqueDefinitionSuggestions } from '../services/aiService';
import { syncFactionTechniqueCatalogsFromLibrary } from '../services/factionTechniqueCatalogService';
import { useSettingsStore } from '../stores/useSettingsStore';
import { buildTechniqueExampleCreateInput, listTechniqueTemplateExamples, type TechniqueTemplateExample, type TechniqueTemplateExampleInput, type TechniqueTemplateExampleRecord } from '../domain/techniqueTemplateExamples';

interface TechniqueLibraryPanelProps {
  onClose: () => void;
  onSelectDefinition?: (definition: TechniqueDefinitionRecord) => void;
  selectionMode?: boolean;
  selectionCategories?: readonly string[];
}

const makeDefinitionId = () => {
  const value = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `techdef:${value}`;
};

const TechniqueLibraryPanel: React.FC<TechniqueLibraryPanelProps> = ({
  onClose, onSelectDefinition, selectionMode = false, selectionCategories,
}) => {
  const definitions = useWorldStore(state => state.techniqueLibrary || []);
  const templateExamples = useWorldStore(state => state.techniqueTemplateExamples || []);
  const createTemplateExample = useWorldStore(state => state.createTechniqueTemplateExample);
  const updateTemplateExample = useWorldStore(state => state.updateTechniqueTemplateExample);
  const duplicateTemplateExample = useWorldStore(state => state.duplicateTechniqueTemplateExample);
  const setTemplateExampleLocked = useWorldStore(state => state.setTechniqueTemplateExampleLocked);
  const retireTemplateExample = useWorldStore(state => state.retireTechniqueTemplateExample);
  const deleteTemplateExample = useWorldStore(state => state.deleteTechniqueTemplateExample);
  const getTemplateExampleReferences = useWorldStore(state => state.getTechniqueTemplateExampleReferences);
  const createDefinition = useWorldStore(state => state.createTechniqueDefinition);
  const createDefinitionsBulk = useWorldStore(state => state.createTechniqueDefinitionsBulk);
  const updateDefinition = useWorldStore(state => state.updateTechniqueDefinition);
  const duplicateDefinition = useWorldStore(state => state.duplicateTechniqueDefinition);
  const retireDefinition = useWorldStore(state => state.retireTechniqueDefinition);
  const deleteDefinition = useWorldStore(state => state.deleteTechniqueDefinition);
  const getReferences = useWorldStore(state => state.getTechniqueDefinitionReferences);
  const now = useGameStore(state => state.gameTimeInHours);
  const aiConfig = useSettingsStore(state => state.aiConfig);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<AbilityCategory>('technique');
  const [subCategory, setSubCategory] = useState('主修心法');
  const [effectKind, setEffectKind] = useState('amplification');
  const [effectMode, setEffectMode] = useState<TechniqueEffectMode>('state');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [potentialTier, setPotentialTier] = useState(1);
  const [qualityTier, setQualityTier] = useState(1);
  const [minimumCultivationTier, setMinimumCultivationTier] = useState('');
  const [minimumEnlightenmentTier, setMinimumEnlightenmentTier] = useState('');
  const [minimumAptitudeTier, setMinimumAptitudeTier] = useState('');
  const [requiredProfessionCategory, setRequiredProfessionCategory] = useState('');
  const [minimumProfessionTier, setMinimumProfessionTier] = useState('');
  const [femaleOnly, setFemaleOnly] = useState(false);
  const [dualCultivation, setDualCultivation] = useState(false);
  const [elementalAffinity, setElementalAffinity] = useState<string[]>([]);
  const [damageMode, setDamageMode] = useState<'physical' | 'energy' | 'mental' | 'hybrid' | 'utility' | ''>('');
  const [physicalRatio, setPhysicalRatio] = useState(0.5);
  const [energyRatio, setEnergyRatio] = useState(0.5);
  const [selectedKey, setSelectedKey] = useState('');
  const [references, setReferences] = useState<TechniqueDefinitionReference[]>([]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selectedExampleId, setSelectedExampleId] = useState('');
  const [sourceExampleOrigin, setSourceExampleOrigin] = useState<{ exampleId: string; exampleVersion: number } | null>(null);
  const [exampleReferences, setExampleReferences] = useState<TechniqueDefinitionRecord[]>([]);
  const [bulkSource, setBulkSource] = useState<'manual' | 'ai-assisted'>('manual');
  const [bulkJson, setBulkJson] = useState(JSON.stringify([{
    name: '清心归元诀', description: '循序调息，提升自身修为。', category: 'technique',
    subCategory: '主修心法', potentialTier: 4, qualityTier: 3,
  }], null, 2));

  const templateExampleRows = useMemo(
    () => listTechniqueTemplateExamples(undefined, templateExamples),
    [templateExamples],
  );
  const selectedExample = useMemo(
    () => templateExampleRows.find(row => row.exampleId === selectedExampleId) || null,
    [templateExampleRows, selectedExampleId],
  );
  const selectedExampleIsPersisted = !!selectedExample
    && templateExamples.some(row => row.exampleId === selectedExample.exampleId && row.exampleVersion === selectedExample.exampleVersion);
  const selected = useMemo(() => definitions.find(row =>
    `${row.definitionId}@${row.definitionVersion}` === selectedKey) || null, [definitions, selectedKey]);
  const categoryDefinition = ABILITY_CATEGORY_CATALOG.find(row => row.id === category);
  const subCategories = categoryDefinition?.subCategories || [];
  const effectKinds = category === 'technique' && subCategory === '辅助功法'
    ? ['amplification', 'escape', 'longevity', 'dualCultivation', 'enlightenment']
    : category === 'secret_art' ? ({
      '增幅秘术': ['amplification'], '遁法秘术': ['escape'], '延寿': ['longevity'],
      '双修': ['dualCultivation'], '悟性秘术': ['enlightenment'], '增强资质': ['aptitude'], '爆发绝招': ['burst'],
    } as Record<string, string[]>)[subCategory] || [] : [];
  const activeEffectKind = effectKinds.includes(effectKind) ? effectKind : effectKinds[0];
  const selectedTemplate = resolveTechniqueTemplateRule(category, subCategory, activeEffectKind);
  const editorReadOnly = selectionMode || (!!selected && selected.status !== 'active');
  const effectiveEffectMode = selectedTemplate?.allowedModes.includes(effectMode)
    ? effectMode : selectedTemplate?.defaultMode || 'state';
  const requiresCombatChannel = category === 'technique' && subCategory === '杀法'
    || category === 'spirit_technique' && subCategory === '精神攻击'
    || category === 'secret_art' && subCategory === '爆发绝招' && effectMode === 'active';
  const combatChannelOptions = category === 'spirit_technique' && subCategory === '精神攻击'
    ? [{ value: 'mental', label: '精神伤害' }]
    : category === 'secret_art' && subCategory === '爆发绝招'
      ? [
        { value: 'physical', label: '物理伤害' },
        { value: 'energy', label: '元素能量伤害' },
        { value: 'hybrid', label: '混合伤害' },
        { value: 'utility', label: '功能通道（非伤害）' },
      ]
      : [
        { value: 'physical', label: '物理伤害' },
        { value: 'energy', label: '元素能量伤害' },
        { value: 'hybrid', label: '混合伤害' },
      ];
  const rows = useMemo(() => definitions.filter(row => {
    const term = search.trim().toLowerCase();
    return (!term || `${row.name} ${row.description} ${row.category} ${row.subCategory} ${row.definitionId}`.toLowerCase().includes(term))
      && (!selectionMode || row.status === 'active')
      && (!selectionCategories || selectionCategories.includes(row.category));
  }).sort((a, b) => a.category.localeCompare(b.category) || a.subCategory.localeCompare(b.subCategory)
    || a.name.localeCompare(b.name) || b.definitionVersion - a.definitionVersion), [definitions, search, selectionMode, selectionCategories]);
  const bulkHasEroticEligible = useMemo(() => {
    try { return parseTechniqueDefinitionBatchJson(bulkJson, { nowWorldHours: now, source: 'ai-assisted' }).some(item => isEroticTechniqueDefinitionSuggestionEligible(item)); }
    catch { return false; }
  }, [bulkJson, now]);

  useEffect(() => {
    if (!selected) { setReferences([]); return; }
    let cancelled = false;
    getReferences(selected.definitionId).then(value => { if (!cancelled) setReferences(value); })
      .catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason)); });
    return () => { cancelled = true; };
  }, [selected?.definitionId, getReferences]);

  const resetEditor = () => {
    setEditing(false); setName(''); setDescription(''); setPotentialTier(1); setQualityTier(1);
    setCategory('technique'); setSubCategory('主修心法'); setEffectKind('amplification');
    setEffectMode('state'); setMinimumCultivationTier(''); setMinimumEnlightenmentTier('');
    setMinimumAptitudeTier(''); setRequiredProfessionCategory(''); setMinimumProfessionTier(''); setFemaleOnly(false); setDualCultivation(false);
    setElementalAffinity([]); setDamageMode(''); setPhysicalRatio(0.5); setEnergyRatio(0.5);
    setSourceExampleOrigin(null);
  };

  const loadDefinition = (row: TechniqueDefinitionRecord) => {
    setSourceExampleOrigin(null);
    setEditing(row.status === 'active');
    setName(row.name); setDescription(row.description);
    setCategory(row.category as AbilityCategory); setSubCategory(row.subCategory);
    setPotentialTier(row.potentialTier); setQualityTier(row.qualityTier);
    setEffectKind(row.techniqueEffectKind || 'amplification');
    setEffectMode(row.effectMode); setMinimumCultivationTier(row.minimumCultivationTier?.toString() || '');
    setMinimumEnlightenmentTier(row.minimumEnlightenmentTier?.toString() || '');
    setMinimumAptitudeTier(row.minimumAptitudeTier?.toString() || '');
    setRequiredProfessionCategory(row.requiredProfessionCategory || '');
    setMinimumProfessionTier(row.minimumProfessionTier?.toString() || '');
    setFemaleOnly(row.femaleOnly); setDualCultivation(row.dualCultivation);
    setElementalAffinity(row.elementalAffinity || []); setDamageMode(row.damageMode || '');
    setPhysicalRatio(row.physicalRatio ?? 0.5); setEnergyRatio(row.energyRatio ?? 0.5);
  };

  const saveDefinition = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const template = resolveTechniqueTemplateRule(category, subCategory, effectKind);
      if (!template) throw new Error('该功法分类尚未注册确定性运行模板。');
      const isDual = dualCultivation || effectKind === 'dualCultivation' || subCategory === '双修';
      const input: CreateTechniqueDefinitionInput = {
        definitionId: selected?.definitionId || makeDefinitionId(),
        name: name.trim(), description: description.trim(), category, subCategory,
        potentialTier, qualityTier, effectKind: activeEffectKind as CreateTechniqueDefinitionInput['effectKind'],
        effectMode: template.allowedModes.includes(effectMode) ? effectMode : template.defaultMode,
        effectScope: editing && selected ? selected.effectScope : template.defaultScope,
        femaleOnly: femaleOnly || isDual,
        dualCultivation: isDual,
        femaleNpcOnly: isDual,
        minimumCultivationTier: minimumCultivationTier ? Number(minimumCultivationTier) : undefined,
        minimumEnlightenmentTier: minimumEnlightenmentTier ? Number(minimumEnlightenmentTier) : undefined,
        minimumAptitudeTier: minimumAptitudeTier ? Number(minimumAptitudeTier) : undefined,
        requiredProfessionCategory: requiredProfessionCategory || undefined,
        minimumProfessionTier: minimumProfessionTier ? Number(minimumProfessionTier) : undefined,
        elementalAffinity,
        damageMode: requiresCombatChannel ? (damageMode || undefined) : undefined,
        combatChannel: requiresCombatChannel && damageMode === 'physical' ? 'physical'
          : requiresCombatChannel && damageMode === 'energy' ? 'elemental_energy'
            : requiresCombatChannel && damageMode === 'mental' ? 'mental'
              : requiresCombatChannel && damageMode === 'hybrid' ? 'hybrid'
            : requiresCombatChannel && damageMode === 'utility' ? 'utility' : undefined,
        physicalRatio: requiresCombatChannel && damageMode === 'hybrid' ? physicalRatio : undefined,
        energyRatio: requiresCombatChannel && damageMode === 'hybrid' ? energyRatio : undefined,
        source: editing && selected ? selected.source : 'manual' as TechniqueDefinitionSource,
        createdBy: editing && selected ? selected.createdBy : sourceExampleOrigin
          ? `template-example:${sourceExampleOrigin.exampleId}@${sourceExampleOrigin.exampleVersion}`
          : 'manual',
        createdAtWorldHours: now,
        updatedAtWorldHours: now,
      };
      if (editing && selected) {
        const updated = await updateDefinition(selected.definitionId, selected.definitionVersion, input, now);
        setSelectedKey(`${updated.definitionId}@${updated.definitionVersion}`);
        loadDefinition(updated);
        setMessage(`已创建版本 ${updated.definitionVersion}；旧版本保持只读并标记为 superseded。`);
      } else {
        const created = await createDefinition(input);
        setSelectedKey(`${created.definitionId}@${created.definitionVersion}`);
        loadDefinition(created);
        setMessage('功法定义已创建并写入统一功法库。');
      }
      await syncFactionTechniqueCatalogsFromLibrary();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally { setBusy(false); }
  };

  const applyTemplateExample = () => {
    const example = templateExampleRows.find(row => row.exampleId === selectedExampleId);
    if (!example) return;
    try {
      const input = buildTechniqueExampleCreateInput(example, makeDefinitionId(), now);
      setSourceExampleOrigin({ exampleId: example.exampleId, exampleVersion: example.exampleVersion });
      setSelectedKey('');
      setEditing(false);
      setCategory(input.category as AbilityCategory);
      setSubCategory(input.subCategory);
      setEffectKind(input.effectKind || 'amplification');
      setEffectMode(input.effectMode || 'state');
      setName(input.name);
      setDescription(input.description);
      setPotentialTier(input.potentialTier);
      setQualityTier(input.qualityTier);
      setMinimumCultivationTier(input.minimumCultivationTier?.toString() || '');
      setMinimumEnlightenmentTier(input.minimumEnlightenmentTier?.toString() || '');
      setMinimumAptitudeTier(input.minimumAptitudeTier?.toString() || '');
      setFemaleOnly(input.femaleOnly === true);
      setDualCultivation(input.dualCultivation === true);
      setElementalAffinity(input.elementalAffinity || []);
      setDamageMode(input.damageMode || '');
      setPhysicalRatio(input.physicalRatio ?? 0.5);
      setEnergyRatio(input.energyRatio ?? 0.5);
      setMessage(`已载入范例 ${example.exampleId}@v${example.exampleVersion}；当前仅填入编辑器，尚未写入功法库。`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const buildCurrentTemplateExampleInput = (): TechniqueTemplateExampleInput => {
    const template = resolveTechniqueTemplateRule(category, subCategory, activeEffectKind);
    if (!template) throw new Error('当前功法类别未注册模板，不能保存范例。');
    const isDual = dualCultivation || activeEffectKind === 'dualCultivation' || subCategory === '双修';
    const normalizedMode = template.allowedModes.includes(effectMode) ? effectMode : template.defaultMode;
    return {
      name: name.trim(),
      description: description.trim(),
      category,
      subCategory,
      potentialTier,
      qualityTier,
      effectKind: activeEffectKind as TechniqueTemplateExampleInput['effectKind'],
      effectMode: normalizedMode,
      effectScope: template.defaultScope,
      femaleOnly: femaleOnly || isDual,
      dualCultivation: isDual,
      femaleNpcOnly: isDual,
      minimumCultivationTier: minimumCultivationTier ? Number(minimumCultivationTier) : undefined,
      minimumEnlightenmentTier: minimumEnlightenmentTier ? Number(minimumEnlightenmentTier) : undefined,
      minimumAptitudeTier: minimumAptitudeTier ? Number(minimumAptitudeTier) : undefined,
      requiredProfessionCategory: requiredProfessionCategory || undefined,
      minimumProfessionTier: minimumProfessionTier ? Number(minimumProfessionTier) : undefined,
      elementalAffinity: elementalAffinity.length ? [...elementalAffinity] : undefined,
      damageMode: requiresCombatChannel ? damageMode || undefined : undefined,
      combatChannel: requiresCombatChannel && damageMode === 'physical' ? 'physical'
        : requiresCombatChannel && damageMode === 'energy' ? 'elemental_energy'
          : requiresCombatChannel && damageMode === 'mental' ? 'mental'
            : requiresCombatChannel && damageMode === 'hybrid' ? 'hybrid'
              : requiresCombatChannel && damageMode === 'utility' ? 'utility' : undefined,
      physicalRatio: requiresCombatChannel && damageMode === 'hybrid' ? physicalRatio : undefined,
      energyRatio: requiresCombatChannel && damageMode === 'hybrid' ? energyRatio : undefined,
    };
  };

  const refreshTemplateExampleReferences = async (exampleId: string) => {
    try {
      const refs = await getTemplateExampleReferences(exampleId);
      setExampleReferences(refs);
    } catch (reason) {
      setExampleReferences([]);
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const duplicateSelectedTemplateExample = async () => {
    if (!selectedExample) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const duplicate = await duplicateTemplateExample(selectedExample, undefined, now);
      setSelectedExampleId(duplicate.exampleId);
      setMessage(`已复制为可编辑范例 ${duplicate.exampleId}@v${duplicate.exampleVersion}；原范例保持不变。`);
      await refreshTemplateExampleReferences(duplicate.exampleId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally { setBusy(false); }
  };

  const saveTemplateExampleVersion = async () => {
    if (!selectedExample || !selectedExampleIsPersisted || selectedExample.locked) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const patchInput = buildCurrentTemplateExampleInput();
      const updated = await updateTemplateExample(
        selectedExample.exampleId,
        selectedExample.exampleVersion,
        { kind: selectedExample.kind, title: selectedExample.title, input: patchInput },
        now,
      );
      setMessage(`已保存范例新版本 ${updated.exampleId}@v${updated.exampleVersion}；旧版本保留为只读历史。`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally { setBusy(false); }
  };

  const toggleTemplateExampleLock = async () => {
    if (!selectedExample || !selectedExampleIsPersisted) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const updated = await setTemplateExampleLocked(
        selectedExample.exampleId,
        selectedExample.exampleVersion,
        !selectedExample.locked,
        now,
      );
      setMessage(updated === selectedExample
        ? '范例锁定状态未变化。'
        : `范例 ${updated.exampleId}@v${updated.exampleVersion} 已${updated.locked ? '锁定' : '解锁'}。`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally { setBusy(false); }
  };

  const retireSelectedTemplateExample = async () => {
    if (!selectedExample || !selectedExampleIsPersisted) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const retired = await retireTemplateExample(selectedExample.exampleId, selectedExample.exampleVersion, now);
      setMessage(`范例已退役，记录版本 ${retired.exampleId}@v${retired.exampleVersion} 保留。`);
      setSelectedExampleId('');
      setExampleReferences([]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally { setBusy(false); }
  };

  const deleteSelectedTemplateExample = async () => {
    if (!selectedExample || !selectedExampleIsPersisted || exampleReferences.length > 0) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await deleteTemplateExample(selectedExample.exampleId);
      setMessage(`未被功法定义引用的范例 ${selectedExample.exampleId} 已删除。`);
      setSelectedExampleId('');
      setExampleReferences([]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally { setBusy(false); }
  };

  const completeSingleDefinitionWithAi = async (completionMode: TechniqueDefinitionCompletionMode) => {
    setBusy(true); setError(''); setMessage('');
    try {
      const dual = dualCultivation || activeEffectKind === 'dualCultivation' || subCategory === '双修';
      // The canonical template treats every dual-marked technique as female-only,
      // even when the editor checkbox has not yet been toggled by the user.
      const female = femaleOnly || dual;
      const seed = { index: 0, category, subCategory, effectKind: activeEffectKind || undefined, effectMode: effectiveEffectMode,
        femaleOnly: female, dualCultivation: dual, completionMode, name: name.trim() || undefined, description: description.trim() || undefined };
      if (completionMode === 'erotic' && !isEroticTechniqueDefinitionSuggestionEligible(seed)) throw new Error('当前功法类别或女性专属条件不允许使用情爱模式完善。');
      const kind = completionMode === 'erotic' || dual ? 'dual-cultivation' as const : female ? 'female-exclusive' as const : 'standard' as const;
      const activeExamples = listTechniqueTemplateExamples(undefined, templateExamples);
      const exact = activeExamples.filter(example => example.kind === kind && example.input.category === category && example.input.subCategory === subCategory
        && (activeEffectKind === undefined || example.input.effectKind === activeEffectKind));
      const references = (exact.length ? exact : activeExamples.filter(example => example.kind === kind)).slice(0, 2)
        .map(example => ({ name: example.input.name, description: example.input.description.slice(0, 600) }));
      const suggestions = await generateTechniqueDefinitionSuggestions([{ ...seed, ...(references.length ? { referenceExamples: references } : {}) }], aiConfig);
      setName(suggestions[0].name); setDescription(suggestions[0].description);
      if (completionMode === 'erotic') setFemaleOnly(true);
      if (dual) setDualCultivation(true);
      setMessage(completionMode === 'erotic' ? '情爱模式文字候选已填入编辑器，并按确定性规则标记女性专属与双修；请审核后手动保存。AI 未写入功法库或数值规则。' : '剧情互动模式文字候选已填入编辑器；请审核后手动保存。AI 未写入功法库或数值规则。');
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };

  const improveBulkDefinitionsWithAi = async (batchMode: 'story' | 'auto' = 'story') => {
    setBusy(true); setError(''); setMessage('');
    try {
      const seeds = parseTechniqueDefinitionBatchJson(bulkJson, { nowWorldHours: now, source: 'ai-assisted' });
      const activeExamples = listTechniqueTemplateExamples(undefined, templateExamples);
      const suggestionSeeds = seeds.map((item, index) => {
        const dual = item.dualCultivation === true || item.effectKind === 'dualCultivation' || item.subCategory === '双修';
        const female = item.femaleOnly === true || dual;
        const normalizedSeed = { ...item, femaleOnly: female, dualCultivation: dual };
        const completionMode: TechniqueDefinitionCompletionMode = batchMode === 'auto' && isEroticTechniqueDefinitionSuggestionEligible(normalizedSeed) ? 'erotic' : 'story';
        const kind = completionMode === 'erotic' || dual ? 'dual-cultivation' as const : female ? 'female-exclusive' as const : 'standard' as const;
        const exact = activeExamples.filter(example => example.kind === kind && example.input.category === item.category && example.input.subCategory === item.subCategory
          && (item.effectKind === undefined || example.input.effectKind === item.effectKind));
        const references = (exact.length ? exact : activeExamples.filter(example => example.kind === kind)).slice(0, 2)
          .map(example => ({ name: example.input.name, description: example.input.description.slice(0, 600) }));
        return { index, category: item.category, subCategory: item.subCategory, effectKind: item.effectKind, effectMode: item.effectMode,
          femaleOnly: female, dualCultivation: dual, completionMode,
          name: item.name || undefined, description: item.description || undefined, ...(references.length ? { referenceExamples: references } : {}) };
      });
      const suggestions = await generateTechniqueDefinitionSuggestions(suggestionSeeds, aiConfig);
      const completed = seeds.map((item, index) => {
        const erotic = suggestionSeeds[index].completionMode === 'erotic';
        const dual = erotic || item.dualCultivation === true || item.effectKind === 'dualCultivation' || item.subCategory === '双修';
        const { source: _source, createdAtWorldHours: _createdAt, updatedAtWorldHours: _updatedAt, ...portable } = item;
        return { ...portable, femaleOnly: erotic || dual || item.femaleOnly === true, dualCultivation: dual, femaleNpcOnly: dual,
          name: suggestions[index].name, description: suggestions[index].description };
      });
      setBulkJson(JSON.stringify(completed, null, 2)); setBulkSource('ai-assisted');
      const eroticCount = suggestionSeeds.filter(seed => seed.completionMode === 'erotic').length;
      setMessage(`AI 已按 ${suggestions.length} 个模板逐项完善文字候选（情爱模式 ${eroticCount} 项，剧情互动模式 ${suggestions.length - eroticCount} 项）。请检查 JSON 后再执行原子导入；AI 未生成或修改数值字段。`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };

  const importBulkDefinitions = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const inputs = parseTechniqueDefinitionBatchJson(bulkJson, {
        nowWorldHours: now,
        source: bulkSource,
      });
      const created = await createDefinitionsBulk(inputs);
      const last = created[created.length - 1];
      setSelectedKey(`${last.definitionId}@${last.definitionVersion}`);
      loadDefinition(last);
      setMessage(`已原子导入 ${created.length} 项定义；数值 Profile 由注册模板确定性计算。`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally { setBusy(false); }
  };

  const duplicate = async () => {
    if (!selected) return;
    setBusy(true); setError('');
    try {
      const copy = await duplicateDefinition(selected.definitionId, makeDefinitionId(), now);
      setSelectedKey(`${copy.definitionId}@${copy.definitionVersion}`);
      loadDefinition(copy);
      setMessage('已创建独立功法定义副本；可继续修改副本并保存为新版本。');
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };
  const retire = async () => {
    if (!selected || !window.confirm('退役该定义？现有书籍、角色能力和势力课程将保留原版本引用。')) return;
    setBusy(true); setError('');
    try {
      const result = await retireDefinition(selected.definitionId, selected.definitionVersion, now);
      await syncFactionTechniqueCatalogsFromLibrary();
      setSelectedKey(`${result.definitionId}@${result.definitionVersion}`);
      setMessage('已退役；历史引用保持不变，不能再作为新内容来源。');
      resetEditor();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!selected || !window.confirm('仅允许删除完全未被任何角色、书籍、势力或 NPC 记忆引用的所有版本。确定删除？')) return;
    setBusy(true); setError('');
    try {
      await deleteDefinition(selected.definitionId);
      await syncFactionTechniqueCatalogsFromLibrary();
      setSelectedKey(''); setReferences([]); setMessage('未引用定义已删除。'); resetEditor();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };

  return <div className="fixed inset-0 z-[80] bg-black/80 flex items-center justify-center p-3" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="w-full max-w-6xl max-h-[94vh] overflow-hidden rounded-xl border border-slate-700 bg-slate-950 text-slate-100 flex flex-col">
      <header className="flex items-center justify-between border-b border-slate-800 p-4">
        <div><h2 className="text-xl font-bold text-indigo-200">统一功法库</h2><p className="text-xs text-slate-400">定义版本独立；角色、书籍、势力与 NPC 只引用精确版本。</p></div>
        <button type="button" onClick={onClose} className="rounded bg-slate-800 px-3 py-2 text-sm">关闭</button>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.5fr)]">
        <section className="space-y-3">
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="搜索名称、类别、说明或定义 ID" className="w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" />
          <button type="button" disabled={busy || selectionMode} onClick={() => { setSelectedKey(''); resetEditor(); }} className="w-full rounded bg-indigo-700 px-3 py-2 text-sm disabled:opacity-40">新建功法定义</button>
          {!selectionMode && <div className="space-y-2 rounded border border-slate-800 bg-slate-900/60 p-3">
            <div className="mb-3 space-y-2 rounded border border-slate-800 bg-slate-950/60 p-3">
               <div className="text-sm font-semibold text-violet-200">版本化模板范例</div>
               <p className="text-[11px] leading-5 text-slate-400">范例按模板身份和版本固定管理。女性专属非双修与双修范例分开；载入只填充编辑器，不会自动创建或修改定义。</p>
               <select value={selectedExampleId} onChange={event => { setSelectedExampleId(event.target.value); setExampleReferences([]); }} className="w-full rounded border border-slate-700 bg-slate-950 p-2 text-xs">
                 <option value="">选择一个模板范例…</option>
                 {listTechniqueTemplateExamples().map(example => <option key={example.exampleId} value={example.exampleId}>
                   {example.kind === 'female-exclusive' ? '女性专属非双修' : example.kind === 'dual-cultivation' ? '双修专属' : '普通'} · {example.title} · v{example.exampleVersion}
                 </option>)}
               </select>
               <button type="button" disabled={busy || !selectedExampleId} onClick={applyTemplateExample} className="w-full rounded bg-violet-800 px-3 py-2 text-xs disabled:opacity-40">载入范例到编辑器</button>
             {selectedExample && <div className="space-y-2 rounded bg-slate-950/70 p-2 text-[11px] text-slate-300">
               <div>版本：v{selectedExample.exampleVersion} · {selectedExample.status || 'active'} · {selectedExample.locked ? '锁定' : '可编辑'} · {selectedExampleIsPersisted ? '自定义范例' : '系统默认范例'}</div>
               <div>模板：{selectedExample.expectedTemplateId} · 类型：{selectedExample.kind === 'dual-cultivation' ? '双修专属' : selectedExample.kind === 'female-exclusive' ? '女性专属非双修' : '普通'}</div>
               {selectedExampleIsPersisted && <div className="flex flex-wrap gap-2">
                 <button type="button" disabled={busy || selectedExample.locked} onClick={() => void saveTemplateExampleVersion()} className="rounded bg-indigo-800 px-2 py-1 disabled:opacity-40">保存当前编辑器为新范例版本</button>
                 <button type="button" disabled={busy} onClick={() => void toggleTemplateExampleLock()} className="rounded bg-slate-700 px-2 py-1">{selectedExample.locked ? '解锁' : '锁定'}</button>
                 <button type="button" disabled={busy} onClick={() => void retireSelectedTemplateExample()} className="rounded bg-amber-900 px-2 py-1">退役范例</button>
                 <button type="button" disabled={busy || exampleReferences.length > 0} onClick={() => void deleteSelectedTemplateExample()} className="rounded bg-red-900 px-2 py-1 disabled:opacity-40">删除未引用范例</button>
               </div>}
               <button type="button" disabled={busy} onClick={() => void duplicateSelectedTemplateExample()} className="rounded bg-violet-950 px-2 py-1">复制为独立可编辑范例</button>
               {selectedExampleIsPersisted && <button type="button" disabled={busy} onClick={() => void refreshTemplateExampleReferences(selectedExample.exampleId)} className="rounded bg-slate-800 px-2 py-1">检查范例引用</button>}
               {exampleReferences.length > 0 && <div>引用数量：{exampleReferences.length}；删除已阻止。</div>}
             </div>}
             </div>
             <div className="text-sm font-semibold text-cyan-200">批量导入功法定义</div>
            <p className="text-[11px] leading-5 text-slate-400">导入 JSON 数组（1–100 项）。只接受模板字段与资格条件；效果数值、模板身份和作用域由固定规则生成，不接受外部 effectProfile。整批校验通过后一次性写入，任一项失败则整批不写入。</p>
            <textarea rows={8} value={bulkJson} disabled={busy} onChange={event => setBulkJson(event.target.value)} className="w-full rounded border border-slate-700 bg-slate-950 p-2 font-mono text-[11px] disabled:opacity-50" aria-label="功法定义批量导入 JSON" />
            <span className="text-xs text-slate-400">剧情互动路径</span><button type="button" disabled={busy || !bulkJson.trim()} onClick={() => void improveBulkDefinitionsWithAi('story')} className="w-full rounded bg-indigo-800 px-3 py-2 text-xs disabled:opacity-40">AI 完善当前批次文字（不写入）</button>
            {bulkHasEroticEligible && <button type="button" disabled={busy || !bulkJson.trim()} onClick={() => void improveBulkDefinitionsWithAi('auto')} className="w-full rounded bg-fuchsia-900 px-3 py-2 text-xs disabled:opacity-40">AI 完善当前批次文字（自动匹配女性情爱路径，不写入）</button>}
            <button type="button" disabled={busy || !bulkJson.trim()} onClick={() => void importBulkDefinitions()} className="w-full rounded bg-cyan-800 px-3 py-2 text-xs disabled:opacity-40">校验并原子导入批次</button>
          </div>}
          <div className="max-h-[56vh] space-y-2 overflow-y-auto">
            {rows.map(row => <button type="button" key={`${row.definitionId}@${row.definitionVersion}`}
              onClick={() => { setSelectedKey(`${row.definitionId}@${row.definitionVersion}`); loadDefinition(row); }}
              className={`w-full rounded border p-3 text-left ${selectedKey === `${row.definitionId}@${row.definitionVersion}` ? 'border-indigo-400 bg-indigo-950/60' : 'border-slate-800 bg-slate-900/60'}`}>
              <div className="flex justify-between gap-2"><span className="text-sm font-semibold">{row.name}</span><span className="text-[10px] text-slate-400">v{row.definitionVersion} · {row.status}</span></div>
              <div className="mt-1 text-xs text-slate-400">{row.category}/{row.subCategory} · 潜力{row.potentialTier}阶 · 品质{row.qualityTier}</div>
            </button>)}
            {!rows.length && <p className="rounded border border-dashed border-slate-700 p-4 text-center text-xs text-slate-500">暂无匹配定义。</p>}
          </div>
        </section>
        <section className="space-y-3">
          {selected && <div className="rounded border border-slate-700 bg-slate-900/70 p-3 text-xs">
            <div className="font-semibold text-cyan-200">引用检查 · {references.length} 项</div>
            {references.length ? <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto">{references.map((row,index) => <li key={`${row.ownerType}:${row.ownerId}:${index}`} className="text-slate-400">{row.ownerType} · {row.ownerId} · v{row.definitionVersion}</li>)}</ul> : <p className="mt-1 text-slate-500">未发现角色、书籍、势力课程或 NPC 记忆引用。</p>}
          </div>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="text-xs text-slate-300">名称<input value={name} disabled={editorReadOnly} onChange={event => setName(event.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm disabled:opacity-50" /></label>
            <label className="text-xs text-slate-300">类别<select value={category} disabled={editing} onChange={event => { const value = event.target.value as AbilityCategory; const row = ABILITY_CATEGORY_CATALOG.find(item => item.id === value)!; setCategory(value); setSubCategory(row.subCategories[0]); }} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm">{ABILITY_CATEGORY_CATALOG.filter(row => ['technique','spirit_technique','secret_art'].includes(row.id)).map(row => <option key={row.id} value={row.id}>{row.label}</option>)}</select></label>
            <label className="text-xs text-slate-300">子类别<select value={subCategory} disabled={editorReadOnly || editing} onChange={event => setSubCategory(event.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm">{subCategories.map(value => <option key={value}>{value}</option>)}</select></label>
            <label className="text-xs text-slate-300">潜力等阶（1–12）<input type="number" min={1} max={12} value={potentialTier} disabled={editorReadOnly} onChange={event => setPotentialTier(Number(event.target.value))} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" /></label>
            <label className="text-xs text-slate-300">品质（白蓝黄紫红：1–5）<input type="number" min={1} max={5} value={qualityTier} disabled={editorReadOnly} onChange={event => setQualityTier(Number(event.target.value))} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" /></label>
            <label className="text-xs text-slate-300">效果模式<select value={effectiveEffectMode} disabled={editorReadOnly} onChange={event => setEffectMode(event.target.value as TechniqueEffectMode)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm">{(selectedTemplate?.allowedModes || ['state']).map(value => <option key={value} value={value}>{getTechniqueEffectModeLabel(value)}</option>)}</select></label>
            {effectKinds.length > 0 && <label className="text-xs text-slate-300">效果类型<select value={activeEffectKind} disabled={editorReadOnly} onChange={event => setEffectKind(event.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm">{effectKinds.map(value => <option key={value} value={value}>{getTechniqueEffectKindLabel(value)}</option>)}</select></label>}
            <label className="text-xs text-slate-300">最低修为（可空）<input type="number" min={1} max={12} value={minimumCultivationTier} disabled={editorReadOnly} onChange={event => setMinimumCultivationTier(event.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" /></label>
            <label className="text-xs text-slate-300">最低悟性（可空）<input type="number" min={1} max={12} value={minimumEnlightenmentTier} disabled={editorReadOnly} onChange={event => setMinimumEnlightenmentTier(event.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" /></label>
            <label className="text-xs text-slate-300">职业技能门槛类别（可空）
              <select value={requiredProfessionCategory} disabled={editorReadOnly} onChange={event => {
                setRequiredProfessionCategory(event.target.value);
                setMinimumProfessionTier('');
              }} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm">
                <option value="">无职业技能门槛</option>
                {ABILITY_CATEGORY_CATALOG.filter(row => row.id === 'cultivation_profession' || row.id === 'life_profession').map(row =>
                  <option key={row.id} value={row.id}>{row.label}</option>
                )}
              </select>
            </label>
            {requiredProfessionCategory && <label className="text-xs text-slate-300">最低职业技能等阶（可空，最高 {ABILITY_CATEGORY_CATALOG.find(row => row.id === requiredProfessionCategory)?.maxTier || 12}）
              <input type="number" min={1} max={ABILITY_CATEGORY_CATALOG.find(row => row.id === requiredProfessionCategory)?.maxTier || 12}
                value={minimumProfessionTier} disabled={editorReadOnly}
                onChange={event => setMinimumProfessionTier(event.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" />
            </label>}
            <label className="text-xs text-slate-300">最低资质（可空，1–5）<input type="number" min={1} max={5} value={minimumAptitudeTier} disabled={editorReadOnly} onChange={event => setMinimumAptitudeTier(event.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" /></label>
            {requiresCombatChannel && <label className="text-xs text-slate-300">攻击/功能通道
              <select value={category === 'spirit_technique' && subCategory === '精神攻击' ? 'mental' : damageMode} onChange={event => setDamageMode(event.target.value as typeof damageMode)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm">
                <option value="">请选择</option>
                {combatChannelOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>}
            {requiresCombatChannel && damageMode === 'hybrid' && <div className="col-span-full grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-300">物理比例<input type="number" min={0} max={1} step={0.05} value={physicalRatio} disabled={editorReadOnly} onChange={event => setPhysicalRatio(Number(event.target.value))} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" /></label>
              <label className="text-xs text-slate-300">能量比例<input type="number" min={0} max={1} step={0.05} value={energyRatio} disabled={editorReadOnly} onChange={event => setEnergyRatio(Number(event.target.value))} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" /></label>
            </div>}
            {requiresCombatChannel && damageMode === 'energy' && <div className="col-span-full flex flex-wrap gap-3 text-xs">{ELEMENTAL_AFFINITIES.map(element => <label key={element} className="flex items-center gap-1"><input type="checkbox" checked={elementalAffinity.includes(element)} onChange={event => setElementalAffinity(previous => event.target.checked ? [...previous, element] : previous.filter(value => value !== element))} />{element}</label>)}</div>}
            <label className="col-span-full text-xs text-slate-300">说明<textarea rows={3} value={description} disabled={editorReadOnly} onChange={event => setDescription(event.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm" /></label>
          </div>
          <div className="flex flex-wrap gap-4 rounded border border-slate-800 p-3 text-xs">
            <label className="flex items-center gap-2"><input type="checkbox" checked={femaleOnly} disabled={editorReadOnly} onChange={event => setFemaleOnly(event.target.checked)} />女性专属（不等于双修）</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={dualCultivation} disabled={editorReadOnly} onChange={event => setDualCultivation(event.target.checked)} />双修标识（自动限制女性 NPC）</label>
          </div>
          <div className="flex flex-wrap gap-2">
            {!selectionMode && <button type="button" disabled={busy || editorReadOnly} onClick={() => void completeSingleDefinitionWithAi('story')} className="rounded bg-indigo-800 px-3 py-2 text-sm disabled:opacity-40">AI 一键完善（剧情互动路径）</button>}
            {!selectionMode && isEroticTechniqueDefinitionSuggestionEligible({ category, subCategory, effectKind: activeEffectKind, femaleOnly: femaleOnly || dualCultivation || activeEffectKind === 'dualCultivation' || subCategory === '双修' }) && <button type="button" disabled={busy || editorReadOnly} onClick={() => void completeSingleDefinitionWithAi('erotic')} className="rounded bg-fuchsia-900 px-3 py-2 text-sm disabled:opacity-40">AI 一键完善（情爱模式）</button>}
            {selectionMode && selected && <button type="button" onClick={() => onSelectDefinition?.(selected)} className="rounded bg-emerald-700 px-3 py-2 text-sm">选择此定义</button>}
            <button type="button" disabled={busy || editorReadOnly || !name.trim() || !description.trim() || requiresCombatChannel && !damageMode || damageMode === 'hybrid' && Math.abs(physicalRatio + energyRatio - 1) > 0.000001} onClick={() => void saveDefinition()} className="rounded bg-indigo-700 px-3 py-2 text-sm disabled:opacity-40">{editing ? '保存为新版本' : '创建定义'}</button>
            {selected && !selectionMode && <>
              <button type="button" disabled={busy || selected.status !== 'active'} onClick={() => void duplicate()} className="rounded bg-slate-700 px-3 py-2 text-sm disabled:opacity-40">复制</button>
              <button type="button" disabled={busy || selected.status !== 'active'} onClick={() => void retire()} className="rounded bg-amber-800 px-3 py-2 text-sm disabled:opacity-40">退役</button>
              <button type="button" disabled={busy || references.length > 0} onClick={() => void remove()} className="rounded bg-red-800 px-3 py-2 text-sm disabled:opacity-40">删除未引用定义</button>
            </>}
          </div>
          {error && <p role="alert" className="rounded border border-red-900 bg-red-950/60 p-2 text-xs text-red-200">{error}</p>}
          {message && <p role="status" className="rounded border border-emerald-900 bg-emerald-950/60 p-2 text-xs text-emerald-200">{message}</p>}
        </section>
      </div>
    </div>
  </div>;
};

export default TechniqueLibraryPanel;
