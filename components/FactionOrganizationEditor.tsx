import React, { useEffect, useMemo, useState } from 'react';
import type { Character, Faction } from '../types';
import type { FactionMembershipPolicy, FactionMembershipProgramKind } from '../domain/factionMembershipRules';
import { createDefaultFactionMembershipPolicy } from '../domain/factionMembershipRules';
import '../domain/v416ModelExtensions';
import type { FactionAdmissionPolicy, FactionLearningOffer } from '../domain/v213ModelExtensions';
import type { FactionJobOpening } from '../domain/v215ModelExtensions';
import { resolveCurrentProfessionJobProfileCatalogV1 } from '../domain/professionJobProfileLibrary';
import { ABILITY_CATEGORY_CATALOG, ELEMENTAL_AFFINITIES, type AbilityCategory, type ElementalAffinity } from '../domain/abilityCatalog';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';
import { createTechniqueEffectProfile, isTechniqueRuntimeSupported, type TechniqueEffectKind } from '../domain/techniqueRules';
import { createFactionOfferFromTechniqueDefinition } from '../domain/factionAcademyRules';
import type { TechniqueDefinitionRecord } from '../domain/techniqueLibraryRules';
import TechniqueLibraryPanel from './TechniqueLibraryPanel';
import { createDefaultFactionAdmissionPolicy, splitLegacyFactionCatalogs } from '../domain/factionAcademyRules';
import { deriveFactionRosterLayers, type FactionRoleKind } from '../domain/factionIdentityRules';
import { cloneFactionPositionPolicy, createDefaultFactionPositionPolicy, type FactionPositionPolicy, type FactionPositionRoleKind, type FactionPositionTier } from '../domain/factionPositionRules';
import { cloneFactionOrganizationStructure, createDefaultFactionOrganizationStructure, type FactionOrganizationControlMode, type FactionOrganizationNodeKind } from '../domain/factionOrganizationStructureRules';
import '../domain/v430ModelExtensions';
import '../domain/v427ModelExtensions';
import { saveFactionOrganization, activateFactionJobProfileForVacancy, assignExistingCharacterRole, removeFactionRoleAssignment, generateFactionMember, expelFactionMember } from '../services/factionIdentityService';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';
import { allWorldFactions } from '../domain/worldTerritory';

const roleOptions: Array<{ value: Exclude<FactionRoleKind, 'employee'>; label: string }> = [
  { value: 'member', label: '普通成员' }, { value: 'owner', label: '所有者' },
  { value: 'controller', label: '掌控人' }, { value: 'manager', label: '主管/经理' }, { value: 'supervisor', label: '主管' },
  { value: 'executive', label: '管理层' }, { value: 'custom', label: '自定义身份' },
];

const fieldClass = 'w-full rounded border border-gray-600 bg-gray-950 px-2 py-2 text-sm text-white';

const MEMBERSHIP_PROGRAM_OPTIONS: Array<{ value: FactionMembershipProgramKind; label: string }> = [
  { value: 'school-student', label: '学校学员' },
  { value: 'sect-member', label: '宗门成员' },
  { value: 'commercial-subscriber', label: '商业订阅会员' },
  { value: 'association-member', label: '协会成员' },
  { value: 'party-member', label: '政党/政府成员' },
  { value: 'generic-member', label: '通用组织成员' },
];

function cloneMembershipPolicy(policy: FactionMembershipPolicy): FactionMembershipPolicy {
  return {
    ...policy,
    attendanceSources: [...(policy.attendanceSources || [])],
    tiers: policy.tiers.map(row => ({
      ...row,
      allOf: { ...row.allOf },
      anyOf: row.anyOf.map(group => ({ ...group })),
    })),
  };
}


