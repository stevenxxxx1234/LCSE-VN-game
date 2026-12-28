import { parseAuthoritativeEventJournal } from './domainEventRecovery';
import { preflightAndMigrateSaveOwnership } from './saveBundlePreflight';
import { SAVE_KEY_MIGRATIONS } from './saveMigrationRegistry';
import { normalizeLcseRuntimeSnapshot, validateLcseRuntimeSnapshot } from './lcse/persistence';
import { validateWorldTickRuntimeState } from './worldTickRuntime';
import { validateTechniqueDefinitionRecord } from './techniqueLibraryRules';
import { validateTechniqueTemplateExampleRecord } from './techniqueTemplateExamples';
import {
  createEmptyProfessionDefinitionLibraryStateV1,
  resolveCurrentProfessionDefinitionCatalogV1,
  validateProfessionDefinitionLibraryStateV1,
} from './professionDefinitionLibrary';
import { validateProfessionQualificationLibraryStateV1 } from './professionQualificationLibrary';
import { validateProfessionQualificationIssuerRegistryStateV1 } from './professionQualificationIssuerRegistry';
import { validateProfessionQualificationAssessmentLedgerV1 } from './professionQualificationAssessmentLedger';
import { validateProfessionCourseLibraryStateV1 } from './professionCourseCatalog';
import { validateProfessionCourseOfferingStateV1 } from './professionCourseOfferingRuntime';
import { PROFESSION_DEFINITION_CATALOG_V1 } from './professionDefinitionCatalog';
import { validateProfessionBookLibraryStateV1 } from './professionBookCatalog';
import { validateProfessionBookItemBindingStateV1 } from './professionBookItemBindingRules';
import { validateProfessionBookStudyReceiptLedgerV1 } from './professionBookStudyReceiptLedger';
import { validateProfessionToolLibraryStateV1 } from './professionToolCatalog';
import { validateProfessionToolItemBindingStateV1 } from './professionToolItemBindingRules';
import { validateProfessionFacilityLibraryStateV1 } from './professionFacilityCatalog';
import { validateProfessionJobProfileLibraryStateV1 } from './professionJobProfileLibrary';
import { validateProfessionJobProfileReferencesV1 } from './professionJobProfileReferenceBindings';
import { validateFemaleOnlyEquipmentSlotShape } from './characterEquipmentSlotRules';
import { isValidStoryArchiveSegments, MAX_STORY_ARCHIVE_SEGMENTS, isValidStoryArchiveManifest, isValidStoryArchiveEmbeddedPayload, isValidStoryArchiveLocalReference, type StoryArchiveSavePayload } from './storyArchiveRules';

/** Contract for complete game-state backups. API credentials and media blobs are excluded. */
export const SAVE_BUNDLE_FORMAT = 'vn-simulator-save' as const;
export const SAVE_BUNDLE_FORMAT_VERSION = 2 as const;
export const CURRENT_GAME_SCHEMA_VERSION = 30;
export const MAX_SAVE_BUNDLE_BYTES = 250 * 1024 * 1024;

/** Every key that contains persistent game state and is part of an exported save. */
export const CURRENT_GAME_SAVE_KEYS = [
  'visualNovelSetupSettings_v3',
  'visualNovelGameState_v9',
  'visualNovelCharacterState_v10',
  'visualNovelInventoryState_v1',
  'visualNovelCharacterInventories_v1',
  'visualNovelSystemInventory_v1',
  'visualNovelWorldState_v2',
  'visualNovelRelationEdges_v18',
  'visualNovelJournalState_v1',
  'visualNovelEroticStatus_v9',
  'visualNovelTurnHistory_v1',
  'visualNovelDomainEventJournal_v1',
  'visualNovelLcseRuntime_v1',
  'visualNovelStoryArchive_v1',
] as const;

/** Known historical keys accepted only so older official saves can be migrated. */
export const LEGACY_GAME_SAVE_KEYS = [
  'visualNovelGameState_v8',
  'visualNovelCharacterState_v8',
  'visualNovelSetupSettings_v2',
  'visualNovelSetupSettings_v1',
] as const;

export const ALLOWED_SAVE_KEYS = [...CURRENT_GAME_SAVE_KEYS, ...LEGACY_GAME_SAVE_KEYS] as const;
export type AllowedSaveKey = typeof ALLOWED_SAVE_KEYS[number];

const IGNORED_LEGACY_KEYS = new Set(['visualNovelSettings_v8']);
// Metadata from pre-SaveBundle flat JSON exports is not a persisted game key.
const LEGACY_FILE_METADATA_KEYS = new Set(['format', 'version', 'formatVersion', 'exportedAt', 'createdAt']);
const LEGACY_KEY_MIGRATIONS: Record<string, string> = Object.fromEntries(
  SAVE_KEY_MIGRATIONS.map(migration => [migration.sourceKey, migration.targetKey]),
);
const CURRENT_KEY_SET = new Set<string>(CURRENT_GAME_SAVE_KEYS);
const CREDENTIAL_FIELD = /api.?key|token|secret|password|credential|authorization/i;

export interface SaveBundleV2 {
  format: typeof SAVE_BUNDLE_FORMAT;
  formatVersion: typeof SAVE_BUNDLE_FORMAT_VERSION;
  gameSchemaVersion: number;
  createdAt: string;
  includedKeys: string[];
  data: Record<string, string | null>;
  /** Optional complete archive payload. Local world slots use a reference; standalone exports embed all immutable pages. */
  storyArchive?: StoryArchiveSavePayload;
  checksum: string;
}

