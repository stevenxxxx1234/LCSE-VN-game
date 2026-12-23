import type { City, Country, Faction } from '../types';

function hash32(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function requiredName(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label}名称不能为空。`);
  return value.trim();
}

function uniqueId(value: unknown, kind: string, path: string, used: Set<string>): string {
  let id = typeof value === 'string' ? value.trim() : '';
  if (!id) id = `legacy-${kind}-${hash32(path)}`;
  if (id.length > 180) throw new Error(`${kind} ID 超过 180 个字符。`);
  if (used.has(id)) throw new Error(`发现重复的${kind} ID：${id}。已拒绝提交，避免合并或覆盖不同实体。`);
  used.add(id);
  return id;
}

/**
 * Adds deterministic IDs to legacy world graph rows and rejects ID collisions.
 * Duplicate display names are allowed; identity is always the stable ID.
 * Legacy generated IDs use parent path + same-name occurrence index. Reordering
 * duplicate-name legacy rows may change their generated IDs, so the first save
 * persists the IDs and subsequent loads retain them.
 */
export function normalizeWorldGraphIds(input: readonly Country[]): Country[] {
  if (!Array.isArray(input)) throw new Error('世界国家数据必须是数组。');
  if (input.length > 500) throw new Error('单个世界最多允许 500 个国家/区域根节点。');
  const countryIds = new Set<string>();
  const cityIds = new Set<string>();
  const factionIds = new Set<string>();
  const countryNameCounts = new Map<string, number>();

  return input.map(rawCountry => {
    const countryName = requiredName(rawCountry?.name, '国家/区域');
    const countryOccurrence = countryNameCounts.get(countryName) || 0;
    countryNameCounts.set(countryName, countryOccurrence + 1);
    const countryPath = `country/${countryName}/${countryOccurrence}`;
    const countryId = uniqueId(rawCountry.id, 'country', countryPath, countryIds);

    if (!Array.isArray(rawCountry.cities) || rawCountry.cities.length > 5000) {
      throw new Error(`国家/区域“${countryName}”的城市数据无效或超过 5000 项。`);
    }
    const cityNameCounts = new Map<string, number>();
    const cities: City[] = rawCountry.cities.map((rawCity: City) => {
      const cityName = requiredName(rawCity?.name, '城市');
      const cityOccurrence = cityNameCounts.get(cityName) || 0;
      cityNameCounts.set(cityName, cityOccurrence + 1);
      const cityPath = `${countryPath}/city/${cityName}/${cityOccurrence}`;
      const cityId = uniqueId(rawCity.id, 'city', cityPath, cityIds);
      if (!Array.isArray(rawCity.factions) || rawCity.factions.length > 5000) {
        throw new Error(`城市“${cityName}”的势力数据无效或超过 5000 项。`);
      }
      const factionNameCounts = new Map<string, number>();
      const factions = rawCity.factions.map((rawFaction: Faction) => {
        const factionName = requiredName(rawFaction?.name, '势力');
        const factionOccurrence = factionNameCounts.get(factionName) || 0;
        factionNameCounts.set(factionName, factionOccurrence + 1);
        const factionPath = `${cityPath}/faction/${factionName}/${factionOccurrence}`;
        const factionId = uniqueId(rawFaction.id, 'faction', factionPath, factionIds);
        return { ...rawFaction, id: factionId, name: factionName };
      });
      const population = Number(rawCity.population ?? 0);
      if (!Number.isFinite(population) || population < 0 || population > Number.MAX_SAFE_INTEGER) {
        throw new Error(`城市“${cityName}”的人口数值无效。`);
      }
      return { ...rawCity, id: cityId, name: cityName, population, factions };
    });
    const cityById = new Map<string, City>(cities.map((city: City) => [city.id, city]));
    const resolvedDepths = new Map<string, number>();
    const resolveCityDepth = (cityId: string, visiting = new Set<string>()): number => {
      if (resolvedDepths.has(cityId)) return resolvedDepths.get(cityId)!;
      if (visiting.has(cityId)) throw new Error(`地域层级存在循环引用：${cityId}。`);
      const city = cityById.get(cityId);
      if (!city) throw new Error(`地域父节点不存在：${cityId}。`);
      const parentId = String(city.parentRegionId || '').trim();
      if (!parentId) { resolvedDepths.set(cityId, 1); return 1; }
      if (parentId === cityId) throw new Error(`地域不能将自身设为父节点：${city.name}。`);
      if (parentId === countryId) { resolvedDepths.set(cityId, 1); return 1; }
      if (!cityById.has(parentId)) throw new Error(`地域「${city.name}」的父节点「${parentId}」不属于当前最高地域。`);
      const nextVisiting = new Set(visiting); nextVisiting.add(cityId);
      const depth = resolveCityDepth(parentId, nextVisiting) + 1;
      resolvedDepths.set(cityId, depth);
      return depth;
    };
    const validatedCities: City[] = cities.map((city: City) => city.parentRegionId
      ? { ...city, depth: resolveCityDepth(city.id) }
      : city);
    if (Array.isArray(rawCountry.factions) && rawCountry.factions.length > 5000) throw new Error(`最高地域「${countryName}」的根级势力数据超过 5000 项。`);
    const rootFactionNameCounts = new Map<string, number>();
    const rootFactions = (Array.isArray(rawCountry.factions) ? rawCountry.factions : []).map((rawFaction: Faction) => {
      const factionName = requiredName(rawFaction?.name, '根地域势力');
      const occurrence = rootFactionNameCounts.get(factionName) || 0;
      rootFactionNameCounts.set(factionName, occurrence + 1);
      const factionId = uniqueId(rawFaction.id, 'faction', `${countryPath}/root-faction/${factionName}/${occurrence}`, factionIds);
      return { ...rawFaction, id: factionId, name: factionName };
    });
    return { ...rawCountry, id: countryId, name: countryName, cities: validatedCities, ...(Array.isArray(rawCountry.factions) || rootFactions.length ? { factions: rootFactions } : {}) };
  });
}


const GENERATED_LEGACY_ID_PATTERN = /^legacy-(?:country|city|faction)-[0-9a-f]{8}$/;

function stableWorldValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableWorldValue);
  if (!value || typeof value !== 'object') return value;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(Object.keys(source).sort().flatMap(key => {
    const entry = source[key];
    // These IDs are deterministic migration projections, not caller-supplied
    // identity. Excluding them makes a legacy no-ID payload replay comparable
    // with the already-normalized row stored by the previous successful write.
    if (key === 'id' && typeof entry === 'string' && GENERATED_LEGACY_ID_PATTERN.test(entry)) return [];
    return [[key, stableWorldValue(entry)]];
  }));
}

function worldCountryFingerprint(country: Country): string {
  return JSON.stringify(stableWorldValue(country));
}

export interface WorldGraphMergeResult {
  countries: Country[];
  addedCountryIds: string[];
}

/**
 * Appends AI/user-proposed country rows without using display names as identity.
 * - Explicit stable IDs are authoritative: exact replays are idempotent, while
 *   the same ID with different content fails closed.
 * - Legacy rows without an ID are deduplicated only when their complete
 *   structured content matches. Different same-name rows remain distinct.
 * - The combined graph is normalized once, so nested Country/City/Faction ID
 *   collisions reject the entire merge before any live Store is changed.
 * - An intentionally identical second country must carry a distinct explicit
 *   ID; otherwise its identity is unknowable and it is treated as a replay.
 */
function normalizeWorldCollectionShape(rows: readonly Country[], label: string): Country[] {
  return rows.map((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error(`${label}第 ${index + 1} 项不是有效的国家/区域对象。`);
    }
    // Keep legacy compatibility with the Store projection: old saves and AI
    // candidates may omit nested arrays, which have always meant empty arrays.
    const cities = Array.isArray(row.cities) ? row.cities.map((city, cityIndex) => {
      if (!city || typeof city !== 'object' || Array.isArray(city)) {
        throw new Error(`${label}“${String(row.name || index + 1)}”的第 ${cityIndex + 1} 个城市结构无效。`);
      }
      return { ...city, factions: Array.isArray(city.factions) ? city.factions : [] };
    }) : [];
    return { ...row, cities };
  });
}

export function mergeWorldGraphAdditions(
  existing: readonly Country[],
  incoming: readonly Country[],
): WorldGraphMergeResult {
  if (!Array.isArray(existing) || !Array.isArray(incoming)) {
    throw new Error('世界增量合并要求国家列表均为数组。');
  }
  if (incoming.length > 500) throw new Error('单次世界增量最多允许 500 个国家/区域候选。');

  const normalizedExisting = normalizeWorldGraphIds(normalizeWorldCollectionShape(existing, '已有世界图谱'));
  const normalizedIncoming = normalizeWorldCollectionShape(incoming, '世界增量');
  const existingById = new Map(normalizedExisting.map(country => [country.id, country]));
  const fingerprints = new Set(normalizedExisting.map(worldCountryFingerprint));
  const accepted: Country[] = [];
  const acceptedById = new Map<string, Country>();

  for (const candidate of normalizedIncoming) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      throw new Error('世界增量包含无效的国家/区域候选，已拒绝整批提交。');
    }
    // Fingerprint a one-row canonical projection so missing nested IDs and
    // omitted legacy defaults compare equal to the already-persisted form.
    // Keep the raw candidate for the final whole-graph normalization: doing
    // per-row ID assignment here could generate the same CityId in two
    // different same-name countries and make a valid batch fail.
    const canonicalCandidate = normalizeWorldGraphIds([candidate])[0];
    const explicitId = typeof candidate.id === 'string' && candidate.id.trim()
      ? candidate.id.trim()
      : null;
    const fingerprint = worldCountryFingerprint(canonicalCandidate);

    if (explicitId) {
      const prior = existingById.get(explicitId) || acceptedById.get(explicitId);
      if (prior) {
        if (worldCountryFingerprint(prior) === fingerprint) continue;
        throw new Error(`世界增量出现身份冲突：CountryId ${explicitId} 已存在但内容不同；已拒绝整批提交。`);
      }
      accepted.push(candidate);
      acceptedById.set(explicitId, canonicalCandidate);
      fingerprints.add(fingerprint);
      continue;
    }

    if (fingerprints.has(fingerprint)) continue;
    accepted.push(candidate);
    fingerprints.add(fingerprint);
  }

  const countries = normalizeWorldGraphIds([...normalizedExisting, ...accepted]);
  return {
    countries,
    addedCountryIds: countries.slice(normalizedExisting.length).map(country => country.id),
  };
}
