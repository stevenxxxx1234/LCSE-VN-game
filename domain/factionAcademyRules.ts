import { MAX_APTITUDE_TIER, MAX_CULTIVATION_TIER, MAX_ITEM_RARITY_TIER, MIN_APTITUDE_TIER, MIN_ITEM_RARITY_TIER, MIN_PROGRESSION_TIER } from './numericRulePack';
import { SkillType, type Character, type Faction } from '../types';
import type { FactionAdmissionPolicy, FactionLearningOffer } from './v213ModelExtensions';
import './v213ModelExtensions';
import { isValidNpcJobEmployerReview, isValidNpcJobInterviewInvitation } from './npcJobEmployerReviewRules';
import { ABILITY_CATEGORY_CATALOG, ELEMENTAL_AFFINITIES, type AbilityCategory, type AbilityRecord, type ElementalAffinity } from './abilityCatalog';
import { compareAbilityMastery } from './learningSourceRules';
import { assertWorldTextAllowed } from './worldContentPolicy';
import { sanitizeEconomyLedger } from './economy';
import { validateFactionLibraryOffer } from './factionLibraryRules';
import { isProfessionLinkedToSkill, validateFactionJobOpening, type ProfessionSkillProjection } from './professionRules';
import { normalizeLegacyFactionLeadership } from './factionIdentityRules';
import { createTechniqueEffectProfile, isTechniqueRuntimeSupported, validateTechniqueEffectProfile } from './techniqueRules';
import { validateInitialFactionSnapshot } from './factionSnapshotRules';
import { resolveTechniqueDefinitionMetadata, validateTechniqueDefinitionMetadata } from './techniqueTemplateRules';
import { isFemaleGenderLabel } from './genderRules';
import { validateTechniqueDefinitionRecord, type TechniqueDefinitionRecord } from './techniqueLibraryRules';
import './v217ModelExtensions';
import './v416ModelExtensions';
import { validateFactionMembershipPolicy, type FactionMembershipPolicy } from './factionMembershipRules';
import './v416ModelExtensions';

/** Create a faction offer as a reference to one exact canonical library version. */
export function createFactionOfferFromTechniqueDefinition(input: {
  definition: TechniqueDefinitionRecord;
  factionId: string;
  tuition: number;
  offerId?: string;
}): FactionLearningOffer {
  const errors = validateTechniqueDefinitionRecord(input.definition);
  if (errors.length) throw new Error(`TECHNIQUE_DEFINITION_INVALID:${errors.join('|')}`);
  const definition = input.definition;
  if (definition.status !== 'active') throw new Error('TECHNIQUE_DEFINITION_RETIRED');
  if (typeof input.factionId !== 'string' || !input.factionId.trim()) throw new Error('FACTION_ID_REQUIRED');
  if (!Number.isSafeInteger(input.tuition) || input.tuition < 0) throw new Error('FACTION_TECHNIQUE_TUITION_INVALID');
  const offer: FactionLearningOffer = {
    id: input.offerId || `faction:${input.factionId}:techdef:${definition.definitionId}:v${definition.definitionVersion}`,
    abilityId: definition.definitionId,
    definitionId: definition.definitionId,
    definitionVersion: definition.definitionVersion,
    name: definition.name,
    description: definition.description,
    category: definition.category as AbilityCategory,
    subCategory: definition.subCategory,
    tier: definition.potentialTier,
    qualityTier: definition.qualityTier,
    tuition: input.tuition,
    requiresCultivation: !!ABILITY_CATEGORY_CATALOG.find(row => row.id === definition.category)?.requiresCultivation,
    ...(definition.minimumCultivationTier !== undefined ? { minimumCultivationTier: definition.minimumCultivationTier } : {}),
    ...(definition.minimumEnlightenmentTier !== undefined ? { minimumEnlightenmentTier: definition.minimumEnlightenmentTier } : {}),
    ...(definition.requiredProfessionCategory ? { requiredProfessionCategory: definition.requiredProfessionCategory as AbilityCategory } : {}),
    ...(definition.minimumProfessionTier !== undefined ? { minimumProfessionTier: definition.minimumProfessionTier } : {}),
    ...(definition.minimumAptitudeTier !== undefined ? { minimumAptitudeTier: definition.minimumAptitudeTier } : {}),
    ...(definition.elementalAffinity ? {
      elementalAffinity: definition.elementalAffinity.filter((element): element is ElementalAffinity =>
        ELEMENTAL_AFFINITIES.includes(element as ElementalAffinity)),
    } : {}),
    ...(definition.damageMode === 'physical' || definition.damageMode === 'energy' || definition.damageMode === 'hybrid'
      ? { damageMode: definition.damageMode === 'hybrid' ? 'dual' : definition.damageMode } : {}),
    effectProfile: { ...definition.effectProfile },
    prerequisiteAbilityIds: [],
    templateId: definition.templateId,
    templateVersion: definition.templateVersion,
    effectMode: definition.effectMode,
    effectScope: definition.effectScope,
    femaleOnly: definition.femaleOnly,
    dualCultivation: definition.dualCultivation,
    femaleNpcOnly: definition.femaleNpcOnly,
  };
  const offerErrors = validateFactionLearningOffer(offer);
  if (offerErrors.length) throw new Error(`FACTION_TECHNIQUE_OFFER_INVALID:${offerErrors.join('|')}`);
  return offer;
}

export interface FactionAdmissionResult { ok: boolean; reason: string; applicationFee: number; }
export interface FactionStudyResult { ok: boolean; reason: string; studyDays: number; annualStudyTierUsed: number; }

