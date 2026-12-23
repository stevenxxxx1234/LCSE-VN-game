import type { EroticStatusCard, Goal, Rumor, WorldEvent } from '../types';

/** Deterministic compatibility and integrity checks for persisted social/world graph stores. */
function isRecord(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function hash32(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function requiredText(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new Error(`${label}必须是 1-${maxLength} 个字符的非空文本`);
  }
  return value;
}

function boundedTextList(value: unknown, label: string, maxRows: number, maxText: number, defaultValue: string[]): string[] {
  if (value === undefined) return [...defaultValue];
  if (!Array.isArray(value) || value.length > maxRows) throw new Error(`${label}必须是有效数组`);
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    const text = requiredText(entry, label, maxText);
    if (!seen.has(text)) {
      seen.add(text);
      result.push(text);
    }
  }
  return result;
}


const EROTIC_BODY_FIELDS = ['lips', 'breasts', 'vagina', 'hips', 'anus', 'legs', 'pose'] as const;
const EROTIC_TEXT_FIELDS = ['identity', 'appearance', 'attire', 'personality', 'fetishes', 'currentMood', 'currentThought'] as const;
const EROTIC_STAT_FIELDS = [
  'totalOrgasmsWithProtagonist', 'sceneOrgasms', 'totalCreampies', 'sceneCreampies',
] as const;

function optionalBoundedText(value: unknown, label: string, maxLength = 20_000): string {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new Error(`${label}必须是最多 ${maxLength} 个字符的文本`);
  }
  return value;
}

/**
 * Migrate and validate the name-keyed EroticStatusCard store without changing
 * its public Zustand schema. Missing legacy detail/stat fields receive the
 * same neutral defaults as createEmptyEroticCard; malformed values fail closed.
 */
export function normalizeEroticStatusCards(value: unknown, label = '特殊状态存档'): Record<string, EroticStatusCard> {
  if (!isRecord(value)) throw new Error(`${label} cards 必须是对象`);
  const entries = Object.entries(value);
  if (entries.length > 10_000) throw new Error(`${label}卡片数量超过 10000 张`);
  const normalized: Record<string, EroticStatusCard> = Object.create(null);

  for (const [mapKey, raw] of entries) {
    const characterName = requiredText(mapKey, `${label}卡片映射键`, 256);
    if (!isRecord(raw)) throw new Error(`${label}角色“${characterName}”的卡片不是有效对象`);
    if (raw.characterName !== undefined && raw.characterName !== characterName) {
      throw new Error(`${label}角色“${characterName}”的卡片 characterName 与映射键不一致`);
    }

    const allowedCardFields = new Set(['characterName', ...EROTIC_TEXT_FIELDS, 'desireValue', 'bodyDetails', 'stats', 'updatedAtSegmentId']);
    const unknownCardFields = Object.keys(raw).filter(field => !allowedCardFields.has(field));
    if (unknownCardFields.length > 0) throw new Error(`${label}角色“${characterName}”包含不支持字段：${unknownCardFields.join(', ')}`);

    const card: Record<string, unknown> = {
      characterName,
      identity: optionalBoundedText(raw.identity, `${label}${characterName}.identity`),
      appearance: optionalBoundedText(raw.appearance, `${label}${characterName}.appearance`),
      attire: optionalBoundedText(raw.attire, `${label}${characterName}.attire`),
      personality: optionalBoundedText(raw.personality, `${label}${characterName}.personality`),
      fetishes: optionalBoundedText(raw.fetishes, `${label}${characterName}.fetishes`),
      currentMood: optionalBoundedText(raw.currentMood, `${label}${characterName}.currentMood`),
      currentThought: optionalBoundedText(raw.currentThought, `${label}${characterName}.currentThought`),
    };

    const desireValue = raw.desireValue === undefined ? 20 : raw.desireValue;
    if (typeof desireValue !== 'number' || !Number.isFinite(desireValue) || desireValue < 0 || desireValue > 100) {
      throw new Error(`${label}角色“${characterName}”的 desireValue 必须是 0 至 100 的有限数值`);
    }
    card.desireValue = desireValue;

    const body = raw.bodyDetails === undefined ? {} : raw.bodyDetails;
    if (!isRecord(body)) throw new Error(`${label}角色“${characterName}”的 bodyDetails 必须是对象`);
    const unknownBodyFields = Object.keys(body).filter(field => !(EROTIC_BODY_FIELDS as readonly string[]).includes(field));
    if (unknownBodyFields.length > 0) throw new Error(`${label}角色“${characterName}”的 bodyDetails 包含不支持字段：${unknownBodyFields.join(', ')}`);
    const bodyDetails: Record<string, string> = {};
    for (const field of EROTIC_BODY_FIELDS) {
      bodyDetails[field] = optionalBoundedText(body[field], `${label}${characterName}.bodyDetails.${field}`, 8_000);
    }
    card.bodyDetails = bodyDetails;

    const stats = raw.stats === undefined ? {} : raw.stats;
    if (!isRecord(stats)) throw new Error(`${label}角色“${characterName}”的 stats 必须是对象`);
    const unknownStatFields = Object.keys(stats).filter(field => !(EROTIC_STAT_FIELDS as readonly string[]).includes(field));
    if (unknownStatFields.length > 0) throw new Error(`${label}角色“${characterName}”的 stats 包含不支持字段：${unknownStatFields.join(', ')}`);
    const normalizedStats: Record<string, number> = {};
    for (const field of EROTIC_STAT_FIELDS) {
      const count = stats[field] === undefined ? 0 : stats[field];
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
        throw new Error(`${label}角色“${characterName}”的 ${field} 必须是非负安全整数`);
      }
      normalizedStats[field] = Number(count);
    }
    card.stats = normalizedStats;

    if (raw.updatedAtSegmentId !== undefined) {
      card.updatedAtSegmentId = requiredText(raw.updatedAtSegmentId, `${label}${characterName}.updatedAtSegmentId`, 256);
    }
    normalized[characterName] = card as unknown as EroticStatusCard;
  }
  return normalized;
}

