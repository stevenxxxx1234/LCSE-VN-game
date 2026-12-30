import type { Character, Location } from '../types';
import './v214ModelExtensions';
import { CHARACTER_PROFILE_POLICY_V1, resolveCharacterProfilePolicy, type CharacterProfilePolicyV1 } from './characterProfilePolicy';
import { GAME_CALENDAR_RULESET_V1 } from './gameClockRules';
import type { CharacterActivityTimeline, CharacterActivityTimelineEntry, CharacterPeriodSummary, CharacterProfileSnapshot } from './v216ModelExtensions';
import { ensureCharacterProfileMemory, combineProfileText } from './characterProfileRules';



function safeLocation(value?: Location): Location | undefined {
  if (!value || typeof value.countryName !== 'string' || typeof value.cityName !== 'string') return undefined;
  const countryName = value.countryName.trim().slice(0, 120), cityName = value.cityName.trim().slice(0, 120);
  return countryName && cityName ? { countryName, cityName } : undefined;
}


function appendBoundedEntries(timeline: CharacterActivityTimeline, additions: CharacterActivityTimelineEntry[], overrides?: Partial<CharacterProfilePolicyV1>): CharacterActivityTimeline {
  if (!additions.length) return timeline;
  const policy = resolveCharacterProfilePolicy(overrides);
  const sorted = [...timeline.entries, ...additions].sort((a, b) => a.occurredAtHours - b.occurredAtHours || a.id.localeCompare(b.id));
  const overflow = Math.max(0, sorted.length - policy.maxTimelineEntries);
  const importance = (row: CharacterActivityTimelineEntry) => row.kind === 'recorded_event' ? 100
    : row.kind === 'scene_record' ? 90 : row.kind === 'schedule_gap' ? 80
    : row.kind === 'intent_projection' ? 50 : 30;
  const ranked = overflow ? [...sorted].sort((a, b) => importance(b) - importance(a) || b.occurredAtHours - a.occurredAtHours || a.id.localeCompare(b.id)) : sorted;
  const keptIds = new Set(ranked.slice(0, policy.maxTimelineEntries).map(row => row.id));
  const dropped = overflow ? sorted.filter(row => !keptIds.has(row.id)) : [];
  return {
    ...timeline,
    entries: sorted.filter(row => keptIds.has(row.id)),
    droppedEvidenceCount: (timeline.droppedEvidenceCount || 0) + dropped.length,
    droppedEvidenceThroughHours: dropped.length ? Math.max(timeline.droppedEvidenceThroughHours || 0, ...dropped.map(row => row.occurredAtHours)) : timeline.droppedEvidenceThroughHours || 0,
  };
}

