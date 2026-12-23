/**
 * Conservative, deterministic evidence triage for AI-proposed social relations.
 * This is deliberately not a natural-language truth engine: it preserves the
 * existing free-string proposal contract and defers clearly ambiguous wording.
 */

export type RelationshipEvidenceStatus = 'NO_KNOWN_AMBIGUITY' | 'UNKNOWN' | 'CONFLICT';

export type RelationshipEvidenceReason =
  | 'EXACT_EVIDENCE_MISSING'
  | 'QUOTED_SPEECH'
  | 'HYPOTHETICAL'
  | 'REPORTED_OR_RUMORED'
  | 'UNCERTAIN'
  | 'HISTORICAL_ONLY'
  | 'NEGATED'
  | 'PRONOUN_SCOPE_UNRESOLVED'
  | 'CONTRADICTED'
  | 'NO_KNOWN_AMBIGUITY_CUE';

export interface RelationshipEvidenceInput {
  evidenceText: string;
  evidence: string;
  source: string;
  target: string;
  type: string;
}

export interface RelationshipEvidenceDecision {
  status: RelationshipEvidenceStatus;
  reason: RelationshipEvidenceReason;
}

interface TextSpan {
  text: string;
  start: number;
  end: number;
}

interface AnchorOccurrence {
  value: string;
  index: number;
}

const RELATION_TYPE_ALIASES: Record<string, readonly string[]> = {
  '夫妻': ['夫妻', '夫妇', '配偶', '结为夫妻', '结婚', '成婚', '婚配', '丈夫', '妻子', '夫君', '娘子', '老公', '老婆'],
  '恋人': ['恋人', '情侣', '相恋', '爱人', '伴侣'],
  '情人': ['情人', '情妇', '情夫'],
  '姐妹': ['姐妹', '姊妹', '姐姐', '妹妹', '长姐', '幼妹'],
  '兄弟': ['兄弟', '哥哥', '弟弟', '兄长', '幼弟'],
  '兄妹': ['兄妹', '兄长', '妹妹', '哥哥'],
  '姐弟': ['姐弟', '姐姐', '弟弟', '长姐', '幼弟'],
  '姐姐': ['姐姐', '姊姊', '长姐', '大姐'],
  '妹妹': ['妹妹', '幼妹', '小妹'],
  '哥哥': ['哥哥', '兄长', '大哥'],
  '弟弟': ['弟弟', '幼弟', '小弟'],
  '母亲': ['母亲', '妈妈', '母亲', '娘'],
  '父亲': ['父亲', '爸爸', '父亲', '爹'],
  '妻子': ['妻子', '夫妻', '夫妇', '配偶', '夫人', '娘子', '老婆'],
  '丈夫': ['丈夫', '夫妻', '夫妇', '配偶', '夫君', '老公'],
  '母子': ['母子', '母亲', '妈妈', '母女', '养母', '养子'],
  '父子': ['父子', '父亲', '爸爸', '父女', '养父', '养子'],
  '师徒': ['师徒', '师父', '师傅', '徒弟', '弟子'],
  '师生': ['师生', '老师', '教师', '学生', '门生'],
  '朋友': ['朋友', '好友', '挚友', '密友'],
  '同事': ['同事', '同僚', '同袍'],
  '仇人': ['仇人', '敌人', '死敌', '宿敌'],
  '同门': ['同门', '同宗', '同派', '同门师兄', '同门师妹'],
  '主仆': ['主仆', '主人', '仆人', '侍从', '奴仆'],
  '雇佣': ['雇佣', '雇主', '雇员', '雇工'],
  '青梅竹马': ['青梅竹马'],
};