function safeTier(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? Math.min(MAX_CULTIVATION_TIER, value) : fallback;
}
function safeMoney(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

export function validateFactionLearningOffer(offer: FactionLearningOffer): string[] {
  if (!offer || typeof offer !== 'object' || Array.isArray(offer)) return ['课程数据结构无效。'];
  const errors: string[] = [];
  if (typeof offer.id !== 'string' || !offer.id.trim() || typeof offer.abilityId !== 'string' || !offer.abilityId.trim()) return ['课程 ID 不能为空或格式无效。'];
  if (typeof offer.name !== 'string' || !offer.name.trim() || typeof offer.description !== 'string' || !offer.description.trim()) return ['课程名称与说明不能为空。'];
  const category = ABILITY_CATEGORY_CATALOG.find(item => item.id === offer.category);
  if (!category) errors.push('课程能力分类无效。');
  if (category && !category.subCategories.includes(offer.subCategory)) errors.push('课程子分类不属于所选能力分类。');
  if (['technique', 'spirit_technique', 'secret_art'].includes(offer.category)) {
    if (!isTechniqueRuntimeSupported(offer.category, offer.subCategory, offer.effectProfile?.techniqueEffectKind)) {
      errors.push('该功法子类别尚无完整的确定性运行效果，不能进入势力功法目录或授课。');
    }
    try {
      resolveTechniqueDefinitionMetadata({
        category: offer.category, subCategory: offer.subCategory,
        effectKind: offer.effectProfile?.techniqueEffectKind,
        templateId: offer.templateId, templateVersion: offer.templateVersion,
        effectMode: offer.effectMode, effectScope: offer.effectScope,
        femaleOnly: offer.femaleOnly, dualCultivation: offer.dualCultivation,
        femaleNpcOnly: offer.femaleNpcOnly,
      });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : '功法模板身份或女性专属约束无效。');
    }
  }
  if (!Number.isInteger(offer.tier) || offer.tier < MIN_PROGRESSION_TIER || offer.tier > (category?.maxTier ?? MAX_CULTIVATION_TIER)) errors.push('课程等阶超出该能力类别允许的范围。');
  if (category?.id === 'life_profession' && offer.tier > 9) errors.push('生活职业课程最高九阶。');
  if (!Number.isInteger(offer.qualityTier) || offer.qualityTier < MIN_ITEM_RARITY_TIER || offer.qualityTier > MAX_ITEM_RARITY_TIER) errors.push('课程品质必须为一至五阶。');
  if (typeof offer.requiresCultivation !== 'boolean') errors.push('课程修为要求标记无效。');
  if (!Number.isSafeInteger(offer.tuition) || offer.tuition < 0) errors.push('课程费用必须为非负安全整数。');
  if (!offer.id.trim() || !offer.abilityId.trim()) errors.push('课程 ID 不能为空。');
  try { assertWorldTextAllowed(offer.name, '课程名称'); assertWorldTextAllowed(offer.description, '课程说明'); }
  catch (error) { errors.push(error instanceof Error ? error.message : '课程文本违反世界设定。'); }
  if (offer.damageMode && !['physical', 'energy', 'dual'].includes(offer.damageMode)) errors.push('攻击模式无效。');
  const requiresDamageMode = (offer.category === 'technique' && offer.subCategory === '杀法')
    || (offer.category === 'combat' && ['兵器', '徒手', '元素攻防', '能量攻防'].includes(offer.subCategory));
  if (requiresDamageMode && !offer.damageMode) errors.push('攻击类课程必须指定物理、能量或双重攻击模式。');
  if (offer.elementalAffinity !== undefined && (!Array.isArray(offer.elementalAffinity) || offer.elementalAffinity.some(value => !ELEMENTAL_AFFINITIES.includes(value as typeof ELEMENTAL_AFFINITIES[number])))) errors.push('课程元素属性只能是金、木、水、火、土、风、雷。');
  if (offer.minimumAptitudeTier !== undefined && (!Number.isInteger(offer.minimumAptitudeTier) || offer.minimumAptitudeTier < MIN_APTITUDE_TIER || offer.minimumAptitudeTier > MAX_APTITUDE_TIER)) errors.push('资质门槛必须为一至五阶。');
  if (offer.minimumCultivationTier !== undefined && (!Number.isInteger(offer.minimumCultivationTier) || offer.minimumCultivationTier < MIN_PROGRESSION_TIER || offer.minimumCultivationTier > MAX_CULTIVATION_TIER)) errors.push('最低修为门槛必须为一至十二阶。');
  if (offer.minimumEnlightenmentTier !== undefined && (!Number.isInteger(offer.minimumEnlightenmentTier)
    || offer.minimumEnlightenmentTier < MIN_PROGRESSION_TIER || offer.minimumEnlightenmentTier > MAX_CULTIVATION_TIER)) errors.push('最低悟性门槛必须为一至十二阶。');
  if (offer.requiredProfessionCategory !== undefined && !ABILITY_CATEGORY_CATALOG.some(item => item.id === offer.requiredProfessionCategory)) errors.push('前置职业类别无效。');
  if (offer.minimumProfessionTier !== undefined && (!Number.isInteger(offer.minimumProfessionTier) || offer.minimumProfessionTier < 1
    || offer.minimumProfessionTier > (ABILITY_CATEGORY_CATALOG.find(item => item.id === offer.requiredProfessionCategory)?.maxTier ?? 12))) errors.push('前置职业等阶无效或超出类别上限。');
  if (offer.minimumProfessionTier !== undefined && offer.requiredProfessionCategory === undefined) errors.push('设置前置职业等阶时必须指定前置职业类别。');
  if (offer.resourceCost !== undefined && (!Number.isFinite(offer.resourceCost) || offer.resourceCost < 0 || offer.resourceCost > 1_000_000)) errors.push('课程资源消耗必须为非负安全整数。');
  if (offer.cooldownHours !== undefined && (!Number.isFinite(offer.cooldownHours) || offer.cooldownHours < 0 || offer.cooldownHours > 8_760)) errors.push('课程冷却时间必须为非负安全整数。');
  if (offer.prerequisiteAbilityIds && (!Array.isArray(offer.prerequisiteAbilityIds) || offer.prerequisiteAbilityIds.length > 32
    || offer.prerequisiteAbilityIds.some(value => typeof value !== 'string' || !value.trim() || value.length > 160)
    || new Set(offer.prerequisiteAbilityIds).size !== offer.prerequisiteAbilityIds.length)) errors.push('课程前置能力列表无效。');
  if (offer.effectProfile !== undefined && (!offer.effectProfile || typeof offer.effectProfile !== 'object' || Array.isArray(offer.effectProfile)
    || Object.keys(offer.effectProfile).length > 40
    || Object.entries(offer.effectProfile).some(([key, value]) => !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)
      || !(typeof value === 'boolean' || typeof value === 'string' && value.length <= 120
        || typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1_000_000)))) errors.push('课程效果配置无效。');
  if (offer.effectProfile !== undefined) errors.push(...validateTechniqueEffectProfile(offer.category, offer.subCategory, offer.effectProfile));
  if (offer.category === 'secret_art' && ['增强资质', '爆发绝招'].includes(offer.subCategory)
    && (offer.tier < 7 || offer.qualityTier < 4)) errors.push('增强资质与爆发绝招属于高阶稀有秘术，必须七阶及以上且品质紫色及以上。');
  if (offer.category === 'secret_art' && offer.subCategory === '延寿'
    && !(typeof offer.effectProfile?.lifespanBonusDays === 'number' && Number.isInteger(offer.effectProfile.lifespanBonusDays)
      && offer.effectProfile.lifespanBonusDays >= 1 && offer.effectProfile.lifespanBonusDays <= 36_500)) errors.push('延寿绝学必须设置一至 36500 天的延寿效果。');
  return errors;
}


export function isFactionTechniqueOffer(offer: Pick<FactionLearningOffer, 'category'>): boolean {
  return offer.category === 'technique' || offer.category === 'spirit_technique' || offer.category === 'secret_art';
}

/** Move legacy technique-like rows out of vocational learningOffers exactly once. */
export function splitLegacyFactionCatalogs(faction: Faction): { learningOffers: FactionLearningOffer[]; techniqueOffers: FactionLearningOffer[] } {
  const allCourses = Array.isArray(faction.learningOffers) ? faction.learningOffers : [];
  const existingTechniques = Array.isArray((faction as any).techniqueOffers) ? (faction as any).techniqueOffers as FactionLearningOffer[] : [];
  const legacyTechniques = allCourses.filter(isFactionTechniqueOffer);
  const courses = allCourses.filter(offer => !isFactionTechniqueOffer(offer));
  const techniquesById = new Map<string, FactionLearningOffer>();
  for (const offer of [...legacyTechniques, ...existingTechniques]) if (offer && typeof offer.id === 'string') techniquesById.set(offer.id, offer);
  return { learningOffers: courses, techniqueOffers: [...techniquesById.values()] };
}

export function validateFactionProgramCatalogs(
  learningOffers: readonly FactionLearningOffer[], techniqueOffers: readonly FactionLearningOffer[],
): string[] {
  const errors: string[] = [];
  if (!Array.isArray(learningOffers) || learningOffers.length > 100) errors.push('课程目录数量无效。');
  if (!Array.isArray(techniqueOffers) || techniqueOffers.length > 100) errors.push('功法目录数量无效。');
  const all = [...learningOffers, ...techniqueOffers];
  if (new Set(all.map(row => row?.id)).size !== all.length) errors.push('OfferId 必须唯一。');
  const definitions = new Map<string, { category: string; subCategory: string }>();
  for (const offer of learningOffers) {
    if (!offer || isFactionTechniqueOffer(offer)) errors.push('职业/课程目录不得包含功法、精神功法或绝学。');
  }
  for (const offer of techniqueOffers) {
    if (!offer || !isFactionTechniqueOffer(offer)) errors.push('功法目录只能包含功法、精神功法或绝学。');
  }
  for (const offer of all) {
    if (!offer || typeof offer.abilityId !== 'string' || !offer.abilityId.trim()) { errors.push('能力 ID 不能为空。'); continue; }
    const previous = definitions.get(offer.abilityId);
    if (previous && (previous.category !== offer.category || previous.subCategory !== offer.subCategory)) errors.push(`AbilityId「${offer.abilityId}」不能映射到多个类别或专业方向。`);
    definitions.set(offer.abilityId, { category: offer.category, subCategory: offer.subCategory });
  }
  return [...new Set(errors)];
}

/**
 * Fail-closed sanitizer for every persisted faction-facing text field. This is
 * used by the authoritative world Store so prohibited text cannot survive in
 * course cards, member lists, applications, or leadership metadata.
 */
