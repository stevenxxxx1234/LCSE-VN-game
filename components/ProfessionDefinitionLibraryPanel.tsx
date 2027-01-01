import React, { useEffect, useMemo, useState } from 'react';
import ProfessionQualificationLibraryPanel from './ProfessionQualificationLibraryPanel';
import ProfessionResourceLibraryPanel from './ProfessionResourceLibraryPanel';
import ProfessionCourseLibraryPanel from './ProfessionCourseLibraryPanel';
import ProfessionJobProfileLibraryPanel from './ProfessionJobProfileLibraryPanel';
import type { ProfessionDefinitionV1, ProfessionTrackV1, ProfessionSkillNodeV1 } from '../domain/professionDefinitionCatalog';
import { ABILITY_CATEGORY_CATALOG } from '../domain/abilityCatalog';
import {
  filterProfessionDefinitionCatalogV1,
  resolveCurrentProfessionDefinitionCatalogV1,
  validateProfessionDefinitionLibraryStateV1,
} from '../domain/professionDefinitionLibrary';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { generateProfessionDefinitionSuggestionsV1 } from '../services/aiService';
import {
  buildProfessionDefinitionAiProposalsV1,
  type ProfessionDefinitionSuggestionSeedV1,
  type ProfessionDefinitionCompletionModeV1,
} from '../domain/professionDefinitionAiProposalRules';

interface ProfessionDefinitionLibraryPanelProps {
  onClose: () => void;
}

function duplicateForBulk(
  source: ProfessionDefinitionV1,
  newId: string,
  newDisplayName: string,
  femaleOnlyOverride?: boolean,
): ProfessionDefinitionV1 {
  const isReferenceTemplate = source.templateClass === 'female-erotic-reference';
  if (isReferenceTemplate) throw new Error('PROFESSION_REFERENCE_TEMPLATE_CANNOT_BE_CLONED');
  if (source.lifecycle !== 'template' && source.lifecycle !== 'proposed') throw new Error('PROFESSION_CLONE_SOURCE_MUST_BE_NONACTIVE_TEMPLATE');
  if (source.uniquenessPolicy.scope !== 'repeatable') throw new Error('PROFESSION_UNIQUENESS_TEMPLATE_REQUIRES_HUMAN_REVIEW');
  const femaleOnly = femaleOnlyOverride ?? source.femaleOnly;
  const templateClass = isReferenceTemplate ? 'female-erotic-reference' : femaleOnly ? 'female-exclusive' : 'standard';
  const nodeMap = new Map(source.skillTree.nodes.map((node, index) =>
    [node.nodeId, newId + '.skill.' + (index + 1)] as const));
  const remap = (ids: readonly string[]) => ids.map(id => nodeMap.get(id) || id);
  return {
    ...structuredClone(source),
    id: newId,
    displayName: newDisplayName.trim(),
    femaleOnly,
    templateClass,
    definitionVersion: 1,
    lifecycle: 'template',
    skillTree: {
      nodes: source.skillTree.nodes.map(node => ({
        ...structuredClone(node),
        nodeId: nodeMap.get(node.nodeId)!,
        prerequisiteNodeIds: remap(node.prerequisiteNodeIds),
        ...(source.uniquenessPolicy.scope !== 'repeatable' ? { abilityDefinitionId: undefined } : {}),
      })).map(node => {
        const copy = { ...node };
        if (copy.abilityDefinitionId === undefined) delete (copy as { abilityDefinitionId?: string }).abilityDefinitionId;
        return copy;
      }),
    },
    entryRequirements: {
      ...structuredClone(source.entryRequirements),
      genderEligibility: femaleOnly ? 'female-only' : 'any',
      requiredSkillNodeIds: remap(source.entryRequirements.requiredSkillNodeIds),
    },
    promotionRules: source.promotionRules.map(rule => ({
      ...structuredClone(rule), requiredSkillNodeIds: remap(rule.requiredSkillNodeIds),
    })),
    careerTransitions: source.careerTransitions.map(rule => ({
      ...structuredClone(rule), requiredSkillNodeIds: remap(rule.requiredSkillNodeIds),
    })),
    uniquenessPolicy: structuredClone(source.uniquenessPolicy),
    provenance: {
      sourceKind: 'player-authored',
      sourceId: source.id,
      createdUnderCatalogVersion: 1,
    },
  };
}

function parseIdList(value: string): string[] {
  return value.split(/[\n、,，;；]+/u).map(item => item.trim()).filter(Boolean);
}

function parseBatchLines(value: string): Array<{ id: string; name: string }> {
  return value.split(/\r?\n/u).map(line => line.trim()).filter(Boolean).map((line, index) => {
    const separator = line.indexOf('|');
    if (separator < 1 || separator === line.length - 1) {
      throw new Error('批量模板第 ' + (index + 1) + ' 行格式错误；请使用：职业ID|显示名称');
    }
    return { id: line.slice(0, separator).trim(), name: line.slice(separator + 1).trim() };
  });
}

