import React, { useMemo } from 'react';
import type { Character, Country } from '../types';
import { getFactionOrganizationOverviewV1, type FactionOrganizationOverviewHoldingV1, type FactionOrganizationOverviewV1 } from '../domain/factionOrganizationStructureRules';

const NODE_LABELS: Record<string, string> = {
  independent: '独立组织',
  headquarters: '总势力 / 总部',
  branch: '下属公司 / 机构 / 势力',
  subsidiary: '下属公司 / 机构 / 势力',
  division: '内部部门 / 事业部',
};
const CONTROL_LABELS: Record<string, string> = {
  none: '无显式控制',
  operational: '运营控制',
  governance: '治理控制',
  full: '全面控制',
  shared: '共同控制',
};

function renderHolding(row: FactionOrganizationOverviewHoldingV1): string {
  const kind = row.holderKind === 'character' ? '角色股东' : '组织股东';
  return `${row.holderName}（${kind}）：${(row.shareBasisPoints / 100).toFixed(2)}%（${row.shareBasisPoints} bp）`;
}

const FactionOrganizationOverviewPanel: React.FC<{
  factionId: string;
  worldCountries: readonly Country[];
  worldCharacters: readonly Pick<Character, 'characterId' | 'name'>[];
}> = ({ factionId, worldCountries, worldCharacters }) => {
  const overview: FactionOrganizationOverviewV1 = useMemo(() => getFactionOrganizationOverviewV1({
    factionId,
    worldCountries,
    worldCharacters,
  }), [factionId, worldCountries, worldCharacters]);

  return (
    <section aria-label="组织上下级关系" className="rounded-lg border border-emerald-900/70 bg-gray-950/60 p-3 space-y-3">
      <div>
        <h4 className="text-sm font-semibold text-emerald-200">组织上下级关系</h4>
        <p className="text-[11px] text-gray-500">本面板只读展示稳定 FactionId 关系。地图登记地域、组织层级、显式控制权与股权分别读取，不互相推断。</p>
      </div>
      {overview.status === 'INVALID' && (
        <div role="alert" className="rounded border border-amber-800 bg-amber-950/30 p-2 text-xs text-amber-200">
          组织结构暂不可读取；已拒绝展示不完整关系，也不会自动修复或猜测。{overview.errors.join('；')}
        </div>
      )}
      {overview.status === 'NOT_FOUND' && (
        <p role="alert" className="text-xs text-amber-300">当前 FactionId 不存在，组织关系不可读取。</p>
      )}
      {overview.status === 'UNCONFIGURED' && (
        <p className="text-xs text-gray-400">该组织尚未显式配置新组织层级。旧版协会总部字段和地图地域归属不会自动转换为总势力/下属分支关系。</p>
      )}
      {overview.status === 'READY' && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="rounded bg-gray-900 p-2 space-y-1">
              <div className="text-[11px] text-gray-500">组织节点类型</div>
              <div className="text-sm text-white">{NODE_LABELS[overview.nodeKind || ''] || overview.nodeKind}</div>
              <div className="text-[11px] text-gray-500">上位势力/总势力</div>
              {overview.parent ? (
                <div className="text-xs text-gray-200">
                  {overview.parent.factionName} · {NODE_LABELS[overview.parent.nodeKind] || overview.parent.nodeKind}
                  <div className={overview.parent.isExplicitController ? 'text-emerald-300' : 'text-amber-300'}>
                    {overview.parent.isExplicitController ? '上位势力/总势力同时是显式控制者' : '仅层级隶属，不代表指挥/治理控制'}
                  </div>
                </div>
              ) : <div className="text-xs text-gray-400">无上位势力/总势力（根组织）</div>}
            </div>
            <div className="rounded bg-gray-900 p-2 space-y-1">
              <div className="text-[11px] text-gray-500">本组织显式控制权</div>
              <div className="text-sm text-white">{CONTROL_LABELS[overview.controlMode || 'none'] || overview.controlMode}</div>
              <div className="text-xs text-gray-300">
                {overview.controllers.length
                  ? overview.controllers.map(row => row.factionName).join('、')
                  : '无显式控制者'}
              </div>
            </div>
          </div>
          <div className="rounded bg-gray-900 p-2 space-y-1">
            <div className="text-[11px] text-gray-500">本组织股权 / 所有权持有人</div>
            {overview.equityHoldings.length
              ? overview.equityHoldings.map(row => <div key={row.holderKind + ':' + row.holderId} className="text-xs text-gray-200">{renderHolding(row)}</div>)
              : <div className="text-xs text-gray-500">没有登记股权持有人。</div>}
          </div>
          <div className="rounded bg-gray-900 p-2 space-y-2">
            <div className="text-[11px] text-gray-500">下属公司/机构/势力（{overview.children.length}）</div>
            {overview.children.length === 0
              ? <div className="text-xs text-gray-500">没有直接登记的下属公司/机构/势力或内部部门。</div>
              : overview.children.map(child => (
                <div key={child.factionId} className="border-t border-gray-800 pt-2 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-100">
                    <span>{child.factionName}</span>
                    <span className="text-gray-500">{NODE_LABELS[child.nodeKind] || child.nodeKind}</span>
                    <span className={child.isControlledByCurrentFaction ? 'text-emerald-300' : 'text-amber-300'}>
                      {child.isControlledByCurrentFaction
                        ? `本组织显式控制（${CONTROL_LABELS[child.controlMode] || child.controlMode}）`
                        : '仅层级隶属，未显式授予本组织控制权'}
                    </span>
                  </div>
                  <div className="text-[10px] text-gray-500">
                    显式控制者：{child.controllers.length ? child.controllers.map(row => row.factionName).join('、') : '无'}
                  </div>
                  <div className="text-[10px] text-gray-500">
                    股权：{child.equityHoldings.length ? child.equityHoldings.map(row => renderHolding(row)).join('；') : '未登记'}
                  </div>
                </div>
              ))}
          </div>
          <p className="text-[10px] text-gray-500">父子层级不自动授予管理权限；多数持股不自动产生控制权。所有关系只按已保存的 FactionId / CharacterId 事实展示。</p>
        </>
      )}
    </section>
  );
};

export default FactionOrganizationOverviewPanel;
