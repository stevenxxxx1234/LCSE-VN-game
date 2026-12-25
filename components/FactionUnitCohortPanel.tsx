import React, { useMemo, useState } from 'react';
import type { Faction } from '../types';
import { useWorldStore } from '../stores/useWorldStore';
import {
  selectUnitCohortIndividuals,
  type CohortAptitude,
  type CohortCombatAttribute,
  type UnitCategory,
  type UnitCombatRole,
  type UnitCohortIndividualSelectionFilterV1,
} from '../domain/factionCohortRules';
import { allWorldFactions } from '../domain/worldTerritory';
import '../domain/v441ModelExtensions';

interface Props {
  faction: Faction;
}

const APTITUDES: Array<[CohortAptitude, string]> = [
  ['cultivation', '修为资质'], ['spirit', '精神资质'], ['enlightenment', '悟性资质'],
  ['strength', '力量资质'], ['agility', '敏捷资质'], ['constitution', '体质资质'],
  ['charm', '魅力资质'], ['goldAffinity', '金系亲和'], ['woodAffinity', '木系亲和'],
  ['waterAffinity', '水系亲和'], ['fireAffinity', '火系亲和'], ['earthAffinity', '土系亲和'],
  ['windAffinity', '风系亲和'], ['thunderAffinity', '雷系亲和'],
];
const COMBAT_ATTRIBUTES: Array<[CohortCombatAttribute, string]> = [
  ['enlightenment', '悟性'], ['strength', '力量'], ['agility', '敏捷'], ['constitution', '体质'],
  ['goldControl', '金系掌控'], ['woodControl', '木系掌控'], ['waterControl', '水系掌控'],
  ['fireControl', '火系掌控'], ['earthControl', '土系掌控'], ['windControl', '风系掌控'],
  ['thunderControl', '雷系掌控'],
];
const UNIT_CATEGORIES: Array<[UnitCategory, string]> = [
  ['melee', '近战'], ['ranged', '远程'], ['defense', '防御'], ['support', '支援'],
  ['medical', '医疗'], ['reconnaissance', '侦察'], ['special', '特殊职能'],
];
const COMBAT_ROLES: Array<[UnitCombatRole, string]> = [
  ['frontline', '前线'], ['ranged', '远程'], ['defense', '防御'], ['support', '支援'],
  ['medical', '医疗'], ['reconnaissance', '侦察'], ['special', '特殊职能'],
];
const parseOptionalNumber = (value: string): number | undefined => {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};
const SUPPLY_LABEL: Record<'supplied' | 'undersupplied' | 'critical', string> = {
  supplied: '补给充足',
  undersupplied: '补给不足',
  critical: '补给危急',
};
const GENDER_LABEL: Record<'男性' | '女性' | '未知', string> = {
  男性: '男性', 女性: '女性', 未知: '未评估',
};

