import { useEffect, useMemo, useState } from 'react';
import type { Character } from '../types';
import type { FactionAdmissionApplicationRecord, FactionAdmissionInterviewerDraftV1 } from '../domain/factionAdmissionRules';
import { useInventoryStore } from '../stores/useInventoryStore';
import { preparePlayerJobInterviewForAdmission, selectPlayerJobInterviewersForAdmission, materializeSelectedPlayerJobInterviewersForAdmission, savePlayerJobInterviewStrategyForAdmission, evaluatePlayerJobInterviewStrategyForAdmission, startPlayerJobInterviewRoundForAdmission, evaluatePlayerJobInterviewRoundForAdmission, decidePlayerJobInterviewRoundForAdmission } from '../services/factionAdmissionInterviewService';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useWorldStore } from '../stores/useWorldStore';
import { allWorldFactions } from '../domain/worldTerritory';
import { createFactionAdmissionCustomProfessionSnapshotV1 } from '../domain/factionAdmissionRules';
import { resolveCurrentProfessionDefinitionCatalogV1 } from '../domain/professionDefinitionLibrary';
import { bindPlayerInterviewSalaryQuoteV1 } from '../domain/playerJobInterviewSalaryPolicy';
import { acceptPlayerInterviewSalaryQuoteForAdmission } from '../services/factionAdmissionInterviewService';

interface Props {
  factionId: string;
  applicantCharacterId: string;
  application: FactionAdmissionApplicationRecord;
}

const CHARACTER_FIELD_LABELS: Record<string, string> = {
  name: '姓名', gender: '性别', age: '年龄', ageInDays: '年龄（天）', lifespanDays: '总寿命（天）',
  description: '人物简介', height: '身高', bodyType: '体型', location: '当前位置',
  personalityTraitsText: '性格特征', motivation: '人物动机', charm: '魅力',
  portraitUrl: '头像', fullBodyPortraitUrl: '全身立绘', stats: '基础属性', attributes: '扩展属性',
  assets: '资产与资金', skills: '技能', professions: '职业经历', combatStats: '战斗属性',
  affinities: '倾向与亲和', preferences: '偏好', relationships: '关系记录',
  equipment: '装备', isFollowed: '关注状态', combatResources: '当前战斗资源',
  combatStatus: '战斗状态', currentActivity: '当前活动', lastWorldSimulationAt: '最近模拟时间',
};

function makeRequestId(action: 'prepare' | 'select' | 'materialize' | 'strategy' | 'strategy-review' | 'scene' | 'scene-result' | 'round-decision' | 'salary-accept'): string {
  const cryptoApi = globalThis.crypto;
  const nonce = cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `player-interview:${action}:${nonce}`;
}

function formatCharacterValue(value: unknown): string {
  if (value === undefined) return '未提供';
  if (value === null) return '无';
  if (typeof value === 'string') return value || '空';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

function safeImageUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? value : null;
  } catch {
    return null;
  }
}

function CandidateProfile({ candidate }: { candidate: FactionAdmissionInterviewerDraftV1 }) {
  const [expanded, setExpanded] = useState(false);
  const character = candidate.character as Character;
  const fields = Object.entries(character).filter(([key]) => key !== 'characterId' && key !== 'entityVersion');
  const portraitUrl = safeImageUrl(character.portraitUrl);
  const fullBodyPortraitUrl = safeImageUrl(character.fullBodyPortraitUrl);

  return <article className="rounded border border-gray-700 bg-gray-950/70 p-2">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 items-start gap-2">
        {portraitUrl && <img src={portraitUrl} alt="" className="h-14 w-14 rounded border border-gray-700 object-cover" />}
        <div className="min-w-0">
          <div className="text-xs font-semibold text-gray-100">{candidate.ordinal}. {character.name}</div>
          <div className="text-[10px] text-gray-400">{character.gender} · {character.age} 岁 · {candidate.interviewRole}</div>
          <div className="text-[10px] text-gray-500">{candidate.departmentPerspective}</div>
        </div>
      </div>
      <button type="button" onClick={() => setExpanded(value => !value)}
        className="rounded bg-gray-800 px-2 py-1 text-[10px] text-indigo-200">
        {expanded ? '收起完整人物面板' : '查看完整人物面板'}
      </button>
    </div>
    <p className="mt-2 text-[10px] text-gray-300">{candidate.selectionRationale}</p>
    {expanded && <div className="mt-2 space-y-2 border-t border-gray-800 pt-2">
      {fullBodyPortraitUrl && <img src={fullBodyPortraitUrl} alt="" className="max-h-72 max-w-full rounded border border-gray-700 object-contain" />}
      <div className="grid gap-2 md:grid-cols-2">
        {fields.map(([key, value]) => <div key={key} className="min-w-0 rounded bg-gray-900/70 p-2">
          <div className="mb-1 text-[10px] font-semibold text-sky-200">{CHARACTER_FIELD_LABELS[key] || key}</div>
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words text-[10px] leading-relaxed text-gray-300">{formatCharacterValue(value)}</pre>
        </div>)}
      </div>
      {candidate.materializedCharacterId
        ? <p className="text-[10px] text-emerald-300">已建立真实人物 · CharacterId：{candidate.materializedCharacterId}</p>
        : <p className="text-[10px] text-amber-400">此资料尚无 CharacterId，不属于世界中的现存人物；未创建关系、成员身份、雇佣合同或权限。</p>}
    </div>}
  </article>;
}

