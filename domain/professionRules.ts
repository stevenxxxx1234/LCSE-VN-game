import './v214ModelExtensions';
import './v215ModelExtensions';
import './v427ModelExtensions';
import { SkillType, type Character, type Profession, type Skill } from '../types';
import type { FactionJobOpening } from './v215ModelExtensions';
import type { FactionOrganizationType } from './v213ModelExtensions';
import { ABILITY_CATEGORY_CATALOG } from './abilityCatalog';
import { assertWorldTextAllowed } from './worldContentPolicy';

export interface ProfessionSkillProjection extends Skill {
  category?: string;
  subCategory?: string;
}

/**
 * A modern contract is bound to one exact learned ability ID. Only pre-v20.15
 * legacy contracts may use the historical display-name fallback.
 */
export function isProfessionLinkedToSkill(profession: Profession, skill: ProfessionSkillProjection): boolean {
  if (!profession || !skill) return false;
  const category = skill.category || (skill.type === SkillType.LIFE ? 'life_profession' : undefined);
  if (profession.linkedSkillId) {
    if (profession.linkedSkillId !== skill.id || !category) return false;
    const expectedType = category === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION;
    return skill.type === expectedType
      && (!profession.linkedSkillCategory || profession.linkedSkillCategory === category)
      && (!profession.linkedSkillSubCategory || profession.linkedSkillSubCategory === skill.subCategory);
  }
  // Only historical life-profession contracts may use the old name fallback.
  return skill.type === SkillType.LIFE && category === 'life_profession'
    && (profession.name === skill.name || profession.id === skill.id);
}


export function validateProfessionRoleSkill(input: {
  skill: ProfessionSkillProjection | undefined;
  minimumTier: number;
  requiredCategory?: string;
  requiredSubCategory?: string;
  characterCultivationTier: number;
}): { ok: boolean; reason?: string } {
  const { skill, minimumTier, requiredCategory, requiredSubCategory, characterCultivationTier } = input;
  if (!Number.isInteger(minimumTier) || minimumTier < 1 || minimumTier > 12) return { ok: false, reason: '岗位技能等阶要求无效。' };
  if (!skill || !Number.isInteger(skill.tier) || skill.tier < minimumTier || !Object.values(SkillType).includes(skill.type)) {
    return { ok: false, reason: '角色缺少达到岗位要求等阶的对应技能。' };
  }
  const categoryDefinition = ABILITY_CATEGORY_CATALOG.find(row => row.id === skill.category);
  if (!categoryDefinition || skill.tier > categoryDefinition.maxTier
    || skill.type !== (skill.category === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION)) {
    return { ok: false, reason: '技能类别、技能类型或技能等阶上限不一致。' };
  }
  if (requiredCategory && skill.category !== requiredCategory) return { ok: false, reason: '角色技能类别与岗位要求不匹配。' };
  if (requiredSubCategory && skill.subCategory !== requiredSubCategory) return { ok: false, reason: '角色技能专业方向与岗位要求不匹配。' };
  if (categoryDefinition.requiresCultivation && (!Number.isInteger(characterCultivationTier) || characterCultivationTier < Math.max(minimumTier, skill.tier))) {
    return { ok: false, reason: '该岗位能力需要修行支撑，角色修为不能低于能力等阶。' };
  }
  return { ok: true };
}