export function sanitizeFactionWorldContent(faction: Faction): Faction | null {
  try {
    const name = assertWorldTextAllowed(String(faction?.name || ''), '组织名称');
    const description = assertWorldTextAllowed(String(faction?.description || ''), '组织简介');
    const leader = faction.leader ? assertWorldTextAllowed(String(faction.leader), '旧版组织负责人') : '';
    const legacyOwnerName = typeof (faction as any).owner === 'string' && (faction as any).owner.trim()
      ? assertWorldTextAllowed((faction as any).owner.trim(), '组织所有者姓名') : undefined;
    const legacyControllerName = typeof (faction as any).controller === 'string' && (faction as any).controller.trim()
      ? assertWorldTextAllowed((faction as any).controller.trim(), '组织掌控人姓名') : undefined;
    const members = (Array.isArray(faction.members) ? faction.members : []).flatMap(member => {
      try { return [assertWorldTextAllowed(String(member), '组织成员姓名')]; } catch { return []; }
    });
    // Optional V416 membership policy is additive. Invalid imported policy
    // metadata is quarantined without deleting the faction or its legacy member,
    // course-enrollment, employment, or identity projections.
    let membershipPolicy: FactionMembershipPolicy | undefined;
    if ((faction as any).membershipPolicy !== undefined) {
      const rawMembershipPolicy = (faction as any).membershipPolicy;
      if (validateFactionMembershipPolicy(rawMembershipPolicy).length === 0) {
        membershipPolicy = {
          ...rawMembershipPolicy,
          tiers: rawMembershipPolicy.tiers.map((row: FactionMembershipPolicy['tiers'][number], index: number) => ({
            ...row,
            label: assertWorldTextAllowed(row.label, `第 ${index + 1} 级成员称号`),
            description: assertWorldTextAllowed(row.description, `第 ${index + 1} 级成员等级说明`),
            allOf: { ...row.allOf },
            anyOf: row.anyOf.map(group => ({ ...group })),
          })),
        };
      }
    }
    // Preserve the B-layer membership history independently from course
    // Enrollment, legacy member IDs and employment. Do not drop malformed rows
    // here: the application/lifecycle services fail closed on them so a world
    // save cannot silently erase evidence needed for manual recovery.
    const rawMembershipRecords = (faction as any).membershipRecords;
    const membershipRecordsPatch = rawMembershipRecords === undefined ? {}
      : { membershipRecords: Array.isArray(rawMembershipRecords)
        ? rawMembershipRecords.map((rawRecord: unknown) => {
          if (!rawRecord || typeof rawRecord !== 'object' || Array.isArray(rawRecord)) return rawRecord;
          const record = rawRecord as Record<string, unknown>;
          const receipts = Array.isArray(record.contributionReceipts)
            ? record.contributionReceipts.map((rawReceipt: unknown) => {
              if (!rawReceipt || typeof rawReceipt !== 'object' || Array.isArray(rawReceipt)) return rawReceipt;
              const receipt = rawReceipt as Record<string, unknown>;
              if (typeof receipt.description !== 'string') return { ...receipt };
              let description: string;
              try { description = assertWorldTextAllowed(receipt.description, '成员贡献凭证说明'); }
              catch { description = '该凭证说明违反内容规则，已隔离原文；请人工复核凭证来源。'; }
              return { ...receipt, description };
            })
            : record.contributionReceipts;
          return { ...record, contributionReceipts: receipts };
        })
        : rawMembershipRecords };
    const splitCatalogs = splitLegacyFactionCatalogs(faction);
    const learningOffers = Array.isArray(faction.learningOffers) ? splitCatalogs.learningOffers.flatMap(offer => {
      if (!offer || isFactionTechniqueOffer(offer) || validateFactionLearningOffer(offer).length > 0) return [];
      try {
        return [{ ...offer, name: assertWorldTextAllowed(offer.name, '组织课程名称'),
          description: assertWorldTextAllowed(offer.description, '组织课程说明') }];
      } catch { return []; }
    }) : undefined;
    const techniqueOffers = (Array.isArray((faction as any).techniqueOffers) || splitCatalogs.techniqueOffers.length) ? splitCatalogs.techniqueOffers.flatMap((offer: FactionLearningOffer) => {
      if (!offer || !['technique', 'spirit_technique', 'secret_art'].includes(offer.category) || validateFactionLearningOffer(offer).length > 0) return [];
      try { return [{ ...offer, name: assertWorldTextAllowed(offer.name, '组织功法名称'), description: assertWorldTextAllowed(offer.description, '组织功法说明') }]; }
      catch { return []; }
    }) : undefined;
    const libraryOffers = Array.isArray(faction.libraryOffers) ? faction.libraryOffers.flatMap(offer => {
      try {
        if (!offer || validateFactionLibraryOffer(offer).length > 0) return [];
        return [{ ...offer, name: assertWorldTextAllowed(offer.name, '组织典籍名称'), description: assertWorldTextAllowed(offer.description, '组织典籍说明') }];
      } catch { return []; }
    }) : undefined;
    const jobOpenings = Array.isArray(faction.jobOpenings) ? faction.jobOpenings.flatMap(opening => {
      if (!opening || validateFactionJobOpening(opening).length > 0) return [];
      try { return [{ ...opening, title: assertWorldTextAllowed(opening.title, '组织招聘岗位名称'), description: assertWorldTextAllowed(opening.description, '组织招聘岗位说明') }]; }
      catch { return []; }
    }) : undefined;
    const applications = (Array.isArray(faction.applications) ? faction.applications : []).flatMap(application => {
      if (!application || !application.characterId) return [];
      try {
        return [{ ...application,
          characterName: assertWorldTextAllowed(String(application.characterName || ''), '申请人姓名'),
          reason: assertWorldTextAllowed(String(application.reason || ''), '申请审核理由') }];
      } catch { return []; }
    });
    const jobApplications = (Array.isArray((faction as any).jobApplications) ? (faction as any).jobApplications : []).flatMap((application: any) => {
      if (!application || application.schemaVersion !== 1 || typeof application.applicationId !== 'string' || !application.applicationId.trim()
        || typeof application.characterId !== 'string' || !application.characterId.trim()
        || application.factionId !== faction.id || typeof application.jobOpeningId !== 'string' || !application.jobOpeningId.trim()
        || !['pending', 'accepted', 'rejected', 'withdrawn'].includes(application.status)
        || !Number.isSafeInteger(application.submittedAtHours) || application.submittedAtHours < 0
        || !Number.isSafeInteger(application.skillTier) || !Number.isSafeInteger(application.positionTier)
        || !Number.isSafeInteger(application.annualSalarySnapshot) || application.annualSalarySnapshot < 0
        || typeof application.skillId !== 'string' || !application.skillId.trim()
        || typeof application.requiredSkillCategory !== 'string' || typeof application.requiredSkillSubCategory !== 'string') return [];
      try {
        const employerReview = isValidNpcJobEmployerReview(application.employerReview) ? application.employerReview : undefined;
        const interviewInvitation = employerReview?.verdict === 'invite_interview'
          && isValidNpcJobInterviewInvitation(application.interviewInvitation)
          && application.interviewInvitation.reviewId === employerReview.reviewId
          ? application.interviewInvitation : undefined;
        return [{ ...application,
          characterName: assertWorldTextAllowed(String(application.characterName || ''), '求职申请人姓名'),
          ...(application.reason === undefined ? {} : { reason: assertWorldTextAllowed(String(application.reason), '求职申请审核理由') }),
          ...(employerReview ? { employerReview } : { employerReview: undefined }),
          ...(interviewInvitation ? { interviewInvitation } : { interviewInvitation: undefined }),
        }];
      } catch { return []; }
    });
    const rawAssets = faction.assets as (Faction['assets'] & { ledger?: unknown }) | undefined;
    const assets = rawAssets === undefined ? undefined : {
      ...rawAssets,
      ...(rawAssets.ledger === undefined ? {} : { ledger: sanitizeEconomyLedger(rawAssets.ledger) }),
    };
    // Stable organization-role links are additive fields. Sanitize their display
    // text but retain unknown CharacterIds so recovery can report unresolved refs
    // instead of silently dropping them during world-store persistence.
    const allowedRoleKinds = new Set(['member', 'leader', 'owner', 'controller', 'manager', 'supervisor', 'executive', 'custom']);
    const roleAssignments = (Array.isArray((faction as any).roleAssignments) ? (faction as any).roleAssignments : []).flatMap((row: any) => {
      if (!row || typeof row.characterId !== 'string' || !row.characterId.trim() || !allowedRoleKinds.has(row.roleKind)) return [];
      try {
        return [{ ...row,
          characterId: row.characterId.trim(),
          characterName: assertWorldTextAllowed(String(row.characterName || ''), '组织身份人物姓名'),
          title: assertWorldTextAllowed(String(row.title || ''), '组织身份职位名称'),
          ...(Number.isFinite(row.assignedAtHours) ? { assignedAtHours: Math.max(0, Number(row.assignedAtHours)) } : {}),
          ...( ['manual', 'admission', 'employment', 'ownership', 'migration'].includes(row.source) ? { source: row.source } : {}),
        }];
      } catch { return []; }
    });
    const membershipPolicyPatch = (faction as any).membershipPolicy === undefined
      ? {}
      : { membershipPolicy: membershipPolicy as FactionMembershipPolicy | undefined };
    const safeStableRef = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : undefined;
    const canonicalLeadership = normalizeLegacyFactionLeadership({ ...faction, leader, members } as Faction);
    const canonicalWithoutSnapshot = { ...canonicalLeadership } as Faction & { initialSnapshot?: unknown };
    delete canonicalWithoutSnapshot.initialSnapshot;
    const snapshotResult = faction.initialSnapshot ? validateInitialFactionSnapshot(faction.initialSnapshot) : null;
    const initialSnapshot = snapshotResult?.ok ? snapshotResult.snapshot : undefined;
    return ({ ...canonicalWithoutSnapshot, name, description, leader: canonicalLeadership.leader || '', members,
      leaderCharacterId: undefined,
      ownerCharacterId: safeStableRef((faction as any).ownerCharacterId),
      controllerCharacterId: safeStableRef((canonicalLeadership as any).controllerCharacterId),
      owner: legacyOwnerName, controller: legacyControllerName,
      roleAssignments,
      ...(assets === undefined ? {} : { assets }),
      ...(learningOffers === undefined ? {} : { learningOffers }),
      ...(techniqueOffers === undefined ? {} : { techniqueOffers }),
      ...(libraryOffers === undefined ? {} : { libraryOffers }),
      ...(jobOpenings === undefined ? {} : { jobOpenings }), applications, jobApplications,
      ...membershipPolicyPatch,
      ...membershipRecordsPatch,
      ...(initialSnapshot ? { initialSnapshot } : {}) } as Faction);
  } catch {
    return null;
  }
}

