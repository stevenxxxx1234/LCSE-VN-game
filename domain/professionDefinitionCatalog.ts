import { ABILITY_CATEGORY_CATALOG, type AbilityCategory } from './abilityCatalog';
import { assertWorldTextAllowed } from './worldContentPolicy';

/**
 * Profession definitions are catalog templates, not character employment
 * contracts. Existing types.Profession remains the authoritative live contract.
 */
export type ProfessionTrackV1 = 'life' | 'cultivation';
export type ProfessionGenderEligibilityV1 = 'any' | 'female-only' | 'male-only';
export type ProfessionTemplateClassV1 = 'standard' | 'female-exclusive' | 'female-erotic-reference';
export type ProfessionLifecycleV1 = 'template' | 'proposed' | 'active' | 'retired';
export type ProfessionSkillCategoryV1 = Extract<AbilityCategory, 'life_profession' | 'cultivation_profession'>;

export const LIFE_PROFESSION_GRADE_LABELS_V1 = Object.freeze([
  '初级', '中级', '高级', '专业级', '职业级',
] as const);

export const CULTIVATION_PROFESSION_GRADE_LABELS_V1 = Object.freeze([
  '一阶', '二阶', '三阶', '四阶', '五阶', '六阶',
  '七阶', '八阶', '九阶', '十阶', '十一阶', '十二阶',
] as const);

export const PROFESSION_DEFINITION_SCHEMA_VERSION_V1 = 1 as const;
export const PROFESSION_DEFINITION_CATALOG_VERSION_V1 = 1 as const;

export interface ProfessionCareerGradeV1 {
  tier: number;
  label: string;
}

export interface ProfessionSkillNodeV1 {
  nodeId: string;
  skillCategory: ProfessionSkillCategoryV1;
  skillSubCategory: string;
  /** Skill rank is independent from the career grade (life career has five grades). */
  minimumSkillTier: number;
  role: 'core' | 'supporting';
  prerequisiteNodeIds: string[];
  /** Optional binding to a separately governed canonical ability definition. */
  abilityDefinitionId?: string;
}

export interface ProfessionEntryRequirementsV1 {
  genderEligibility: ProfessionGenderEligibilityV1;
  minimumAptitudeTier?: number;
  minimumCultivationTier?: number;
  requiredSkillNodeIds: string[];
  requiredQualificationIds: string[];
  prerequisiteProfessionDefinitionIds: string[];
}

export interface ProfessionUniquenessPolicyV1 {
  scope: 'repeatable' | 'world-unique' | 'protagonist-only';
  uniqueKey?: string;
  uniqueAbilityDefinitionIds: string[];
}

export interface ProfessionPrivateServicePolicyV1 {
  enabled: true;
  targetCardinality: 'exactly-one-character';
  /** Crossing below this value schedules a resignation evaluation; it is not an auto-termination. */
  relationshipThresholdForResignationReview: number;
}

export type ProfessionSalaryPolicyV1 =
  | { kind: 'employer-defined' }
  | {
      kind: 'fixed-range';
      currencyId: string;
      minimumAnnualSalary: number;
      referenceAnnualSalary: number;
      maximumAnnualSalary: number;
    };

export interface ProfessionPromotionRuleV1 {
  fromTier: number;
  toTier: number;
  requiredSkillNodeIds: string[];
  requiredQualificationIds: string[];
  minimumServiceHours?: number;
}

export interface ProfessionTransitionRuleV1 {
  targetProfessionDefinitionId: string;
  requiredSkillNodeIds: string[];
  requiredQualificationIds: string[];
}

export interface ProfessionRetirementPolicyV1 {
  voluntaryAllowed: boolean;
  minimumAgeYears?: number;
  minimumServiceHours?: number;
  requiredQualificationIds: string[];
}

export type ProfessionDefinitionLockedFieldV1 =
  | 'careerTrack'
  | 'careerTierCap'
  | 'careerGrades'
  | 'femaleOnly'
  | 'templateClass'
  | 'entryRequirements'
  | 'qualificationIds'
  | 'uniquenessPolicy'
  | 'privateServicePolicy'
  | 'salaryPolicy'
  | 'promotionRules'
  | 'retirementPolicy';

