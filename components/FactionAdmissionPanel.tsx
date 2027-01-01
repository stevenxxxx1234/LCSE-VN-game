import { useEffect, useMemo, useState } from 'react';
import type {
  FactionAdmissionPlan,
  FactionAdmissionSelection,
  FactionAdmissionApplicationRecord,
  FactionCustomProfessionRequestV1,
} from '../domain/factionAdmissionRules';
import { buildFactionAdmissionPlan, validateFactionCustomProfessionRequestV1 } from '../domain/factionAdmissionRules';
import { resolveCurrentProfessionDefinitionCatalogV1 } from '../domain/professionDefinitionLibrary';
import { allWorldFactions } from '../domain/worldTerritory';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { submitFactionAdmissionApplication, withdrawFactionAdmissionApplication } from '../services/factionAdmissionService';
import { FactionAdmissionInterviewPanel } from './FactionAdmissionInterviewPanel';

export interface FactionAdmissionPanelProps {
  factionId: string;
  applicantCharacterId?: string;
}

function newRequestId(): string {
  const cryptoApi = globalThis.crypto;
  return `admission-request:${cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`}`;
}

function resolveCurrentApplicantCharacterId(): string {
  const characters = useCharacterStore.getState() as any;
  const game = useGameStore.getState() as any;
  const candidates = [
    typeof characters.getProtagonist === 'function' ? characters.getProtagonist() : undefined,
    characters.protagonist,
    characters.playerCharacter,
    characters.mainCharacter,
  ];
  const directId = [
    characters.protagonistCharacterId, characters.playerCharacterId, characters.mainCharacterId,
    game.protagonistCharacterId, game.playerCharacterId, game.mainCharacterId,
  ].find(value => typeof value === 'string' && value.trim());
  for (const candidate of candidates) {
    const id = candidate?.characterId || candidate?.id;
    if (typeof id === 'string' && id.trim()) return id;
  }
  if (typeof directId === 'string') return directId;
  const marked = useCharacterStore.getState().getAllCharacters()
    .filter(row => (row as any).isProtagonist === true || (row as any).isPlayerCharacter === true);
  return marked.length === 1 ? marked[0].characterId || '' : '';
}

export function FactionAdmissionPanel({ factionId, applicantCharacterId: requestedApplicantId }: FactionAdmissionPanelProps) {
  const applicantCharacterId = requestedApplicantId || resolveCurrentApplicantCharacterId();
  const worldCountries = useWorldStore(state => state.countries);
  const [plan, setPlan] = useState<FactionAdmissionPlan | null>(null);
  const [territorialOptionIds, setTerritorialOptionIds] = useState<string[]>([]);
  const [requestMembership, setRequestMembership] = useState(false);
  const [jobOpeningIds, setJobOpeningIds] = useState<string[]>([]);
  const [jobSkillIdByOpeningId, setJobSkillIdByOpeningId] = useState<Record<string, string>>({});
  const [interviewerPreferenceText, setInterviewerPreferenceText] = useState('');
  const [customProfessionEnabled, setCustomProfessionEnabled] = useState(false);
  const [customProfessionName, setCustomProfessionName] = useState('');
  const [customProfessionDuties, setCustomProfessionDuties] = useState('');
  const [customProfessionCareerExperience, setCustomProfessionCareerExperience] = useState('');
  const [customProfessionBackground, setCustomProfessionBackground] = useState('');
  const [customProfessionReferenceId, setCustomProfessionReferenceId] = useState('');
  const [customProfessionSkillId, setCustomProfessionSkillId] = useState('');
  const [retainedAffiliationIds, setRetainedAffiliationIds] = useState<string[]>([]);
  const [endedAffiliationIds, setEndedAffiliationIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const professionLibrary = useWorldStore(state => state.professionDefinitionLibrary);
  const professionDefinitions = useMemo(() => resolveCurrentProfessionDefinitionCatalogV1(professionLibrary), [professionLibrary]);
  const customProfessionReferences = useMemo(() => professionDefinitions.filter(row => row.lifecycle === 'active' && row.uniquenessPolicy?.scope === 'repeatable' && row.salaryPolicy.kind === 'fixed-range'), [professionDefinitions]);
  const applicant = useMemo(() => useCharacterStore.getState().getAllCharacters().find(row => row.characterId === applicantCharacterId) || null, [applicantCharacterId]);
  const isPlayerApplicant = !!applicantCharacterId && resolveCurrentApplicantCharacterId() === applicantCharacterId;
  const factionTier = allWorldFactions(worldCountries || []).find(row => row.id === factionId)?.tier ?? 0;
  const selectedCustomProfessionReference = customProfessionReferences.find(row => row.id === customProfessionReferenceId) || null;
  const customProfessionSkillOptions = useMemo(() => {
    if (!applicant || !selectedCustomProfessionReference) return [];
    return (applicant.skills || []).filter(skill => selectedCustomProfessionReference.skillTree.nodes.some(node =>
      node.skillCategory === (skill as any).category && node.skillSubCategory === (skill as any).subCategory) && skill.tier <= factionTier);
  }, [applicant, selectedCustomProfessionReference, factionTier]);
  const customProfessionRequest: FactionCustomProfessionRequestV1 | undefined = customProfessionEnabled && selectedCustomProfessionReference ? {
    schemaVersion: 1, professionName: customProfessionName, duties: customProfessionDuties,
    careerExperience: customProfessionCareerExperience, professionalBackground: customProfessionBackground,
    referenceProfessionDefinitionId: selectedCustomProfessionReference.id,
    referenceProfessionDefinitionVersion: selectedCustomProfessionReference.definitionVersion,
    skillId: customProfessionSkillId,
  } : undefined;
  const customProfessionValidation = customProfessionRequest && applicant
    ? validateFactionCustomProfessionRequestV1(customProfessionRequest, applicant, professionDefinitions)
    : { ok: false, errors: ['FACTION_ADMISSION_CUSTOM_PROFESSION_REFERENCE_OR_SKILL_REQUIRED'] };
  const hasEligibleStandardJob = plan ? plan.jobs.some(job => job.eligibleSkills.length > 0 && !plan.existingActiveEmploymentJobOpeningIds.includes(job.jobOpeningId)) : false;
  const customProfessionReady = customProfessionEnabled && isPlayerApplicant && !hasEligibleStandardJob && !!customProfessionRequest && customProfessionValidation.ok;
  const customProfessionValidationMessage = customProfessionValidation.ok ? '' : customProfessionValidation.errors.map(code => ({
    FACTION_ADMISSION_CUSTOM_PROFESSION_NAME_INVALID: '职业名称需为 2–80 个字符。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_DUTIES_INVALID: '请填写至少 10 个字符的岗位职责，最多 1200 字。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_EXPERIENCE_INVALID: '职业经验说明最多 1200 字。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_BACKGROUND_INVALID: '专业背景说明最多 1200 字。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_REFERENCE_INVALID: '请重新选择有效的薪资参考定义和技能。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_REFERENCE_STALE: '薪资参考定义已变化或未激活，请重新选择。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_SALARY_RANGE_REQUIRED: '参考职业必须配置已审核的固定薪资范围。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_UNIQUE_REFERENCE_NOT_ALLOWED: '唯一职业定义不能作为自拟岗位的通用薪资模板。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_UNIQUE_TITLE_CONFLICT: '自拟职业名称与受唯一性约束的职业定义冲突。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_SKILL_EVIDENCE_REQUIRED: '主角必须选择与参考职业技能树匹配的已有技能。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_SKILL_TIER_EXCEEDS_FACTION: '所选技能等阶超过该势力可设立岗位的最高等阶。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_SALARY_RANGE_TOO_NARROW: '参考薪资范围过窄，无法容纳现有面试薪资调整区间。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_CONTENT_FORBIDDEN: '申请文本包含禁止内容，已阻止提交。',
    FACTION_ADMISSION_CUSTOM_PROFESSION_ORDINARY_JOB_AVAILABLE: '当前存在主角已符合技能资格的正常开放岗位，请先按正常岗位申请；仅在没有适配岗位时使用自拟职业。',
  } as Record<string, string>)[code] || '自拟职业申请资料尚未通过验证。').join('；');

  const dimensionHasErrors = (dimension: 'A' | 'B' | 'C') =>
    !!(plan?.dimensionErrors?.[dimension] ?? plan?.errors ?? []).length;

  const refresh = () => {
    try {
      if (!applicantCharacterId) throw new Error('当前没有可识别的主角角色 ID，无法提交组织准入申请。');
      const countries = useWorldStore.getState().countries || [];
      const characters = useCharacterStore.getState().getAllCharacters()
        .filter(row => row.characterId === applicantCharacterId);
      if (characters.length !== 1) throw new Error('申请人角色不存在或身份不唯一。');
      const nextPlan = buildFactionAdmissionPlan({
        worldCountries: countries,
        factionId,
        character: characters[0],
      });
      setPlan(nextPlan);
      setTerritorialOptionIds([]);
      setRequestMembership(false);
      setJobOpeningIds([]);
      setJobSkillIdByOpeningId({});
      setInterviewerPreferenceText('');
      setCustomProfessionEnabled(false);
      setCustomProfessionName('');
      setCustomProfessionDuties('');
      setCustomProfessionCareerExperience('');
      setCustomProfessionBackground('');
      setCustomProfessionSkillId('');
      setRetainedAffiliationIds([]);
      setEndedAffiliationIds([]);
      setError(nextPlan.errors.join('；'));
      setMessage('');
    } catch (reason) {
      setPlan(null);
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  useEffect(() => {
    refresh();
  }, [factionId, applicantCharacterId]);

  useEffect(() => {
    if (!customProfessionReferences.length) { setCustomProfessionReferenceId(''); return; }
    if (!customProfessionReferences.some(row => row.id === customProfessionReferenceId)) setCustomProfessionReferenceId(customProfessionReferences[0].id);
  }, [customProfessionReferences, customProfessionReferenceId]);

  useEffect(() => {
    if (!customProfessionSkillOptions.length) { setCustomProfessionSkillId(''); return; }
    if (!customProfessionSkillOptions.some(row => row.id === customProfessionSkillId)) setCustomProfessionSkillId(customProfessionSkillOptions[0].id);
  }, [customProfessionSkillOptions, customProfessionSkillId]);

  const pendingApplications = useMemo(() => {
    const rows = worldCountries || [];
    const factions = rows.flatMap(country => [
      ...(country.factions || []),
      ...(country.cities || []).flatMap(city => city.factions || []),
    ]).filter(row => row.id === factionId);
    return factions.length === 1
      ? (factions[0].factionAdmissionApplications || []).filter(row =>
        row.applicantCharacterId === applicantCharacterId
        && (row.status === 'pending' || row.status === 'partially-approved'))
      : [];
  }, [worldCountries, factionId, applicantCharacterId]);

  const toggleTerritorial = (optionId: string, checked: boolean) => {
    setTerritorialOptionIds(current => checked
      ? [...new Set([...current, optionId])]
      : current.filter(id => id !== optionId));
  };
  const toggleJob = (jobOpeningId: string, checked: boolean) => {
    if (customProfessionEnabled) return;
    setJobOpeningIds(current => checked
      ? [...new Set([...current, jobOpeningId])]
      : current.filter(id => id !== jobOpeningId));
    if (!checked) setJobSkillIdByOpeningId(current => {
      const next = { ...current };
      delete next[jobOpeningId];
      return next;
    });
    if (!checked && jobOpeningIds.length === 1) setInterviewerPreferenceText('');
  };
  const decideExistingAffiliation = (affiliationId: string, keep: boolean) => {
    setRetainedAffiliationIds(current => keep
      ? [...new Set([...current.filter(id => id !== affiliationId), affiliationId])]
      : current.filter(id => id !== affiliationId));
    setEndedAffiliationIds(current => keep
      ? current.filter(id => id !== affiliationId)
      : [...new Set([...current.filter(id => id !== affiliationId), affiliationId])]);
  };

  const submit = async () => {
    if (!plan || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const selection: FactionAdmissionSelection = {
        territorialOptionIds,
        requestMembership,
        jobOpeningIds,
        jobSkillIdByOpeningId,
        ...(jobOpeningIds.length > 0 || customProfessionEnabled ? (interviewerPreferenceText.trim() ? { interviewerPreferenceText: interviewerPreferenceText.trim() } : {}) : {}),
        ...(customProfessionRequest ? { customProfessionRequest } : {}),
        retainExistingTerritorialAffiliationIds: retainedAffiliationIds,
        endExistingTerritorialAffiliationIds: endedAffiliationIds,
      };
      const result = await submitFactionAdmissionApplication({
        factionId,
        applicantCharacterId,
        requestId: newRequestId(),
        selection,
      });
      setMessage(`已提交统一准入申请（${result.selectedDimensions.join(' / ')}），目前为待审批状态；尚未获得国籍/居民身份、正式会员资格或雇佣合同。`);
      refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async (application: FactionAdmissionApplicationRecord) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await withdrawFactionAdmissionApplication({
        factionId,
        applicantCharacterId,
        requestId: newRequestId(),
        applicationId: application.applicationId,
      });
      setMessage('已撤回待审批申请；既有 A/B/C 身份与合同不受影响。');
      refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  if (!plan) return <section className="rounded-lg border border-gray-700 bg-gray-900/60 p-3 text-xs text-red-300">{error || '无法读取组织准入条件。'}</section>;

  return <section className="mt-3 space-y-3 rounded-lg border border-indigo-900/70 bg-gray-950/60 p-3">
    <div className="flex items-center justify-between gap-2">
      <div><h4 className="text-sm font-semibold text-indigo-200">统一 A / B / C 准入申请</h4>
        <p className="text-[10px] text-gray-500">按当前真实法域授权、成员政策与招聘岗位明确选择；可组合申请，不会自动推断其他身份。</p></div>
      <button type="button" disabled={busy} onClick={refresh} className="rounded bg-gray-800 px-2 py-1 text-[10px] text-gray-300">刷新条件</button>
    </div>

    {plan.errors.length > 0 && <div className="rounded border border-red-900/60 bg-red-950/30 p-2 text-[10px] text-red-300">
      分层准入条件提示（仅阻止对应维度，不影响其他独立维度）：
      {(['A', 'B', 'C'] as const).filter(dimension => dimensionHasErrors(dimension)).map(dimension =>
        <div key={dimension} className="mt-1">{dimension} 层：{(plan.dimensionErrors?.[dimension] ?? plan.errors).join('；')}</div>)}
    </div>}
    {plan.warnings.map((warning, index) => <p key={index} className="text-[10px] text-amber-400">{warning}</p>)}

    <div className="space-y-2">
      <div className="text-xs font-semibold text-emerald-300">A 层 · 领地身份</div>
      {plan.territorial.length === 0 ? <p className="text-[10px] text-gray-600">当前组织没有明确配置可由其签发的领地居民、公民或军籍身份。</p>
        : plan.territorial.map(option => <label key={option.optionId} className="flex items-start gap-2 rounded bg-gray-900/70 p-2 text-xs text-gray-300">
          <input type="checkbox" className="mt-0.5" disabled={busy || dimensionHasErrors('A') || option.alreadyActive}
            checked={territorialOptionIds.includes(option.optionId)}
            onChange={event => toggleTerritorial(option.optionId, event.target.checked)} />
          <span>{option.kind === 'citizen' ? '申请公民/国籍' : option.kind === 'resident' ? '申请居民身份' : `申请军籍（${option.militaryFactionId}）`}
            <span className="ml-2 text-gray-500">{option.territoryName} · {option.territoryKind === 'country' ? '国家' : '城市'}</span>
            {option.alreadyActive && <span className="ml-2 text-amber-500">已拥有</span>}
          </span>
        </label>)}
      {territorialOptionIds.length > 0 && plan.existingActiveTerritorialAffiliations.length > 0 && <div className="rounded border border-amber-900/50 p-2 space-y-2">
        <p className="text-[10px] text-amber-300">新增 A 层身份不会覆盖旧国籍或居民身份。请逐条明确保留或放弃；军籍不能在此自助退役。</p>
        {plan.existingActiveTerritorialAffiliations.map(row => <div key={row.affiliationId} className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-400">
          <span>{row.territoryNameSnapshot} · {row.kind} · {row.affiliationId}</span>
          <span className="flex gap-2">
            <label className="flex items-center gap-1"><input type="checkbox" disabled={busy || row.kind === 'military'}
              checked={retainedAffiliationIds.includes(row.affiliationId)}
              onChange={event => decideExistingAffiliation(row.affiliationId, event.target.checked)} />保留</label>
            <label className="flex items-center gap-1"><input type="checkbox" disabled={busy || row.kind === 'military'}
              checked={endedAffiliationIds.includes(row.affiliationId)}
              onChange={event => decideExistingAffiliation(row.affiliationId, !event.target.checked)} />放弃</label>
            {row.kind === 'military' && <span className="text-amber-500">需军事主管机关办理退役</span>}
          </span>
        </div>)}
      </div>}
    </div>

    <div className="space-y-2 border-t border-gray-800 pt-2">
      <div className="text-xs font-semibold text-sky-300">B 层 · 组织正式成员 / 会员</div>
      {!plan.membership ? <p className="text-[10px] text-gray-600">该组织没有启用新的五级成员计划；不会把旧姓名名单自动迁移为会员身份。</p>
        : <label className="flex items-center gap-2 text-xs text-gray-300">
          <input type="checkbox" disabled={busy || dimensionHasErrors('B') || plan.existingActiveMembership}
            checked={requestMembership}
            onChange={event => setRequestMembership(event.target.checked)} />
          申请加入为{plan.membership.programLabel}
          {plan.existingActiveMembership && <span className="text-amber-500">已拥有有效成员身份</span>}
        </label>}
    </div>

    <div className="space-y-2 border-t border-gray-800 pt-2">
      <div className="text-xs font-semibold text-cyan-300">C 层 · 运营职位 / 雇佣（主角专属直接应聘）</div>
      <p className="text-[10px] text-gray-500">主角可直接申请开放岗位，无需先取得 B 层成员身份；仍须通过岗位技能、职位等级、面试、薪资与雇主资金审核。若需同步取得 A/B 层身份，请在本次申请中分别明确选择并提交审批；不会自动推断或授予。</p>
      {plan.jobs.length === 0 ? <p className="text-[10px] text-gray-600">当前没有可申请的开放岗位。</p>
        : plan.jobs.map(job => <div key={job.jobOpeningId} className="rounded bg-gray-900/70 p-2 space-y-1">
          <label className="flex items-start gap-2 text-xs text-gray-300">
            <input type="checkbox" className="mt-0.5" disabled={busy || customProfessionEnabled || dimensionHasErrors('C') || plan.existingActiveEmploymentJobOpeningIds.includes(job.jobOpeningId) || job.eligibleSkills.length === 0}
              checked={jobOpeningIds.includes(job.jobOpeningId)}
              onChange={event => toggleJob(job.jobOpeningId, event.target.checked)} />
            <span>{job.title} · 技能资格 {job.skillTier}/12
              {job.gradeMode === 'five-tier' ? ` · C 层第 ${job.organizationPositionTier} 阶` : ' · 旧岗位未配置 C 五阶'}
              <span className="ml-2 text-gray-500">剩余名额 {job.openingsRemaining}</span>
              {plan.existingActiveEmploymentJobOpeningIds.includes(job.jobOpeningId) && <span className="ml-2 text-amber-500">已有此岗位合同</span>}
            </span>
          </label>
          {jobOpeningIds.includes(job.jobOpeningId) && <label className="ml-6 block text-[10px] text-gray-400">选择本次应聘使用的技能
            <select className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-1 text-xs" disabled={busy || customProfessionEnabled}
              value={jobSkillIdByOpeningId[job.jobOpeningId] || ''}
              onChange={event => setJobSkillIdByOpeningId(current => ({ ...current, [job.jobOpeningId]: event.target.value }))}>
              <option value="">请选择符合岗位要求的技能</option>
              {job.eligibleSkills.map(skill => <option key={skill.skillId} value={skill.skillId}>{skill.skillName} · {skill.tier} 阶</option>)}
            </select>
          </label>}
        </div>)}
      {isPlayerApplicant && <div className="rounded border border-amber-900/60 bg-amber-950/10 p-2 space-y-2">
        <label className="flex items-center gap-2 text-xs text-amber-200"><input type="checkbox" disabled={busy || dimensionHasErrors('C') || hasEligibleStandardJob} checked={customProfessionEnabled} onChange={event => {
          const enabled = event.target.checked; setCustomProfessionEnabled(enabled);
          if (enabled) { setJobOpeningIds([]); setJobSkillIdByOpeningId({}); }
        }} />破格应聘 / 自拟职业（仅玩家主角；须经完整面试及薪资确认）</label>
        {customProfessionEnabled && <div className="space-y-2 text-[10px] text-gray-300">
          <p>本申请仅记录自拟岗位意向，不会立即创建职业定义、公开岗位或雇佣合同。必须引用已激活的固定薪资范围职业定义及主角已有相关技能；最终薪资报价仍受该定义的薪资区间约束。</p>
          <label className="block">薪资与技能参考职业定义
            <select value={customProfessionReferenceId} disabled={busy || !customProfessionReferences.length} onChange={event => { setCustomProfessionReferenceId(event.target.value); setCustomProfessionSkillId(''); }} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs">
              <option value="">请选择已激活的固定薪资范围定义</option>
              {customProfessionReferences.map(row => <option key={row.id} value={row.id}>{row.displayName} · {row.salaryPolicy.kind === 'fixed-range' ? row.salaryPolicy.minimumAnnualSalary + '–' + row.salaryPolicy.maximumAnnualSalary + ' ' + row.salaryPolicy.currencyId : ''}</option>)}
            </select>
          </label>
          <label className="block">自拟职业名称<input value={customProfessionName} maxLength={80} disabled={busy} onChange={event => setCustomProfessionName(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs" placeholder="填写希望应聘的具体职业名称" /></label>
          <label className="block">岗位职责与具体信息<textarea value={customProfessionDuties} maxLength={1200} rows={3} disabled={busy} onChange={event => setCustomProfessionDuties(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs" placeholder="描述岗位工作内容、职责边界、业务范围与预期交付。" /></label>
          <label className="block">职业经验<textarea value={customProfessionCareerExperience} maxLength={1200} rows={2} disabled={busy} onChange={event => setCustomProfessionCareerExperience(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs" placeholder="填写相关职业实践、项目经验与已完成工作（可选）。" /></label>
          <label className="block">专业背景<textarea value={customProfessionBackground} maxLength={1200} rows={2} disabled={busy} onChange={event => setCustomProfessionBackground(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs" placeholder="填写相关专业知识、训练经历与背景（可选）。" /></label>
          <label className="block">用于证明相关经验的主角技能
            <select value={customProfessionSkillId} disabled={busy || !customProfessionSkillOptions.length} onChange={event => setCustomProfessionSkillId(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs">
              <option value="">请选择与参考职业技能树匹配的已有技能</option>
              {customProfessionSkillOptions.map(skill => <option key={skill.id} value={skill.id}>{skill.name} · {(skill as any).tier} 阶</option>)}
            </select>
          </label>
          {selectedCustomProfessionReference?.salaryPolicy.kind === 'fixed-range' && <p className="text-amber-300">参考薪资范围：{selectedCustomProfessionReference.salaryPolicy.minimumAnnualSalary}–{selectedCustomProfessionReference.salaryPolicy.maximumAnnualSalary} {selectedCustomProfessionReference.salaryPolicy.currencyId}；面试报价的 ±20% 调整区间必须完整落在该范围内。</p>}
          {hasEligibleStandardJob && <p className="text-amber-300">当前存在主角已符合技能资格的正常开放岗位；破格自拟职业申请仅用于没有适配岗位的情况。</p>}
          {customProfessionEnabled && !customProfessionReferences.length && <p className="text-amber-300">当前没有已激活、可重复且固定薪资范围的职业定义。请先在职业定义库完成规则验证与激活，再使用破格职业申请。</p>}
          {customProfessionEnabled && selectedCustomProfessionReference && !customProfessionSkillOptions.length && <p className="text-amber-300">当前主角没有与参考职业技能树匹配且不超过势力等阶的已有技能，无法提交该自拟职业。</p>}
          {customProfessionEnabled && !customProfessionReady && <p className="text-red-300">{customProfessionValidationMessage}</p>}
        </div>}
      </div>}
      {(jobOpeningIds.length > 0 || customProfessionEnabled) && <label className="ml-6 block text-[10px] text-gray-400">
        面试官偏好（可选，最多 1200 字）
        <textarea value={interviewerPreferenceText} maxLength={1200} rows={3} disabled={busy}
          onChange={event => setInterviewerPreferenceText(event.target.value)}
          placeholder="描述希望面试官熟悉的岗位经验、部门视角或评估重点。此处仅记录偏好，不代表面试官已经生成、应聘已通过或获得职位权限。"
          className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs text-gray-200" />
        <span className="text-[10px] text-gray-600">{interviewerPreferenceText.length}/1200 · 此文本仅用于后续面试官候选视角参考，不会创建人物或授权。</span>
      </label>}
    </div>

    {pendingApplications.length > 0 && <div className="space-y-2 border-t border-gray-800 pt-2">
      <div className="text-xs font-semibold text-amber-300">待审批申请</div>
      {pendingApplications.map(application => <div key={application.applicationId} className="space-y-2 rounded border border-gray-800 p-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-400">
          <span>
            {application.selectedDimensions.map(dimension => `${dimension}:${application.dimensionStatuses?.[dimension] || 'pending'}`).join(' / ')}
            · {application.status === 'partially-approved' ? '部分完成，等待其余维度审批' : '等待审批'}
          </span>
          {application.status === 'pending' && <button type="button" disabled={busy}
            onClick={() => withdraw(application)} className="rounded bg-gray-800 px-2 py-1 text-red-300">撤回申请</button>}
        </div>
        {application.selectedDimensions.includes('C') && application.dimensionStatuses?.C === 'pending' &&
          <FactionAdmissionInterviewPanel
            factionId={factionId}
            applicantCharacterId={applicantCharacterId}
            application={application}
          />}
      </div>)}
    </div>}

    {message && <p className="text-xs text-emerald-300">{message}</p>}
    {error && <p className="text-xs text-red-300">{error}</p>}
    <button type="button" disabled={busy
      || (territorialOptionIds.length > 0 && dimensionHasErrors('A'))
      || (requestMembership && dimensionHasErrors('B'))
      || (jobOpeningIds.length > 0 && dimensionHasErrors('C'))
      || (!territorialOptionIds.length && !requestMembership && !jobOpeningIds.length && !customProfessionEnabled)
      || jobOpeningIds.some(id => !jobSkillIdByOpeningId[id])
      || (customProfessionEnabled && !customProfessionReady)
      || (territorialOptionIds.length > 0 && plan.existingActiveTerritorialAffiliations.some(row =>
        !retainedAffiliationIds.includes(row.affiliationId) && !endedAffiliationIds.includes(row.affiliationId)))}
      onClick={submit}
      className="w-full rounded bg-indigo-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
      {busy ? '处理中…' : '提交所选维度的统一准入申请'}
    </button>
    <p className="text-[10px] text-gray-600">提交只创建待审批申请，不会立即授予领地身份、正式会员资格或雇佣合同。A/B/C 审批仍由各自授权主体处理。</p>
  </section>;
}