export function validateFactionHierarchy(branch: Partial<Faction>, headquarters?: Partial<Faction>): string[] {
  if (!branch.headquartersFactionId) return [];
  const errors: string[] = [];
  if (branch.organizationType !== 'association') errors.push('只有职业协会可以建立总部/分部层级。');
  if (!headquarters) errors.push('指定的协会总部不存在。');
  else {
    if (headquarters.id === branch.id) errors.push('协会不能将自身设置为总部。');
    if (headquarters.organizationType !== 'association') errors.push('上级组织必须是职业协会。');
    if (headquarters.headquartersFactionId) errors.push('分部不能再作为其他分部的总部，协会层级仅允许总部与分部两级。');
    const branchLevel = Math.max(1, Math.min(5, safeTier(branch.administrativeLevel, 1)));
    const headquartersLevel = Math.max(1, Math.min(5, safeTier(headquarters.administrativeLevel, 3)));
    if (headquartersLevel <= branchLevel) errors.push('总部行政级别必须高于分部。');
  }
  return errors;
}

export function createDefaultFactionAdmissionPolicy(input: {
  organizationType: NonNullable<Faction['organizationType']>; factionName: string; tier: number; administrativeLevel: number;
}): NonNullable<Faction['admissionPolicy']> {
  const organizationRank = Math.max(1, Math.min(12, safeTier(input.tier, 1) + safeTier(input.administrativeLevel, 3) - 1));
  const professionTier = Math.max(1, Math.min(12, organizationRank - 2));
  const policy: NonNullable<Faction['admissionPolicy']> = { applicationFee: 0 };
  if (input.organizationType === 'sect') { policy.minimumAge = 12; policy.minimumCultivationTier = professionTier; }
  if (input.organizationType === 'university') policy.minimumAge = 18;
  if (input.organizationType === 'university') {
    policy.requiredProfessionCategory = 'life_profession';
    policy.requiredProfessionSubCategory = '学术与教育';
    policy.minimumProfessionTier = professionTier;
  }
  if (input.organizationType === 'association') {
    policy.minimumCultivationTier = professionTier;
    if (/武者|格斗/u.test(input.factionName)) {
      policy.requiredProfessionCategory = 'combat'; policy.requiredProfessionSubCategory = '徒手';
    } else if (/念力|精神/u.test(input.factionName)) {
      policy.requiredProfessionCategory = 'spirit_technique'; policy.requiredProfessionSubCategory = '精神修炼';
    } else if (/丹师|药剂/u.test(input.factionName)) {
      policy.requiredProfessionCategory = 'cultivation_profession'; policy.requiredProfessionSubCategory = '药剂研发';
    } else if (/机甲/u.test(input.factionName)) {
      policy.requiredProfessionCategory = 'cultivation_profession'; policy.requiredProfessionSubCategory = '机甲设计';
    } else if (/舰队/u.test(input.factionName)) {
      policy.requiredProfessionCategory = 'cultivation_profession'; policy.requiredProfessionSubCategory = '舰队指挥';
    } else if (/飞舰|飞船|宇宙舰/u.test(input.factionName)) {
      policy.requiredProfessionCategory = 'cultivation_profession'; policy.requiredProfessionSubCategory = '宇宙飞舰设计';
    } else {
      policy.requiredProfessionCategory = 'cultivation_profession';
    }
    policy.minimumProfessionTier = professionTier;
    policy.qualificationMode = 'any';
  }
  if (input.organizationType === 'company') {
    policy.requiredProfessionCategory = 'life_profession';
    policy.minimumProfessionTier = professionTier;
  }
  if (input.organizationType === 'research_institute') {
    policy.requiredProfessionCategory = 'cultivation_profession';
    policy.minimumProfessionTier = professionTier;
  }
  if (input.organizationType === 'government') {
    policy.requiredProfessionCategory = 'life_profession';
    policy.minimumProfessionTier = professionTier;
  }
  return policy;
}

const admissionPolicyNumericRules: Array<{ key: keyof FactionAdmissionPolicy; label: string; min: number; max: number; integer: boolean }> = [
  { key: 'minimumAge', label: '最低年龄', min: 0, max: 150, integer: true },
  { key: 'maximumAge', label: '最高年龄', min: 0, max: 150, integer: true },
  { key: 'minimumHeightCm', label: '最低身高', min: 80, max: 260, integer: false },
  { key: 'minimumFemaleCharm', label: '女性魅力', min: 0, max: 100, integer: true },
  { key: 'minimumCultivationRealmTier', label: '最低修为等阶', min: 1, max: 12, integer: true },
  { key: 'minimumSpiritTier', label: '最低精神等阶', min: 1, max: 12, integer: true },
  { key: 'minimumFemaleCharmAptitudeTier', label: '女性魅力资质', min: 1, max: 5, integer: true },
  { key: 'minimumCultivationAptitudeTier', label: '修为资质', min: 1, max: 5, integer: true },
  { key: 'minimumEnlightenmentAptitudeTier', label: '悟性资质', min: 1, max: 5, integer: true },
  { key: 'minimumSpiritAptitudeTier', label: '精神资质', min: 1, max: 5, integer: true },
  { key: 'minimumStrengthAptitudeTier', label: '力量资质', min: 1, max: 5, integer: true },
  { key: 'minimumAgilityAptitudeTier', label: '敏捷资质', min: 1, max: 5, integer: true },
  { key: 'minimumConstitutionAptitudeTier', label: '体质资质', min: 1, max: 5, integer: true },
  { key: 'minimumGoldAffinityAptitudeTier', label: '金元素亲和资质', min: 1, max: 5, integer: true },
  { key: 'minimumWoodAffinityAptitudeTier', label: '木元素亲和资质', min: 1, max: 5, integer: true },
  { key: 'minimumWaterAffinityAptitudeTier', label: '水元素亲和资质', min: 1, max: 5, integer: true },
  { key: 'minimumFireAffinityAptitudeTier', label: '火元素亲和资质', min: 1, max: 5, integer: true },
  { key: 'minimumEarthAffinityAptitudeTier', label: '土元素亲和资质', min: 1, max: 5, integer: true },
  { key: 'minimumWindAffinityAptitudeTier', label: '风元素亲和资质', min: 1, max: 5, integer: true },
  { key: 'minimumThunderAffinityAptitudeTier', label: '雷元素亲和资质', min: 1, max: 5, integer: true },
];

export function validateFactionAdmissionPolicy(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['势力准入规则结构无效。'];
  const policy = value as FactionAdmissionPolicy;
  const errors: string[] = [];
  if (policy.genderRestriction !== undefined && !['male', 'female'].includes(policy.genderRestriction)) errors.push('性别准入限定无效。');
  if (policy.ageRestrictionMode !== undefined && !['default', 'none', 'minimum', 'maximum', 'range'].includes(policy.ageRestrictionMode)) errors.push('年龄准入模式无效。');
  for (const rule of admissionPolicyNumericRules) {
    const amount = policy[rule.key];
    if (amount === undefined) continue;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < rule.min || amount > rule.max
      || rule.integer && !Number.isInteger(amount)) {
      errors.push(`${rule.label}门槛必须在 ${rule.min} 至 ${rule.max} 范围内${rule.integer ? '且为整数' : ''}。`);
    }
  }
  for (const [key, label] of [['minimumCultivationTier', '既有修为门槛'], ['minimumProfessionTier', '职业技能门槛']] as const) {
    const amount = policy[key];
    if (amount !== undefined && (!Number.isInteger(amount) || amount < 1 || amount > 12)) errors.push(`${label}必须为 1 至 12 阶。`);
  }
  const admissionProfessionCategory = policy.requiredAdmissionProfessionCategory;
  const admissionProfessionSubCategory = policy.requiredAdmissionProfessionSubCategory;
  const admissionProfessionTier = policy.minimumAdmissionProfessionTier;
  if (admissionProfessionCategory !== undefined
    && admissionProfessionCategory !== 'life_profession' && admissionProfessionCategory !== 'cultivation_profession') {
    errors.push('职业准入类别只能是生活职业或修行职业。');
  }
  if (admissionProfessionCategory === undefined
    && (admissionProfessionSubCategory !== undefined || admissionProfessionTier !== undefined)) {
    errors.push('设置职业专业方向或职业等阶前，必须先选择生活职业或修行职业类别。');
  }
  if (admissionProfessionCategory !== undefined) {
    const professionDefinition = ABILITY_CATEGORY_CATALOG.find(row => row.id === admissionProfessionCategory);
    if (!professionDefinition) {
      errors.push('职业准入类别未在职业目录中注册。');
    } else {
      if (admissionProfessionSubCategory !== undefined) {
        if (typeof admissionProfessionSubCategory !== 'string' || !admissionProfessionSubCategory.trim()
          || !professionDefinition.subCategories.includes(admissionProfessionSubCategory)) {
          errors.push('职业准入专业方向不属于所选职业类别。');
        } else {
          try { assertWorldTextAllowed(admissionProfessionSubCategory, '职业准入专业方向'); }
          catch (error) { errors.push(error instanceof Error ? error.message : '职业准入专业方向违反内容规则。'); }
        }
      }
      if (admissionProfessionTier !== undefined
        && (!Number.isInteger(admissionProfessionTier) || admissionProfessionTier < 1
          || admissionProfessionTier > professionDefinition.maxTier)) {
        errors.push(`职业准入等阶必须为 1 至 ${professionDefinition.maxTier} 阶。`);
      }
    }
  }
  if (policy.minimumAge !== undefined && policy.maximumAge !== undefined && policy.minimumAge > policy.maximumAge) errors.push('年龄下限不能高于年龄上限。');
  if (policy.ageRestrictionMode === 'minimum' && policy.minimumAge === undefined) errors.push('年龄模式为“至少”时，必须设置最低年龄。');
  if (policy.ageRestrictionMode === 'maximum' && policy.maximumAge === undefined) errors.push('年龄模式为“至多”时，必须设置最高年龄。');
  if (policy.ageRestrictionMode === 'range' && (policy.minimumAge === undefined || policy.maximumAge === undefined)) errors.push('年龄模式为“区间”时，必须同时设置上下限。');
  if (policy.applicationFee !== undefined && (!Number.isSafeInteger(policy.applicationFee) || policy.applicationFee < 0)) errors.push('申请费用必须为非负安全整数。');
  return errors;
}