const FactionOrganizationEditor: React.FC<{
  faction: Faction;
  onClose: () => void;
  onSaved: () => void;
}> = ({ faction, onClose, onSaved }) => {
  const [name, setName] = useState(faction.name);
  const [tier, setTier] = useState(faction.tier);
  const [description, setDescription] = useState(faction.description || '');
  const [admissionPolicy, setAdmissionPolicy] = useState<FactionAdmissionPolicy>(() => faction.admissionPolicy || createDefaultFactionAdmissionPolicy({ organizationType: faction.organizationType || 'general', factionName: faction.name || '组织', tier: faction.tier || 1, administrativeLevel: faction.administrativeLevel || 3 }));
  // Missing membershipPolicy means a pre-V416 save: preserve legacy application behavior
  // until the designer explicitly configures the optional B-layer membership program.
  const [membershipPolicy, setMembershipPolicy] = useState<FactionMembershipPolicy | null>(() =>
    faction.membershipPolicy ? cloneMembershipPolicy(faction.membershipPolicy) : null);
  const [positionPolicy, setPositionPolicy] = useState<FactionPositionPolicy | null>(() =>
    faction.positionPolicy ? cloneFactionPositionPolicy(faction.positionPolicy) : null);
  const [organizationStructure, setOrganizationStructure] = useState(() =>
    faction.organizationStructure ? cloneFactionOrganizationStructure(faction.organizationStructure) : null);
  
  const [ownerId, setOwnerId] = useState(faction.ownerCharacterId || '');
  const [controllerId, setControllerId] = useState(faction.controllerCharacterId || faction.leaderCharacterId || '');
  const [offers, setOffers] = useState<FactionLearningOffer[]>(() => splitLegacyFactionCatalogs(faction).learningOffers.map(row => ({ ...row })));
  const [techniques, setTechniques] = useState<FactionLearningOffer[]>(() => splitLegacyFactionCatalogs(faction).techniqueOffers.map(row => ({ ...row })));
  const [jobOpenings, setJobOpenings] = useState<FactionJobOpening[]>(() => (faction.jobOpenings || []).map(row => ({ ...row })));  
  const [personName, setPersonName] = useState('');
  const [personGender, setPersonGender] = useState('男性');
  const [personRole, setPersonRole] = useState<Exclude<FactionRoleKind, 'employee'>>('member');
  const [personTitle, setPersonTitle] = useState('成员');
  const [personContext, setPersonContext] = useState('');
  const [existingPersonId, setExistingPersonId] = useState('');
  const [existingRole, setExistingRole] = useState<Exclude<FactionRoleKind, 'employee'>>('manager');
  const [existingTitle, setExistingTitle] = useState('主管');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [expelTarget, setExpelTarget] = useState<{ id: string; name: string } | null>(null);
  const [isTechniqueLibraryVisible, setIsTechniqueLibraryVisible] = useState(false);
  const characterVersion = useCharacterStore(state => state.version);
  const countries = useWorldStore(state => state.countries);
  const professionDefinitionLibrary = useWorldStore(state => state.professionDefinitionLibrary);
  const professionJobProfileLibrary = useWorldStore(state => state.professionJobProfileLibrary);
  const jobProfileOptions = useMemo(() => {
    if (!professionDefinitionLibrary || !professionJobProfileLibrary) return [];
    try {
      const current = resolveCurrentProfessionJobProfileCatalogV1(
        professionJobProfileLibrary, professionDefinitionLibrary, { includeRetired: false },
      );
      const pinned = (jobOpenings || []).flatMap(opening => {
        if (!opening.professionJobProfileId || !Number.isSafeInteger(opening.professionJobProfileVersion)) return [];
        const record = professionJobProfileLibrary.records.find(row =>
          row.definition.id === opening.professionJobProfileId
          && row.definition.definitionVersion === opening.professionJobProfileVersion);
        return record ? [record.definition] : [];
      });
      const byVersion = new Map<string, (typeof current)[number]>();
      [...current, ...pinned].forEach(row => byVersion.set(row.id + '@' + row.definitionVersion, row));
      return [...byVersion.values()].sort((a, b) =>
        a.displayName.localeCompare(b.displayName, 'zh-Hans') || a.id.localeCompare(b.id)
        || a.definitionVersion - b.definitionVersion);
    } catch {
      return [];
    }
  }, [professionDefinitionLibrary, professionJobProfileLibrary, jobOpenings]);
  const characters = useMemo(() => useCharacterStore.getState().getAllCharacters(), [characterVersion]);
  const selectableCharacters = useMemo(() => [...characters].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans')), [characters]);
  const liveFaction = useMemo(() => allWorldFactions(countries || []).find(row => row.id === faction.id) || faction, [countries, faction.id]);
  const liveRosterLayers = useMemo(() => deriveFactionRosterLayers(liveFaction, characters), [liveFaction, characters]);

  useEffect(() => {
    setName(faction.name); setTier(faction.tier); setDescription(faction.description || '');
    setAdmissionPolicy(faction.admissionPolicy ? { ...faction.admissionPolicy } : createDefaultFactionAdmissionPolicy({ organizationType: faction.organizationType || 'general', factionName: faction.name || '组织', tier: faction.tier || 1, administrativeLevel: faction.administrativeLevel || 3 }));
    setMembershipPolicy(faction.membershipPolicy ? cloneMembershipPolicy(faction.membershipPolicy) : null);
    setPositionPolicy(faction.positionPolicy ? cloneFactionPositionPolicy(faction.positionPolicy) : null);
    setOrganizationStructure(faction.organizationStructure ? cloneFactionOrganizationStructure(faction.organizationStructure) : null);
    const rawOwner = typeof (faction as any).owner === 'string' ? (faction as any).owner.trim() : '';
    const rawController = typeof (faction as any).controller === 'string' ? (faction as any).controller.trim() : '';
    const legacyOwnerMatches = rawOwner && !faction.ownerCharacterId ? characters.filter(character => character.name.trim() === rawOwner) : [];
    const legacyControllerMatches = rawController && !faction.controllerCharacterId ? characters.filter(character => character.name.trim() === rawController) : [];
    setOwnerId(faction.ownerCharacterId || (legacyOwnerMatches.length === 1 ? legacyOwnerMatches[0].characterId || '' : ''));
    const legacyLeaderMatches = faction.leader && !faction.controllerCharacterId && !faction.leaderCharacterId
      ? characters.filter(character => character.name.trim() === faction.leader.trim()) : [];
    setControllerId(faction.controllerCharacterId || faction.leaderCharacterId || faction.roleAssignments?.find(row => row.roleKind === 'leader')?.characterId || (legacyControllerMatches.length === 1 ? legacyControllerMatches[0].characterId || '' : '') || (legacyLeaderMatches.length === 1 ? legacyLeaderMatches[0].characterId || '' : ''));
    const split = splitLegacyFactionCatalogs(faction); setOffers(split.learningOffers.map(row => ({ ...row }))); setTechniques(split.techniqueOffers.map(row => ({ ...row }))); setJobOpenings((faction.jobOpenings || []).map(row => ({ ...row })));  
  }, [faction.id, faction.name, faction.tier, faction.description, faction.leader, faction.learningOffers, faction.leaderCharacterId, faction.techniqueOffers, faction.jobOpenings, faction.ownerCharacterId, faction.controllerCharacterId, (faction as any).owner, (faction as any).controller, faction.admissionPolicy, faction.membershipPolicy, faction.organizationType, faction.administrativeLevel]);

  const run = async (label: string, operation: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setMessage(`${label}处理中…`);
    try { await operation(); setMessage(`${label}完成。`); onSaved(); }
    catch (error) { setMessage(error instanceof Error ? error.message : `${label}失败。`); }
    finally { setBusy(false); }
  };

  const updateAdmissionNumber = (key: keyof FactionAdmissionPolicy, raw: string) => {
    setAdmissionPolicy(current => {
      const next: FactionAdmissionPolicy = { ...current };
      if (!raw.trim()) delete (next as Record<string, unknown>)[key as string];
      else (next as Record<string, unknown>)[key as string] = Number(raw);
      return next;
    });
  };
  const admissionNumberField = (key: keyof FactionAdmissionPolicy, label: string, min: number, max: number, step = 1) => (
    <label className="text-xs text-gray-400">{label}
      <input className={fieldClass} type="number" min={min} max={max} step={step}
        value={typeof admissionPolicy[key] === 'number' ? String(admissionPolicy[key]) : ''}
        onChange={event => updateAdmissionNumber(key, event.target.value)} />
    </label>
  );
  const ageMode = admissionPolicy.ageRestrictionMode || 'default';
  const femaleOnlyAdmission = admissionPolicy.genderRestriction === 'female';
  const admissionProfessionCategory = admissionPolicy.requiredAdmissionProfessionCategory;
  const admissionProfessionDefinition = ABILITY_CATEGORY_CATALOG.find(row => row.id === admissionProfessionCategory);
  const admissionProfessionSubCategories = admissionProfessionDefinition?.subCategories.filter(value => {
    try { assertWorldTextAllowed(value, '职业准入专业方向'); return true; }
    catch { return false; }
  }) || [];

  const save = () => run('势力编辑', async () => {
    await saveFactionOrganization({ factionId: faction.id, update: {
      name, tier: Number(tier), description,
      ownerCharacterId: ownerId || null, controllerCharacterId: controllerId || null,
      learningOffers: offers, techniqueOffers: techniques, jobOpenings, admissionPolicy,
      ...(membershipPolicy ? { membershipPolicy: cloneMembershipPolicy(membershipPolicy) } : {}),
      ...(positionPolicy ? { positionPolicy: cloneFactionPositionPolicy(positionPolicy) } : {}),
      ...(organizationStructure || faction.organizationStructure ? { organizationStructure: organizationStructure ? cloneFactionOrganizationStructure(organizationStructure) : null } : {}),
    } });
  });

  const updateOffer = (offerId: string, patch: Partial<FactionLearningOffer>) => {
    setOffers(rows => rows.map(row => row.id === offerId ? { ...row, ...patch } : row));
  };
  const addOffer = () => {
    const category = 'life_profession';
    const definition = ABILITY_CATEGORY_CATALOG.find(row => row.id === category)!;
    const id = `faction-offer:${faction.id}:${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    setOffers(rows => [...rows, { id, abilityId: id, name: '新建职业技能课程', description: `${faction.name}结合组织业务提供的自定义职业技能课程。`,
      category, subCategory: definition.subCategories[0], tier: 1, qualityTier: 1, tuition: 0,
      requiresCultivation: definition.requiresCultivation, resourceCost: 1, cooldownHours: 0 }]);
  };
  const addTechnique = () => setIsTechniqueLibraryVisible(true);
  const addTechniqueDefinition = (definition: TechniqueDefinitionRecord) => {
    try {
      if (techniques.some(row => row.definitionId === definition.definitionId
        && row.definitionVersion === definition.definitionVersion)) {
        throw new Error('该功法定义版本已在此势力目录中。');
      }
      const offer = createFactionOfferFromTechniqueDefinition({
        definition, factionId: faction.id, tuition: 0,
      });
      setTechniques(rows => [...rows, offer]);
      setMessage(`已从统一功法库添加 ${definition.name} v${definition.definitionVersion}。`);
      setIsTechniqueLibraryVisible(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };
  const updateTechnique = (offerId: string, patch: Partial<FactionLearningOffer>) => setTechniques(rows => rows.map(row => {
    if (row.id !== offerId) return row;
    const next = { ...row, ...patch };
    if (next.category === 'technique' && next.subCategory === '杀法') {
      next.damageMode = next.damageMode || 'energy';
      next.elementalAffinity = next.elementalAffinity?.length ? next.elementalAffinity : ['土'];
    }
    if (next.category === 'secret_art' && next.subCategory === '爆发绝招' && !next.effectProfile?.combatChannel) next.effectProfile = { ...next.effectProfile, combatChannel: 'pure_energy' };
    const combatChannel = next.category === 'spirit_technique' && next.subCategory === '精神攻击' ? 'mental'
      : next.category === 'technique' && next.subCategory === '杀法' ? (next.damageMode === 'physical' ? 'physical' : next.damageMode === 'dual' ? 'hybrid' : 'elemental_energy')
      : typeof next.effectProfile?.combatChannel === 'string' ? next.effectProfile.combatChannel : undefined;
    if (patch.category !== undefined || patch.subCategory !== undefined || patch.tier !== undefined || patch.qualityTier !== undefined || patch.damageMode !== undefined || patch.effectProfile !== undefined) {
      const techniqueEffectKind = next.category === 'technique' && next.subCategory === '辅助功法'
        ? (next.effectProfile?.techniqueEffectKind as TechniqueEffectKind | undefined) || 'amplification' : undefined;
      const runtime = createTechniqueEffectProfile({ category: next.category, subCategory: next.subCategory, tier: next.tier,
        qualityTier: next.qualityTier, combatChannel, techniqueEffectKind });
      const custom: Record<string, number | string | boolean> = {};
      if (next.category === 'secret_art' && next.subCategory === '延寿' && typeof next.effectProfile?.lifespanBonusDays === 'number') {
        custom.lifespanBonusDays = next.effectProfile.lifespanBonusDays;
      }
      if (next.category === 'secret_art' && next.subCategory === '爆发绝招' && typeof next.effectProfile?.combatChannel === 'string') {
        custom.combatChannel = next.effectProfile.combatChannel;
        if (typeof next.effectProfile.physicalRatio === 'number') custom.physicalRatio = next.effectProfile.physicalRatio;
        if (typeof next.effectProfile.energyRatio === 'number') custom.energyRatio = next.effectProfile.energyRatio;
      }
      if (combatChannel === 'hybrid') { custom.physicalRatio = 0.5; custom.energyRatio = 0.5; }
      next.effectProfile = { ...runtime, ...custom };
    }
    return next;
  }));
  const removeTechnique = (offerId: string) => {
    const target = techniques.find(row => row.id === offerId); if (!target) return;
    if ((liveFaction.libraryOffers || []).some(book => book.sourceOfferId === target.id || (!book.sourceOfferId && book.abilityId === target.abilityId))) { setMessage('该功法仍被典籍阁库存引用，请先下架并处理库存。'); return; }
    setTechniques(rows => rows.filter(row => row.id !== offerId));
  };
  const removeOffer = (offerId: string) => {
    const target = offers.find(row => row.id === offerId);
    if (!target) return;
    if ((liveFaction.libraryOffers || []).some(book => book.sourceOfferId === target.id || (!book.sourceOfferId && book.abilityId === target.abilityId))) {
      setMessage('该功法已关联典籍市场库存，请先处理对应典籍，再删除课程。'); return;
    }
    setOffers(rows => rows.filter(row => row.id !== offerId));
  };

  const createPerson = () => run('生成势力人物', async () => {
    const created = await generateFactionMember({ factionId: faction.id, name: personName, gender: personGender,
      roleKind: personRole, roleTitle: personTitle, contextNote: personContext });
    setPersonName(''); setPersonContext(''); setMessage(`已创建 ${created.name}，并写入「${personTitle}」身份及 CharacterId。`);
  });

  const assignExisting = () => run('添加现有人物身份', async () => {
    await assignExistingCharacterRole({ factionId: faction.id, characterId: existingPersonId, roleKind: existingRole, title: existingTitle });
    setMessage(`已添加组织身份：${existingTitle}。`);
  });
  const updatePositionPolicy = (patch: Partial<FactionPositionPolicy>) => setPositionPolicy(current => current
    ? { ...current, ...patch }
    : current);
  const updatePositionTierRule = (tier: FactionPositionTier, patch: Partial<FactionPositionPolicy['tiers'][number]>) => {
    setPositionPolicy(current => current ? {
      ...current,
      tiers: current.tiers.map(row => row.tier === tier ? { ...row, ...patch,
        ...(patch.allOf ? { allOf: { ...row.allOf, ...patch.allOf } } : {}) } : row),
    } : current);
  };
  const updatePositionStartingTier = (roleKind: FactionPositionRoleKind, tier: FactionPositionTier) => {
    setPositionPolicy(current => current ? {
      ...current,
      initialTierByRoleKind: { ...current.initialTierByRoleKind, [roleKind]: tier },
    } : current);
  };
  const organizationFactionOptions = allWorldFactions(useWorldStore.getState().countries || [])
    .filter(row => row.id !== faction.id)
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans'));
  const updateOrganizationStructure = (patch: Partial<NonNullable<typeof organizationStructure>>) =>
    setOrganizationStructure(current => current ? { ...current, ...patch } : current);
  const selectOrganizationNodeKind = (nodeKind: FactionOrganizationNodeKind) => {
    setOrganizationStructure(current => {
      const base = current || createDefaultFactionOrganizationStructure(nodeKind);
      const root = nodeKind === 'independent' || nodeKind === 'headquarters';
      const parentFactionId = root ? undefined : (base.parentFactionId || '');
      const controllerFactionIds = nodeKind === 'branch' && parentFactionId
        ? [...new Set([parentFactionId, ...base.controllerFactionIds])]
        : base.controllerFactionIds.filter(id => !root || id !== faction.id);
      return {
        ...base,
        nodeKind,
        ...(parentFactionId ? { parentFactionId } : root ? {} : { parentFactionId: '' }),
        controlMode: nodeKind === 'branch' && parentFactionId ? 'operational' : (controllerFactionIds.length ? base.controlMode : 'none'),
        controllerFactionIds,
        equityHoldings: nodeKind === 'branch' || nodeKind === 'division' ? [] : base.equityHoldings,
      };
    });
  };
  const selectOrganizationParent = (parentFactionId: string) => {
    setOrganizationStructure(current => {
      if (!current) return current;
      const controllers = current.nodeKind === 'branch'
        ? [...new Set([parentFactionId, ...current.controllerFactionIds].filter(Boolean))]
        : current.controllerFactionIds.filter(id => id !== faction.id);
      return {
        ...current,
        parentFactionId,
        ...(current.nodeKind === 'branch' ? { controlMode: parentFactionId ? 'operational' : 'none', controllerFactionIds: controllers } : {}),
      };
    });
  };
  const toggleOrganizationController = (controllerId: string, checked: boolean) => {
    setOrganizationStructure(current => {
      if (!current) return current;
      const ids = checked
        ? [...new Set([...current.controllerFactionIds, controllerId])]
        : current.controllerFactionIds.filter(id => id !== controllerId);
      if (current.nodeKind === 'branch' && current.parentFactionId && !ids.includes(current.parentFactionId)) {
        return current;
      }
      return { ...current, controllerFactionIds: ids, controlMode: ids.length ? (current.controlMode === 'none' ? 'shared' : current.controlMode) : 'none' };
    });
  };
  const addOrganizationEquityHolder = () => setOrganizationStructure(current => current
    ? { ...current, equityHoldings: [...current.equityHoldings, { holderKind: 'character', holderId: '', shareBasisPoints: 100 }] }
    : current);
  const updateOrganizationEquityHolder = (index: number, patch: Partial<NonNullable<typeof organizationStructure>['equityHoldings'][number]>) =>
    setOrganizationStructure(current => current ? {
      ...current,
      equityHoldings: current.equityHoldings.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row),
    } : current);
  const removeOrganizationEquityHolder = (index: number) => setOrganizationStructure(current => current
    ? { ...current, equityHoldings: current.equityHoldings.filter((_, rowIndex) => rowIndex !== index) }
    : current);

  return <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/80 p-3" onClick={onClose}>
    <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-xl border border-indigo-700 bg-gray-900 p-4 space-y-4" onClick={event => event.stopPropagation()}>
      <div className="flex items-center justify-between gap-2 border-b border-gray-700 pb-3">
        <div><h3 className="text-xl font-bold text-indigo-200">编辑势力 / 组织</h3><p className="text-xs text-gray-500">稳定 FactionId：{faction.id}</p></div>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-white text-2xl">×</button>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="text-xs text-gray-400">势力名称<input className={fieldClass} value={name} onChange={event => setName(event.target.value)} /></label>
        <label className="text-xs text-gray-400">势力等阶（1–12）<input className={fieldClass} type="number" min="1" max="12" value={tier} onChange={event => setTier(Number(event.target.value))} /></label>
        <label className="md:col-span-2 text-xs text-gray-400">势力简介<textarea className={fieldClass} rows={3} value={description} onChange={event => setDescription(event.target.value)} /></label>
        
        <label className="text-xs text-gray-400">所有者<select className={fieldClass} value={ownerId} onChange={event => setOwnerId(event.target.value)}><option value="">未指定</option>{selectableCharacters.map(row => <option key={row.characterId} value={row.characterId}>{row.name} · {row.characterId}</option>)}</select></label>
        <label className="text-xs text-gray-400 md:col-span-2">实际掌控人<select className={fieldClass} value={controllerId} onChange={event => setControllerId(event.target.value)}><option value="">未指定</option>{selectableCharacters.map(row => <option key={row.characterId} value={row.characterId}>{row.name} · {row.characterId}</option>)}</select></label>
      </section>

      <section className="space-y-3 border-t border-gray-700 pt-3">
        <div>
          <h4 className="font-semibold text-cyan-300">势力成员准入标准</h4>
          <p className="text-xs text-gray-500">这里设置的是申请加入的硬性条件；所有已填写的自定义条件均须同时满足。原有组织类型、修为和职业技能审核继续保留，不会被本节覆盖。</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          <label className="text-xs text-gray-400">性别限制
            <select className={fieldClass} value={admissionPolicy.genderRestriction || ''}
              onChange={event => setAdmissionPolicy(current => ({ ...current, genderRestriction: event.target.value ? event.target.value as 'male' | 'female' : undefined }))}>
              <option value="">不限性别</option><option value="female">仅女性</option><option value="male">仅男性</option>
            </select>
          </label>
          <label className="text-xs text-gray-400">年龄限制方式
            <select className={fieldClass} value={ageMode}
              onChange={event => setAdmissionPolicy(current => ({ ...current, ageRestrictionMode: event.target.value as FactionAdmissionPolicy['ageRestrictionMode'] }))}>
              <option value="default">按组织类型默认</option><option value="none">不限年龄</option>
              <option value="minimum">年龄至少（以上）</option><option value="maximum">年龄至多（以下）</option><option value="range">年龄区间</option>
            </select>
          </label>
          {ageMode === 'minimum' && admissionNumberField('minimumAge', '最低年龄（岁）', 0, 150)}
          {ageMode === 'maximum' && admissionNumberField('maximumAge', '最高年龄（岁）', 0, 150)}
          {ageMode === 'range' && <>
            {admissionNumberField('minimumAge', '最低年龄（岁）', 0, 150)}
            {admissionNumberField('maximumAge', '最高年龄（岁）', 0, 150)}
          </>}
          {admissionNumberField('minimumHeightCm', '最低身高（厘米）', 80, 260)}
          {admissionNumberField('minimumCultivationRealmTier', '修为等阶至少', 1, 12)}
          {admissionNumberField('minimumSpiritTier', '精神等阶至少', 1, 12)}
        </div>
        <div className="space-y-2 rounded border border-indigo-900/60 bg-indigo-950/20 p-3">
          <div>
            <div className="text-sm font-semibold text-indigo-200">独立职业准入条件</div>
            <p className="text-[11px] text-gray-500">检查角色当前职业记录（生活职业或修行职业）及其职业等阶；不以已学职业技能代替职业身份，也不覆盖下方旧版技能门槛。</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="text-xs text-gray-400">职业类别
              <select className={fieldClass} value={admissionProfessionCategory || ''}
                onChange={event => setAdmissionPolicy(current => ({
                  ...current,
                  requiredAdmissionProfessionCategory: event.target.value
                    ? event.target.value as 'life_profession' | 'cultivation_profession' : undefined,
                  requiredAdmissionProfessionSubCategory: undefined,
                  minimumAdmissionProfessionTier: event.target.value ? 1 : undefined,
                }))}>
                <option value="">不限职业</option>
                <option value="life_profession">生活职业</option>
                <option value="cultivation_profession">修行职业</option>
              </select>
            </label>
            {admissionProfessionCategory && <label className="text-xs text-gray-400">专业方向
              <select className={fieldClass}
                value={admissionPolicy.requiredAdmissionProfessionSubCategory || ''}
                onChange={event => setAdmissionPolicy(current => ({
                  ...current,
                  requiredAdmissionProfessionSubCategory: event.target.value || undefined,
                }))}>
                <option value="">不限专业方向</option>
                {admissionProfessionSubCategories.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>}
            {admissionProfessionCategory && admissionProfessionDefinition
              && admissionNumberField('minimumAdmissionProfessionTier', '最低职业等阶', 1, admissionProfessionDefinition.maxTier)}
          </div>
          {admissionProfessionCategory && <p className="text-[11px] text-gray-500">
            {admissionProfessionCategory === 'life_profession'
              ? '生活职业最高九阶；' : '修行职业最高十二阶；'}
            准入时仅统计未终止的职业记录，职业记录若绑定了专业技能 ID，还会验证该稳定 ID 与职业类别/方向一致。
          </p>}
        </div>
        {femaleOnlyAdmission && <div className="rounded border border-pink-900/70 bg-pink-950/20 p-3 space-y-2">
          <div className="text-sm font-semibold text-pink-200">仅女性势力专用条件</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {admissionNumberField('minimumFemaleCharm', '女性魅力值至少（0–100）', 0, 100)}
            {admissionNumberField('minimumFemaleCharmAptitudeTier', '女性魅力资质至少（1–5阶）', 1, 5)}
          </div>
          <p className="text-[11px] text-gray-500">男性魅力不参与判断；切换为不限性别或仅男性时，上述两项不会生效，但设定值会保留以便再次切回仅女性。</p>
        </div>}
        <div className="space-y-2">
          <div className="text-sm font-semibold text-indigo-200">其他人物资质门槛（1–5阶）</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {admissionNumberField('minimumCultivationAptitudeTier', '修为资质至少', 1, 5)}
            {admissionNumberField('minimumEnlightenmentAptitudeTier', '悟性资质至少', 1, 5)}
            {admissionNumberField('minimumSpiritAptitudeTier', '精神资质至少', 1, 5)}
            {admissionNumberField('minimumStrengthAptitudeTier', '力量资质至少', 1, 5)}
            {admissionNumberField('minimumAgilityAptitudeTier', '敏捷资质至少', 1, 5)}
            {admissionNumberField('minimumConstitutionAptitudeTier', '体质资质至少', 1, 5)}
          </div>
        </div>
        <div className="space-y-2">
          <div className="text-sm font-semibold text-indigo-200">元素亲和资质门槛（1–5阶）</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {admissionNumberField('minimumGoldAffinityAptitudeTier', '金元素亲和至少', 1, 5)}
            {admissionNumberField('minimumWoodAffinityAptitudeTier', '木元素亲和至少', 1, 5)}
            {admissionNumberField('minimumWaterAffinityAptitudeTier', '水元素亲和至少', 1, 5)}
            {admissionNumberField('minimumFireAffinityAptitudeTier', '火元素亲和至少', 1, 5)}
            {admissionNumberField('minimumEarthAffinityAptitudeTier', '土元素亲和至少', 1, 5)}
            {admissionNumberField('minimumWindAffinityAptitudeTier', '风元素亲和至少', 1, 5)}
            {admissionNumberField('minimumThunderAffinityAptitudeTier', '雷元素亲和至少', 1, 5)}
          </div>
        </div>
      </section>

      <section className="space-y-3 border-t border-gray-700 pt-3">
        <div>
          <h4 className="font-semibold text-violet-300">五级正式成员计划（B 层）</h4>
          <p className="text-xs text-gray-500">成员等级与组织任命、职位职级、雇佣合同及课程 Enrollment 分开保存。旧存档没有此字段时仍按原规则运行；打开并保存其他组织资料不会自动启用或迁移旧成员。</p>
        </div>
        {!membershipPolicy ? (
          <div className="rounded border border-gray-800 bg-gray-950/70 p-3 space-y-2">
            <p className="text-sm text-gray-300">当前为旧版兼容状态：尚未显式配置五级成员计划。</p>
            <p className="text-xs text-gray-500">选择配置后，系统会按当前组织类型生成五级称号与默认晋级依据。公司/通用运营组织默认不启用会员体系，可由组织设计者明确开启。</p>
            <button type="button" disabled={busy} onClick={() => setMembershipPolicy(createDefaultFactionMembershipPolicy({ organizationType: faction.organizationType || 'general' }))} className="rounded bg-violet-800 px-3 py-2 text-xs text-white disabled:opacity-40">配置五级成员计划</button>
          </div>
        ) : (
          <div className="rounded border border-violet-900/60 bg-violet-950/15 p-3 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <label className="text-xs text-gray-400">成员计划类型
                <select className={fieldClass} value={membershipPolicy.programKind} disabled={busy}
                  onChange={event => {
                    const value = event.target.value as FactionMembershipProgramKind;
                    const defaults = createDefaultFactionMembershipPolicy({ programKind: value });
                    setMembershipPolicy(current => current ? {
                      ...current,
                      programKind: value,
                      enabled: true,
                      tierRetention: defaults.tierRetention,
                      attendanceSources: [...(defaults.attendanceSources || [])],
                      tiers: cloneMembershipPolicy(defaults).tiers,
                    } : defaults);
                  }}>
                  {MEMBERSHIP_PROGRAM_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="text-xs text-gray-400">等级保留规则
                <select className={fieldClass} value={membershipPolicy.tierRetention} disabled={busy}
                  onChange={event => setMembershipPolicy(current => current ? { ...current, tierRetention: event.target.value as FactionMembershipPolicy['tierRetention'] } : current)}>
                  <option value="current-eligibility">按当前资格升降级</option>
                  <option value="highest-attained">保留历史最高等级</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs text-gray-300 pt-5">
                <input type="checkbox" checked={membershipPolicy.enabled} disabled={busy}
                  onChange={event => setMembershipPolicy(current => current ? { ...current, enabled: event.target.checked } : current)} />
                启用正式成员等级体系
              </label>
            </div>
            <div className="rounded border border-gray-800 bg-gray-950/50 p-2 space-y-2">
              <label className="flex items-start gap-2 text-xs text-gray-300">
                <input type="checkbox" className="mt-0.5" disabled={busy || !membershipPolicy.enabled || membershipPolicy.programKind === 'school-student'}
                  checked={(membershipPolicy.attendanceSources || []).includes('work-shift')}
                  onChange={event => setMembershipPolicy(current => current ? {
                    ...current,
                    attendanceSources: event.target.checked
                      ? [...new Set([...(current.attendanceSources || []), 'work-shift' as const])]
                      : (current.attendanceSources || []).filter(source => source !== 'work-shift'),
                  } : current)} />
                <span>
                  允许把本组织经劳动合同、排班、资格与地点复核的真实工作班次到岗记录计入成员出勤
                  <span className="block mt-1 text-[10px] text-gray-500">只对已经拥有本组织有效 B 层成员记录的角色生效；每个排班时段最多计一次。仅记一次到岗，不推算整班工时、生产产出、服务交付或工资，也不会因雇佣自动创建成员身份。学校学员的课程出勤单独核算，不能用工作到岗代替。</span>
                </span>
              </label>
              <label className="block text-xs text-gray-300">
                每次经核验的组织岗位服务交付贡献点
                <input className={fieldClass} type="number" min="0" max="1000000000" step="1"
                  value={membershipPolicy.serviceDeliveryContributionPoints ?? 0} disabled={busy || !membershipPolicy.enabled}
                  onChange={event => setMembershipPolicy(current => current ? {
                    ...current, serviceDeliveryContributionPoints: Number(event.target.value),
                  } : current)} />
                <span className="block mt-1 text-[10px] text-gray-500">仅当服务者同时具有本组织活动 B 层成员记录和本组织活动 C 层 Profession 合同，且调用方明确标记本次服务属于该组织时计入。客户支付的服务费归服务者，不计入组织会员消费额；不推算服务工时或出勤。</span>
              </label>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-gray-300">五级成员称号与说明</div>
              {membershipPolicy.tiers.map((tierRule, index) => (
                <div key={tierRule.tier} className="grid grid-cols-1 md:grid-cols-2 gap-2 rounded border border-gray-800 p-2">
                  <label className="text-xs text-gray-400">第 {tierRule.tier} 级称号
                    <input className={fieldClass} value={tierRule.label} maxLength={60} disabled={busy}
                      onChange={event => setMembershipPolicy(current => current ? {
                        ...current,
                        tiers: current.tiers.map((row, rowIndex) => rowIndex === index ? { ...row, label: event.target.value } : row),
                      } : current)} />
                  </label>
                  <label className="text-xs text-gray-400">等级说明
                    <textarea className={fieldClass} rows={2} value={tierRule.description} maxLength={300} disabled={busy}
                      onChange={event => setMembershipPolicy(current => current ? {
                        ...current,
                        tiers: current.tiers.map((row, rowIndex) => rowIndex === index ? { ...row, description: event.target.value } : row),
                      } : current)} />
                  </label>
                  <p className="md:col-span-2 text-[10px] text-gray-600">默认晋级依据由当前计划模板提供；本编辑器只改称号/说明，不会改写贡献台账或伪造资格数据。</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-gray-500">已接入正式成员申请/退出/逐出、课程学费消费凭证回读，以及组织显式启用后的真实工作班次到岗出勤来源；成员等级按当前五级政策自动评定。工作到岗不等于完整服务工时、产出或工资；考试/绩效及其他服务时长仍须由各自权威事实入口接入，不把雇佣、普通课程 Enrollment 或叙事文本直接换算为贡献。课程 Enrollment 与雇佣合同仍保持独立。</p>
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-gray-700 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h4 className="font-semibold text-emerald-300">总势力 / 下属公司·机构·势力组织结构</h4>
            <p className="text-xs text-gray-500">总势力归属、指挥控制和股权持有是三张独立结构；不会根据地理位置、上位势力/总势力或持股比例自动推断控制权。</p></div>
          {!organizationStructure && <button type="button" disabled={busy}
            onClick={() => setOrganizationStructure(createDefaultFactionOrganizationStructure('headquarters'))}
            className="rounded bg-emerald-800 px-3 py-1.5 text-xs text-white disabled:opacity-40">显式建立总势力结构</button>}
        </div>
        {organizationStructure && <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 rounded border border-emerald-900/60 bg-gray-950/50 p-2">
            <label className="text-xs text-gray-400">组织节点类型
              <select className={fieldClass} value={organizationStructure.nodeKind === 'branch' || organizationStructure.nodeKind === 'subsidiary' ? 'subordinate' : organizationStructure.nodeKind} disabled={busy}
                onChange={event => selectOrganizationNodeKind((event.target.value === 'subordinate' ? 'subsidiary' : event.target.value) as FactionOrganizationNodeKind)}>
                <option value="independent">独立组织</option><option value="headquarters">总势力 / 总部</option>
                <option value="subordinate">下属公司 / 机构 / 势力</option><option value="division">内部部门 / 事业部</option>
              </select>
            </label>
            {organizationStructure.nodeKind !== 'independent' && organizationStructure.nodeKind !== 'headquarters'
              ? <label className="text-xs text-gray-400">所属上位势力/总势力（Faction ID）
                <select className={fieldClass} value={organizationStructure.parentFactionId || ''} disabled={busy}
                  onChange={event => selectOrganizationParent(event.target.value)}>
                  <option value="">请选择所属上位势力/总势力</option>
                  {organizationFactionOptions.map(row => <option key={row.id} value={row.id}>{row.name} · {row.id}</option>)}
                </select>
              </label>
              : <div className="text-xs text-gray-500 flex items-center">根势力不设置上位势力；地理 Country/City 仍由世界地图独立管理。</div>}
          </div>
          <div className="rounded border border-gray-800 bg-gray-950/40 p-2 space-y-2">
            <label className="text-xs text-gray-400">指挥 / 治理控制模式
              <select className={fieldClass} value={organizationStructure.controlMode} disabled={busy}
                onChange={event => updateOrganizationStructure({ controlMode: event.target.value as FactionOrganizationControlMode })}>
                <option value="none">无显式控制</option><option value="operational">运营控制</option>
                <option value="governance">治理控制</option><option value="full">全面控制</option><option value="shared">共同控制</option>
              </select>
            </label>
            <div className="text-xs text-gray-400">控制组织（可多选）</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
              {organizationFactionOptions.map(row => <label key={row.id} className="flex items-center gap-2 text-xs text-gray-300">
                <input type="checkbox" disabled={busy} checked={organizationStructure.controllerFactionIds.includes(row.id)}
                  onChange={event => toggleOrganizationController(row.id, event.target.checked)} />
                <span>{row.name}</span><span className="text-[10px] text-gray-600">{row.id}</span>
              </label>)}
            </div>
            {organizationStructure.nodeKind === 'branch' && <p className="text-[10px] text-amber-400">下属分支必须显式由其上位势力/总势力实施运营/全面/共同控制；仅设置层级归属不代表指挥或治理控制。</p>}
          </div>
          <div className="rounded border border-gray-800 bg-gray-950/40 p-2 space-y-2">
            <div className="flex items-center justify-between gap-2"><span className="text-xs text-gray-300">股权 / 所有权持有人（基点，10,000 = 100%）</span>
              <button type="button" disabled={busy || organizationStructure.nodeKind === 'branch' || organizationStructure.nodeKind === 'division'}
                onClick={addOrganizationEquityHolder} className="rounded bg-gray-800 px-2 py-1 text-[10px] disabled:opacity-40">添加持有人</button></div>
            {(organizationStructure.equityHoldings || []).map((holding, index) => <div key={index} className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <select className={fieldClass} value={holding.holderKind} disabled={busy}
                onChange={event => updateOrganizationEquityHolder(index, { holderKind: event.target.value as 'faction' | 'character', holderId: '' })}>
                <option value="character">角色股东</option><option value="faction">组织股东</option>
              </select>
              {holding.holderKind === 'faction'
                ? <select className={fieldClass} value={holding.holderId} disabled={busy}
                    onChange={event => updateOrganizationEquityHolder(index, { holderId: event.target.value })}>
                    <option value="">请选择持股组织</option>{organizationFactionOptions.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
                  </select>
                : <input className={fieldClass} value={holding.holderId} disabled={busy} placeholder="Character ID"
                    onChange={event => updateOrganizationEquityHolder(index, { holderId: event.target.value })} />}
              <input className={fieldClass} type="number" min="1" max="10000" step="1" value={holding.shareBasisPoints} disabled={busy}
                onChange={event => updateOrganizationEquityHolder(index, { shareBasisPoints: Number(event.target.value) })} />
              <button type="button" disabled={busy} onClick={() => removeOrganizationEquityHolder(index)} className="rounded bg-red-950/50 px-2 text-xs text-red-300">移除</button>
            </div>)}
            <p className="text-[10px] text-gray-500">股权持有人与控制组织分别填写。多数持股不会自动变成运营/治理控制；分支与内部部门不发行股权。</p>
          </div>
          <button type="button" disabled={busy} onClick={() => setOrganizationStructure(null)}
            className="rounded bg-red-950/50 px-3 py-1.5 text-xs text-red-300">移除组织结构配置（若仍有下属组织引用将被拒绝）</button>
        </>}
      </section>

      <section className="space-y-3 border-t border-gray-700 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h4 className="font-semibold text-cyan-300">C 层运营职位五阶体系</h4>
            <p className="text-xs text-gray-500">独立于 B 层成员等级与职业技能 1–12 阶。职位本身体现组织地位；管理/治理岗位默认至少从第三阶起步，普通自定义运营岗位从第一阶起步。</p></div>
          {!positionPolicy && <button type="button" disabled={busy} onClick={() => setPositionPolicy(createDefaultFactionPositionPolicy())}
            className="rounded bg-cyan-800 px-3 py-1.5 text-xs text-white disabled:opacity-40">显式启用五阶职位策略</button>}
        </div>
        {positionPolicy && <>
          <div className="rounded border border-cyan-900/60 bg-gray-950/50 p-2 space-y-2">
            <label className="text-xs text-gray-400">职位等级保留策略
              <select className={fieldClass} value={positionPolicy.tierRetention} disabled={busy}
                onChange={event => updatePositionPolicy({ tierRetention: event.target.value as FactionPositionPolicy['tierRetention'] })}>
                <option value="current-eligibility">按当前贡献/履职资格计算，允许降阶</option>
                <option value="highest-attained">保留历史最高达到等阶</option>
              </select>
            </label>
            <label className="block text-xs text-gray-400">每次经核验岗位服务交付贡献点
              <input className={fieldClass} type="number" min="0" max="1000000000" step="1"
                value={positionPolicy.serviceDeliveryContributionPoints ?? 0} disabled={busy}
                onChange={event => updatePositionPolicy({ serviceDeliveryContributionPoints: Number(event.target.value) })} />
              <span className="block mt-1 text-[10px] text-gray-500">仅当服务与明确选择的本组织活动 Profession 合同及其技能绑定一致时计分。此交易不表示服务耗时，不增加工时或出勤；0 表示关闭该来源。</span>
            </label>
            <p className="text-[10px] text-gray-500">五阶晋升依据由组织设置的贡献积分、真实服务工时与出勤门槛共同确定。门槛只是政策，不会凭输入或叙事自动生成履职证据；真实证据必须由后续权威工作/服务事件写入。</p>
          </div>
          <div className="space-y-2">
            <div className="text-xs font-semibold text-gray-300">岗位类别初始等级</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {([
                ['leader', '领袖/最高负责人'], ['owner', '所有者'], ['controller', '掌控人'],
                ['executive', '管理层'], ['manager', '经理/主管'], ['supervisor', '基层主管'],
                ['custom', '普通/自定义运营岗位'],
              ] as Array<[FactionPositionRoleKind, string]>).map(([kind, label]) =>
                <label key={kind} className="text-xs text-gray-400">{label}
                  <select className={fieldClass} disabled={busy} value={positionPolicy.initialTierByRoleKind[kind]}
                    onChange={event => updatePositionStartingTier(kind, Number(event.target.value) as FactionPositionTier)}>
                    {(kind === 'custom' ? [1, 2, 3, 4, 5] : [3, 4, 5]).map(tier => <option key={tier} value={tier}>第 {tier} 阶</option>)}
                  </select>
                </label>)}
            </div>
            <p className="text-[10px] text-gray-500">系统不根据职位名称猜等级；起始阶由这里的组织政策显式配置。管理/治理类身份不提供第一、二阶选项。</p>
          </div>
          <div className="space-y-2">
            <div className="text-xs font-semibold text-gray-300">五阶称号与晋升门槛</div>
            {positionPolicy.tiers.map(rule => <div key={rule.tier} className="grid grid-cols-1 md:grid-cols-5 gap-2 rounded border border-gray-800 bg-gray-950/60 p-2">
              <div className="text-xs text-cyan-300 flex items-center">第 {rule.tier} 阶</div>
              <label className="text-xs text-gray-500">组织称号<input className={fieldClass} maxLength={48} value={rule.label} disabled={busy}
                onChange={event => updatePositionTierRule(rule.tier, { label: event.target.value })} /></label>
              <label className="md:col-span-2 text-xs text-gray-500">职位说明<textarea className={fieldClass} rows={2} maxLength={500} value={rule.description} disabled={busy}
                onChange={event => updatePositionTierRule(rule.tier, { description: event.target.value })} /></label>
              <div className="grid grid-cols-1 gap-1">
                <label className="text-[10px] text-gray-500">累计贡献积分<input className={fieldClass} type="number" min="0" step="1" value={rule.allOf.contributionPoints || 0} disabled={busy}
                  onChange={event => updatePositionTierRule(rule.tier, { allOf: { contributionPoints: Number(event.target.value) } })} /></label>
                <label className="text-[10px] text-gray-500">真实服务小时<input className={fieldClass} type="number" min="0" step="0.5" value={rule.allOf.serviceHours || 0} disabled={busy}
                  onChange={event => updatePositionTierRule(rule.tier, { allOf: { serviceHours: Number(event.target.value) } })} /></label>
                <label className="text-[10px] text-gray-500">经核验出勤次数<input className={fieldClass} type="number" min="0" step="1" value={rule.allOf.attendanceCount || 0} disabled={busy}
                  onChange={event => updatePositionTierRule(rule.tier, { allOf: { attendanceCount: Number(event.target.value) } })} /></label>
              </div>
            </div>)}
          </div>
        </>}
      </section>

      <section className="space-y-2 border-t border-gray-700 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-semibold text-indigo-300">当前组织身份</h4><p className="text-xs text-gray-500">按 CharacterId 管理所有者、掌控人、主管和自定义职务；旧领袖记录会迁移为掌控人；移除职务不会自动终止职业合同。</p></div></div>
        {(liveFaction.roleAssignments || []).length ? <div className="space-y-1">{(liveFaction.roleAssignments || []).map((assignment, index) => {
          const linked = selectableCharacters.find(row => row.characterId === assignment.characterId);
          return <div key={`${assignment.characterId}-${assignment.roleKind}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded bg-gray-950/70 p-2">
            <div className="min-w-0"><span className="text-sm text-white">{linked?.name || assignment.characterName}</span><span className="ml-2 text-xs text-indigo-300">{assignment.title}</span>
              {assignment.organizationPositionTier !== undefined && <span className="ml-2 rounded bg-cyan-900/60 px-2 py-0.5 text-[10px] text-cyan-200">C 层第 {assignment.organizationPositionTier} 阶 · 历史最高 {assignment.highestOrganizationPositionTier || assignment.organizationPositionTier} 阶</span>}
              <div className="text-[10px] text-gray-600">{assignment.characterId} · {assignment.roleKind}</div>
            </div>
            <button type="button" disabled={busy} onClick={() => void run('移除组织身份', () => removeFactionRoleAssignment({ factionId: faction.id, characterId: assignment.characterId, roleKind: assignment.roleKind }))} className="rounded bg-red-900 px-2 py-1 text-xs text-red-100 disabled:opacity-40">移除身份</button>
          </div>;
        })}</div> : <p className="text-xs text-gray-500">尚无显式职务记录。旧成员姓名或在职合同仍会通过兼容投影显示。</p>}
      </section>

      <section className="space-y-2 border-t border-gray-700 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-semibold text-amber-300">修行功法传承目录</h4><p className="text-xs text-gray-500">仅从统一功法库引用定义版本；名称、类别、潜力和数值效果需在功法库中建立新版本修改。</p></div><button type="button" disabled={busy || techniques.length >= 100} onClick={addTechnique} className="rounded bg-amber-700 px-3 py-1.5 text-xs text-white disabled:opacity-40">新增功法（从功法库）</button></div>
        {techniques.map(offer => {
          const canonicalDefinition = !!offer.definitionId && Number.isInteger(offer.definitionVersion);
          return <div key={offer.id} className="grid grid-cols-1 md:grid-cols-5 gap-2 rounded border border-gray-800 bg-gray-950/70 p-2">
          <label className="text-xs text-gray-500">功法类别<select className={fieldClass} value={offer.category} disabled={canonicalDefinition} onChange={event => { const category = event.target.value as FactionLearningOffer['category']; const definition = ABILITY_CATEGORY_CATALOG.find(row => row.id === category)!; updateTechnique(offer.id, { category, subCategory: definition.subCategories[0], requiresCultivation: true }); }}><option value="technique">功法</option><option value="spirit_technique">精神功法</option><option value="secret_art">绝学 / 密术</option></select></label><label className="text-xs text-gray-500">功法分支<select className={fieldClass} value={offer.subCategory} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { subCategory: event.target.value })}>{(ABILITY_CATEGORY_CATALOG.find(row => row.id === offer.category)?.subCategories || []).filter(value => isTechniqueRuntimeSupported(offer.category, value)).map(value => <option key={value}>{value}</option>)}</select></label><label className="md:col-span-2 text-xs text-gray-500">功法名称<input className={fieldClass} value={offer.name} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { name: event.target.value })} /></label>
          <label className="text-xs text-gray-500">等阶<input className={fieldClass} type="number" min="1" max="12" value={offer.tier} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { tier: Number(event.target.value) })} /></label>
          <label className="text-xs text-gray-500">品质<input className={fieldClass} type="number" min="1" max="5" value={offer.qualityTier} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { qualityTier: Number(event.target.value) })} /></label>
          <label className="text-xs text-gray-500">学费<input className={fieldClass} type="number" min="0" step="1" value={offer.tuition} onChange={event => updateTechnique(offer.id, { tuition: Number(event.target.value) })} /></label>
          <label className="md:col-span-4 text-xs text-gray-500">功法说明<textarea className={fieldClass} rows={2} value={offer.description} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { description: event.target.value })} /></label>
          {offer.category === 'technique' && offer.subCategory === '杀法' && <>
            <label className="text-xs text-gray-500">攻击模式<select className={fieldClass} value={offer.damageMode || 'energy'} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { damageMode: event.target.value as FactionLearningOffer['damageMode'] })}><option value="physical">物理</option><option value="energy">元素能量</option><option value="dual">双重</option></select></label>
            <label className="md:col-span-4 text-xs text-gray-500">元素亲和<select multiple className={`${fieldClass} min-h-20`} value={offer.elementalAffinity || []} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { elementalAffinity: Array.from(event.target.selectedOptions)
                .map(option => option.value)
                .filter((value): value is ElementalAffinity => (ELEMENTAL_AFFINITIES as readonly string[]).includes(value)) })}>{['金', '木', '水', '火', '土', '风', '雷'].map(element => <option key={element} value={element}>{element}</option>)}</select></label>
          </>}
          {offer.category === 'technique' && offer.subCategory === '辅助功法' && <label className="text-xs text-gray-500">辅修功法效果类型
            <select className={fieldClass} value={String(offer.effectProfile?.techniqueEffectKind || 'amplification')} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { effectProfile: { ...offer.effectProfile, techniqueEffectKind: event.target.value } })}>
              <option value="amplification">增幅类</option><option value="escape">遁法类</option><option value="longevity">延寿类（稀有）</option><option value="dualCultivation">双修类（女性专属）</option><option value="enlightenment">悟性类</option>
            </select><span className="block text-[10px] text-gray-600">双修类典籍会标记女性专属；实际研修与装备仍由领域规则限制为女性 NPC。</span>
          </label>}
          {offer.category === 'secret_art' && ['增强资质', '爆发绝招'].includes(offer.subCategory) && (offer.tier < 7 || offer.qualityTier < 4) && <p className="md:col-span-5 text-xs text-amber-400">该类高阶秘术必须七阶及以上且品质紫色及以上。</p>}
          {offer.category === 'secret_art' && offer.subCategory === '爆发绝招' && <>
            <label className="text-xs text-gray-500">绝学通道<select className={fieldClass} value={String(offer.effectProfile?.combatChannel || 'pure_energy')} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { effectProfile: { ...offer.effectProfile, combatChannel: event.target.value } })}><option value="physical">物理</option><option value="elemental_energy">元素能量</option><option value="pure_energy">纯能量</option><option value="mental">精神</option><option value="utility">非攻击</option></select></label>
            {offer.effectProfile?.combatChannel === 'elemental_energy' && <label className="md:col-span-4 text-xs text-gray-500">元素亲和<select multiple className={`${fieldClass} min-h-20`} value={offer.elementalAffinity || []} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { elementalAffinity: Array.from(event.target.selectedOptions)
                .map(option => option.value)
                .filter((value): value is ElementalAffinity => (ELEMENTAL_AFFINITIES as readonly string[]).includes(value)) })}>{['金', '木', '水', '火', '土', '风', '雷'].map(element => <option key={element} value={element}>{element}</option>)}</select></label>}
          </>}
          {offer.category === 'secret_art' && offer.subCategory === '延寿' && <label className="text-xs text-gray-500">延寿天数<input className={fieldClass} type="number" min="1" max="36500" value={Number(offer.effectProfile?.lifespanBonusDays || 0)} disabled={canonicalDefinition} onChange={event => updateTechnique(offer.id, { effectProfile: { ...offer.effectProfile, lifespanBonusDays: Number(event.target.value) } })} /></label>}
          <div className="flex items-end"><button type="button" disabled={busy || (liveFaction.libraryOffers || []).some(book => book.abilityId === offer.abilityId)} onClick={() => removeTechnique(offer.id)} className="w-full rounded bg-red-800 px-2 py-2 text-xs text-white disabled:opacity-40">删除功法</button></div>
        </div>;
        })}
        {!techniques.length && <p className="text-xs text-gray-500">该势力当前没有修行功法传承条目。</p>}
      </section>

      <section className="space-y-2 border-t border-gray-700 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-semibold text-sky-300">职业与专业技能课程</h4><p className="text-xs text-gray-500">与修行功法分开管理；用于生活职业技能、修行职业技能及组织业务培训。</p></div><button type="button" disabled={busy || offers.length >= 100} onClick={addOffer} className="rounded bg-sky-700 px-3 py-1.5 text-xs text-white">新增职业课程</button></div>
        {offers.map(offer => <div key={offer.id} className="grid grid-cols-1 md:grid-cols-5 gap-2 rounded border border-gray-800 bg-gray-950/70 p-2">
          <label className="text-xs text-gray-500">课程类别<select className={fieldClass} value={offer.category} onChange={event => { const category = event.target.value as FactionLearningOffer['category']; const definition = ABILITY_CATEGORY_CATALOG.find(row => row.id === category)!; updateOffer(offer.id, { category, subCategory: definition.subCategories[0], requiresCultivation: definition.requiresCultivation }); }}><option value="life_profession">生活职业技能</option><option value="cultivation_profession">修行职业技能</option></select></label><label className="text-xs text-gray-500">专业方向<select className={fieldClass} value={offer.subCategory} onChange={event => updateOffer(offer.id, { subCategory: event.target.value })}>{(ABILITY_CATEGORY_CATALOG.find(row => row.id === offer.category)?.subCategories || []).filter(value => isTechniqueRuntimeSupported(offer.category, value)).map(value => <option key={value}>{value}</option>)}</select></label><label className="md:col-span-2 text-xs text-gray-500">课程名称<input className={fieldClass} value={offer.name} onChange={event => updateOffer(offer.id, { name: event.target.value })} /></label>
          <label className="text-xs text-gray-500">等阶<input className={fieldClass} type="number" min="1" max="12" value={offer.tier} onChange={event => updateOffer(offer.id, { tier: Number(event.target.value) })} /></label>
          <label className="text-xs text-gray-500">品质<input className={fieldClass} type="number" min="1" max="5" value={offer.qualityTier} onChange={event => updateOffer(offer.id, { qualityTier: Number(event.target.value) })} /></label>
          <label className="text-xs text-gray-500">学费<input className={fieldClass} type="number" min="0" step="1" value={offer.tuition} onChange={event => updateOffer(offer.id, { tuition: Number(event.target.value) })} /></label>
          <label className="md:col-span-4 text-xs text-gray-500">课程说明<textarea className={fieldClass} rows={2} value={offer.description} onChange={event => updateOffer(offer.id, { description: event.target.value })} /></label>
          <div className="text-xs text-sky-300">{offer.category} / {offer.subCategory}</div>
        </div>)}
        {!offers.length && <p className="text-xs text-gray-500">尚未设置职业/专业技能课程。</p>}
      </section>

      <section className="space-y-2 border-t border-gray-700 pt-3">
        <div className="flex items-center justify-between gap-2"><div><h4 className="font-semibold text-cyan-300">组织招聘岗位与技能门槛</h4><p className="text-xs text-gray-500">岗位需求必须与该组织的部门职责和业务背景相符；保存后作为手动配置保留。</p></div></div>
        {jobOpenings.map(opening => <div key={opening.id} className="grid grid-cols-1 md:grid-cols-4 gap-2 rounded border border-gray-800 bg-gray-950/70 p-2">
          <label className="text-xs text-gray-500">职位名称<input className={fieldClass} value={opening.title} onChange={event => setJobOpenings(rows => rows.map(row => row.id === opening.id ? { ...row, title: event.target.value } : row))} /></label>
          <label className="text-xs text-gray-500">技能类别<select className={fieldClass} value={opening.requiredSkillCategory} onChange={event => { const category = event.target.value as FactionJobOpening['requiredSkillCategory']; const definition = ABILITY_CATEGORY_CATALOG.find(row => row.id === category)!; setJobOpenings(rows => rows.map(row => row.id === opening.id ? { ...row, requiredSkillCategory: category, requiredSkillSubCategory: definition.subCategories[0], minimumSkillTier: Math.min(row.minimumSkillTier, definition.maxTier), positionTier: Math.min(row.positionTier, definition.maxTier) } : row)); }}><option value="life_profession">生活职业</option><option value="cultivation_profession">修行职业</option><option value="combat">战斗技能</option><option value="technique">功法</option><option value="spirit_technique">精神功法</option><option value="secret_art">绝学 / 密术</option></select></label>
          <label className="text-xs text-gray-500">具体技能方向<select className={fieldClass} value={opening.requiredSkillSubCategory} onChange={event => setJobOpenings(rows => rows.map(row => row.id === opening.id ? { ...row, requiredSkillSubCategory: event.target.value } : row))}>{(ABILITY_CATEGORY_CATALOG.find(row => row.id === opening.requiredSkillCategory)?.subCategories || []).map(value => <option key={value}>{value}</option>)}</select></label>
          <label className="text-xs text-gray-500">最低技能等阶<input className={fieldClass} type="number" min="1" max="12" value={opening.minimumSkillTier} onChange={event => setJobOpenings(rows => rows.map(row => row.id === opening.id ? { ...row, minimumSkillTier: Number(event.target.value), positionTier: Math.max(Number(event.target.value), row.positionTier) } : row))} /></label>
          <label className="text-xs text-gray-500">岗位技能等阶（1–12）<input className={fieldClass} type="number" min={opening.minimumSkillTier} max="12" value={opening.positionTier} onChange={event => setJobOpenings(rows => rows.map(row => row.id === opening.id ? { ...row, positionTier: Number(event.target.value) } : row))} /></label>
          <label className="md:col-span-2 text-xs text-gray-500">职业岗位标准（可选）
            <select className={fieldClass}
              value={opening.professionJobProfileId && opening.professionJobProfileVersion !== undefined
                ? opening.professionJobProfileId + '@' + opening.professionJobProfileVersion : ''}
              disabled={busy || !['life_profession', 'cultivation_profession'].includes(opening.requiredSkillCategory)}
              onChange={event => {
                const selected = jobProfileOptions.find(row =>
                  row.id + '@' + row.definitionVersion === event.target.value);
                setJobOpenings(rows => rows.map(row => row.id === opening.id ? {
                  ...row,
                  ...(selected ? {
                    professionJobProfileId: selected.id,
                    professionJobProfileVersion: selected.definitionVersion,
                  } : {
                    professionJobProfileId: undefined,
                    professionJobProfileVersion: undefined,
                  }),
                } : row));
              }}>
              <option value="">不绑定（沿用旧岗位规则）</option>
              {jobProfileOptions.filter(profile => profile.careerTrack === (
                opening.requiredSkillCategory === 'life_profession' ? 'life' : 'cultivation'
              )).map(profile => (
                <option key={profile.id + '@' + profile.definitionVersion}
                  value={profile.id + '@' + profile.definitionVersion}>
                  {profile.displayName} · {profile.lifecycle} · v{profile.definitionVersion}
                </option>
              ))}
            </select>
          </label>
          {opening.professionJobProfileId && <p className="md:col-span-4 text-[10px] text-violet-300">
            已绑定 {opening.professionJobProfileId} · v{opening.professionJobProfileVersion ?? '版本缺失'}。
            当前仅完成精确引用；draft/proposed 尚未激活，不能作为正式岗位准入依据。绑定不会改变工资、名额、C 层职位或成员/学员身份。
          </p>}
          {(() => {
            const liveOpening = (liveFaction.jobOpenings || []).find(row => row.id === opening.id);
            const selectedProfile = jobProfileOptions.find(row =>
              row.id === opening.professionJobProfileId
              && row.definitionVersion === opening.professionJobProfileVersion);
            const isPersistedExactVacancy = !!liveOpening
              && liveOpening.professionJobProfileId === opening.professionJobProfileId
              && liveOpening.professionJobProfileVersion === opening.professionJobProfileVersion;
            const canActivate = isPersistedExactVacancy && liveOpening?.active === true
              && Number.isSafeInteger(liveOpening.openingsRemaining) && liveOpening.openingsRemaining > 0
              && !!selectedProfile && ['draft', 'proposed'].includes(selectedProfile.lifecycle)
              && ['life_profession', 'cultivation_profession'].includes(opening.requiredSkillCategory);
            return canActivate ? (
              <div className="md:col-span-4 flex flex-wrap items-center gap-2">
                <button type="button" disabled={busy}
                  className="rounded border border-amber-500/60 px-3 py-1.5 text-xs text-amber-200 disabled:opacity-50"
                  onClick={() => void run('岗位标准激活', () => activateFactionJobProfileForVacancy({
                    factionId: faction.id, openingId: opening.id,
                    profileId: selectedProfile!.id, expectedProfileVersion: selectedProfile!.definitionVersion,
                  }))}>
                  对此招聘岗位显式激活 v{selectedProfile!.definitionVersion} 岗位标准
                </button>
                <span className="text-[10px] text-amber-300">只会将此招聘岗位引用推进到新激活版本；不改变薪资、名额、职位等级或人物身份。</span>
              </div>
            ) : null;
          })()}
          {!['life_profession', 'cultivation_profession'].includes(opening.requiredSkillCategory)
            && <p className="md:col-span-4 text-[10px] text-gray-500">岗位标准仅适用于生活职业与修行职业招聘；战斗/功法类岗位继续使用现有技能规则。</p>}
          {positionPolicy?.enabled && <>
            <label className="text-xs text-gray-500">C 层运营职位类别
              <select className={fieldClass} value={opening.organizationPositionRoleKind || ''} onChange={event => {
                const roleKind = event.target.value as FactionPositionRoleKind;
                setJobOpenings(rows => rows.map(row => row.id === opening.id ? {
                  ...row, organizationPositionRoleKind: roleKind,
                  organizationPositionTier: positionPolicy.initialTierByRoleKind[roleKind],
                } : row));
              }}>
                <option value="">请选择职位类别</option>
                {roleOptions.filter(row => row.value !== 'member').map(row => <option key={row.value} value={row.value}>{row.label}</option>)}
              </select>
            </label>
            <label className="text-xs text-gray-500">C 层五阶等级
              <select className={fieldClass} value={opening.organizationPositionTier || ''} onChange={event => setJobOpenings(rows => rows.map(row => row.id === opening.id ? { ...row, organizationPositionTier: Number(event.target.value) as FactionPositionTier } : row))}>
                <option value="">请选择五阶职位等级</option>
                {(opening.organizationPositionRoleKind ? [1, 2, 3, 4, 5].filter(t => t >= positionPolicy.initialTierByRoleKind[opening.organizationPositionRoleKind!]) : []).map(t => <option key={t} value={t}>第 {t} 阶</option>)}
              </select>
            </label>
          </>}
          <label className="md:col-span-2 text-xs text-gray-500">岗位职责 / 对应业务<input className={fieldClass} value={opening.description} onChange={event => setJobOpenings(rows => rows.map(row => row.id === opening.id ? { ...row, description: event.target.value, businessDomain: event.target.value } : row))} /></label>
          <label className="text-xs text-gray-500">年薪<input className={fieldClass} type="number" min="0" step="1" value={opening.annualSalary} onChange={event => setJobOpenings(rows => rows.map(row => row.id === opening.id ? { ...row, annualSalary: Number(event.target.value) } : row))} /></label>
          <label className="text-xs text-gray-500">剩余名额<input className={fieldClass} type="number" min="0" step="1" value={opening.openingsRemaining} onChange={event => setJobOpenings(rows => rows.map(row => row.id === opening.id ? { ...row, openingsRemaining: Number(event.target.value) } : row))} /></label>
        </div>)}
        {!jobOpenings.length && <p className="text-xs text-gray-500">当前没有招聘岗位。可通过势力背景重新建立岗位目录。</p>}
      </section>

      <section className="space-y-2 border-t border-gray-700 pt-3">
        <div><h4 className="font-semibold text-amber-200">正式成员名册（B 层）</h4><p className="text-xs text-gray-500">这里只显示已登记的成员/学员及其组织身份。雇佣合同与普通组织任命在下方独立显示；退出或逐出只解除 B 层成员关系，不自动解雇或撤销普通职位。所有者、掌控人及领袖控制权仍受保护。</p></div>
        {liveRosterLayers.members.length === 0 ? <p className="text-xs text-gray-500">当前没有正式成员记录；仅有雇佣合同的角色不会出现在此名册。</p> : <div className="space-y-2">{liveRosterLayers.members.map((row, index) => {
          const assignments = (liveFaction.roleAssignments || []).filter(item => item.characterId === row.characterId);
          const protectedRole = assignments.some(item => ['owner', 'controller', 'leader'].includes(item.roleKind))
            || liveFaction.ownerCharacterId === row.characterId || liveFaction.controllerCharacterId === row.characterId;
          const additionalRoles = assignments.filter(item => item.roleKind !== 'member');
          const canExpel = !!row.characterId && !row.unresolvedLegacy && !protectedRole;
          const activeContracts = row.character?.professions?.filter(item => item.employerFactionId === faction.id && item.contractStatus !== 'terminated') || [];
          return <div key={row.characterId || `legacy-${row.characterName}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded border border-gray-800 bg-gray-950/70 p-2"><div className="min-w-0"><div className="text-sm text-white">{row.characterName}</div><div className="flex flex-wrap gap-1">{row.roleTitles.map((title, roleIndex) => <span key={`${title}-${roleIndex}`} className="rounded bg-indigo-900/70 px-2 py-0.5 text-[11px] text-indigo-200">{title}</span>)}</div>{row.unresolvedLegacy && <p className="text-[11px] text-amber-300">旧版身份无法唯一解析，不允许按姓名逐出。</p>}{protectedRole && <p className="text-[11px] text-amber-300">所有者 / 掌控人受保护，请先转移职务。</p>}{additionalRoles.length > 0 && !protectedRole && <p className="text-[11px] text-cyan-300">逐出仅解除 B 层成员身份；以下组织任命会保留：{additionalRoles.map(item => item.title).join('、')}。</p>}{activeContracts.length > 0 && <p className="text-[11px] text-emerald-300">另有在职合同：{activeContracts.map(item => item.name).join('、')}；退出/逐出成员不会解除这些合同。</p>}</div><button type="button" disabled={busy || !canExpel} onClick={() => setExpelTarget({ id: row.characterId!, name: row.characterName })} className="rounded bg-red-900 px-3 py-1.5 text-xs text-red-100 disabled:opacity-40">逐出成员</button></div>;
        })}</div>}
      </section>

      <section className="space-y-2 border-t border-gray-700 pt-3">
        <div><h4 className="font-semibold text-amber-200">组织任命与管理职务</h4><p className="text-xs text-gray-500">此处列出所有者、掌控人、主管及其他显式任命。任命是独立职位事实，可与正式成员或雇员身份并存；仅有任命记录不会在新读模型中自动推断成员资格。</p></div>
        {liveRosterLayers.positions.length === 0 ? <p className="text-xs text-gray-500">当前没有独立任命记录。</p> : <div className="space-y-2">{liveRosterLayers.positions.map((row, index) => <div key={row.characterId || `legacy-position-${row.characterName}-${index}`} className="rounded border border-gray-800 bg-gray-950/70 p-2">
          <div className="text-sm text-white">{row.characterName}</div>
          <div className="flex flex-wrap gap-1">{row.roleTitles.map((title, roleIndex) => <span key={`${title}-${roleIndex}`} className="rounded bg-amber-900/70 px-2 py-0.5 text-[11px] text-amber-200">{title}</span>)}</div>
          {row.unresolvedLegacy && <p className="text-[11px] text-amber-300">旧版职务身份无法唯一解析。</p>}
        </div>)}</div>}
      </section>

      <section className="space-y-2 border-t border-gray-700 pt-3">
        <div><h4 className="font-semibold text-emerald-200">独立雇佣合同名册（C 层）</h4><p className="text-xs text-gray-500">该列表只依据 Character.professions 中绑定的 employerFactionId 读取。雇员可以同时是正式成员，也可以只有岗位合同；这两种状态不会相互推导。</p></div>
        {liveRosterLayers.employees.length === 0 ? <p className="text-xs text-gray-500">当前没有以稳定势力 ID 绑定的雇佣合同。</p> : <div className="space-y-2">{liveRosterLayers.employees.map(row => <div key={row.characterId} className="rounded border border-gray-800 bg-gray-950/70 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-white">{row.characterName}</span><span className="text-[11px] text-emerald-300">{row.activeContracts.length > 0 ? `在职 ${row.activeContracts.length} 份` : '无在职合同'}</span></div>
          <div className="flex flex-wrap gap-1">{row.professionContracts.map(contract => <span key={contract.id} className={`rounded px-2 py-0.5 text-[11px] ${contract.contractStatus === 'terminated' ? 'bg-gray-800 text-gray-400' : 'bg-emerald-900/60 text-emerald-200'}`}>{contract.name} · {contract.contractStatus === 'terminated' ? '已离职' : '在职'}</span>)}</div>
        </div>)}</div>}
      </section>

      <section className="space-y-3 border-t border-gray-700 pt-3">
        <div><h4 className="font-semibold text-cyan-300">添加势力人物</h4><p className="text-xs text-gray-500">AI 根据世界、势力简介和职位生成角色，角色实体与组织身份在同一个回退事务内提交。</p></div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <label className="text-xs text-gray-400">人物姓名<input className={fieldClass} value={personName} onChange={event => setPersonName(event.target.value)} placeholder="输入新人物姓名" /></label>
          <label className="text-xs text-gray-400">性别<select className={fieldClass} value={personGender} onChange={event => setPersonGender(event.target.value)}><option>男性</option><option>女性</option></select></label>
          <label className="text-xs text-gray-400">组织身份<select className={fieldClass} value={personRole} onChange={event => { const value = event.target.value as Exclude<FactionRoleKind, 'employee'>; setPersonRole(value); setPersonTitle(roleOptions.find(row => row.value === value)?.label || '成员'); }} >{roleOptions.map(row => <option key={row.value} value={row.value}>{row.label}</option>)}</select></label>
          <label className="text-xs text-gray-400">具体职位名称<input className={fieldClass} value={personTitle} onChange={event => setPersonTitle(event.target.value)} placeholder="例如：总经理、首席研究员" /></label>
          <label className="md:col-span-2 text-xs text-gray-400">人物生成补充设定<textarea className={fieldClass} rows={2} value={personContext} onChange={event => setPersonContext(event.target.value)} placeholder="例如：负责公司财务和对外经营，熟悉商业谈判。" /></label>
        </div>
        <button type="button" disabled={busy || !personName.trim()} onClick={() => void createPerson()} className="rounded bg-cyan-700 px-3 py-2 text-sm text-white disabled:opacity-40">AI 生成并加入势力</button>
      </section>

      <section className="space-y-2 border-t border-gray-700 pt-3">
        <h4 className="font-semibold text-emerald-300">将已有角色加入势力 / 指定主管身份</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <select className={fieldClass} value={existingPersonId} onChange={event => setExistingPersonId(event.target.value)}><option value="">选择已有角色</option>{selectableCharacters.map(row => <option key={row.characterId} value={row.characterId}>{row.name}</option>)}</select>
          <select className={fieldClass} value={existingRole} onChange={event => setExistingRole(event.target.value as Exclude<FactionRoleKind, 'employee'>)}>{roleOptions.map(row => <option key={row.value} value={row.value}>{row.label}</option>)}</select>
          <input className={fieldClass} value={existingTitle} onChange={event => setExistingTitle(event.target.value)} placeholder="具体身份名称" />
        </div>
        <button type="button" disabled={busy || !existingPersonId || !existingTitle.trim()} onClick={() => void assignExisting()} className="rounded bg-emerald-700 px-3 py-2 text-sm text-white disabled:opacity-40">添加身份</button>
      </section>

      {expelTarget && <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label="逐出成员确认"><div className="w-full max-w-md space-y-3 rounded-lg border border-red-800 bg-gray-900 p-5 shadow-2xl"><h4 className="text-lg font-semibold text-red-200">确认逐出成员</h4><p className="text-sm text-gray-300">确认将「{expelTarget.name}」逐出「{faction.name}」？当前规则会移除其成员登记、研修资格和可解除的组织身份；不会删除人物或关系。所有者、掌控人及领袖控制权需先变更；逐出只解除 B 层成员/学员关系，普通管理任命与独立雇佣合同继续保留，不会自动撤职或解雇。</p><div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setExpelTarget(null)} className="rounded bg-gray-700 px-3 py-2 text-sm">取消</button><button type="button" disabled={busy} onClick={() => { const target = expelTarget; setExpelTarget(null); if (target) void run('逐出成员', () => expelFactionMember({ factionId: faction.id, characterId: target.id })); }} className="rounded bg-red-700 px-3 py-2 text-sm text-white disabled:opacity-40">确认逐出</button></div></div></div>}
      {message && <p role="status" className="rounded border border-gray-700 bg-gray-950 p-2 text-sm text-cyan-200">{message}</p>}
      {isTechniqueLibraryVisible && <TechniqueLibraryPanel
        selectionMode
        onClose={() => setIsTechniqueLibraryVisible(false)}
        onSelectDefinition={addTechniqueDefinition}
      />}
      <div className="flex justify-end gap-2 border-t border-gray-700 pt-3">
        <button type="button" onClick={onClose} className="rounded bg-gray-700 px-4 py-2 text-sm text-white">关闭</button>
        <button type="button" onClick={() => void save()} disabled={busy} className="rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">保存势力资料与管理层设置</button>
      </div>
    </div>
  </div>;
};

export default FactionOrganizationEditor;