/**
 * RelationStore uses sorted display-name endpoints and the `::` separator as
 * its existing persisted key contract. This validator preserves that contract,
 * normalizes reversed legacy endpoints (including directional affinity swap),
 * and rejects inputs that the current key scheme cannot represent safely.
 */
export interface NormalizedRelationEdge {
  id: string; a: string; b: string; tags: string[]; aToB: number; bToA: number; met: boolean; sources: string[];
  [key: string]: any;
}

export function normalizeRelationEdges(value: unknown, label = '关系存档'): Record<string, NormalizedRelationEdge> {
  if (!isRecord(value)) throw new Error(`${label} edges 必须是对象`);
  const entries = Object.entries(value);
  if (entries.length > 100_000) throw new Error(`${label}边数量超过 100000 条`);
  const normalized: Record<string, NormalizedRelationEdge> = Object.create(null);
  const pairs = new Set<string>();

  for (const [sourceKey, raw] of entries) {
    if (!isRecord(raw)) throw new Error(`${label}边“${sourceKey}”不是有效对象`);
    let a = requiredText(raw.a, `${label}边 ${sourceKey} 的 a`, 180);
    let b = requiredText(raw.b, `${label}边 ${sourceKey} 的 b`, 180);
    if (a === b) throw new Error(`${label}边不能连接同一人物“${a}”`);
    if (a.includes('::') || b.includes('::')) throw new Error(`${label}端点包含保留分隔符“::”，当前旧关系键无法无歧义表示`);
    const legacyEndpointKey = `${a}::${b}`;

    let aToB = raw.aToB === undefined ? 0 : raw.aToB;
    let bToA = raw.bToA === undefined ? 0 : raw.bToA;
    if (typeof aToB !== 'number' || !Number.isFinite(aToB) || aToB < -100 || aToB > 100
        || typeof bToA !== 'number' || !Number.isFinite(bToA) || bToA < -100 || bToA > 100) {
      throw new Error(`${label}边“${sourceKey}”的双向好感值必须在 -100 至 100 之间`);
    }
    if (a > b) {
      [a, b] = [b, a];
      [aToB, bToA] = [bToA, aToB];
    }
    const id = `${a}::${b}`;
    if (raw.id !== undefined && raw.id !== id && raw.id !== legacyEndpointKey) throw new Error(`${label}边“${sourceKey}”的 id 与端点不一致`);
    if (sourceKey !== id && sourceKey !== legacyEndpointKey) throw new Error(`${label}边索引“${sourceKey}”与端点不一致`);
    if (pairs.has(id) || Object.hasOwn(normalized, id)) throw new Error(`${label}存在重复关系边“${id}”`);

    const tags = boundedTextList(raw.tags, `${label}边 ${id} tags`, 100, 120, []);
    const sources = boundedTextList(raw.sources, `${label}边 ${id} sources`, 100, 120, ['legacy-import']);
    const met = raw.met === undefined ? true : raw.met;
    if (typeof met !== 'boolean') throw new Error(`${label}边“${id}”的 met 字段必须是布尔值`);

    pairs.add(id);
    const { aToBTrack: _legacyATrack, bToATrack: _legacyBTrack, ...sharedFields } = raw;
    normalized[id] = { ...sharedFields, id, a, b, tags, aToB, bToA, met, sources };
  }
  return normalized;
}