/** Supports stored heights such as 165cm, 165厘米, 1.65m, 1.65米 or plain centimetres. */
export function parseCharacterHeightCm(value: unknown): number | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    return value <= 3 ? value * 100 : value;
  }
  const raw = String(value ?? '').trim().replace(/，/gu, '.').replace(/,/gu, '.');
  const match = raw.match(/(\d+(?:\.\d+)?)\s*(cm|厘米|米|m)?/iu);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = String(match[2] || '').toLowerCase();
  const centimetres = unit === 'm' || unit === '米' ? amount * 100 : amount;
  return centimetres >= 80 && centimetres <= 260 ? centimetres : null;
}

function characterHasGender(character: Character, expected: 'male' | 'female'): boolean {
  const gender = String(character.gender || '').trim().toLowerCase();
  if (expected === 'female') return /女|female|woman/u.test(gender);
  return /男|(^|[^a-z])male([^a-z]|$)|^man$/u.test(gender) && !/女|female|woman/u.test(gender);
}

/** Human-readable active gates for faction detail and the organization editor. */
export function describeFactionAdmissionPolicy(faction: Faction): string[] {
  const type = faction.organizationType || 'general';
  const policy = faction.admissionPolicy || createDefaultFactionAdmissionPolicy({
    organizationType: type, factionName: faction.name || '组织', tier: faction.tier || 1,
    administrativeLevel: faction.administrativeLevel || 3,
  });
  const lines: string[] = [];
  if (policy.genderRestriction === 'female') lines.push('仅女性');
  if (policy.genderRestriction === 'male') lines.push('仅男性');
  const mode = policy.ageRestrictionMode || 'default';
  if (mode === 'none') lines.push('年龄不限');
  else if (mode === 'minimum') lines.push(`年龄至少 ${policy.minimumAge} 岁`);
  else if (mode === 'maximum') lines.push(`年龄至多 ${policy.maximumAge} 岁`);
  else if (mode === 'range') lines.push(`年龄 ${policy.minimumAge}–${policy.maximumAge} 岁`);
  else {
    const min = policy.minimumAge ?? (type === 'high_school' ? 13 : type === 'university' ? 18 : type === 'sect' ? 12 : type === 'government' ? 18 : 0);
    const max = policy.maximumAge ?? (type === 'high_school' ? 22 : undefined);
    if (min > 0 || max !== undefined) lines.push(`年龄 ${min > 0 ? `至少 ${min} 岁` : ''}${min > 0 && max !== undefined ? '，' : ''}${max !== undefined ? `至多 ${max} 岁` : ''}`);
  }
  if (policy.minimumHeightCm !== undefined) lines.push(`身高至少 ${policy.minimumHeightCm} cm`);
  if (policy.minimumFemaleCharm !== undefined && policy.genderRestriction === 'female') lines.push(`女性魅力至少 ${policy.minimumFemaleCharm} 分`);
  if (policy.minimumFemaleCharmAptitudeTier !== undefined && policy.genderRestriction === 'female') lines.push(`女性魅力资质至少 ${policy.minimumFemaleCharmAptitudeTier} 阶`);
  const fixedRules: Array<[keyof FactionAdmissionPolicy, string, string]> = [
    ['minimumCultivationRealmTier', '修为等阶', '阶'], ['minimumSpiritTier', '精神等阶', '阶'],
    ['minimumCultivationAptitudeTier', '修为资质', '阶'], ['minimumEnlightenmentAptitudeTier', '悟性资质', '阶'],
    ['minimumSpiritAptitudeTier', '精神资质', '阶'], ['minimumStrengthAptitudeTier', '力量资质', '阶'],
    ['minimumAgilityAptitudeTier', '敏捷资质', '阶'], ['minimumConstitutionAptitudeTier', '体质资质', '阶'],
    ['minimumGoldAffinityAptitudeTier', '金元素亲和', '阶'], ['minimumWoodAffinityAptitudeTier', '木元素亲和', '阶'],
    ['minimumWaterAffinityAptitudeTier', '水元素亲和', '阶'], ['minimumFireAffinityAptitudeTier', '火元素亲和', '阶'],
    ['minimumEarthAffinityAptitudeTier', '土元素亲和', '阶'], ['minimumWindAffinityAptitudeTier', '风元素亲和', '阶'],
    ['minimumThunderAffinityAptitudeTier', '雷元素亲和', '阶'],
  ];
  for (const [key, label, suffix] of fixedRules) {
    const value = policy[key];
    if (typeof value === 'number') lines.push(`${label}至少 ${value} ${suffix}`);
  }
  if (policy.minimumCultivationTier !== undefined && policy.minimumCultivationTier > 0) lines.push(`组织基础修为资格至少 ${policy.minimumCultivationTier} 阶`);
  if (policy.requiredAdmissionProfessionCategory) {
    const profession = ABILITY_CATEGORY_CATALOG.find(row => row.id === policy.requiredAdmissionProfessionCategory);
    const requiredTier = policy.minimumAdmissionProfessionTier ?? 1;
    lines.push(`职业准入：${profession?.label || policy.requiredAdmissionProfessionCategory}${policy.requiredAdmissionProfessionSubCategory ? ` / ${policy.requiredAdmissionProfessionSubCategory}` : ''}，职业等阶至少 ${requiredTier} 阶`);
  }
  if (policy.requiredProfessionCategory) lines.push(`职业技能：${policy.requiredProfessionCategory}${policy.requiredProfessionSubCategory ? ` / ${policy.requiredProfessionSubCategory}` : ''}，至少 ${policy.minimumProfessionTier || 1} 阶`);
  if (policy.applicationFee) lines.push(`申请费用 ${policy.applicationFee}`);
  return lines.length ? lines : ['没有额外自定义门槛；仍执行组织类型自身的基础审核规则。'];
}