export interface ProfessionDefinitionV1 {
  schemaVersion: 1;
  definitionVersion: number;
  id: string;
  displayName: string;
  description: string;
  lifecycle: ProfessionLifecycleV1;
  careerTrack: ProfessionTrackV1;
  careerTierCap: 5 | 12;
  careerGrades: ProfessionCareerGradeV1[];
  templateClass: ProfessionTemplateClassV1;
  femaleOnly: boolean;
  entryRequirements: ProfessionEntryRequirementsV1;
  skillTree: { nodes: ProfessionSkillNodeV1[] };
  qualificationIds: string[];
  toolIds: string[];
  facilityIds: string[];
  courseIds: string[];
  bookIds: string[];
  jobProfileIds: string[];
  salaryPolicy: ProfessionSalaryPolicyV1;
  promotionRules: ProfessionPromotionRuleV1[];
  careerTransitions: ProfessionTransitionRuleV1[];
  retirementPolicy: ProfessionRetirementPolicyV1;
  uniquenessPolicy: ProfessionUniquenessPolicyV1;
  privateServicePolicy?: ProfessionPrivateServicePolicyV1;
  tags: string[];
  lockedFields: ProfessionDefinitionLockedFieldV1[];
  provenance: {
    sourceKind: 'system-seed' | 'player-authored' | 'world-evolution' | 'ai-proposal';
    sourceId: string;
    createdUnderCatalogVersion: number;
  };
}

const TRACK_RULES: Record<ProfessionTrackV1, {
  category: ProfessionSkillCategoryV1;
  careerTierCap: 5 | 12;
  labels: readonly string[];
}> = {
  life: {
    category: 'life_profession',
    careerTierCap: 5,
    labels: LIFE_PROFESSION_GRADE_LABELS_V1,
  },
  cultivation: {
    category: 'cultivation_profession',
    careerTierCap: 12,
    labels: CULTIVATION_PROFESSION_GRADE_LABELS_V1,
  },
};

const ALLOWED_LOCKED_FIELDS = new Set<ProfessionDefinitionLockedFieldV1>([
  'careerTrack', 'careerTierCap', 'careerGrades', 'femaleOnly', 'templateClass',
  'entryRequirements', 'qualificationIds', 'uniquenessPolicy', 'privateServicePolicy',
  'salaryPolicy', 'promotionRules', 'retirementPolicy',
]);

const FEMALE_LABEL_PATTERN = /女性|女|female|woman|women/iu;
/** Domain-specific forbidden occupations not fully covered by general world lexemes. */
const PROFESSION_FORBIDDEN_DOMAIN_TERMS = /烹饪|厨师|厨艺|食谱|膳食|餐饮|食品|食材|食物制作|食物加工|食物供应|肉类加工|畜牧|养殖|饲养|驯兽|动物训练|动物繁育|狩猎|捕鱼|渔业|水产|肉食|cooking|culinary|chef|food[-_. ]?(processing|production|preparation)|animal[-_. ]?(breeding|training)|livestock|butcher(y)?|fishing|hunting|catering/iu;
const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;

function collectProfessionTextPolicyErrors(value: unknown, path: string, errors: string[]): void {
  if (typeof value === 'string') {
    try { assertWorldTextAllowed(value, path); }
    catch { errors.push('PROFESSION_DEFINITION:GLOBAL_CONTENT_POLICY'); }
    if (PROFESSION_FORBIDDEN_DOMAIN_TERMS.test(value)) errors.push('PROFESSION_DEFINITION:PROHIBITED_OCCUPATION_CONTENT');
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectProfessionTextPolicyErrors(item, path + '[' + index + ']', errors));
    return;
  }
  if (value && typeof value === 'object') {
    Object.entries(value as Record<string, unknown>).forEach(([key, item]) =>
      collectProfessionTextPolicyErrors(item, path + '.' + key, errors));
  }
}

/** Reuse the complete profession text policy for every AI-authored display string. */
export function validateProfessionDefinitionTextV1(value: string): string[] {
  const errors: string[] = [];
  if (typeof value !== 'string') return ['PROFESSION_DEFINITION:TEXT_NOT_STRING'];
  collectProfessionTextPolicyErrors(value, 'professionText', errors);
  return [...new Set(errors)];
}

function freezeRecursively<T>(value: T): T {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value as Record<string, unknown>)) freezeRecursively(child);
  return Object.freeze(value);
}

function gradeRecords(track: ProfessionTrackV1): ProfessionCareerGradeV1[] {
  return TRACK_RULES[track].labels.map((label, index) => ({ tier: index + 1, label }));
}

