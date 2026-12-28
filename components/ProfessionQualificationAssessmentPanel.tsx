import React, { useEffect, useMemo, useState } from 'react';
import {
  resolveProfessionQualificationAssessmentReviewerOptionsV1,
} from '../domain/professionQualificationAssessmentLedger';
import { resolveProfessionQualificationCredentialStatusV1, type ProfessionQualificationAssessmentKindV1 } from '../domain/professionQualificationRules';
import { issueProfessionQualificationCredentialV1 } from '../services/professionQualificationCredentialService';
import { resolveCurrentProfessionDefinitionCatalogV1 } from '../domain/professionDefinitionLibrary';
import { resolveCurrentProfessionQualificationCatalogV1 } from '../domain/professionQualificationLibrary';
import { resolveCurrentProfessionQualificationIssuerRegistryV1 } from '../domain/professionQualificationIssuerRegistry';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';

interface Props { onClose: () => void; }

const makeId = (prefix: string) =>
  `${prefix}:v521:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;
const makeCredentialId = (prefix: string) =>
  `${prefix}:v523:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;

export const ProfessionQualificationAssessmentPanel: React.FC<Props> = ({ onClose }) => {
  const countries = useWorldStore(state => state.countries);
  const professionLibrary = useWorldStore(state => state.professionDefinitionLibrary);
  const qualificationLibrary = useWorldStore(state => state.professionQualificationLibrary);
  const issuerRegistry = useWorldStore(state => state.professionQualificationIssuerRegistry);
  const ledger = useWorldStore(state => state.professionQualificationAssessmentLedger);
  const recordAssessment = useWorldStore(state => state.recordProfessionQualificationAssessment);
  const characters = useCharacterStore(state => state.getAllCharacters());
  const protagonistId = useCharacterStore(state => state.protagonistId);
  const worldHours = useGameStore(state => state.gameTimeInHours || 0);

  const [candidateId, setCandidateId] = useState('');
  const [qualificationId, setQualificationId] = useState('');
  const [issuerId, setIssuerId] = useState('');
  const [assessmentKind, setAssessmentKind] = useState<ProfessionQualificationAssessmentKindV1>('written-exam');
  const [score, setScore] = useState('80');
  const [reviewerIds, setReviewerIds] = useState<string[]>([]);
  const [evidenceReferences, setEvidenceReferences] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [issuingAssessmentId, setIssuingAssessmentId] = useState<string | null>(null);
  const [credentialError, setCredentialError] = useState('');
  const [credentialMessage, setCredentialMessage] = useState('');

  const professions = useMemo(() => {
    try { return resolveCurrentProfessionDefinitionCatalogV1(professionLibrary); }
    catch { return []; }
  }, [professionLibrary]);
  const definitions = useMemo(() => {
    try { return resolveCurrentProfessionQualificationCatalogV1(qualificationLibrary, professions)
      .filter(row => row.lifecycle === 'active'); }
    catch { return []; }
  }, [qualificationLibrary, professions]);
  const selectedDefinition = definitions.find(row => row.id === qualificationId) || definitions[0] || null;
  const selectedProfession = selectedDefinition
    ? professions.find(row => row.id === selectedDefinition.professionDefinitionId) || null
    : null;
  const aliveCandidates = useMemo(() => characters
    .filter(row => row.characterId && row.lifeStatus === 'alive')
    .slice().sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans')), [characters]);
  const selectedCandidate = aliveCandidates.find(row => row.characterId === candidateId) || aliveCandidates[0] || null;
  const issuerOptions = useMemo(() => {
    if (!selectedDefinition) return [];
    try {
      return resolveCurrentProfessionQualificationIssuerRegistryV1(issuerRegistry, countries)
        .filter(row => row.status === 'registered' || row.status === 'accredited')
        .filter(row => selectedDefinition.issuerPolicy.allowedIssuerKinds.includes(row.issuerKind))
        .filter(row => selectedDefinition.issuerPolicy.authorizedIssuerIds.length === 0
          || selectedDefinition.issuerPolicy.authorizedIssuerIds.includes(row.issuerId))
        .filter(row => !selectedDefinition.issuerPolicy.requiresAccreditedIssuer || row.accredited);
    } catch { return []; }
  }, [issuerRegistry, countries, selectedDefinition]);
  const selectedIssuer = issuerOptions.find(row => row.issuerId === issuerId) || issuerOptions[0] || null;
  const reviewerOptions = useMemo(() => {
    if (!selectedIssuer || !selectedCandidate?.characterId) return [];
    try {
      return resolveProfessionQualificationAssessmentReviewerOptionsV1(
        countries, characters, selectedIssuer.issuerId, selectedCandidate.characterId,
      );
    } catch { return []; }
  }, [countries, characters, selectedIssuer?.issuerId, selectedCandidate?.characterId]);
  const minimumReviewerCount = selectedDefinition?.assessmentPolicy.minimumReviewerCount || 1;
  const allowedKinds = selectedDefinition?.assessmentPolicy.allowedAssessmentKinds || [];

  useEffect(() => {
    if (!selectedDefinition) return;
    if (!qualificationId || !definitions.some(row => row.id === qualificationId)) {
      setQualificationId(selectedDefinition.id);
    }
    if (!allowedKinds.includes(assessmentKind)) setAssessmentKind(allowedKinds[0] || 'written-exam');
  }, [selectedDefinition?.id, selectedDefinition?.definitionVersion, allowedKinds.join('|')]);

  useEffect(() => {
    if (!selectedIssuer || !issuerOptions.length) return;
    if (!issuerOptions.some(row => row.issuerId === issuerId)) setIssuerId(selectedIssuer.issuerId);
  }, [selectedDefinition?.id, issuerOptions.map(row => row.issuerId).join('|')]);

  useEffect(() => {
    if (!selectedCandidate || !selectedIssuer) return;
    const allowed = new Set(reviewerOptions.map(row => row.reviewerCharacterId));
    const next = reviewerIds.filter(id => allowed.has(id));
    if (protagonistId && allowed.has(protagonistId) && !next.includes(protagonistId)) next.unshift(protagonistId);
    if (next.length === 0 && protagonistId && allowed.has(protagonistId)) next.push(protagonistId);
    setReviewerIds([...new Set(next)]);
  }, [selectedCandidate?.characterId, selectedIssuer?.issuerId, reviewerOptions.map(row => row.reviewerCharacterId).join('|'), protagonistId]);

  const submit = async () => {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      if (!selectedCandidate?.characterId || !selectedDefinition || !selectedProfession || !selectedIssuer) {
        throw new Error('请先选择有效考核对象、已激活资格定义与有效签发机构。');
      }
      if (!protagonistId || !reviewerIds.includes(protagonistId)) {
        throw new Error('当前主角必须是本次考核的有效评审人之一。');
      }
      if (reviewerIds.length < minimumReviewerCount) {
        throw new Error(`当前资格要求至少 ${minimumReviewerCount} 名评审人。`);
      }
      const numericScore = Number(score);
      if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100) {
        throw new Error('考核分数必须在 0 至 100 之间。');
      }
      const refs = [...new Set(evidenceReferences.split(/[，,;；\n]/u).map(value => value.trim()).filter(Boolean))];
      if (!refs.length) throw new Error('至少填写一个考核材料引用 ID；此字段只记录来源引用，不替代后续材料真实性核验。');
      await recordAssessment({
        assessmentId: makeId('assessment'),
        candidateCharacterId: selectedCandidate.characterId,
        qualificationId: selectedDefinition.id,
        expectedQualificationDefinitionVersion: selectedDefinition.definitionVersion,
        expectedProfessionDefinitionVersion: selectedProfession.definitionVersion,
        issuerId: selectedIssuer.issuerId,
        assessmentKind,
        score: numericScore,
        assessedAtWorldHours: worldHours,
        actorCharacterId: protagonistId,
        reviewerCharacterIds: reviewerIds,
        evidenceReferenceIds: refs,
        expectedRevision: ledger.revision,
        requestId: makeId('request'),
      });
      setMessage('考核结果已写入追加式权威台账；通过/未通过由资格定义的最低分数策略计算。');
      setEvidenceReferences('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const issueCredentialForAssessment = async (record: NonNullable<typeof ledger>['records'][number]) => {
    if (issuingAssessmentId) return;
    setIssuingAssessmentId(record.assessmentId);
    setCredentialError('');
    setCredentialMessage('');
    try {
      if (!protagonistId) throw new Error('当前主角不可用，不能签发职业资格。');
      const result = await issueProfessionQualificationCredentialV1({
        characterId: record.candidateCharacterId,
        professionDefinitionId: record.professionDefinitionId,
        qualificationId: record.qualificationId,
        issuerId: record.issuerId,
        credentialId: makeCredentialId('credential'),
        requestId: makeCredentialId('request'),
      });
      if (result.status !== 'ISSUED') {
        throw new Error(result.status + '：' + result.reasons.join('；'));
      }
      setCredentialMessage(result.idempotent
        ? '该签发请求已由权威台账确认，未重复写入。'
        : '资格已通过当前证据复核并写入角色权威资格台账。');
    } catch (reason) {
      setCredentialError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setIssuingAssessmentId(null);
    }
  };

  const records = [...(ledger?.records || [])].slice().reverse().slice(0, 40);

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-3" onClick={onClose}>
      <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-cyan-800 bg-gray-900 shadow-2xl" onClick={event => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-gray-700 px-5 py-3">
          <div>
            <h2 className="text-lg font-bold text-cyan-200">职业资格考核 · 权威记录</h2>
            <p className="text-[10px] text-gray-500">PRE-09/V521–V523 · 评审结果与资格签发分别受权威台账及实时证据复核约束</p>
          </div>
          <button type="button" onClick={onClose} className="text-2xl leading-none text-gray-300 hover:text-white">&times;</button>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[minmax(340px,0.9fr)_minmax(420px,1.1fr)]">
          <section className="flex flex-col gap-3 rounded-lg border border-gray-700 bg-gray-950/50 p-4">
            <div className="text-xs font-semibold text-cyan-100">记录新考核</div>
            <label className="text-[10px] text-gray-400">考核对象</label>
            <select value={selectedCandidate?.characterId || ''} onChange={event => setCandidateId(event.target.value)} className="rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white">
              <option value="">选择存活角色</option>
              {aliveCandidates.map(row => <option key={row.characterId} value={row.characterId}>{row.name} · {row.characterId}</option>)}
            </select>
            <label className="text-[10px] text-gray-400">职业资格定义</label>
            <select value={selectedDefinition?.id || ''} onChange={event => setQualificationId(event.target.value)} className="rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white">
              <option value="">选择已激活资格</option>
              {definitions.map(row => <option key={row.id} value={row.id}>{row.displayName} · v{row.definitionVersion}</option>)}
            </select>
            <label className="text-[10px] text-gray-400">签发机构（必须符合定义授权）</label>
            <select value={selectedIssuer?.issuerId || ''} onChange={event => setIssuerId(event.target.value)} className="rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white">
              <option value="">选择已注册机构</option>
              {issuerOptions.map(row => <option key={row.issuerId} value={row.issuerId}>{row.displayName} · {row.status}</option>)}
            </select>
            <label className="text-[10px] text-gray-400">考核类型</label>
            <select value={assessmentKind} onChange={event => setAssessmentKind(event.target.value as ProfessionQualificationAssessmentKindV1)} className="rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white">
              {allowedKinds.map(kind => <option key={kind} value={kind}>{kind}</option>)}
            </select>
            <label className="text-[10px] text-gray-400">考核分数（0–100；通过线 {selectedDefinition?.assessmentPolicy.minimumScore ?? '—'}）</label>
            <input type="number" min="0" max="100" value={score} onChange={event => setScore(event.target.value)} className="rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white" />
            <div className="flex items-center justify-between text-[10px] text-gray-400">
              <span>评审人（至少 {minimumReviewerCount} 人）</span>
              <span>主角：{protagonistId || '不可用'}</span>
            </div>
            <div className="max-h-40 space-y-2 overflow-y-auto rounded border border-gray-800 p-2">
              {reviewerOptions.map(row => (
                <label key={row.reviewerCharacterId} className="flex items-center gap-2 text-xs text-gray-200">
                  <input type="checkbox" checked={reviewerIds.includes(row.reviewerCharacterId)} onChange={event => setReviewerIds(current => event.target.checked
                    ? [...new Set([...current, row.reviewerCharacterId])]
                    : current.filter(id => id !== row.reviewerCharacterId))} />
                  <span>{row.characterName} · {row.roleKinds.join('/')}{row.positionTiers.length ? ` · 职位阶 ${row.positionTiers.join('/')}` : ''}</span>
                </label>
              ))}
              {!reviewerOptions.length && <p className="text-[10px] text-amber-300">该机构当前没有可用于本资格考核的存活授权评审职位。</p>}
              {!!reviewerOptions.length && protagonistId && !reviewerOptions.some(row => row.reviewerCharacterId === protagonistId)
                && <p className="text-[10px] text-amber-300">当前主角不是该机构本次考核的授权评审人，不能代替其他角色签署考核。</p>}
            </div>
            <label className="text-[10px] text-gray-400">考核材料引用 ID（逗号分隔）</label>
            <textarea rows={3} value={evidenceReferences} onChange={event => setEvidenceReferences(event.target.value)} placeholder="assessment-paper:exam-001, assessment-record:exam-001" className="rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white" />
            <p className="text-[10px] leading-5 text-gray-500">引用 ID 会被保存为考核来源锚点；本步骤不声称已核验外部文件或课程/书籍/实践证据。</p>
            {error && <p className="rounded border border-red-900 bg-red-950/40 p-2 text-xs text-red-300">{error}</p>}
            {message && <p className="rounded border border-emerald-900 bg-emerald-950/30 p-2 text-xs text-emerald-300">{message}</p>}
            <button type="button" disabled={busy || !protagonistId || reviewerIds.length < minimumReviewerCount || !reviewerIds.includes(protagonistId)}
              onClick={() => void submit()} className="rounded bg-cyan-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
              {busy ? '正在提交…' : '写入权威考核记录'}
            </button>
          </section>
          <section className="min-h-0 rounded-lg border border-gray-700 bg-gray-950/50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-xs font-semibold text-cyan-100">追加式考核历史</div>
              <span className="text-[10px] text-gray-500">修订 {ledger.revision} · 最近 {records.length} 条</span>
            </div>
            {credentialError && <p className="mb-2 rounded border border-red-900 bg-red-950/40 p-2 text-[10px] text-red-300">{credentialError}</p>}
            {credentialMessage && <p className="mb-2 rounded border border-emerald-900 bg-emerald-950/30 p-2 text-[10px] text-emerald-300">{credentialMessage}</p>}
            <div className="max-h-full space-y-2 overflow-y-auto">
              {records.map(row => (
                <div key={row.assessmentId} className="rounded border border-gray-800 bg-gray-900/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-100">{row.qualificationId} · {row.assessmentKind}</span>
                    <span className={row.outcome === 'passed' ? 'text-xs text-emerald-300' : 'text-xs text-amber-300'}>
                      {row.outcome === 'passed' ? '通过' : '未通过'} · {row.score}/100
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] text-gray-400">考核对象 {row.candidateCharacterId} · 签发机构 {row.issuerId}</p>
                  <p className="mt-1 text-[10px] text-gray-500">资格 v{row.qualificationDefinitionVersion} / 职业 v{row.professionDefinitionVersion} · 评审 {row.reviewerCharacterIds.length} 人 · 世界时刻 {row.assessedAtWorldHours}</p>
                  <p className="mt-1 break-all text-[10px] text-gray-600">{row.assessmentId} · {row.evidenceReferenceIds.join(', ')}</p>
                  {row.outcome === 'passed'
                    && (ledger?.records || []).filter(candidate =>
                      candidate.candidateCharacterId === row.candidateCharacterId
                      && candidate.qualificationId === row.qualificationId
                      && candidate.issuerId === row.issuerId).slice(-1)[0]?.assessmentId === row.assessmentId
                    && (() => {
                    const candidate = characters.find(character => character.characterId === row.candidateCharacterId);
                    const hasActiveCredential = (candidate?.professionQualificationCredentials || []).some(credential =>
                      credential.qualificationId === row.qualificationId
                      && resolveProfessionQualificationCredentialStatusV1(credential, worldHours) === 'active');
                    return (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button type="button"
                          disabled={!protagonistId || !!issuingAssessmentId || hasActiveCredential}
                          onClick={() => void issueCredentialForAssessment(row)}
                          className="rounded border border-cyan-800 bg-cyan-950/50 px-2 py-1 text-[10px] text-cyan-200 disabled:opacity-40">
                          {issuingAssessmentId === row.assessmentId ? '正在复核并签发…' : hasActiveCredential ? '已有有效资格' : '重新核验并签发资格'}
                        </button>
                        <span className="text-[10px] text-gray-500">签发时重新核验课程、实体教材学习、技能、考核与机构证据；此处考核引用 ID 不会被当作资格证明。</span>
                      </div>
                    );
                  })()}

                </div>
              ))}
              {!records.length && <p className="py-8 text-center text-xs text-gray-500">尚无考核记录。</p>}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