export function resolveFactionAdmission(character: Character, faction: Faction): FactionAdmissionResult {
  const policy = faction.admissionPolicy || {};
  const type = faction.organizationType || 'general';
  const adminLevel = Math.max(1, Math.min(5, safeTier(faction.administrativeLevel, faction.headquartersFactionId ? 1 : 3)));
  const organizationRank = Math.max(1, Math.min(12, safeTier(faction.tier, 1) + adminLevel - 1));
  const fee = safeMoney(policy.applicationFee);
  if (character.lifeStatus === 'deceased') return { ok: false, reason: '已故角色不能申请加入组织。', applicationFee: 0 };
  const policyErrors = validateFactionAdmissionPolicy(policy);
  if (policyErrors.length) return { ok: false, reason: `势力准入规则配置错误：${policyErrors.join('；')}`, applicationFee: fee };

  if (policy.genderRestriction && !characterHasGender(character, policy.genderRestriction)) {
    return { ok: false, reason: policy.genderRestriction === 'female' ? '该组织仅招收女性成员。' : '该组织仅招收男性成员。', applicationFee: fee };
  }

  const ageMode = policy.ageRestrictionMode || 'default';
  if (ageMode !== 'none') {
    const defaultMinimumAge = type === 'high_school' ? 13 : type === 'university' ? 18 : type === 'sect' ? 12 : type === 'government' ? 18 : 0;
    const defaultMaximumAge = type === 'high_school' ? 22 : undefined;
    const minimumAge = ageMode === 'minimum' || ageMode === 'range'
      ? policy.minimumAge
      : ageMode === 'maximum' ? undefined : (policy.minimumAge ?? defaultMinimumAge);
    const maximumAge = ageMode === 'maximum' || ageMode === 'range'
      ? policy.maximumAge
      : ageMode === 'minimum' ? undefined : (policy.maximumAge ?? defaultMaximumAge);
    if (minimumAge !== undefined && character.age < minimumAge) return { ok: false, reason: `年龄不足：至少需要 ${minimumAge} 岁。`, applicationFee: fee };
    if (maximumAge !== undefined && character.age > maximumAge) return { ok: false, reason: `年龄超过招收上限 ${maximumAge} 岁。`, applicationFee: fee };
  }

  if (policy.minimumHeightCm !== undefined) {
    const heightCm = parseCharacterHeightCm(character.height);
    if (heightCm === null || heightCm < policy.minimumHeightCm) {
      return { ok: false, reason: `身高未达到 ${policy.minimumHeightCm} cm 的准入要求。`, applicationFee: fee };
    }
  }

  if (policy.minimumFemaleCharm !== undefined && policy.genderRestriction === 'female') {
    if (character.charm < policy.minimumFemaleCharm) return { ok: false, reason: `女性魅力不足：至少需要 ${policy.minimumFemaleCharm} 分。`, applicationFee: fee };
  }
  if (policy.minimumFemaleCharmAptitudeTier !== undefined && policy.genderRestriction === 'female') {
    if (character.combatStats.charmAptitude.tier < policy.minimumFemaleCharmAptitudeTier) {
      return { ok: false, reason: `女性魅力资质不足：至少需要 ${policy.minimumFemaleCharmAptitudeTier} 阶。`, applicationFee: fee };
    }
  }

  const statGates: Array<{ policyKey: keyof FactionAdmissionPolicy; label: string; actual: number }> = [
    { policyKey: 'minimumCultivationRealmTier', label: '修为等阶', actual: character.combatStats.cultivationLevel?.tier ?? -1 },
    { policyKey: 'minimumSpiritTier', label: '精神等阶', actual: character.combatStats.spirit?.tier ?? -1 },
    { policyKey: 'minimumCultivationAptitudeTier', label: '修为资质', actual: character.combatStats.cultivationAptitude?.tier ?? -1 },
    { policyKey: 'minimumEnlightenmentAptitudeTier', label: '悟性资质', actual: character.combatStats.enlightenmentAptitude?.tier ?? -1 },
    { policyKey: 'minimumSpiritAptitudeTier', label: '精神资质', actual: character.combatStats.spiritAptitude?.tier ?? -1 },
    { policyKey: 'minimumStrengthAptitudeTier', label: '力量资质', actual: character.combatStats.strengthAptitude?.tier ?? -1 },
    { policyKey: 'minimumAgilityAptitudeTier', label: '敏捷资质', actual: character.combatStats.agilityAptitude?.tier ?? -1 },
    { policyKey: 'minimumConstitutionAptitudeTier', label: '体质资质', actual: character.combatStats.constitutionAptitude?.tier ?? -1 },
    { policyKey: 'minimumGoldAffinityAptitudeTier', label: '金元素亲和资质', actual: character.combatStats.goldAffinityAptitude?.tier ?? -1 },
    { policyKey: 'minimumWoodAffinityAptitudeTier', label: '木元素亲和资质', actual: character.combatStats.woodAffinityAptitude?.tier ?? -1 },
    { policyKey: 'minimumWaterAffinityAptitudeTier', label: '水元素亲和资质', actual: character.combatStats.waterAffinityAptitude?.tier ?? -1 },
    { policyKey: 'minimumFireAffinityAptitudeTier', label: '火元素亲和资质', actual: character.combatStats.fireAffinityAptitude?.tier ?? -1 },
    { policyKey: 'minimumEarthAffinityAptitudeTier', label: '土元素亲和资质', actual: character.combatStats.earthAffinityAptitude?.tier ?? -1 },
    { policyKey: 'minimumWindAffinityAptitudeTier', label: '风元素亲和资质', actual: character.combatStats.windAffinityAptitude?.tier ?? -1 },
    { policyKey: 'minimumThunderAffinityAptitudeTier', label: '雷元素亲和资质', actual: character.combatStats.thunderAffinityAptitude?.tier ?? -1 },
  ];
  for (const gate of statGates) {
    const required = policy[gate.policyKey];
    if (typeof required === 'number' && gate.actual < required) {
      const realm = gate.label.endsWith('等阶');
      return { ok: false, reason: `${gate.label}不足：至少需要 ${required} ${realm ? '阶' : '阶资质'}。`, applicationFee: fee };
    }
  }

  // PRE-06 career admission is deliberately independent from the legacy
  // requiredProfessionCategory skill gate below. A profession is read from the
  // Character.professions contract list; Character.skills alone cannot satisfy
  // this gate. Modern contracts additionally prove their linked ability by ID.
  if (policy.requiredAdmissionProfessionCategory) {
    const requiredCategory = policy.requiredAdmissionProfessionCategory;
    const requiredSubCategory = policy.requiredAdmissionProfessionSubCategory;
    const requiredTier = policy.minimumAdmissionProfessionTier ?? 1;
    const professionMatches = (character.professions || []).some(profession => {
      if (!profession || profession.contractStatus === 'terminated'
        || profession.contractStatus !== undefined && profession.contractStatus !== 'active') return false;
      if (profession.type !== (requiredCategory === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION)) return false;
      if (!Number.isInteger(profession.tier) || profession.tier < requiredTier
        || profession.tier > (ABILITY_CATEGORY_CATALOG.find(row => row.id === requiredCategory)?.maxTier ?? 12)) return false;
      if (profession.linkedSkillCategory !== undefined && profession.linkedSkillCategory !== requiredCategory) return false;
      let linkedSkill: ProfessionSkillProjection | undefined;
      if (profession.linkedSkillId !== undefined) {
        const linkedMatches = (character.skills || []).filter(skill => skill.id === profession.linkedSkillId);
        if (linkedMatches.length !== 1) return false;
        linkedSkill = linkedMatches[0] as ProfessionSkillProjection;
        if (!isProfessionLinkedToSkill(profession, linkedSkill)) return false;
      } else if (profession.linkedSkillCategory !== undefined || profession.linkedSkillSubCategory !== undefined) {
        // Partial modern provenance is not a safe identity link.
        return false;
      }
      const actualSubCategory = profession.linkedSkillSubCategory ?? linkedSkill?.subCategory;
      if (requiredSubCategory && actualSubCategory !== requiredSubCategory) return false;
      return true;
    });
    if (!professionMatches) {
      const profession = ABILITY_CATEGORY_CATALOG.find(row => row.id === requiredCategory);
      return {
        ok: false,
        reason: `职业准入资格不足：需要有效的${profession?.label || requiredCategory}${requiredSubCategory ? `（${requiredSubCategory}）` : ''}职业记录，职业等阶至少 ${requiredTier} 阶。`,
        applicationFee: fee,
      };
    }
  }

  // Keep the legacy organization-type admission rules intact. They remain
  // additional rules and retain their existing qualificationMode semantics.
  const minimumCultivation = policy.minimumCultivationTier ?? (type === 'sect' || type === 'association' ? Math.max(1, organizationRank - 2) : 0);
  const cultivationQualified = character.combatStats.cultivationLevel.tier >= minimumCultivation;
  if (policy.requiredProfessionCategory) {
    const requiredTier = Math.max(1, policy.minimumProfessionTier ?? organizationRank - 1);
    const professionQualified = character.skills.some(skill => {
      const ability = skill as AbilityRecord;
      const categoryDefinition = ABILITY_CATEGORY_CATALOG.find(row => row.id === policy.requiredProfessionCategory);
      return ability.category === policy.requiredProfessionCategory
        && (!policy.requiredProfessionSubCategory || ability.subCategory === policy.requiredProfessionSubCategory)
        && ability.tier >= requiredTier && ability.tier <= (categoryDefinition?.maxTier ?? 12)
        && skill.type === (policy.requiredProfessionCategory === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION)
        && (!categoryDefinition?.requiresCultivation || character.combatStats.cultivationLevel.tier >= ability.tier);
    });
    if (minimumCultivation > 0 && policy.qualificationMode === 'any') {
      if (!cultivationQualified && !professionQualified) {
        return { ok: false, reason: `该组织要求至少满足一项：修为 ${minimumCultivation} 阶，或 ${policy.requiredProfessionCategory} 职业技能 ${requiredTier} 阶。`, applicationFee: fee };
      }
    } else {
      if (!cultivationQualified) return { ok: false, reason: `修为门槛不足：该组织至少要求 ${minimumCultivation} 阶。`, applicationFee: fee };
      if (!professionQualified) return { ok: false, reason: `职业能力门槛不足：需要 ${policy.requiredProfessionCategory} 至少 ${requiredTier} 阶。`, applicationFee: fee };
    }
  } else if (!cultivationQualified) {
    return { ok: false, reason: `修为门槛不足：该组织至少要求 ${minimumCultivation} 阶。`, applicationFee: fee };
  } else if (type === 'company' || type === 'research_institute' || type === 'government') {
    const requiredTier = Math.max(1, organizationRank - 3);
    const hasEligibleSkill = character.skills.some(skill => {
      const ability = skill as AbilityRecord;
      const category = ABILITY_CATEGORY_CATALOG.find(row => row.id === ability.category);
      return (ability.category === 'life_profession' || ability.category === 'cultivation_profession')
        && !!category && ability.tier >= requiredTier && ability.tier <= category.maxTier
        && skill.type === (ability.category === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION)
        && (!category.requiresCultivation || character.combatStats.cultivationLevel.tier >= ability.tier);
    });
    if (!hasEligibleSkill) return { ok: false, reason: `组织招收门槛不足：需要至少 ${requiredTier} 阶相关生活/专业技能。`, applicationFee: fee };
  } else if (type === 'association') {
    const hasEligibleProfession = character.skills.some(skill => {
      const ability = skill as AbilityRecord;
      const category = ABILITY_CATEGORY_CATALOG.find(row => row.id === ability.category);
      return ability.category === 'cultivation_profession' && !!category
        && ability.tier >= Math.max(1, organizationRank - 2) && ability.tier <= category.maxTier
        && skill.type === SkillType.CULTIVATION && character.combatStats.cultivationLevel.tier >= ability.tier;
    });
    if (!hasEligibleProfession && !cultivationQualified) {
      return { ok: false, reason: `协会等级门槛不足：需要对应职业技能或至少 ${minimumCultivation} 阶修为。`, applicationFee: fee };
    }
  }
  return { ok: true, reason: `满足${faction.name}的申请条件，已通过资格审核。`, applicationFee: fee };
}

