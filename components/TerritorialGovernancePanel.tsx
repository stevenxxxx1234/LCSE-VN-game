import React, { useEffect, useMemo, useState } from 'react';
import type { Country, Faction } from '../types';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import {
  establishCountryTerritorialGovernanceCharter,
  configureCountryTerritorialAuthority,
  delegateCityTerritorialResidencyRegistrar,
  revokeCityTerritorialResidencyRegistrar,
} from '../services/territorialGovernanceService';
import '../domain/v437ModelExtensions';
import '../domain/v442ModelExtensions';
import { initializeTerritoryPopulation } from '../services/territoryPopulationService';

interface TerritorialGovernancePanelProps {
  countryId: string;
  governmentFactionId: string;
  actorCharacterId?: string;
}

function newRequestId(action: string): string {
  const cryptoApi = globalThis.crypto;
  const suffix = cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `territorial-governance-ui:${action}:${suffix}`;
}

function getWorldFactionOptions(country: Country): Faction[] {
  return [
    ...(country.factions || []),
    ...(country.cities || []).flatMap(city => city.factions || []),
  ].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans') || a.id.localeCompare(b.id));
}

/** Country-root Government Controller UI for charter, issuer authority and city registrar delegation. */
const TerritorialGovernancePanel: React.FC<TerritorialGovernancePanelProps> = ({
  countryId,
  governmentFactionId,
  actorCharacterId,
}) => {
  const countries = useWorldStore(state => state.countries);
  const country = useMemo(() => (countries || []).filter(row => row.id === countryId), [countries, countryId]);
  const current = country.length === 1 ? country[0] : undefined;
  const charter = current?.territorialGovernance;
  const currentAuthority = current?.territorialAuthority;
  const forceOptions = useMemo(() => current ? getWorldFactionOptions(current) : [], [current]);
  const [citizenshipEnabled, setCitizenshipEnabled] = useState(false);
  const [residencyEnabled, setResidencyEnabled] = useState(false);
  const [militaryEnabled, setMilitaryEnabled] = useState(false);
  const [militaryFactionIds, setMilitaryFactionIds] = useState<string[]>([]);
  const [registrarByCity, setRegistrarByCity] = useState<Record<string, string>>({});
  const [countryPopulationCount, setCountryPopulationCount] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setCitizenshipEnabled(!!currentAuthority?.citizenshipIssuerFactionId);
    setResidencyEnabled(!!currentAuthority?.residencyIssuerFactionId);
    setMilitaryEnabled(!!currentAuthority?.militaryRecruitmentAuthorityFactionId);
    setMilitaryFactionIds([...(currentAuthority?.militaryFactionIds || [])]);
    setRegistrarByCity(Object.fromEntries((current?.cities || []).map(city => [
      city.id, city.territorialAuthority?.residencyIssuerFactionId || '',
    ])));
  }, [countryId, currentAuthority, current?.cities]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    if (busy) return;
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

  if (country.length !== 1 || !current) {
    return <section className="rounded border border-red-900/60 bg-red-950/20 p-3 text-xs text-red-300">
      找不到唯一根法域，已隐藏治理配置。
    </section>;
  }

  if (!(current.factions || []).some(row => row.id === governmentFactionId)
    || !(current.factions || []).some(row => row.id === governmentFactionId && row.organizationType === 'government')) {
    return <section className="rounded border border-amber-900/60 bg-amber-950/20 p-3 text-xs text-amber-300">
      只有直接登记在 Country 根层、且组织类型为“政府”的 Faction 才能显示国家领地治理入口。城市政府和普通组织不会自动获得国家签发权。
    </section>;
  }

  const ownsCharter = charter?.governingFactionId === governmentFactionId;
  const otherCharter = !!charter && !ownsCharter;
  const worldVersion = useGameStore.getState().worldVersion || 0;

  return <section className="space-y-3 rounded-lg border border-emerald-900/70 bg-gray-950/50 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h4 className="text-sm font-semibold text-emerald-200">国家领地治理章程与城市行政委托</h4>
        <p className="text-[10px] text-gray-500">章程主政府、A 层签发权和城市登记机关必须明确配置；不从地理位置、组织名称、所有者或旧领袖姓名推断主权。</p>
      </div>
      <span className="rounded bg-gray-800 px-2 py-1 text-[10px] text-gray-300">{charter ? '已有治理章程' : '尚未建立章程'}</span>
    </div>

    {!actorCharacterId && <p className="text-xs text-amber-300">当前没有可用的主角 CharacterId，无法执行治理命令。</p>}
    {otherCharter && <p className="rounded border border-amber-900/60 bg-amber-950/20 p-2 text-xs text-amber-300">
      当前法域已有另一根政府组织持有治理章程。此组织只读；不会自动接管或转移现有国家签发权。
    </p>}

    {!charter && <div className="space-y-2 rounded border border-gray-800 p-2">
      <p className="text-xs text-gray-300">建立一次性的 Country 根治理章程。执行人必须是本政府 Faction 当前唯一稳定 Controller。</p>
      <button type="button" disabled={busy || !actorCharacterId}
        onClick={() => void run(() => establishCountryTerritorialGovernanceCharter({
          countryId, governingFactionId: governmentFactionId, actorCharacterId: actorCharacterId!, requestId: newRequestId('charter'),
          expectedWorldVersion: worldVersion,
        }), '已建立国家领地治理章程；A 层签发权限仍需单独配置。')}
        className="rounded bg-emerald-700 px-3 py-2 text-xs text-white disabled:opacity-40">
        建立国家治理章程
      </button>
    </div>}

    {ownsCharter && <>
      <div className="space-y-2 rounded border border-gray-800 p-2">
        <div className="text-xs font-semibold text-gray-200">Country 根法域 A 层签发权限</div>
        <label className="flex items-center gap-2 text-xs text-gray-300">
          <input type="checkbox" disabled={busy} checked={citizenshipEnabled}
            onChange={event => setCitizenshipEnabled(event.target.checked)} />
          公民身份 / 国籍登记机关
        </label>
        <label className="flex items-center gap-2 text-xs text-gray-300">
          <input type="checkbox" disabled={busy} checked={residencyEnabled}
            onChange={event => setResidencyEnabled(event.target.checked)} />
          根法域居民登记机关
        </label>
        <label className="flex items-center gap-2 text-xs text-gray-300">
          <input type="checkbox" disabled={busy} checked={militaryEnabled}
            onChange={event => {
              setMilitaryEnabled(event.target.checked);
              if (!event.target.checked) setMilitaryFactionIds([]);
            }} />
          军事征募登记机关
        </label>
        {militaryEnabled && <div className="space-y-1 rounded bg-gray-900/60 p-2">
          <p className="text-[10px] text-gray-400">明确选择可建立军籍的真实武装 FactionId（至少选择一个）。</p>
          {forceOptions.map(option => <label key={option.id} className="flex items-center gap-2 text-xs text-gray-300">
            <input type="checkbox" disabled={busy} checked={militaryFactionIds.includes(option.id)}
              onChange={event => setMilitaryFactionIds(rows => event.target.checked
                ? [...new Set([...rows, option.id])]
                : rows.filter(id => id !== option.id))} />
            <span>{option.name}</span><span className="text-[10px] text-gray-600">{option.id}</span>
          </label>)}
        </div>}
        <p className="text-[10px] text-amber-400">关闭仍有活动身份的签发权限或移除其军队白名单会被拒绝；须先通过对应法域终止具体身份记录。</p>
        <button type="button" disabled={busy || !actorCharacterId || (militaryEnabled && militaryFactionIds.length === 0)}
          onClick={() => void run(() => configureCountryTerritorialAuthority({
            countryId,
            actorCharacterId: actorCharacterId!,
            requestId: newRequestId('country-authority'),
            expectedWorldVersion: worldVersion,
            selection: {
              citizenshipIssuerEnabled: citizenshipEnabled,
              residencyIssuerEnabled: residencyEnabled,
              militaryRecruitmentEnabled: militaryEnabled,
              militaryFactionIds: militaryEnabled ? militaryFactionIds : [],
            },
          }), '已保存 Country 根法域签发权限，并完成世界图谱回读。')}
          className="rounded bg-indigo-700 px-3 py-2 text-xs text-white disabled:opacity-40">
          保存国家签发权限
        </button>
      </div>

      <div className="space-y-2 rounded border border-gray-800 p-2">
        <div className="text-xs font-semibold text-gray-200">根法域 TerritoryPopulation 人口普查</div>
        <p className="text-[10px] text-gray-500">Country 类型没有旧版 population 标量；首次建立必须由根政府 Controller 明确录入普查总人数。初始化只建立“全部属性未评估”的人口快照，不会生成 NPC 或从成员/军队 Cohort 推算人口。</p>
        {current.territoryPopulation
          ? <div className="rounded bg-gray-900/60 p-2 text-xs text-gray-300">
              <div>根法域总人口：{current.territoryPopulation.totalPopulationCount.toLocaleString('zh-CN')}</div>
              <div className="mt-1 text-[10px] text-gray-500">
                男性 {current.territoryPopulation.genderDistribution.男性.toLocaleString('zh-CN')} ·
                女性 {current.territoryPopulation.genderDistribution.女性.toLocaleString('zh-CN')} ·
                未知 {current.territoryPopulation.genderDistribution.未知.toLocaleString('zh-CN')}
              </div>
              <div className="mt-1 text-[10px] text-gray-500">
                未评估年龄 {current.territoryPopulation.unassessedAgeCount.toLocaleString('zh-CN')} ·
                未评估魅力 {current.territoryPopulation.unassessedCharmCount.toLocaleString('zh-CN')} ·
                未评估技能画像 {current.territoryPopulation.unassessedSkillProfileCount.toLocaleString('zh-CN')}
              </div>
            </div>
          : <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 text-[10px] text-gray-400">
                根法域普查总人数
                <input type="number" min="0" max="1000000000000" step="1"
                  value={countryPopulationCount} disabled={busy}
                  onChange={event => setCountryPopulationCount(event.target.value)}
                  className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs text-gray-200" />
              </label>
              <button type="button"
                disabled={busy || !actorCharacterId || !/^\\d+$/.test(countryPopulationCount)
                  || !Number.isSafeInteger(Number(countryPopulationCount)) || Number(countryPopulationCount) > 1_000_000_000_000}
                onClick={() => void run(() => initializeTerritoryPopulation({
                  territoryId: countryId,
                  territoryKind: 'country',
                  actorCharacterId: actorCharacterId!,
                  requestId: newRequestId('country-population-init'),
                  totalPopulationCount: Number(countryPopulationCount),
                  expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                }), '已建立 Country 根法域 TerritoryPopulation，并完成全图校验与回读。')}
                className="rounded bg-indigo-700 px-3 py-2 text-xs text-white disabled:opacity-40">
                建立人口普查基线
              </button>
            </div>}
      </div>

      <div className="space-y-2 rounded border border-gray-800 p-2">
        <div className="text-xs font-semibold text-gray-200">City 本地居民登记机关委托</div>
        {(current.cities || []).length === 0
          ? <p className="text-[10px] text-gray-600">当前根法域没有城市。</p>
          : (current.cities || []).map(city => {
            const policy = city.territorialAuthority;
            const hasDelegation = policy?.delegatedByFactionId === governmentFactionId
              && !!policy?.sourceEventId && typeof policy.delegatedAtWorldHours === 'number';
            const cityGovernments = (city.factions || []).filter(row => row.organizationType === 'government');
            return <div key={city.id} className="space-y-2 rounded bg-gray-900/60 p-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-gray-200">{city.name}</span>
                <span className="text-[10px] text-gray-500">{hasDelegation ? '本政府正式委托' : policy?.residencyIssuerFactionId ? '旧版/未核验委托' : '未配置本地登记机关'}</span>
              </div>
              <div className="text-[10px] text-gray-500">
                当前登记机关：{policy?.residencyIssuerFactionId || '无'}
                {policy?.delegatedByFactionId ? ` · 委托方 ${policy.delegatedByFactionId}` : ''}
              </div>
              <div className="rounded border border-gray-800/70 bg-gray-950/40 p-2">
                <div className="text-[10px] text-gray-300">
                  City 人口：{city.territoryPopulation
                    ? city.territoryPopulation.totalPopulationCount.toLocaleString('zh-CN')
                    : typeof city.population === 'number' ? city.population.toLocaleString('zh-CN') : '未提供'}
                  {city.territoryPopulation ? ' · 已建立人口画像' : ' · 仅有旧版人口标量'}
                </div>
                {city.territoryPopulation
                  ? <div className="mt-1 text-[10px] text-gray-500">
                      未评估年龄 {city.territoryPopulation.unassessedAgeCount.toLocaleString('zh-CN')} ·
                      未评估魅力 {city.territoryPopulation.unassessedCharmCount.toLocaleString('zh-CN')}
                    </div>
                  : <button type="button" disabled={busy || !actorCharacterId || !Number.isSafeInteger(city.population)}
                      onClick={() => void run(() => initializeTerritoryPopulation({
                        territoryId: city.id,
                        territoryKind: 'city',
                        actorCharacterId: actorCharacterId!,
                        requestId: newRequestId(`city-population-init:${city.id}`),
                        expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                      }), `已为「${city.name}」建立人口普查画像，并与原 City.population 完成回读。`)}
                      className="mt-1 rounded bg-indigo-900/80 px-2 py-1 text-[10px] text-indigo-200 disabled:opacity-40">
                      从现有 City.population 建立人口画像
                    </button>}
              </div>
              <div className="flex flex-wrap gap-2">
                <select className="min-w-0 flex-1 rounded border border-gray-700 bg-gray-950 p-2 text-xs text-gray-200"
                  value={registrarByCity[city.id] || ''} disabled={busy}
                  onChange={event => setRegistrarByCity(rows => ({ ...rows, [city.id]: event.target.value }))}>
                  <option value="">选择城市登记机关</option>
                  {cityGovernments.map(row => <option key={row.id} value={row.id}>{row.name} · {row.id}</option>)}
                </select>
                <button type="button" disabled={busy || !actorCharacterId || !registrarByCity[city.id]}
                  onClick={() => void run(() => delegateCityTerritorialResidencyRegistrar({
                    countryId, cityId: city.id, registrarFactionId: registrarByCity[city.id],
                    actorCharacterId: actorCharacterId!, requestId: newRequestId(`city-delegate:${city.id}`),
                    expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                  }), `已为「${city.name}」保存城市登记委托。`)}
                  className="rounded bg-indigo-700 px-2 py-1 text-[10px] text-white disabled:opacity-40">
                  {hasDelegation ? '更新委托' : '建立委托'}
                </button>
                {hasDelegation && <button type="button" disabled={busy || !actorCharacterId}
                  onClick={() => void run(() => revokeCityTerritorialResidencyRegistrar({
                    countryId, cityId: city.id, actorCharacterId: actorCharacterId!,
                    requestId: newRequestId(`city-revoke:${city.id}`),
                    expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                  }), `已撤销「${city.name}」登记委托。`)}
                  className="rounded bg-red-950/60 px-2 py-1 text-[10px] text-red-300 disabled:opacity-40">
                  撤销委托
                </button>}
              </div>
              {policy && !hasDelegation && <p className="text-[10px] text-amber-400">旧版城市登记政策保持可读；只有执行“建立/更新委托”后才补入本次委托来源，不会自动改写旧身份。</p>}
            </div>;
          })}
      </div>
    </>}

    {message && <p role="status" className="text-xs text-emerald-300">{message}</p>}
    {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
  </section>;
};

export default TerritorialGovernancePanel;