function createSeed(input: {
  id: string;
  displayName: string;
  description: string;
  track: ProfessionTrackV1;
  subCategory: string;
  tags?: string[];
  femaleOnly?: boolean;
  templateClass?: ProfessionTemplateClassV1;
  privateServicePolicy?: ProfessionPrivateServicePolicyV1;
}): ProfessionDefinitionV1 {
  const rules = TRACK_RULES[input.track];
  const femaleOnly = input.femaleOnly === true;
  return {
    schemaVersion: 1,
    definitionVersion: 1,
    id: input.id,
    displayName: input.displayName,
    description: input.description,
    lifecycle: 'template',
    careerTrack: input.track,
    careerTierCap: rules.careerTierCap,
    careerGrades: gradeRecords(input.track),
    templateClass: input.templateClass || (femaleOnly ? 'female-exclusive' : 'standard'),
    femaleOnly,
    entryRequirements: {
      genderEligibility: femaleOnly ? 'female-only' : 'any',
      requiredSkillNodeIds: [],
      requiredQualificationIds: [],
      prerequisiteProfessionDefinitionIds: [],
    },
    skillTree: {
      nodes: [{
        nodeId: input.id + '.skill.core',
        skillCategory: rules.category,
        skillSubCategory: input.subCategory,
        minimumSkillTier: 1,
        role: 'core',
        prerequisiteNodeIds: [],
      }],
    },
    qualificationIds: [],
    toolIds: [],
    facilityIds: [],
    courseIds: [],
    bookIds: [],
    jobProfileIds: [],
    salaryPolicy: { kind: 'employer-defined' },
    promotionRules: [],
    careerTransitions: [],
    retirementPolicy: { voluntaryAllowed: true, requiredQualificationIds: [] },
    uniquenessPolicy: { scope: 'repeatable', uniqueAbilityDefinitionIds: [] },
    ...(input.privateServicePolicy ? { privateServicePolicy: input.privateServicePolicy } : {}),
    tags: [...(input.tags || [])],
    lockedFields: [
      'careerTrack', 'careerTierCap', 'careerGrades', 'femaleOnly', 'templateClass',
      'entryRequirements', 'qualificationIds', 'uniquenessPolicy', 'salaryPolicy',
      ...(input.privateServicePolicy ? ['privateServicePolicy' as const] : []),
    ],
    provenance: {
      sourceKind: 'system-seed',
      sourceId: input.id,
      createdUnderCatalogVersion: PROFESSION_DEFINITION_CATALOG_VERSION_V1,
    },
  };
}

/**
 * Seed entries deliberately exclude prohibited animal, animal-derived, cooking,
 * food-processing, animal-training and supernatural occupations/materials.
 * These are editable catalog templates only, not instantiated contracts.
 */
const SEED_DEFINITIONS: ProfessionDefinitionV1[] = [
  createSeed({
    id: 'profession.life.legal-services',
    displayName: '法律服务专业人员',
    description: '从事法律咨询、合规分析、规则研究和争议处理。',
    track: 'life',
    subCategory: '法律服务',
    tags: ['生活职业', '法律', '专业服务'],
  }),
  createSeed({
    id: 'profession.life.financial-analyst',
    displayName: '金融分析师',
    description: '从事财务分析、风险评估、金融研究和投资分析。',
    track: 'life',
    subCategory: '金融投资',
    tags: ['生活职业', '金融', '分析'],
  }),
  createSeed({
    id: 'profession.life.educator',
    displayName: '教育研究人员',
    description: '从事教学设计、知识研究、课程管理和学习评估。',
    track: 'life',
    subCategory: '学术与教育',
    tags: ['生活职业', '教育', '研究'],
  }),
  createSeed({
    id: 'profession.life.information-engineer',
    displayName: '信息技术工程师',
    description: '从事信息系统设计、软件维护、数据管理和技术服务。',
    track: 'life',
    subCategory: '计算机与信息技术',
    tags: ['生活职业', '信息技术', '工程'],
  }),
  createSeed({
    id: 'profession.life.logistics-planner',
    displayName: '物流规划师',
    description: '从事物流计划、库存流转、运输协调和供应链分析。',
    track: 'life',
    subCategory: '物流与供应链',
    tags: ['生活职业', '物流', '规划'],
  }),
  createSeed({
    id: 'profession.life.facility-engineer',
    displayName: '设施维护工程师',
    description: '从事建筑设施检查、运行维护、修缮计划和工程质量管理。',
    track: 'life',
    subCategory: '建筑与维修',
    tags: ['生活职业', '设施', '工程'],
  }),
  createSeed({
    id: 'profession.life.female-personal-assistant',
    displayName: '女性生活助理',
    description: '提供明确职责范围内的私人事务协调与生活管理服务；专属服务对象仅在雇佣合同中指定。',
    track: 'life',
    subCategory: '经营与管理',
    femaleOnly: true,
    templateClass: 'female-exclusive',
    privateServicePolicy: {
      enabled: true,
      targetCardinality: 'exactly-one-character',
      relationshipThresholdForResignationReview: 0,
    },
    tags: ['生活职业', '女性专属职业', '私人服务模板'],
  }),
  createSeed({
    id: 'profession.life.female-erotic-reference',
    displayName: '女性情爱专属职业参考模板',
    description: '空白参考模板，仅用于后续人工编辑和受控审阅；不代表职业已启用，不授权自动切换交互模式。',
    track: 'life',
    subCategory: '社交与表演',
    femaleOnly: true,
    templateClass: 'female-erotic-reference',
    tags: ['女性专属职业', '参考模板'],
  }),
  createSeed({
    id: 'profession.cultivation.equipment-maker',
    displayName: '装备制作师',
    description: '从事装备结构设计、制造工艺、质量检验和设备维护。',
    track: 'cultivation',
    subCategory: '装备制造',
    tags: ['修行职业', '装备', '制造'],
  }),
  createSeed({
    id: 'profession.cultivation.energy-array-designer',
    displayName: '能量阵列设计师',
    description: '从事能量阵列结构设计、参数校验和系统维护。',
    track: 'cultivation',
    subCategory: '能量阵列设计',
    tags: ['修行职业', '能量工程', '设计'],
  }),
  createSeed({
    id: 'profession.cultivation.material-appraiser',
    displayName: '材料鉴定师',
    description: '从事材料属性检测、来源记录、品质分析和鉴定报告。',
    track: 'cultivation',
    subCategory: '材料鉴定',
    tags: ['修行职业', '材料', '鉴定'],
  }),
  createSeed({
    id: 'profession.cultivation.medical-researcher',
    displayName: '医学研究人员',
    description: '从事医学知识研究、诊疗方案评估和医疗技术验证。',
    track: 'cultivation',
    subCategory: '医学研究',
    tags: ['修行职业', '医学', '研究'],
  }),
  createSeed({
    id: 'profession.cultivation.plant-scientist',
    displayName: '植物科学研究员',
    description: '从事植物分类、结构研究、环境适应和栽培技术研究。',
    track: 'cultivation',
    subCategory: '植物科学',
    tags: ['修行职业', '植物科学', '研究'],
  }),
];