export function ensureCharacterActivityTimeline(character: Character, nowHours = Number.MAX_SAFE_INTEGER, overrides?: Partial<CharacterProfilePolicyV1>): CharacterActivityTimeline {
  const policy = resolveCharacterProfilePolicy(overrides);
  const raw = character.activityTimeline as any;
  if (raw?.schemaVersion === 1 && raw.ruleId === 'character-activity-timeline-v1' && Array.isArray(raw.entries) && Array.isArray(raw.summaries)) {
    const ids = new Set<string>();
    const entries = raw.entries.slice(-policy.maxTimelineEntries).flatMap((row: any) => {
      if (!row || typeof row.id !== 'string' || !row.id.trim() || ids.has(row.id)
        || !Number.isFinite(row.occurredAtHours) || row.occurredAtHours < 0 || row.occurredAtHours > nowHours
        || !['schedule_projection', 'intent_projection', 'recorded_event', 'scene_record', 'schedule_gap'].includes(row.kind)
        || typeof row.title !== 'string' || typeof row.description !== 'string'
        || !['schedule-projection', 'intent-proposal', 'recorded-event', 'scene-record', 'coalesced-unknown'].includes(row.confidence)
        || typeof row.sourceRef !== 'string') return [];
      ids.add(row.id);
      return [{ ...row, title: row.title.slice(0, 160), description: row.description.slice(0, 1000), location: safeLocation(row.location) }];
    }) as CharacterActivityTimelineEntry[];
    const summaryIds = new Set<string>();
    const summaries = raw.summaries.slice(-policy.maxSummaryRecords).flatMap((row: any) => {
      if (!row || typeof row.id !== 'string' || !row.id.trim() || summaryIds.has(row.id)
        || row.ruleId !== 'character-period-summary-v1' || !['annual', 'decade'].includes(row.kind)
        || !Number.isFinite(row.fromHours) || !Number.isFinite(row.toHours) || row.toHours < row.fromHours
        || !Number.isSafeInteger(row.startYear) || !Number.isSafeInteger(row.endYear)
        || !Number.isFinite(row.generatedAtHours) || typeof row.summaryText !== 'string' || !row.profileSnapshot) return [];
      summaryIds.add(row.id);
      const snapshot = row.profileSnapshot;
      const profileSnapshot: CharacterProfileSnapshot = {
        description: typeof snapshot.description === 'string' ? snapshot.description.slice(0, policy.maxDescriptionLength) : '',
        personalityTraitsText: typeof snapshot.personalityTraitsText === 'string' ? snapshot.personalityTraitsText.slice(0, policy.maxTraitLength) : '',
        preferencesText: typeof snapshot.preferencesText === 'string' ? snapshot.preferencesText.slice(0, policy.maxTraitLength) : '',
      };
      return [{ ...row, policyVersion: 1 as const, summaryText: row.summaryText.slice(0, policy.maxSummaryTextLength),
        keyEvents: Array.isArray(row.keyEvents) ? row.keyEvents.filter((value: unknown) => typeof value === 'string').slice(0, 30).map((value: string) => value.slice(0, 240)) : [],
        activityHighlights: Array.isArray(row.activityHighlights) ? row.activityHighlights.filter((value: unknown) => typeof value === 'string').slice(0, 20).map((value: string) => value.slice(0, 160)) : [],
        evidenceRefs: row.evidenceRefs.filter((value: unknown) => typeof value === 'string' && value.trim()).slice(0, 500),
        profileSnapshot, omittedEvidenceCount: Number.isSafeInteger(row.omittedEvidenceCount) ? Math.max(0, row.omittedEvidenceCount) : 0 }];
    }) as CharacterPeriodSummary[];
    const safeNow = Number.isFinite(nowHours) && nowHours < Number.MAX_SAFE_INTEGER ? Math.max(0, nowHours) : 0;
    const createdAtHours = Number.isFinite(raw.createdAtHours) ? Math.max(0, Math.min(nowHours, raw.createdAtHours)) : safeNow;
    // Existing timelines without an explicit period retain their historical 365-day policy.
    const annualPeriodHours = raw.annualPeriodHours === undefined ? policy.annualPeriodHours : raw.annualPeriodHours;
    if (!Number.isSafeInteger(annualPeriodHours) || annualPeriodHours < 24 || annualPeriodHours > 24 * 366) {
      throw new Error('人物活动时间线年度周期无效，拒绝静默重置历史总结游标');
    }
    return {
      schemaVersion: 1, ruleId: 'character-activity-timeline-v1', policyId: 'character-profile-policy', policyVersion: 1,
      createdAtHours,
      annualPeriodHours,
      droppedEvidenceCount: Number.isSafeInteger(raw.droppedEvidenceCount) ? Math.max(0, raw.droppedEvidenceCount) : 0,
      droppedEvidenceThroughHours: Number.isFinite(raw.droppedEvidenceThroughHours) ? Math.max(0, Math.min(nowHours, raw.droppedEvidenceThroughHours)) : 0,
      entries, summaries,
      lastAnnualSummaryAtHours: Number.isFinite(raw.lastAnnualSummaryAtHours)
        ? Math.max(createdAtHours, Math.min(nowHours, raw.lastAnnualSummaryAtHours)) : createdAtHours,
    };
  }
  const safeNow = Number.isFinite(nowHours) && nowHours < Number.MAX_SAFE_INTEGER ? Math.max(0, nowHours) : 0;
  const legacyMemoryHours = (character.npcAgent?.memories || []).map(row => row.occurredAtHours).filter(hour => Number.isFinite(hour) && hour >= 0 && hour <= safeNow);
  const createdAtHours = legacyMemoryHours.length ? Math.min(...legacyMemoryHours) : safeNow;
  return { schemaVersion: 1, ruleId: 'character-activity-timeline-v1', policyId: 'character-profile-policy', policyVersion: 1, createdAtHours, annualPeriodHours: GAME_CALENDAR_RULESET_V1.hoursPerYear, droppedEvidenceCount: 0, droppedEvidenceThroughHours: 0, entries: [], summaries: [], lastAnnualSummaryAtHours: createdAtHours };
}