const ProfessionDefinitionLibraryPanel: React.FC<ProfessionDefinitionLibraryPanelProps> = ({ onClose }) => {
  const library = useWorldStore(state => state.professionDefinitionLibrary);
  const bulkCreate = useWorldStore(state => state.createProfessionDefinitionsBulk);
  const updateDefinition = useWorldStore(state => state.updateProfessionDefinition);
  const retireDefinition = useWorldStore(state => state.retireProfessionDefinition);
  const activateDefinition = useWorldStore(state => state.activateProfessionDefinition);
  const protagonistId = useCharacterStore(state => state.protagonistId);
  const worldHours = useGameStore(state => state.gameTimeInHours || 0);

  const [search, setSearch] = useState('');
  const [trackFilter, setTrackFilter] = useState<'all' | ProfessionTrackV1>('all');
  const [femaleFilter, setFemaleFilter] = useState<'all' | 'female' | 'standard'>('all');
  const [showRetired, setShowRetired] = useState(false);
  const [selectedId, setSelectedId] = useState('profession.life.legal-services');
  const [templateId, setTemplateId] = useState('profession.life.legal-services');
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [batchText, setBatchText] = useState('');
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTags, setEditTags] = useState('');
  const [skillNodesDraft, setSkillNodesDraft] = useState<ProfessionSkillNodeV1[]>([]);
  const [newSkillSubCategory, setNewSkillSubCategory] = useState('');
  const [newSkillTier, setNewSkillTier] = useState(1);
  const [newSkillRole, setNewSkillRole] = useState<'core' | 'supporting'>('supporting');
  const [newSkillPrerequisites, setNewSkillPrerequisites] = useState<string[]>([]);
  const [qualificationIdsDraft, setQualificationIdsDraft] = useState('');
  const [entryQualificationIdsDraft, setEntryQualificationIdsDraft] = useState('');
  const [entrySkillNodeIdsDraft, setEntrySkillNodeIdsDraft] = useState<string[]>([]);
  const [prerequisiteProfessionIdsDraft, setPrerequisiteProfessionIdsDraft] = useState('');
  const [toolIdsDraft, setToolIdsDraft] = useState('');
  const [facilityIdsDraft, setFacilityIdsDraft] = useState('');
  const [courseIdsDraft, setCourseIdsDraft] = useState('');
  const [bookIdsDraft, setBookIdsDraft] = useState('');
  const [jobProfileIdsDraft, setJobProfileIdsDraft] = useState('');
  const [minimumAptitudeTierDraft, setMinimumAptitudeTierDraft] = useState('');
  const [minimumCultivationTierDraft, setMinimumCultivationTierDraft] = useState('');
  const [promotionRulesJson, setPromotionRulesJson] = useState('[]');
  const [careerTransitionsJson, setCareerTransitionsJson] = useState('[]');
  const [retirementPolicyJson, setRetirementPolicyJson] = useState('{}');
  const [salaryPolicyJson, setSalaryPolicyJson] = useState('{}');
  const [uniquenessPolicyJson, setUniquenessPolicyJson] = useState('{}');
  const [privateServicePolicyJson, setPrivateServicePolicyJson] = useState('');
  const [qualificationLibraryVisible, setQualificationLibraryVisible] = useState(false);
  const [resourceKind, setResourceKind] = useState<'book' | 'tool' | null>(null);
  const [courseLibraryVisible, setCourseLibraryVisible] = useState(false);
  const [jobProfileLibraryVisible, setJobProfileLibraryVisible] = useState(false);
  const [aiProposalCount, setAiProposalCount] = useState(6);
  const [newFemaleOnly, setNewFemaleOnly] = useState(false);
  const [aiProposalBrief, setAiProposalBrief] = useState('');
  const [aiProposalDrafts, setAiProposalDrafts] = useState<ProfessionDefinitionV1[]>([]);
  const [aiProposalSourceId, setAiProposalSourceId] = useState('');
  const [aiProposalSourceVersion, setAiProposalSourceVersion] = useState(0);
  const [aiProposalSourceSnapshots, setAiProposalSourceSnapshots] = useState<Array<{ id: string; version: number; lifecycle: ProfessionDefinitionV1['lifecycle'] }>>([]);
  const [multiTemplateIds, setMultiTemplateIds] = useState<string[]>([]);
  const aiConfig = useSettingsStore(state => state.aiConfig);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const validationErrors = useMemo(() => {
    try {
      return validateProfessionDefinitionLibraryStateV1(library);
    } catch {
      return ['职业定义库状态无法读取'];
    }
  }, [library]);
  const definitions = useMemo(() => {
    try {
      return resolveCurrentProfessionDefinitionCatalogV1(library, { includeRetired: true });
    } catch {
      return [];
    }
  }, [library]);
  const templateChoices = useMemo(() => definitions.filter(row => row.lifecycle === 'template' || row.lifecycle === 'proposed'), [definitions]);
  const selected = definitions.find(row => row.id === selectedId)
    || definitions.find(row => row.lifecycle !== 'retired')
    || null;
  const filtered = useMemo(() => {
    try {
      const base = filterProfessionDefinitionCatalogV1(library, {
        ...(trackFilter !== 'all' ? { careerTrack: trackFilter } : {}),
        ...(femaleFilter === 'female' ? { femaleOnly: true } : {}),
        ...(femaleFilter === 'standard' ? { femaleOnly: false } : {}),
        includeRetired: showRetired,
      });
      const needle = search.trim().toLocaleLowerCase();
      return base.filter(row => !needle || [
        row.id, row.displayName, row.description, ...row.tags,
      ].join(' ').toLocaleLowerCase().includes(needle));
    } catch {
      return [];
    }
  }, [library, trackFilter, femaleFilter, showRetired, search]);

  useEffect(() => {
    if (!selected) return;
    setEditName(selected.displayName);
    setEditDescription(selected.description);
    setEditTags(selected.tags.join('、'));
    setSkillNodesDraft(structuredClone(selected.skillTree.nodes));
    setNewSkillSubCategory(selected.skillTree.nodes[0]?.skillSubCategory || '');
    setNewSkillTier(1);
    setNewSkillRole('supporting');
    setNewSkillPrerequisites([]);
    setQualificationIdsDraft(selected.qualificationIds.join('、'));
    setEntryQualificationIdsDraft(selected.entryRequirements.requiredQualificationIds.join('、'));
    setEntrySkillNodeIdsDraft([...selected.entryRequirements.requiredSkillNodeIds]);
    setPrerequisiteProfessionIdsDraft(selected.entryRequirements.prerequisiteProfessionDefinitionIds.join('、'));
    setToolIdsDraft(selected.toolIds.join('、'));
    setFacilityIdsDraft(selected.facilityIds.join('、'));
    setCourseIdsDraft(selected.courseIds.join('、'));
    setBookIdsDraft(selected.bookIds.join('、'));
    setJobProfileIdsDraft(selected.jobProfileIds.join('、'));
    setMinimumAptitudeTierDraft(selected.entryRequirements.minimumAptitudeTier?.toString() || '');
    setMinimumCultivationTierDraft(selected.entryRequirements.minimumCultivationTier?.toString() || '');
    setPromotionRulesJson(JSON.stringify(selected.promotionRules, null, 2));
    setCareerTransitionsJson(JSON.stringify(selected.careerTransitions, null, 2));
    setRetirementPolicyJson(JSON.stringify(selected.retirementPolicy, null, 2));
    setSalaryPolicyJson(JSON.stringify(selected.salaryPolicy, null, 2));
    setUniquenessPolicyJson(JSON.stringify(selected.uniquenessPolicy, null, 2));
    setPrivateServicePolicyJson(selected.privateServicePolicy ? JSON.stringify(selected.privateServicePolicy, null, 2) : '');
  }, [selected?.id, selected?.definitionVersion, selected?.displayName, selected?.description, selected?.tags, selected?.skillTree]);

  useEffect(() => {
    if (!templateChoices.length) return;
    if (!templateChoices.some(row => row.id === templateId)) setTemplateId(templateChoices[0].id);
  }, [templateChoices, templateId]);

  const selectedTemplate = templateChoices.find(row => row.id === templateId) || null;
  const multiTemplateChoices = templateChoices.filter(row => row.templateClass !== 'female-erotic-reference' && row.uniquenessPolicy.scope === 'repeatable');
  const selectedMultiTemplates = multiTemplateChoices.filter(row => multiTemplateIds.includes(row.id));
  const multiEroticAllowed = selectedMultiTemplates.length > 0 && selectedMultiTemplates.every(row => row.femaleOnly && row.templateClass === 'female-exclusive');
  const aiProposalSourcesCurrent = aiProposalSourceSnapshots.length > 0 && aiProposalSourceSnapshots.every(source => {
    const current = definitions.find(row => row.id === source.id);
    return !!current && current.definitionVersion === source.version && current.lifecycle === source.lifecycle;
  });
  useEffect(() => {
    if (selectedTemplate) setNewFemaleOnly(selectedTemplate.templateClass === 'female-erotic-reference' ? true : selectedTemplate.femaleOnly);
  }, [selectedTemplate?.id, selectedTemplate?.definitionVersion]);
  const skillCategoryId = selected?.careerTrack === 'life' ? 'life_profession' : 'cultivation_profession';
  const skillCategory = ABILITY_CATEGORY_CATALOG.find(row => row.id === skillCategoryId);
  const allowedSkillSubCategories = skillCategory?.subCategories || [];
  const lifeGrades = selected?.careerTrack === 'life' ? selected.careerGrades : [];
  const cultivationGrades = selected?.careerTrack === 'cultivation' ? selected.careerGrades : [];

  const run = async (action: () => Promise<unknown>, successMessage: string) => {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await action();
      setMessage(successMessage);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const createOne = async () => {
    if (!selectedTemplate || !newId.trim() || !newName.trim()) {
      setError('请先选择模板并填写新职业 ID 与名称。');
      return;
    }
    await run(async () => {
      const candidate = duplicateForBulk(selectedTemplate, newId.trim(), newName.trim(), newFemaleOnly);
      const result = await bulkCreate({ definitions: [candidate], source: 'manual', createdAtWorldHours: worldHours });
      setSelectedId(newId.trim());
      setNewId('');
      setNewName('');
      setMessage('已从模板创建新版本化职业定义。');
      return result;
    }, '职业定义已创建。');
  };

  const createBatch = async () => {
    if (!selectedTemplate) {
      setError('请先选择批量复制的基础模板。');
      return;
    }
    await run(async () => {
      const rows = parseBatchLines(batchText);
      if (rows.length < 1 || rows.length > 100) throw new Error('批量创建数量必须在 1–100 条之间。');
      if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('批量职业 ID 存在重复。');
      const definitionsToCreate = rows.map(row => duplicateForBulk(selectedTemplate, row.id, row.name, newFemaleOnly));
      const result = await bulkCreate({
        definitions: definitionsToCreate,
        source: 'manual',
        createdAtWorldHours: worldHours,
      });
      setSelectedId(rows[0].id);
      setBatchText('');
      return result;
    }, '批量职业模板已创建；每条记录都已通过全局内容与唯一性校验。');
  };

  const generateAiProposalBatch = async (completionMode: ProfessionDefinitionCompletionModeV1 = 'story', countOverride?: number) => {
    if (busy) return;
    if (validationErrors.length > 0 || !selectedTemplate) { setError('职业定义库或来源模板未通过验证，暂不能生成 AI 提案。'); return; }
    const count = countOverride ?? Number(aiProposalCount);
    if (!Number.isInteger(count) || count < 1 || count > 20) { setError('AI 职业提案每批数量必须为 1–20。'); return; }
    if (selectedTemplate.templateClass === 'female-erotic-reference') { setError('女性情爱参考模板保留人工受控审阅；只能作为情爱模式职业提案的参考，不能作为生成源。'); return; }
    if (completionMode === 'erotic' && !newFemaleOnly) { setError('情爱模式完善仅适用于已勾选女性专属的职业模板。'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const proposalTemplate: ProfessionDefinitionV1 = {
        ...structuredClone(selectedTemplate), femaleOnly: newFemaleOnly,
        templateClass: newFemaleOnly ? 'female-exclusive' : 'standard',
        entryRequirements: { ...structuredClone(selectedTemplate.entryRequirements), genderEligibility: newFemaleOnly ? 'female-only' : 'any' },
      };
      const referenceDefinition = completionMode === 'erotic'
        ? definitions.find(row => row.templateClass === 'female-erotic-reference' && row.lifecycle !== 'retired') : undefined;
      if (completionMode === 'erotic' && !referenceDefinition) throw new Error('缺少可编辑的女性情爱专属职业参考范例；请先创建并审核参考模板。');
      const referenceExamples = referenceDefinition ? [{ displayName: referenceDefinition.displayName, description: referenceDefinition.description }] : undefined;
      const brief = aiProposalBrief.trim();
      const subCategories = [...new Set(proposalTemplate.skillTree.nodes.map(node => node.skillSubCategory))];
      const seeds: ProfessionDefinitionSuggestionSeedV1[] = Array.from({ length: count }, (_, index) => ({
        index, sourceDefinitionId: proposalTemplate.id, sourceDisplayName: proposalTemplate.displayName,
        sourceDescription: proposalTemplate.description, careerTrack: proposalTemplate.careerTrack,
        careerTierCap: proposalTemplate.careerTierCap, templateClass: proposalTemplate.templateClass,
        femaleOnly: proposalTemplate.femaleOnly, skillSubCategories: subCategories,
        hasPrivateServicePolicy: !!proposalTemplate.privateServicePolicy, completionMode,
        ...(referenceExamples ? { referenceExamples } : {}), ...(brief ? { generationBrief: brief } : {}),
      }));
      const suggestions = await generateProfessionDefinitionSuggestionsV1(seeds, aiConfig);
      const batchToken = Date.now().toString(36) + '.' + Math.floor(Math.random() * 0xffffff).toString(36);
      const proposalIds = suggestions.map((_, index) => 'profession.ai.' + proposalTemplate.careerTrack + '.' + batchToken + '.' + (index + 1));
      const proposals = buildProfessionDefinitionAiProposalsV1({
        templates: Array.from({ length: count }, () => proposalTemplate), suggestions, proposalIds,
        existingDefinitions: definitions, completionMode, ...(referenceExamples ? { referenceExamples } : {}),
      });
      setAiProposalDrafts(proposals); setAiProposalSourceId(selectedTemplate.id); setAiProposalSourceVersion(selectedTemplate.definitionVersion); setAiProposalSourceSnapshots([{ id: selectedTemplate.id, version: selectedTemplate.definitionVersion, lifecycle: selectedTemplate.lifecycle }]);
      const routeLabel = completionMode === 'erotic' ? '女性专属情爱文本路径' : newFemaleOnly ? '女性专属普通文本路径' : '普通职业文本路径';
      setMessage('AI 已按' + routeLabel + '生成 ' + proposals.length + ' 个文本提案预览。尚未写入职业库；职业规则、数值、技能树、资格和契约字段均沿用已验证模板。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason)); setAiProposalDrafts([]); setAiProposalSourceId(''); setAiProposalSourceVersion(0);
    } finally { setBusy(false); }
  };

  const generateAiMultiTemplateProposalBatch = async (completionMode: ProfessionDefinitionCompletionModeV1 = 'story') => {
    if (busy) return;
    if (validationErrors.length > 0 || selectedMultiTemplates.length < 2 || selectedMultiTemplates.length > 20) {
      setError('多模板生成必须选择 2–20 个不同且通过校验的职业模板。'); return;
    }
    if (completionMode === 'erotic' && !multiEroticAllowed) {
      setError('情爱模式多模板完善仅允许全部为女性专属职业的来源模板。'); return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      const referenceDefinition = completionMode === 'erotic'
        ? definitions.find(row => row.templateClass === 'female-erotic-reference' && row.lifecycle !== 'retired') : undefined;
      if (completionMode === 'erotic' && !referenceDefinition) throw new Error('缺少可编辑的女性情爱专属职业参考范例；请先创建并审核参考模板。');
      const referenceExamples = referenceDefinition ? [{ displayName: referenceDefinition.displayName, description: referenceDefinition.description }] : undefined;
      const brief = aiProposalBrief.trim();
      const seeds: ProfessionDefinitionSuggestionSeedV1[] = selectedMultiTemplates.map((template, index) => ({
        index, sourceDefinitionId: template.id, sourceDisplayName: template.displayName, sourceDescription: template.description,
        careerTrack: template.careerTrack, careerTierCap: template.careerTierCap, templateClass: template.templateClass,
        femaleOnly: template.femaleOnly, skillSubCategories: [...new Set(template.skillTree.nodes.map(node => node.skillSubCategory))],
        hasPrivateServicePolicy: !!template.privateServicePolicy, completionMode,
        ...(referenceExamples ? { referenceExamples } : {}), ...(brief ? { generationBrief: brief } : {}),
      }));
      const suggestions = await generateProfessionDefinitionSuggestionsV1(seeds, aiConfig);
      const batchToken = Date.now().toString(36) + '.' + Math.floor(Math.random() * 0xffffff).toString(36);
      const proposalIds = suggestions.map((_, index) => 'profession.ai.' + selectedMultiTemplates[index].careerTrack + '.' + batchToken + '.' + (index + 1));
      const proposals = buildProfessionDefinitionAiProposalsV1({ templates: selectedMultiTemplates, suggestions, proposalIds,
        existingDefinitions: definitions, completionMode, requireDistinctTemplates: true, ...(referenceExamples ? { referenceExamples } : {}) });
      const snapshots = selectedMultiTemplates.map(row => ({ id: row.id, version: row.definitionVersion, lifecycle: row.lifecycle }));
      setAiProposalDrafts(proposals); setAiProposalSourceSnapshots(snapshots);
      setAiProposalSourceId(snapshots[0].id); setAiProposalSourceVersion(snapshots[0].version);
      setMessage('AI 已按多模板路径为 ' + proposals.length + ' 个不同职业模板逐项生成文本提案预览。尚未写入职业库；每项的轨道、性别门槛、技能树、薪资晋升和其他约束均继承对应模板。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason)); setAiProposalDrafts([]); setAiProposalSourceSnapshots([]);
    } finally { setBusy(false); }
  };

  const importAiProposalBatch = async () => {
    if (busy || !aiProposalDrafts.length) return;
    const sourcesCurrent = aiProposalSourceSnapshots.length > 0 && aiProposalSourceSnapshots.every(source => {
      const live = definitions.find(row => row.id === source.id);
      return !!live && live.definitionVersion === source.version && live.lifecycle === source.lifecycle;
    });
    if (!sourcesCurrent) { setError('一个或多个来源职业模板已变化；为防止混用过期规则，请重新生成提案。'); return; }
    await run(async () => {
      const result = await bulkCreate({ definitions: aiProposalDrafts, source: 'ai', createdAtWorldHours: worldHours });
      setSelectedId(aiProposalDrafts[0].id); setAiProposalDrafts([]); setAiProposalSourceSnapshots([]); setAiProposalSourceId(''); setAiProposalSourceVersion(0);
      return result;
    }, 'AI 职业提案已导入为 proposed 候选；尚未激活职业、授予资格或创建雇佣合同。');
  };

  const addSkillNode = () => {
    if (!selected || !allowedSkillSubCategories.includes(newSkillSubCategory)) {
      setError('请先选择当前职业轨道允许的技能子类。');
      return;
    }
    const nodeId = selected.id + '.skill.v' + (selected.definitionVersion + 1) + '.' + (skillNodesDraft.length + 1);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u.test(nodeId)
      || skillNodesDraft.some(node => node.nodeId === nodeId)) {
      setError('技能节点 ID 无效或重复；请先保存/调整当前职业版本。');
      return;
    }
    setSkillNodesDraft(rows => [...rows, {
      nodeId,
      skillCategory: skillCategoryId as ProfessionSkillNodeV1['skillCategory'],
      skillSubCategory: newSkillSubCategory,
      minimumSkillTier: newSkillTier,
      role: newSkillRole,
      prerequisiteNodeIds: newSkillPrerequisites.filter(id => rows.some(row => row.nodeId === id)),
    }]);
    setNewSkillPrerequisites([]);
  };

  const removeSkillNode = (nodeId: string) => {
    setSkillNodesDraft(rows => rows
      .filter(row => row.nodeId !== nodeId)
      .map(row => ({ ...row, prerequisiteNodeIds: row.prerequisiteNodeIds.filter(id => id !== nodeId) })));
    setEntrySkillNodeIdsDraft(ids => ids.filter(id => id !== nodeId));
  };

  const updateSkillNode = (nodeId: string, patch: Partial<ProfessionSkillNodeV1>) => {
    setSkillNodesDraft(rows => rows.map(row => row.nodeId === nodeId ? { ...row, ...patch } : row));
  };

  const saveEdit = async () => {
    if (!selected) return;
    const tags = [...new Set(editTags.split(/[、,，]/u).map(value => value.trim()).filter(Boolean))];
    const qualificationIds = parseIdList(qualificationIdsDraft);
    const requiredQualificationIds = parseIdList(entryQualificationIdsDraft);
    const minimumAptitudeTier = minimumAptitudeTierDraft.trim() ? Number(minimumAptitudeTierDraft) : undefined;
    const minimumCultivationTier = minimumCultivationTierDraft.trim() ? Number(minimumCultivationTierDraft) : undefined;
    await run(async () => {
      const candidate: ProfessionDefinitionV1 = {
        ...structuredClone(selected),
        definitionVersion: selected.definitionVersion + 1,
        displayName: editName.trim(),
        description: editDescription.trim(),
        tags,
        skillTree: { nodes: structuredClone(skillNodesDraft) },
        qualificationIds,
        toolIds: parseIdList(toolIdsDraft),
        facilityIds: parseIdList(facilityIdsDraft),
        courseIds: parseIdList(courseIdsDraft),
        bookIds: parseIdList(bookIdsDraft),
        jobProfileIds: parseIdList(jobProfileIdsDraft),
        entryRequirements: {
          ...structuredClone(selected.entryRequirements),
          ...(minimumAptitudeTier === undefined ? { minimumAptitudeTier: undefined } : { minimumAptitudeTier }),
          ...(minimumCultivationTier === undefined ? { minimumCultivationTier: undefined } : { minimumCultivationTier }),
          requiredSkillNodeIds: [...entrySkillNodeIdsDraft],
          requiredQualificationIds,
          prerequisiteProfessionDefinitionIds: parseIdList(prerequisiteProfessionIdsDraft),
        },
        promotionRules: JSON.parse(promotionRulesJson),
        careerTransitions: JSON.parse(careerTransitionsJson),
        retirementPolicy: JSON.parse(retirementPolicyJson),
        salaryPolicy: JSON.parse(salaryPolicyJson),
        uniquenessPolicy: JSON.parse(uniquenessPolicyJson),
        ...(privateServicePolicyJson.trim()
          ? { privateServicePolicy: JSON.parse(privateServicePolicyJson) }
          : { privateServicePolicy: undefined }),
      };
      return updateDefinition({
        definitionId: selected.id,
        expectedVersion: selected.definitionVersion,
        candidate,
        source: 'manual',
        updatedAtWorldHours: worldHours,
      });
    }, '职业定义已保存为新的不可变版本。');
  };

  const activate = async () => {
    if (!selected || !['template', 'proposed'].includes(selected.lifecycle)) return;
    if (!protagonistId) { setError('当前没有可用于职业定义审批的主角身份。'); return; }
    if (!window.confirm('激活会追加一个新的不可变职业定义版本，不改写旧版本或既有合同。后续课程、资格、岗位与资源定义应绑定新的 active 版本。确认由主角批准激活？')) return;
    await run(() => activateDefinition({ definitionId: selected.id, expectedVersion: selected.definitionVersion,
      actorCharacterId: protagonistId, activatedAtWorldHours: worldHours }), '职业定义已由主角批准并激活为新的不可变版本。旧版本与既有引用保持不变。');
  };

  const retire = async () => {
    if (!selected || selected.lifecycle === 'retired') return;
    if (!window.confirm('退役后该职业模板将从默认列表隐藏，但历史版本与既有引用仍保留。确定继续？')) return;
    await run(() => retireDefinition({
      definitionId: selected.id,
      expectedVersion: selected.definitionVersion,
      retiredAtWorldHours: worldHours,
    }), '职业定义已退役；历史记录没有被物理删除。');
  };

  const activeCount = definitions.filter(row => row.lifecycle !== 'retired').length;
  const retiredCount = definitions.filter(row => row.lifecycle === 'retired').length;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3" onClick={onClose}>
      <div className="flex h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl border border-indigo-800 bg-gray-900 shadow-2xl" onClick={event => event.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-gray-700 px-5 py-3">
          <div>
            <h2 className="text-lg font-bold text-indigo-200">Profession Definition · 职业定义库</h2>
            <p className="text-[11px] text-gray-400">PRE-09 / 版本化全局模板 · 职业定义与实际雇佣合同分离</p>
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span>可用 {activeCount} · 已退役 {retiredCount}</span>
            <button type="button" onClick={() => setQualificationLibraryVisible(true)}
              className="rounded border border-emerald-800 px-2 py-1 text-[10px] text-emerald-200 hover:bg-emerald-950/50">资格定义库</button>
            <button type="button" onClick={() => setResourceKind('book')} className="rounded border border-sky-800 px-2 py-1 text-[10px]">书籍定义库</button>
            <button type="button" onClick={() => setResourceKind('tool')} className="rounded border border-sky-800 px-2 py-1 text-[10px]">工具定义库</button>
            <button type="button" onClick={() => setCourseLibraryVisible(true)}
              className="rounded border border-sky-800 px-2 py-1 text-[10px] text-sky-200 hover:bg-sky-950/50">课程定义库</button>
            <button type="button" onClick={() => setJobProfileLibraryVisible(true)}
              className="rounded border border-violet-800 px-2 py-1 text-[10px] text-violet-200 hover:bg-violet-950/50">岗位标准库</button>
            <button type="button" onClick={onClose} className="text-2xl leading-none hover:text-white">&times;</button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-4 xl:grid-cols-[minmax(300px,0.9fr)_minmax(540px,1.5fr)] xl:overflow-hidden">
          <section className="flex min-h-[420px] flex-col gap-3 rounded-lg border border-gray-700 bg-gray-950/40 p-3 xl:min-h-0">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setTrackFilter('all')} className={trackFilter === 'all' ? 'rounded bg-indigo-700 px-3 py-1 text-xs' : 'rounded bg-gray-800 px-3 py-1 text-xs'}>全部</button>
              <button type="button" onClick={() => setTrackFilter('life')} className={trackFilter === 'life' ? 'rounded bg-indigo-700 px-3 py-1 text-xs' : 'rounded bg-gray-800 px-3 py-1 text-xs'}>生活职业</button>
              <button type="button" onClick={() => setTrackFilter('cultivation')} className={trackFilter === 'cultivation' ? 'rounded bg-indigo-700 px-3 py-1 text-xs' : 'rounded bg-gray-800 px-3 py-1 text-xs'}>修行职业</button>
            </div>
            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="搜索名称、ID、说明或标签" className="rounded border border-gray-700 bg-gray-900 px-3 py-2 text-xs text-white" />
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <select value={femaleFilter} onChange={event => setFemaleFilter(event.target.value as typeof femaleFilter)} className="rounded border border-gray-700 bg-gray-900 px-2 py-1">
                <option value="all">所有性别规则</option><option value="female">仅女性</option><option value="standard">非女性专属</option>
              </select>
              <label className="flex items-center gap-1"><input type="checkbox" checked={showRetired} onChange={event => setShowRetired(event.target.checked)} />显示退役</label>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {filtered.map(definition => (
                <button type="button" key={definition.id} onClick={() => setSelectedId(definition.id)}
                  className={selected?.id === definition.id ? 'w-full rounded-lg border border-indigo-500 bg-indigo-950/70 p-3 text-left' : 'w-full rounded-lg border border-gray-800 bg-gray-900/80 p-3 text-left hover:border-gray-600'}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-gray-100">{definition.displayName}</span>
                    <span className="shrink-0 rounded bg-gray-800 px-2 py-0.5 text-[10px] text-gray-300">{definition.careerTrack === 'life' ? '生活' : '修行'}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[10px] text-gray-400">{definition.description}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {definition.femaleOnly && <span className="rounded bg-pink-950 px-2 py-0.5 text-[10px] text-pink-200">女性专属</span>}
                    <span className="rounded bg-gray-800 px-2 py-0.5 text-[10px] text-gray-300">{definition.lifecycle}</span>
                    <span className="rounded bg-gray-800 px-2 py-0.5 text-[10px] text-gray-300">{definition.careerTierCap} 级职业阶梯</span>
                  </div>
                </button>
              ))}
              {filtered.length === 0 && <p className="py-8 text-center text-xs text-gray-500">没有匹配的职业定义。</p>}
            </div>
          </section>

          <section className="min-h-[520px] space-y-4 overflow-y-auto rounded-lg border border-gray-700 bg-gray-950/40 p-3 xl:min-h-0">
            {validationErrors.length > 0 && <div className="rounded border border-red-800 bg-red-950/50 p-3 text-[10px] text-red-200">
              职业定义库校验失败：{validationErrors.join('；')}。当前修改操作已停用。
            </div>}
            <div className="rounded-lg border border-indigo-900/70 bg-indigo-950/20 p-3">
              <h3 className="text-sm font-semibold text-indigo-200">从职业模板新增</h3>
              <p className="mt-1 text-[10px] text-gray-400">复制会生成新的职业 ID、技能节点 ID 与独立历史；可为新职业单独勾选女性专属准入标记，不会修改来源模板、女性职业面板或职业类别；全球唯一声明不会随模板复制。</p>
              <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                <label className="text-[10px] text-gray-400">基础模板
                  <select value={templateId} onChange={event => {
                    setTemplateId(event.target.value); setAiProposalDrafts([]); setAiProposalSourceSnapshots([]); setAiProposalSourceId(''); setAiProposalSourceVersion(0);
                    setAiProposalDrafts([]);
                    setAiProposalSourceId('');
                    setAiProposalSourceVersion(0);
                  }} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white">
                    {templateChoices.map(row => <option key={row.id} value={row.id}>{row.displayName} · {row.id}</option>)}
                  </select>
                </label>
                <label className="text-[10px] text-gray-400">新职业 ID
                  <input value={newId} onChange={event => setNewId(event.target.value)} placeholder="profession.custom.example" className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                </label>
                <label className="text-[10px] text-gray-400 md:col-span-2">新职业名称
                  <input value={newName} onChange={event => setNewName(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                </label>
                <label className="md:col-span-2 flex items-center gap-2 text-[11px] text-gray-300">
                  <input type="checkbox" checked={newFemaleOnly} disabled={selectedTemplate?.templateClass === 'female-erotic-reference'}
                    onChange={event => { setNewFemaleOnly(event.target.checked); setAiProposalDrafts([]); setAiProposalSourceId(''); setAiProposalSourceVersion(0); setAiProposalSourceSnapshots([]); }} />
                  女性专属职业（仅女性可入门/从事；只设置本职业的准入标记，不改变职业面板或职业类别）
                </label>
              </div>
              <button type="button" disabled={busy} onClick={() => void createOne()} className="mt-3 rounded bg-indigo-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{busy ? '处理中…' : '创建单个模板'}</button>
              <div className="mt-3 border-t border-indigo-900/70 pt-3">
                <label className="text-[10px] text-gray-400">批量职业列表（每行：职业 ID | 显示名称，最多 100 条）
                  <textarea rows={3} value={batchText} onChange={event => setBatchText(event.target.value)} placeholder={'profession.custom.planner|供应链规划师\nprofession.custom.engineer|设施工程师'} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 font-mono text-xs text-white" />
                </label>
                <button type="button" disabled={busy || validationErrors.length > 0 || !batchText.trim()} onClick={() => void createBatch()} className="mt-2 rounded border border-indigo-700 px-3 py-2 text-xs text-indigo-200 disabled:opacity-40">原子批量创建模板</button>
              </div>
            </div>

            <div className="rounded-lg border border-cyan-900/70 bg-cyan-950/20 p-3">
              <h3 className="text-sm font-semibold text-cyan-200">AI 职业定义提案生成</h3>
              <p className="mt-1 text-[10px] text-gray-400">
                AI 只提出职业显示名称和说明。职业轨道、职业阶梯、技能树、准入资格、性别门槛、薪资晋升、唯一性与私人服务约束全部从所选模板复制并由本地规则校验；生成后先预览，只有明确导入才会保存为 proposed 候选。
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                <label className="text-[10px] text-gray-400">每批候选数量（1–20）
                  <input type="number" min={1} max={20} value={aiProposalCount}
                    onChange={event => setAiProposalCount(Number(event.target.value))}
                    className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                </label>
                <label className="text-[10px] text-gray-400">当前来源模板
                  <div className="mt-1 rounded border border-gray-800 bg-gray-900 px-2 py-2 text-xs text-gray-300">
                    {selectedTemplate ? selectedTemplate.displayName + ' · ' + (selectedTemplate.careerTrack === 'life' ? '生活职业' : '修行职业') + (newFemaleOnly ? ' · 女性专属' : '') : '未选择'}
                  </div>
                </label>
                <label className="text-[10px] text-gray-400 md:col-span-2">可选生成方向（最多 400 字；仍受全局内容禁令）
                  <textarea rows={2} value={aiProposalBrief} onChange={event => setAiProposalBrief(event.target.value)}
                    placeholder="例如：生成行政管理、信息系统维护、公共设施工程等人类职业方向。"
                    className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                </label>
              </div>
              {selectedTemplate?.templateClass === 'female-erotic-reference' && <p className="mt-2 text-[10px] text-amber-300">该女性参考模板仅供人工受控编辑，不开放 AI 自动生成或模式切换。</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={busy || validationErrors.length > 0 || !selectedTemplate || selectedTemplate.templateClass === 'female-erotic-reference' || selectedTemplate.uniquenessPolicy.scope !== 'repeatable'}
                  onClick={() => void generateAiProposalBatch('story', 1)} className="rounded bg-cyan-800 px-3 py-2 text-xs font-semibold text-cyan-50 disabled:opacity-40">
                  AI 一键完善单个职业（{newFemaleOnly ? '女性专属普通路径' : '普通职业路径'}，仅预览）
                </button>
                {newFemaleOnly && <button type="button" disabled={busy || validationErrors.length > 0 || !selectedTemplate || selectedTemplate.templateClass === 'female-erotic-reference' || selectedTemplate.uniquenessPolicy.scope !== 'repeatable'}
                  onClick={() => void generateAiProposalBatch('erotic', 1)} className="rounded bg-fuchsia-900 px-3 py-2 text-xs font-semibold text-fuchsia-50 disabled:opacity-40">
                  AI 一键完善单个职业（情爱模式，仅预览）
                </button>}
                <button type="button" disabled={busy || validationErrors.length > 0 || !selectedTemplate || selectedTemplate.templateClass === 'female-erotic-reference' || selectedTemplate.uniquenessPolicy.scope !== 'repeatable'}
                  onClick={() => void generateAiProposalBatch('story')} className="rounded border border-cyan-700 px-3 py-2 text-xs text-cyan-200 disabled:opacity-40">
                  AI 批量同步完善（{newFemaleOnly ? '女性专属普通路径' : '普通职业路径'}，{aiProposalCount} 项）
                </button>
                {newFemaleOnly && <button type="button" disabled={busy || validationErrors.length > 0 || !selectedTemplate || selectedTemplate.templateClass === 'female-erotic-reference' || selectedTemplate.uniquenessPolicy.scope !== 'repeatable'}
                  onClick={() => void generateAiProposalBatch('erotic')} className="rounded border border-fuchsia-700 px-3 py-2 text-xs text-fuchsia-200 disabled:opacity-40">
                  AI 批量同步完善（情爱模式，{aiProposalCount} 项）
                </button>}
              </div>
              <div className="mt-3 border-t border-indigo-900/70 pt-3 space-y-2">
                <div className="text-[10px] text-gray-400">多模板同步生成源（选择 2–20 个不同的可安全克隆模板；每个模板各生成 1 项，逐项继承原职业轨道、性别门槛和技能树）</div>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded border border-gray-800 bg-gray-950/50 p-2">
                  {multiTemplateChoices.map(row => <label key={row.id} className="flex items-center gap-2 text-[10px] text-gray-300">
                    <input type="checkbox" checked={multiTemplateIds.includes(row.id)} disabled={busy || (!multiTemplateIds.includes(row.id) && multiTemplateIds.length >= 20)} onChange={event => {
                      setMultiTemplateIds(current => event.target.checked ? [...new Set([...current, row.id])] : current.filter(id => id !== row.id));
                      setAiProposalDrafts([]); setAiProposalSourceSnapshots([]);
                    }} />
                    <span>{row.displayName} · {row.careerTrack === 'life' ? '生活职业' : '修行职业'} · {row.femaleOnly ? '女性专属' : '不限性别'} · {row.id}</span>
                  </label>)}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy || validationErrors.length > 0 || selectedMultiTemplates.length < 2 || selectedMultiTemplates.length > 20}
                    onClick={() => void generateAiMultiTemplateProposalBatch('story')} className="rounded border border-cyan-700 px-3 py-2 text-xs text-cyan-200 disabled:opacity-40">AI 多模板同步完善（剧情互动，仅预览，{selectedMultiTemplates.length} 项）</button>
                  {multiEroticAllowed && <button type="button" disabled={busy || validationErrors.length > 0}
                    onClick={() => void generateAiMultiTemplateProposalBatch('erotic')} className="rounded border border-fuchsia-700 px-3 py-2 text-xs text-fuchsia-200 disabled:opacity-40">AI 多模板同步完善（女性专属情爱路径，仅预览）</button>}
                </div>
              </div>
              {aiProposalDrafts.length > 0 && <div className="mt-3 space-y-2 border-t border-cyan-900/70 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-cyan-200">待审阅提案 · {aiProposalDrafts.length} 项 · 来源模板 {aiProposalSourceSnapshots.length} 项：{aiProposalSourceSnapshots.map(row => row.id + ' v' + row.version).join('、')}</span>
                  <button type="button" disabled={busy} onClick={() => {
                    setAiProposalDrafts([]);
                    setAiProposalSourceId('');
                    setAiProposalSourceVersion(0);
                    setAiProposalSourceSnapshots([]);
                  }} className="rounded border border-gray-700 px-2 py-1 text-[10px] text-gray-300">丢弃预览</button>
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {aiProposalDrafts.map(proposal => <article key={proposal.id} className="rounded border border-gray-800 bg-gray-950/60 p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-xs text-gray-100">{proposal.displayName}</strong>
                      <span className="rounded bg-amber-950 px-2 py-0.5 text-[9px] text-amber-200">proposed · 未激活</span>
                      {proposal.femaleOnly && <span className="rounded bg-pink-950 px-2 py-0.5 text-[9px] text-pink-200">女性专属门槛继承</span>}
                      <span className="text-[9px] text-gray-500">{proposal.careerTrack === 'life' ? '生活职业 5 阶' : '修行职业 12 阶'} · {proposal.skillTree.nodes.length} 个沿用并重映射的技能节点</span>
                    </div>
                    <p className="mt-1 text-[10px] leading-relaxed text-gray-300">{proposal.description}</p>
                    {proposal.privateServicePolicy && <p className="mt-1 text-[9px] text-amber-300">精确单一服务对象约束与关系阈值原样继承；尚未绑定具体对象。</p>}
                    <p className="mt-1 break-all text-[9px] text-gray-600">{proposal.id}</p>
                  </article>)}
                </div>
                <button type="button" disabled={busy || validationErrors.length > 0
                  || !aiProposalSourcesCurrent}
                  onClick={() => void importAiProposalBatch()}
                  className="rounded bg-emerald-800 px-3 py-2 text-xs font-semibold text-emerald-100 disabled:opacity-40">
                  明确导入全部提案（保留为 proposed）
                </button>
              </div>}
            </div>

            {selected && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">职业定义编辑</h3>
                    <p className="text-[10px] text-gray-500">{selected.id} · v{selected.definitionVersion} · {selected.provenance.sourceKind}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {['template', 'proposed'].includes(selected.lifecycle) && <button type="button" disabled={busy || validationErrors.length > 0 || !protagonistId}
                      onClick={() => void activate()} className="rounded border border-emerald-700 px-3 py-1.5 text-[10px] text-emerald-200 disabled:opacity-40">主角审批激活</button>}
                    <button type="button" disabled={busy || validationErrors.length > 0 || selected.lifecycle === 'retired'} onClick={() => void retire()} className="rounded border border-amber-800 px-3 py-1.5 text-[10px] text-amber-200 disabled:opacity-40">退役（保留历史）</button>
                    <button type="button" disabled={busy || (selected.lifecycle !== 'template' && selected.lifecycle !== 'proposed')} onClick={() => { setTemplateId(selected.id); setNewId(''); setNewName(''); setAiProposalDrafts([]); setAiProposalSourceSnapshots([]); setAiProposalSourceId(''); setAiProposalSourceVersion(0); }} className="rounded border border-gray-600 px-3 py-1.5 text-[10px] text-gray-200">以此为模板</button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <label className="text-[10px] text-gray-400">显示名称
                    <input value={editName} onChange={event => setEditName(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                  </label>
                  <label className="text-[10px] text-gray-400">分类与职业阶梯（只读）
                    <div className="mt-1 rounded border border-gray-800 bg-gray-900 px-2 py-2 text-xs text-gray-300">
                      {selected.careerTrack === 'life' ? '生活职业 · 5 阶' : '修行职业 · 12 阶'} · {selected.femaleOnly ? '女性专属准入' : '非女性专属'}
                    </div>
                  </label>
                  <label className="text-[10px] text-gray-400 md:col-span-2">职业说明
                    <textarea rows={3} value={editDescription} onChange={event => setEditDescription(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                  </label>
                  <label className="text-[10px] text-gray-400 md:col-span-2">分类标签（使用 、 分隔）
                    <input value={editTags} onChange={event => setEditTags(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded border border-gray-800 p-3">
                    <div className="text-[11px] font-semibold text-gray-200">职业阶梯</div>
                    <p className="mt-1 text-[10px] text-gray-400">{(selected.careerTrack === 'life' ? lifeGrades : cultivationGrades).map(row => row.tier + '. ' + row.label).join('　')}</p>
                    <p className="mt-2 text-[10px] text-amber-300">职业阶梯与角色当前技能等级是两种不同数据，不会在此界面相互覆盖。</p>
                  </div>
                  <div className="rounded border border-gray-800 p-3 md:col-span-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-semibold text-gray-200">职业技能树编辑</div>
                      <span className="text-[10px] text-gray-500">{skillCategoryId} · {skillNodesDraft.length} 节点</span>
                    </div>
                    <p className="mt-1 text-[10px] text-gray-400">技能节点关联既有 Ability 技能分类；职业阶梯不覆盖角色技能等级。节点、依赖与子类会由领域校验器检查，不能越过全局禁令。</p>
                    <div className="mt-2 space-y-2">
                      {skillNodesDraft.map(node => (
                        <div key={node.nodeId} className="grid grid-cols-1 gap-2 rounded border border-gray-800 bg-gray-900/70 p-2 md:grid-cols-[1.4fr_1fr_0.7fr_0.7fr_auto]">
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold text-gray-200">{node.skillSubCategory}</div>
                            <div className="break-all text-[9px] text-gray-500">{node.nodeId}</div>
                          </div>
                          <select value={node.skillSubCategory} onChange={event => updateSkillNode(node.nodeId,{skillSubCategory:event.target.value})}
                            className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-[10px] text-white">
                            {allowedSkillSubCategories.map(value => <option key={value} value={value}>{value}</option>)}
                          </select>
                          <select value={node.minimumSkillTier} onChange={event => updateSkillNode(node.nodeId,{minimumSkillTier:Number(event.target.value)})}
                            className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-[10px] text-white">
                            {Array.from({length:skillCategory?.maxTier || 1},(_,index)=>index+1).map(value=><option key={value} value={value}>技能 {value} 级</option>)}
                          </select>
                          <select value={node.role} onChange={event => updateSkillNode(node.nodeId,{role:event.target.value as 'core'|'supporting'})}
                            className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-[10px] text-white">
                            <option value="core">核心</option><option value="supporting">辅助</option>
                          </select>
                          <button type="button" disabled={busy || validationErrors.length > 0} onClick={()=>removeSkillNode(node.nodeId)}
                            className="rounded border border-red-900 px-2 py-1 text-[10px] text-red-300 disabled:opacity-40">移除</button>
                          <label className="text-[9px] text-gray-500 md:col-span-5">前置节点
                            <select multiple value={node.prerequisiteNodeIds} onChange={event=>updateSkillNode(node.nodeId,{prerequisiteNodeIds:Array.from(event.target.selectedOptions).map(option=>option.value)})}
                              className="mt-1 min-h-12 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1 text-[10px] text-white">
                              {skillNodesDraft.filter(other=>other.nodeId!==node.nodeId).map(other=><option key={other.nodeId} value={other.nodeId}>{other.skillSubCategory} · {other.nodeId}</option>)}
                            </select>
                          </label>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-2 border-t border-gray-800 pt-3 md:grid-cols-[1.4fr_0.8fr_0.8fr_1.4fr_auto]">
                      <label className="text-[9px] text-gray-500">新增技能子类
                        <select value={newSkillSubCategory} onChange={event=>setNewSkillSubCategory(event.target.value)}
                          className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-[10px] text-white">
                          {allowedSkillSubCategories.map(value=><option key={value} value={value}>{value}</option>)}
                        </select>
                      </label>
                      <label className="text-[9px] text-gray-500">最低技能等级
                        <select value={newSkillTier} onChange={event=>setNewSkillTier(Number(event.target.value))}
                          className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-[10px] text-white">
                          {Array.from({length:skillCategory?.maxTier || 1},(_,index)=>index+1).map(value=><option key={value} value={value}>{value}</option>)}
                        </select>
                      </label>
                      <label className="text-[9px] text-gray-500">节点类型
                        <select value={newSkillRole} onChange={event=>setNewSkillRole(event.target.value as 'core'|'supporting')}
                          className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-[10px] text-white">
                          <option value="core">核心</option><option value="supporting">辅助</option>
                        </select>
                      </label>
                      <label className="text-[9px] text-gray-500">前置节点
                        <select multiple value={newSkillPrerequisites} onChange={event=>setNewSkillPrerequisites(Array.from(event.target.selectedOptions).map(option=>option.value))}
                          className="mt-1 min-h-10 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1 text-[10px] text-white">
                          {skillNodesDraft.map(node=><option key={node.nodeId} value={node.nodeId}>{node.skillSubCategory} · {node.nodeId}</option>)}
                        </select>
                      </label>
                      <button type="button" disabled={busy || validationErrors.length > 0 || !newSkillSubCategory}
                        onClick={addSkillNode} className="self-end rounded border border-indigo-700 px-3 py-2 text-[10px] text-indigo-200 disabled:opacity-40">新增节点</button>
                    </div>
                  </div>
                  <div className="rounded border border-gray-800 p-3">
                    <div className="text-[11px] font-semibold text-gray-200">准入与资格关联</div>
                    <p className="mt-1 text-[10px] text-gray-400">性别规则：{selected.entryRequirements.genderEligibility}（由受保护字段决定）</p>
                    <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                      <label className="text-[9px] text-gray-500">最低资质阶位（1–5）
                        <input type="number" min="1" max="5" value={minimumAptitudeTierDraft} onChange={event=>setMinimumAptitudeTierDraft(event.target.value)}
                          className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-[10px] text-white" />
                      </label>
                      <label className="text-[9px] text-gray-500">最低修为阶位（1–12）
                        <input type="number" min="1" max="12" value={minimumCultivationTierDraft} onChange={event=>setMinimumCultivationTierDraft(event.target.value)}
                          className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-[10px] text-white" />
                      </label>
                    </div>
                    <label className="mt-2 block text-[9px] text-gray-500">职业定义关联的资格 ID（每行或用顿号分隔）
                      <textarea rows={2} value={qualificationIdsDraft} onChange={event=>setQualificationIdsDraft(event.target.value)}
                        className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 text-[10px] text-white" />
                    </label>
                    <label className="mt-2 block text-[9px] text-gray-500">准入所需资格 ID（必须包含在上方资格列表）
                      <textarea rows={2} value={entryQualificationIdsDraft} onChange={event=>setEntryQualificationIdsDraft(event.target.value)}
                        className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 text-[10px] text-white" />
                    </label>
                    <label className="mt-2 block text-[9px] text-gray-500">准入所需技能节点
                      <select multiple value={entrySkillNodeIdsDraft} onChange={event=>setEntrySkillNodeIdsDraft(Array.from(event.target.selectedOptions).map(option=>option.value))}
                        className="mt-1 min-h-12 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1 text-[10px] text-white">
                        {skillNodesDraft.map(node=><option key={node.nodeId} value={node.nodeId}>{node.skillSubCategory} · {node.nodeId}</option>)}
                      </select>
                    </label>
                    <label className="mt-2 block text-[9px] text-gray-500">前置职业定义 ID
                      <textarea rows={2} value={prerequisiteProfessionIdsDraft} onChange={event=>setPrerequisiteProfessionIdsDraft(event.target.value)}
                        className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 text-[10px] text-white" />
                    </label>
                  </div>
                  <div className="rounded border border-gray-800 p-3">
                    <div className="text-[11px] font-semibold text-gray-200">关联资源与职业规则</div>
                    <div className="mt-2 grid grid-cols-1 gap-2">
                      <label className="text-[9px] text-gray-500">工具定义 ID
                        <textarea rows={2} value={toolIdsDraft} onChange={event=>setToolIdsDraft(event.target.value)} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 text-[10px] text-white" />
                      </label>
                      <label className="text-[9px] text-gray-500">设施定义 ID
                        <textarea rows={2} value={facilityIdsDraft} onChange={event=>setFacilityIdsDraft(event.target.value)} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 text-[10px] text-white" />
                      </label>
                      <label className="text-[9px] text-gray-500">课程定义 ID
                        <textarea rows={2} value={courseIdsDraft} onChange={event=>setCourseIdsDraft(event.target.value)} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 text-[10px] text-white" />
                      </label>
                      <label className="text-[9px] text-gray-500">书籍/教材定义 ID
                        <textarea rows={2} value={bookIdsDraft} onChange={event=>setBookIdsDraft(event.target.value)} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 text-[10px] text-white" />
                      </label>
                      <label className="text-[9px] text-gray-500">岗位档案 ID
                        <textarea rows={2} value={jobProfileIdsDraft} onChange={event=>setJobProfileIdsDraft(event.target.value)} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 text-[10px] text-white" />
                      </label>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 border-t border-gray-800 pt-3">
                      <label className="text-[9px] text-gray-500">职业晋升规则 JSON
                        <textarea rows={5} value={promotionRulesJson} onChange={event=>setPromotionRulesJson(event.target.value)}
                          spellCheck={false} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 font-mono text-[10px] text-white" />
                      </label>
                      <label className="text-[9px] text-gray-500">转职/职业演化路径 JSON
                        <textarea rows={4} value={careerTransitionsJson} onChange={event=>setCareerTransitionsJson(event.target.value)}
                          spellCheck={false} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 font-mono text-[10px] text-white" />
                      </label>
                      <label className="text-[9px] text-gray-500">薪酬策略 JSON（雇主定义或固定年度薪资范围）
                        <textarea rows={4} value={salaryPolicyJson} onChange={event=>setSalaryPolicyJson(event.target.value)}
                          spellCheck={false} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 font-mono text-[10px] text-white" />
                      </label>
                      <label className="text-[9px] text-gray-500">退役策略 JSON
                        <textarea rows={4} value={retirementPolicyJson} onChange={event=>setRetirementPolicyJson(event.target.value)}
                          spellCheck={false} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 font-mono text-[10px] text-white" />
                      </label>
                      <label className="text-[9px] text-gray-500">职业唯一性策略 JSON（唯一职业/唯一能力由后续世界预留门控制）
                        <textarea rows={4} value={uniquenessPolicyJson} onChange={event=>setUniquenessPolicyJson(event.target.value)}
                          spellCheck={false} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 font-mono text-[10px] text-white" />
                      </label>
                      {selected.privateServicePolicy && <label className="text-[9px] text-gray-500">专属服务约束 JSON（仅定义模板规则，不绑定具体服务对象）
                        <textarea rows={3} value={privateServicePolicyJson} onChange={event=>setPrivateServicePolicyJson(event.target.value)}
                          spellCheck={false} className="mt-1 w-full rounded border border-gray-800 bg-gray-950 px-2 py-1.5 font-mono text-[10px] text-white" />
                      </label>}
                    </div>
                    <p className="mt-1 text-[10px] text-gray-400">薪资政策：{selected.salaryPolicy.kind} · 唯一策略：{selected.uniquenessPolicy.scope}</p>
                    {selected.privateServicePolicy && <p className="mt-1 text-[10px] text-amber-200">专属服务：目标数 = 1 · 关系低于 {selected.privateServicePolicy.relationshipThresholdForResignationReview} 时触发离职评估（非自动解除合同）</p>}
                  </div>
                </div>
                <div className="rounded border border-amber-900/60 bg-amber-950/20 p-3">
                  <p className="text-[10px] text-amber-200">当前状态：{selected.lifecycle}。模板编辑不会激活职业、颁发资格、生成岗位或创建雇佣合同；实际生效仍须后续证据门与组织授权流程。</p>
                  <p className="mt-1 text-[10px] text-gray-500">AI 生成/完善提案入口尚未接入。本面板不会伪装成 AI 已执行；未来 AI 提案仍须通过当前定义的锁字段校验。</p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button type="button" disabled={busy || validationErrors.length > 0 || selected.lifecycle === 'retired' || !editName.trim() || !editDescription.trim()}
                    onClick={() => void saveEdit()} className="rounded bg-emerald-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">保存新版本</button>
                </div>
              </div>
            )}
          </section>
        </div>

        {(error || message) && <div className="border-t border-gray-700 px-5 py-2">
          {error && <p className="text-xs text-red-300">{error}</p>}
          {message && <p className="text-xs text-emerald-300">{message}</p>}
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-700 px-5 py-2 text-[10px] text-gray-500">
          <span>职业定义版本库 · Append-only · 手工写入仅经 WorldStore 权威命令</span>
          <span>职业技能等级、职业阶梯、组织职位等级互相独立</span>
        </div>
      </div>
      {qualificationLibraryVisible && <ProfessionQualificationLibraryPanel onClose={() => setQualificationLibraryVisible(false)} />}
      {resourceKind && <ProfessionResourceLibraryPanel kind={resourceKind} onClose={() => setResourceKind(null)} />}
      {courseLibraryVisible && <ProfessionCourseLibraryPanel onClose={() => setCourseLibraryVisible(false)} />}
      {jobProfileLibraryVisible && <ProfessionJobProfileLibraryPanel onClose={() => setJobProfileLibraryVisible(false)} />}
    </div>
  );
};

export default ProfessionDefinitionLibraryPanel;