export function validateFactionJobOpening(opening: FactionJobOpening): string[] {
  if (!opening || typeof opening !== 'object' || Array.isArray(opening)) return ['招聘岗位数据结构无效。'];
  const errors: string[] = [];
  if (typeof opening.title !== 'string' || !opening.title.trim() || typeof opening.description !== 'string' || !opening.description.trim()) return ['岗位名称与说明不能为空。'];
  const category = ABILITY_CATEGORY_CATALOG.find(row => row.id === opening.requiredSkillCategory);
  if (!category || !category.subCategories.includes(opening.requiredSkillSubCategory)) errors.push('岗位要求的技能类别或专业方向无效。');
  if (!Number.isInteger(opening.minimumSkillTier) || opening.minimumSkillTier < 1 || opening.minimumSkillTier > (category?.maxTier ?? 12)) errors.push('岗位最低技能等阶超出类别上限。');
  if (!Number.isInteger(opening.positionTier) || opening.positionTier < opening.minimumSkillTier || opening.positionTier > (category?.maxTier ?? 12)) errors.push('岗位等阶必须不低于技能门槛且不高于该技能类别上限。');
  const positionRoleKinds = ['leader', 'owner', 'controller', 'manager', 'supervisor', 'executive', 'custom'];
  if ((opening.organizationPositionRoleKind === undefined) !== (opening.organizationPositionTier === undefined)) {
    errors.push('C 层运营职位类别与五阶等级必须同时配置。');
  }
  if (opening.organizationPositionRoleKind !== undefined
    && !positionRoleKinds.includes(opening.organizationPositionRoleKind)) {
    errors.push('C 层运营职位类别无效。');
  }
  if (opening.organizationPositionTier !== undefined
    && (!Number.isInteger(opening.organizationPositionTier)
      || opening.organizationPositionTier < 1 || opening.organizationPositionTier > 5)) {
    errors.push('C 层运营职位等级必须为 1 至 5 阶。');
  }
  if (!Number.isSafeInteger(opening.annualSalary) || opening.annualSalary < 0) errors.push('岗位年薪必须为非负安全整数。');
  if (!Number.isSafeInteger(opening.openingsRemaining) || opening.openingsRemaining < 0) errors.push('岗位剩余名额必须为非负安全整数。');
  if (typeof opening.active !== 'boolean') errors.push('岗位启用状态无效。');
  if (opening.source !== undefined && !['generated_profile', 'manual'].includes(opening.source)) errors.push('岗位来源标记无效。');
  if (opening.profileHash !== undefined && (typeof opening.profileHash !== 'string' || !/^[a-f0-9]{8}$/.test(opening.profileHash))) errors.push('岗位背景版本标记无效。');
  if (opening.department !== undefined && (typeof opening.department !== 'string' || !opening.department.trim() || opening.department.length > 80)) errors.push('岗位部门名称无效。');
  if (opening.businessDomain !== undefined && (typeof opening.businessDomain !== 'string' || !opening.businessDomain.trim() || opening.businessDomain.length > 100)) errors.push('岗位业务领域无效。');
  if (typeof opening.id !== 'string' || !opening.id.trim()) errors.push('岗位 ID 不能为空。');
  const hasJobProfileId = opening.professionJobProfileId !== undefined;
  const hasJobProfileVersion = opening.professionJobProfileVersion !== undefined;
  if (hasJobProfileId !== hasJobProfileVersion) {
    errors.push('岗位职业标准引用必须同时提供定义 ID 与精确版本。');
  } else if (hasJobProfileId && (
    typeof opening.professionJobProfileId !== 'string'
    || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u.test(opening.professionJobProfileId)
    || !Number.isSafeInteger(opening.professionJobProfileVersion)
    || (opening.professionJobProfileVersion as number) < 1
  )) {
    errors.push('岗位职业标准引用 ID 或精确版本无效。');
  }
  try { assertWorldTextAllowed(opening.title, '招聘岗位名称'); assertWorldTextAllowed(opening.description, '招聘岗位说明'); }
  catch (error) { errors.push(error instanceof Error ? error.message : '岗位文本违反世界设定。'); }
  return errors;
}

