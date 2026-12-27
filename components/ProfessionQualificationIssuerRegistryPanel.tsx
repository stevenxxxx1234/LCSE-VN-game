import React, { useMemo, useState } from 'react';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { allWorldFactions } from '../domain/worldTerritory';
import {
  createEmptyProfessionQualificationIssuerRegistryStateV1,
  resolveCurrentProfessionQualificationIssuerRegistryV1,
  type ProfessionQualificationIssuerRegistryActionV1,
} from '../domain/professionQualificationIssuerRegistry';
import type { ProfessionQualificationIssuerKindV1 } from '../domain/professionQualificationRules';

interface ProfessionQualificationIssuerRegistryPanelProps {
  onClose?: () => void;
}

const ISSUER_KINDS: Array<{ value: ProfessionQualificationIssuerKindV1; label: string }> = [
  { value: 'school', label: '学校 / 教育机构' },
  { value: 'faction', label: '一般势力组织' },
  { value: 'government', label: '政府 / 公共机构' },
  { value: 'independent-board', label: '独立资格评审机构' },
];

const STATUS_LABEL: Record<string, string> = {
  registered: '已登记，尚未认证',
  accredited: '认证有效',
  suspended: '认证暂停',
  revoked: '认证已吊销',
};
const ACTION_LABEL: Record<string, string> = {
  register: '登记',
  accredit: '认证',
  suspend: '暂停',
  reinstate: '恢复',
  revoke: '吊销',
};