export interface SaveBundleValidation {
  ok: boolean;
  bundle?: SaveBundleV2;
  error?: string;
  legacy?: boolean;
}

function isRecord(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}

/** FNV-1a detects accidental damage only; it is not a cryptographic signature. */
export function calculateSaveBundleChecksum(bundle: Omit<SaveBundleV2, 'checksum'>): string {
  const source = stableStringify(bundle);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function containsCredentialField(value: unknown, depth = 0): boolean {
  if (depth > 12) return true;
  if (!isRecord(value) && !Array.isArray(value)) return false;
  if (Array.isArray(value)) return value.some(item => containsCredentialField(item, depth + 1));
  return Object.entries(value).some(([key, child]) => CREDENTIAL_FIELD.test(key) || containsCredentialField(child, depth + 1));
}

function normalizeSetupSettings(parsed: unknown): string | null {
  if (!isRecord(parsed) || containsCredentialField(parsed)) throw new Error('开局设置存档结构无效或包含凭据字段');
  const allowed = new Set(['sparkText', 'storyDirectives', 'template', 'templateLibraryRecordId']);
  if (Object.keys(parsed).some(key => !allowed.has(key))) throw new Error('开局设置存档包含不支持的字段');
  if (parsed.sparkText !== undefined && typeof parsed.sparkText !== 'string') throw new Error('开局设置 sparkText 格式无效');
  if (parsed.storyDirectives !== undefined && typeof parsed.storyDirectives !== 'string') throw new Error('开局设置 storyDirectives 格式无效');
  if (parsed.templateLibraryRecordId !== undefined && parsed.templateLibraryRecordId !== null
      && (typeof parsed.templateLibraryRecordId !== 'string' || parsed.templateLibraryRecordId.length > 256)) {
    throw new Error('开局设置 templateLibraryRecordId 格式无效');
  }
  if (parsed.template !== undefined && parsed.template !== null) {
    if (!isRecord(parsed.template)) throw new Error('开局设置 template 格式无效');
    const template = parsed.template;
    const optionalString = (field: string) => {
      if (template[field] !== undefined && typeof template[field] !== 'string') throw new Error(`开局模板 ${field} 字段格式无效`);
    };
    for (const field of ['worldTitle', 'era', 'powerSystemName', 'worldRules', 'openingHint']) optionalString(field);
    if (template.cultivationRankNames !== undefined
        && (!Array.isArray(template.cultivationRankNames) || template.cultivationRankNames.length > 100
          || !template.cultivationRankNames.every((item: unknown) => typeof item === 'string'))) {
      throw new Error('开局模板 cultivationRankNames 字段格式无效');
    }
    const validateNamedRows = (field: string, requiredStrings: string[], optionalStrings: string[], numericFields: string[], booleanFields: string[] = []) => {
      const rows = template[field];
      if (rows === undefined) return;
      if (!Array.isArray(rows) || rows.length > 2_000) throw new Error(`开局模板 ${field} 必须是有效数组`);
      for (const row of rows) {
        if (!isRecord(row)) throw new Error(`开局模板 ${field} 包含无效条目`);
        for (const key of requiredStrings) if (typeof row[key] !== 'string') throw new Error(`开局模板 ${field}.${key} 格式无效`);
        for (const key of optionalStrings) if (row[key] !== undefined && typeof row[key] !== 'string') throw new Error(`开局模板 ${field}.${key} 格式无效`);
        for (const key of numericFields) if (row[key] !== undefined && (typeof row[key] !== 'number' || !Number.isFinite(row[key]))) throw new Error(`开局模板 ${field}.${key} 格式无效`);
        for (const key of booleanFields) if (row[key] !== undefined && typeof row[key] !== 'boolean') throw new Error(`开局模板 ${field}.${key} 格式无效`);
      }
    };
    validateNamedRows('characters', ['name', 'gender'], ['height', 'bodyType', 'cultivationLevelName', 'description', 'personalityTraitsText', 'motivation', 'identity', 'relationToProtagonist'], ['age', 'charm', 'cultivationAptitudeTier', 'spiritAptitudeTier', 'enlightenmentAptitudeTier', 'strengthAptitudeTier', 'agilityAptitudeTier', 'constitutionAptitudeTier', 'charmAptitudeTier'], ['isProtagonist']);
    validateNamedRows('factions', ['name'], ['description', 'territory'], ['tier']);
    validateNamedRows('cities', ['name'], ['region', 'description'], []);
    validateNamedRows('mapRegions', ['name', 'level'], ['parentName', 'description'], []);
  }
  return JSON.stringify(parsed);
}

function normalizePersistedStore(key: string, raw: string, allowLegacyState = false): string {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { throw new Error(`存档键 ${key} 的 JSON 已损坏`); }

  if (key === 'visualNovelSetupSettings_v3') {
    const normalized = normalizeSetupSettings(parsed);
    if (normalized === null) throw new Error('开局设置存档为空');
    return normalized;
  }
  if (key === 'visualNovelDomainEventJournal_v1') {
    const events = parseAuthoritativeEventJournal(raw);
    const normalized = { schemaVersion: 1, events };
    return JSON.stringify(normalized);
  }
  if (key === 'visualNovelLcseRuntime_v1') {
    const state = isRecord(parsed) && isRecord(parsed.state) ? parsed.state : parsed;
    const snapshot = normalizeLcseRuntimeSnapshot({ schemaVersion: 1, runs: isRecord(state) ? state.runs : undefined });
    if (!snapshot) throw new Error('LCSE 运行记录存档结构无效或无法迁移；拒绝导入');
    return JSON.stringify({ state: { runs: snapshot.runs }, version: 2 });
  }

  if (key === 'visualNovelStoryArchive_v1') {
    // v2 is a compact active-generation manifest. v1 Zustand arrays remain
    // accepted for one-time, lossless page migration on startup.
    if (isValidStoryArchiveManifest(parsed)) return JSON.stringify(parsed);
    const legacyState = isRecord(parsed) && isRecord(parsed.state) ? parsed.state : parsed;
    if (isRecord(legacyState) && legacyState.segments !== undefined && isValidStoryArchiveSegments(legacyState.segments)) {
      return JSON.stringify({ state: { segments: legacyState.segments }, version: 1 });
    }
    throw new Error('完整剧情归档 manifest 无效，或旧版场景数组包含重复 ID/无效结构');
  }

  // Official Zustand persist records use { state, version }. Earlier exports
  // occasionally stored the plain state object; accept that form only for migration.
  let envelope = parsed;
  if (allowLegacyState && isRecord(parsed) && !Object.hasOwn(parsed, 'state')) {
    envelope = { state: parsed, version: 0 };
  }
  if (!isRecord(envelope) || !isRecord(envelope.state)) throw new Error(`存档键 ${key} 缺少有效的 Zustand state`);
  if (envelope.version !== undefined && (!Number.isSafeInteger(envelope.version) || envelope.version < 0)) {
    throw new Error(`存档键 ${key} 的 persist version 无效`);
  }
  const state = envelope.state as Record<string, unknown>;
  const optionalShape = (field: string, predicate: (v: unknown) => boolean) => {
    if (state[field] !== undefined && !predicate(state[field])) throw new Error(`存档键 ${key} 的 ${field} 字段格式无效`);
  };
  if (key === 'visualNovelCharacterState_v10') {
    optionalShape('protagonistId', value => value === null || typeof value === 'string');
    optionalShape('ecsState', value => isRecord(value) && Object.values(value).every(entity => {
      if (!isRecord(entity) || !isRecord(entity.components) || !isRecord(entity.components.character)) return true;
      return validateFemaleOnlyEquipmentSlotShape(entity.components.character).ok;
    }));
  } else if (key === 'visualNovelInventoryState_v1') {
    optionalShape('inventory', Array.isArray);
  } else if (key === 'visualNovelCharacterInventories_v1') {
    optionalShape('inventories', isRecord);
    if (isRecord(state.inventories)) {
      for (const [characterId, items] of Object.entries(state.inventories)) {
        if (typeof characterId !== 'string' || !characterId.trim() || characterId.length > 256 || !Array.isArray(items)) throw new Error('角色个人背包存档包含无效容器');
      }
    }
  } else if (key === 'visualNovelSystemInventory_v1') {
    optionalShape('inventory', Array.isArray);
  } else if (key === 'visualNovelWorldState_v2') {
    optionalShape('worldEvents', Array.isArray);
    optionalShape('countries', Array.isArray);
    optionalShape('cultivationSystemMap', isRecord);
    optionalShape('worldTickRuntime', value => validateWorldTickRuntimeState(value).valid);
    // PRE-03 added these fields additively. Old saves may omit either field;
    // once present, every immutable version must validate before IDB mutation.
    optionalShape('techniqueLibrary', Array.isArray);
    if (Array.isArray(state.techniqueLibrary)) {
      const seen = new Set<string>();
      for (const definition of state.techniqueLibrary) {
        const errors = validateTechniqueDefinitionRecord(definition);
        if (errors.length) throw new Error(`存档功法库定义无效：${errors.join('；')}`);
        const row = definition as { definitionId: string; definitionVersion: number };
        const identity = `${row.definitionId}@${row.definitionVersion}`;
        if (seen.has(identity)) throw new Error(`存档功法库包含重复定义版本：${identity}`);
        seen.add(identity);
      }
    }
    optionalShape('professionDefinitionLibrary', value => {
      return validateProfessionDefinitionLibraryStateV1(value as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1).length === 0;
    });
    if (state.professionDefinitionLibrary !== undefined) {
      const errors = validateProfessionDefinitionLibraryStateV1(
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
      );
      if (errors.length) throw new Error(`职业定义库存档无效：${errors.join('；')}`);
    }
    const professionDefinitions = resolveCurrentProfessionDefinitionCatalogV1(
      state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
        || createEmptyProfessionDefinitionLibraryStateV1(),
      { includeRetired: true },
    );
    optionalShape('professionQualificationLibrary', value => {
      return validateProfessionQualificationLibraryStateV1(
        value as import('./professionQualificationLibrary').ProfessionQualificationLibraryStateV1,
        professionDefinitions,
      ).length === 0;
    });
    if (state.professionQualificationLibrary !== undefined) {
      const qualificationErrors = validateProfessionQualificationLibraryStateV1(
        state.professionQualificationLibrary as import('./professionQualificationLibrary').ProfessionQualificationLibraryStateV1,
        professionDefinitions,
      );
      if (qualificationErrors.length) {
        throw new Error(`职业资格定义库存档无效：${qualificationErrors.join('；')}`);
      }
    }
    optionalShape('professionQualificationIssuerRegistry', value => {
      return validateProfessionQualificationIssuerRegistryStateV1(
        value, Array.isArray(state.countries) ? state.countries : [],
      ).length === 0;
    });
    if (state.professionQualificationIssuerRegistry !== undefined) {
      const issuerRegistryErrors = validateProfessionQualificationIssuerRegistryStateV1(
        state.professionQualificationIssuerRegistry, Array.isArray(state.countries) ? state.countries : [],
      );
      if (issuerRegistryErrors.length) throw new Error('职业资格签发机构注册表存档无效：' + issuerRegistryErrors.join('；'));
    }
    optionalShape('professionQualificationAssessmentLedger', value => {
      if (['professionDefinitionLibrary', 'professionQualificationLibrary', 'professionCourseLibrary',
        'professionBookLibrary', 'professionToolLibrary', 'professionFacilityLibrary',
        'professionJobProfileLibrary', 'professionQualificationIssuerRegistry']
        .some(field => state[field] === undefined || state[field] === null)) return false;
      return validateProfessionQualificationAssessmentLedgerV1(value, {
        countries: Array.isArray(state.countries) ? state.countries : [],
        characters: [],
        professionDefinitionLibrary: state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
        professionQualificationLibrary: state.professionQualificationLibrary as import('./professionQualificationLibrary').ProfessionQualificationLibraryStateV1,
        professionQualificationIssuerRegistry: state.professionQualificationIssuerRegistry as import('./professionQualificationIssuerRegistry').ProfessionQualificationIssuerRegistryStateV1,
      }).length === 0;
    });
    if (state.professionQualificationAssessmentLedger !== undefined) {
      if (['professionDefinitionLibrary', 'professionQualificationLibrary', 'professionCourseLibrary',
        'professionBookLibrary', 'professionToolLibrary', 'professionFacilityLibrary',
        'professionJobProfileLibrary', 'professionQualificationIssuerRegistry']
        .some(field => state[field] === undefined || state[field] === null)) {
        throw new Error('职业资格考核台账缺少完整 PRE-09 目录或可信签发机构依赖。');
      }
      const assessmentErrors = validateProfessionQualificationAssessmentLedgerV1(
        state.professionQualificationAssessmentLedger, {
          countries: Array.isArray(state.countries) ? state.countries : [],
          characters: [],
          professionDefinitionLibrary: state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
          professionQualificationLibrary: state.professionQualificationLibrary as import('./professionQualificationLibrary').ProfessionQualificationLibraryStateV1,
          professionQualificationIssuerRegistry: state.professionQualificationIssuerRegistry as import('./professionQualificationIssuerRegistry').ProfessionQualificationIssuerRegistryStateV1,
        },
      );
      if (assessmentErrors.length) throw new Error('职业资格考核台账存档无效：' + assessmentErrors.join('；'));
    }
    optionalShape('professionCourseLibrary', value => {
      return validateProfessionCourseLibraryStateV1(
        value as import('./professionCourseCatalog').ProfessionCourseLibraryStateV1,
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
          || createEmptyProfessionDefinitionLibraryStateV1(),
      ).length === 0;
    });
    if (state.professionCourseLibrary !== undefined) {
      const courseErrors = validateProfessionCourseLibraryStateV1(
        state.professionCourseLibrary as import('./professionCourseCatalog').ProfessionCourseLibraryStateV1,
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
          || createEmptyProfessionDefinitionLibraryStateV1(),
      );
      if (courseErrors.length) {
        throw new Error(`职业课程定义库存档无效：${courseErrors.join('；')}`);
      }
    }
    const resolveSavedCourseDefinition = (courseId: string, version: number) =>
      (state.professionCourseLibrary as import('./professionCourseCatalog').ProfessionCourseLibraryStateV1 | undefined)
        ?.records?.find((row: any) => row?.definition?.id === courseId
          && row.definition.definitionVersion === version)?.definition || null;
    const resolveSavedProfessionDefinition = (professionId: string, version: number) => {
      const saved = (state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1 | undefined)
        ?.records?.find((row: any) => row?.definition?.id === professionId
          && row.definition.definitionVersion === version)?.definition;
      if (saved) return saved;
      return version === 1
        ? PROFESSION_DEFINITION_CATALOG_V1.find(row => row.id === professionId) || null
        : null;
    };
    optionalShape('professionCourseOfferingState', value => validateProfessionCourseOfferingStateV1({
      state: value as import('./professionCourseOfferingRuntime').ProfessionCourseOfferingStateV1,
      resolveCourse: resolveSavedCourseDefinition,
      resolveProfession: resolveSavedProfessionDefinition,
      nowWorldHours: Number.MAX_SAFE_INTEGER,
    }).length === 0);
    if (state.professionCourseOfferingState !== undefined) {
      const offeringErrors = validateProfessionCourseOfferingStateV1({
        state: state.professionCourseOfferingState as import('./professionCourseOfferingRuntime').ProfessionCourseOfferingStateV1,
        resolveCourse: resolveSavedCourseDefinition,
        resolveProfession: resolveSavedProfessionDefinition,
        nowWorldHours: Number.MAX_SAFE_INTEGER,
      });
      if (offeringErrors.length) throw new Error('职业课程 Offering/Session 存档无效：' + offeringErrors.join('；'));
    }
    optionalShape('professionBookLibrary', value => validateProfessionBookLibraryStateV1(
      value as import('./professionBookCatalog').ProfessionBookLibraryStateV1,
      state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
        || createEmptyProfessionDefinitionLibraryStateV1(),
    ).length === 0);
    if (state.professionBookLibrary !== undefined) {
      const errors = validateProfessionBookLibraryStateV1(
        state.professionBookLibrary as import('./professionBookCatalog').ProfessionBookLibraryStateV1,
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
          || createEmptyProfessionDefinitionLibraryStateV1(),
      );
      if (errors.length) throw new Error('professionBookLibrary invalid: ' + errors.join('；'));
    }
    optionalShape('professionBookItemBindingState', value => validateProfessionBookItemBindingStateV1(
      value as import('./professionBookItemBindingRules').ProfessionBookItemBindingStateV1,
      state.professionBookLibrary as import('./professionBookCatalog').ProfessionBookLibraryStateV1
        || { schemaVersion: 1, revision: 0, records: [] },
      state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
        || createEmptyProfessionDefinitionLibraryStateV1(),
    ).length === 0);
    if (state.professionBookItemBindingState !== undefined) {
      const bindingErrors = validateProfessionBookItemBindingStateV1(
        state.professionBookItemBindingState as import('./professionBookItemBindingRules').ProfessionBookItemBindingStateV1,
        state.professionBookLibrary as import('./professionBookCatalog').ProfessionBookLibraryStateV1
          || { schemaVersion: 1, revision: 0, records: [] },
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
          || createEmptyProfessionDefinitionLibraryStateV1(),
      );
      if (bindingErrors.length) throw new Error('professionBookItemBindingState invalid: ' + bindingErrors.join('；'));
    }
    optionalShape('professionBookStudyReceiptLedger', value => {
      if (['professionBookItemBindingState', 'professionBookLibrary', 'professionDefinitionLibrary']
        .some(field => state[field] === undefined || state[field] === null)) return false;
      return validateProfessionBookStudyReceiptLedgerV1(value as import('./professionBookStudyReceiptLedger').ProfessionBookStudyReceiptLedgerStateV1, {
        bookItemBindingState: state.professionBookItemBindingState as import('./professionBookItemBindingRules').ProfessionBookItemBindingStateV1,
        bookLibrary: state.professionBookLibrary as import('./professionBookCatalog').ProfessionBookLibraryStateV1,
        professionLibrary: state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
      }).length === 0;
    });
    if (state.professionBookStudyReceiptLedger !== undefined) {
      if (['professionBookItemBindingState', 'professionBookLibrary', 'professionDefinitionLibrary']
        .some(field => state[field] === undefined || state[field] === null)) {
        throw new Error('职业教材研修回执台账缺少实体书绑定或职业目录依赖。');
      }
      const receiptErrors = validateProfessionBookStudyReceiptLedgerV1(
        state.professionBookStudyReceiptLedger as import('./professionBookStudyReceiptLedger').ProfessionBookStudyReceiptLedgerStateV1,
        {
          bookItemBindingState: state.professionBookItemBindingState as import('./professionBookItemBindingRules').ProfessionBookItemBindingStateV1,
          bookLibrary: state.professionBookLibrary as import('./professionBookCatalog').ProfessionBookLibraryStateV1,
          professionLibrary: state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
        },
      );
      if (receiptErrors.length) throw new Error('职业教材研修回执台账存档无效：' + receiptErrors.join('；'));
    }
    optionalShape('professionToolLibrary', value => validateProfessionToolLibraryStateV1(
      value as import('./professionToolCatalog').ProfessionToolLibraryStateV1,
      state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
        || createEmptyProfessionDefinitionLibraryStateV1(),
    ).length === 0);
    if (state.professionToolLibrary !== undefined) {
      const errors = validateProfessionToolLibraryStateV1(
        state.professionToolLibrary as import('./professionToolCatalog').ProfessionToolLibraryStateV1,
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
          || createEmptyProfessionDefinitionLibraryStateV1(),
      );
      if (errors.length) throw new Error('professionToolLibrary invalid: ' + errors.join('；'));
    }
    optionalShape('professionToolItemBindingState', value => {
      if (state.professionToolLibrary === undefined || state.professionToolLibrary === null
        || state.professionDefinitionLibrary === undefined || state.professionDefinitionLibrary === null) return false;
      return validateProfessionToolItemBindingStateV1(
        value as import('./professionToolItemBindingRules').ProfessionToolItemBindingStateV1,
        state.professionToolLibrary as import('./professionToolCatalog').ProfessionToolLibraryStateV1,
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
      ).length === 0;
    });
    if (state.professionToolItemBindingState !== undefined) {
      if (state.professionToolLibrary === undefined || state.professionToolLibrary === null
        || state.professionDefinitionLibrary === undefined || state.professionDefinitionLibrary === null) {
        throw new Error('职业实体工具绑定台账缺少职业工具目录或职业定义目录依赖。');
      }
      const bindingErrors = validateProfessionToolItemBindingStateV1(
        state.professionToolItemBindingState as import('./professionToolItemBindingRules').ProfessionToolItemBindingStateV1,
        state.professionToolLibrary as import('./professionToolCatalog').ProfessionToolLibraryStateV1,
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
      );
      if (bindingErrors.length) throw new Error('professionToolItemBindingState invalid: ' + bindingErrors.join('；'));
    }
    optionalShape('professionFacilityLibrary', value => {
      return validateProfessionFacilityLibraryStateV1(
        value as import('./professionFacilityCatalog').ProfessionFacilityLibraryStateV1,
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
          || createEmptyProfessionDefinitionLibraryStateV1(),
      ).length === 0;
    });
    if (state.professionFacilityLibrary !== undefined) {
      const facilityErrors = validateProfessionFacilityLibraryStateV1(
        state.professionFacilityLibrary as import('./professionFacilityCatalog').ProfessionFacilityLibraryStateV1,
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
          || createEmptyProfessionDefinitionLibraryStateV1(),
      );
      if (facilityErrors.length) {
        throw new Error(`职业设施蓝图库存档无效：${facilityErrors.join('；')}`);
      }
    }
    optionalShape('professionJobProfileLibrary', value => {
      return validateProfessionJobProfileLibraryStateV1(
        value as import('./professionJobProfileLibrary').ProfessionJobProfileLibraryStateV1,
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
          || createEmptyProfessionDefinitionLibraryStateV1(),
      ).length === 0;
    });
    if (state.professionJobProfileLibrary !== undefined) {
      const profileErrors = validateProfessionJobProfileLibraryStateV1(
        state.professionJobProfileLibrary as import('./professionJobProfileLibrary').ProfessionJobProfileLibraryStateV1,
        state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1
          || createEmptyProfessionDefinitionLibraryStateV1(),
      );
      if (profileErrors.length) throw new Error(`职业岗位定义库存档无效：${profileErrors.join('；')}`);
    }
    const jobProfileReferenceErrors=validateProfessionJobProfileReferencesV1({
      professionDefinitionLibrary:state.professionDefinitionLibrary as import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1|undefined,
      professionQualificationLibrary:state.professionQualificationLibrary as import('./professionQualificationLibrary').ProfessionQualificationLibraryStateV1|undefined,
      professionCourseLibrary:state.professionCourseLibrary as import('./professionCourseCatalog').ProfessionCourseLibraryStateV1|undefined,
      professionBookLibrary:state.professionBookLibrary as import('./professionBookCatalog').ProfessionBookLibraryStateV1|undefined,
      professionToolLibrary:state.professionToolLibrary as import('./professionToolCatalog').ProfessionToolLibraryStateV1|undefined,
      professionFacilityLibrary:state.professionFacilityLibrary as import('./professionFacilityCatalog').ProfessionFacilityLibraryStateV1|undefined,
      professionJobProfileLibrary:state.professionJobProfileLibrary as import('./professionJobProfileLibrary').ProfessionJobProfileLibraryStateV1|undefined,
    });
    if(jobProfileReferenceErrors.length)throw new Error('职业岗位标准引用冲突：'+jobProfileReferenceErrors.join('；'));
    optionalShape('techniqueTemplateExamples', Array.isArray);
    if (Array.isArray(state.techniqueTemplateExamples)) {
      const seen = new Set<string>();
      for (const example of state.techniqueTemplateExamples) {
        const errors = validateTechniqueTemplateExampleRecord(example);
        if (errors.length) throw new Error(`存档功法范例无效：${errors.join('；')}`);
        const row = example as { exampleId: string; exampleVersion: number };
        const identity = `${row.exampleId}@${row.exampleVersion}`;
        if (seen.has(identity)) throw new Error(`存档功法范例包含重复版本：${identity}`);
        seen.add(identity);
      }
    }
  } else if (key === 'visualNovelRelationEdges_v18') {
    optionalShape('edges', isRecord);
  } else if (key === 'visualNovelJournalState_v1') {
    optionalShape('goals', Array.isArray);
    optionalShape('rumors', Array.isArray);
    optionalShape('trackedGoalId', value => value === null || typeof value === 'string');
  } else if (key === 'visualNovelEroticStatus_v9') {
    optionalShape('cards', isRecord);
  } else if (key === 'visualNovelTurnHistory_v1') {
    optionalShape('snapshots', Array.isArray);
  } else if (key === 'visualNovelGameState_v9') {
    optionalShape('storyHistory', Array.isArray);
    optionalShape('gameTimeInHours', value => typeof value === 'number' && Number.isFinite(value));
    optionalShape('worldVersion', value => Number.isSafeInteger(value) && Number(value) >= 0);
  }
  return JSON.stringify(envelope);
}

function canonicalizeData(rawData: Record<string, string | null>, allowLegacyState: boolean): Record<string, string | null> {
  const legacyValues: Record<string, Array<string | null>> = Object.create(null) as Record<string, Array<string | null>>;
  const currentValues: Record<string, string | null> = Object.create(null) as Record<string, string | null>;
  for (const [sourceKey, value] of Object.entries(rawData)) {
    if (!(ALLOWED_SAVE_KEYS as readonly string[]).includes(sourceKey)) throw new Error(`存档包含不允许导入的键：${sourceKey}`);
    if (value !== null && typeof value !== 'string') throw new Error(`存档键 ${sourceKey} 的内容必须是 JSON 字符串或 null`);
    if (IGNORED_LEGACY_KEYS.has(sourceKey)) continue;
    const migration = LEGACY_KEY_MIGRATIONS[sourceKey];
    const targetKey = migration || sourceKey;
    if (!CURRENT_KEY_SET.has(targetKey)) continue;
    const normalized = value === null ? null : normalizePersistedStore(targetKey, value, allowLegacyState || targetKey !== sourceKey);
    if (migration) {
      (legacyValues[targetKey] ||= []).push(normalized);
    } else {
      currentValues[targetKey] = normalized;
    }
  }
  // A non-null current key always wins over legacy aliases, regardless of input
  // property order. If only legacy aliases exist, conflicting values are rejected
  // rather than silently choosing whichever alias happened to be enumerated last.
  const canonical = Object.fromEntries(CURRENT_GAME_SAVE_KEYS.map(key => {
    const currentValue = currentValues[key];
    if (currentValue !== undefined && currentValue !== null) return [key, currentValue];
    const candidates = legacyValues[key] || [];
    if (candidates.length > 1 && candidates.some(value => value !== candidates[0])) {
      throw new Error(`存档中多个旧版键迁移到 ${key}，但内容冲突；拒绝猜测采用顺序`);
    }
    if (candidates.length > 0) return [key, candidates[0]];
    return [key, currentValue ?? null];
  }));
  // The checksum/field allowlist proves file integrity, not cross-Store safety.
  // Check and migrate the whole identity/ownership graph before any import writes.
  return preflightAndMigrateSaveOwnership(canonical);
}

export function createSaveBundle(input: {
  data: Record<string, string | null>;
  gameSchemaVersion?: number;
  createdAt?: string;
  allowEmpty?: boolean;
  storyArchive?: StoryArchiveSavePayload;
}): SaveBundleV2 {
  const data = canonicalizeData(input.data, false);
  if (!input.allowEmpty && !Object.values(data).some(value => value !== null)) throw new Error('没有找到可导出的游戏存档数据');
  const createdAt = input.createdAt ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(createdAt))) throw new Error('存档创建时间无效');
  const unsigned: Omit<SaveBundleV2, 'checksum'> = {
    format: SAVE_BUNDLE_FORMAT,
    formatVersion: SAVE_BUNDLE_FORMAT_VERSION,
    gameSchemaVersion: input.gameSchemaVersion ?? CURRENT_GAME_SCHEMA_VERSION,
    createdAt,
    includedKeys: Object.keys(data).sort(),
    data,
    ...(input.storyArchive ? { storyArchive: input.storyArchive } : {}),
  };
  if (input.storyArchive) {
    if (input.storyArchive.mode === 'embedded' && !isValidStoryArchiveEmbeddedPayload(input.storyArchive)) {
      throw new Error('完整剧情归档嵌入包结构或内容校验失败。');
    }
    if (input.storyArchive.mode === 'local-reference' && !isValidStoryArchiveLocalReference(input.storyArchive)) {
      throw new Error('完整剧情归档本地引用无效。');
    }
    const manifestRaw = data.visualNovelStoryArchive_v1;
    if (typeof manifestRaw !== 'string') throw new Error('完整剧情归档存档键缺失，不能生成 archive payload。');
    let manifest: any;
    try { manifest = JSON.parse(manifestRaw); } catch { throw new Error('完整剧情归档 manifest JSON 损坏。'); }
    if (input.storyArchive.mode === 'embedded') {
      if (!isValidStoryArchiveManifest(manifest) || manifest.activeGenerationId !== input.storyArchive.manifest.activeGenerationId
        || manifest.cursor !== input.storyArchive.manifest.cursor || manifest.worldId !== input.storyArchive.manifest.worldId) {
        throw new Error('完整剧情归档 embedded payload 与 save data manifest 不匹配。');
      }
    } else if (!isValidStoryArchiveManifest(manifest) || manifest.activeGenerationId !== input.storyArchive.generationId
      || manifest.cursor !== input.storyArchive.cursor || manifest.worldId !== input.storyArchive.worldId
      || manifest.pageCount !== input.storyArchive.pageCount) {
      throw new Error('完整剧情归档 local-reference 与 save data manifest 不匹配。');
    }
  }
  return { ...unsigned, checksum: calculateSaveBundleChecksum(unsigned) };
}


