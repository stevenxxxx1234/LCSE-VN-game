import type { Item } from '../types';
import { ItemType } from '../types';
import type { ProfessionBookLibraryStateV1 } from './professionBookCatalog';
import {
  fingerprintProfessionBookPhysicalItemV1,
  validateProfessionBookItemBindingStateV1,
  type ProfessionBookItemBindingRecordV1,
  type ProfessionBookItemBindingStateV1,
} from './professionBookItemBindingRules';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import type { ProfessionQualificationBookEvidenceV1 } from './professionQualificationRules';
import { assertWorldTextAllowed } from './worldContentPolicy';

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u;
const FINGERPRINT_PATTERN = /^[a-f0-9]{16}$/u;
const LEARNING_SOURCE_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,511}$/u;
const MAX_RECEIPTS = 100_000;

export interface ProfessionBookStudyReceiptV1 {
  schemaVersion: 1;
  revision: number;
  receiptId: string;
  requestId: string;
  sourceEventId: string;
  characterId: string;
  actorCharacterId: string;
  bookItemId: string;
  bookDefinitionId: string;
  bookDefinitionVersion: number;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  bindingVersion: number;
  itemFingerprint: string;
  learningSourceId: string;
  abilityId: string;
  startedAtWorldHours: number;
  completedAtWorldHours: number;
  studyHours: number;
}

export interface ProfessionBookStudyReceiptLedgerStateV1 {
  schemaVersion: 1;
  revision: number;
  records: ProfessionBookStudyReceiptV1[];
}

export interface ProfessionBookStudyReceiptContextV1 {
  bookItemBindingState: ProfessionBookItemBindingStateV1;
  bookLibrary: ProfessionBookLibraryStateV1;
  professionLibrary: ProfessionDefinitionLibraryStateV1;
}

export interface AppendProfessionBookStudyReceiptInputV1 {
  expectedRevision: number;
  requestId: string;
  sourceEventId: string;
  characterId: string;
  actorCharacterId: string;
  bookItem: Item;
  learningSourceId: string;
  abilityId: string;
  startedAtWorldHours: number;
  completedAtWorldHours: number;
  studyHours: number;
}

export interface ProfessionBookStudyEvidenceResolutionV1 {
  status: 'RESOLVED' | 'UNKNOWN' | 'CONFLICT';
  evidence: ProfessionQualificationBookEvidenceV1[];
  missingBookIds: string[];
  reasons: string[];
}

function cloneState(state: ProfessionBookStudyReceiptLedgerStateV1): ProfessionBookStudyReceiptLedgerStateV1 {
  return { ...state, records: state.records.map(record => ({ ...record })) };
}