export function createDefaultFactionJobOpenings(input: {
  idPrefix: string; organizationType: FactionOrganizationType; factionName: string; factionDescription?: string; factionTier: number;
}): FactionJobOpening[] {
  const tier = Math.max(1, Math.min(12, Number.isInteger(input.factionTier) ? input.factionTier : 1));
  const lore = `${input.factionName} ${input.factionDescription || ''}`;
  type Spec = { key: string; title: string; category: FactionJobOpening['requiredSkillCategory']; sub: string; purpose: string };
  const specs: Spec[] = [];
  const profileText = `${input.organizationType}|${input.factionName}|${input.factionDescription || ''}`;
  let profileHashNumber = 2166136261;
  for (let i = 0; i < profileText.length; i += 1) { profileHashNumber ^= profileText.charCodeAt(i); profileHashNumber = Math.imul(profileHashNumber, 16777619); }
  const profileHash = (profileHashNumber >>> 0).toString(16).padStart(8, '0');
  const add = (key: string, title: string, category: FactionJobOpening['requiredSkillCategory'], sub: string, purpose: string) => specs.push({ key, title, category, sub, purpose });
  const life = (sub: string) => 'life_profession' as const;
  const cultivation = (sub: string) => 'cultivation_profession' as const;
  switch (input.organizationType) {
    case 'sect':
      add('doctrine', '传功教习', 'combat', '防御', '负责弟子基础训练、课程秩序与修行考核');
      if (/丹|药|医/u.test(lore)) add('alchemy', '丹药与药理师', cultivation('药剂研发'), '药剂研发', '负责宗门丹药、药材与修炼资源配给');
      else if (/器|铸|机械|机甲/u.test(lore)) add('craft', '法器与装备匠师', cultivation('装备制造'), '装备制造', '负责本门器物、装备维护与制造');
      else if (/阵|符|结界/u.test(lore)) add('array', '阵法与符箓师', cultivation('能量阵列设计'), '能量阵列设计', '负责护山阵法、符箓与设施维护');
      else add('herbal', '灵植与资源管理', cultivation('植物科学'), '植物科学', '负责灵植、药材和修炼资源管理');
      add('admin', '宗门事务执事', life('经营与管理'), '经营与管理', '负责宗门事务、成员档案、资源与日常调度');
      break;
    case 'company':
      if (/软件|网络|信息|计算机|人工智能|科技/u.test(lore)) add('engineering', '软件与信息技术工程师', life('计算机与信息技术'), '计算机与信息技术', '负责产品研发、系统维护与技术交付');
      else if (/金融|投资|证券|银行|财务/u.test(lore)) add('finance', '财务与投资分析师', life('金融投资'), '金融投资', '负责资金规划、财务分析与投资风控');
      else if (/制造|工厂|机械|装备|汽车|航空/u.test(lore)) add('manufacturing', '制造工艺工程师', life('制造与工艺'), '制造与工艺', '负责产品制造、工艺改进与质量管理');
      else if (/医疗|医药|药品|医院/u.test(lore)) add('medical', '医疗与研发专员', life('医疗与护理'), '医疗与护理', '负责医疗服务、药品质量或临床支持');
      else if (/贸易|商贸|物流|供应链|零售/u.test(lore)) add('trade', '商务与供应链专员', life('商业与贸易'), '商业与贸易', '负责采购、客户、销售与供应链协作');
      else add('operations', '业务运营专员', life('经营与管理'), '经营与管理', '负责公司核心业务流程与部门协同');
      add('sales', '市场与客户经理', life('商业与贸易'), '商业与贸易', '负责客户拓展、市场关系与业务合作');
      add('finance', '财务行政专员', life('金融投资'), '金融投资', '负责预算、财务记录与内部行政');
      break;
    case 'university': case 'high_school':
      add('teaching', '学科教师 / 讲师', life('学术与教育'), '学术与教育', '负责课程教学、学生指导与学业评估');
      add('research', '研究与实验助理', life('学术与教育'), '学术与教育', '负责学术研究、实验记录与研究项目');
      add('admin', '教务与学生事务专员', life('经营与管理'), '经营与管理', '负责教务、招生、档案和校园运行');
      break;
    case 'research_institute':
      if (/丹|药|医药|生物/u.test(lore)) add('research', '药物研发研究员', cultivation('药剂研发'), '药剂研发', '负责药物配方、实验验证和研发质量');
      else if (/材料|矿|金属|晶体/u.test(lore)) add('research', '材料鉴定研究员', cultivation('材料鉴定'), '材料鉴定', '负责材料分析、鉴定与工艺测试');
      else if (/机甲|装备|机械/u.test(lore)) add('research', '装备研发工程师', cultivation('装备制造'), '装备制造', '负责装备研发、制造验证与维护');
      else add('research', '专业研究员', cultivation('医学研究'), '医学研究', '负责专业研究、实验设计与成果验证');
      add('project', '科研项目管理专员', life('经营与管理'), '经营与管理', '负责科研项目预算、排期与协作');
      break;
    case 'government':
      add('public', '公共事务专员', life('经营与管理'), '经营与管理', '负责行政事务、公共资源与政策执行');
      add('legal', '法律与合规顾问', life('法律服务'), '法律服务', '负责法规审查、合规与公共法律服务');
      add('finance', '公共财政分析员', life('金融投资'), '金融投资', '负责预算、财政数据与审计');
      break;
    case 'association':
      if (/武者|格斗|武术/u.test(lore)) add('coach', '格斗教练', 'combat', '徒手', '负责会员训练、赛事与技术考核');
      else if (/精神|念力/u.test(lore)) add('coach', '精神训练教习', 'spirit_technique', '精神修炼', '负责精神训练、测评与安全指导');
      else if (/丹|药剂/u.test(lore)) add('expert', '药剂专业顾问', cultivation('药剂研发'), '药剂研发', '负责行业技术标准、研发与会员咨询');
      else if (/舰队|航运/u.test(lore)) add('expert', '舰队运营专家', cultivation('舰队指挥'), '舰队指挥', '负责舰队调度、航行安全与指挥培训');
      else if (/机甲/u.test(lore)) add('expert', '机甲设计师', cultivation('机甲设计'), '机甲设计', '负责机甲设计、测试与维护标准');
      else if (/飞舰|飞船|宇宙舰/u.test(lore)) add('expert', '飞舰设计师', cultivation('宇宙飞舰设计'), '宇宙飞舰设计', '负责飞舰设计、测试与维护标准');
      else add('expert', '行业专业顾问', life('商业与贸易'), '商业与贸易', '负责行业标准、会员服务与专业咨询');
      add('membership', '会员与活动专员', life('社交与表演'), '社交与表演', '负责会员关系、活动组织与公共沟通');
      break;
    default:
      add('operations', '组织运营专员', life('经营与管理'), '经营与管理', '负责组织日常运行与成员协作');
      add('specialist', '专业服务专员', life('商业与贸易'), '商业与贸易', '依据组织业务提供专业服务');
      break;
  }
  const openings = specs.map((spec, index): FactionJobOpening => {
    const definition = ABILITY_CATEGORY_CATALOG.find(row => row.id === spec.category)!;
    const minimumSkillTier = Math.min(definition.maxTier, Math.max(1, tier - (index === 0 ? 1 : 2)));
    const positionTier = minimumSkillTier;
    return {
      id: `${input.idPrefix}:job:${spec.key}`, title: spec.title,
      description: `${input.factionName}｜${spec.purpose}。岗位职责根据组织背景设定：${(input.factionDescription || '组织日常业务').slice(0, 140)}`,
      requiredSkillCategory: spec.category, requiredSkillSubCategory: spec.sub,
      minimumSkillTier, positionTier, annualSalary: Math.min(Number.MAX_SAFE_INTEGER, tier * 12_000 + index * 2_000),
      openingsRemaining: index === 0 ? 2 : 1, active: true, source: 'generated_profile', profileHash,
      department: spec.category === 'life_profession' ? '行政与业务部门' : spec.category === 'combat' ? '训练与安保部门' : '专业技术部门',
      businessDomain: spec.purpose,
    };
  });
  return openings.filter(opening => validateFactionJobOpening(opening).length === 0);
}



