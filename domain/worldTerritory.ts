import type { City, Country, Faction } from '../types';
import { normalizeWorldGraphIds } from './worldGraphRules';

export interface WorldFactionLocation {
  faction: Faction;
  country: Country;
  city?: Country['cities'][number];
  isRootRegion: boolean;
}

/** Canonical read projection for factions registered at a root or descendant region. */
export function allWorldFactions(countries: readonly Country[]): Faction[] {
  return countries.flatMap(country => [
    ...(country.factions || []),
    ...(country.cities || []).flatMap(city => city.factions || []),
  ]);
}

export function findWorldFactionLocations(countries: readonly Country[], factionId?: string): WorldFactionLocation[] {
  const rows: WorldFactionLocation[] = [];
  for (const country of countries) {
    for (const faction of country.factions || []) {
      if (!factionId || faction.id === factionId) rows.push({ faction, country, isRootRegion: true });
    }
    for (const city of country.cities || []) for (const faction of city.factions || []) {
      if (!factionId || faction.id === factionId) rows.push({ faction, country, city, isRootRegion: false });
    }
  }
  return rows;
}

export function mapWorldFactions(countries: readonly Country[], mapper: (faction: Faction, location: WorldFactionLocation) => Faction): Country[] {
  return countries.map(country => ({
    ...country,
    ...(Array.isArray(country.factions) ? { factions: country.factions.map(faction => mapper(faction, { faction, country, isRootRegion: true })) } : {}),
    cities: (country.cities || []).map(city => ({
      ...city,
      factions: (city.factions || []).map(faction => mapper(faction, { faction, country, city, isRootRegion: false })),
    })),
  }));
}

export function removeWorldFaction(countries: readonly Country[], factionId: string): Country[] {
  return countries.map(country => ({
    ...country,
    ...(Array.isArray(country.factions) ? { factions: country.factions.filter(faction => faction.id !== factionId) } : {}),
    cities: (country.cities || []).map(city => ({ ...city, factions: (city.factions || []).filter(faction => faction.id !== factionId) })),
  }));
}


export interface WorldRegionLocation {
  country: Country;
  region?: City;
  isRoot: boolean;
}

export function findWorldRegion(countries: readonly Country[], regionId: string): WorldRegionLocation | undefined {
  for (const country of countries) {
    if (country.id === regionId) return { country, isRoot: true };
    const region = (country.cities || []).find(row => row.id === regionId);
    if (region) return { country, region, isRoot: false };
  }
  return undefined;
}

function collectRegionSubtreeIds(cities: readonly City[], rootId: string): Set<string> {
  const ids = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const city of cities) {
      if (city.parentRegionId && ids.has(city.parentRegionId) && !ids.has(city.id)) {
        ids.add(city.id);
        changed = true;
      }
    }
  }
  return ids;
}

/**
 * Reparents one descendant region and its complete subtree. Root Country
 * identity never moves; callers may move a descendant to any branch, including
 * another Country root. Character location references must be checked by the
 * caller before cross-Country moves.
 */
export function moveWorldRegionSubtree(
  input: readonly Country[],
  args: { regionId: string; targetCountryId: string; targetParentRegionId?: string },
): Country[] {
  const countries = normalizeWorldGraphIds(input);
  const sourceLocation = findWorldRegion(countries, args.regionId);
  if (!sourceLocation || sourceLocation.isRoot || !sourceLocation.region) throw new Error('只能移动下级地域，最高地域根节点身份不可移动。');
  const targetCountry = countries.find(row => row.id === args.targetCountryId);
  if (!targetCountry) throw new Error('目标最高地域不存在。');
  const targetParentId = args.targetParentRegionId || targetCountry.id;
  const targetParentIsRoot = targetParentId === targetCountry.id;
  const targetParent = targetParentIsRoot ? undefined : (targetCountry.cities || []).find(row => row.id === targetParentId);
  if (!targetParentIsRoot && !targetParent) throw new Error('目标父地域不属于所选最高地域。');

  const sourceCities = sourceLocation.country.cities || [];
  const subtreeIds = collectRegionSubtreeIds(sourceCities, args.regionId);
  if (!targetParentIsRoot && subtreeIds.has(targetParentId)) throw new Error('不能将地域移动到自身或自己的下属地域中。');
  if (sourceLocation.country.id === targetCountry.id && sourceLocation.region.parentRegionId === targetParentId) return countries;

  const movingRows = sourceCities.filter(row => subtreeIds.has(row.id));
  const remainingSource = sourceCities.filter(row => !subtreeIds.has(row.id));
  const movedRoot = movingRows.find(row => row.id === args.regionId);
  if (!movedRoot) throw new Error('待移动地域子树不完整。');
  const next = countries.map(country => ({ ...country, cities: [...(country.cities || [])] }));
  const from = next.find(row => row.id === sourceLocation.country.id)!;
  const to = next.find(row => row.id === targetCountry.id)!;
  from.cities = remainingSource;
  const moved = movingRows.map(row => row.id === args.regionId ? { ...row, parentRegionId: targetParentId } : row);
  to.cities = [...(to.cities || []), ...moved];
  return normalizeWorldGraphIds(next);
}

export function renameWorldRegion(
  input: readonly Country[],
  regionId: string,
  nameInput: string,
  descriptionInput?: string,
): Country[] {
  const name = String(nameInput || '').trim();
  if (!name) throw new Error('地域名称不能为空。');
  const countries = normalizeWorldGraphIds(input);
  const location = findWorldRegion(countries, regionId);
  if (!location) throw new Error('待编辑地域不存在。');
  const next = countries.map(country => {
    if (location.isRoot && country.id === regionId) return { ...country, name, ...(descriptionInput === undefined ? {} : { description: descriptionInput }) };
    if (!location.isRoot && country.id === location.country.id) return {
      ...country,
      cities: (country.cities || []).map(region => region.id === regionId
        ? { ...region, name, ...(descriptionInput === undefined ? {} : { description: descriptionInput }) }
        : region),
    };
    return country;
  });
  return normalizeWorldGraphIds(next);
}

/** Delete a whole descendant subtree; references are checked by the UI/service before calling. */
export function removeWorldRegionSubtree(input: readonly Country[], regionId: string): Country[] {
  const countries = normalizeWorldGraphIds(input);
  const location = findWorldRegion(countries, regionId);
  if (!location || location.isRoot) throw new Error('最高地域根节点必须通过根节点删除流程处理。');
  const subtreeIds = collectRegionSubtreeIds(location.country.cities || [], regionId);
  if ([...(location.country.cities || []).filter(row => subtreeIds.has(row.id))].some(row => (row.factions || []).length > 0)) {
    throw new Error('该地域子树仍有势力登记，请先迁移或删除势力及其合同、资金和引用。');
  }
  return normalizeWorldGraphIds(countries.map(country => country.id === location.country.id
    ? { ...country, cities: (country.cities || []).filter(row => !subtreeIds.has(row.id)) }
    : country));
}
