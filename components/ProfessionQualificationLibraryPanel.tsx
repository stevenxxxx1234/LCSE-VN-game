import React, { useEffect, useMemo, useState } from 'react';
import type {
  ProfessionQualificationDefinitionV1,
  ProfessionQualificationKindV1,
} from '../domain/professionQualificationRules';
import {
  createEmptyProfessionQualificationLibraryStateV1,
  filterProfessionQualificationCatalogV1,
  getProfessionQualificationReferencesV1,
  resolveCurrentProfessionQualificationCatalogV1,
  validateProfessionQualificationLibraryStateV1,
} from '../domain/professionQualificationLibrary';
import { resolveCurrentProfessionDefinitionCatalogV1 } from '../domain/professionDefinitionLibrary';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { ProfessionQualificationIssuerRegistryPanel } from './ProfessionQualificationIssuerRegistryPanel';
import { ProfessionQualificationAssessmentPanel } from './ProfessionQualificationAssessmentPanel';

interface Props { onClose: () => void; }

const EMPTY_LIBRARY = createEmptyProfessionQualificationLibraryStateV1();

const ProfessionQualificationLibraryPanel: React.FC<Props> = ({ onClose }) => {
  const professionLibrary = useWorldStore(state => state.professionDefinitionLibrary);
  const library = useWorldStore(state => state.professionQualificationLibrary || EMPTY_LIBRARY);
  const createDefinition = useWorldStore(state => state.createProfessionQualificationDefinition);
  const updateDefinition = useWorldStore(state => state.updateProfessionQualificationDefinition);
  const duplicateDefinition = useWorldStore(state => state.duplicateProfessionQualificationDefinition);
  const retireDefinition = useWorldStore(state => state.retireProfessionQualificationDefinition);
  const activateDefinition = useWorldStore(state => state.activateProfessionQualificationDefinition);
  const protagonistId = useCharacterStore(state => state.protagonistId);
  const worldHours = useGameStore(state => state.gameTimeInHours || 0);

  const [professionFilter, setProfessionFilter] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | ProfessionQualificationKindV1>('all');
  const [search, setSearch] = useState('');
  const [showRetired, setShowRetired] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [newProfessionId, setNewProfessionId] = useState('');
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<ProfessionQualificationKindV1>('entry');
  const [newJson, setNewJson] = useState('');
  const [editorJson, setEditorJson] = useState('');
  const [duplicateId, setDuplicateId] = useState('');
  const [duplicateName, setDuplicateName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showIssuerRegistry, setShowIssuerRegistry] = useState(false);
  const [showAssessmentPanel, setShowAssessmentPanel] = useState(false);

  const professions = useMemo(() => {
    try {
      return resolveCurrentProfessionDefinitionCatalogV1(professionLibrary, { includeRetired: true });
    } catch {
      return [];
    }
  }, [professionLibrary]);
  const availableProfessions = useMemo(
    () => professions.filter(row => row.lifecycle !== 'retired'),
    [professions],
  );
  const validationErrors = useMemo(() => {
    try {
      return validateProfessionQualificationLibraryStateV1(library, professions);
    } catch {
      return ['职业资格定义库状态无法读取'];
    }
  }, [library, professions]);
  const definitions = useMemo(() => {
    try {
      return resolveCurrentProfessionQualificationCatalogV1(library, professions, { includeRetired: true });
    } catch {
      return [];
    }
  }, [library, professions]);
  const visible = useMemo(() => {
    try {
      const rows = filterProfessionQualificationCatalogV1(library, professions, {
        ...(professionFilter ? { professionDefinitionId: professionFilter } : {}),
        ...(kindFilter !== 'all' ? { kind: kindFilter } : {}),
        includeRetired: showRetired,
      });
      const needle = search.trim().toLocaleLowerCase();
      return rows.filter(row => !needle || [
        row.id, row.displayName, row.description, row.professionDefinitionId,
      ].join(' ').toLocaleLowerCase().includes(needle));
    } catch {
      return [];
    }
  }, [library, professions, professionFilter, kindFilter, showRetired, search]);
  const selected = definitions.find(row => row.id === selectedId) || visible[0] || null;
  const newProfession = availableProfessions.find(row => row.id === newProfessionId)
    || availableProfessions[0] || null;
  const selectedProfession = selected
    ? professions.find(row => row.id === selected.professionDefinitionId) || null
    : null;
  const incomingReferences = useMemo(() => {
    if (!selected) return [];
    try {
      return getProfessionQualificationReferencesV1(library, professions, selected.id);
    } catch {
      return [];
    }
  }, [library, professions, selected?.id]);

  useEffect(() => {
    if (!selected) {
      setEditorJson('');
      return;
    }
    setSelectedId(selected.id);
    setEditorJson(JSON.stringify(selected, null, 2));
  }, [selected?.id, selected?.definitionVersion]);

  useEffect(() => {
    if (!newProfession) {
      setNewJson('');
      return;
    }
    const firstNode = newProfession.skillTree.nodes[0];
    const definition: ProfessionQualificationDefinitionV1 = {
      schemaVersion: 1,
      definitionVersion: 1,
      id: newId.trim() || 'qualification.custom.example',
      displayName: newName.trim() || '新建职业资格',
      description: '定义该职业的准入或专业能力资格要求。',
      lifecycle: 'draft',
      professionDefinitionId: newProfession.id,
      kind: newKind,
      minimumCareerTier: 1,
      skillRequirements: firstNode ? [{
        skillCategory: firstNode.skillCategory,
        skillSubCategory: firstNode.skillSubCategory,
        minimumSkillTier: firstNode.minimumSkillTier,
        skillNodeId: firstNode.nodeId,
      }] : [],
      prerequisiteQualificationIds: [],
      requiredCourseIds: [],
      requiredBookIds: [],
      minimumPracticeHours: 0,
      assessmentPolicy: {
        allowedAssessmentKinds: ['written-exam'],
        minimumScore: 70,
        minimumReviewerCount: 1,
      },
      issuerPolicy: {
        allowedIssuerKinds: ['school'],
        authorizedIssuerIds: [],
        requiresAccreditedIssuer: true,
      },
      validityPolicy: { kind: 'permanent' },
      renewalPolicy: {
        allowed: false,
        minimumAssessmentScore: 70,
        requiredCourseIds: [],
      },
      provenance: {
        sourceKind: 'player-authored',
        sourceId: newId.trim() || 'qualification.custom.example',
        createdUnderSchemaVersion: 1,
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
      throw new Error('请填写资格 ID、显示名称并选择有效职业定义。');
    }
    const parsed = JSON.parse(newJson) as ProfessionQualificationDefinitionV1;
    const definition: ProfessionQualificationDefinitionV1 = {
      ...parsed,
      id: newId.trim(),
      definitionVersion: 1,
      displayName: newName.trim(),
      lifecycle: 'draft',
      professionDefinitionId: newProfession.id,
      kind: newKind,
      provenance: {
        sourceKind: 'player-authored',
        sourceId: newId.trim(),
        createdUnderSchemaVersion: 1,
      },
    };
    const next = await createDefinition({
      definition,
      source: 'manual',
      createdAtWorldHours: worldHours,
    });
    setSelectedId(newId.trim());
    setNewId('');
    setNewName('');
    return next;
  }, '职业资格定义已创建为 draft；未向任何角色签发凭证。');

  const saveEdit = () => run(async () => {
    if (!selected) throw new Error('请先选择一项职业资格定义。');
    const candidate = JSON.parse(editorJson) as ProfessionQualificationDefinitionV1;
    return updateDefinition({
      qualificationId: selected.id,
      expectedVersion: selected.definitionVersion,
      candidate: {
        ...candidate,
        id: selected.id,
        definitionVersion: selected.definitionVersion + 1,
      },
      source: 'manual',
      updatedAtWorldHours: worldHours,
    });
  }, '资格定义已保存为新的不可变版本。');

  const duplicateSelected = () => run(async () => {
    if (!selected || !duplicateId.trim() || !duplicateName.trim()) {
      throw new Error('请填写新资格 ID 与名称。');
    }
    const next = await duplicateDefinition({
      sourceQualificationId: selected.id,
      newQualificationId: duplicateId.trim(),
      newDisplayName: duplicateName.trim(),
      createdAtWorldHours: worldHours,
    });
    setSelectedId(duplicateId.trim());
    setDuplicateId('');
    setDuplicateName('');
    return next;
  }, '资格定义副本已创建为独立 draft 版本。');

  const retireSelected = () => run(async () => {
    if (!selected) throw new Error('请先选择一项职业资格定义。');
    return retireDefinition({
      qualificationId: selected.id,
      expectedVersion: selected.definitionVersion,
      retiredAtWorldHours: worldHours,
    });
  }, '资格定义已退役，历史版本与既有凭证未被删除。');

  const activateSelected = () => run(async () => {
    if (!selected) throw new Error('请先选择一项职业资格定义。');
    if (!protagonistId) throw new Error('当前主角身份不可用，无法审批激活。');
    return activateDefinition({
      qualificationId: selected.id,
      expectedVersion: selected.definitionVersion,
      actorCharacterId: protagonistId,
      activatedAtWorldHours: worldHours,
    });
  }, '职业资格定义已由主角审批激活；历史定义与既有角色凭证保持不变。');

  const validationFailed = validationErrors.length > 0;

  return (
    <>
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-3"
      onClick={event => { event.stopPropagation(); onClose(); }}
    >
      <div
        className="flex h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl border border-emerald-800 bg-gray-900 shadow-2xl"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-700 px-5 py-3">
          <div>
            <h2 className="text-lg font-bold text-emerald-200">Profession Qualification · 职业资格定义库</h2>
            <p className="text-[10px] text-gray-500">PRE-09 · 资格定义与角色持有的 Credential 分离</p>
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span>当前定义 {visible.length} · 历史版本 {library.records.length}</span>
            <button type="button" onClick={() => setShowIssuerRegistry(true)}
              className="rounded border border-emerald-700 px-3 py-1 text-[10px] text-emerald-200 hover:bg-emerald-950/60">
              签发机构认证
            </button>
            <button type="button" onClick={() => setShowAssessmentPanel(true)}
              className="rounded border border-cyan-700 px-3 py-1 text-[10px] text-cyan-200 hover:bg-cyan-950/60">
              资格考核记录
            </button>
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
                <option value="all">全部资格类型</option>
                <option value="entry">入门资格</option>
                <option value="career-grade">职业阶级</option>
                <option value="specialization">专业专精</option>
                <option value="professional-license">执业许可</option>
              </select>
              <label className="flex items-center gap-1 text-[10px] text-gray-400">
                <input type="checkbox" checked={showRetired} onChange={event => setShowRetired(event.target.checked)} />
                显示退役
              </label>
            </div>
            <input value={search} onChange={event => setSearch(event.target.value)}
              placeholder="搜索资格名称、ID、职业或说明"
              className="rounded border border-gray-700 bg-gray-900 px-3 py-2 text-xs text-white" />
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {visible.map(row => {
                const owner = professions.find(item => item.id === row.professionDefinitionId);
                return (
                  <button type="button" key={row.id} onClick={() => setSelectedId(row.id)}
                    className={selected?.id === row.id
                      ? 'w-full rounded-lg border border-emerald-500 bg-emerald-950/60 p-3 text-left'
                      : 'w-full rounded-lg border border-gray-800 bg-gray-900/80 p-3 text-left hover:border-gray-600'}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-gray-100">{row.displayName}</span>
                      <span className="rounded bg-gray-800 px-2 py-0.5 text-[9px] text-gray-300">{row.kind}</span>
                    </div>
                    <p className="mt-1 text-[10px] text-gray-400">{owner?.displayName || row.professionDefinitionId}</p>
                    <p className="mt-1 break-all text-[9px] text-gray-600">{row.id} · v{row.definitionVersion}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      <span className="rounded bg-gray-800 px-2 py-0.5 text-[9px] text-gray-300">{row.lifecycle}</span>
                      {owner?.femaleOnly && <span className="rounded bg-pink-950 px-2 py-0.5 text-[9px] text-pink-200">随职业女性专属门槛</span>}
                    </div>
                  </button>
                );
              })}
              {visible.length === 0 && <p className="py-8 text-center text-xs text-gray-500">没有匹配的资格定义。</p>}
            </div>
          </section>

          <section className="min-h-[520px] space-y-3 overflow-y-auto rounded-lg border border-gray-700 bg-gray-950/40 p-3 xl:min-h-0">
            {validationFailed && <div className="rounded border border-red-800 bg-red-950/50 p-3 text-[10px] text-red-200">
              职业资格库校验失败：{validationErrors.join('；')}。所有写入已停用。
            </div>}
            <div className="rounded-lg border border-emerald-900/70 bg-emerald-950/20 p-3">
              <h3 className="text-sm font-semibold text-emerald-200">新建资格定义</h3>
              <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                <label className="text-[10px] text-gray-400">所属职业
                  <select value={newProfession?.id || ''} onChange={event => setNewProfessionId(event.target.value)}
                    className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white">
                    {availableProfessions.map(row => <option key={row.id} value={row.id}>{row.displayName} · {row.careerTrack === 'life' ? '生活' : '修行'}</option>)}
                  </select>
                </label>
                <label className="text-[10px] text-gray-400">资格类型
                  <select value={newKind} onChange={event => setNewKind(event.target.value as ProfessionQualificationKindV1)}
                    className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white">
                    <option value="entry">入门资格</option>
                    <option value="career-grade">职业阶级</option>
                    <option value="specialization">专业专精</option>
                    <option value="professional-license">执业许可</option>
                  </select>
                </label>
                <label className="text-[10px] text-gray-400">资格 ID
                  <input value={newId} onChange={event => setNewId(event.target.value)}
                    placeholder="qualification.life.example"
                    className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                </label>
                <label className="text-[10px] text-gray-400">显示名称
                  <input value={newName} onChange={event => setNewName(event.target.value)}
                    className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-2 text-xs text-white" />
                </label>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-[10px] text-emerald-200">高级资格结构 JSON（技能、课程、书籍、证据、签发和有效期）</summary>
                <textarea rows={15} value={newJson} onChange={event => setNewJson(event.target.value)}
                  spellCheck={false}
                  className="mt-2 w-full rounded border border-gray-700 bg-gray-950 px-2 py-2 font-mono text-[10px] text-white" />
              </details>
              <button type="button" disabled={busy || validationFailed || !newProfession || !newId.trim() || !newName.trim()}
                onClick={() => void createOne()}
                className="mt-3 rounded bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
                创建资格定义（draft，不签发）
              </button>
            </div>

            {selected && (
              <div className="space-y-3 rounded-lg border border-gray-800 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{selected.displayName}</h3>
                    <p className="text-[9px] text-gray-500">{selected.id} · v{selected.definitionVersion} · {selected.lifecycle}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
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
                  <label className="text-[9px] text-gray-500">副本新 ID
                    <input value={duplicateId} onChange={event => setDuplicateId(event.target.value)}
                      className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-[10px] text-white" />
                  </label>
                  <label className="text-[9px] text-gray-500">副本名称
                    <input value={duplicateName} onChange={event => setDuplicateName(event.target.value)}
                      className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-[10px] text-white" />
                  </label>
                  <button type="button" disabled={busy || validationFailed || !duplicateId.trim() || !duplicateName.trim()}
                    onClick={() => void duplicateSelected()}
                    className="self-end rounded border border-indigo-700 px-3 py-2 text-[10px] text-indigo-200 disabled:opacity-40">
                    复制为新资格
                  </button>
                </div>
                <div className="rounded border border-gray-800 bg-gray-950/60 p-2">
                  <div className="text-[10px] font-semibold text-gray-300">前置资格引用者 · {incomingReferences.length}</div>
                  {incomingReferences.map(row => <p key={row.sourceQualificationId} className="mt-1 text-[9px] text-gray-500">{row.sourceDisplayName} · {row.sourceQualificationId}</p>)}
                  {incomingReferences.length === 0 && <p className="mt-1 text-[9px] text-gray-500">暂无其他资格引用此定义。</p>}
                </div>
                <div className="rounded border border-amber-900/60 bg-amber-950/20 p-2 text-[10px] text-amber-200">
                  该面板只管理资格定义。不会签发、续期或吊销角色凭证；凭证必须经过现有证据评估、签发者授权、幂等请求与权威交易流程。
                </div>
              </div>
            )}
          </section>
        </div>
        {(error || message) && <div className="border-t border-gray-700 px-5 py-2">
          {error && <p className="text-xs text-red-300">{error}</p>}
          {message && <p className="text-xs text-emerald-300">{message}</p>}
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-700 px-5 py-2 text-[10px] text-gray-500">
          <span>Qualification Definition Library · Append-only · WorldStore authoritative commands</span>
          <span>职业资格定义 / 角色 Credential / 资格签发事务三者独立</span>
        </div>
      </div>
    </div>
    {showIssuerRegistry && <ProfessionQualificationIssuerRegistryPanel onClose={() => setShowIssuerRegistry(false)} />}
    {showAssessmentPanel && <ProfessionQualificationAssessmentPanel onClose={() => setShowAssessmentPanel(false)} />}
    </>
  );
};
export default ProfessionQualificationLibraryPanel;