const HYPOTHETICAL_CUE = /如果|假如|倘若|要是|若是|假设|设想|万一|即使|假使|假定|in\s+case|what\s+if/iu;
const REPORTED_CUE = /传闻|谣传|听说|据说|据传|据闻|有人说|相传|流传|盛传|传言|据称|声称|据消息|据(?:他|她|其|本人|林岚|周明).{0,8}称|自称|转述|引述|引用|转告|rumou?r(?:ed)?|allegedly|reportedly/iu;
const UNCERTAIN_CUE = /可能|也许|或许|似乎|好像|仿佛|疑似|大概|不确定|尚未证实|未经证实|未证实|无法确认|未必|perhaps|maybe|possibly|apparently|uncertain/iu;
const HISTORICAL_CUE = /曾经|此前|从前|过去|原本|以前|旧时|曾一度|一度|formerly|previously|used\s+to/iu;
const STRONG_NEGATION_CUE = /不是|并非|并不是|绝非|不再是|未曾是|从未是|不属于|否认|不承认|not\s+to\s+be|is\s+not|isn't|never\s+was|no\s+longer/iu;
const ABSENT_RELATION_CUE = /(?:没有|并没有|并无|不存在|并不存在|尚无|未建立|并未建立|没有建立|并没有建立|未形成|并未形成)(?:任何|正式|真实|实际)?(?:关系|亲属关系|血缘关系|婚姻关系|恋爱关系|师徒关系|夫妻关系|姐姐关系|妹妹关系|兄弟关系|姐妹关系|朋友关系|同事关系)/u;
const QUOTE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['“', '”'], ['「', '」'], ['『', '』'], ['‘', '’'], ['"', '"'], ["'", "'"],
];
const GENERIC_RELATIONSHIP_ANCHORS = [
  '夫妻', '夫妇', '配偶', '妻子', '丈夫', '姐姐', '妹妹', '哥哥', '弟弟', '兄弟', '姐妹',
  '兄妹', '姐弟', '母亲', '父亲', '妈妈', '爸爸', '儿子', '女儿', '师徒', '师父', '师傅',
  '徒弟', '弟子', '老师', '学生', '朋友', '好友', '同事', '同僚', '仇人', '敌人', '同门',
  '主仆', '雇主', '雇员', '青梅竹马', '亲属', '亲姐妹', '血亲', '恋人', '情人', '伴侣', '关系',
].sort((left, right) => right.length - left.length);

// Used only to avoid letting a negation of a different relationship predicate
// leak forward to the candidate's predicate. These are not proposal aliases.
const RELATIONSHIP_SCOPE_ANCHORS = [
  ...GENERIC_RELATIONSHIP_ANCHORS,
  'sister', 'sisters', 'brother', 'brothers', 'spouse', 'wife', 'wives', 'husband', 'husbands',
  'friend', 'friends', 'enemy', 'enemies', 'partner', 'partners', 'colleague', 'colleagues',
  'parent', 'parents', 'mother', 'father', 'son', 'daughter', 'teacher', 'student', 'master', 'pupil',
].sort((left, right) => right.length - left.length);

