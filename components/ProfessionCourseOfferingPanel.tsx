import React, { useEffect, useMemo, useState } from 'react';
import {
  createEmptyProfessionCourseLibraryStateV1,
  resolveCurrentProfessionCourseCatalogV1,
  type ProfessionCourseDeliveryModeV1,
  type ProfessionCourseDefinitionV1,
} from '../domain/professionCourseCatalog';
import { resolveCurrentProfessionDefinitionCatalogV1 } from '../domain/professionDefinitionLibrary';
import {
  completeProfessionCourseOfferingAuthoritativelyV1,
  completeProfessionCourseSessionAuthoritativelyV1,
  createProfessionCourseOfferingAuthoritativelyV1,
  enrollCharacterInProfessionCourseOfferingV1,
  recordProfessionCourseAssessmentAuthoritativelyV1,
  recordProfessionCourseAttendanceAuthoritativelyV1,
  startProfessionCourseSessionAuthoritativelyV1,
  withdrawCharacterFromProfessionCourseOfferingV1,
} from '../services/professionCourseOfferingService';
import { issueProfessionCourseCompletionReceiptAuthoritativelyV1 } from '../services/professionCourseCompletionService';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';

interface Props { onClose: () => void; }

const EMPTY_COURSES = createEmptyProfessionCourseLibraryStateV1();

const makeId = (prefix: string) =>
  `${prefix}.v524.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10)}`;
const splitIds = (value: string) =>
  [...new Set(value.split(/[,;，；\\s]+/u).map(row => row.trim()).filter(Boolean))];