/**
 * Conservative one-month gross payroll commitment for a single employer.
 * Each active contract is rounded upward independently because individual
 * payroll settlement carries its own fractional remainder.
 */
export function calculateOneMonthPayrollCommitment(
  characters: readonly Pick<Character, 'professions'>[], factionId: string, additionalAnnualSalary = 0,
): number {
  if (typeof factionId !== 'string' || !factionId.trim()) throw new Error('工资承诺计算缺少雇主组织 ID。');
  if (!Number.isSafeInteger(additionalAnnualSalary) || additionalAnnualSalary < 0) throw new Error('新增年薪必须为非负安全整数。');
  let total = Math.ceil(additionalAnnualSalary / 12);
  for (const character of characters) {
    for (const contract of character.professions || []) {
      if (contract.employerFactionId !== factionId || contract.contractStatus === 'terminated') continue;
      if (!Number.isSafeInteger(contract.annualSalary) || contract.annualSalary < 0) {
        throw new Error(`雇主 ${factionId} 存在无效的在职合同薪资，已拒绝继续招聘。`);
      }
      total += Math.ceil(contract.annualSalary / 12);
      if (!Number.isSafeInteger(total)) throw new Error('组织月度工资承诺超出安全整数范围。');
    }
  }
  if (!Number.isSafeInteger(total) || total < 0) throw new Error('组织月度工资承诺无效。');
  return total;
}