export function appendScheduleTimelineEntries(
  timeline: CharacterActivityTimeline,
  input: { characterId: string; transitions: Array<{ worldHour: number; activity: string | null; location?: Location }>; omittedTransitionCount: number; fromHours: number | null; toHours: number },
  policy?: Partial<CharacterProfilePolicyV1>,
): CharacterActivityTimeline {
  const existing = new Set(timeline.entries.map(row => row.id));
  const additions: CharacterActivityTimelineEntry[] = input.transitions.flatMap((transition, index) => {
    const id = `activity:${input.characterId}:${transition.worldHour}:${index}`;
    if (existing.has(id) || !Number.isFinite(transition.worldHour) || transition.worldHour < 0) return [];
    const location = safeLocation(transition.location);
    const activity = transition.activity?.trim() || '当前没有匹配到有效职业日程';
    return [{ id, occurredAtHours: transition.worldHour, kind: 'schedule_projection' as const,
      title: activity, description: `日程投影记录：${activity}。该记录表示世界调度器在该时间点计算出的安排，不代表未建模的社交、工作或消费行为已经完成。`,
      confidence: 'schedule-projection' as const, sourceRef: `npc-schedule:${input.characterId}:${transition.worldHour}`,
      ...(location ? { location } : {}) }];
  });
  if (input.omittedTransitionCount > 0) {
    const id = `activity-gap:${input.characterId}:${input.fromHours ?? 'baseline'}:${input.toHours}`;
    if (!existing.has(id)) additions.push({ id, occurredAtHours: input.toHours, kind: 'schedule_gap',
      title: '调度追赶期间存在未逐条保留的活动变化',
      description: `本次时间追赶共检测到 ${input.omittedTransitionCount} 条未逐条保留的日程变化；系统保留数量与时间范围，不推断被省略的具体活动。`,
      confidence: 'coalesced-unknown', sourceRef: `npc-schedule-gap:${input.characterId}:${input.toHours}`,
      omittedCount: input.omittedTransitionCount, coverageFromHours: input.fromHours ?? undefined, coverageToHours: input.toHours });
  }
  if (!additions.length) return timeline;
  return appendBoundedEntries(timeline, additions, policy);
}

export function appendIntentTimelineEntry(
  timeline: CharacterActivityTimeline,
  input: { characterId: string; worldHour: number; activity: string; location?: Location },
  policy?: Partial<CharacterProfilePolicyV1>,
): CharacterActivityTimeline {
  const id = `intent:${input.characterId}:${input.worldHour}:${input.activity.trim().slice(0, 80)}`;
  if (timeline.entries.some(row => row.id === id)) return timeline;
  const location = safeLocation(input.location);
  const entry: CharacterActivityTimelineEntry = {
    id, occurredAtHours: input.worldHour, kind: 'intent_projection', title: input.activity.trim().slice(0, 160),
    description: `NPC 意图候选：${input.activity.trim()}。这是代理当前计划/意图的投影，不代表工作、学习、社交或其他行为已经实际完成。`,
    confidence: 'intent-proposal', sourceRef: `npc-intent:${input.characterId}:${input.worldHour}`,
    ...(location ? { location } : {}),
  };
  return appendBoundedEntries(timeline, [entry], policy);
}

export function appendRecordedCharacterEvent(
  timeline: CharacterActivityTimeline,
  input: { characterId: string; worldHour: number; title: string; description: string; sourceRef: string; location?: Location },
  policy?: Partial<CharacterProfilePolicyV1>,
): CharacterActivityTimeline {
  const id = `event:${input.characterId}:${input.sourceRef}`;
  if (timeline.entries.some(row => row.id === id) || !Number.isFinite(input.worldHour) || input.worldHour < 0) return timeline;
  const location = safeLocation(input.location);
  const entry: CharacterActivityTimelineEntry = {
    id, occurredAtHours: input.worldHour, kind: 'recorded_event', title: input.title.trim().slice(0, 160),
    description: input.description.trim().slice(0, 1000), confidence: 'recorded-event', sourceRef: input.sourceRef,
    ...(location ? { location } : {}),
  };
  return appendBoundedEntries(timeline, [entry], policy);
}