export function ProfessionQualificationIssuerRegistryPanel({
  onClose,
}: ProfessionQualificationIssuerRegistryPanelProps) {
  const countries = useWorldStore(state => state.countries);
  const registry = useWorldStore(state => state.professionQualificationIssuerRegistry || createEmptyProfessionQualificationIssuerRegistryStateV1());
  const mutateIssuerRegistry = useWorldStore(state => state.mutateProfessionQualificationIssuerRegistry);
  const protagonistId = useCharacterStore(state => state.protagonistId);
  const worldHours = useGameStore(state => state.gameTimeInHours);
  const [selectedFactionId, setSelectedFactionId] = useState('');
  const [issuerKind, setIssuerKind] = useState<ProfessionQualificationIssuerKindV1>('school');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const factions = useMemo(() => allWorldFactions(countries), [countries]);
  const projections = useMemo(() => {
    try { return resolveCurrentProfessionQualificationIssuerRegistryV1(registry, countries); }
    catch { return []; }
  }, [registry, countries]);
  const selectedFaction = factions.find(row => row.id === selectedFactionId);
  const current = projections.find(row => row.issuerId === selectedFactionId);
  const history = registry.records.filter(row => row.issuerId === selectedFactionId).slice().reverse();
  const canSubmit = !!protagonistId && !!selectedFaction && reason.trim().length >= 3 && !busy;

  const runMutation = async (action: ProfessionQualificationIssuerRegistryActionV1) => {
    if (!selectedFaction || !canSubmit) return;
    setBusy(true);
    setError('');
    try {
      const base = {
        issuerId: selectedFaction.id,
        actorCharacterId: protagonistId,
        atWorldHours: worldHours,
        reason,
        requestId: `issuer-registry:${selectedFaction.id}:${action}:${registry.revision + 1}`,
        expectedRegistryRevision: registry.revision,
      };
      if (action === 'register') {
        await mutateIssuerRegistry({ ...base, action, issuerKind });
      } else {
        if (!current) throw new Error('签发机构尚未登记。');
        await mutateIssuerRegistry({
          ...base, action, expectedIssuerVersion: current.version,
        });
      }
      setReason('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '签发机构注册表更新失败。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4" onClick={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="职业资格签发机构认证管理">
      <section className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-600 bg-slate-950 p-5 text-slate-100 shadow-2xl">
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">职业资格签发机构认证</h2>
            <p className="mt-1 text-sm text-slate-400">签发机构必须绑定现有唯一 FactionId。登记、认证、暂停、恢复和吊销均追加历史，不删除旧记录。</p>
          </div>
          {onClose && <button type="button" className="rounded border border-slate-600 px-3 py-1 text-sm" onClick={onClose}>关闭</button>}
        </header>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm">
            <span className="text-slate-300">机构主体（现有势力）</span>
            <select className="rounded border border-slate-600 bg-slate-900 px-3 py-2" value={selectedFactionId} onChange={event => setSelectedFactionId(event.target.value)}>
              <option value="">选择机构主体</option>
              {factions.map(faction => <option key={faction.id} value={faction.id}>{faction.name} · {faction.id}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-slate-300">机构类型（首次登记时确定）</span>
            <select className="rounded border border-slate-600 bg-slate-900 px-3 py-2" value={current?.issuerKind ?? issuerKind} onChange={event => setIssuerKind(event.target.value as ProfessionQualificationIssuerKindV1)} disabled={!!current}>
              {ISSUER_KINDS.map(kind => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
            </select>
          </label>
        </div>

        {selectedFaction && (
          <div className="mt-4 rounded border border-slate-700 bg-slate-900/70 p-3 text-sm">
            <div><span className="text-slate-400">稳定主体：</span>{selectedFaction.name} <span className="text-slate-500">({selectedFaction.id})</span></div>
            <div className="mt-1"><span className="text-slate-400">认证状态：</span>{current ? STATUS_LABEL[current.status] : '尚未登记'}</div>
            {current && <div className="mt-1"><span className="text-slate-400">机构类型：</span>{ISSUER_KINDS.find(kind => kind.value === current.issuerKind)?.label || current.issuerKind} · <span className="text-slate-400">版本：</span>{current.version}</div>}
            {history.length > 0 && <div className="mt-3 border-t border-slate-700 pt-2">
              <div className="mb-1 text-xs font-semibold text-slate-300">追加式认证历史</div>
              <div className="max-h-32 space-y-2 overflow-y-auto">
                {history.map(event => <div key={event.requestId} className="rounded bg-slate-950/70 px-2 py-1 text-xs">
                  <div className="flex flex-wrap justify-between gap-2"><span>{ACTION_LABEL[event.action]} · {STATUS_LABEL[event.status]}</span><span className="text-slate-500">v{event.version} · {event.changedAtWorldHours}h</span></div>
                  <p className="mt-1 text-slate-400">{event.reason}</p>
                </div>)}
              </div>
            </div>}
          </div>
        )}

        <label className="mt-4 grid gap-1 text-sm">
          <span className="text-slate-300">管理理由（必填）</span>
          <textarea className="min-h-20 rounded border border-slate-600 bg-slate-900 px-3 py-2" value={reason} onChange={event => setReason(event.target.value)} maxLength={500} placeholder="记录登记、认证、暂停、恢复或吊销的理由。" />
        </label>

        {selectedFaction && (
          <div className="mt-4 flex flex-wrap gap-2">
            {!current && <button type="button" disabled={!canSubmit} className="rounded bg-indigo-700 px-3 py-2 text-sm disabled:opacity-40" onClick={() => runMutation('register')}>登记机构</button>}
            {current?.status === 'registered' && <button type="button" disabled={!canSubmit} className="rounded bg-emerald-700 px-3 py-2 text-sm disabled:opacity-40" onClick={() => runMutation('accredit')}>批准认证</button>}
            {current?.status === 'accredited' && <button type="button" disabled={!canSubmit} className="rounded bg-amber-700 px-3 py-2 text-sm disabled:opacity-40" onClick={() => runMutation('suspend')}>暂停认证</button>}
            {current?.status === 'suspended' && <button type="button" disabled={!canSubmit} className="rounded bg-emerald-700 px-3 py-2 text-sm disabled:opacity-40" onClick={() => runMutation('reinstate')}>恢复认证</button>}
            {current && current.status !== 'revoked' && <button type="button" disabled={!canSubmit} className="rounded bg-rose-800 px-3 py-2 text-sm disabled:opacity-40" onClick={() => runMutation('revoke')}>吊销机构资格</button>}
          </div>
        )}

        {error && <p role="alert" className="mt-3 rounded border border-rose-800 bg-rose-950/60 p-3 text-sm text-rose-200">{error}</p>}
        <p className="mt-4 text-xs leading-5 text-slate-500">本管理入口仅允许当前主角执行认证管理。登记不等于认证；只有状态为“认证有效”的机构才会被可信签发快照标记为 accredited。资格定义中的允许机构类型和机构 ID 白名单仍然继续生效。历史记录会固定 FactionId，已吊销机构也不能删除其势力主体。</p>
      </section>
    </div>
  );
}