/** Complete replacement image: absent keys are cleared to prevent stale data leaking across imports. */
export function createSaveReplacementData(bundle: SaveBundleV2): Record<string, string | null> {
  return Object.fromEntries(CURRENT_GAME_SAVE_KEYS.map(key => [key, bundle.data[key] ?? null]));
}

function normalizeLegacyBundle(value: Record<string, unknown>): SaveBundleValidation {
  const legacyData = isRecord(value.data) ? value.data : value;
  const data: Record<string, string | null> = {};
  for (const [key, item] of Object.entries(legacyData)) {
    if (IGNORED_LEGACY_KEYS.has(key)) continue; // Historical settings may contain API credentials.
    if (LEGACY_FILE_METADATA_KEYS.has(key)) {
      const validMetadata = key === 'format' || key === 'exportedAt' || key === 'createdAt'
        ? typeof item === 'string'
        : typeof item === 'string' || (typeof item === 'number' && Number.isSafeInteger(item));
      if (!validMetadata) return { ok: false, error: `旧版存档元数据 ${key} 格式无效` };
      continue;
    }
    if (!(ALLOWED_SAVE_KEYS as readonly string[]).includes(key)) return { ok: false, error: `旧版存档包含不受支持的键：${key}` };
    if (item === null) data[key] = null;
    else if (typeof item === 'string') data[key] = item;
    else {
      try { data[key] = JSON.stringify(item); }
      catch { return { ok: false, error: `旧版存档键 ${key} 无法序列化` }; }
    }
  }
  try {
    const migrated = canonicalizeData(data, true);
    if (!Object.values(migrated).some(item => item !== null)) return { ok: false, error: '旧版存档中没有可恢复的游戏数据' };
    const bundle = createSaveBundle({ data: migrated, createdAt: typeof value.exportedAt === 'string' && Number.isFinite(Date.parse(value.exportedAt)) ? value.exportedAt : undefined });
    return { ok: true, bundle, legacy: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export function validateSaveBundle(value: unknown, options: { allowEmpty?: boolean } = {}): SaveBundleValidation {
  if (!isRecord(value)) return { ok: false, error: '存档文件必须是 JSON 对象' };
  const record = value;
  if (record.format !== SAVE_BUNDLE_FORMAT) return normalizeLegacyBundle(record);
  if (record.formatVersion !== SAVE_BUNDLE_FORMAT_VERSION) return { ok: false, error: '不支持的存档包版本' };
  if (!Number.isSafeInteger(record.gameSchemaVersion) || Number(record.gameSchemaVersion) < 1 || Number(record.gameSchemaVersion) > CURRENT_GAME_SCHEMA_VERSION) {
    return { ok: false, error: '游戏存档 schema 版本无效或高于当前版本' };
  }
  if (typeof record.createdAt !== 'string' || !Number.isFinite(Date.parse(record.createdAt))) return { ok: false, error: '存档创建时间无效' };
  if (!isRecord(record.data)) return { ok: false, error: '存档 data 字段缺失' };
  const rawData = record.data as Record<string, string | null>;
  const rawKeys = Object.keys(rawData).sort();
  if (!Array.isArray(record.includedKeys) || record.includedKeys.length !== rawKeys.length
      || record.includedKeys.some((key, index) => key !== rawKeys[index])) return { ok: false, error: 'includedKeys 与实际存档内容不一致' };
  for (const key of rawKeys) {
    if (!(ALLOWED_SAVE_KEYS as readonly string[]).includes(key)) return { ok: false, error: `存档包含不允许导入的键：${key}` };
    if (!(rawData[key] === null || typeof rawData[key] === 'string')) return { ok: false, error: `存档键 ${key} 的格式无效` };
  }
  const unsignedRaw: Omit<SaveBundleV2, 'checksum'> = {
    format: SAVE_BUNDLE_FORMAT,
    formatVersion: SAVE_BUNDLE_FORMAT_VERSION,
    gameSchemaVersion: Number(record.gameSchemaVersion),
    createdAt: String(record.createdAt),
    includedKeys: rawKeys,
    data: rawData,
    ...(record.storyArchive !== undefined ? { storyArchive: record.storyArchive as StoryArchiveSavePayload } : {}),
  };
  if (record.storyArchive !== undefined) {
    if (record.storyArchive?.mode === 'embedded' && !isValidStoryArchiveEmbeddedPayload(record.storyArchive)) return { ok: false, error: '存档完整剧情归档页缺失、哈希错误或顺序不连续' };
    if (record.storyArchive?.mode === 'local-reference' && !isValidStoryArchiveLocalReference(record.storyArchive)) return { ok: false, error: '存档完整剧情归档本地引用无效' };
    if (record.storyArchive?.mode !== 'embedded' && record.storyArchive?.mode !== 'local-reference') return { ok: false, error: '存档完整剧情归档模式不受支持' };
  }
  const expected = calculateSaveBundleChecksum(unsignedRaw);
  if (typeof record.checksum !== 'string' || record.checksum !== expected) return { ok: false, error: '存档完整性校验失败（checksum 不匹配）' };
  try {
    const data = canonicalizeData(rawData, Number(record.gameSchemaVersion) < CURRENT_GAME_SCHEMA_VERSION);
    if (!options.allowEmpty && !Object.values(data).some(item => item !== null)) return { ok: false, error: '存档中没有实际游戏数据' };
    const unsigned: Omit<SaveBundleV2, 'checksum'> = {
      format: SAVE_BUNDLE_FORMAT,
      formatVersion: SAVE_BUNDLE_FORMAT_VERSION,
      gameSchemaVersion: CURRENT_GAME_SCHEMA_VERSION,
      createdAt: String(record.createdAt),
      includedKeys: Object.keys(data).sort(),
      data,
      ...(record.storyArchive !== undefined ? { storyArchive: record.storyArchive as StoryArchiveSavePayload } : {}),
    };
    if (record.storyArchive) {
      const manifestRaw = data.visualNovelStoryArchive_v1;
      const manifest = typeof manifestRaw === 'string' ? JSON.parse(manifestRaw) : null;
      if (record.storyArchive.mode === 'embedded') {
        if (!isValidStoryArchiveManifest(manifest) || manifest.activeGenerationId !== record.storyArchive.manifest.activeGenerationId
          || manifest.cursor !== record.storyArchive.manifest.cursor || manifest.worldId !== record.storyArchive.manifest.worldId) {
          return { ok: false, error: 'embedded 剧情归档与 save data manifest 不匹配' };
        }
      } else if (!isValidStoryArchiveManifest(manifest) || manifest.activeGenerationId !== record.storyArchive.generationId
        || manifest.cursor !== record.storyArchive.cursor || manifest.worldId !== record.storyArchive.worldId
        || manifest.pageCount !== record.storyArchive.pageCount) {
        return { ok: false, error: 'local-reference 剧情归档与 save data manifest 不匹配' };
      }
    }
    return { ok: true, bundle: { ...unsigned, checksum: calculateSaveBundleChecksum(unsigned) }, legacy: false };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