function validWorldHour(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function bindingAtWorldHours(
  state: ProfessionBookItemBindingStateV1,
  itemId: string,
  worldHours: number,
): ProfessionBookItemBindingRecordV1 | null {
  const rows = state.records
    .filter(record => record.itemId === itemId && record.createdAtWorldHours <= worldHours)
    .sort((a, b) => a.bindingVersion - b.bindingVersion);
  const latest = rows[rows.length - 1];
  return latest?.changeKind === 'bind' ? latest : null;
}

function validateBindingContext(context: ProfessionBookStudyReceiptContextV1): string[] {
  if (!context || !context.bookItemBindingState || !context.bookLibrary || !context.professionLibrary) {
    return ['PROFESSION_BOOK_STUDY_RECEIPT_BINDING_CONTEXT_MISSING'];
  }
  return validateProfessionBookItemBindingStateV1(
    context.bookItemBindingState,
    context.bookLibrary,
    context.professionLibrary,
  );
}

function sameRequest(
  record: ProfessionBookStudyReceiptV1,
  input: AppendProfessionBookStudyReceiptInputV1,
  binding: ProfessionBookItemBindingRecordV1,
  itemFingerprint: string,
): boolean {
  return record.requestId === input.requestId
    && record.sourceEventId === input.sourceEventId
    && record.characterId === input.characterId
    && record.actorCharacterId === input.actorCharacterId
    && record.bookItemId === input.bookItem.id
    && record.bookDefinitionId === binding.bookDefinitionId
    && record.bookDefinitionVersion === binding.bookDefinitionVersion
    && record.professionDefinitionId === binding.professionDefinitionId
    && record.professionDefinitionVersion === binding.professionDefinitionVersion
    && record.bindingVersion === binding.bindingVersion
    && record.itemFingerprint === itemFingerprint
    && record.learningSourceId === input.learningSourceId
    && record.abilityId === input.abilityId
    && record.startedAtWorldHours === input.startedAtWorldHours
    && record.completedAtWorldHours === input.completedAtWorldHours
    && record.studyHours === input.studyHours;
}

export function createEmptyProfessionBookStudyReceiptLedgerV1(): ProfessionBookStudyReceiptLedgerStateV1 {
  return { schemaVersion: 1, revision: 0, records: [] };
}

export function validateProfessionBookStudyReceiptLedgerV1(
  state: ProfessionBookStudyReceiptLedgerStateV1,
  context: ProfessionBookStudyReceiptContextV1,
): string[] {
  const errors: string[] = [];
  if (!state || state.schemaVersion !== 1 || !Number.isSafeInteger(state.revision)
    || state.revision < 0 || !Array.isArray(state.records)
    || state.records.length > MAX_RECEIPTS || state.revision !== state.records.length) {
    return ['PROFESSION_BOOK_STUDY_RECEIPT_LEDGER_INVALID'];
  }
  const bindingErrors = validateBindingContext(context);
  if (bindingErrors.length) return bindingErrors.map(error => 'PROFESSION_BOOK_STUDY_RECEIPT_' + error);
  const receiptIds = new Set<string>();
  const requestIds = new Set<string>();
  const eventIds = new Set<string>();
  state.records.forEach((record, index) => {
    if (!record || record.schemaVersion !== 1 || record.revision !== index + 1
      || !ID_PATTERN.test(record.receiptId) || record.receiptId !== record.requestId
      || !ID_PATTERN.test(record.requestId) || !ID_PATTERN.test(record.sourceEventId)
      || !ID_PATTERN.test(record.characterId) || record.actorCharacterId !== record.characterId
      || !ID_PATTERN.test(record.bookItemId) || !ID_PATTERN.test(record.bookDefinitionId)
      || !Number.isSafeInteger(record.bookDefinitionVersion) || record.bookDefinitionVersion < 1
      || !ID_PATTERN.test(record.professionDefinitionId)
      || !Number.isSafeInteger(record.professionDefinitionVersion) || record.professionDefinitionVersion < 1
      || !Number.isSafeInteger(record.bindingVersion) || record.bindingVersion < 1
      || !FINGERPRINT_PATTERN.test(record.itemFingerprint)
      || !LEARNING_SOURCE_ID_PATTERN.test(record.learningSourceId) || !ID_PATTERN.test(record.abilityId)
      || !validWorldHour(record.startedAtWorldHours) || !validWorldHour(record.completedAtWorldHours)
      || !Number.isSafeInteger(record.studyHours) || record.studyHours < 1
      || record.completedAtWorldHours < record.startedAtWorldHours
      || record.studyHours > record.completedAtWorldHours - record.startedAtWorldHours) {
      errors.push('PROFESSION_BOOK_STUDY_RECEIPT_RECORD_INVALID:' + index);
      return;
    }
    if (receiptIds.has(record.receiptId) || requestIds.has(record.requestId) || eventIds.has(record.sourceEventId)) {
      errors.push('PROFESSION_BOOK_STUDY_RECEIPT_IDEMPOTENCY_CONFLICT:' + record.receiptId);
      return;
    }
    receiptIds.add(record.receiptId);
    requestIds.add(record.requestId);
    eventIds.add(record.sourceEventId);
    for (const [field, value] of Object.entries({
      receiptId: record.receiptId,
      requestId: record.requestId,
      sourceEventId: record.sourceEventId,
      characterId: record.characterId,
      bookItemId: record.bookItemId,
      bookDefinitionId: record.bookDefinitionId,
      professionDefinitionId: record.professionDefinitionId,
      learningSourceId: record.learningSourceId,
      abilityId: record.abilityId,
    })) {
      try {
        assertWorldTextAllowed(value, 'professionBookStudyReceipt.' + field);
      } catch {
        errors.push('PROFESSION_BOOK_STUDY_RECEIPT_CONTENT_POLICY_REJECTED:' + record.receiptId + ':' + field);
      }
    }
    const bindingAtStart = bindingAtWorldHours(context.bookItemBindingState, record.bookItemId, record.startedAtWorldHours);
    const bindingAtCompletion = bindingAtWorldHours(context.bookItemBindingState, record.bookItemId, record.completedAtWorldHours);
    const exactBinding = context.bookItemBindingState.records.find(row =>
      row.itemId === record.bookItemId && row.bindingVersion === record.bindingVersion && row.changeKind === 'bind');
    if (!bindingAtStart || !bindingAtCompletion
      || bindingAtStart.bindingVersion !== record.bindingVersion
      || bindingAtCompletion.bindingVersion !== record.bindingVersion
      || !exactBinding
      || exactBinding.bookDefinitionId !== record.bookDefinitionId
      || exactBinding.bookDefinitionVersion !== record.bookDefinitionVersion
      || exactBinding.professionDefinitionId !== record.professionDefinitionId
      || exactBinding.professionDefinitionVersion !== record.professionDefinitionVersion
      || exactBinding.itemFingerprint !== record.itemFingerprint
      || exactBinding.createdAtWorldHours > record.startedAtWorldHours) {
      errors.push('PROFESSION_BOOK_STUDY_RECEIPT_BINDING_PROVENANCE_INVALID:' + record.receiptId);
    }
  });
  return errors;
}

export function appendProfessionBookStudyReceiptV1(
  state: ProfessionBookStudyReceiptLedgerStateV1,
  input: AppendProfessionBookStudyReceiptInputV1,
  context: ProfessionBookStudyReceiptContextV1,
): ProfessionBookStudyReceiptLedgerStateV1 {
  const stateErrors = validateProfessionBookStudyReceiptLedgerV1(state, context);
  if (stateErrors.length) throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_LEDGER_INVALID:' + stateErrors.join('|'));
  if (!input || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0
    || !ID_PATTERN.test(input.requestId) || !ID_PATTERN.test(input.sourceEventId)
    || !ID_PATTERN.test(input.characterId) || input.actorCharacterId !== input.characterId
    || !input.bookItem || input.bookItem.type !== ItemType.PROFESSION_BOOK
    || !LEARNING_SOURCE_ID_PATTERN.test(input.learningSourceId) || !ID_PATTERN.test(input.abilityId)
    || !validWorldHour(input.startedAtWorldHours) || !validWorldHour(input.completedAtWorldHours)
    || !Number.isSafeInteger(input.studyHours) || input.studyHours < 1
    || input.completedAtWorldHours < input.startedAtWorldHours
    || input.studyHours > input.completedAtWorldHours - input.startedAtWorldHours) {
    throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_INPUT_INVALID');
  }
  try {
    assertWorldTextAllowed(input.requestId, 'professionBookStudyReceipt.requestId');
    assertWorldTextAllowed(input.sourceEventId, 'professionBookStudyReceipt.sourceEventId');
    assertWorldTextAllowed(input.characterId, 'professionBookStudyReceipt.characterId');
    assertWorldTextAllowed(input.bookItem.id, 'professionBookStudyReceipt.bookItemId');
    assertWorldTextAllowed(input.learningSourceId, 'professionBookStudyReceipt.learningSourceId');
    assertWorldTextAllowed(input.abilityId, 'professionBookStudyReceipt.abilityId');
  } catch {
    throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_CONTENT_POLICY_REJECTED');
  }
  const itemFingerprint = fingerprintProfessionBookPhysicalItemV1(input.bookItem);
  const bindingAtStart = bindingAtWorldHours(context.bookItemBindingState, input.bookItem.id, input.startedAtWorldHours);
  const bindingAtCompletion = bindingAtWorldHours(context.bookItemBindingState, input.bookItem.id, input.completedAtWorldHours);
  if (!bindingAtStart || !bindingAtCompletion) {
    throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_BOOK_NOT_BOUND_FOR_STUDY');
  }
  if (bindingAtStart.bindingVersion !== bindingAtCompletion.bindingVersion) {
    throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_BINDING_CHANGED_DURING_STUDY');
  }
  const binding = bindingAtCompletion;
  if (binding.itemFingerprint !== itemFingerprint) {
    throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_ITEM_FINGERPRINT_CONFLICT');
  }
  const existing = state.records.find(record => record.requestId === input.requestId);
  if (existing) {
    if (sameRequest(existing, input, binding, itemFingerprint)) return cloneState(state);
    throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_REQUEST_ID_CONFLICT');
  }
  if (state.records.some(record => record.sourceEventId === input.sourceEventId)) {
    throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_EVENT_ID_CONFLICT');
  }
  if (state.revision !== input.expectedRevision) {
    throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_REVISION_CONFLICT');
  }
  const next: ProfessionBookStudyReceiptLedgerStateV1 = {
    schemaVersion: 1,
    revision: state.revision + 1,
    records: [...state.records, {
      schemaVersion: 1,
      revision: state.revision + 1,
      receiptId: input.requestId,
      requestId: input.requestId,
      sourceEventId: input.sourceEventId,
      characterId: input.characterId,
      actorCharacterId: input.actorCharacterId,
      bookItemId: input.bookItem.id,
      bookDefinitionId: binding.bookDefinitionId,
      bookDefinitionVersion: binding.bookDefinitionVersion,
      professionDefinitionId: binding.professionDefinitionId,
      professionDefinitionVersion: binding.professionDefinitionVersion,
      bindingVersion: binding.bindingVersion,
      itemFingerprint,
      learningSourceId: input.learningSourceId,
      abilityId: input.abilityId,
      startedAtWorldHours: input.startedAtWorldHours,
      completedAtWorldHours: input.completedAtWorldHours,
      studyHours: input.studyHours,
    }],
  };
  const nextErrors = validateProfessionBookStudyReceiptLedgerV1(next, context);
  if (nextErrors.length) throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_NEXT_STATE_INVALID:' + nextErrors.join('|'));
  return next;
}

export function resolveProfessionBookStudyEvidenceV1(input: {
  state: ProfessionBookStudyReceiptLedgerStateV1;
  context: ProfessionBookStudyReceiptContextV1;
  characterId: string;
  professionDefinitionId: string;
  requiredBookIds: string[];
  nowWorldHours: number;
}): ProfessionBookStudyEvidenceResolutionV1 {
  const errors = validateProfessionBookStudyReceiptLedgerV1(input.state, input.context);
  if (errors.length) return { status: 'CONFLICT', evidence: [], missingBookIds: [], reasons: errors };
  if (!ID_PATTERN.test(input.characterId) || !ID_PATTERN.test(input.professionDefinitionId)
    || !Array.isArray(input.requiredBookIds) || !validWorldHour(input.nowWorldHours)
    || input.requiredBookIds.some(id => typeof id !== 'string' || !ID_PATTERN.test(id))
    || new Set(input.requiredBookIds).size !== input.requiredBookIds.length) {
    return {
      status: 'CONFLICT', evidence: [], missingBookIds: [],
      reasons: ['PROFESSION_BOOK_STUDY_EVIDENCE_INPUT_INVALID'],
    };
  }
  const evidence: ProfessionQualificationBookEvidenceV1[] = [];
  const missingBookIds: string[] = [];
  for (const bookId of input.requiredBookIds) {
    const receipt = input.state.records
      .filter(row => row.characterId === input.characterId
        && row.professionDefinitionId === input.professionDefinitionId
        && row.bookDefinitionId === bookId
        && row.completedAtWorldHours <= input.nowWorldHours)
      .sort((a, b) => a.completedAtWorldHours - b.completedAtWorldHours || a.revision - b.revision)[0];
    if (!receipt) {
      missingBookIds.push(bookId);
      continue;
    }
    evidence.push({
      bookId,
      studyReceiptId: receipt.receiptId,
      completedAtWorldHours: receipt.completedAtWorldHours,
      abilityId: receipt.abilityId,
    });
  }
  return {
    status: missingBookIds.length ? 'UNKNOWN' : 'RESOLVED',
    evidence,
    missingBookIds,
    reasons: missingBookIds.map(id => 'PROFESSION_BOOK_STUDY_EVIDENCE_MISSING:' + id),
  };
}