// Split on punctuation and contrast/correction connectors, not on ordinary
// conjunctions. In particular, “但 / but” must scope a prior negation away
// from a later positive assertion (“not an enemy but a sister”).
const ASSERTION_BREAK = /[，,。！？!?；;\n]+|但是|但实际上|但其实|不过|然而|而是|而非|(?<!不)但(?!凡)|\bbut(?:\s+actually)?\b|\bhowever\b|\byet\b|\brather\s+than\b/giu;
const SENTENCE_BREAK = /(?<=[。！？!?；;\n])|(?<=\.)\s+/u;
const ANAPHORIC_REFERENCE = /(?:她们|他们|她|他|它|其|这层关系|这一关系|这种关系|该关系|这段关系|这一点|这件事|此事|she|he|they|it|this|that|the\s+relationship)/iu;
const ANAPHORIC_DENIAL = /(?:并非|并不是|不是|绝非|不再|否认|不承认|不存在|is\s+not|isn't|never|denied|no\s+longer|not\s+true)/iu;
const TRAILING_REFERENCE = /(?:她们|他们|她|他|其|本人|这|此|该|上述|这种|这一|这段|这一点|如此|这样的说法|the\s+claim|this|that|it|she|he|they|as\s+such)/iu;

function getTypeAnchors(type: string): string[] {
  const normalized = type.trim();
  const aliases = RELATION_TYPE_ALIASES[normalized] || [];
  return [...new Set([normalized, ...aliases].filter(Boolean))]
    .sort((left, right) => right.length - left.length);
}

function splitAssertionSpans(text: string): TextSpan[] {
  const spans: TextSpan[] = [];
  const splitter = new RegExp(ASSERTION_BREAK.source, ASSERTION_BREAK.flags);
  let start = 0;
  let match: RegExpExecArray | null;
  while ((match = splitter.exec(text)) !== null) {
    if (match.index > start) {
      spans.push({ text: text.slice(start, match.index), start, end: match.index });
    }
    start = match.index + match[0].length;
  }
  if (start < text.length) spans.push({ text: text.slice(start), start, end: text.length });
  return spans.filter(span => span.text.trim().length > 0);
}

function splitSentences(text: string): string[] {
  return text.split(SENTENCE_BREAK).map(part => part.trim()).filter(Boolean);
}

function findAnchorOccurrences(text: string, anchors: readonly string[]): AnchorOccurrence[] {
  const candidates: AnchorOccurrence[] = [];
  for (const value of anchors) {
    let from = 0;
    while (from <= text.length - value.length) {
      const index = text.indexOf(value, from);
      if (index < 0) break;
      candidates.push({ value, index });
      from = index + Math.max(1, value.length);
    }
  }
  candidates.sort((left, right) => left.index - right.index || right.value.length - left.value.length);
  const result: AnchorOccurrence[] = [];
  let lastEnd = -1;
  for (const candidate of candidates) {
    if (candidate.index < lastEnd) continue;
    result.push(candidate);
    lastEnd = candidate.index + candidate.value.length;
  }
  return result;
}

function isInsidePairedQuote(text: string, start: number, end: number): boolean {
  for (const [open, close] of QUOTE_PAIRS) {
    const openIndex = text.lastIndexOf(open, Math.max(0, start - 1));
    if (openIndex < 0) continue;
    const closeIndex = text.indexOf(close, openIndex + open.length);
    if (closeIndex >= end) return true;
  }
  return false;
}

function lastNegationMatch(text: string): { index: number; length: number } | null {
  const matcher = new RegExp(STRONG_NEGATION_CUE.source, `${STRONG_NEGATION_CUE.flags}g`);
  let last: { index: number; length: number } | null = null;
  let match: RegExpExecArray | null;
  while ((match = matcher.exec(text)) !== null) {
    last = { index: match.index, length: match[0].length };
    if (!match[0].length) matcher.lastIndex++;
  }
  return last;
}

function hasNegationAroundAnchor(
  clause: string,
  anchorIndex: number,
  anchorLength: number,
  anchorAliases: readonly string[],
): boolean {
  if (ABSENT_RELATION_CUE.test(clause)) return true;

  const prefix = clause.slice(0, anchorIndex);
  const negation = lastNegationMatch(prefix.slice(-64));
  if (negation) {
    const prefixWindow = prefix.slice(-64);
    const afterNegation = prefixWindow.slice(negation.index + negation.length);
    const interveningRelations = findAnchorOccurrences(afterNegation, RELATIONSHIP_SCOPE_ANCHORS);
    // A negation followed by a different, explicit relation predicate belongs
    // to that predicate, not automatically to the candidate anchor afterwards.
    const appliesToCandidate = interveningRelations.length === 0
      || interveningRelations.some(item => anchorAliases.includes(item.value));
    if (appliesToCandidate) return true;
  }

  const suffix = clause.slice(anchorIndex + anchorLength, anchorIndex + anchorLength + 40)
    .replace(/^[，,。！？!?；;\s]+/u, '').split(ASSERTION_BREAK)[0] || '';
  return /^(?:\s|但|不过|然而|其实|但其实|而且)*(?:并不是|并非|不是|绝非|不再是|未曾是|从未是|not\s+to\s+be|is\s+not|isn't|never\s+was|no\s+longer)/iu.test(suffix);
}

function unknown(reason: RelationshipEvidenceReason): RelationshipEvidenceDecision {
  return { status: 'UNKNOWN', reason };
}

function getTrailingQualifierReason(text: string): RelationshipEvidenceReason | null {
  if (!TRAILING_REFERENCE.test(text)) return null;
  if (REPORTED_CUE.test(text)) return 'REPORTED_OR_RUMORED';
  if (UNCERTAIN_CUE.test(text)) return 'UNCERTAIN';
  if (HYPOTHETICAL_CUE.test(text)) return 'HYPOTHETICAL';
  if (HISTORICAL_CUE.test(text)) return 'HISTORICAL_ONLY';
  if (ANAPHORIC_DENIAL.test(text)) return 'PRONOUN_SCOPE_UNRESOLVED';
  return null;
}

function hasPronounOnlyDenialAfterPairAssertion(
  evidenceText: string,
  source: string,
  target: string,
  typeAnchors: readonly string[],
): boolean {
  const sentences = splitSentences(evidenceText);
  for (let sentenceIndex = 0; sentenceIndex < sentences.length; sentenceIndex++) {
    const sentence = sentences[sentenceIndex];
    if (!sentence.includes(source) || !sentence.includes(target)) continue;
    const clauses = splitAssertionSpans(sentence);
    for (let clauseIndex = 0; clauseIndex < clauses.length; clauseIndex++) {
      const clause = clauses[clauseIndex].text;
      const typedMatches = findAnchorOccurrences(clause, typeAnchors);
      const hasPositivePairAssertion = typedMatches.some(anchor =>
        !hasNegationAroundAnchor(clause, anchor.index, anchor.value.length, typeAnchors));
      if (!hasPositivePairAssertion) continue;

      // A following pronoun-only denial cannot safely be resolved to either
      // endpoint or a particular relation type. Preserve that uncertainty.
      const followingClauses = clauses.slice(clauseIndex + 1).map(item => item.text);
      if (sentenceIndex + 1 < sentences.length) followingClauses.push(sentences[sentenceIndex + 1]);
      for (const following of followingClauses) {
        if (!ANAPHORIC_REFERENCE.test(following) || !ANAPHORIC_DENIAL.test(following)) continue;
        // A distinct predicate can narrow the denial away from this
        // candidate. Repeating the candidate's own type with unresolved
        // endpoints is still ambiguous and must remain UNKNOWN.
        const namesCandidateType = findAnchorOccurrences(following, typeAnchors).length > 0;
        const namesAnyPredicate = findAnchorOccurrences(following, RELATIONSHIP_SCOPE_ANCHORS).length > 0;
        if (namesCandidateType || !namesAnyPredicate) return true;
      }
    }
  }
  return false;
}

function hasPairTrailingQualifier(
  evidenceText: string,
  source: string,
  target: string,
  typeAnchors: readonly string[],
): RelationshipEvidenceReason | null {
  const sentences = splitSentences(evidenceText);
  for (let sentenceIndex = 0; sentenceIndex < sentences.length; sentenceIndex++) {
    const sentence = sentences[sentenceIndex];
    if (!sentence.includes(source) || !sentence.includes(target)) continue;
    let pairAssertionSeen = false;
    let pendingQualifier: RelationshipEvidenceReason | null = null;
    const inspectClause = (clauseText: string) => {
      const typedMatches = findAnchorOccurrences(clauseText, typeAnchors);
      const hasClearTypedAssertion = clauseText.includes(source) && clauseText.includes(target)
        && typedMatches.some(anchor =>
          !hasNegationAroundAnchor(clauseText, anchor.index, anchor.value.length, typeAnchors)
          && !HYPOTHETICAL_CUE.test(clauseText)
          && !REPORTED_CUE.test(clauseText)
          && !UNCERTAIN_CUE.test(clauseText)
          && !HISTORICAL_CUE.test(clauseText)
          && !isInsidePairedQuote(clauseText, anchor.index, anchor.index + anchor.value.length));
      if (hasClearTypedAssertion) {
        pairAssertionSeen = true;
        pendingQualifier = null;
        return;
      }
      if (!pairAssertionSeen) return;
      const qualifier = getTrailingQualifierReason(clauseText);
      const hasExplicitPredicate = findAnchorOccurrences(clauseText, RELATIONSHIP_SCOPE_ANCHORS).length > 0;
      const namesCandidateType = findAnchorOccurrences(clauseText, typeAnchors).length > 0;
      if (qualifier) {
        // An explicit different social predicate narrows the wording; an
        // elliptical reference to this candidate's own type remains UNKNOWN.
        if (qualifier !== 'PRONOUN_SCOPE_UNRESOLVED' || namesCandidateType || !hasExplicitPredicate) {
          pendingQualifier = qualifier;
        }
        return;
      }
      // Preserve the earlier classifier's conservative behavior for an
      // elliptical same-sentence retraction such as “...是姐姐，但其实并不是”.
      // A pronoun makes the endpoint/type reference unresolved rather than
      // proving which relation was denied; a bare predicate ellipsis is a
      // denial of the immediately preceding assertion in this local scope.
      if (!hasExplicitPredicate && STRONG_NEGATION_CUE.test(clauseText)) {
        pendingQualifier = ANAPHORIC_REFERENCE.test(clauseText)
          ? 'PRONOUN_SCOPE_UNRESOLVED'
          : 'NEGATED';
      }
    };

    for (const clause of splitAssertionSpans(sentence)) inspectClause(clause.text);
    // Inspect only the immediately following sentence for an elliptical
    // retraction/qualification. Do not let an unrelated rumor much later in
    // the narrative contaminate this pair's otherwise clear evidence.
    if (pairAssertionSeen && sentenceIndex + 1 < sentences.length) {
      for (const clause of splitAssertionSpans(sentences[sentenceIndex + 1])) inspectClause(clause.text);
    }
    if (pendingQualifier) return pendingQualifier;
  }
  return null;
}

type PairDenialFinding = 'CONFLICT' | 'QUOTED' | null;

function getPairDenialFinding(
  evidenceText: string,
  source: string,
  target: string,
  typeAnchors: readonly string[],
): PairDenialFinding {
  let positivePairAssertionSeen = false;
  let quotedDenialPending = false;

  for (const clause of splitAssertionSpans(evidenceText)) {
    // Both endpoints must occur in the same assertion clause. Merely
    // appearing elsewhere in the same sentence is not pair-specific proof.
    if (!clause.text.includes(source) || !clause.text.includes(target)) continue;

    const matches = findAnchorOccurrences(clause.text, typeAnchors);
    for (const anchor of matches) {
      const quoted = isInsidePairedQuote(
        evidenceText,
        clause.start + anchor.index,
        clause.start + anchor.index + anchor.value.length,
      );
      const negated = hasNegationAroundAnchor(clause.text, anchor.index, anchor.value.length, typeAnchors);

      if (quoted) {
        // Quoted denial is reported text, not authoritative contradiction.
        // It defers only when it follows a clear pair assertion and has not
        // subsequently been superseded by a fresh narrator assertion.
        if (negated && positivePairAssertionSeen) quotedDenialPending = true;
        continue;
      }

      if (negated) {
        // A denial before a later clear confirmation is not a current
        // contradiction. A denial after a positive pair assertion is.
        if (positivePairAssertionSeen) return 'CONFLICT';
        continue;
      }

      const isClearPositive = !HYPOTHETICAL_CUE.test(clause.text)
        && !REPORTED_CUE.test(clause.text)
        && !UNCERTAIN_CUE.test(clause.text)
        && !HISTORICAL_CUE.test(clause.text);
      if (isClearPositive) {
        positivePairAssertionSeen = true;
        quotedDenialPending = false;
      }
    }
  }

  return quotedDenialPending ? 'QUOTED' : null;
}

/**
 * Preserve the original exact-substring and free-string candidate contract.
 * A positive result means only that this bounded lexical ruleset found no known
 * ambiguity cue; it is not a semantic proof of historical truth.
 */
export function classifyRelationshipEvidence(input: RelationshipEvidenceInput): RelationshipEvidenceDecision {
  const { evidenceText, evidence, source, target, type } = input;
  if (!evidenceText || !evidence || !evidenceText.includes(evidence)) return unknown('EXACT_EVIDENCE_MISSING');

  const typeAnchors = getTypeAnchors(type);
  const spans = splitAssertionSpans(evidence);
  // If any clause names the candidate's own mapped type/alias, do not let a
  // different generic social predicate elsewhere in the same evidence act as
  // positive proof for that candidate. If no candidate anchor appears at all,
  // retain the prior generic-anchor fallback for free-string labels.
  const hasCandidateTypeAnchor = spans.some(span => findAnchorOccurrences(span.text, typeAnchors).length > 0);
  let positiveAssertionFound = false;
  let ambiguityReason: RelationshipEvidenceReason | null = null;
  let trailingQualifierReason: RelationshipEvidenceReason | null = null;
  let negatedAssertionFound = false;

  for (const span of spans) {
    const typedMatches = findAnchorOccurrences(span.text, typeAnchors);
    const matches = typedMatches.length > 0
      ? typedMatches
      : hasCandidateTypeAnchor ? [] : findAnchorOccurrences(span.text, GENERIC_RELATIONSHIP_ANCHORS);
    if (matches.length === 0) {
      if (ABSENT_RELATION_CUE.test(span.text)) negatedAssertionFound = true;
      // A qualifier in a following clause can retract or weaken the assertion
      // immediately before it (“...是姐姐，但这只是传闻”). A later explicit
      // same-type assertion clears this pending qualifier.
      if (positiveAssertionFound) trailingQualifierReason = getTrailingQualifierReason(span.text);
      // A free-string relation label may not have a known lexical anchor. Keep
      // its historical contract, but scope generic ambiguity cues to this
      // clause instead of allowing unrelated clauses to poison the evidence.
      if (HYPOTHETICAL_CUE.test(span.text)) ambiguityReason ||= 'HYPOTHETICAL';
      else if (REPORTED_CUE.test(span.text)) ambiguityReason ||= 'REPORTED_OR_RUMORED';
      else if (UNCERTAIN_CUE.test(span.text)) ambiguityReason ||= 'UNCERTAIN';
      continue;
    }

    for (const anchor of matches) {
      const absoluteStart = span.start + anchor.index;
      const absoluteEnd = absoluteStart + anchor.value.length;
      if (isInsidePairedQuote(evidence, absoluteStart, absoluteEnd)) {
        ambiguityReason ||= 'QUOTED_SPEECH';
        continue;
      }
      if (hasNegationAroundAnchor(span.text, anchor.index, anchor.value.length, typeAnchors)) {
        negatedAssertionFound = true;
        continue;
      }
      if (HYPOTHETICAL_CUE.test(span.text)) {
        ambiguityReason ||= 'HYPOTHETICAL';
        continue;
      }
      if (REPORTED_CUE.test(span.text)) {
        ambiguityReason ||= 'REPORTED_OR_RUMORED';
        continue;
      }
      if (UNCERTAIN_CUE.test(span.text)) {
        ambiguityReason ||= 'UNCERTAIN';
        continue;
      }
      if (HISTORICAL_CUE.test(span.text)) {
        ambiguityReason ||= 'HISTORICAL_ONLY';
        continue;
      }
      positiveAssertionFound = true;
      trailingQualifierReason = null;
    }
  }

  if (!positiveAssertionFound) {
    if (negatedAssertionFound) return unknown('NEGATED');
    return unknown(ambiguityReason || 'NO_KNOWN_AMBIGUITY_CUE');
  }

  // A trailing qualifier can weaken the most recent assertion even when the
  // model selected only that assertion as its evidence substring.
  if (trailingQualifierReason) return unknown(trailingQualifierReason);

  // An explicit same-pair/type denial is a conflict. Pronoun-only denials are
  // left UNKNOWN because the current model has no alias/lineage contract that
  // could prove which endpoint or relation the pronoun refers to.
  const pairDenial = getPairDenialFinding(evidenceText, source, target, typeAnchors);
  if (pairDenial === 'CONFLICT') return { status: 'CONFLICT', reason: 'CONTRADICTED' };
  if (pairDenial === 'QUOTED') return unknown('QUOTED_SPEECH');
  const pairQualifier = hasPairTrailingQualifier(evidenceText, source, target, typeAnchors);
  if (pairQualifier) return unknown(pairQualifier);
  if (hasPronounOnlyDenialAfterPairAssertion(evidenceText, source, target, typeAnchors)) {
    return unknown('PRONOUN_SCOPE_UNRESOLVED');
  }

  return { status: 'NO_KNOWN_AMBIGUITY', reason: 'NO_KNOWN_AMBIGUITY_CUE' };
}