function normalizeGoalRows(value: unknown, kind: 'goal' | 'rumor', label: string): Array<Goal | Rumor> {
  if (!Array.isArray(value) || value.length > 10_000) throw new Error(`${label}${kind === 'goal' ? '目标' : '传闻'}必须是最多 10000 项的数组`);
  const result: Array<Goal | Rumor> = [];
  const seen = new Set<string>();
  value.forEach((raw, index) => {
    const description = typeof raw === 'string' ? raw : (isRecord(raw) ? raw.description : undefined);
    const text = requiredText(description, `${label}${kind === 'goal' ? '目标' : '传闻'}第 ${index + 1} 项描述`, 8_000);
    const rawId = isRecord(raw) ? raw.id : undefined;
    const id = typeof rawId === 'string' && rawId.trim()
      ? requiredText(rawId, `${label}${kind} ID`, 180)
      : `legacy_${kind}_${hash32(`${kind}|${index}|${text}`)}`;
    if (seen.has(id)) throw new Error(`${label}${kind === 'goal' ? '目标' : '传闻'}存在重复 ID“${id}”`);
    seen.add(id);
    result.push({ ...(isRecord(raw) ? raw : {}), id, description: text } as Goal | Rumor);
  });
  return result;
}

/** Migrate legacy goal/rumor rows while keeping the tracked-goal pointer referentially valid. */
export function normalizeJournalState(value: unknown, label = '任务日志存档'): {
  goals: Goal[];
  rumors: Rumor[];
  trackedGoalId: string | null;
} {
  if (!isRecord(value)) throw new Error(`${label}必须是对象`);
  const goals = normalizeGoalRows(value.goals ?? [], 'goal', label);
  const rumors = normalizeGoalRows(value.rumors ?? [], 'rumor', label);
  const allIds = new Set<string>();
  for (const row of [...goals, ...rumors]) {
    if (allIds.has(row.id)) throw new Error(`${label}目标与传闻之间存在重复 ID“${row.id}”`);
    allIds.add(row.id);
  }

  const pointer = value.trackedGoalId;
  let trackedGoalId: string | null = null;
  if (pointer !== undefined && pointer !== null) {
    const reference = requiredText(pointer, `${label} trackedGoalId`, 8_000);
    const byId = goals.filter(goal => goal.id === reference);
    if (byId.length === 1) trackedGoalId = byId[0].id;
    else {
      const byDescription = goals.filter(goal => goal.description === reference);
      if (byDescription.length === 1) trackedGoalId = byDescription[0].id;
      else if (byDescription.length > 1) throw new Error(`${label} trackedGoalId 对应多个同名目标，无法安全迁移`);
      else throw new Error(`${label} trackedGoalId“${reference}”找不到目标`);
    }
  }
  return { goals, rumors, trackedGoalId };
}

/** Preserve the exact legacyEventId projection used by useWorldStore before this bundle migration. */
export function normalizeWorldEvents(value: unknown, label = '世界事件存档'): WorldEvent[] {
  if (!Array.isArray(value) || value.length > 100_000) throw new Error(`${label}必须是最多 100000 项的数组`);
  const seen = new Set<string>();
  return value.map((raw, index) => {
    if (!isRecord(raw)) throw new Error(`${label}第 ${index + 1} 项不是有效对象`);
    const turn = raw.turn;
    if (!Number.isSafeInteger(turn) || Number(turn) < 0) throw new Error(`${label}第 ${index + 1} 项 turn 必须是非负安全整数`);
    const description = requiredText(raw.description, `${label}第 ${index + 1} 项 description`, 20_000);
    const rawId = raw.id;
    const id = typeof rawId === 'string' && rawId.trim()
      ? requiredText(rawId, `${label}事件 ID`, 256)
      : `legacy-${index}-${turn}-${description.slice(0, 24)}`;
    const status = raw.status === undefined ? 'player' : raw.status;
    if (!['player', 'rumor', 'confirmed'].includes(status)) throw new Error(`${label}事件“${id}”status 无效`);
    if (seen.has(id)) throw new Error(`${label}存在重复事件 ID“${id}”`);
    seen.add(id);
    return { ...raw, id, turn, description, status } as WorldEvent;
  });
}

export interface SnapshotPersistentGraph {
  worldEvents: WorldEvent[];
  relationEdges: Record<string, NormalizedRelationEdge>;
  journal: { goals: Array<Record<string, any>>; rumors: Array<Record<string, any>>; trackedGoalId: string | null };
  eroticCards: Record<string, EroticStatusCard>;
}

/** Shared preflight for persisted snapshot projections; run before publishing any restored Store state. */
export function normalizeSnapshotPersistentGraph(snapshot: {
  world: { worldEvents: unknown };
  relations: { edges: unknown };
  journal: unknown;
  eroticStatus: { cards: unknown };
}, label: string): SnapshotPersistentGraph {
  return {
    worldEvents: normalizeWorldEvents(snapshot.world.worldEvents, `${label}世界事件`),
    relationEdges: normalizeRelationEdges(snapshot.relations.edges, `${label}关系`),
    journal: normalizeJournalState(snapshot.journal, `${label}任务日志`),
    eroticCards: normalizeEroticStatusCards(snapshot.eroticStatus.cards, `${label}特殊状态`),
  };
}
