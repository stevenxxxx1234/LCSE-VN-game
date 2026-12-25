import { useEffect, useMemo, useState } from 'react';
import type { Character } from '../types';
import type { FactionAdmissionApplicationRecord, FactionAdmissionInterviewerDraftV1 } from '../domain/factionAdmissionRules';
import { preparePlayerJobInterviewForAdmission, selectPlayerJobInterviewersForAdmission, materializeSelectedPlayerJobInterviewersForAdmission } from '../services/factionAdmissionInterviewService';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useSettingsStore } from '../stores/useSettingsStore';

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

function makeRequestId(action: 'prepare' | 'select' | 'materialize'): string {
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
  const isProtagonist = useCharacterStore(state => state.getProtagonist()?.characterId === applicantCharacterId);
  const interview = application.playerInterview;
  const candidates = useMemo(() => interview?.candidates ?? [], [interview?.candidates]);
  const candidateIds = useMemo(() => new Set(candidates.map(row => row.candidateId)), [candidates]);
  const [selectedIds, setSelectedIds] = useState<string[]>(interview?.selectedCandidateIds || []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setSelectedIds((interview?.selectedCandidateIds || []).filter(id => candidateIds.has(id)));
  }, [application.applicationId, interview?.generationRequestId, interview?.revision, candidateIds]);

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
    {!interview && <p className="text-[10px] text-gray-400">面试官偏好：{application.selection.interviewerPreferenceText?.trim() || '未额外指定；将结合组织和岗位属性生成差异化面试官。'}</p>}
    {interview && <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-400">
        <span>候选面板已保存 · {candidates.length}/3 · 修订 {interview.revision}</span>
        <span>{interview.status === 'interviewers-selected' ? `已选 ${interview.selectedCandidateIds.length} 名` : '等待玩家选择'}</span>
      </div>
      <div className="space-y-2">
        {candidates.map(candidate => <div key={candidate.candidateId} className="space-y-1">
          <label className="flex items-center gap-2 text-[10px] text-gray-300">
            <input type="checkbox" checked={selectedIds.includes(candidate.candidateId)}
              disabled={busy || interview.status === 'interviewers-materialized' || (!selectedIds.includes(candidate.candidateId) && selectedIds.length >= 3)}
              onChange={event => toggleCandidate(candidate.candidateId, event.target.checked)} />
            选择参加面试
          </label>
          <CandidateProfile candidate={candidate} />
        </div>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] text-gray-500">已选 {selectedIds.length}/3（必须至少选择 1 名）。</span>
        {interview.status !== 'interviewers-materialized' && <button type="button" disabled={busy || selectedIds.length < 1 || selectedIds.length > 3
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
      <p className="text-[10px] text-gray-500">选人与建立人物是两个独立确认步骤；建立人物不会转移物品/资金、改变关系或授予职位。</p>
    </>}
    {message && <p className="text-[10px] text-emerald-300">{message}</p>}
    {error && <p className="text-[10px] text-red-300">{error}</p>}
  </section>;
}