export function resolveFactionStudy(input: {
  character: Character;
  faction: Faction;
  offer: FactionLearningOffer;
  currentYear: number;
  currentYearUsedTier: number;
  existing?: AbilityRecord;
  isNpc?: boolean;
}): FactionStudyResult {
  const { character, faction, offer, currentYear, currentYearUsedTier, existing, isNpc = false } = input;
  if (!Number.isSafeInteger(currentYear) || currentYear < 0 || !Number.isSafeInteger(currentYearUsedTier) || currentYearUsedTier < 0 || currentYearUsedTier > 12) {
    return { ok: false, reason: '年度课程记录损坏，已拒绝继续学习以避免绕过或污染年度额度。', studyDays: 0, annualStudyTierUsed: 0 };
  }
  const offerErrors = validateFactionLearningOffer(offer);
  if (offerErrors.length) return { ok: false, reason: offerErrors.join(' '), studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  if (character.lifeStatus === 'deceased') return { ok: false, reason: '角色已故，不能参加课程。', studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  const dualOffer = offer.dualCultivation === true || offer.subCategory === '双修'
    || offer.effectProfile?.techniqueEffectKind === 'dualCultivation';
  const femaleOnlyOffer = offer.femaleOnly === true || dualOffer;
  const femaleNpcOnlyOffer = offer.femaleNpcOnly === true || dualOffer;
  if (femaleOnlyOffer && !isFemaleGenderLabel(character.gender)) {
    return { ok: false, reason: '该功法为女性专属，男性角色不能学习。', studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  }
  if (femaleNpcOnlyOffer && (!isNpc || !isFemaleGenderLabel(character.gender))) {
    return { ok: false, reason: '该双修/女性 NPC 专属功法仅限女性 NPC 学习。', studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  }
  const enrolled = (faction.enrollments || []).some(row => row.characterId === character.characterId);
  if (!enrolled) return { ok: false, reason: '必须先申请并加入该组织，才能学习其课程。', studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  const category = ABILITY_CATEGORY_CATALOG.find(row => row.id === offer.category);
  if (!category) return { ok: false, reason: '课程能力类别不存在。', studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  const techniqueOffer = ['technique', 'spirit_technique', 'secret_art'].includes(offer.category);
  const enlightenmentRequirement = offer.minimumEnlightenmentTier ?? (techniqueOffer ? 0 : offer.tier);
  if (character.combatStats.enlightenment.tier < enlightenmentRequirement) {
    return { ok: false, reason: `悟性不足：该课程明确要求至少 ${enlightenmentRequirement} 阶悟性。`, studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  }
  const categoryRequiresCultivation = !!category?.requiresCultivation;
  const implicitCultivationRequirement = categoryRequiresCultivation || offer.requiresCultivation
    ? (techniqueOffer ? 1 : offer.tier) : 0;
  const cultivationRequirement = Math.max(implicitCultivationRequirement, offer.minimumCultivationTier || 0);
  if (character.combatStats.cultivationLevel.tier < cultivationRequirement) return { ok: false, reason: `修为不足：该课程要求至少 ${cultivationRequirement} 阶。`, studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  if (offer.minimumAptitudeTier) {
    const aptitudeTiers = [character.combatStats.cultivationAptitude, character.combatStats.spiritAptitude,
      character.combatStats.enlightenmentAptitude, character.combatStats.strengthAptitude, character.combatStats.agilityAptitude,
      character.combatStats.constitutionAptitude, character.combatStats.goldAffinityAptitude, character.combatStats.woodAffinityAptitude,
      character.combatStats.waterAffinityAptitude, character.combatStats.fireAffinityAptitude, character.combatStats.earthAffinityAptitude,
      character.combatStats.windAffinityAptitude, character.combatStats.thunderAffinityAptitude];
    if (!aptitudeTiers.some(value => value.tier >= offer.minimumAptitudeTier!)) return { ok: false, reason: `资质不足：至少一项资质达到 ${offer.minimumAptitudeTier} 阶。`, studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  }
  if (offer.minimumCultivationTier && character.combatStats.cultivationLevel.tier < offer.minimumCultivationTier) {
    return { ok: false, reason: `修为不足：本课程额外要求至少 ${offer.minimumCultivationTier} 阶修为。`, studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  }
  if (offer.elementalAffinity?.length) {
    const affinityStats: Record<string, { tier: number }> = {
      '金': character.combatStats.goldAffinityAptitude, '木': character.combatStats.woodAffinityAptitude,
      '水': character.combatStats.waterAffinityAptitude, '火': character.combatStats.fireAffinityAptitude,
      '土': character.combatStats.earthAffinityAptitude, '风': character.combatStats.windAffinityAptitude,
      '雷': character.combatStats.thunderAffinityAptitude,
    };
    if (!offer.elementalAffinity.some(element => affinityStats[element]?.tier >= 2)) {
      return { ok: false, reason: `元素亲和不足：需要至少一项匹配元素达到二阶（${offer.elementalAffinity.join('、')}）。`, studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
    }
  }
  if (offer.prerequisiteAbilityIds?.length) {
    const masteredIds = new Set((character.skills || []).map(skill => skill.id));
    const missing = offer.prerequisiteAbilityIds.filter(id => !masteredIds.has(id));
    if (missing.length) return { ok: false, reason: `缺少课程前置能力：${missing.join('、')}。`, studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  }
  if (offer.requiredProfessionCategory) {
    const requiredProfessionTier = Math.max(1, offer.minimumProfessionTier || (techniqueOffer ? 1 : offer.tier));
    const requiredProfession = ABILITY_CATEGORY_CATALOG.find(row => row.id === offer.requiredProfessionCategory);
    const eligible = character.skills.some(skill => {
      const ability = skill as AbilityRecord;
      if (ability.category !== offer.requiredProfessionCategory || skill.tier < requiredProfessionTier
        || skill.tier > (requiredProfession?.maxTier ?? 12)) return false;
      if (skill.type !== (offer.requiredProfessionCategory === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION)) return false;
      if (requiredProfession?.requiresCultivation && character.combatStats.cultivationLevel.tier < skill.tier) return false;
      return true;
    });
    if (!eligible) return { ok: false, reason: `缺少 ${offer.requiredProfessionCategory} ${requiredProfessionTier} 阶有效职业能力。`, studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  }
  if (existing && compareAbilityMastery(existing, {
    tier: offer.tier, potentialTier: techniqueOffer ? offer.tier : undefined, qualityTier: offer.qualityTier,
  }) <= 0) {
    return { ok: false, reason: '已经掌握同等或更高等阶、品质的能力，无需重复学习。', studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  }
  const annualCap = Math.max(0, character.combatStats.enlightenment.tier);
  const nextUsed = currentYearUsedTier + offer.tier;
  if (nextUsed > annualCap) return { ok: false, reason: `本年度课程总等阶预算不足：已用 ${currentYearUsedTier}，本课程需 ${offer.tier}，年度上限为当前悟性 ${annualCap}。`, studyDays: 0, annualStudyTierUsed: currentYearUsedTier };
  return { ok: true, reason: '课程条件验证通过。', studyDays: offer.tier, annualStudyTierUsed: nextUsed };
}

/** Infer a safe organization profile for legacy generated factions. */
export function inferFactionOrganizationType(name: string): NonNullable<Faction['organizationType']> {
  if (/高中|中学|附中/u.test(name)) return 'high_school';
  if (/大学|学院|学府/u.test(name)) return 'university';
  if (/宗门|宗派/u.test(name)) return 'sect';
  if (/协会|学会/u.test(name)) return 'association';
  if (/研究院|研究所/u.test(name)) return 'research_institute';
  if (/政府|行政|管理局|委员会/u.test(name)) return 'government';
  if (/公司|集团|企业|工作室/u.test(name)) return 'company';
  return 'general';
}

/** Create organization-specific vocational/education course tracks. Cultivation methods live in techniqueOffers. */
export function createDefaultFactionLearningOffers(input: { idPrefix: string; organizationType: Faction['organizationType']; factionName: string; factionDescription?: string }): FactionLearningOffer[] {
  const context = `${input.factionName} ${input.factionDescription || ''}`;
  let category: AbilityCategory = 'life_profession';
  let subCategory = '经营与管理';
  let title = '组织运营与管理';
  if (/丹药|炼丹|药剂|医药|制药/u.test(context)) { category = 'cultivation_profession'; subCategory = '药剂研发'; title = '药剂研发与配方实务'; }
  else if (/机甲/u.test(context)) { category = 'cultivation_profession'; subCategory = '机甲设计'; title = '机甲设计与维护'; }
  else if (/炼器|法器|铸造/u.test(context)) { category = 'cultivation_profession'; subCategory = '装备制造'; title = '法器装备制造与维护'; }
  else if (/阵法|符箓|结界/u.test(context)) { category = 'cultivation_profession'; subCategory = '能量阵列设计'; title = '阵法与能量阵列设计'; }
  else if (/材料|矿石|金属|晶体/u.test(context)) { category = 'cultivation_profession'; subCategory = '材料鉴定'; title = '材料鉴定与应用'; }
  else if (/舰队|航运/u.test(context)) { category = 'cultivation_profession'; subCategory = '舰队指挥'; title = '舰队指挥与调度'; }
  else if (/飞舰|飞船|宇宙舰/u.test(context)) { category = 'cultivation_profession'; subCategory = '宇宙飞舰设计'; title = '飞舰设计与维护'; }
  else if (/金融|投资|银行|证券|财务/u.test(context)) { subCategory = '金融投资'; title = '金融分析与投资实务'; }
  else if (/法务|法律|律所|司法/u.test(context)) { subCategory = '法律服务'; title = '法律服务与合规'; }
  else if (/科技|软件|网络|信息|计算机/u.test(context)) { subCategory = '计算机与信息技术'; title = '信息技术与系统开发'; }
  else if (/制造|工厂|机械|装备|工程/u.test(context)) { subCategory = '制造与工艺'; title = '制造工艺与质量管理'; }
  else if (/教育|学院|大学|学校|学府/u.test(context)) { subCategory = '学术与教育'; title = '教学与研究方法'; }
  else if (/贸易|商会|物流|供应链/u.test(context)) { subCategory = '商业与贸易'; title = '商业贸易与供应链'; }
  else if (/建筑|地产|维修/u.test(context)) { subCategory = '建筑与维修'; title = '工程建设与维护'; }
  if (input.organizationType === 'government') { category = 'life_profession'; subCategory = '法律服务'; title = '公共治理与法规实务'; }
  if (input.organizationType === 'research_institute' && category === 'life_profession') { category = 'cultivation_profession'; subCategory = '医学研究'; title = '专业研究方法与实验实务'; }
  if (input.organizationType === 'university' || input.organizationType === 'high_school') { category = 'life_profession'; subCategory = '学术与教育'; title = '专业基础与研究方法'; }
  if (input.organizationType === 'sect' && category === 'life_profession') { subCategory = /炼器|铸造/u.test(context) ? '制造与工艺' : /医|药|灵植/u.test(context) ? '医疗与护理' : '学术与教育'; title = /炼器|铸造/u.test(context) ? '宗门器作与维护' : /医|药|灵植/u.test(context) ? '灵植药理与医护' : '宗门典籍研读与教务'; }
  const abilityId = `${input.idPrefix}:ability:course:${category}:${subCategory}`;
  const base: FactionLearningOffer = { id: `${input.idPrefix}:course:${category}:${subCategory}:foundation`, abilityId,
    name: `${input.factionName}·${title}`, description: `结合组织背景设置的专业课程。${(input.factionDescription || '围绕组织的核心业务与传承开展教学。').slice(0, 180)}`,
    category, subCategory, tier: 1, qualityTier: 1, tuition: 0, requiresCultivation: !!ABILITY_CATEGORY_CATALOG.find(row => row.id === category)?.requiresCultivation,
    resourceCost: 1, cooldownHours: 0 };
  return [base,
    { ...base, id: `${base.id}:advanced`, name: `${base.name}·进阶`, tier: 2, qualityTier: 2, tuition: 2_000,
      minimumCultivationTier: base.requiresCultivation ? 2 : undefined, minimumAptitudeTier: 2 },
    { ...base, id: `${base.id}:advanced-3`, name: `${base.name}·高阶`, tier: 3, qualityTier: 3, tuition: 12_000,
      minimumCultivationTier: base.requiresCultivation ? 3 : undefined, minimumAptitudeTier: 3 }];
}



export function isCultivationWorldContext(input: { powerSystemName?: string; worldRules?: string }): boolean {
  const context = `${input.powerSystemName || ''} ${input.worldRules || ''}`;
  if (/无修炼|不含修炼|无修仙|不含修仙|无武道|不允许修炼/u.test(context)) return false;
  return /修仙|修行|修炼|高武|武道|仙侠|修真/u.test(context);
}

/** Multiple operational cultivation lineages generated from faction lore. */
export function createDefaultFactionTechniqueOffers(input: { idPrefix: string; organizationType?: Faction['organizationType']; factionName: string; factionDescription?: string; factionTier?: number; forceCultivation?: boolean }): FactionLearningOffer[] {
  const context = `${input.factionName} ${input.factionDescription || ''}`;
  if (!input.forceCultivation && input.organizationType !== 'sect' && !/宗门|宗派|道场|修行|修炼|武道|剑道|功法|心法|念力/u.test(context)) return [];
  const element = /雷/u.test(context) ? '雷' : /火|炎|焰/u.test(context) ? '火' : /冰|寒|霜|水/u.test(context) ? '水' : /风|云|空/u.test(context) ? '风' : /金|剑|锋/u.test(context) ? '金' : /木|青木/u.test(context) ? '木' : /土|山|岩/u.test(context) ? '土' : '本源';
  const discipline = /剑/u.test(context) ? '剑' : /刀/u.test(context) ? '刀' : /枪/u.test(context) ? '枪' : /拳|掌/u.test(context) ? '拳掌' : '道';
  const baseTier = Math.max(1, Math.min(3, Math.ceil(Math.max(1, Math.min(12, Number(input.factionTier) || 1)) / 4)));
  const baseQuality = Math.max(1, Math.min(5, Math.ceil(Math.max(1, Math.min(12, Number(input.factionTier) || 1)) / 3)));
  const affinity = [element === '本源' ? '土' : element] as any;
  const rows: Array<{ key: string; title: string; description: string; category: AbilityCategory; sub: string; tier: number; quality: number; damageMode?: 'physical' | 'energy' | 'dual'; combatChannel?: string; }> = [
    { key: 'core', title: `${input.factionName}·${element}${discipline}主修心诀`, description: '以稳定运转和持续积累为核心的主修心法，可提高修为 EP 的时间成长效率。', category: 'technique', sub: '主修心法', tier: baseTier, quality: Math.max(2, baseQuality) },
    { key: 'aux', title: `${element}元辅助篇`, description: '常见辅修功法，可与主修心法、精神修炼功法并行装备；该典籍默认提供增幅类效果，具体增益按功法等阶、品质与熟练度确定性计算。', category: 'technique', sub: '辅助功法', tier: baseTier, quality: baseQuality },
    { key: 'body', title: `${element}脉护身诀`, description: '通过规范的防御架构提高角色外在防护能力。', category: 'technique', sub: '防御', tier: baseTier, quality: baseQuality },
    { key: 'movement', title: `${element}影${discipline}身法`, description: '通过步法、身形控制和时机训练提高战斗闪避表现。', category: 'technique', sub: '身法', tier: baseTier, quality: baseQuality },
    { key: 'combat', title: `${element}${discipline}攻式`, description: '基于组织传承的定向攻击技法，按现有战斗规则结算攻击通道。', category: 'technique', sub: '杀法', tier: baseTier, quality: baseQuality, damageMode: 'energy', combatChannel: 'elemental_energy' },
    { key: 'spirit-core', title: `${element}识念修习篇`, description: '以专注、感知和精神训练为核心，可提高精神 EP 的时间成长效率。', category: 'spirit_technique', sub: '精神修炼', tier: baseTier, quality: baseQuality },
    { key: 'spirit-attack', title: '定念攻心式', description: '以精神通道形成的攻击技法，按现有精神伤害规则结算。', category: 'spirit_technique', sub: '精神攻击', tier: baseTier, quality: baseQuality, combatChannel: 'mental' },
    { key: 'spirit-defense', title: '凝神守意篇', description: '通过精神防护训练提高内在防御表现。', category: 'spirit_technique', sub: '精神防御', tier: baseTier, quality: baseQuality },
  ];
  return rows.map(row => {
    const effectProfile = createTechniqueEffectProfile({ category: row.category, subCategory: row.sub, tier: row.tier, qualityTier: row.quality, combatChannel: row.combatChannel });
    return {
      id: `${input.idPrefix}:technique:${row.key}`,
      abilityId: `${input.idPrefix}:ability:technique:${row.key}`,
      name: assertWorldTextAllowed(row.title, '势力功法名称'),
      description: assertWorldTextAllowed(`${row.description} 势力传承：${input.factionName}。势力背景：${(input.factionDescription || '依照本组织的基础传承体系设定。').slice(0, 120)}`, '势力功法说明'),
      category: row.category, subCategory: row.sub, tier: row.tier, qualityTier: row.quality,
      tuition: 0, requiresCultivation: true, minimumCultivationTier: row.tier, minimumAptitudeTier: 1,
      resourceCost: row.tier * 2, cooldownHours: 0, effectProfile,
      ...(row.damageMode ? { damageMode: row.damageMode, elementalAffinity: affinity } : {}),
    };
  });
}
