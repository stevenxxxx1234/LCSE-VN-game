import React, { useEffect, useMemo, useState } from 'react';
import type {
  ProfessionCourseDefinitionV1,
  ProfessionCourseKindV1,
} from '../domain/professionCourseCatalog';
import {
  createEmptyProfessionCourseLibraryStateV1,
  filterProfessionCourseCatalogV1,
  MAX_PROFESSION_COURSE_BULK_CREATE_V1,
  resolveCurrentProfessionCourseCatalogV1,
  validateProfessionCourseLibraryStateV1,
} from '../domain/professionCourseCatalog';
import { resolveCurrentProfessionDefinitionCatalogV1 } from '../domain/professionDefinitionLibrary';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import ProfessionCourseOfferingPanel from './ProfessionCourseOfferingPanel';

interface Props { onClose: () => void; }

const EMPTY_COURSES = createEmptyProfessionCourseLibraryStateV1();

const ProfessionCourseLibraryPanel: React.FC<Props> = ({ onClose }) => {
  const professionLibrary = useWorldStore(state => state.professionDefinitionLibrary);
  const library = useWorldStore(state => state.professionCourseLibrary || EMPTY_COURSES);
  const createCourse = useWorldStore(state => state.createProfessionCourseDefinition);
  const createCoursesBulk = useWorldStore(state => state.createProfessionCourseDefinitionsBulk);
  const updateCourse = useWorldStore(state => state.updateProfessionCourseDefinition);
  const duplicateCourse = useWorldStore(state => state.duplicateProfessionCourseDefinition);
  const retireCourse = useWorldStore(state => state.retireProfessionCourseDefinition);
  const activateCourse = useWorldStore(state => state.activateProfessionCourseDefinition);
  const protagonistId = useCharacterStore(state => state.protagonistId);
  const worldHours = useGameStore(state => state.gameTimeInHours || 0);

  const [professionFilter, setProfessionFilter] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | ProfessionCourseKindV1>('all');
  const [search, setSearch] = useState('');
  const [showRetired, setShowRetired] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [newProfessionId, setNewProfessionId] = useState('');
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<ProfessionCourseKindV1>('foundation');
  const [newJson, setNewJson] = useState('');
  const [bulkDraftJson, setBulkDraftJson] = useState('[\\n  { "id": "course.life.example-01", "displayName": "课程示例一" },\\n  { "id": "course.life.example-02", "displayName": "课程示例二" }\\n]');
  const [editorJson, setEditorJson] = useState('');
  const [duplicateId, setDuplicateId] = useState('');
  const [duplicateName, setDuplicateName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [offeringPanelVisible, setOfferingPanelVisible] = useState(false);

  const professions = useMemo(() => {
    try {
      return resolveCurrentProfessionDefinitionCatalogV1(professionLibrary, { includeRetired: true });
    } catch {
      return [];
    }
  }, [professionLibrary]);
  const availableProfessions = professions.filter(row => row.lifecycle !== 'retired');
  const validationErrors = useMemo(() => {
    try {
      return validateProfessionCourseLibraryStateV1(library, professionLibrary);
    } catch {
      return ['职业课程定义库状态无法读取'];
    }
  }, [library, professionLibrary]);
  const definitions = useMemo(() => {
    try {
      return resolveCurrentProfessionCourseCatalogV1(library, professionLibrary, { includeRetired: true });
    } catch {
      return [];
    }
  }, [library, professionLibrary]);
  const visible = useMemo(() => {
    try {
      const rows = filterProfessionCourseCatalogV1(library, professionLibrary, {
        ...(professionFilter ? { professionDefinitionId: professionFilter } : {}),
        ...(kindFilter !== 'all' ? { courseKind: kindFilter } : {}),
        includeRetired: showRetired,
      });
      const needle = search.trim().toLocaleLowerCase();
      return rows.filter(row => !needle || [
        row.id, row.displayName, row.description, row.professionDefinitionId,
      ].join(' ').toLocaleLowerCase().includes(needle));
    } catch {
      return [];
    }
  }, [library, professionLibrary, professionFilter, kindFilter, showRetired, search]);

  const selected = definitions.find(row => row.id === selectedId) || visible[0] || null;
  const newProfession = availableProfessions.find(row => row.id === newProfessionId)
    || availableProfessions[0] || null;
  const selectedProfession = selected
    ? professions.find(row => row.id === selected.professionDefinitionId) || null
    : null;
  const newIdLinked = !!newProfession && !!newId.trim() && newProfession.courseIds.includes(newId.trim());
  const historyRecordCount = Array.isArray(library.records) ? library.records.length : 0;

  useEffect(() => {
    if (!selected) {
      setEditorJson('');
      return;
    }
    setSelectedId(selected.id);
    setEditorJson(JSON.stringify(selected, null, 2));
  }, [selected?.id, selected?.definitionVersion]);

  useEffect(() => {
    if (!newProfession || !newId.trim()) {
      setNewJson('');
      return;
    }
    const definition: ProfessionCourseDefinitionV1 = {
      schemaVersion: 1,
      definitionVersion: 1,
      id: newId.trim(),
      displayName: newName.trim() || '新建职业课程',
      description: '定义职业知识、技能节点与专业实务的课程内容。',
      lifecycle: 'draft',
      professionDefinitionId: newProfession.id,
      professionDefinitionVersion: newProfession.definitionVersion,
      careerTrack: newProfession.careerTrack,
      courseKind: newKind,
      minimumCareerGrade: 1,
      skillNodeIds: newProfession.skillTree.nodes[0] ? [newProfession.skillTree.nodes[0].nodeId] : [],
      requiredQualificationIds: [],
      prerequisiteCourseIds: [],
      requiredBookIds: [],
      requiredToolIds: [],
      requiredFacilityIds: [],
      durationWorldHours: 40,
      enrollmentCapacity: 20,
      minimumInstructorCount: 1,
      deliveryModes: ['classroom'],
      assessmentPolicy: {
        required: true,
        allowedAssessmentKinds: ['written-exam'],
        minimumScore: 70,
        minimumReviewerCount: 1,
      },
      learningObjectives: ['掌握本课程的核心知识与专业规范'],
      tags: ['职业教育'],
      lockedFields: [
        'professionDefinitionId', 'professionDefinitionVersion', 'careerTrack',
        'skillNodeIds', 'requiredQualificationIds', 'durationWorldHours', 'assessmentPolicy',
      ],
      provenance: {
        sourceKind: 'player-authored',
        sourceId: newId.trim(),
        catalogVersion: 1,
      },
    };
    setNewJson(JSON.stringify(definition, null, 2));
  }, [newProfession?.id, newProfession?.definitionVersion, newId, newName, newKind]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    if (busy || validationErrors.length > 0) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      setMessage(success);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const createOne = () => run(async () => {
    if (!newProfession || !newId.trim() || !newName.trim()) {
      throw new Error('请填写课程 ID、名称并选择职业定义。');
    }
    if (!newProfession.courseIds.includes(newId.trim())) {
      throw new Error('请先在对应职业定义的“课程 ID”列表中登记该课程 ID，并保存职业新版本。');
    }
    const parsed = JSON.parse(newJson) as ProfessionCourseDefinitionV1;
    const definition: ProfessionCourseDefinitionV1 = {
      ...parsed,
      id: newId.trim(),
      definitionVersion: 1,
      displayName: newName.trim(),
      lifecycle: 'draft',
      professionDefinitionId: newProfession.id,
      professionDefinitionVersion: newProfession.definitionVersion,
      careerTrack: newProfession.careerTrack,
      courseKind: newKind,
      provenance: { sourceKind: 'player-authored', sourceId: newId.trim(), catalogVersion: 1 },
    };
    const result = await createCourse({
      definition,
      source: 'manual',
      createdAtWorldHours: worldHours,
    });
    setSelectedId(newId.trim());
    setNewId('');
    setNewName('');
    return result;
  }, '职业课程定义已创建为 draft；尚未开课或授予任何技能。');

  const createMany = () => run(async () => {
    if (!newProfession) throw new Error('请先选择所属职业定义。');
    const parsedRows = JSON.parse(bulkDraftJson) as unknown;
    if (!Array.isArray(parsedRows) || parsedRows.length < 1
      || parsedRows.length > MAX_PROFESSION_COURSE_BULK_CREATE_V1) {
      throw new Error('批量课程清单必须是 1–' + MAX_PROFESSION_COURSE_BULK_CREATE_V1 + ' 项的 JSON 数组。');
    }
    const seen = new Set<string>();
    const rows = parsedRows.map((value, index) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('批量课程第 ' + (index + 1) + ' 项必须是对象。');
      }
      const row = value as Record<string, unknown>;
      const id = typeof row.id === 'string' ? row.id.trim() : '';
      const displayName = typeof row.displayName === 'string' ? row.displayName.trim() : '';
      const courseKind = row.courseKind === undefined ? newKind : row.courseKind;
      if (!id || !displayName) {
        throw new Error('批量课程第 ' + (index + 1) + ' 项必须包含非空 id 与 displayName。');
      }
      if (seen.has(id)) throw new Error('批量课程 ID 重复：' + id);
      seen.add(id);
      if (!['foundation', 'core', 'specialization', 'practical', 'continuing', 'qualification-preparation'].includes(String(courseKind))) {
        throw new Error('批量课程第 ' + (index + 1) + ' 项的 courseKind 无效。');
      }
      if (!newProfession.courseIds.includes(id)) {
        throw new Error('课程 ID 尚未在所属职业定义中登记：' + id + '。请先登记全部 ID 并保存职业新版本。');
      }
      return { id, displayName, courseKind: courseKind as ProfessionCourseKindV1 };
    });
    const template = JSON.parse(newJson) as ProfessionCourseDefinitionV1;
    if (!template || typeof template !== 'object' || Array.isArray(template)) {
      throw new Error('请先生成有效的课程结构模板。');
    }
    const definitions: ProfessionCourseDefinitionV1[] = rows.map(row => ({
      ...template,
      id: row.id,
      definitionVersion: 1,
      displayName: row.displayName,
      lifecycle: 'draft',
      professionDefinitionId: newProfession.id,
      professionDefinitionVersion: newProfession.definitionVersion,
      careerTrack: newProfession.careerTrack,
      courseKind: row.courseKind,
      provenance: { sourceKind: 'player-authored', sourceId: row.id, catalogVersion: 1 },
    }));
    const result = await createCoursesBulk({
      definitions,
      source: 'manual',
      createdAtWorldHours: worldHours,
    });
    setSelectedId(definitions[0].id);
    setBulkDraftJson('[]');
    return result;
  }, '已通过单次权威事务批量创建 ' + (() => {
    try { const value = JSON.parse(bulkDraftJson); return Array.isArray(value) ? value.length : 0; }
    catch { return 0; }
  })() + ' 项 draft 课程定义；没有开课或授予技能。');

  const saveEdit = () => run(async () => {
    if (!selected) throw new Error('请先选择一项职业课程定义。');
    const parsed = JSON.parse(editorJson) as ProfessionCourseDefinitionV1;
    return updateCourse({
      courseId: selected.id,
      expectedVersion: selected.definitionVersion,
      candidate: {
        ...parsed,
        id: selected.id,
        definitionVersion: selected.definitionVersion + 1,
      },
      source: 'manual',
      updatedAtWorldHours: worldHours,
    });
  }, '课程定义已保存为新的不可变版本。');

  const duplicateSelected = () => run(async () => {
    if (!selected || !duplicateId.trim() || !duplicateName.trim()) {
      throw new Error('请填写副本课程 ID 与名称。');
    }
    if (!selectedProfession?.courseIds.includes(duplicateId.trim())) {
      throw new Error('请先在所属职业定义的“课程 ID”列表登记副本 ID 并保存职业新版本。');
    }
    const result = await duplicateCourse({
      sourceCourseId: selected.id,
      newCourseId: duplicateId.trim(),
      newDisplayName: duplicateName.trim(),
      createdAtWorldHours: worldHours,
    });
    setSelectedId(duplicateId.trim());
    setDuplicateId('');
    setDuplicateName('');
    return result;
  }, '课程副本已创建为独立 draft 版本。');

  const retireSelected = () => run(async () => {
    if (!selected) throw new Error('请先选择一项职业课程定义。');
    return retireCourse({
      courseId: selected.id,
      expectedVersion: selected.definitionVersion,
      retiredAtWorldHours: worldHours,
    });
  }, '课程定义已退役；历史版本与既有完成凭证未被删除。');

  const activateSelected = () => run(async () => {
    if (!selected) throw new Error('请先选择一项职业课程定义。');
    if (!protagonistId) throw new Error('当前主角身份不可用，无法审批激活。');
    return activateCourse({
      courseId: selected.id,
      expectedVersion: selected.definitionVersion,
      actorCharacterId: protagonistId,
      activatedAtWorldHours: worldHours,
    });
  }, '职业课程定义已由主角审批激活；原版本与既有课程回执保持不变。');

  const validationFailed = validationErrors.length > 0;

  return (
    <div
      className="fixed inset-0 z-[125] flex items-center justify-center bg-black/85 p-3"
      onClick={event => { event.stopPropagation(); onClose(); }}
    >
      <div
        className="flex h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl border border-sky-800 bg-gray-900 shadow-2xl"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-700 px-5 py-3">
          <div>
            <h2 className="text-lg font-bold text-sky-200">Profession Course · 职业课程定义库</h2>
            <p className="text-[10px] text-gray-500">PRE-09 · 职业课程模板与势力学习 Offer / 实际开课分离</p>
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span>课程定义 {visible.length} · 历史版本 {historyRecordCount}</span>
            <button type="button" onClick={() => setOfferingPanelVisible(true)}
              className="rounded border border-cyan-800 px-2 py-1 text-[10px] text-cyan-200 hover:bg-cyan-950/50">开课与学习运行</button>
            <button type="button" onClick={onClose} className="text-2xl leading-none hover:text-white">&times;</button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-4 xl:grid-cols-[minmax(300px,0.85fr)_minmax(560px,1.5fr)] xl:overflow-hidden">
          <section className="flex min-h-[420px] flex-col gap-3 rounded-lg border border-gray-700 bg-gray-950/40 p-3 xl:min-h-0">
            <select value={professionFilter} onChange={event => setProfessionFilter(event.target.value)}
              className="rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white">
              <option value="">全部职业定义</option>
              {professions.map(row => <option key={row.id} value={row.id}>{row.displayName} · {row.id}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select value={kindFilter} onChange={event => setKindFilter(event.target.value as typeof kindFilter)}
                className="rounded border border-gray-700 bg-gray-900 px-2 py-2 text-[10px] text-white">
                <option value="all">全部课程类型</option>
                <option value="foundation">基础课程</option>
                <option value="core">核心课程</option>
                <option value="specialization">专业专修</option>
                <option value="practical">实践课程</option>
                <option value="continuing">继续教育</option>
                <option value="qualification-preparation">资格准备</option>
              </select>
              <label className="flex items-center gap-1 text-[10px] text-gray-400">
                <input type="checkbox" checked={showRetired} onChange={event => setShowRetired(event.target.checked)} />
                显示退役
              </label>
            </div>
            <input value={search} onChange={event => setSearch(event.target.value)}
              placeholder="搜索课程名称、ID、职业或说明"
              className="rounded border border-gray-700 bg-gray-900 px-3 py-2 text-xs text-white" />
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {visible.map(row => {
                const owner = professions.find(item => item.id === row.professionDefinitionId);
                return (
                  <button type="button" key={row.id} onClick={() => setSelectedId(row.id)}
                    className={selected?.id === row.id
                      ? 'w-full rounded-lg border border-sky-500 bg-sky-950/60 p-3 text-left'
                      : 'w-full rounded-lg border border-gray-800 bg-gray-900/80 p-3 text-left hover:border-gray-600'}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-gray-100">{row.displayName}</span>
                      <span className="rounded bg-gray-800 px-2 py-0.5 text-[9px] text-gray-300">{row.courseKind}</span>
                    </div>
                    <p className="mt-1 text-[10px] text-gray-400">{owner?.displayName || row.professionDefinitionId}</p>
                    <p className="mt-1 break-all text-[9px] text-gray-600">{row.id} · v{row.definitionVersion} · Profession v{row.professionDefinitionVersion}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      <span className="rounded bg-gray-800 px-2 py-0.5 text-[9px] text-gray-300">{row.lifecycle}</span>
                      <span className="rounded bg-gray-800 px-2 py-0.5 text-[9px] text-gray-300">{row.durationWorldHours} 世界小时</span>
                    </div>
                  </button>
                );
              })}
              {visible.length === 0 && <p className="py-8 text-center text-xs text-gray-500">没有匹配的职业课程定义。</p>}
            </div>
          </section>

          <section className="min-h-[520px] space-y-3 overflow-y-auto rounded-lg border border-gray-700 bg-gray-950/40 p-3 xl:min-h-0">
            {validationFailed && <div className="rounded border border-red-800 bg-red-950/50 p-3 text-[10px] text-red-200">
              职业课程库校验失败：{validationErrors.join('；')}。所有写入已停用。
            </div>}
            <div className="rounded-lg border border-sky-900/70 bg-sky-950/20 p-3">
              <h3 className="text-sm font-semibold text-sky-200">新建课程定义</h3>
              <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                <label className="text-[10px] text-gray-400">所属职业
                  <select value={newProfession?.id || ''} onChange={event => setNewProfessionId(event.target.value)}
                    className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white">
                    {availableProfessions.map(row => <option key={row.id} value={row.id}>{row.displayName} · {row.careerTrack === 'life' ? '生活职业 5 阶' : '修行职业 12 阶'}</option>)}
                  </select>
                </label>
                <label className="text-[10px] text-gray-400">课程类型
                  <select value={newKind} onChange={event => setNewKind(event.target.value as ProfessionCourseKindV1)}
                    className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white">
                    <option value="foundation">基础课程</option><option value="core">核心课程</option>
                    <option value="specialization">专业专修</option><option value="practical">实践课程</option>
                    <option value="continuing">继续教育</option><option value="qualification-preparation">资格准备</option>
                  </select>
                </label>
                <label className="text-[10px] text-gray-400">课程 ID
                  <input value={newId} onChange={event => setNewId(event.target.value)}
                    placeholder="course.life.example"
                    className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                </label>
                <label className="text-[10px] text-gray-400">显示名称
                  <input value={newName} onChange={event => setNewName(event.target.value)}
                    className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                </label>
              </div>
              {!!newId.trim() && newProfession && !newIdLinked && <div className="mt-2 rounded border border-amber-800 bg-amber-950/30 p-2 text-[10px] text-amber-200">
                尚未在该职业定义中登记此课程 ID。请先在“职业定义编辑 → 课程 ID”中加入 <span className="font-mono">{newId.trim()}</span>，保存职业新版本后再创建课程。该绑定防止课程成为脱离职业的孤立定义。
              </div>}
              <details className="mt-3">
                <summary className="cursor-pointer text-[10px] text-sky-200">课程结构 JSON（技能节点、资格、先修课程、教材、工具、设施、考核）</summary>
                <textarea rows={15} value={newJson} onChange={event => setNewJson(event.target.value)}
                  spellCheck={false}
                  className="mt-2 w-full rounded border border-gray-700 bg-gray-950 px-2 py-2 font-mono text-[10px] text-white" />
              </details>
              <button type="button" disabled={busy || validationFailed || !newProfession || !newId.trim() || !newName.trim() || !newIdLinked}
                onClick={() => void createOne()}
                className="mt-3 rounded bg-sky-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
                创建课程定义（draft，不开课）
              </button>
                            <div className="mt-4 border-t border-sky-900/70 pt-3">
                <h4 className="text-xs font-semibold text-sky-200">批量创建课程定义</h4>
                <p className="mt-1 text-[10px] text-gray-500">
                  以下清单只提供每项课程的 ID、名称和可选类型；课程结构沿用上方模板。所有 ID 必须预先登记在当前职业的 courseIds 中，整个批次使用一个原子事务（最多 100 项）。
                </p>
                <textarea rows={6} value={bulkDraftJson} onChange={event => setBulkDraftJson(event.target.value)}
                  spellCheck={false}
                  className="mt-2 w-full rounded border border-gray-700 bg-gray-950 px-2 py-2 font-mono text-[10px] text-white" />
                <button type="button" disabled={busy || validationFailed || !newProfession || !newJson.trim()}
                  onClick={() => void createMany()}
                  className="mt-2 rounded border border-sky-700 px-3 py-2 text-xs font-semibold text-sky-100 disabled:opacity-40">
                  按清单批量创建（单次事务，最多 100 项）
                </button>
              </div>
            </div>

            {selected && (
              <div className="space-y-3 rounded-lg border border-gray-800 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{selected.displayName}</h3>
                    <p className="text-[9px] text-gray-500">{selected.id} · v{selected.definitionVersion} · {selected.lifecycle}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(selected.lifecycle === 'draft' || selected.lifecycle === 'proposed') && (
                      <button type="button" disabled={busy || validationFailed || !protagonistId}
                        onClick={() => void activateSelected()}
                        className="rounded border border-emerald-700 px-3 py-1.5 text-[10px] text-emerald-200 disabled:opacity-40">
                        主角审批激活
                      </button>
                    )}
                    <button type="button" disabled={busy || validationFailed || selected.lifecycle === 'retired'}
                      onClick={() => void retireSelected()}
                      className="rounded border border-amber-800 px-3 py-1.5 text-[10px] text-amber-200 disabled:opacity-40">
                      退役（保留历史）
                    </button>
                  </div>
                </div>
                <textarea rows={18} value={editorJson} onChange={event => setEditorJson(event.target.value)}
                  spellCheck={false}
                  className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-2 font-mono text-[10px] text-white" />
                <button type="button" disabled={busy || validationFailed || selected.lifecycle === 'retired' || !editorJson.trim()}
                  onClick={() => void saveEdit()}
                  className="rounded bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
                  保存新版本
                </button>
                <div className="grid grid-cols-1 gap-2 border-t border-gray-800 pt-3 md:grid-cols-3">
                  <label className="text-[9px] text-gray-500">副本新课程 ID
                    <input value={duplicateId} onChange={event => setDuplicateId(event.target.value)}
                      className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-[10px] text-white" />
                  </label>
                  <label className="text-[9px] text-gray-500">副本名称
                    <input value={duplicateName} onChange={event => setDuplicateName(event.target.value)}
                      className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-[10px] text-white" />
                  </label>
                  <button type="button" disabled={busy || validationFailed || !duplicateId.trim() || !duplicateName.trim()
                    || !selectedProfession?.courseIds.includes(duplicateId.trim())}
                    onClick={() => void duplicateSelected()}
                    className="self-end rounded border border-indigo-700 px-3 py-2 text-[10px] text-indigo-200 disabled:opacity-40">
                    复制为新课程
                  </button>
                </div>
                <p className="text-[9px] text-amber-300">课程定义不执行开课、报名或技能授予；资格完成凭证必须由后续课程交付与考核交易产生。现有势力 Learning Offer 的学费和学习流程保持独立。</p>
              </div>
            )}
          </section>
        </div>
        {(error || message) && <div className="border-t border-gray-700 px-5 py-2">
          {error && <p className="text-xs text-red-300">{error}</p>}
          {message && <p className="text-xs text-emerald-300">{message}</p>}
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-700 px-5 py-2 text-[10px] text-gray-500">
          <span>Profession Course Definition Library · Append-only · WorldStore authoritative commands</span>
          <span>课程定义 / 学习 Offer / 实际开课 / 完成凭证分别管理</span>
        </div>
      </div>
      {offeringPanelVisible && <ProfessionCourseOfferingPanel onClose={() => setOfferingPanelVisible(false)} />}
    </div>
  );
};
export default ProfessionCourseLibraryPanel;
