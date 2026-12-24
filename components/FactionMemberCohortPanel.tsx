import React, { useMemo, useState } from 'react';
import type { Faction, Country, SkillType } from '../types';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import {
  selectMemberCohortIndividuals,
  type CohortAptitude,
  type CohortCombatAttribute,
  type MemberCohortIndividualSelectionFilterV1,
  type MemberCohortIndividualizationProfileV1,
} from '../domain/factionCohortRules';
import { allWorldFactions } from '../domain/worldTerritory';
import { materializeMemberCohortIndividual } from '../services/factionCohortMaterializationService';
import '../domain/v416ModelExtensions';
import '../domain/v441ModelExtensions';
import '../domain/v444ModelExtensions';

interface Props {
  faction: Faction;
  actorCharacterId?: string;
  onUpdated: () => void;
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
const SKILL_TYPES: SkillType[] = ['修行', '精神修炼', '生活', '战斗', '辅助'] as SkillType[];
const parseOptionalNumber = (value: string): number | undefined => {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};
const requestId = () => globalThis.crypto?.randomUUID?.()
  || `member-materialize-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const NumberField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
}> = ({ label, value, onChange, min = 0, max }) => (
  <label className="min-w-0 text-[11px] text-gray-400">
    {label}
    <input type="number" min={min} max={max} step="1" value={value}
      onChange={event => onChange(event.target.value)}
      className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
  </label>
);

const FactionMemberCohortPanel: React.FC<Props> = ({ faction, actorCharacterId, onUpdated }) => {
  const countries = useWorldStore(state => state.countries);
  const [cohortId, setCohortId] = useState(faction.memberCohorts?.[0]?.cohortId || '');
  const [gender, setGender] = useState<'all' | '男性' | '女性' | '未知'>('all');
  const [ageMin, setAgeMin] = useState('');
  const [ageMax, setAgeMax] = useState('');
  const [charmMin, setCharmMin] = useState('');
  const [charmMax, setCharmMax] = useState('');
  const [maleCharmMin, setMaleCharmMin] = useState('');
  const [femaleCharmMin, setFemaleCharmMin] = useState('');
  const [maleCharmAptitude, setMaleCharmAptitude] = useState('');
  const [femaleCharmAptitude, setFemaleCharmAptitude] = useState('');
  const [cultivationMin, setCultivationMin] = useState('');
  const [cultivationMax, setCultivationMax] = useState('');
  const [spiritMin, setSpiritMin] = useState('');
  const [spiritMax, setSpiritMax] = useState('');
  const [aptitudeKey, setAptitudeKey] = useState<CohortAptitude | ''>('');
  const [aptitudeMin, setAptitudeMin] = useState('');
  const [combatKey, setCombatKey] = useState<CohortCombatAttribute | ''>('');
  const [combatTier, setCombatTier] = useState('');
  const [combatSubTier, setCombatSubTier] = useState('');
  const [skillType, setSkillType] = useState<SkillType | ''>('');
  const [skillCategory, setSkillCategory] = useState('');
  const [skillSubCategory, setSkillSubCategory] = useState('');
  const [skillTier, setSkillTier] = useState('');
  const [skillSubTier, setSkillSubTier] = useState('');
  const [professionName, setProfessionName] = useState('');
  const [professionType, setProfessionType] = useState<SkillType | ''>('');
  const [professionTier, setProfessionTier] = useState('');
  const [membershipTierMin, setMembershipTierMin] = useState('');
  const [membershipTierMax, setMembershipTierMax] = useState('');
  const [membershipStatus, setMembershipStatus] = useState<'all' | 'active' | 'suspended'>('all');
  const [joinedMin, setJoinedMin] = useState('');
  const [joinedMax, setJoinedMax] = useState('');
  const [positionId, setPositionId] = useState('');
  const [organizationUnitId, setOrganizationUnitId] = useState('');
  const [displayNames, setDisplayNames] = useState<Record<string, string>>({});
  const [busyProfileId, setBusyProfileId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const cohorts = faction.memberCohorts || [];
  const selectedCohort = cohorts.find(row => row.cohortId === cohortId) || cohorts[0];
  const factionIds = useMemo(() => new Set(allWorldFactions(countries || []).map(row => row.id)), [countries]);
  const isAuthorized = !!actorCharacterId && (
    faction.controllerCharacterId === actorCharacterId || faction.ownerCharacterId === actorCharacterId
  );
  const filter = useMemo<MemberCohortIndividualSelectionFilterV1>(() => {
    const result: MemberCohortIndividualSelectionFilterV1 = {};
    const minAge = parseOptionalNumber(ageMin);
    const maxAge = parseOptionalNumber(ageMax);
    const minCharm = parseOptionalNumber(charmMin);
    const maxCharm = parseOptionalNumber(charmMax);
    const minCultivation = parseOptionalNumber(cultivationMin);
    const maxCultivation = parseOptionalNumber(cultivationMax);
    const minSpirit = parseOptionalNumber(spiritMin);
    const maxSpirit = parseOptionalNumber(spiritMax);
    const minMembership = parseOptionalNumber(membershipTierMin);
    const maxMembership = parseOptionalNumber(membershipTierMax);
    const minJoined = parseOptionalNumber(joinedMin);
    const maxJoined = parseOptionalNumber(joinedMax);
    if (gender !== 'all') result.gender = [gender];
    if (minAge !== undefined) result.minimumAgeInDays = minAge;
    if (maxAge !== undefined) result.maximumAgeInDays = maxAge;
    if (minCharm !== undefined) result.minimumCharmValue = minCharm;
    if (maxCharm !== undefined) result.maximumCharmValue = maxCharm;
    const maleCharm = parseOptionalNumber(maleCharmMin);
    const femaleCharm = parseOptionalNumber(femaleCharmMin);
    if (maleCharm !== undefined) result.minimumCharmValueByGender = { ...(result.minimumCharmValueByGender || {}), 男性: maleCharm };
    if (femaleCharm !== undefined) result.minimumCharmValueByGender = { ...(result.minimumCharmValueByGender || {}), 女性: femaleCharm };
    const maleApt = parseOptionalNumber(maleCharmAptitude);
    const femaleApt = parseOptionalNumber(femaleCharmAptitude);
    if (maleApt !== undefined) result.minimumCharmAptitudeByGender = { ...(result.minimumCharmAptitudeByGender || {}), 男性: maleApt };
    if (femaleApt !== undefined) result.minimumCharmAptitudeByGender = { ...(result.minimumCharmAptitudeByGender || {}), 女性: femaleApt };
    if (minCultivation !== undefined) result.minimumCultivationTier = minCultivation;
    if (maxCultivation !== undefined) result.maximumCultivationTier = maxCultivation;
    if (minSpirit !== undefined) result.minimumSpiritTier = minSpirit;
    if (maxSpirit !== undefined) result.maximumSpiritTier = maxSpirit;
    const minApt = parseOptionalNumber(aptitudeMin);
    if (aptitudeKey && minApt !== undefined) result.minimumAptitudes = { [aptitudeKey]: minApt };
    const minCombatTier = parseOptionalNumber(combatTier);
    const minCombatSubTier = parseOptionalNumber(combatSubTier);
    if (combatKey && minCombatTier !== undefined) result.minimumCombatStats = {
      [combatKey]: { tier: minCombatTier, subTier: minCombatSubTier ?? 0 },
    };
    const skillMinimum = parseOptionalNumber(skillTier);
    if (skillType && skillMinimum !== undefined) result.requiredSkills = [{
      type: skillType,
      ...(skillCategory.trim() ? { category: skillCategory.trim() } : {}),
      ...(skillSubCategory.trim() ? { subCategory: skillSubCategory.trim() } : {}),
      minimumTier: skillMinimum,
      minimumSubTier: parseOptionalNumber(skillSubTier) ?? 0,
    }];
    const professionMinimum = parseOptionalNumber(professionTier);
    if (professionName.trim() || professionType || professionMinimum !== undefined) result.requiredProfessions = [{
      ...(professionName.trim() ? { name: professionName.trim() } : {}),
      ...(professionType ? { type: professionType } : {}),
      ...(professionMinimum !== undefined ? { minimumTier: professionMinimum } : {}),
    }];
    if (minMembership !== undefined) result.minimumMembershipTier = minMembership;
    if (maxMembership !== undefined) result.maximumMembershipTier = maxMembership;
    if (membershipStatus !== 'all') result.membershipStatuses = [membershipStatus];
    if (minJoined !== undefined) result.minimumJoinedAtHours = minJoined;
    if (maxJoined !== undefined) result.maximumJoinedAtHours = maxJoined;
    if (positionId) result.positionIds = [positionId];
    if (organizationUnitId) result.organizationUnitFactionIds = [organizationUnitId];
    return result;
  }, [
    gender, ageMin, ageMax, charmMin, charmMax, maleCharmMin, femaleCharmMin,
    maleCharmAptitude, femaleCharmAptitude, cultivationMin, cultivationMax,
    spiritMin, spiritMax, aptitudeKey, aptitudeMin, combatKey, combatTier, combatSubTier,
    skillType, skillCategory, skillSubCategory, skillTier, skillSubTier,
    professionName, professionType, professionTier, membershipTierMin, membershipTierMax,
    membershipStatus, joinedMin, joinedMax, positionId, organizationUnitId,
  ]);
  const query = useMemo(() => selectedCohort
    ? selectMemberCohortIndividuals(selectedCohort, filter, factionIds)
    : null, [selectedCohort, filter, factionIds]);
  const positionOptions = selectedCohort?.positionDistribution || [];
  const orgUnitOptions = useMemo(() => {
    const ids = new Set<string>([
      faction.id,
      ...(selectedCohort?.organizationUnitFactionId ? [selectedCohort.organizationUnitFactionId] : []),
      ...(selectedCohort?.individualizationProfiles || []).flatMap(profile =>
        profile.organizationUnitFactionId ? [profile.organizationUnitFactionId] : []),
    ]);
    return allWorldFactions(countries || []).filter(row => ids.has(row.id));
  }, [countries, faction.id, selectedCohort]);
  const materialize = async (profile: MemberCohortIndividualizationProfileV1) => {
    if (!selectedCohort || !actorCharacterId || !isAuthorized || !profile.count || busyProfileId) return;
    const displayName = (displayNames[profile.profileId] || '').trim();
    if (!displayName) {
      setMessage('请为选中的一名成员填写新人物姓名。');
      return;
    }
    setBusyProfileId(profile.profileId);
    setMessage('正在校验画像、恢复会员账本并执行跨 Store 原子回读…');
    try {
      const result = await materializeMemberCohortIndividual({
        factionId: faction.id,
        cohortId: selectedCohort.cohortId,
        profileId: profile.profileId,
        actorCharacterId,
        displayName,
        requestId: requestId(),
      });
      setMessage(`已个体化为 Character：${displayName}（${result.characterId}）；原 Cohort 人数 ${selectedCohort.count} → ${result.remainingCohortCount}。`);
      useGameStore.getState()._setError('');
      onUpdated();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusyProfileId(null);
    }
  };

  if (cohorts.length === 0) return (
    <div className="rounded-lg border border-gray-800 bg-gray-950/50 p-3 space-y-1">
      <h4 className="text-sm font-semibold text-cyan-200">普通成员聚合与个体化</h4>
      <p className="text-xs text-gray-500">该势力尚未建立 MemberCohort；现有 Character 成员名单不会被自动推算或转成 Cohort。</p>
    </div>
  );

  return (
    <section className="rounded-lg border border-cyan-900/70 bg-gray-950/50 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-cyan-200">MemberCohort 成员筛选与个体化</h4>
          <p className="text-[10px] text-gray-500">只查询同一人的联合画像。未画像人数独立显示，不从边际统计猜测。个体化将扣减 Cohort 并恢复 B 层会员与已快照的非权威 C 层任命。</p>
        </div>
        <span className="text-[10px] text-gray-500">聚合群体 {cohorts.length} 组</span>
      </div>
      {!isAuthorized && <p className="text-xs text-amber-300">只有该势力当前所有者或掌控者可以执行成员个体化；其他玩家可查看公开聚合结果。</p>}
      <div className="flex flex-wrap gap-2">
        <label className="min-w-[220px] flex-1 text-[11px] text-gray-400">成员 Cohort
          <select value={selectedCohort?.cohortId || ''} onChange={event => setCohortId(event.target.value)}
            className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white">
            {cohorts.map(row => <option key={row.cohortId} value={row.cohortId}>{row.memberKind} · {row.programKind} · {row.count.toLocaleString()} 人 · {row.cohortId}</option>)}
          </select>
        </label>
        <div className="rounded bg-gray-900/80 px-3 py-2 text-xs text-gray-300">
          <div>总人数 {selectedCohort?.count.toLocaleString() || 0}</div>
          <div>联合画像 {selectedCohort?.individualizationProfiles?.reduce((sum, row) => sum + row.count, 0).toLocaleString() || 0}</div>
          <div>未画像 {selectedCohort?.unprofiledIndividualizationCount?.toLocaleString() ?? selectedCohort?.count.toLocaleString() ?? 0}</div>
        </div>
      </div>
      {selectedCohort && <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <label className="text-[11px] text-gray-400">性别
          <select value={gender} onChange={event => setGender(event.target.value as typeof gender)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white">
            <option value="all">不限</option><option value="男性">男性</option><option value="女性">女性</option><option value="未知">未知</option>
          </select>
        </label>
        <NumberField label="年龄下限（天）" value={ageMin} onChange={setAgeMin} max={36500000} />
        <NumberField label="年龄上限（天）" value={ageMax} onChange={setAgeMax} max={36500000} />
        <NumberField label="魅力值下限" value={charmMin} onChange={setCharmMin} max={1000000} />
        <NumberField label="魅力值上限" value={charmMax} onChange={setCharmMax} max={1000000} />
        <NumberField label="男性魅力下限" value={maleCharmMin} onChange={setMaleCharmMin} max={1000000} />
        <NumberField label="女性魅力下限" value={femaleCharmMin} onChange={setFemaleCharmMin} max={1000000} />
        <NumberField label="男性魅力资质下限" value={maleCharmAptitude} onChange={setMaleCharmAptitude} max={5} />
        <NumberField label="女性魅力资质下限" value={femaleCharmAptitude} onChange={setFemaleCharmAptitude} max={5} />
        <NumberField label="修为等阶下限" value={cultivationMin} onChange={setCultivationMin} max={12} />
        <NumberField label="修为等阶上限" value={cultivationMax} onChange={setCultivationMax} max={12} />
        <NumberField label="精神等阶下限" value={spiritMin} onChange={setSpiritMin} max={12} />
        <NumberField label="精神等阶上限" value={spiritMax} onChange={setSpiritMax} max={12} />
        <label className="text-[11px] text-gray-400">专项资质
          <select value={aptitudeKey} onChange={event => setAptitudeKey(event.target.value as CohortAptitude | '')} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white">
            <option value="">不限</option>{APTITUDES.map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        <NumberField label="专项资质最低阶" value={aptitudeMin} onChange={setAptitudeMin} max={5} />
        <label className="text-[11px] text-gray-400">战斗属性
          <select value={combatKey} onChange={event => setCombatKey(event.target.value as CohortCombatAttribute | '')} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white">
            <option value="">不限</option>{COMBAT_ATTRIBUTES.map(([key,label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        <NumberField label="战斗主阶下限" value={combatTier} onChange={setCombatTier} max={12} />
        <NumberField label="战斗子阶下限" value={combatSubTier} onChange={setCombatSubTier} max={4} />
        <label className="text-[11px] text-gray-400">技能类型
          <select value={skillType} onChange={event => setSkillType(event.target.value as SkillType | '')} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white">
            <option value="">不限</option>{SKILL_TYPES.map(type => <option value={type} key={type}>{type}</option>)}
          </select>
        </label>
        <NumberField label="技能最低主阶" value={skillTier} onChange={setSkillTier} max={12} />
        <NumberField label="技能最低子阶" value={skillSubTier} onChange={setSkillSubTier} max={4} />
        <label className="text-[11px] text-gray-400">技能类别
          <input value={skillCategory} onChange={event => setSkillCategory(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">技能方向
          <input value={skillSubCategory} onChange={event => setSkillSubCategory(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">职业名称
          <input value={professionName} onChange={event => setProfessionName(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white" />
        </label>
        <label className="text-[11px] text-gray-400">职业类型
          <select value={professionType} onChange={event => setProfessionType(event.target.value as SkillType | '')} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white">
            <option value="">不限</option>{SKILL_TYPES.map(type => <option value={type} key={type}>{type}</option>)}
          </select>
        </label>
        <NumberField label="职业最低等阶" value={professionTier} onChange={setProfessionTier} max={12} />
        <NumberField label="成员位阶下限" value={membershipTierMin} onChange={setMembershipTierMin} min={1} max={5} />
        <NumberField label="成员位阶上限" value={membershipTierMax} onChange={setMembershipTierMax} min={1} max={5} />
        <label className="text-[11px] text-gray-400">成员当前状态
          <select value={membershipStatus} onChange={event => setMembershipStatus(event.target.value as typeof membershipStatus)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white">
            <option value="all">不限</option><option value="active">有效</option><option value="suspended">暂停</option>
          </select>
        </label>
        <NumberField label="加入时间下限（游戏小时）" value={joinedMin} onChange={setJoinedMin} />
        <NumberField label="加入时间上限（游戏小时）" value={joinedMax} onChange={setJoinedMax} />
        <label className="text-[11px] text-gray-400">职位
          <select value={positionId} onChange={event => setPositionId(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white">
            <option value="">不限</option>{positionOptions.map(row => <option key={row.positionId} value={row.positionId}>{row.titleSnapshot}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-400">组织分支
          <select value={organizationUnitId} onChange={event => setOrganizationUnitId(event.target.value)} className="mt-1 w-full rounded border border-gray-700 bg-gray-900 px-2 py-1.5 text-xs text-white">
            <option value="">不限</option>{orgUnitOptions.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        </label>
      </div>}
      {selectedCohort && query && <div className="space-y-2 border-t border-gray-800 pt-3">
        <div className="flex flex-wrap gap-3 text-xs text-gray-300">
          <span>已知符合人数：<strong className="text-emerald-300">{query.matchedCount.toLocaleString()}</strong></span>
          <span>尚未画像：<strong className="text-amber-300">{query.unprofiledCount.toLocaleString()}</strong></span>
          <span>索引完整：{query.selectionIndexComplete ? '是' : '否'}</span>
          <span>查询状态：{query.ok ? '有效' : '校验失败'}</span>
        </div>
        {!!query.errors.length && <p className="text-xs text-amber-300">{query.errors.join('；')}</p>}
        {query.matchedProfiles.length === 0 ? <p className="text-xs text-gray-500">没有已画像且满足当前全部条件的成员。未知属性不会被猜作零值。</p> : (
          <div className="space-y-2">
            {query.matchedProfiles.map(profile => (
              <div key={profile.profileId} className="rounded border border-gray-800 bg-gray-900/60 p-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-300">
                  <span>{profile.gender} · {profile.ageInDays === null ? '年龄未评估' : `${profile.ageInDays} 天`} · B 层 {profile.membershipTier}/5（{profile.membershipStatus}）</span>
                  <span>画像数量 {profile.count}</span>
                </div>
                <div className="text-[10px] text-gray-500">
                  修为 {profile.cultivationTier}阶/{profile.cultivationSubTier ?? '子阶未记录'} · 精神 {profile.spiritTier}阶/{profile.spiritSubTier ?? '子阶未记录'} · 技能 {profile.skills.length} 项 · 职业资格 {profile.professions.length} 项 · 职位 {profile.positionSnapshot?.title || '未分配'}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-[180px] flex-1 text-[11px] text-gray-400">个体化人物姓名
                    <input value={displayNames[profile.profileId] || ''}
                      onChange={event => setDisplayNames(previous => ({ ...previous, [profile.profileId]: event.target.value }))}
                      placeholder="输入唯一人物姓名"
                      className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-xs text-white" />
                  </label>
                  <button type="button"
                    disabled={!isAuthorized || !query.ok || profile.count !== 1 || !actorCharacterId || !!busyProfileId || !(displayNames[profile.profileId] || '').trim()}
                    onClick={() => void materialize(profile)}
                    className="rounded bg-cyan-700 px-3 py-2 text-xs text-white disabled:opacity-40">
                    {busyProfileId === profile.profileId ? '正在转换…' : profile.count === 1 ? '转化为独立 Character' : '画像组需先拆分为单人'}
                  </button>
                </div>
                {profile.count !== 1 && <p className="text-[10px] text-amber-300">此画像代表多人且共用一份身份/账本快照。当前原子个体化只接受 count=1，不会将同一份贡献凭证复制给多个人。</p>}
                {(profile.gender === '未知' || profile.ageInDays === null || !profile.bodyType || !profile.membershipSnapshot
                  || !profile.skillsAssessed || !profile.professionsAssessed || Object.values(profile.aptitudes).some(value => value === null)
                  || profile.positionId !== null && !profile.positionSnapshot) &&
                  <p className="text-[10px] text-amber-300">该画像有关键身份/资格字段未完整保存，当前服务会安全拒绝转化；不会补猜年龄、体型、资质或会员账本。</p>}
              </div>
            ))}
          </div>
        )}
      </div>}
      {message && <p className="whitespace-pre-wrap text-xs text-cyan-200">{message}</p>}
    </section>
  );
};

export default FactionMemberCohortPanel;