export function FactionAdmissionInterviewPanel({ factionId, applicantCharacterId, application }: Props) {
  const aiConfig = useSettingsStore(state => state.aiConfig);
  const countries = useWorldStore(state => state.countries);
  const isProtagonist = useCharacterStore(state => state.getProtagonist()?.characterId === applicantCharacterId);
  const interview = application.playerInterview;
  const candidates = useMemo(() => interview?.candidates ?? [], [interview?.candidates]);
  const candidateIds = useMemo(() => new Set(candidates.map(row => row.candidateId)), [candidates]);
  const [selectedIds, setSelectedIds] = useState<string[]>(interview?.selectedCandidateIds || []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const inventory = useInventoryStore(state => state.inventory);
  const protagonist = useCharacterStore(state => state.getProtagonist());
  const roundProgress = interview?.roundProgress;
  const activeRoundNumber = interview?.status === 'interview-in-progress' && roundProgress?.status === 'continued'
    ? roundProgress.nextRoundNumber || ((roundProgress.currentRound + 1) as 2 | 3 | 4 | 5 | 6 | 7)
    : 1;
  const savedStrategy = activeRoundNumber === 1 ? interview?.strategy
    : roundProgress?.roundStrategies?.find(row => row.round === activeRoundNumber);
  const professionLibrary = useWorldStore(state => state.professionDefinitionLibrary);
  const professionDefinitions = useMemo(() => resolveCurrentProfessionDefinitionCatalogV1(professionLibrary, { includeRetired: true }), [professionLibrary]);
  const salaryOpenings = useMemo(() => {
    const factions = allWorldFactions(countries || []).filter(row => row.id === factionId);
    if (factions.length !== 1 || !application.selectedJobOptions.length) return [];
    const faction = factions[0];
    if (application.selection.customProfessionRequest) {
      const applicants = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === application.applicantCharacterId);
      if (applicants.length !== 1 || application.selectedJobOptions.length !== 1) return [];
      try {
        const snapshot = createFactionAdmissionCustomProfessionSnapshotV1({
          faction, applicant: applicants[0], request: application.selection.customProfessionRequest,
          applicationId: application.applicationId, professionDefinitions,
        });
        const stored = application.selectedJobOptions[0];
        if (stored.jobOpeningId !== snapshot.jobOption.jobOpeningId
          || JSON.stringify(stored.customProfession) !== JSON.stringify(snapshot.jobOption.customProfession)) return [];
        return [{ id: snapshot.opening.id, annualSalary: snapshot.opening.annualSalary, title: snapshot.opening.title }];
      } catch { return []; }
    }
    return application.selectedJobOptions.map(option => {
      const matches = (faction.jobOpenings || []).filter(row => row.id === option.jobOpeningId);
      if (matches.length !== 1 || !matches[0].active || matches[0].openingsRemaining <= 0) return null;
      return { id: matches[0].id, annualSalary: matches[0].annualSalary, title: matches[0].title };
    }).filter((row): row is { id: string; annualSalary: number; title: string } => row !== null);
  }, [countries, factionId, application.selectedJobOptions, application.selection.customProfessionRequest, application.applicantCharacterId, application.applicationId, professionDefinitions]);
  const salaryQuotePreview = useMemo(() => {
    if (!roundProgress || roundProgress.status !== 'passed'
      || interview?.status !== 'completed'
      || salaryOpenings.length !== application.selectedJobOptions.length) return [];
    try {
      return salaryOpenings.map(opening => bindPlayerInterviewSalaryQuoteV1({
        progress: roundProgress,
        selectedJobOpeningIds: application.selectedJobOptions.map(row => row.jobOpeningId),
        opening,
      }));
    } catch {
      return [];
    }
  }, [roundProgress, interview?.status, salaryOpenings, application.selectedJobOptions]);
  const [generalStrategyText, setGeneralStrategyText] = useState(savedStrategy?.general.text || '');
  const [generalStrategyLocked, setGeneralStrategyLocked] = useState(savedStrategy?.general.locked || false);
  const [offeredItemIds, setOfferedItemIds] = useState<string[]>(savedStrategy?.itemOffer?.itemIds || []);
  const [itemTargetKind, setItemTargetKind] = useState<'faction' | 'interviewer'>(savedStrategy?.itemOffer?.targetKind || 'faction');
  const [itemTargetCharacterId, setItemTargetCharacterId] = useState(savedStrategy?.itemOffer?.targetCharacterId || '');
  const [itemStrategyText, setItemStrategyText] = useState(savedStrategy?.itemOffer?.description || '');
  const [itemStrategyLocked, setItemStrategyLocked] = useState(savedStrategy?.itemOffer?.locked || false);
  const [cashAmount, setCashAmount] = useState(savedStrategy?.cashOffer?.amount ? String(savedStrategy.cashOffer.amount) : '');
  const [cashPurpose, setCashPurpose] = useState<'bribe' | 'capital-injection' | 'equity-investment'>(savedStrategy?.cashOffer?.purpose || 'bribe');
  const [cashStrategyText, setCashStrategyText] = useState(savedStrategy?.cashOffer?.description || '');
  const [cashStrategyLocked, setCashStrategyLocked] = useState(savedStrategy?.cashOffer?.locked || false);
  const [affectionStrategyText, setAffectionStrategyText] = useState(savedStrategy?.affectionOffer?.description || '');
  const [affectionStrategyLocked, setAffectionStrategyLocked] = useState(savedStrategy?.affectionOffer?.locked || false);
  const [confirmStrategyLock, setConfirmStrategyLock] = useState(false);

  useEffect(() => {
    setSelectedIds((interview?.selectedCandidateIds || []).filter(id => candidateIds.has(id)));
  }, [application.applicationId, interview?.generationRequestId, interview?.revision, candidateIds]);

  useEffect(() => {
    const saved = activeRoundNumber === 1 ? interview?.strategy
      : interview?.roundProgress?.roundStrategies?.find(row => row.round === activeRoundNumber);
    setGeneralStrategyText(saved?.general.text || '');
    setGeneralStrategyLocked(saved?.general.locked || false);
    setOfferedItemIds(saved?.itemOffer?.itemIds || []);
    setItemTargetKind(saved?.itemOffer?.targetKind || 'faction');
    setItemTargetCharacterId(saved?.itemOffer?.targetCharacterId || '');
    setItemStrategyText(saved?.itemOffer?.description || '');
    setItemStrategyLocked(saved?.itemOffer?.locked || false);
    setCashAmount(saved?.cashOffer?.amount ? String(saved.cashOffer.amount) : '');
    setCashPurpose(saved?.cashOffer?.purpose || 'bribe');
    setCashStrategyText(saved?.cashOffer?.description || '');
    setCashStrategyLocked(saved?.cashOffer?.locked || false);
    setAffectionStrategyText(saved?.affectionOffer?.description || '');
    setAffectionStrategyLocked(saved?.affectionOffer?.locked || false);
    setConfirmStrategyLock(false);
  }, [application.applicationId, interview?.revision, activeRoundNumber, savedStrategy?.revision, savedStrategy?.evaluation?.evaluationFingerprint]);

  const toggleCandidate = (candidateId: string, checked: boolean) => {
    setSelectedIds(current => {
      if (checked) {
        if (current.includes(candidateId) || current.length >= 3 || !candidateIds.has(candidateId)) return current;
        return [...current, candidateId];
      }
      return current.filter(id => id !== candidateId);
    });
  };

  const prepareCandidates = async () => {
    if (busy || interview) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await preparePlayerJobInterviewForAdmission({
        factionId,
        applicationId: application.applicationId,
        actorCharacterId: applicantCharacterId,
        requestId: makeRequestId('prepare'),
        aiConfig,
      });
      setMessage('三名面试官候选资料已生成并保存。请查看完整人物面板，再选择一至三名参加面试。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const materializeSelected = async () => {
    if (busy || interview?.status !== 'interviewers-selected' || selectedIds.length < 1 || selectedIds.length > 3
      || selectedIds.join('|') !== (interview.selectedCandidateIds || []).join('|')) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await materializeSelectedPlayerJobInterviewersForAdmission({ factionId, applicationId: application.applicationId,
        actorCharacterId: applicantCharacterId, requestId: makeRequestId('materialize') });
      setMessage('已将选中的面试官登记为真实游戏人物。没有授予组织成员或雇佣身份，也没有转移物品或资金。');
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };

  const selectedFemaleTargets = candidates.filter(candidate =>
    selectedIds.includes(candidate.candidateId)
    && candidate.materializedCharacterId
    && candidate.character.gender === '女性'
  );
  const strategyIsLocked = savedStrategy?.status === 'locked';

  const saveStrategy = async (lockStrategy: boolean) => {
    if (busy || strategyIsLocked || !((activeRoundNumber === 1 && interview?.status === 'interviewers-materialized' && !roundProgress)
      || (activeRoundNumber > 1 && interview?.status === 'interview-in-progress' && roundProgress?.status === 'continued'
        && roundProgress.nextRoundNumber === activeRoundNumber))) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const parsedCash = cashAmount.trim() ? Number(cashAmount) : 0;
      if (!Number.isSafeInteger(parsedCash) || parsedCash < 0) throw new Error('资金投入必须为非负整数。');
      await savePlayerJobInterviewStrategyForAdmission({
        factionId,
        applicationId: application.applicationId,
        actorCharacterId: applicantCharacterId,
        requestId: makeRequestId('strategy'),
        roundNumber: activeRoundNumber as 1 | 2 | 3 | 4 | 5 | 6 | 7,
        generalText: generalStrategyText,
        generalLocked: generalStrategyLocked,
        itemOffer: offeredItemIds.length ? {
          itemIds: offeredItemIds,
          targetKind: itemTargetKind,
          ...(itemTargetKind === 'interviewer' ? { targetCharacterId: itemTargetCharacterId } : {}),
          description: itemStrategyText,
          locked: itemStrategyLocked,
        } : undefined,
        cashOffer: parsedCash > 0 ? {
          amount: parsedCash,
          purpose: cashPurpose,
          description: cashStrategyText,
          locked: cashStrategyLocked,
        } : undefined,
        affectionOffer: selectedFemaleTargets.length ? {
          description: affectionStrategyText,
          locked: affectionStrategyLocked,
        } : undefined,
        lockStrategy,
      });
      setConfirmStrategyLock(false);
      setMessage(lockStrategy
        ? '本轮面试策略已锁定。此步骤只保存投入意向，尚未转移物品、扣除资金或推进场景。'
        : '面试策略草稿已保存。投入意向尚未执行，仍可修改后再次保存。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const evaluateStrategy = async () => {
    if (busy || !savedStrategy || savedStrategy.status !== 'locked' || savedStrategy.evaluation
      || !((activeRoundNumber === 1 && interview?.status === 'interviewers-materialized' && !roundProgress)
        || (activeRoundNumber > 1 && interview?.status === 'interview-in-progress' && roundProgress?.status === 'continued'
          && roundProgress.nextRoundNumber === activeRoundNumber))) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await evaluatePlayerJobInterviewStrategyForAdmission({
        factionId, applicationId: application.applicationId, actorCharacterId: applicantCharacterId,
        requestId: makeRequestId('strategy-review'), roundNumber: activeRoundNumber as 1 | 2 | 3 | 4 | 5 | 6 | 7, aiConfig,
      });
      setMessage('策略文本与系统数值评估已保存。当前仍未生成面试场景、扣除资金、转移物品或改变关系；最终结果要在场景轮次结束后判定。');
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };

  const acceptSalaryQuotes = async () => {
    if (busy || interview?.status !== 'completed' || roundProgress?.status !== 'passed'
      || interview.salaryAcceptance || salaryQuotePreview.length !== application.selection.jobOpeningIds.length) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await acceptPlayerInterviewSalaryQuoteForAdmission({
        factionId, applicationId: application.applicationId, actorCharacterId: applicantCharacterId,
        requestId: makeRequestId('salary-accept'),
      });
      setMessage('已接受本轮面试对应的全部岗位薪酬报价。正式入职仍须通过 C 层授权审批；当前未建立雇佣合同。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const decideRound = async (decision: 'continue' | 'finish-now') => {
    if (busy || interview?.status !== 'interview-in-progress'
      || interview.roundProgress?.status !== 'round-result-ready') return;
    setBusy(true); setError(''); setMessage('');
    try {
      await decidePlayerJobInterviewRoundForAdmission({
        factionId, applicationId: application.applicationId, actorCharacterId: applicantCharacterId,
        requestId: makeRequestId('round-decision'), decision,
      });
      setMessage(decision === 'finish-now'
        ? '已确认以当前轮面试结果结束本次面试。后续仍需通过原有 C 层授权审核及正式雇佣流程。'
        : '已确认继续面试，下一轮策略阶段已开启；当前尚未生成下一轮场景。');
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };

  const evaluateRoundResult = async () => {
    if (busy || interview?.status !== 'interview-in-progress' || interview.roundProgress?.status !== 'awaiting-round-result') return;
    setBusy(true); setError(''); setMessage('');
    try {
      await evaluatePlayerJobInterviewRoundForAdmission({
        factionId, applicationId: application.applicationId, actorCharacterId: applicantCharacterId,
        requestId: makeRequestId('scene-result'), aiConfig,
      });
      setMessage('本轮异步结果面板已生成：关系与职业匹配由系统规则计算，模拟心声已标记为 AI 假设。');
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };

  const startInterviewRound = async () => {
    const roundNumber = activeRoundNumber;
    const canStart = roundNumber === 1
      ? interview?.status === 'interviewers-materialized' && !roundProgress
      : interview?.status === 'interview-in-progress' && roundProgress?.status === 'continued'
        && roundProgress.nextRoundNumber === roundNumber;
    if (busy || !canStart || savedStrategy?.round !== roundNumber
      || savedStrategy.status !== 'locked' || !savedStrategy.evaluation) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await startPlayerJobInterviewRoundForAdmission({
        factionId,
        applicationId: application.applicationId,
        actorCharacterId: applicantCharacterId,
        requestId: makeRequestId('scene'),
        roundNumber,
      });
      setMessage(`第 ${roundNumber} 轮场景已通过当前模式提交，正在生成异步面试结果面板…`);
      await evaluatePlayerJobInterviewRoundForAdmission({
        factionId, applicationId: application.applicationId, actorCharacterId: applicantCharacterId,
        requestId: makeRequestId('scene-result'), aiConfig,
      });
      setMessage(`第 ${roundNumber} 轮面试结果面板已生成。关系和职业匹配由系统规则计算；模拟心声为非权威 AI 假设。`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const saveSelection = async () => {
    if (busy || selectedIds.length < 1 || selectedIds.length > 3) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await selectPlayerJobInterviewersForAdmission({
        factionId,
        applicationId: application.applicationId,
        actorCharacterId: applicantCharacterId,
        requestId: makeRequestId('select'),
        selectedCandidateIds: selectedIds,
      });
      setMessage(`已保存 ${selectedIds.length} 名面试官的选择。面试场景尚未开始，也未创建真实人物或雇佣关系。`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  if (!isProtagonist) return null;

  return <section className="space-y-2 rounded border border-indigo-900/60 bg-gray-900/50 p-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div className="text-xs font-semibold text-indigo-200">PRE-10 · 玩家主导面试官选择</div>
        <p className="text-[10px] text-gray-500">生成三名成年面试官的完整人物资料，再由玩家选择一至三名；不会直接创建世界人物。</p>
      </div>
      {!interview && <button type="button" disabled={busy} onClick={prepareCandidates}
        className="rounded bg-indigo-700 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">
        {busy ? '生成中…' : '生成三名面试官'}
      </button>}
    </div>
    {application.selection.customProfessionRequest && <div className="rounded border border-amber-900/60 bg-amber-950/10 p-2 text-[10px] text-gray-300 space-y-1">
      <div className="font-semibold text-amber-200">自拟职业破格申请 · 尚未创建正式岗位或合同</div>
      <div>职业：{application.selection.customProfessionRequest.professionName}</div>
      <div>职责：{application.selection.customProfessionRequest.duties}</div>
      {application.selection.customProfessionRequest.careerExperience && <div>职业经验：{application.selection.customProfessionRequest.careerExperience}</div>}
      {application.selection.customProfessionRequest.professionalBackground && <div>专业背景：{application.selection.customProfessionRequest.professionalBackground}</div>}
      {application.selectedJobOptions[0]?.customProfession && <div>薪资参考区间：{application.selectedJobOptions[0].customProfession.minimumAnnualSalary}–{application.selectedJobOptions[0].customProfession.maximumAnnualSalary} {application.selectedJobOptions[0].customProfession.currencyId}</div>}
      <div className="text-gray-500">只有完成七轮面试、玩家接受薪资报价并获授权审批通过后，才会创建一次性岗位与雇佣合同。</div>
    </div>}
    {!interview && <p className="text-[10px] text-gray-400">面试官偏好：{application.selection.interviewerPreferenceText?.trim() || '未额外指定；将结合组织和岗位属性生成差异化面试官。'}</p>}
    {interview && <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-400">
        <span>候选面板已保存 · {candidates.length}/3 · 修订 {interview.revision}</span>
        <span>{interview.status === 'interviewers-selected' ? `已选 ${interview.selectedCandidateIds.length} 名` : interview.status === 'interviewers-materialized' ? '面试阵容已建立' : interview.status === 'interview-in-progress' ? '面试进行中' : interview.status === 'completed' ? '面试已结束' : interview.status === 'cancelled' ? '面试已取消' : '等待玩家选择'}</span>
      </div>
      <div className="space-y-2">
        {candidates.map(candidate => <div key={candidate.candidateId} className="space-y-1">
          <label className="flex items-center gap-2 text-[10px] text-gray-300">
            <input type="checkbox" checked={selectedIds.includes(candidate.candidateId)}
              disabled={busy || ['interviewers-materialized', 'interview-in-progress', 'completed', 'cancelled'].includes(interview.status) || (!selectedIds.includes(candidate.candidateId) && selectedIds.length >= 3)}
              onChange={event => toggleCandidate(candidate.candidateId, event.target.checked)} />
            选择参加面试
          </label>
          <CandidateProfile candidate={candidate} />
        </div>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] text-gray-500">已选 {selectedIds.length}/3（必须至少选择 1 名）。</span>
        {['candidate-drafts-ready', 'interviewers-selected'].includes(interview.status) && <button type="button" disabled={busy || selectedIds.length < 1 || selectedIds.length > 3
          || selectedIds.join('|') === (interview.selectedCandidateIds || []).join('|')}
          onClick={saveSelection}
          className="rounded bg-emerald-700 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">
          {busy ? '保存中…' : '保存面试官选择'}
        </button>}
      </div>
      {interview.status === 'interviewers-selected' && <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-indigo-900/60 p-2">
        <p className="text-[10px] text-gray-400">确认后只会把已保存选择的一至三名登记到世界人物库，供后续面试场景引用；不会自动成为正式会员或雇员。</p>
        <button type="button" disabled={busy || selectedIds.length < 1 || selectedIds.join('|') !== (interview.selectedCandidateIds || []).join('|')}
          onClick={materializeSelected} className="rounded bg-indigo-700 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">
          {busy ? '建立人物中…' : '确认面试官并建立人物档案'}
        </button>
      </div>}
      {interview.status === 'interviewers-materialized' && <p className="text-[10px] text-emerald-300">面试阵容已建立：{interview.selectedCandidateIds.length} 名真实人物可供后续场景引用。尚未建立组织成员身份或雇佣合同。</p>}
      {interview.status === 'interview-in-progress' && interview.roundProgress?.status === 'awaiting-round-result' && <div className="space-y-2 rounded border border-amber-900/60 bg-gray-950/60 p-3">
        <p className="text-xs font-semibold text-amber-200">第 {interview.roundProgress.currentRound}/7 轮场景已提交</p>
        <p className="text-[10px] text-gray-300">场景记录：{interview.roundProgress.rounds[interview.roundProgress.rounds.length - 1]?.sceneSegmentId}</p>
        <p className="text-[10px] text-gray-400">场景已安全存档，等待异步结果评估。AI 模拟心声不会写入 NPC 记忆或真实人物状态。</p>
        <button type="button" disabled={busy} onClick={evaluateRoundResult} className="rounded bg-amber-800 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">
          {busy ? '评估中…' : '生成 / 重试本轮面试结果'}
        </button>
      </div>}
      {interview.status === 'completed' && roundProgress?.status === 'passed' && <div className="space-y-2 rounded border border-emerald-900/60 bg-gray-950/60 p-3">
        <div className="text-xs font-semibold text-emerald-200">PRE-10 · 薪酬报价与应聘者确认</div>
        <p className="text-[10px] text-gray-400">报价只取自已结束的通过轮次，并逐项绑定本次申请岗位的薪资基准。自拟职业的可协商区间必须完全落在所引用职业定义的固定薪资范围内。接受报价不等于录用；正式合同仍须组织授权主体批准 C 层申请。</p>
        {interview.salaryAcceptance
          ? <div className="space-y-1">
              {interview.salaryAcceptance.quotes.map(quote => <p key={quote.jobOpeningId} className="text-[10px] text-emerald-200">
                {salaryOpenings.find(row => row.id === quote.jobOpeningId)?.title || quote.jobOpeningId}：薪资基准 {quote.baseAnnualSalary.toLocaleString()} · 可协商区间 {quote.minimumAnnualSalary.toLocaleString()}–{quote.maximumAnnualSalary.toLocaleString()} · 接受年薪 {quote.quotedAnnualSalary.toLocaleString()} · 评分 {quote.score}/100
              </p>)}
              <p className="text-[10px] text-gray-500">应聘者已确认 · {interview.salaryAcceptance.acceptedAtWorldHours} 游戏小时 · 确认凭证 {interview.salaryAcceptance.requestFingerprint}</p>
              <p className="text-[10px] text-amber-300">尚未建立雇佣合同或结算工资；正式合同年薪只在 C 层审批成功时写入。</p>
            </div>
          : <div className="space-y-2">
              {salaryQuotePreview.length === application.selection.jobOpeningIds.length
                ? <>
                    {salaryQuotePreview.map(quote => <p key={quote.jobOpeningId} className="text-[10px] text-gray-300">
                      {salaryOpenings.find(row => row.id === quote.jobOpeningId)?.title || quote.jobOpeningId}：公开年薪 {quote.baseAnnualSalary.toLocaleString()} · 区间 {quote.minimumAnnualSalary.toLocaleString()}–{quote.maximumAnnualSalary.toLocaleString()} · 本轮报价 {quote.quotedAnnualSalary.toLocaleString()} · 评分 {quote.score}/100
                    </p>)}
                    <button type="button" disabled={busy} onClick={acceptSalaryQuotes}
                      className="rounded bg-emerald-700 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">
                      {busy ? '提交中…' : '确认接受全部薪酬报价'}
                    </button>
                  </>
                : <p className="text-[10px] text-amber-300">公开招聘岗位或面试凭证已变化，当前不能确认报价；请先核对岗位与面试记录。</p>}
            </div>}
      </div>}
      {(interview.status === 'interview-in-progress' || interview.status === 'completed')
        && roundProgress && ['round-result-ready', 'passed', 'failed'].includes(roundProgress.status)
        && roundProgress.rounds[roundProgress.rounds.length - 1]?.result && (() => {
          const resultProgress = roundProgress;
          const result=resultProgress.rounds[resultProgress.rounds.length - 1].result!;
          return <div className="space-y-3 rounded border border-indigo-900/60 bg-gray-950/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-indigo-200">第 {resultProgress.currentRound}/7 轮面试结果</p>
              <span className={result.outcome==='passed'?'text-emerald-300':'text-amber-300'}>{result.outcome==='passed'?'达到本轮参考阈值':'未达到本轮参考阈值'}</span>
            </div>
            <p className="text-[10px] text-gray-400">本轮结果只代表当前一轮评估，不是最终录用、雇佣合同或正式成员身份。</p>
            <div className="space-y-1 text-[10px] text-gray-300">
              <p className="font-semibold text-gray-200">面试官有向关系（面试官→主角为阈值依据）</p>
              {result.reviewers.map(row=><p key={row.characterId}>{row.name}：面试官→主角 {row.interviewerToApplicantAffinity} · 主角→面试官 {row.applicantToInterviewerAffinity}{row.thresholdSelected?' · 纳入阈值计算':''}</p>)}
            </div>
            <div className="space-y-1 text-[10px] text-gray-300">
              <p className="font-semibold text-gray-200">职业技能匹配度 {result.professionFit.overallScore}%</p>
              {result.professionFit.jobs.map(row=><p key={row.jobOpeningId}>{row.title}：{row.skillName}（{row.skillTier}/{row.positionTier} 阶）· {row.matchScore}%</p>)}
            </div>
            <p className="text-[10px] text-gray-300">阈值：{result.threshold.signal==='direct-threshold'?'直接阈值达成':result.threshold.signal==='composite-threshold'?'综合补偿阈值达成':'未达综合参考阈值'}
              （关系均值 {result.threshold.averageInterviewerToApplicantAffinity}；综合分 {result.threshold.compositeScore}/100；门槛 {result.threshold.compositeThreshold}）
            </p>
            {resultProgress.status === 'round-result-ready' && <div className="flex flex-wrap items-center gap-2 border-t border-gray-800 pt-2">
              {result.outcome === 'passed' && <button type="button" disabled={busy} onClick={() => decideRound('finish-now')}
                className="rounded bg-emerald-700 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">
                {busy ? '提交中…' : '确认本轮通过并结束面试'}
              </button>}
              {resultProgress.currentRound < 7 && <button type="button" disabled={busy} onClick={() => decideRound('continue')}
                className="rounded bg-indigo-700 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">
                {busy ? '提交中…' : result.outcome === 'passed' ? '继续下一轮，争取更高薪资' : '继续下一轮面试'}
              </button>}
              {resultProgress.currentRound === 7 && result.outcome === 'passed'
                && <p className="text-[10px] text-gray-400">已达到第七轮阈值，可确认结束面试；不能继续超过七轮。</p>}
            </div>}
            {resultProgress.status === 'passed' && <p className="border-t border-emerald-900/60 pt-2 text-[10px] text-emerald-300">
              已按玩家选择以第 {resultProgress.currentRound} 轮通过结果结束面试。正式录用仍由 C 层授权审核决定。
            </p>}
            {resultProgress.status === 'failed' && <p className="border-t border-red-900/60 pt-2 text-[10px] text-red-300">
              第七轮仍未达到面试通过阈值，本次面试已按规则终止。没有自动生成雇佣、成员或薪资事实。
            </p>}
            <div className="space-y-2 border-t border-gray-800 pt-2">
              <p className="text-xs font-semibold text-fuchsia-200">AI 模拟心声（假设，不是权威 NPC 内心事实）</p>
              {result.aiThoughts.thoughts.map(thought=>{
                const character=interview.candidates.find(candidate=>candidate.materializedCharacterId===thought.characterId)?.character;
                return <div key={thought.characterId} className="rounded border border-gray-800 p-2">
                  <p className="text-[10px] font-semibold text-fuchsia-100">{character?.name||thought.characterId}</p>
                  <p className="text-[10px] text-gray-300">{thought.hypothesisText}</p>
                  <p className="text-[9px] text-gray-500">场景证据：“{thought.evidenceQuotes.join('” / “')}”</p>
                  <p className="text-[9px] text-amber-300">AI_HYPOTHESIS · 不写入角色记忆、人格、偏好、关系或权威世界状态</p>
                </div>;
              })}
            </div>
          </div>;
        })()}
      {interview.status === 'interview-in-progress' && roundProgress?.status === 'continued'
        && roundProgress.nextRoundNumber && !savedStrategy && <div className="space-y-1 rounded border border-indigo-900/60 bg-gray-950/60 p-3">
          <p className="text-xs font-semibold text-indigo-200">已确认继续面试 · 下一轮：第 {roundProgress.nextRoundNumber}/7 轮</p>
          <p className="text-[10px] text-gray-400">上一轮结果和继续决定已持久化。下一步将依据当前面试官关系与职业匹配状态配置新一轮策略；当前尚未生成下一轮场景。</p>
        </div>}
      {(interview.status === 'interviewers-materialized' || (interview.status === 'interview-in-progress' && roundProgress?.status === 'continued'))
        && <div className="space-y-3 rounded border border-sky-900/60 bg-gray-950/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-sky-200">PRE-10 · 第 {activeRoundNumber} 轮面试策略</div>
            <p className="text-[10px] text-gray-400">可提交物品研究成果/礼物意向、资金方案和（有女性面试官时）情爱互动策略。仅记录意向，不会在锁定时扣款或转移物品。</p>
          </div>
          <span className="text-[10px] text-gray-400">{strategyIsLocked ? '本轮策略已锁定' : savedStrategy ? '草稿已保存，可继续编辑' : '尚未保存策略'}</span>
        </div>
        {strategyIsLocked ? <div className="space-y-2 text-[10px] text-gray-300">
          <p>策略线路：{savedStrategy?.mode === 'erotic' ? '情爱交互模式' : '剧情互动模式'}</p>
          <p>总策略：{savedStrategy?.general.text}</p>
          {savedStrategy?.itemOffer && <p>物品投入意向：{savedStrategy.itemOffer.items.map(item => item.name).join('、')}；目标：{savedStrategy.itemOffer.targetKind === 'faction' ? '组织' : '面试官'}；未执行。</p>}
          {savedStrategy?.cashOffer && <p>资金投入意向：{savedStrategy.cashOffer.amount}；用途：{savedStrategy.cashOffer.purpose}；未执行。</p>}
          {savedStrategy?.affectionOffer?.locked && <p>情爱分支已锁定，目标：{savedStrategy.affectionOffer.targetCharacterIds.length} 名女性面试官。</p>}
          {!savedStrategy?.evaluation && <div className="flex flex-wrap items-center gap-2 rounded border border-sky-900/50 p-2">
            <p className="flex-1 text-[10px] text-gray-400">锁定后先评估策略因果、岗位目标与面试官针对性，并读取当前有向关系值和技能匹配度。评估不会生成剧情或改变世界状态。</p>
            <button type="button" disabled={busy} onClick={evaluateStrategy} className="rounded bg-sky-700 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">{busy ? '评估中…' : '评估本轮面试策略'}</button>
          </div>}
          {savedStrategy?.evaluation && <div className="space-y-2 rounded border border-sky-900/60 bg-gray-950/60 p-2">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold text-sky-200">场景前评估 · 策略质量 {savedStrategy.evaluation.strategyQualityScore}/100</span><span className="text-gray-500">世界版本 {savedStrategy.evaluation.sourceWorldVersion}</span></div>
            <p>{savedStrategy.evaluation.aiReview.overall.summary}</p>
            <p>逻辑 {savedStrategy.evaluation.aiReview.overall.logicScore} · 因果 {savedStrategy.evaluation.aiReview.overall.causalScore} · 岗位目标 {savedStrategy.evaluation.aiReview.overall.jobAlignmentScore} · 针对性 {savedStrategy.evaluation.aiReview.overall.targetSpecificityScore}</p>
            <div className="space-y-1"><p className="font-semibold text-gray-200">面试官关系（面试官对主角的值用于阈值参考）</p>
              {savedStrategy.evaluation.system.reviewers.map(row => <p key={row.characterId}>{row.name}：面试官→主角 {row.interviewerToApplicantAffinity} · 主角→面试官 {row.applicantToInterviewerAffinity}{row.thresholdSelected?' · 纳入阈值参考':''}</p>)}
            </div>
            <div className="space-y-1"><p className="font-semibold text-gray-200">岗位技能匹配度：{savedStrategy.evaluation.system.professionFit.overallScore}%</p>
              {savedStrategy.evaluation.system.professionFit.jobs.map(row => <p key={row.jobOpeningId}>{row.title}：{row.skillName}（{row.skillTier}/{row.positionTier} 阶）· {row.matchScore}%</p>)}
            </div>
            <p>阈值参考：{savedStrategy.evaluation.system.thresholdPreview.signal==='direct-threshold'?'达到直接阈值':savedStrategy.evaluation.system.thresholdPreview.signal==='composite-threshold'?'达到综合参考阈值':'尚未达到综合参考阈值'}
              （关系均值 {savedStrategy.evaluation.system.thresholdPreview.averageInterviewerToApplicantAffinity}；综合参考 {savedStrategy.evaluation.system.thresholdPreview.compositeScore}/100）</p>
            {savedStrategy.evaluation.aiReview.interviewerReviews.map(row=><p key={row.characterId}>面试官针对性 {candidates.find(candidate=>candidate.materializedCharacterId===row.characterId)?.character.name||row.characterId}：{row.targetingScore}/100 · {row.summary}</p>)}
            {savedStrategy.evaluation.aiReview.itemOfferReview&&<p>物品相关性：{savedStrategy.evaluation.aiReview.itemOfferReview.relevanceScore}/100 · {savedStrategy.evaluation.aiReview.itemOfferReview.summary}</p>}
            {savedStrategy.evaluation.aiReview.cashOfferReview&&<p>资金用途匹配：{savedStrategy.evaluation.aiReview.cashOfferReview.purposeFitScore}/100 · {savedStrategy.evaluation.aiReview.cashOfferReview.summary}</p>}
            {savedStrategy.evaluation.aiReview.affectionOfferReview&&<p>情爱策略连贯性：{savedStrategy.evaluation.aiReview.affectionOfferReview.coherenceScore}/100 · {savedStrategy.evaluation.aiReview.affectionOfferReview.summary}</p>}
            {savedStrategy.evaluation.aiReview.riskFlags.length>0&&<p className="text-amber-300">风险提示：{savedStrategy.evaluation.aiReview.riskFlags.join('；')}</p>}
            <p className="text-[10px] text-amber-300">这是场景前策略评估，不是最终面试通过或录用结论。当前尚未生成面试场景、转移物品、扣除资金或改变关系。</p>
            {savedStrategy?.status === 'locked' && savedStrategy.evaluation
              && ((activeRoundNumber === 1 && interview.status === 'interviewers-materialized' && !roundProgress)
                || (activeRoundNumber > 1 && interview.status === 'interview-in-progress'
                  && roundProgress?.status === 'continued' && roundProgress.nextRoundNumber === activeRoundNumber))
              && <div className="flex flex-wrap items-center gap-2 border-t border-gray-800 pt-2">
              <p className="flex-1 text-[10px] text-gray-400">评估证据仍有效时，可开始第 {activeRoundNumber} 轮。场景和轮次回执将同一事务提交；本轮不会直接判定最终录用。</p>
              <button type="button" disabled={busy} onClick={startInterviewRound}
                className="rounded bg-indigo-700 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">
                {busy ? '场景生成中…' : `开始第 ${activeRoundNumber} 轮面试`}
              </button>
            </div>}
          </div>}
        </div> : <>
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-gray-300">物品栏投入（可选，仅限主角当前持有物品）</label>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded border border-gray-800 p-2">
              {inventory.length === 0 ? <p className="text-[10px] text-gray-500">主角背包暂无可选物品。</p> : inventory.map(item => <label key={item.id} className="flex items-center gap-2 text-[10px] text-gray-300">
                <input type="checkbox" checked={offeredItemIds.includes(item.id)} disabled={busy || strategyIsLocked || (!offeredItemIds.includes(item.id) && offeredItemIds.length >= 10)}
                  onChange={event => {
                    setOfferedItemIds(current => event.target.checked
                      ? [...current, item.id]
                      : current.filter(id => id !== item.id));
                    setItemStrategyLocked(false); setConfirmStrategyLock(false);
                  }} />
                <span>{item.name} · {item.category}/{item.type} · 价值 {item.value}</span>
              </label>)}
            </div>
            {offeredItemIds.length > 0 && <div className="space-y-2 rounded border border-gray-800 p-2">
              <label className="block text-[10px] text-gray-300">投入对象
                <select className="ml-2 rounded bg-gray-800 p-1" value={itemTargetKind} onChange={event => {
                  setItemTargetKind(event.target.value as 'faction' | 'interviewer'); setItemStrategyLocked(false); setConfirmStrategyLock(false);
                }}>
                  <option value="faction">提交给组织作为研究/业务成果</option>
                  <option value="interviewer">赠予一名已选面试官</option>
                </select>
              </label>
              {itemTargetKind === 'interviewer' && <label className="block text-[10px] text-gray-300">面试官
                <select className="ml-2 rounded bg-gray-800 p-1" value={itemTargetCharacterId} onChange={event => {
                  setItemTargetCharacterId(event.target.value); setItemStrategyLocked(false); setConfirmStrategyLock(false);
                }}>
                  <option value="">选择已选面试官</option>
                  {candidates.filter(candidate => selectedIds.includes(candidate.candidateId) && candidate.materializedCharacterId)
                    .map(candidate => <option key={candidate.candidateId} value={candidate.materializedCharacterId}>{candidate.character.name}</option>)}
                </select>
              </label>}
              <label className="block text-[10px] text-gray-300">物品投入分支策略</label>
              <textarea className="w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs" rows={3}
                value={itemStrategyText} onChange={event => { setItemStrategyText(event.target.value); setItemStrategyLocked(false); setConfirmStrategyLock(false); }}
                placeholder="说明每件物品的价值、用途，以及为什么适合组织或对应面试官。" />
              <button type="button" disabled={busy || !itemStrategyText.trim()} onClick={() => setItemStrategyLocked(value => !value)}
                className="rounded border border-gray-700 px-2 py-1 text-[10px]">{itemStrategyLocked ? '取消物品分支锁定' : '锁定物品分支'}</button>
            </div>}
          </div>
          <div className="space-y-2 rounded border border-gray-800 p-2">
            <label className="block text-[10px] font-semibold text-gray-300">资金投入（可选） · 当前可用余额：{protagonist?.assets?.currency ?? 0}</label>
            <input type="number" min="0" step="1" className="w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs"
              value={cashAmount} onChange={event => { setCashAmount(event.target.value); setCashStrategyLocked(false); setConfirmStrategyLock(false); }}
              placeholder="输入贿赂/资本投入金额；留空表示不投入" />
            {Number(cashAmount) > 0 && <div className="space-y-2">
              <label className="text-[10px] text-gray-300">资金用途
                <select className="ml-2 rounded bg-gray-800 p-1" value={cashPurpose} onChange={event => {
                  setCashPurpose(event.target.value as 'bribe' | 'capital-injection' | 'equity-investment');
                  setCashStrategyLocked(false); setConfirmStrategyLock(false);
                }}>
                  <option value="bribe">贿赂/礼金意向</option>
                  <option value="capital-injection">资本投入/项目注资意向</option>
                  <option value="equity-investment">入股/争取公司权力岗位意向</option>
                </select>
              </label>
              <textarea className="w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs" rows={3}
                value={cashStrategyText} onChange={event => { setCashStrategyText(event.target.value); setCashStrategyLocked(false); setConfirmStrategyLock(false); }}
                placeholder="说明资金用途、条件、预期回报或与岗位职责的关联。" />
              <button type="button" disabled={busy || !cashStrategyText.trim()} onClick={() => setCashStrategyLocked(value => !value)}
                className="rounded border border-gray-700 px-2 py-1 text-[10px]">{cashStrategyLocked ? '取消资金分支锁定' : '锁定资金分支'}</button>
            </div>}
          </div>
          {selectedFemaleTargets.length > 0 && <div className="space-y-2 rounded border border-fuchsia-900/50 p-2">
            <label className="block text-[10px] font-semibold text-fuchsia-200">情爱交互分支 · 已选女性面试官 {selectedFemaleTargets.length} 名</label>
            <p className="text-[10px] text-gray-400">只有锁定此分支后，本轮才进入现有情爱交互模式；未锁定时仍走剧情互动模式。</p>
            <textarea className="w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs" rows={3}
              value={affectionStrategyText} onChange={event => { setAffectionStrategyText(event.target.value); setAffectionStrategyLocked(false); setConfirmStrategyLock(false); }}
              placeholder="描述希望展开的情感/亲密互动策略；实际场景仍受现有双模式规则与内容禁令约束。" />
            <button type="button" disabled={busy || !affectionStrategyText.trim()} onClick={() => setAffectionStrategyLocked(value => !value)}
              className="rounded border border-fuchsia-900/60 px-2 py-1 text-[10px]">{affectionStrategyLocked ? '取消情爱分支锁定' : '锁定情爱交互分支'}</button>
          </div>}
          <div className="space-y-2 rounded border border-gray-800 p-2">
            <label className="block text-[10px] font-semibold text-gray-300">总策略描述（最后填写）</label>
            <textarea className="w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs" rows={4}
              value={generalStrategyText} onChange={event => { setGeneralStrategyText(event.target.value); setGeneralStrategyLocked(false); setConfirmStrategyLock(false); }}
              placeholder="综合岗位要求、面试官可见信息、物品投入及资金方案，说明整体策略、因果逻辑和预期贡献。" />
            <button type="button" disabled={busy || !generalStrategyText.trim()} onClick={() => setGeneralStrategyLocked(value => !value)}
              className="rounded border border-gray-700 px-2 py-1 text-[10px]">{generalStrategyLocked ? '取消总策略锁定' : '锁定总策略'}</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy || !generalStrategyText.trim()} onClick={() => saveStrategy(false)}
              className="rounded bg-sky-800 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">{busy ? '保存中…' : '保存策略草稿'}</button>
            {!confirmStrategyLock
              ? <button type="button" disabled={busy || !generalStrategyText.trim()} onClick={() => setConfirmStrategyLock(true)}
                  className="rounded bg-emerald-700 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">准备锁定本轮策略</button>
              : <><span className="text-[10px] text-amber-300">锁定后本轮策略不可修改；此时仍不会扣款或转移物品。</span>
                <button type="button" disabled={busy} onClick={() => saveStrategy(true)}
                  className="rounded bg-emerald-700 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">确认并锁定本轮策略</button>
                <button type="button" disabled={busy} onClick={() => setConfirmStrategyLock(false)}
                  className="rounded border border-gray-700 px-3 py-2 text-[10px]">返回修改</button></>}
          </div>
        </>}
      </div>}
      <p className="text-[10px] text-gray-500">选人与建立人物是两个独立确认步骤；建立人物不会转移物品/资金、改变关系或授予职位。</p>
    </>}
    {message && <p className="text-[10px] text-emerald-300">{message}</p>}
    {error && <p className="text-[10px] text-red-300">{error}</p>}
  </section>;
}