const ProfessionCourseOfferingPanel: React.FC<Props> = ({ onClose }) => {
  const professionLibrary = useWorldStore(state => state.professionDefinitionLibrary);
  const courseLibrary = useWorldStore(state => state.professionCourseLibrary || EMPTY_COURSES);
  const offeringState = useWorldStore(state => state.professionCourseOfferingState);
  const characters = useCharacterStore(state => state.getAllCharacters());
  const protagonistId = useCharacterStore(state => state.protagonistId);
  const worldHours = useGameStore(state => state.gameTimeInHours || 0);

  const professions = useMemo(() => {
    try { return resolveCurrentProfessionDefinitionCatalogV1(professionLibrary); }
    catch { return []; }
  }, [professionLibrary]);
  const courses = useMemo(() => {
    try {
      return resolveCurrentProfessionCourseCatalogV1(courseLibrary, professionLibrary)
        .filter(row => row.lifecycle === 'active');
    } catch { return []; }
  }, [courseLibrary, professionLibrary]);
  const activeCharacters = useMemo(() => characters
    .filter(row => !!row.characterId && row.lifeStatus === 'alive')
    .slice().sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans')), [characters]);
  const [courseId, setCourseId] = useState('');
  const selectedCourse = courses.find(row => row.id === courseId) || courses[0] || null;
  const selectedProfession = selectedCourse
    ? professions.find(row => row.id === selectedCourse.professionDefinitionId
      && row.definitionVersion === selectedCourse.professionDefinitionVersion) || null
    : null;
  const [deliveryMode, setDeliveryMode] = useState<ProfessionCourseDeliveryModeV1>('classroom');
  const [startAt, setStartAt] = useState(String(Math.ceil(worldHours) + 24));
  const [sessionCount, setSessionCount] = useState('1');
  const [instructorIdsText, setInstructorIdsText] = useState('');
  const [facilityIdsText, setFacilityIdsText] = useState('');
  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [assessmentCharacterId, setAssessmentCharacterId] = useState('');
  const [assessmentKind, setAssessmentKind] = useState<ProfessionCourseDefinitionV1['assessmentPolicy']['allowedAssessmentKinds'][number]>('written-exam');
  const [assessmentScore, setAssessmentScore] = useState('80');
  const [reviewerIdsText, setReviewerIdsText] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const offerings = offeringState?.offerings || [];
  const selectedOffering = offerings.find(row => row.offeringId === selectedOfferingId)
    || offerings.slice().sort((a, b) => b.createdAtWorldHours - a.createdAtWorldHours)[0]
    || null;
  const protagonist = activeCharacters.find(row => row.characterId === protagonistId) || null;
  const selectedOfferingCourse = selectedOffering
    ? courseLibrary.records.find(row => row.definition.id === selectedOffering.courseDefinitionId
      && row.definition.definitionVersion === selectedOffering.courseDefinitionVersion)?.definition || null
    : null;
  const protagonistIsInstructor = !!selectedOffering && !!protagonistId
    && selectedOffering.instructorCharacterIds.includes(protagonistId);
  const protagonistEnrollment = selectedOffering?.enrollments.find(row => row.characterId === protagonistId);
  const canManage = protagonistIsInstructor && !!protagonist;
  const allowedAssessmentKinds = selectedOfferingCourse?.assessmentPolicy.allowedAssessmentKinds || [];

  useEffect(() => {
    if (!selectedCourse) return;
    setCourseId(selectedCourse.id);
    setDeliveryMode(selectedCourse.deliveryModes[0] || 'classroom');
    setSessionCount(String(Math.max(1, Math.min(100, Math.ceil(selectedCourse.durationWorldHours / 8)))));
    setFacilityIdsText(selectedCourse.requiredFacilityIds.join(', '));
  }, [selectedCourse?.id, selectedCourse?.definitionVersion]);

  useEffect(() => {
    if (selectedOfferingCourse?.assessmentPolicy.allowedAssessmentKinds.length) {
      setAssessmentKind(selectedOfferingCourse.assessmentPolicy.allowedAssessmentKinds[0]);
    }
  }, [selectedOfferingCourse?.id, selectedOfferingCourse?.definitionVersion]);

  useEffect(() => {
    if (!protagonistId) return;
    setInstructorIdsText(current => current.trim() ? current : protagonistId);
    setReviewerIdsText(current => current.trim() ? current : protagonistId);
  }, [protagonistId]);

  useEffect(() => {
    if (selectedOffering) {
      setAssessmentCharacterId(current => selectedOffering.enrollments.some(row => row.characterId === current && row.status === 'enrolled')
        ? current : selectedOffering.enrollments.find(row => row.status === 'enrolled')?.characterId || '');
    }
  }, [selectedOffering?.offeringId, selectedOffering?.assessments.length, selectedOffering?.enrollments.length]);

  const run = async (key: string, action: () => Promise<unknown>, success: string) => {
    if (busyKey) return;
    setBusyKey(key); setError(''); setMessage('');
    try {
      const result = await action();
      if (result && typeof result === 'object' && 'status' in result
        && ['BLOCKED', 'UNKNOWN', 'CONFLICT'].includes(String((result as { status: unknown }).status))) {
        const reasons = 'reasons' in result && Array.isArray((result as { reasons: unknown }).reasons)
          ? (result as { reasons: string[] }).reasons.join('；') : '';
        throw new Error(String((result as { status: unknown }).status) + (reasons ? '：' + reasons : ''));
      }
      const resultStatus = result && typeof result === 'object' && 'status' in result
        ? String((result as { status: unknown }).status) : '';
      setMessage(resultStatus === 'ALREADY_ISSUED' ? '该学员的课程完成回执已存在；本次为幂等读回，未重复写入。' : success);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusyKey('');
    }
  };

  const createOffering = async () => {
    if (!protagonistId || !selectedCourse || !selectedProfession) throw new Error('主角、已激活课程及其精确版本职业定义必须可用。');
    if (!selectedCourse.deliveryModes.includes(deliveryMode)) throw new Error('交付方式不属于课程允许范围。');
    const instructors = splitIds(instructorIdsText);
    if (!instructors.includes(protagonistId)) throw new Error('当前主角必须列为开课教师，才能在本面板执行教师操作。');
    if (instructors.length < selectedCourse.minimumInstructorCount) throw new Error('教师人数不足以满足课程定义。');
    const facilities = splitIds(facilityIdsText);
    if (selectedCourse.requiredFacilityIds.some(id => !facilities.includes(id))) throw new Error('开课设施必须包含课程要求的全部设施。');
    const start = Number(startAt), count = Number(sessionCount);
    if (!Number.isInteger(start) || start <= worldHours || !Number.isInteger(count) || count < 1 || count > 100) {
      throw new Error('开课时间必须晚于当前世界时刻，课次必须为 1–100 的整数。');
    }
    const durationPerSession = Math.ceil(selectedCourse.durationWorldHours / count);
    const sessionInterval = Math.max(24, durationPerSession + 1);
    const sessions = Array.from({ length: count }, (_, index) => ({
      sessionId: makeId('course-session'),
      scheduledStartWorldHours: start + index * sessionInterval,
      scheduledEndWorldHours: start + index * 24 + durationPerSession,
    }));
    const offeringId = makeId('course-offering');
    const result = await createProfessionCourseOfferingAuthoritativelyV1({
      requestId: makeId('course-offering-create'),
      actorCharacterId: protagonistId,
      offeringId,
      courseId: selectedCourse.id,
      courseDefinitionVersion: selectedCourse.definitionVersion,
      professionDefinitionId: selectedCourse.professionDefinitionId,
      professionDefinitionVersion: selectedCourse.professionDefinitionVersion,
      deliveryMode,
      enrollmentOpenAtWorldHours: worldHours,
      enrollmentCloseAtWorldHours: start - 1,
      instructorCharacterIds: instructors,
      facilityIds: facilities,
      sessions,
    });
    setSelectedOfferingId(offeringId);
    return result;
  };

  const enrollSelf = async () => {
    if (!protagonistId || !selectedOffering) throw new Error('当前主角或课程开设不可用。');
    if (selectedOffering.instructorCharacterIds.includes(protagonistId)) {
      throw new Error('教师不能通过此入口代替学员报名；本入口只允许主角以本人身份报名。');
    }
    const result = await enrollCharacterInProfessionCourseOfferingV1({
      requestId: makeId('course-enrollment'), characterId: protagonistId, offeringId: selectedOffering.offeringId,
    });
    if (result.status !== 'ENROLLED') throw new Error(result.status + '：' + result.reasons.join('；'));
  };

  const withdrawSelf = async () => {
    if (!protagonistId || !selectedOffering) throw new Error('当前主角或课程开设不可用。');
    await withdrawCharacterFromProfessionCourseOfferingV1({
      requestId: makeId('course-withdraw'), characterId: protagonistId, offeringId: selectedOffering.offeringId,
    });
  };

  const manageSession = async (sessionId: string, action: 'start' | 'complete') => {
    if (!protagonistId || !selectedOffering) throw new Error('教师身份或课程开设不可用。');
    const input = { requestId: makeId('course-session'), actorCharacterId: protagonistId,
      offeringId: selectedOffering.offeringId, sessionId };
    if (action === 'start') await startProfessionCourseSessionAuthoritativelyV1(input);
    else await completeProfessionCourseSessionAuthoritativelyV1(input);
  };

  const recordAttendance = async (sessionId: string, characterId: string, start: number, end: number) => {
    if (!protagonistId || !selectedOffering) throw new Error('教师身份或课程开设不可用。');
    await recordProfessionCourseAttendanceAuthoritativelyV1({
      requestId: makeId('course-attendance'), actorCharacterId: protagonistId,
      offeringId: selectedOffering.offeringId, sessionId, attendanceId: makeId('course-attendance-record'),
      characterId, attendedStartWorldHours: start, attendedEndWorldHours: end,
    });
  };

  const recordAssessment = async () => {
    if (!protagonistId || !selectedOffering || !assessmentCharacterId) throw new Error('请选择已报名学员。');
    const reviewers = splitIds(reviewerIdsText);
    const score = Number(assessmentScore);
    if (!reviewers.includes(protagonistId)) throw new Error('当前主角必须是本次课程考核评审人之一。');
    if (!Number.isFinite(score) || score < 0 || score > 100) throw new Error('考核分数必须在 0–100 之间。');
    if (!selectedOfferingCourse || !selectedOfferingCourse.assessmentPolicy.allowedAssessmentKinds.includes(assessmentKind)) {
      throw new Error('考核类型不属于课程允许范围。');
    }
    await recordProfessionCourseAssessmentAuthoritativelyV1({
      requestId: makeId('course-assessment'), actorCharacterId: protagonistId,
      offeringId: selectedOffering.offeringId, assessmentId: makeId('course-assessment-record'),
      characterId: assessmentCharacterId, kind: assessmentKind as any, score, reviewerCharacterIds: reviewers,
    });
  };

  const completeOffering = async () => {
    if (!protagonistId || !selectedOffering) throw new Error('教师身份或课程开设不可用。');
    await completeProfessionCourseOfferingAuthoritativelyV1({
      requestId: makeId('course-offering-complete'), actorCharacterId: protagonistId,
      offeringId: selectedOffering.offeringId,
    });
  };

  const issueReceipt = async (characterId: string) => {
    if (!protagonistId || !selectedOffering) throw new Error('教师身份或课程开设不可用。');
    return issueProfessionCourseCompletionReceiptAuthoritativelyV1({
      requestId: makeId('course-receipt'), actorCharacterId: protagonistId,
      characterId, offeringId: selectedOffering.offeringId,
    });
  };

  const attendanceExists = (sessionId: string, characterId: string) =>
    !!selectedOffering?.sessions.find(row => row.sessionId === sessionId)?.attendanceRecords.some(row => row.characterId === characterId);
  const assessmentExists = (characterId: string) =>
    !!selectedOffering?.assessments.some(row => row.characterId === characterId);

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-3" onClick={event => { event.stopPropagation(); onClose(); }}>
      <div className="flex h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl border border-cyan-800 bg-gray-900 shadow-2xl"
        onClick={event => event.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-gray-700 px-5 py-3">
          <div>
            <h2 className="text-lg font-bold text-cyan-200">Profession Course · 开课与学习运行</h2>
            <p className="text-[11px] text-gray-400">复用 V511/V512/V514/V515 权威服务；仅执行当前角色身份允许的操作，不代替 NPC 行动。</p>
          </div>
          <button type="button" onClick={onClose} className="text-2xl leading-none hover:text-white">&times;</button>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-4 xl:grid-cols-[minmax(320px,0.9fr)_minmax(520px,1.4fr)] xl:overflow-hidden">
          <section className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-lg border border-gray-700 bg-gray-950/40 p-3">
            <div className="text-xs font-semibold text-cyan-100">创建课程开设</div>
            <label className="text-[10px] text-gray-400">已激活课程
              <select value={selectedCourse?.id || ''} onChange={event => setCourseId(event.target.value)}
                className="mt-1 w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white">
                {courses.map(row => <option key={row.id} value={row.id}>{row.displayName} · v{row.definitionVersion}</option>)}
              </select>
            </label>
            {selectedCourse && <div className="rounded border border-gray-800 bg-gray-900/60 p-2 text-[10px] text-gray-400">
              <p>所属职业：{selectedProfession?.displayName || selectedCourse.professionDefinitionId}</p>
              <p>课程时长：{selectedCourse.durationWorldHours} 世界小时 · 最少教师：{selectedCourse.minimumInstructorCount}</p>
              <p>前置课程：{selectedCourse.prerequisiteCourseIds.join('、') || '无'} · 资格要求：{selectedCourse.requiredQualificationIds.join('、') || '无'}</p>
              <p>书籍：{selectedCourse.requiredBookIds.join('、') || '无'} · 工具：{selectedCourse.requiredToolIds.join('、') || '无'}</p>
              <p>设施：{selectedCourse.requiredFacilityIds.join('、') || '无'}</p>
            </div>}
            <label className="text-[10px] text-gray-400">交付方式
              <select value={deliveryMode} onChange={event => setDeliveryMode(event.target.value as ProfessionCourseDeliveryModeV1)}
                className="mt-1 w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white">
                {(selectedCourse?.deliveryModes || []).map(mode => <option key={mode} value={mode}>{mode}</option>)}
              </select>
            </label>
            <label className="text-[10px] text-gray-400">首课开始世界小时
              <input type="number" min={Math.ceil(worldHours) + 1} value={startAt} onChange={event => setStartAt(event.target.value)}
                className="mt-1 w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white" />
            </label>
            <label className="text-[10px] text-gray-400">课次数（自动按课程时长分配，每课间隔 24 小时）
              <input type="number" min="1" max="100" value={sessionCount} onChange={event => setSessionCount(event.target.value)}
                className="mt-1 w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white" />
            </label>
            <label className="text-[10px] text-gray-400">教师 CharacterId（逗号分隔，必须包含当前主角）
              <input value={instructorIdsText} onChange={event => setInstructorIdsText(event.target.value)}
                className="mt-1 w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white" />
            </label>
            <label className="text-[10px] text-gray-400">开课设施 ID（逗号分隔，必须包含课程要求设施）
              <input value={facilityIdsText} onChange={event => setFacilityIdsText(event.target.value)}
                className="mt-1 w-full rounded border border-gray-700 bg-gray-900 p-2 text-xs text-white" />
            </label>
            <button type="button" disabled={!!busyKey || !protagonistId || !selectedCourse || !selectedProfession}
              onClick={() => void run('create', createOffering, '课程开设已创建。')}
              className="rounded bg-cyan-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
              {busyKey === 'create' ? '正在创建…' : '创建权威课程开设'}
            </button>
            <p className="text-[10px] leading-5 text-gray-500">开设不会自动报名学员、推进世界时间、授予技能或签发资格。学员必须以本人身份报名；教师操作必须由已分配教师本人执行。</p>
            <div className="border-t border-gray-800 pt-3">
              <div className="mb-2 text-xs font-semibold text-gray-200">已有开设</div>
              <div className="space-y-2">
                {offerings.slice().sort((a, b) => b.createdAtWorldHours - a.createdAtWorldHours).map(row => (
                  <button key={row.offeringId} type="button" onClick={() => setSelectedOfferingId(row.offeringId)}
                    className={`w-full rounded border p-2 text-left text-[10px] ${selectedOffering?.offeringId === row.offeringId ? 'border-cyan-600 bg-cyan-950/40' : 'border-gray-800 bg-gray-900/60'}`}>
                    <span className="font-semibold text-gray-100">{row.courseDefinitionId}</span>
                    <span className="ml-2 text-gray-400">{row.status} · {row.enrollments.length} 名报名者</span>
                    <span className="mt-1 block text-gray-500">{row.offeringId}</span>
                  </button>
                ))}
                {!offerings.length && <p className="text-[10px] text-gray-500">尚无课程开设记录。</p>}
              </div>
            </div>
          </section>
          <section className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-lg border border-gray-700 bg-gray-950/40 p-3">
            {!selectedOffering ? <p className="py-8 text-center text-xs text-gray-500">请选择或创建一个课程开设。</p> : <>
              <div className="rounded border border-gray-800 bg-gray-900/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-cyan-100">{selectedOffering.courseDefinitionId} · {selectedOffering.deliveryMode}</div>
                  <span className="text-[10px] text-gray-400">{selectedOffering.status} · 修订课程开设时刻 {selectedOffering.createdAtWorldHours}</span>
                </div>
                <p className="mt-1 break-all text-[10px] text-gray-500">{selectedOffering.offeringId}</p>
                <p className="mt-1 text-[10px] text-gray-400">教师：{selectedOffering.instructorCharacterIds.join('、')} · 设施：{selectedOffering.facilityIds.join('、') || '无'}</p>
                <p className="text-[10px] text-gray-400">报名窗口：{selectedOffering.enrollmentOpenAtWorldHours}–{selectedOffering.enrollmentCloseAtWorldHours} · 课程时段：{selectedOffering.startsAtWorldHours}–{selectedOffering.endsAtWorldHours}</p>
              </div>
              <div className="rounded border border-gray-800 bg-gray-900/40 p-3">
                <div className="mb-2 text-[10px] font-semibold text-gray-300">报名与完成状态</div>
                {selectedOffering.enrollments.map(enrollment => (
                  <p key={enrollment.characterId} className="break-all py-1 text-[10px] text-gray-400">
                    {enrollment.characterId} · {enrollment.status}
                    {enrollment.completionReceiptId ? ` · 回执 ${enrollment.completionReceiptId}` : ''}
                  </p>
                ))}
                {!selectedOffering.enrollments.length && <p className="text-[10px] text-gray-500">尚无学员报名。</p>}
              </div>
              {!protagonistIsInstructor && selectedOffering.status === 'open' && !protagonistEnrollment && protagonistId && (
                <button type="button" disabled={!!busyKey}
                  onClick={() => void run('enroll', enrollSelf, '已提交主角本人报名；资格不足或证据未知会由权威服务拒绝。')}
                  className="rounded border border-emerald-800 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200 disabled:opacity-40">
                  以当前主角身份报名
                </button>
              )}
              {!protagonistIsInstructor && protagonistEnrollment?.status === 'enrolled' && selectedOffering.status === 'open' && (
                <button type="button" disabled={!!busyKey}
                  onClick={() => void run('withdraw', withdrawSelf, '已按课程规则退课。')}
                  className="rounded border border-amber-800 px-3 py-2 text-xs text-amber-200 disabled:opacity-40">
                  主角本人退课
                </button>
              )}
              {!canManage && <p className="rounded border border-amber-900/60 bg-amber-950/20 p-2 text-[10px] text-amber-200">当前主角不是该课程开设的指定教师。可查看状态或以本人身份报名；教师操作不会代替 NPC 或其他角色执行。</p>}
              {canManage && <>
                <div className="text-xs font-semibold text-gray-200">课程课次</div>
                {selectedOffering.sessions.map(session => (
                  <div key={session.sessionId} className="rounded border border-gray-800 bg-gray-900/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-gray-100">{session.sessionId}</span>
                      <span className="text-[10px] text-gray-400">{session.status} · 计划 {session.scheduledStartWorldHours}–{session.scheduledEndWorldHours}</span>
                    </div>
                    {session.actualStartWorldHours !== undefined && <p className="text-[10px] text-gray-500">实际 {session.actualStartWorldHours}–{session.actualEndWorldHours ?? '进行中'}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {session.status === 'scheduled' && worldHours >= session.scheduledStartWorldHours && worldHours <= session.scheduledEndWorldHours && (
                        <button type="button" disabled={!!busyKey}
                          onClick={() => void run('session-start', () => manageSession(session.sessionId, 'start'), '课次已开始。')}
                          className="rounded border border-cyan-800 px-2 py-1 text-[10px] text-cyan-200 disabled:opacity-40">开始课次</button>
                      )}
                      {session.status === 'in-progress' && (
                        <button type="button" disabled={!!busyKey || worldHours < (session.actualStartWorldHours ?? 0) || worldHours > session.scheduledEndWorldHours}
                          onClick={() => void run('session-complete', () => manageSession(session.sessionId, 'complete'), '课次已完成。')}
                          className="rounded border border-emerald-800 px-2 py-1 text-[10px] text-emerald-200 disabled:opacity-40">完成课次</button>
                      )}
                    </div>
                    {session.status === 'completed' && selectedOffering.enrollments.filter(row => row.status === 'enrolled').map(enrollment => (
                      <div key={enrollment.characterId} className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-gray-800 pt-2">
                        <span className="text-[10px] text-gray-300">学员 {enrollment.characterId} · {attendanceExists(session.sessionId, enrollment.characterId) ? '已登记出勤' : '未登记出勤'}</span>
                        {!attendanceExists(session.sessionId, enrollment.characterId) && session.actualStartWorldHours !== undefined && session.actualEndWorldHours !== undefined && (
                          <button type="button" disabled={!!busyKey}
                            onClick={() => void run('attendance', () => recordAttendance(session.sessionId, enrollment.characterId,
                              session.actualStartWorldHours!, session.actualEndWorldHours!), '已由指定教师登记该学员本课次出勤。')}
                            className="rounded border border-sky-800 px-2 py-1 text-[10px] text-sky-200 disabled:opacity-40">登记完整课次出勤</button>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
                {selectedOfferingCourse?.assessmentPolicy.required && selectedOffering.status !== 'completed' && (
                  <div className="rounded border border-gray-800 bg-gray-900/60 p-3">
                    <div className="mb-2 text-xs font-semibold text-gray-200">课程考核</div>
                    <label className="block text-[10px] text-gray-400">学员
                      <select value={assessmentCharacterId} onChange={event => setAssessmentCharacterId(event.target.value)}
                        className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs text-white">
                        {selectedOffering.enrollments.filter(row => row.status === 'enrolled').map(row => (
                          <option key={row.characterId} value={row.characterId}>{row.characterId}</option>
                        ))}
                      </select>
                    </label>
                    <label className="mt-2 block text-[10px] text-gray-400">考核类型
                      <select value={assessmentKind} onChange={event => setAssessmentKind(event.target.value as ProfessionCourseDefinitionV1['assessmentPolicy']['allowedAssessmentKinds'][number])}
                        className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs text-white">
                        {allowedAssessmentKinds.map(kind => <option key={kind} value={kind}>{kind}</option>)}
                      </select>
                    </label>
                    <label className="mt-2 block text-[10px] text-gray-400">分数（0–100；最低 {selectedOfferingCourse.assessmentPolicy.minimumScore}）
                      <input type="number" min="0" max="100" value={assessmentScore} onChange={event => setAssessmentScore(event.target.value)}
                        className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs text-white" />
                    </label>
                    <label className="mt-2 block text-[10px] text-gray-400">评审 CharacterId（逗号分隔，必须包含当前主角）
                      <input value={reviewerIdsText} onChange={event => setReviewerIdsText(event.target.value)}
                        className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs text-white" />
                    </label>
                    <button type="button" disabled={!!busyKey || !assessmentCharacterId || assessmentExists(assessmentCharacterId)
                      || splitIds(reviewerIdsText).length < selectedOfferingCourse.assessmentPolicy.minimumReviewerCount}
                      onClick={() => void run('assessment', recordAssessment, '课程考核已写入权威开设记录。')}
                      className="mt-2 rounded border border-indigo-800 px-3 py-2 text-xs text-indigo-200 disabled:opacity-40">写入课程考核</button>
                  </div>
                )}
                {selectedOffering.status !== 'completed' && (
                  <button type="button" disabled={!!busyKey}
                    onClick={() => void run('offering-complete', completeOffering, '课程开设已完成。')}
                    className="rounded bg-emerald-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">完成课程开设</button>
                )}
                {selectedOffering.status === 'completed' && selectedOffering.enrollments.filter(row => row.status === 'enrolled').map(enrollment => (
                  <div key={enrollment.characterId} className="flex flex-wrap items-center justify-between gap-2 rounded border border-gray-800 p-2">
                    <span className="text-[10px] text-gray-300">学员 {enrollment.characterId} · {enrollment.status}</span>
                    <button type="button" disabled={!!busyKey}
                      onClick={() => void run('receipt', () => issueReceipt(enrollment.characterId), '课程完成回执已写入该学员 Character 权威账本。')}
                      className="rounded border border-emerald-800 px-2 py-1 text-[10px] text-emerald-200 disabled:opacity-40">签发课程完成回执</button>
                  </div>
                ))}
              </>}
            </>}
          </section>
        </div>
        {(error || message) && <div className="border-t border-gray-700 px-5 py-2">
          {error && <p className="text-xs text-red-300">{error}</p>}
          {message && <p className="text-xs text-emerald-300">{message}</p>}
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-700 px-5 py-2 text-[10px] text-gray-500">
          <span>Profession Course Offering Runtime · Authoritative WorldStore/CharacterStore transactions</span>
          <span>不自动推进时间 / 不自动授予技能 / 不自动签发职业资格</span>
        </div>
      </div>
    </div>
  );
};

export default ProfessionCourseOfferingPanel;
