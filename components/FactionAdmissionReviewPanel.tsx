import React, { useMemo, useState } from 'react';
import type { FactionAdmissionApplicationRecord, FactionAdmissionDimension } from '../domain/factionAdmissionRules';
import { allWorldFactions } from '../domain/worldTerritory';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useWorldStore } from '../stores/useWorldStore';
import {
  approveFactionAdmissionDimension,
  approveFactionAdmissionDirectEntry,
  rejectFactionAdmissionDimension,
} from '../services/factionAdmissionService';

export interface FactionAdmissionReviewPanelProps {
  factionId: string;
  reviewerCharacterId?: string;
}

const DIMENSIONS: readonly FactionAdmissionDimension[] = ['A', 'B', 'C'];

function newReviewRequestId(): string {
  const cryptoApi = globalThis.crypto;
  return `admission-review:${cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`}`;
}

function dimensionLabel(dimension: FactionAdmissionDimension): string {
  switch (dimension) {
    case 'A': return '领地身份签发';
    case 'B': return '组织成员审批';
    case 'C': return '运营职位招聘';
  }
}

function dimensionStatusLabel(status: string | undefined): string {
  switch (status) {
    case 'approved': return '已批准';
    case 'rejected': return '已拒绝';
    default: return '待审批';
  }
}

function applicationStatusLabel(status: FactionAdmissionApplicationRecord['status']): string {
  switch (status) {
    case 'approved': return '全部所选维度已批准';
    case 'rejected': return '申请已拒绝';
    case 'partially-approved': return '部分完成';
    case 'withdrawn': return '已撤回';
    default: return '待审批';
  }
}

function getFactionApplications(
  countries: ReturnType<typeof useWorldStore.getState>['countries'],
  factionId: string,
): FactionAdmissionApplicationRecord[] {
  const matches = allWorldFactions(countries || []).filter(row => row.id === factionId);
  if (matches.length !== 1) return [];
  const rows = matches[0].factionAdmissionApplications || [];
  const active = rows.filter(row => row.status === 'pending' || row.status === 'partially-approved');
  // Keep a bounded, read-only review history so the final decision and its
  // authoritative readback remain visible after the last selected dimension closes.
  const completed = rows
    .filter(row => row.status === 'approved' || row.status === 'rejected')
    .sort((a, b) => b.submittedAtWorldHours - a.submittedAtWorldHours
      || b.applicationId.localeCompare(a.applicationId))
    .slice(0, 10);
  return [...active, ...completed].sort((a, b) => a.submittedAtWorldHours - b.submittedAtWorldHours
    || a.applicationId.localeCompare(b.applicationId));
}

export function FactionAdmissionReviewPanel({
  factionId,
  reviewerCharacterId,
}: FactionAdmissionReviewPanelProps) {
  const countries = useWorldStore(state => state.countries);
  const characterVersion = useCharacterStore(state => state.version);
  const characters = useMemo(() => useCharacterStore.getState().getAllCharacters(), [characterVersion]);
  const applications = useMemo(
    () => getFactionApplications(countries, factionId),
    [countries, factionId],
  );
  const [busyKey, setBusyKey] = useState('');
  const [messages, setMessages] = useState<Record<string, string>>({});

  const resolveApplicantName = (characterId: string): string => {
    const rows = characters.filter(row => row.characterId === characterId);
    return rows.length === 1 ? rows[0].name : characterId;
  };

  const applyDecision = async (
    application: FactionAdmissionApplicationRecord,
    dimension: FactionAdmissionDimension,
    decision: 'approve' | 'reject',
  ) => {
    if (!reviewerCharacterId) {
      setMessages(current => ({ ...current, [`${application.applicationId}:${dimension}`]: '当前角色 ID 无法识别，不能审批。' }));
      return;
    }
    const key = `${application.applicationId}:${dimension}`;
    if (busyKey) return;
    setBusyKey(key);
    setMessages(current => ({ ...current, [key]: '' }));
    try {
      const requestId = newReviewRequestId();
      const result = decision === 'approve'
        ? await approveFactionAdmissionDimension({
          factionId,
          applicationId: application.applicationId,
          dimension,
          reviewerCharacterId,
          requestId,
        })
        : await rejectFactionAdmissionDimension({
          factionId,
          applicationId: application.applicationId,
          dimension,
          reviewerCharacterId,
          requestId,
          note: '该维度申请经审核未获批准。',
        });
      const status = result.dimensionStatuses[dimension];
      setMessages(current => ({
        ...current,
        [key]: status === 'approved'
          ? `${dimensionLabel(dimension)}已批准。`
          : status === 'rejected' ? `${dimensionLabel(dimension)}已拒绝。` : '该维度审批状态未完成更新。',
      }));
    } catch (reason) {
      setMessages(current => ({
        ...current,
        [key]: reason instanceof Error ? reason.message : String(reason),
      }));
    } finally {
      setBusyKey('');
    }
  };


  const applyDirectEntryDecision = async (application: FactionAdmissionApplicationRecord) => {
    if (!reviewerCharacterId) {
      setMessages(current => ({ ...current, [`${application.applicationId}:direct-entry`]: '当前角色 ID 无法识别，不能审批。' }));
      return;
    }
    const key = `${application.applicationId}:direct-entry`;
    if (busyKey) return;
    setBusyKey(key);
    setMessages(current => ({ ...current, [key]: '' }));
    try {
      const reviewerCharacterIds: Partial<Record<FactionAdmissionDimension, string>> = {};
      for (const dimension of application.selectedDimensions) reviewerCharacterIds[dimension] = reviewerCharacterId;
      const result = await approveFactionAdmissionDirectEntry({
        factionId,
        applicationId: application.applicationId,
        reviewerCharacterIds,
        requestId: newReviewRequestId(),
      });
      setMessages(current => ({
        ...current,
        [key]: result.status === 'approved'
          ? '直接任职：所选层级已在同一事务中批准。'
          : '直接任职原子审批未完成，未确认所有所选层级。',
      }));
    } catch (reason) {
      setMessages(current => ({
        ...current,
        [key]: reason instanceof Error ? reason.message : String(reason),
      }));
    } finally {
      setBusyKey('');
    }
  };

  if (!applications.length) {
    return (
      <section className="space-y-2 border-t border-gray-700 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-semibold text-violet-300">组织准入审批（A / B / C）</h4>
          <span className="text-[10px] text-gray-500">权威权限由审批服务重新核验</span>
        </div>
        <p className="text-xs text-gray-500">当前没有待审批或部分完成的三维准入申请。</p>
      </section>
    );
  }

  return (
    <section className="space-y-3 border-t border-gray-700 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-violet-300">组织准入审批（A / B / C）</h4>
        <span className="text-[10px] text-gray-500">权限按维度和真实签发机关重新核验</span>
      </div>
      {!reviewerCharacterId && <p className="text-xs text-amber-300">当前角色身份无法识别；审批按钮不可用。</p>}
      {applications.map(application => (
        <article key={application.applicationId} className="space-y-2 rounded border border-gray-700 bg-gray-950/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-gray-100">{resolveApplicantName(application.applicantCharacterId)}</div>
              <div className="text-[10px] text-gray-500">{application.applicantCharacterId} · 申请时间 {application.submittedAtWorldHours} 小时</div>
            </div>
            <span className={`rounded px-2 py-1 text-[10px] ${application.status === 'approved' ? 'bg-emerald-950 text-emerald-300' : application.status === 'rejected' ? 'bg-rose-950 text-rose-300' : 'bg-gray-800 text-gray-300'}`}>
              {applicationStatusLabel(application.status)}
            </span>
          </div>
          <div className="space-y-2">
            {DIMENSIONS.filter(dimension => application.selectedDimensions.includes(dimension)).map(dimension => {
              const status = application.dimensionStatuses?.[dimension] || 'pending';
              const pending = (application.status === 'pending' || application.status === 'partially-approved') && status === 'pending';
              const key = `${application.applicationId}:${dimension}`;
              const territorialSummary = dimension === 'A'
                ? application.selectedTerritorialOptions.map(row =>
                  `${row.kind === 'citizen' ? '公民' : row.kind === 'resident' ? '居民' : '军籍'}：${row.territoryName}${row.militaryFactionId ? ` / 军队 ${row.militaryFactionId}` : ''}`)
                : [];
              const membershipSummary = dimension === 'B' && application.selectedMembershipOption
                ? [application.selectedMembershipOption.programLabel]
                : [];
              const jobSummary = dimension === 'C'
                ? application.selectedJobOptions.map(row =>
                  `${row.title} · 技能门槛 ${row.skillTier}/12${row.organizationPositionTier ? ` · C 层第 ${row.organizationPositionTier} 阶` : ' · 旧版未分级'}`)
                : [];
              const interviewerPreferenceSummary = dimension === 'C' && application.selection.interviewerPreferenceText?.trim()
                ? ['申请者面试官偏好：' + application.selection.interviewerPreferenceText]
                : [];
              return (
                <div key={dimension} className="rounded border border-gray-800 bg-gray-900/60 p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-medium text-gray-200">{dimensionLabel(dimension)}</div>
                    <span className={`text-[10px] ${status === 'approved' ? 'text-emerald-300' : status === 'rejected' ? 'text-rose-300' : 'text-amber-300'}`}>
                      {dimensionStatusLabel(status)}
                    </span>
                  </div>
                  <div className="mt-1 space-y-1 text-[11px] text-gray-400">
                    {[...territorialSummary, ...membershipSummary, ...jobSummary, ...interviewerPreferenceSummary].map((summary, index) =>
                      <div key={index}>{summary}</div>)}
                  </div>
                  {pending && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" disabled={!reviewerCharacterId || !!busyKey}
                        onClick={() => void applyDecision(application, dimension, 'approve')}
                        className="rounded bg-emerald-700 px-3 py-1.5 text-xs text-white disabled:opacity-40">
                        {busyKey === key ? '处理中…' : '批准该维度'}
                      </button>
                      <button type="button" disabled={!reviewerCharacterId || !!busyKey}
                        onClick={() => void applyDecision(application, dimension, 'reject')}
                        className="rounded bg-gray-700 px-3 py-1.5 text-xs text-white disabled:opacity-40">
                        拒绝该维度
                      </button>
                    </div>
                  )}
                  {messages[key] && <p role="status" className="mt-2 whitespace-pre-wrap text-[11px] text-cyan-200">{messages[key]}</p>}
                </div>
              );
            })}
          </div>
          {application.selectedDimensions.includes('C')
            && application.selectedDimensions.some(dimension => dimension !== 'C')
            && ((application.status === 'pending' && application.selectedDimensions.every(dimension =>
              (application.dimensionStatuses?.[dimension] || 'pending') === 'pending'))
              || !!messages[`${application.applicationId}:direct-entry`]) && (
              <div className="space-y-1 rounded border border-violet-800/70 bg-violet-950/20 p-2">
                <p className="text-[10px] text-gray-400">
                  直接任职原子审批：当前审核人必须同时具备所有所选维度的真实签发权限；任一层级失败将整体回滚。
                </p>
                {application.status === 'pending' && application.selectedDimensions.every(dimension =>
                  (application.dimensionStatuses?.[dimension] || 'pending') === 'pending') && (
                  <button type="button" disabled={!reviewerCharacterId || !!busyKey}
                    data-testid="u06e-direct-entry-button"
                    onClick={() => void applyDirectEntryDecision(application)}
                    className="rounded bg-violet-700 px-3 py-1.5 text-xs text-white disabled:opacity-40">
                    {busyKey === `${application.applicationId}:direct-entry` ? '处理中…' : '直接任职：原子批准所选层级'}
                  </button>
                )}
                {messages[`${application.applicationId}:direct-entry`] && (
                  <p role="status" data-testid="u06e-direct-entry-status"
                    className="whitespace-pre-wrap text-[11px] text-cyan-200">
                    {messages[`${application.applicationId}:direct-entry`]}
                  </p>
                )}
              </div>
            )}
        </article>
      ))}
    </section>
  );
}
