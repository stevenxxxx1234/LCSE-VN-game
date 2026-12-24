import React, { useEffect, useMemo, useState } from 'react';
import type { Character } from '../types';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { deriveCharacterFactionAffiliations } from '../domain/factionIdentityRules';
import { allWorldFactions } from '../domain/worldTerritory';
import { leaveFactionMembership, registerOwnedFactionInWorld } from '../services/factionIdentityService';

const ROOT_REGION_OPTION = '__country_root__';

const OrganizationAffiliationPanel: React.FC<{ character: Character }> = ({ character }) => {
  const countries = useWorldStore(state => state.countries);
  const rosterVersion = useCharacterStore(state => state.version);
  const [busyFactionId, setBusyFactionId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [leaveTarget, setLeaveTarget] = useState<{ id: string; name: string } | null>(null);
  const [registrationCountryId, setRegistrationCountryId] = useState('');
  const [registrationCityId, setRegistrationCityId] = useState('');
  const characters = useMemo(() => useCharacterStore.getState().getAllCharacters(), [rosterVersion]);
  const affiliations = deriveCharacterFactionAffiliations(countries || [], character, characters);
  useEffect(() => {
    const rows = countries || [];
    if (!rows.some(country => country.id === registrationCountryId)) {
      const preferred = rows.filter(country => country.name.trim() === String(character.location?.countryName || '').trim());
      // A default is safe only when the character's location uniquely resolves,
      // or the world contains exactly one root. Never silently choose row zero.
      setRegistrationCountryId(preferred.length === 1 ? preferred[0].id : (rows.length === 1 ? rows[0].id : ''));
      setRegistrationCityId('');
    }
  }, [countries, character.location?.countryName, registrationCountryId]);
  const registrationCountry = (countries || []).find(country => country.id === registrationCountryId);
  const registrationRegions = useMemo(() => {
    const regions = registrationCountry?.cities || [];
    const byId = new Map(regions.map(region => [region.id, region]));
    const pathFor = (region: typeof regions[number]) => {
      const parts = [region.name];
      const visited = new Set([region.id]);
      let parentId = region.parentRegionId || '';
      while (parentId && parentId !== registrationCountry?.id && !visited.has(parentId)) {
        visited.add(parentId);
        const parent = byId.get(parentId);
        if (!parent) break;
        parts.unshift(parent.name);
        parentId = parent.parentRegionId || '';
      }
      return { id: region.id, label: `${'　'.repeat(Math.max(0, Number(region.depth || 1) - 1))}${parts.join(' / ')}` };
    };
    return regions.map(pathFor);
  }, [registrationCountry?.cities, registrationCountry?.id]);
  useEffect(() => {
    if (!registrationCountry) {
      if (registrationCityId) setRegistrationCityId('');
      return;
    }
    if (registrationCityId === ROOT_REGION_OPTION || registrationRegions.some(region => region.id === registrationCityId)) return;
    const cityName = String(character.location?.cityName || '').trim();
    if (!cityName) {
      // No unique city evidence does not imply the root. Ask the user to
      // explicitly choose root or a descendant rather than guessing.
      setRegistrationCityId('');
      return;
    }
    const preferred = registrationCountry.cities.filter(city => city.name.trim() === cityName);
    // Only unique exact location evidence may preselect a descendant.
    setRegistrationCityId(preferred.length === 1 ? preferred[0].id : '');
  }, [registrationCountry, registrationRegions, character.location?.cityName, registrationCityId]);
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between border-b border-gray-700 pb-1">
        <h3 className="text-lg font-semibold text-indigo-300">所属势力与组织身份</h3>
        <span className="text-xs text-gray-500">按组织 ID 关联</span>
      </div>
      {affiliations.length ? <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
        {affiliations.map(row => <div key={row.factionId} className="p-3 rounded-lg border border-gray-700 bg-gray-900/60 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-white">{row.factionName}</span>
            {row.status === 'active'
              ? <span className="text-xs text-cyan-300">{row.tier}阶 · {row.organizationType || '组织'}</span>
              : <span className="text-xs text-amber-300">待挂接世界势力</span>}
          </div>
          {(row.countryName || row.cityName) && <p className="text-xs text-gray-500">{[row.countryName, row.cityName].filter(Boolean).join(' / ')}</p>}
          <div className="flex flex-wrap gap-1">
            {row.roleTitles.map((title, index) => <span key={`${title}-${index}`} className="text-xs px-2 py-1 rounded bg-indigo-900/70 text-indigo-200">{title}</span>)}
            {row.professionTitles.map((title, index) => <span key={`${title}-${index}`} className="text-xs px-2 py-1 rounded bg-emerald-900/60 text-emerald-200">{title}</span>)}
          </div>
          {row.status === 'asset-unlinked' && <div className="space-y-2">
            <p className="text-xs text-amber-300">该组织目前只存在于角色旧版资产记录，尚未进入世界势力名录；不会按同名自动合并。请选择真实总部所在根地域或下级地域，再按原始 FactionId 登记。</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="text-xs text-gray-400">登记国家/地域<select className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-2 text-white" value={registrationCountryId} onChange={event => { setRegistrationCountryId(event.target.value); setRegistrationCityId(''); }}>
                {(countries || []).map(country => <option key={country.id} value={country.id}>{country.name}</option>)}
              </select></label>
              <label className="text-xs text-gray-400">登记地域（可选根节点或任意下级）<select className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-2 text-white" value={registrationCityId} onChange={event => setRegistrationCityId(event.target.value)}>
                <option value="">请选择准确登记地域</option>
                <option value={ROOT_REGION_OPTION}>根地域本级：{registrationCountry?.name || '未选择'}</option>
                {registrationRegions.map(region => <option key={region.id} value={region.id}>{region.label}</option>)}
              </select></label>
            </div>
            <button type="button" disabled={busyFactionId !== null || !character.characterId || !registrationCountryId || !registrationCityId} onClick={async () => {
              setBusyFactionId(row.factionId); setActionMessage('正在校验组织 ID 和登记地点…');
              try { await registerOwnedFactionInWorld({ characterId: character.characterId || '', ownedFactionId: row.factionId, countryId: registrationCountryId, cityId: registrationCityId === ROOT_REGION_OPTION ? undefined : registrationCityId }); setActionMessage(`已将「${row.factionName}」登记到世界势力名录。`); }
              catch (error) { setActionMessage(error instanceof Error ? error.message : String(error)); }
              finally { setBusyFactionId(null); }
            }} className="rounded bg-amber-700 px-2 py-1 text-xs text-white disabled:opacity-40">{busyFactionId === row.factionId ? '登记中…' : '登记到世界势力名录'}</button>
          </div>}
          {row.status === 'active' && character.characterId && (() => {
            const faction = allWorldFactions(countries || []).find(item => item.id === row.factionId);
            const sameNameCount = characters.filter(item => item.name.trim() === character.name.trim()).length;
            // Match the authoritative leave service's membership evidence rather
            // than comparing a display label: member roles may have custom titles.
            const isMember = !!faction && (!!character.characterId && (
              (faction.memberCharacterIds || []).includes(character.characterId)
              || (faction.roleAssignments || []).some(item => item.characterId === character.characterId && item.roleKind === 'member')
              || (faction.membershipPolicy === undefined
                && (faction.enrollments || []).some(item => item.characterId === character.characterId))
              || (faction.membershipPolicy !== undefined
                && row.roleTitles.some(title => title.includes('正式成员')))
            ) || (sameNameCount === 1 && (faction.members || []).includes(character.name)));
            const hasProtectedControlRole = !!faction && (
              faction.ownerCharacterId === character.characterId
              || faction.controllerCharacterId === character.characterId
              || (faction.roleAssignments || []).some(item =>
                item.characterId === character.characterId && ['owner', 'controller', 'leader'].includes(item.roleKind))
            );
            const exitBlockedReason = hasProtectedControlRole
              ? '所有者、掌控人或领袖控制权需先变更；普通管理/运营职位可在退出成员身份后继续保留。'
              : '';
            // Keep the voluntary-exit affordance visible for every formal member.
            // The authoritative service remains the final guard and is unchanged.
            return isMember
              ? <div className="flex flex-col items-end gap-1"><button type="button" disabled={busyFactionId !== null || !!exitBlockedReason} title={exitBlockedReason || '退出势力'} onClick={() => setLeaveTarget({ id: row.factionId, name: row.factionName })} className="rounded bg-red-900/80 px-3 py-1.5 text-xs text-red-100 disabled:opacity-40">退出势力</button>{exitBlockedReason && <span className="text-[10px] text-amber-300">{exitBlockedReason}</span>}</div>
              : null;
          })()}
          <p className="text-[10px] text-gray-600">FactionId：{row.factionId}</p>
        </div>)}
      </div> : <p className="p-3 rounded-lg bg-gray-900/50 text-sm text-gray-500">当前没有登记的所属势力、公司职位或组织身份。</p>}
      {actionMessage && <p role="status" className="text-xs text-cyan-200">{actionMessage}</p>}
      <p className="text-[11px] text-gray-600">成员与雇佣合同分别显示，可同时具备两种身份。退出成员身份不会终止雇佣合同；职业合同以 employerFactionId 为准，不再依赖公司名称猜测。掌控人代表所有者兼最高管理者；旧领袖记录会迁移为掌控人。</p>
      {leaveTarget && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label="退出势力确认"><div className="w-full max-w-md space-y-3 rounded-lg border border-red-800 bg-gray-900 p-5 shadow-2xl"><h4 className="text-lg font-semibold text-red-200">确认退出势力</h4><p className="text-sm text-gray-300">确定让「{character.name}」退出「{leaveTarget.name}」的正式成员身份吗？退出会移除成员登记与学员 Enrollment，保留人物、历史记录和关系；独立雇佣合同不会自动解除，退出后仍可继续在该组织任职。所有者、掌控人或领袖控制权需先变更；经理、主管等普通任命和雇佣合同不会因退出成员身份而自动解除。</p><div className="flex justify-end gap-2"><button type="button" disabled={busyFactionId !== null} onClick={() => setLeaveTarget(null)} className="rounded bg-gray-700 px-3 py-2 text-sm">取消</button><button type="button" disabled={busyFactionId !== null || !character.characterId} onClick={async () => { const target = leaveTarget; if (!target || !character.characterId) return; setBusyFactionId(target.id); setActionMessage('正在提交退出势力事务…'); try { await leaveFactionMembership({ factionId: target.id, characterId: character.characterId }); setActionMessage(`已退出「${target.name}」。`); setLeaveTarget(null); } catch (error) { setActionMessage(error instanceof Error ? error.message : String(error)); } finally { setBusyFactionId(null); } }} className="rounded bg-red-700 px-3 py-2 text-sm text-white disabled:opacity-40">确认退出</button></div></div></div>}
    </section>
  );
};

export default OrganizationAffiliationPanel;
