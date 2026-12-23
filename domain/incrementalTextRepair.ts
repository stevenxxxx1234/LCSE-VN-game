/**
 * Keeps every previously compliant narrative sentence byte-for-byte intact.
 * A repair candidate is accepted only when sentence positions remain stable;
 * structural rewrites are rejected so the caller can spend another repair
 * round instead of silently replacing a whole scene.
 */
export interface IncrementalTextRepairResult {
  text: string;
  replacedSentenceIndexes: number[];
  preservedSentenceCount: number;
}

function splitNarrativeSentences(value: string): string[] {
  const matches = value.match(/[^。！？!?；;\n]+[。！？!?；;\n]*/gu);
  return matches?.length ? matches : (value ? [value] : []);
}

export function preserveCompliantNarrativeText(
  previousText: string,
  candidateText: string,
  isWholeTextCompliant: (text: string) => boolean,
  isSentenceCompliant: (sentence: string) => boolean,
): IncrementalTextRepairResult | null {
  const previous = String(previousText ?? '');
  const candidate = String(candidateText ?? '');
  if (!previous.trim()) {
    return isWholeTextCompliant(candidate)
      ? { text: candidate, replacedSentenceIndexes: [], preservedSentenceCount: 0 }
      : null;
  }
  // Never accept a rewrite to text that already passed all existing checks.
  if (isWholeTextCompliant(previous)) {
    return { text: previous, replacedSentenceIndexes: [], preservedSentenceCount: splitNarrativeSentences(previous).length };
  }

  const oldSentences = splitNarrativeSentences(previous);
  const newSentences = splitNarrativeSentences(candidate);
  if (oldSentences.length !== newSentences.length) return null;

  const replacedSentenceIndexes: number[] = [];
  let preservedSentenceCount = 0;
  const merged = oldSentences.map((sentence, index) => {
    if (isSentenceCompliant(sentence)) {
      preservedSentenceCount += 1;
      return sentence;
    }
    replacedSentenceIndexes.push(index);
    return newSentences[index];
  });

  // If the only failure is a cross-sentence/context rule, there is no safe
  // sentence-level patch boundary. Reject rather than rewrite compliant text.
  if (replacedSentenceIndexes.length === 0) return null;
  const text = merged.join('');
  if (!text.trim()) return null;
  return { text, replacedSentenceIndexes, preservedSentenceCount };
}

export type PayloadPathSegment = string | number;

function parsePayloadPath(fieldPath: string, rootLabel: string): PayloadPathSegment[] | null {
  if (fieldPath === rootLabel) return [];
  const prefix = `${rootLabel}.`;
  if (!fieldPath.startsWith(prefix)) return null;
  const source = fieldPath.slice(prefix.length);
  const segments: PayloadPathSegment[] = [];
  let cursor = 0;
  const token = /^(?:\.([A-Za-z_$][\w$-]*)|\[(\d+)\])/u;
  // The first object property has no leading dot after the root label.
  const first = /^([A-Za-z_$][\w$-]*)/u.exec(source);
  if (!first) return null;
  segments.push(first[1]);
  cursor = first[0].length;
  while (cursor < source.length) {
    const match = token.exec(source.slice(cursor));
    if (!match) return null;
    if (match[1] !== undefined) segments.push(match[1]);
    else segments.push(Number(match[2]));
    cursor += match[0].length;
  }
  return segments;
}

function readPath(root: unknown, segments: readonly PayloadPathSegment[]): unknown {
  let current = root;
  for (const segment of segments) {
    if (typeof segment === 'number') {
      if (!Array.isArray(current) || segment < 0 || segment >= current.length) return undefined;
      current = current[segment];
    } else {
      if (!current || typeof current !== 'object' || Array.isArray(current)
          || !Object.prototype.hasOwnProperty.call(current, segment)) return undefined;
      current = (current as Record<string, unknown>)[segment];
    }
  }
  return current;
}

function writePath(root: unknown, segments: readonly PayloadPathSegment[], value: string): unknown | null {
  if (!segments.length) return null;
  const clone = (node: unknown, index: number): unknown | null => {
    const segment = segments[index];
    const last = index === segments.length - 1;
    if (typeof segment === 'number') {
      if (!Array.isArray(node) || segment < 0 || segment >= node.length) return null;
      const next = node.slice();
      if (last) next[segment] = value;
      else {
        const child = clone(node[segment], index + 1);
        if (child === null) return null;
        next[segment] = child;
      }
      return next;
    }
    if (!node || typeof node !== 'object' || Array.isArray(node)
        || !Object.prototype.hasOwnProperty.call(node, segment)) return null;
    const next = { ...(node as Record<string, unknown>) };
    if (last) next[segment] = value;
    else {
      const child = clone((node as Record<string, unknown>)[segment], index + 1);
      if (child === null) return null;
      next[segment] = child;
    }
    return next;
  };
  return clone(root, 0);
}

export interface SingleFieldTextRepair {
  value: unknown;
  path: PayloadPathSegment[];
  replacement: string;
}

/**
 * Prepare a fail-closed repair of exactly the string leaf named by a policy
 * error. The caller can then merge narrative sentence-level preservation and,
 * for non-narrative fields, re-apply this one replacement after that merge.
 */
export function prepareSingleFieldTextRepair(
  previous: unknown,
  candidate: unknown,
  fieldPath: string,
  rootLabel: string,
): SingleFieldTextRepair | null {
  const path = parsePayloadPath(fieldPath, rootLabel);
  if (!path?.length) return null;
  const previousValue = readPath(previous, path);
  const candidateValue = readPath(candidate, path);
  if (typeof previousValue !== 'string' || typeof candidateValue !== 'string'
      || previousValue === candidateValue) return null;
  const value = writePath(previous, path, candidateValue);
  return value === null ? null : { value, path, replacement: candidateValue };
}

export function applySingleFieldTextRepair(
  target: unknown,
  repair: Pick<SingleFieldTextRepair, 'path' | 'replacement'>,
): unknown | null {
  return writePath(target, repair.path, repair.replacement);
}

export function isNarrativeTextPath(path: readonly PayloadPathSegment[], cruise: boolean): boolean {
  if (cruise) {
    return typeof path[0] === 'string' && path[0] === 'storySegments'
      && typeof path[1] === 'number'
      && (path[2] === 'story' || path[2] === 'choices' || path[2] === 'interactionChoices');
  }
  return path[0] === 'storySegment'
    && (path[1] === 'story' || path[1] === 'choices' || path[1] === 'interactionChoices');
}