export type CharacterSceneTimelineAppendStatus =
  | 'retained'
  | 'dropped_by_retention'
  | 'already_present'
  | 'invalid_input';

export interface CharacterSceneTimelineAppendResult {
  status: CharacterSceneTimelineAppendStatus;
  entryId: string;
  timeline: CharacterActivityTimeline;
}

/**
 * Appends a scene evidence row and explicitly reports the bounded-retention outcome.
 * A row dropped by the existing evidence policy is a successful, intentional result;
 * callers must not confuse it with a failed character-store update or durable commit.
 */
export function appendCharacterSceneEntryWithResult(
  timeline: CharacterActivityTimeline,
  input: { characterId: string; worldHour: number; segmentId: string; mode: 'story' | 'interaction' | 'cruise'; story: string; location?: Location },
  policy?: Partial<CharacterProfilePolicyV1>,
): CharacterSceneTimelineAppendResult {
  const characterId = typeof input.characterId === 'string' ? input.characterId.trim() : '';
  const segmentId = typeof input.segmentId === 'string' ? input.segmentId.trim() : '';
  const entryId = `scene:${characterId}:${segmentId}`;
  if (!characterId || !segmentId || !['story', 'interaction', 'cruise'].includes(input.mode)
    || !Number.isFinite(input.worldHour) || input.worldHour < 0 || typeof input.story !== 'string') {
    return { status: 'invalid_input', entryId, timeline };
  }
  if (timeline.entries.some(row => row.id === entryId)) {
    return { status: 'already_present', entryId, timeline };
  }
  const storyExcerpt = input.story.trim().slice(-360);
  const location = safeLocation(input.location);
  const entry: CharacterActivityTimelineEntry = {
    id: entryId, occurredAtHours: input.worldHour, kind: 'scene_record',
    title: input.mode === 'interaction' ? '已提交互动场景' : input.mode === 'cruise' ? '已提交巡航剧情场景' : '已提交剧情场景',
    description: `角色参与了已提交的${input.mode === 'interaction' ? '互动' : '剧情'}片段。${storyExcerpt}`.slice(0, 1000),
    confidence: 'scene-record', sourceRef: `story-segment:${segmentId}`,
    ...(location ? { location } : {}),
  };
  const nextTimeline = appendBoundedEntries(timeline, [entry], policy);
  const retained = nextTimeline.entries.some(row => row.id === entryId);
  return { status: retained ? 'retained' : 'dropped_by_retention', entryId, timeline: nextTimeline };
}

/** Backward-compatible timeline-only API for existing callers. */
export function appendCharacterSceneEntry(
  timeline: CharacterActivityTimeline,
  input: { characterId: string; worldHour: number; segmentId: string; mode: 'story' | 'interaction' | 'cruise'; story: string; location?: Location },
  policy?: Partial<CharacterProfilePolicyV1>,
): CharacterActivityTimeline {
  return appendCharacterSceneEntryWithResult(timeline, input, policy).timeline;
}

function matchesExpectedValue(expected: unknown, actual: unknown): boolean {
  if (Object.is(expected, actual)) return true;
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && expected.length === actual.length
      && expected.every((value, index) => matchesExpectedValue(value, actual[index]));
  }
  if (expected && typeof expected === 'object') {
    if (!actual || typeof actual !== 'object' || Array.isArray(actual)) return false;
    return Object.keys(expected as Record<string, unknown>).every(key =>
      matchesExpectedValue((expected as Record<string, unknown>)[key], (actual as Record<string, unknown>)[key]));
  }
  return false;
}

/**
 * Verifies the in-memory ECS projection without assuming that retention must keep
 * the just-added row. Durable storage is separately verified by the turn commit barrier.
 */
export function isCharacterSceneTimelineReadbackConsistent(
  result: CharacterSceneTimelineAppendResult,
  actualTimeline: CharacterActivityTimeline | undefined,
): boolean {
  if (result.status === 'invalid_input' || !actualTimeline) return false;
  const scenePresent = Array.isArray(actualTimeline.entries)
    && actualTimeline.entries.some(row => row.id === result.entryId);
  // An idempotent duplicate is not a write. Do not force a legacy/raw timeline
  // through a normalization comparison when no mutation was requested.
  if (result.status === 'already_present') return scenePresent;
  if (!matchesExpectedValue(result.timeline, actualTimeline)) return false;
  if (result.status === 'retained') return scenePresent;
  return result.status === 'dropped_by_retention' && !scenePresent;
}