export const PROFESSION_DEFINITION_CATALOG_V1: readonly ProfessionDefinitionV1[] =
  freezeRecursively(SEED_DEFINITIONS);

export function getProfessionCareerGradesV1(track: ProfessionTrackV1): ProfessionCareerGradeV1[] {
  return gradeRecords(track);
}

export function getProfessionDefinitionByIdV1(id: string): ProfessionDefinitionV1 | null {
  const found = PROFESSION_DEFINITION_CATALOG_V1.find(row => row.id === id);
  return found ? structuredClone(found) : null;
}

export function isFemaleOnlyProfessionV1(definition: ProfessionDefinitionV1): boolean {
  return definition.femaleOnly === true
    && definition.entryRequirements.genderEligibility === 'female-only';
}

function addError(errors: string[], condition: boolean, code: string): void {
  if (condition) errors.push(code);
}

function validateIdList(values: readonly string[], code: string, errors: string[]): void {
  addError(errors, !Array.isArray(values), code + ':NOT_ARRAY');
  if (!Array.isArray(values)) return;
  addError(errors, values.some(value => typeof value !== 'string' || !ID_PATTERN.test(value)), code + ':INVALID_ID');
  addError(errors, new Set(values).size !== values.length, code + ':DUPLICATE_ID');
}

function validateTextList(values: readonly string[], code: string, errors: string[]): void {
  addError(errors, !Array.isArray(values), code + ':NOT_ARRAY');
  if (!Array.isArray(values)) return;
  addError(errors, values.some(value => typeof value !== 'string' || !value.trim()), code + ':INVALID_TEXT');
  addError(errors, new Set(values).size !== values.length, code + ':DUPLICATE');
}

function findSkillCategory(category: ProfessionSkillCategoryV1) {
  return ABILITY_CATEGORY_CATALOG.find(row => row.id === category);
}

