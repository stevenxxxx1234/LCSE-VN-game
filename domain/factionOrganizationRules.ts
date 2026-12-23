import type { Country, Faction } from '../types';

export interface FactionRegistrationRegion {
  id: string;
  name: string;
  cities: readonly { id: string; name: string; parentRegionId?: string; depth?: number }[];
  factions?: readonly Faction[];
}

export interface FactionRegistrationLocation {
  countryIndex: number;
  cityIndex: number;
  countryId: string;
  cityId: string;
  resolution: 'city' | 'region' | 'root' | 'default';
}

function normalizeLocationLabel(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase().replace(/[\s，,、/\\|:：;；()（）【】\[\]{}·.\-—_]/gu, '');
}

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableSerialize(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * Resolve one registration location for one organization template row.
 * Faction registration is a single-location projection in the current schema;
 * the free-text territory remains descriptive and is not expanded into copies
 * under every top-level region.
 */
export function resolveFactionRegistrationLocation(
  regions: readonly FactionRegistrationRegion[],
  territoryText: string,
): FactionRegistrationLocation {
  if (!regions.length) throw new Error('世界地图没有可供势力登记的地域。');
  const rawTerritory = String(territoryText || '').trim();
  const territory = normalizeLocationLabel(rawTerritory);
  if (!territory) {
    if (regions.length === 1) return { countryIndex: 0, cityIndex: -1, countryId: regions[0].id, cityId: '', resolution: 'root' };
    throw new Error('势力未指定登记地域，且世界存在多个最高地域；请明确选择根地域或下级地域。');
  }

  const rootMatches = regions
    .map((region, countryIndex) => ({ region, countryIndex, normalizedName: normalizeLocationLabel(region.name || '') }))
    .filter(row => row.normalizedName && territory.includes(row.normalizedName));
  if (rootMatches.length > 1) throw new Error(`势力疆域「${rawTerritory}」对应多个顶层地域，无法确定唯一登记地点。`);

  const candidateRows = regions.flatMap((region, countryIndex) => {
    const cityMap = new Map((region.cities || []).map((city, cityIndex) => [city.id, { city, cityIndex }] as const));
    const getAncestors = (cityId: string): string[] => {
      const result: string[] = [];
      const seen = new Set<string>([cityId]);
      let current = cityMap.get(cityId)?.city;
      while (current?.parentRegionId && current.parentRegionId !== region.id) {
        const parentId = current.parentRegionId;
        if (seen.has(parentId)) break;
        seen.add(parentId);
        result.push(parentId);
        current = cityMap.get(parentId)?.city;
      }
      result.push(region.id);
      return result;
    };
    return (region.cities || []).flatMap((city, cityIndex) => {
      const cityName = normalizeLocationLabel(city.name || '');
      if (!cityName || !territory.includes(cityName)) return [];
      return [{ countryIndex, cityIndex, countryId: region.id, cityId: city.id, cityName, ancestors: getAncestors(city.id), countryName: region.name }];
    });
  });

  let candidates = candidateRows;
  if (rootMatches.length === 1) {
    const qualifiedCandidates = candidates.filter(row => row.countryIndex === rootMatches[0].countryIndex);
    if (candidates.length > 0 && qualifiedCandidates.length === 0) {
      throw new Error(`势力疆域「${rawTerritory}」提及的下级地域不属于指定最高地域「${rootMatches[0].region.name}」，已拒绝错误登记。`);
    }
    candidates = qualifiedCandidates;
  }
  if (candidates.length) {
    // A full path may mention the root, province, and city. Choose the unique
    // deepest matched node only when every other matched node is its ancestor;
    // sibling branches and same-name duplicates remain ambiguous and fail closed.
    const deepest = candidates.filter(candidate => candidates.every(other =>
      candidate.countryIndex !== other.countryIndex
        ? false
        : candidate.cityId === other.cityId || candidate.ancestors.includes(other.cityId),
    ));
    if (deepest.length === 1) {
      const selected = deepest[0];
      return { countryIndex: selected.countryIndex, cityIndex: selected.cityIndex, countryId: selected.countryId, cityId: selected.cityId, resolution: 'city' };
    }
    throw new Error(`势力疆域「${rawTerritory}」对应多个同名或并列城市/下级地域，无法确定唯一登记地点；请提供完整地域路径。`);
  }

  if (rootMatches.length === 1) {
    const rootName = rootMatches[0].normalizedName;
    const rootOffset = territory.indexOf(rootName);
    const suffix = rootOffset >= 0 ? territory.slice(rootOffset + rootName.length) : territory;
    const originalRootOffset = rawTerritory.indexOf(rootMatches[0].region.name);
    const rawSuffix = originalRootOffset >= 0
      ? rawTerritory.slice(originalRootOffset + rootMatches[0].region.name.length)
      : rawTerritory;
    const explicitUnknownPath = /(?:\/|\\|>|→|》|未登记|未知|不存在|未建立|未注册|无此地域|下级地域|下属地域)/u.test(rawSuffix)
      || /(?:未登记|未知|不存在|未建立|未注册|无此地域|省|州|郡|府|县|市|城|镇|乡|村|地区|区域|街道|自治州)/u.test(suffix);
    if (explicitUnknownPath) {
      throw new Error(`势力疆域「${rawTerritory}」包含已知最高地域，但同时指定了未登记的下级路径；已拒绝静默登记到根地域或首个城市。`);
    }
    // Descriptive phrases such as "南楚国范围内的组织" designate the root
    // itself; they are not a request to infer an unregistered child node.
    if (rootOffset >= 0) return { countryIndex: rootMatches[0].countryIndex, cityIndex: -1, countryId: rootMatches[0].region.id, cityId: '', resolution: 'root' };
  }

  throw new Error(`势力疆域「${rawTerritory}」无法唯一对应任何已登记地域；已拒绝静默放入首个城市。请明确根地域或下级地域。`);
}

export interface TemplateFactionPlacementRow {
  faction: Faction;
  territoryText: string;
}

/**
 * Insert each template organization exactly once into the prepared geography.
 * Repeated references to the same snapshot identity are collapsed only when
 * both the organization payload and its registration claim are identical.
 */
export function placeTemplateFactionsOnce(
  countries: readonly Country[],
  rows: readonly TemplateFactionPlacementRow[],
): Country[] {
  const next = countries.map(country => ({
    ...country,
    factions: [...(country.factions || [])],
    cities: (country.cities || []).map(city => ({ ...city, factions: [...(city.factions || [])] })),
  }));
  const seen = new Map<string, string>();
  for (const row of rows) {
    const faction = row?.faction;
    if (!faction || typeof faction.id !== 'string' || !faction.id.trim()) {
      throw new Error('模板势力缺少有效 FactionId，无法登记。');
    }
    const fingerprint = stableSerialize({ faction, territoryText: normalizeLocationLabel(row.territoryText || '') });
    const previous = seen.get(faction.id);
    if (previous !== undefined) {
      if (previous !== fingerprint) throw new Error(`模板中势力 ID「${faction.id}」重复但结构内容或登记地点不一致，无法安全初始化。`);
      continue;
    }
    seen.set(faction.id, fingerprint);
    const location = resolveFactionRegistrationLocation(next, row.territoryText || '');
    const targetCountry = next[location.countryIndex];
    const targetCity = location.cityIndex >= 0 ? targetCountry?.cities?.[location.cityIndex] : undefined;
    if (!targetCountry || (location.cityIndex >= 0 && !targetCity)) throw new Error(`势力「${faction.name}」无法解析唯一登记地点。`);
    if (next.some(country => (country.factions || []).some(existing => existing.id === faction.id) || (country.cities || []).some(city => (city.factions || []).some(existing => existing.id === faction.id)))) {
      throw new Error(`世界图谱已存在势力 ID「${faction.id}」，已拒绝重复登记。`);
    }
    if (location.cityIndex < 0) targetCountry.factions = [...(targetCountry.factions || []), faction];
    else targetCity!.factions.push(faction);
  }
  return next;
}

export interface FactionMoveResult {
  countries: Country[];
  faction: Faction;
  source: { countryId: string; cityId: string };
  destination: { countryId: string; cityId: string };
}

/** Pure, identity-preserving move of one Faction registration between cities. */
export function moveFactionToLocation(
  countries: readonly Country[],
  input: { factionId: string; countryId: string; cityId?: string },
): FactionMoveResult {
  const factionId = input.factionId?.trim();
  const countryId = input.countryId?.trim();
  const cityId = String(input.cityId || '').trim();
  if (!factionId || !countryId) throw new Error('FactionId 与目标 CountryId 均不能为空。');

  const factionHits: Array<{ countryIndex: number; cityIndex: number; factionIndex: number; faction: Faction; countryId: string; cityId: string }> = [];
  countries.forEach((country, countryIndex) => {
    (country.factions || []).forEach((faction, factionIndex) => { if (faction.id === factionId) factionHits.push({ countryIndex, cityIndex: -1, factionIndex, faction, countryId: country.id, cityId: '' }); });
    (country.cities || []).forEach((city, cityIndex) => (city.factions || []).forEach((faction, factionIndex) => {
      if (faction.id === factionId) factionHits.push({ countryIndex, cityIndex, factionIndex, faction, countryId: country.id, cityId: city.id });
    }));
  });
  if (factionHits.length !== 1) throw new Error(factionHits.length ? `FactionId ${factionId} 在世界中重复，已阻止迁移。` : '目标势力已不存在。');

  const countryHits = countries.map((country, index) => ({ country, index })).filter(row => row.country.id === countryId);
  if (countryHits.length !== 1) throw new Error(countryHits.length ? '目标 CountryId 不唯一，已阻止迁移。' : '目标地域不存在。');
  const destinationCountryIndex = countryHits[0].index;
  let destinationCityIndex = -1;
  if (cityId) {
    const cityHits = countries.flatMap((country, countryIndex) => (country.cities || []).map((city, cityIndex) => ({ country, city, countryIndex, cityIndex })))
      .filter(row => row.city.id === cityId);
    if (cityHits.length !== 1 || cityHits[0].countryIndex !== destinationCountryIndex) {
      throw new Error(cityHits.length ? '目标 CityId 不唯一或不属于所选地域，已阻止迁移。' : '目标城市不存在。');
    }
    destinationCityIndex = cityHits[0].cityIndex;
  }

  const source = factionHits[0];
  const destination = { countryId, cityId };
  if (source.countryId === countryId && source.cityId === cityId) {
    return { countries: countries as Country[], faction: source.faction,
      source: { countryId: source.countryId, cityId: source.cityId }, destination };
  }
  const next = countries.map((country, countryIndex) => ({
    ...country,
    factions: (country.factions || []).filter((_, factionIndex) => !(countryIndex === source.countryIndex && source.cityIndex < 0 && factionIndex === source.factionIndex)),
    cities: (country.cities || []).map((city, cityIndex) => ({
      ...city,
      factions: (city.factions || []).filter((_, factionIndex) => !(countryIndex === source.countryIndex && cityIndex === source.cityIndex && factionIndex === source.factionIndex)),
    })),
  }));
  if (destinationCityIndex < 0) {
    const targetCountry = next[destinationCountryIndex];
    if ((targetCountry.factions || []).some(row => row.id === factionId)) throw new Error('目标根地域已登记相同 FactionId，已阻止迁移。');
    targetCountry.factions = [...(targetCountry.factions || []), source.faction];
  } else {
    const targetCity = next[destinationCountryIndex].cities[destinationCityIndex];
    if (targetCity.factions.some(row => row.id === factionId)) throw new Error('目标城市已登记相同 FactionId，已阻止迁移。');
    targetCity.factions = [...targetCity.factions, source.faction];
  }
  return { countries: next, faction: source.faction,
    source: { countryId: source.countryId, cityId: source.cityId }, destination };
}