export function buildCharacterActivityReport(timeline: CharacterActivityTimeline, nowHours: number, limit = 4): string {
  const recent = timeline.entries.filter(row => row.occurredAtHours <= nowHours)
    .sort((a, b) => b.occurredAtHours - a.occurredAtHours || b.id.localeCompare(a.id))
    .slice(0, Math.max(1, Math.min(8, Math.floor(limit))));
  if (!recent.length) return '暂无可追溯的角色动态；系统不会用未记录信息补写角色经历。';
  const label = (row: CharacterActivityTimelineEntry) => row.confidence === 'schedule-projection' ? '日程投影'
    : row.confidence === 'intent-proposal' ? '意图候选（未执行）'
    : row.confidence === 'scene-record' ? '已提交剧情场景'
    : row.confidence === 'recorded-event' ? '已记录世界事件' : '日程追赶摘要';
  return recent.map(row => {
    const daysAgo = Math.max(0, Math.floor((nowHours - row.occurredAtHours) / 24));
    const when = daysAgo === 0 ? '当前世界日' : `${daysAgo} 天前`;
    const place = row.location ? `，地点 ${row.location.countryName}/${row.location.cityName}` : '';
    return `${when}：${row.title}（${label(row)}${place}）`;
  }).join('；');
}

function profileSnapshot(character: Character): CharacterProfileSnapshot {
  const memory = ensureCharacterProfileMemory(character);
  return {
    description: combineProfileText(memory.initial.description, memory.current.description),
    personalityTraitsText: combineProfileText(memory.initial.personalityTraitsText, memory.current.personalityTraitsText),
    preferencesText: combineProfileText(memory.initial.preferencesText, memory.current.preferencesText),
  };
}

function summarizeEvidence(character: Character, timeline: CharacterActivityTimeline, fromHours: number, toHours: number, policy: CharacterProfilePolicyV1) {
  const timelineRows = timeline.entries.filter(row => row.occurredAtHours > fromHours && row.occurredAtHours <= toHours);
  const memories = (character.npcAgent?.memories || []).filter(row => row.occurredAtHours > fromHours && row.occurredAtHours <= toHours);
  const evidence = [
    ...timelineRows.map(row => ({ id: row.id, at: row.occurredAtHours, importance: row.kind === 'schedule_gap' ? 70 : row.kind === 'recorded_event' ? 90 : row.kind === 'scene_record' ? 80 : row.kind === 'intent_projection' ? 40 : 25, text: row.title, activity: row.kind !== 'schedule_gap' ? row.title : '' })),
    ...memories.map(row => ({ id: row.id, at: row.occurredAtHours, importance: row.importance, text: row.description, activity: '' })),
  ];
  evidence.sort((a, b) => b.importance - a.importance || b.at - a.at || a.id.localeCompare(b.id));
  const keyEvents = evidence.slice(0, policy.maxKeyEventsPerPeriod).map(row => row.text.slice(0, 240));
  const activityHighlights = [...new Set(evidence.filter(row => row.activity).map(row => row.activity))].slice(0, policy.maxActivityHighlights);
  const omittedEvidenceCount = Math.max(0, evidence.length - keyEvents.length);
  const retentionNote = timeline.droppedEvidenceCount > 0
    ? `时间线累计有 ${timeline.droppedEvidenceCount} 条动态因容量上限被压缩，无法还原其具体分布与内容。` : '';
  const summaryText = evidence.length
    ? `本阶段保存了 ${evidence.length} 条可追溯动态证据。重点记录：${keyEvents.join('；')}。${omittedEvidenceCount ? `另有 ${omittedEvidenceCount} 条较低优先级记录未展开。` : ''}${retentionNote}`
    : `本阶段没有足够的已记录动态证据；不推断未记录经历，也不据此改变人物性格或喜好。${retentionNote}`;
  return { keyEvents, activityHighlights, evidenceRefs: evidence.map(row => row.id), omittedEvidenceCount, summaryText };
}