function hasCycle(nodes: readonly ProfessionSkillNodeV1[]): boolean {
  const byId = new Map(nodes.map(node => [node.nodeId, node]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): boolean => {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    for (const dependency of byId.get(id)?.prerequisiteNodeIds || []) {
      if (visit(dependency)) return true;
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };
  return nodes.some(node => visit(node.nodeId));
}

export function validateProfessionDefinitionV1(definition: ProfessionDefinitionV1): string[] {
  const errors: string[] = [];
  if (!definition || typeof definition !== 'object') return ['PROFESSION_DEFINITION:INVALID'];
  addError(errors, definition.schemaVersion !== 1, 'PROFESSION_DEFINITION:SCHEMA_VERSION');
  addError(errors, !Number.isInteger(definition.definitionVersion) || definition.definitionVersion < 1, 'PROFESSION_DEFINITION:VERSION');
  addError(errors, !ID_PATTERN.test(definition.id || ''), 'PROFESSION_DEFINITION:ID');
  addError(errors, !['template', 'proposed', 'active', 'retired'].includes(definition.lifecycle), 'PROFESSION_DEFINITION:LIFECYCLE');
  // Guard every string leaf, including hidden metadata and skill subcategory references.
  collectProfessionTextPolicyErrors(definition, 'professionDefinition', errors);
  addError(errors, typeof definition.displayName !== 'string' || !definition.displayName.trim(), 'PROFESSION_DEFINITION:NAME');
  addError(errors, typeof definition.description !== 'string' || !definition.description.trim(), 'PROFESSION_DEFINITION:DESCRIPTION');

  const trackRules = TRACK_RULES[definition.careerTrack];
  addError(errors, !trackRules, 'PROFESSION_DEFINITION:TRACK');
  if (trackRules) {
    addError(errors, definition.careerTierCap !== trackRules.careerTierCap, 'PROFESSION_DEFINITION:CAREER_TIER_CAP');
    addError(errors, !Array.isArray(definition.careerGrades)
      || definition.careerGrades.length !== trackRules.labels.length
      || definition.careerGrades.some((grade, index) => grade.tier !== index + 1 || grade.label !== trackRules.labels[index]),
    'PROFESSION_DEFINITION:CAREER_GRADES');
  }

  addError(errors, !['standard', 'female-exclusive', 'female-erotic-reference'].includes(definition.templateClass), 'PROFESSION_DEFINITION:TEMPLATE_CLASS');
  addError(errors, typeof definition.femaleOnly !== 'boolean', 'PROFESSION_DEFINITION:FEMALE_ONLY');
  addError(errors, !['any', 'female-only', 'male-only'].includes(definition.entryRequirements?.genderEligibility), 'PROFESSION_DEFINITION:GENDER');
  const femaleLabel = FEMALE_LABEL_PATTERN.test((definition.displayName || '') + ' ' + (definition.description || ''));
  addError(errors, femaleLabel && (!definition.femaleOnly
    || definition.entryRequirements?.genderEligibility !== 'female-only'),
  'PROFESSION_DEFINITION:FEMALE_LABEL_REQUIRES_FEMALE_ONLY');
  addError(errors, definition.femaleOnly !== (definition.entryRequirements?.genderEligibility === 'female-only'), 'PROFESSION_DEFINITION:FEMALE_GATE_MISMATCH');
  addError(errors, definition.templateClass !== 'standard' && !definition.femaleOnly, 'PROFESSION_DEFINITION:FEMALE_TEMPLATE_REQUIRES_FEMALE_ONLY');
  if (definition.entryRequirements?.minimumAptitudeTier !== undefined) {
    addError(errors, !Number.isInteger(definition.entryRequirements.minimumAptitudeTier)
      || definition.entryRequirements.minimumAptitudeTier < 1 || definition.entryRequirements.minimumAptitudeTier > 5,
    'PROFESSION_DEFINITION:MINIMUM_APTITUDE');
  }
  if (definition.entryRequirements?.minimumCultivationTier !== undefined) {
    addError(errors, !Number.isInteger(definition.entryRequirements.minimumCultivationTier)
      || definition.entryRequirements.minimumCultivationTier < 1 || definition.entryRequirements.minimumCultivationTier > 12,
    'PROFESSION_DEFINITION:MINIMUM_CULTIVATION_TIER');
  }
  validateIdList(definition.entryRequirements?.requiredSkillNodeIds || [], 'PROFESSION_DEFINITION:ENTRY_SKILL_IDS', errors);
  validateIdList(definition.entryRequirements?.requiredQualificationIds || [], 'PROFESSION_DEFINITION:ENTRY_QUALIFICATION_IDS', errors);
  validateIdList(definition.entryRequirements?.prerequisiteProfessionDefinitionIds || [], 'PROFESSION_DEFINITION:ENTRY_PROFESSION_IDS', errors);

  const expectedSkillCategory = trackRules?.category;
  const nodes = definition.skillTree?.nodes;
  addError(errors, !Array.isArray(nodes) || nodes.length === 0, 'PROFESSION_DEFINITION:SKILL_TREE_EMPTY');
  if (Array.isArray(nodes)) {
    const nodeIds = nodes.map(node => node.nodeId);
    addError(errors, nodeIds.some(id => typeof id !== 'string' || !ID_PATTERN.test(id)), 'PROFESSION_DEFINITION:SKILL_NODE_ID');
    addError(errors, new Set(nodeIds).size !== nodeIds.length, 'PROFESSION_DEFINITION:SKILL_NODE_DUPLICATE');
    const nodeIdSet = new Set(nodeIds);
    for (const node of nodes) {
      addError(errors, node.skillCategory !== expectedSkillCategory, 'PROFESSION_DEFINITION:SKILL_CATEGORY_TRACK_MISMATCH');
      const category = findSkillCategory(node.skillCategory);
      addError(errors, !category || !category.subCategories.includes(node.skillSubCategory), 'PROFESSION_DEFINITION:SKILL_SUBCATEGORY');
      addError(errors, !Number.isInteger(node.minimumSkillTier) || node.minimumSkillTier < 1
        || node.minimumSkillTier > (category?.maxTier ?? 0), 'PROFESSION_DEFINITION:SKILL_TIER');
      addError(errors, !['core', 'supporting'].includes(node.role), 'PROFESSION_DEFINITION:SKILL_ROLE');
      validateIdList(node.prerequisiteNodeIds || [], 'PROFESSION_DEFINITION:SKILL_PREREQUISITES', errors);
      addError(errors, node.prerequisiteNodeIds.some(id => !nodeIdSet.has(id)), 'PROFESSION_DEFINITION:SKILL_PREREQUISITE_MISSING');
      addError(errors, node.prerequisiteNodeIds.includes(node.nodeId), 'PROFESSION_DEFINITION:SKILL_SELF_DEPENDENCY');
      if (node.abilityDefinitionId !== undefined) {
        addError(errors, !ID_PATTERN.test(node.abilityDefinitionId), 'PROFESSION_DEFINITION:SKILL_ABILITY_BINDING');
      }
    }
    addError(errors, hasCycle(nodes), 'PROFESSION_DEFINITION:SKILL_TREE_CYCLE');
  }

  validateIdList(definition.qualificationIds || [], 'PROFESSION_DEFINITION:QUALIFICATION_IDS', errors);
  validateIdList(definition.toolIds || [], 'PROFESSION_DEFINITION:TOOL_IDS', errors);
  validateIdList(definition.facilityIds || [], 'PROFESSION_DEFINITION:FACILITY_IDS', errors);
  validateIdList(definition.courseIds || [], 'PROFESSION_DEFINITION:COURSE_IDS', errors);
  validateIdList(definition.bookIds || [], 'PROFESSION_DEFINITION:BOOK_IDS', errors);
  validateIdList(definition.jobProfileIds || [], 'PROFESSION_DEFINITION:JOB_PROFILE_IDS', errors);

  addError(errors, (definition.entryRequirements?.requiredQualificationIds || [])
    .some(id => !(definition.qualificationIds || []).includes(id)),
  'PROFESSION_DEFINITION:ENTRY_QUALIFICATION_UNBOUND');
  addError(errors, (definition.entryRequirements?.requiredSkillNodeIds || [])
    .some(id => !(definition.skillTree?.nodes || []).some(node => node.nodeId === id)),
  'PROFESSION_DEFINITION:ENTRY_SKILL_UNBOUND');
  for (const rule of definition.promotionRules || []) {
    addError(errors, !Number.isInteger(rule.fromTier) || !Number.isInteger(rule.toTier)
      || rule.fromTier < 1 || rule.toTier !== rule.fromTier + 1
      || rule.toTier > (definition.careerTierCap || 0), 'PROFESSION_DEFINITION:PROMOTION_RANGE');
    validateIdList(rule.requiredSkillNodeIds || [], 'PROFESSION_DEFINITION:PROMOTION_SKILLS', errors);
    validateIdList(rule.requiredQualificationIds || [], 'PROFESSION_DEFINITION:PROMOTION_QUALIFICATIONS', errors);
    addError(errors, rule.requiredSkillNodeIds.some(id => !(definition.skillTree?.nodes || []).some(node => node.nodeId === id)),
      'PROFESSION_DEFINITION:PROMOTION_SKILL_UNBOUND');
    addError(errors, rule.requiredQualificationIds.some(id => !(definition.qualificationIds || []).includes(id)),
      'PROFESSION_DEFINITION:PROMOTION_QUALIFICATION_UNBOUND');
    if (rule.minimumServiceHours !== undefined) {
      addError(errors, !Number.isFinite(rule.minimumServiceHours) || rule.minimumServiceHours < 0,
        'PROFESSION_DEFINITION:PROMOTION_SERVICE_HOURS');
    }
  }
  const promotionPairs = (definition.promotionRules || []).map(rule => rule.fromTier);
  addError(errors, new Set(promotionPairs).size !== promotionPairs.length, 'PROFESSION_DEFINITION:PROMOTION_DUPLICATE');
  for (const transition of definition.careerTransitions || []) {
    addError(errors, !ID_PATTERN.test(transition.targetProfessionDefinitionId), 'PROFESSION_DEFINITION:TRANSITION_TARGET');
    validateIdList(transition.requiredSkillNodeIds || [], 'PROFESSION_DEFINITION:TRANSITION_SKILLS', errors);
    validateIdList(transition.requiredQualificationIds || [], 'PROFESSION_DEFINITION:TRANSITION_QUALIFICATIONS', errors);
    addError(errors, transition.requiredSkillNodeIds.some(id => !(definition.skillTree?.nodes || []).some(node => node.nodeId === id)),
      'PROFESSION_DEFINITION:TRANSITION_SKILL_UNBOUND');
    addError(errors, transition.requiredQualificationIds.some(id => !(definition.qualificationIds || []).includes(id)),
      'PROFESSION_DEFINITION:TRANSITION_QUALIFICATION_UNBOUND');
  }
  addError(errors, (definition.careerTransitions || []).filter(row => row.targetProfessionDefinitionId).length
    !== new Set((definition.careerTransitions || []).map(row => row.targetProfessionDefinitionId)).size,
  'PROFESSION_DEFINITION:TRANSITION_DUPLICATE');

  const salary = definition.salaryPolicy;
  if (salary?.kind === 'fixed-range') {
    addError(errors, !ID_PATTERN.test(salary.currencyId), 'PROFESSION_DEFINITION:SALARY_CURRENCY');
    addError(errors, !Number.isSafeInteger(salary.minimumAnnualSalary) || salary.minimumAnnualSalary < 0
      || !Number.isSafeInteger(salary.referenceAnnualSalary) || salary.referenceAnnualSalary < salary.minimumAnnualSalary
      || !Number.isSafeInteger(salary.maximumAnnualSalary) || salary.maximumAnnualSalary < salary.referenceAnnualSalary,
    'PROFESSION_DEFINITION:SALARY_RANGE');
  } else {
    addError(errors, salary?.kind !== 'employer-defined', 'PROFESSION_DEFINITION:SALARY_POLICY');
  }

  const retirement = definition.retirementPolicy;
  addError(errors, typeof retirement?.voluntaryAllowed !== 'boolean', 'PROFESSION_DEFINITION:RETIREMENT_POLICY');
  validateIdList(retirement?.requiredQualificationIds || [], 'PROFESSION_DEFINITION:RETIREMENT_QUALIFICATIONS', errors);
  addError(errors, (retirement?.requiredQualificationIds || []).some(id => !(definition.qualificationIds || []).includes(id)),
    'PROFESSION_DEFINITION:RETIREMENT_QUALIFICATION_UNBOUND');
  if (retirement?.minimumAgeYears !== undefined) {
    addError(errors, !Number.isFinite(retirement.minimumAgeYears) || retirement.minimumAgeYears < 0,
      'PROFESSION_DEFINITION:RETIREMENT_AGE');
  }
  if (retirement?.minimumServiceHours !== undefined) {
    addError(errors, !Number.isFinite(retirement.minimumServiceHours) || retirement.minimumServiceHours < 0,
      'PROFESSION_DEFINITION:RETIREMENT_SERVICE_HOURS');
  }

  const uniqueness = definition.uniquenessPolicy;
  addError(errors, !uniqueness || !['repeatable', 'world-unique', 'protagonist-only'].includes(uniqueness.scope),
    'PROFESSION_DEFINITION:UNIQUENESS_SCOPE');
  validateIdList(uniqueness?.uniqueAbilityDefinitionIds || [], 'PROFESSION_DEFINITION:UNIQUE_ABILITY_IDS', errors);
  if (uniqueness?.scope === 'repeatable') {
    addError(errors, !!uniqueness.uniqueKey || (uniqueness.uniqueAbilityDefinitionIds || []).length > 0,
      'PROFESSION_DEFINITION:REPEATABLE_UNIQUENESS_METADATA');
  } else {
    addError(errors, !ID_PATTERN.test(uniqueness.uniqueKey || '')
      || (uniqueness.uniqueAbilityDefinitionIds || []).length === 0,
    'PROFESSION_DEFINITION:UNIQUE_METADATA_REQUIRED');
    addError(errors, (uniqueness.uniqueAbilityDefinitionIds || []).some(id =>
      !(definition.skillTree?.nodes || []).some(node => node.abilityDefinitionId === id)),
    'PROFESSION_DEFINITION:UNIQUE_ABILITY_UNBOUND');
  }

  if (definition.privateServicePolicy) {
    addError(errors, definition.privateServicePolicy.enabled !== true
      || definition.privateServicePolicy.targetCardinality !== 'exactly-one-character'
      || !Number.isFinite(definition.privateServicePolicy.relationshipThresholdForResignationReview),
    'PROFESSION_DEFINITION:PRIVATE_SERVICE_POLICY');
  }

  validateTextList(definition.tags || [], 'PROFESSION_DEFINITION:TAGS', errors);
  addError(errors, !Array.isArray(definition.lockedFields)
    || definition.lockedFields.some(field => !ALLOWED_LOCKED_FIELDS.has(field))
    || new Set(definition.lockedFields).size !== definition.lockedFields.length,
  'PROFESSION_DEFINITION:LOCKED_FIELDS');
  addError(errors, !['system-seed', 'player-authored', 'world-evolution', 'ai-proposal'].includes(definition.provenance?.sourceKind),
    'PROFESSION_DEFINITION:PROVENANCE');
  addError(errors, !ID_PATTERN.test(definition.provenance?.sourceId || '')
    || definition.provenance?.createdUnderCatalogVersion !== PROFESSION_DEFINITION_CATALOG_VERSION_V1,
  'PROFESSION_DEFINITION:PROVENANCE_REFERENCE');
  return [...new Set(errors)];
}

export function validateProfessionDefinitionCatalogV1(
  definitions: readonly ProfessionDefinitionV1[],
): string[] {
  if (!Array.isArray(definitions)) return ['PROFESSION_CATALOG:NOT_ARRAY'];
  const errors: string[] = [];
  const ids = definitions.map(row => row.id);
  if (new Set(ids).size !== ids.length) errors.push('PROFESSION_CATALOG:DUPLICATE_DEFINITION_ID');
  const uniqueKeys = new Map<string, string>();
  const uniqueAbilities = new Map<string, string>();
  for (const definition of definitions) {
    for (const error of validateProfessionDefinitionV1(definition)) errors.push(definition.id + ':' + error);
    if (definition.uniquenessPolicy?.scope !== 'repeatable') {
      const key = definition.uniquenessPolicy?.uniqueKey;
      if (key) {
        const prior = uniqueKeys.get(key);
        if (prior) errors.push('PROFESSION_CATALOG:DUPLICATE_UNIQUE_KEY:' + prior + ':' + definition.id);
        else uniqueKeys.set(key, definition.id);
      }
      for (const abilityId of definition.uniquenessPolicy?.uniqueAbilityDefinitionIds || []) {
        const prior = uniqueAbilities.get(abilityId);
        if (prior) errors.push('PROFESSION_CATALOG:DUPLICATE_UNIQUE_ABILITY:' + prior + ':' + definition.id);
        else uniqueAbilities.set(abilityId, definition.id);
      }
    }
  }
  return [...new Set(errors)];
}

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stableSerialize).join(',') + ']';
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map(key => JSON.stringify(key) + ':' + stableSerialize(record[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

/** Deterministic catalog fingerprint; this is an integrity/replay identifier, not a cryptographic signature. */
export function fingerprintProfessionDefinitionCatalogV1(
  definitions: readonly ProfessionDefinitionV1[] = PROFESSION_DEFINITION_CATALOG_V1,
): string {
  const source = stableSerialize(definitions);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Validate a proposed definition update. AI may propose editable descriptive,
 * tags, skill-node, tool, facility, course and book data, but cannot change any
 * field that the current definition has locked. Neither AI nor manual edits may
 * silently replace the definition identity or skip a version.
 */
export function validateProfessionDefinitionProposalV1(input: {
  current: ProfessionDefinitionV1;
  candidate: ProfessionDefinitionV1;
  source: 'ai' | 'manual';
}): string[] {
  const errors: string[] = [];
  if (input.candidate.id !== input.current.id) errors.push('PROFESSION_PROPOSAL:IDENTITY_IMMUTABLE');
  if (input.candidate.definitionVersion !== input.current.definitionVersion + 1) {
    errors.push('PROFESSION_PROPOSAL:VERSION_MUST_INCREMENT_BY_ONE');
  }
  if (input.source === 'ai') {
    if (stableSerialize(input.candidate.lockedFields) !== stableSerialize(input.current.lockedFields)) {
      errors.push('PROFESSION_PROPOSAL:AI_CANNOT_CHANGE_LOCK_SET');
    }
    for (const field of input.current.lockedFields) {
      if (stableSerialize(input.candidate[field]) !== stableSerialize(input.current[field])) {
        errors.push('PROFESSION_PROPOSAL:AI_LOCKED_FIELD:' + field);
      }
    }
    if (input.candidate.lifecycle !== 'proposed' && input.candidate.lifecycle !== input.current.lifecycle) {
      errors.push('PROFESSION_PROPOSAL:AI_CANNOT_ACTIVATE');
    }
  }
  errors.push(...validateProfessionDefinitionV1(input.candidate));
  return [...new Set(errors)];
}