const FactionUnitCohortPanel: React.FC<Props> = ({ faction }) => {
  const countries = useWorldStore(state => state.countries);
  const cohorts = faction.unitCohorts || [];
  const templates = faction.unitTemplates || [];
  const [cohortId, setCohortId] = useState(cohorts[0]?.cohortId || '');
  const [gender, setGender] = useState<'all' | '男性' | '女性' | '未知'>('all');
  const [ageMin, setAgeMin] = useState('');
  const [ageMax, setAgeMax] = useState('');
  const [charmMin, setCharmMin] = useState('');
  const [charmMax, setCharmMax] = useState('');
  const [cultivationMin, setCultivationMin] = useState('');
  const [cultivationMax, setCultivationMax] = useState('');
  const [spiritMin, setSpiritMin] = useState('');
  const [spiritMax, setSpiritMax] = useState('');
  const [rankMin, setRankMin] = useState('');
  const [rankMax, setRankMax] = useState('');
  const [aptitudeKey, setAptitudeKey] = useState<CohortAptitude | ''>('');
  const [aptitudeMin, setAptitudeMin] = useState('');
  const [combatKey, setCombatKey] = useState<CohortCombatAttribute | ''>('');
  const [combatTier, setCombatTier] = useState('');
  const [combatSubTier, setCombatSubTier] = useState('0');
  const [category, setCategory] = useState<UnitCategory | ''>('');
  const [combatRole, setCombatRole] = useState<UnitCombatRole | ''>('');
  const [equipmentSetId, setEquipmentSetId] = useState('');
  const [supplyStatus, setSupplyStatus] = useState<'' | 'supplied' | 'undersupplied' | 'critical'>('');

  const factionIds = useMemo(
    () => new Set(allWorldFactions(countries || []).map(row => row.id)),
    [countries],
  );
  const selectedCohort = cohorts.find(row => row.cohortId === cohortId) || cohorts[0];
  const selectedTemplate = selectedCohort
    ? templates.find(row => row.templateId === selectedCohort.unitTemplateId
      && row.factionId === faction.id && row.active)
    : undefined;

  const filter = useMemo<UnitCohortIndividualSelectionFilterV1>(() => {
    const result: UnitCohortIndividualSelectionFilterV1 = {};
    if (gender !== 'all') result.gender = [gender];
    const minAge = parseOptionalNumber(ageMin);
    const maxAge = parseOptionalNumber(ageMax);
    const minCharm = parseOptionalNumber(charmMin);
    const maxCharm = parseOptionalNumber(charmMax);
    const minCultivation = parseOptionalNumber(cultivationMin);
    const maxCultivation = parseOptionalNumber(cultivationMax);
    const minSpirit = parseOptionalNumber(spiritMin);
    const maxSpirit = parseOptionalNumber(spiritMax);
    const minRank = parseOptionalNumber(rankMin);
    const maxRank = parseOptionalNumber(rankMax);
    if (minAge !== undefined) result.minimumAgeInDays = minAge;
    if (maxAge !== undefined) result.maximumAgeInDays = maxAge;
    if (minCharm !== undefined) result.minimumCharmValue = minCharm;
    if (maxCharm !== undefined) result.maximumCharmValue = maxCharm;
    if (minCultivation !== undefined) result.minimumCultivationTier = minCultivation;
    if (maxCultivation !== undefined) result.maximumCultivationTier = maxCultivation;
    if (minSpirit !== undefined) result.minimumSpiritTier = minSpirit;
    if (maxSpirit !== undefined) result.maximumSpiritTier = maxSpirit;
    if (minRank !== undefined) result.minimumMilitaryRank = minRank;
    if (maxRank !== undefined) result.maximumMilitaryRank = maxRank;
    const minAptitude = parseOptionalNumber(aptitudeMin);
    if (aptitudeKey && minAptitude !== undefined) result.minimumAptitudes = { [aptitudeKey]: minAptitude };
    const minCombatTier = parseOptionalNumber(combatTier);
    const minCombatSubTier = parseOptionalNumber(combatSubTier);
    if (combatKey && minCombatTier !== undefined) {
      result.minimumCombatStats = {
        [combatKey]: { tier: minCombatTier, subTier: minCombatSubTier ?? 0 },
      };
    }
    if (category) result.unitCategories = [category];
    if (combatRole) result.combatRoles = [combatRole];
    if (selectedCohort) result.unitTemplateIds = [selectedCohort.unitTemplateId];
    if (equipmentSetId) result.equipmentSetIds = [equipmentSetId];
    if (supplyStatus) result.supplyStatuses = [supplyStatus];
    return result;
  }, [
    gender, ageMin, ageMax, charmMin, charmMax,
    cultivationMin, cultivationMax, spiritMin, spiritMax,
    rankMin, rankMax, aptitudeKey, aptitudeMin, combatKey,
    combatTier, combatSubTier, category, combatRole, equipmentSetId,
    supplyStatus, selectedCohort,
  ]);

  const query = useMemo(() => selectedCohort && selectedTemplate
    ? selectUnitCohortIndividuals(selectedCohort, filter, { factionIds, unitTemplate: selectedTemplate })
    : null, [selectedCohort, selectedTemplate, filter, factionIds]);
  const equipmentOptions = selectedCohort?.equipmentSetDistribution || [];
  const totalMilitary = cohorts.reduce((sum, row) => sum + row.count, 0);

  if (cohorts.length === 0) return (
    <div className="rounded-lg border border-gray-800 bg-gray-950/50 p-3 space-y-1">
      <h4 className="text-sm font-semibold text-amber-200">军事 UnitCohort 聚合与筛选</h4>
      <p className="text-xs text-gray-500">该势力尚未建立军事编制聚合。不会从普通成员、领地人口或姓名列表推算士兵。</p>
    </div>
  );

  return (
    <section className="rounded-lg border border-amber-900/70 bg-gray-950/50 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-amber-200">军事 UnitCohort 联合画像筛选</h4>
          <p className="text-[10px] text-gray-500">仅对同一人的已登记联合画像进行 AND 条件筛选。未画像人数单独显示；本面板为只读查询，不招募、个体化、调整装备或扣除补给。</p>
        </div>
        <span className="text-[10px] text-gray-500">聚合编制 {cohorts.length} 组 · 武装人员 {totalMilitary} 人</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <label className="text-[11px] text-gray-400">军事编制
          <select value={selectedCohort?.cohortId || ''} onChange={event => {
            setCohortId(event.target.value);
            setEquipmentSetId('');
          }} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white">
            {cohorts.map(row => <option key={row.cohortId} value={row.cohortId}>
              {row.unitTemplateId} · {row.count} 人
            </option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-400">性别
          <select value={gender} onChange={event => setGender(event.target.value as typeof gender)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white">
            <option value="all">不限</option><option value="男性">男性</option>
            <option value="女性">女性</option><option value="未知">未评估</option>
          </select>
        </label>
        <label className="text-[11px] text-gray-400">单位类别
          <select value={category} onChange={event => setCategory(event.target.value as UnitCategory | '')}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white">
            <option value="">不限</option>
            {UNIT_CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-400">战斗职责
          <select value={combatRole} onChange={event => setCombatRole(event.target.value as UnitCombatRole | '')}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white">
            <option value="">不限</option>
            {COMBAT_ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-400">最低年龄（天）
          <input type="number" min="0" step="1" value={ageMin} onChange={event => setAgeMin(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">最高年龄（天）
          <input type="number" min="0" step="1" value={ageMax} onChange={event => setAgeMax(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">最低魅力
          <input type="number" min="0" step="1" value={charmMin} onChange={event => setCharmMin(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">最高魅力
          <input type="number" min="0" step="1" value={charmMax} onChange={event => setCharmMax(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">最低修为等阶
          <input type="number" min="0" max="12" step="1" value={cultivationMin} onChange={event => setCultivationMin(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">最高修为等阶
          <input type="number" min="0" max="12" step="1" value={cultivationMax} onChange={event => setCultivationMax(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">最低精神等阶
          <input type="number" min="0" max="12" step="1" value={spiritMin} onChange={event => setSpiritMin(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">最高精神等阶
          <input type="number" min="0" max="12" step="1" value={spiritMax} onChange={event => setSpiritMax(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">最低军队位阶
          <input type="number" min="1" max="5" step="1" value={rankMin} onChange={event => setRankMin(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">最高军队位阶
          <input type="number" min="1" max="5" step="1" value={rankMax} onChange={event => setRankMax(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">资质筛选
          <select value={aptitudeKey} onChange={event => setAptitudeKey(event.target.value as CohortAptitude | '')}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white">
            <option value="">不限定资质</option>
            {APTITUDES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-400">最低资质阶
          <input type="number" min="1" max="5" step="1" value={aptitudeMin} onChange={event => setAptitudeMin(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">战斗属性筛选
          <select value={combatKey} onChange={event => setCombatKey(event.target.value as CohortCombatAttribute | '')}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white">
            <option value="">不限定战斗属性</option>
            {COMBAT_ATTRIBUTES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-400">最低属性主阶
          <input type="number" min="0" max="12" step="1" value={combatTier} onChange={event => setCombatTier(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">最低属性子阶
          <input type="number" min="0" max="4" step="1" value={combatSubTier} onChange={event => setCombatSubTier(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">装备套装
          <select value={equipmentSetId} onChange={event => setEquipmentSetId(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white">
            <option value="">不限</option>
            {equipmentOptions.map(row => <option key={row.equipmentSetId} value={row.equipmentSetId}>
              {row.equipmentSetId} · {row.count} 人
            </option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-400">补给状态
          <select value={supplyStatus} onChange={event => setSupplyStatus(event.target.value as typeof supplyStatus)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white">
            <option value="">不限</option><option value="supplied">补给充足</option>
            <option value="undersupplied">补给不足</option><option value="critical">补给危急</option>
          </select>
        </label>
      </div>

      {!selectedTemplate && <p className="rounded border border-amber-800 bg-amber-950/30 p-2 text-xs text-amber-300">该军事编制未关联到本势力有效的 UnitTemplate，筛选暂不执行。不会根据模板 ID 猜测单位类别或战斗职责。</p>}
      {query && (
        <div className="space-y-2" aria-live="polite">
          <div className="flex flex-wrap gap-3 rounded border border-gray-800 bg-gray-900/60 p-2 text-xs">
            <span>符合画像人数：<strong className="text-emerald-300">{query.matchedCount}</strong></span>
            <span>未画像人数：<strong className="text-amber-300">{query.unprofiledCount}</strong></span>
            <span>画像索引：{query.selectionIndexComplete ? '完整' : '不完整'}</span>
          </div>
          {!query.ok && <p className="text-xs text-red-300">{query.errors.join('；')}</p>}
          {query.ok && query.unprofiledCount > 0 && <p className="text-xs text-amber-300">未画像的 {query.unprofiledCount} 人不参与符合人数，也不使用独立边际分布推断其资格。</p>}
          {query.ok && query.matchedProfiles.length === 0 && <p className="text-xs text-gray-500">当前条件没有已知联合画像匹配项。</p>}
          {query.ok && <ul className="space-y-2">
            {query.matchedProfiles.map(profile => (
              <li key={profile.profileId} className="rounded border border-gray-800 bg-gray-900/50 p-2 text-xs space-y-1">
                <div className="flex flex-wrap justify-between gap-2">
                  <strong className="text-amber-100">{profile.profileId}</strong>
                  <span className="text-gray-400">画像人数 {profile.count}</span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-gray-300">
                  <span>{GENDER_LABEL[profile.gender]}</span>
                  <span>年龄：{profile.ageInDays === null ? '未评估' : `${profile.ageInDays} 天`}</span>
                  <span>魅力：{profile.charmValue === null ? '未评估' : profile.charmValue}</span>
                  <span>修为：{profile.cultivationTier}</span>
                  <span>精神：{profile.spiritTier}</span>
                  <span>军阶：{profile.militaryRank}</span>
                  <span>补给：{SUPPLY_LABEL[profile.supplyStatus]}</span>
                  <span>装备：{profile.equipmentSetId || '未配置'}</span>
                </div>
                {profile.skills.length > 0 && <p className="text-gray-500">技能：{profile.skills.map(skill => skill.name).join('、')}</p>}
              </li>
            ))}
          </ul>}
        </div>
      )}
    </section>
  );
};

export default FactionUnitCohortPanel;