export function advanceCharacterPeriodSummaries(input: {
  character: Character;
  timeline?: CharacterActivityTimeline;
  nowHours: number;
  startYear: number;
  policy?: Partial<CharacterProfilePolicyV1>;
}): CharacterActivityTimeline {
  const policy = resolveCharacterProfilePolicy(input.policy);
  const timeline = input.timeline || ensureCharacterActivityTimeline(input.character, input.nowHours, policy);
  if (!Number.isFinite(input.nowHours) || input.nowHours < 0 || !Number.isFinite(input.startYear)) return timeline;
  const annualPeriodHours = timeline.annualPeriodHours ?? policy.annualPeriodHours;
  if (!Number.isSafeInteger(annualPeriodHours) || annualPeriodHours < 24 || annualPeriodHours > 24 * 366) {
    throw new Error('人物活动时间线年度周期无效，拒绝生成不确定的年度/十年总结');
  }
  let cursor = timeline.lastAnnualSummaryAtHours;
  const summaries = [...timeline.summaries];
  let generated = 0;
  while (input.nowHours - cursor >= annualPeriodHours && generated < policy.maxAnnualPeriodsPerTick) {
    const fromHours = cursor, toHours = cursor + annualPeriodHours;
    const index = Math.floor(toHours / annualPeriodHours);
    const annualPeriodIndex = Math.max(1, Math.floor((toHours - timeline.createdAtHours) / annualPeriodHours));
    const year = input.startYear + Math.floor(fromHours / annualPeriodHours);
    const evidence = summarizeEvidence(input.character, timeline, fromHours, toHours, policy);
    summaries.push({ id: `annual:${input.character.characterId || input.character.name}:${index}`, ruleId: 'character-period-summary-v1', policyVersion: 1,
      kind: 'annual', startYear: year, endYear: year, fromHours, toHours, generatedAtHours: input.nowHours,
      summaryText: `第 ${year} 年人物阶段总结：${evidence.summaryText}`.slice(0, policy.maxSummaryTextLength), keyEvents: evidence.keyEvents,
      activityHighlights: evidence.activityHighlights, evidenceRefs: evidence.evidenceRefs,
      profileSnapshot: profileSnapshot(input.character), omittedEvidenceCount: evidence.omittedEvidenceCount });
    cursor = toHours; generated += 1;
    if (annualPeriodIndex % policy.decadeYears === 0) {
      const annual = summaries.filter(row => row.kind === 'annual' && row.fromHours >= toHours - policy.decadeYears * annualPeriodHours && row.toHours <= toHours).slice(-policy.decadeYears);
      const decadeStartYear = annual[0]?.startYear ?? year - policy.decadeYears + 1;
      const decadeEvents = annual.flatMap(row => row.keyEvents).slice(0, policy.maxKeyEventsPerPeriod * 2);
      const decadeActivities = [...new Set(annual.flatMap(row => row.activityHighlights))].slice(0, policy.maxActivityHighlights * 2);
      const refs = annual.flatMap(row => row.evidenceRefs);
      summaries.push({ id: `decade:${input.character.characterId || input.character.name}:${decadeStartYear}-${year}`,
        ruleId: 'character-period-summary-v1', policyVersion: 1, kind: 'decade', startYear: decadeStartYear, endYear: year,
        fromHours: Math.max(timeline.createdAtHours, toHours - policy.decadeYears * annualPeriodHours), toHours, generatedAtHours: input.nowHours,
        summaryText: `${decadeStartYear}—${year} 年${policy.decadeYears === 10 ? '十年' : `${policy.decadeYears}年`}人物架构总结：归纳了 ${annual.length} 个年度阶段。${decadeEvents.length ? `重要经历：${decadeEvents.join('；')}。` : '该阶段缺少足够的已记录经历，不补写未经证实的内容。'}`.slice(0, policy.maxSummaryTextLength),
        keyEvents: decadeEvents, activityHighlights: decadeActivities, evidenceRefs: [...new Set(refs)],
        profileSnapshot: profileSnapshot(input.character), omittedEvidenceCount: Math.max(0, refs.length - decadeEvents.length) });
    }
  }
  return { ...timeline, summaries: summaries.slice(-policy.maxSummaryRecords), lastAnnualSummaryAtHours: cursor };
}
