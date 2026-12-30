import { assertAuthoritativeCommandMetaLogic } from './lcse/unifiedMetaLogicBoundary';

/** Versioned command envelope for all authoritative game mutations. */
export type GameCommandType =
  | 'character.create'
  | 'character.update'
  | 'character.remove'
  | 'character.purge'
  | 'character.rename'
  | 'character.clear'
  | 'character.profession-qualification.credential.issue'
  | 'character.profession-qualification.credential.revoke'
  | 'character.profession-course.completion.record'
  | 'character.profession-career.progress'
  | 'territory.affiliation.grant'
  | 'territory.affiliation.end'
  | 'territory.governance.charter.establish'
  | 'territory.governance.authority.configure'
  | 'territory.governance.city.delegate'
  | 'territory.governance.city.revoke'
  | 'territory.state.initialize'
  | 'territory.claim.submit'
  | 'territory.claim.review'
  | 'territory.claim.withdraw'
  | 'territory.state.legal-owner.change'
  | 'territory.state.controller.change'
  | 'territory.state.sovereignty.change'
  | 'territory.population.initialize'
  | 'territory.population.census-adjust'
  | 'territory.population.profile-update'
  | 'faction.admission.apply'
  | 'faction.admission.withdraw'
  | 'faction.admission.approve'
  | 'faction.admission.reject'
  | 'faction.admission.interview.prepare'
  | 'faction.admission.interview.select'
  | 'faction.admission.interview.materialize'
  | 'faction.admission.interview.strategy.configure'
  | 'faction.admission.interview.evaluate'
  | 'faction.admission.interview.scene.commit'
  | 'faction.admission.interview.result.record'
  | 'faction.admission.interview.round.decision'
  | 'faction.admission.interview.salary.accept'
  | 'faction.cohort.member.materialize'
  | 'equipment.equip'
  | 'equipment.unequip'
  | 'combat.resolve-basic-attack'
  | 'combat.resolve-round'
  | 'combat.disposition'
  | 'crafting.execute'
  | 'economy.service.deliver'
  | 'economy.currency.transfer'
  | 'economy.asset.purchase'
  | 'economy.asset.sell'
  | 'inheritance.distribute'
  | 'npc-agent.decide'
  | 'npc.work.execute'
  | 'npc.social.execute'
  | 'npc.job.apply'
  | 'npc.job.review'
  | 'world.advance'
  | 'world.initialize'
  | 'relationship.set'
  | 'relationship.remove'
  | 'world.npc-schedule'
  | 'world.scheduled-task.enqueue'
  | 'world.scheduled-task.cancel'
  | 'world.events.add'
  | 'world.events.remove'
  | 'world.events.confirm'
  | 'world.events.confirm-all'
  | 'world.countries.set'
  | 'world.technique-library.create'
  | 'world.technique-library.bulk-create'
  | 'world.technique-library.snapshot-import'
  | 'world.technique-library.update'
  | 'world.technique-library.duplicate'
  | 'world.technique-library.retire'
  | 'world.technique-library.delete'
  | 'world.technique-example.create'
  | 'world.technique-example.update'
  | 'world.technique-example.duplicate'
  | 'world.technique-example.lock'
  | 'world.technique-example.retire'
  | 'world.technique-example.delete'
  | 'world.profession-library.create'
  | 'world.profession-library.bulk-create'
  | 'world.profession-library.update'
  | 'world.profession-library.activate'
  | 'world.profession-library.duplicate'
  | 'world.profession-library.retire'
  | 'world.profession-qualification-library.create'
  | 'world.profession-qualification-library.bulk-create'
  | 'world.profession-qualification-library.update'
  | 'world.profession-qualification-library.activate'
  | 'world.profession-qualification-library.duplicate'
  | 'world.profession-qualification-library.retire'
  | 'world.profession-qualification-issuer-registry.mutate'
  | 'world.profession-qualification-assessment.record'
  | 'world.profession-course-library.create'
  | 'world.profession-course-library.bulk-create'
  | 'world.profession-course-library.update'
  | 'world.profession-course-library.activate'
  | 'world.profession-course-library.duplicate'
  | 'world.profession-course-library.retire'
  | 'world.profession-course.offering.mutate'
  | 'world.profession-book-library.create'
  | 'world.profession-book-library.update'
  | 'world.profession-book-library.duplicate'
  | 'world.profession-book-library.activate'
  | 'world.profession-book-library.retire'
  | 'world.profession-tool-library.create'
  | 'world.profession-tool-library.update'
  | 'world.profession-tool-library.duplicate'
  | 'world.profession-tool-library.activate'
  | 'world.profession-tool-library.retire'
  | 'world.profession-facility-library.create'
  | 'world.profession-facility-library.bulk-create'
  | 'world.profession-facility-library.update'
  | 'world.profession-facility-library.duplicate'
  | 'world.profession-facility-library.retire'
  | 'world.profession-job-profile-library.create'
  | 'world.profession-job-profile-library.bulk-create'
  | 'world.profession-job-profile-library.update'
  | 'world.profession-job-profile-library.duplicate'
  | 'world.profession-job-profile-library.retire'
  | 'world.profession-job-profile-library.activate'
  | 'world.cultivation-map.set'
  | 'world.reset'
  | 'journal.goals.replace'
  | 'journal.goal.toggle-track'
  | 'journal.reset'
  | 'inventory.add'
  | 'item.transaction'
  | 'ability.skill.learn'
  | 'ability.skill.create'
  | 'ability.skill.forget'
  | 'ability.skill.train'
  | 'ability.skill.activate'
  | 'ability.skill.use'
  | 'ability.skill.teach'
  | 'inventory.rename'
  | 'inventory.remove'
  | 'inventory.reset'
  | 'economy.item.sell'
  | 'economy.book.purchase'
  | 'economy.income.settle'
  | 'profession.hire'
  | 'profession.terminate';

export interface GameCommand<TParameters = Record<string, unknown>> {
  schemaVersion: 1;
  commandId: string;
  commandType: GameCommandType;
  actorId: string;
  targetId: string | null;
  parameters: TParameters;
  expectedWorldVersion: number;
  expectedEntityVersion: number | null;
  origin: string;
  eventId: string;
  createdAt: number;
}

export interface GameCommandValidation { ok: boolean; errors: string[] }

/** Commands are persisted/audited, so parameters must be deterministic JSON values. */
const MAX_COMMAND_COLLECTION_ITEMS = 10_000;

function isJsonValue(value: unknown, seen: Set<object>, depth = 0): boolean {
  if (depth > 32) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object') return false;
  if (seen.has(value)) return false;

  if (Array.isArray(value)) {
    if (value.length > MAX_COMMAND_COLLECTION_ITEMS) return false;
    const ownKeys = Reflect.ownKeys(value);
    if (ownKeys.length !== value.length + 1 || ownKeys.some(key => key !== 'length'
      && (typeof key !== 'string' || !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length))) return false;
    seen.add(value);
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      // Sparse slots and accessor indices are not stable JSON array values.
      if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
        || !isJsonValue(descriptor.value, seen, depth + 1)) {
        seen.delete(value);
        return false;
      }
    }
    seen.delete(value);
    return true;
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  const ownKeys = Reflect.ownKeys(value);
  if (ownKeys.length > MAX_COMMAND_COLLECTION_ITEMS || ownKeys.some(key => typeof key !== 'string')) return false;
  const enumerableKeys = Object.keys(value);
  if (enumerableKeys.length !== ownKeys.length) return false; // Reject non-enumerable hidden properties.

  seen.add(value);
  for (const key of enumerableKeys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    // Accessors can run arbitrary code and cannot be safely fingerprinted.
    if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
      || !isJsonValue(descriptor.value, seen, depth + 1)) {
      seen.delete(value);
      return false;
    }
  }
  seen.delete(value);
  return true;
}

function isJsonValueSafely(value: unknown): boolean {
  try { return isJsonValue(value, new Set()); }
  catch { return false; }
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) as string;
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`;
}

export const GAME_COMMAND_TYPES: readonly GameCommandType[] = [
  'character.create',
  'character.update',
  'character.remove',
  'character.purge',
  'character.rename',
  'character.clear',
  'character.profession-qualification.credential.issue',
  'character.profession-qualification.credential.revoke',
  'character.profession-course.completion.record',
  'character.profession-career.progress',
  'territory.affiliation.grant',
  'territory.affiliation.end',
  'territory.governance.charter.establish',
  'territory.governance.authority.configure',
  'territory.governance.city.delegate',
  'territory.governance.city.revoke',
  'territory.state.initialize',
  'territory.claim.submit',
  'territory.claim.review',
  'territory.claim.withdraw',
  'territory.state.legal-owner.change',
  'territory.state.controller.change',
  'territory.state.sovereignty.change',
  'territory.population.initialize',
  'territory.population.census-adjust',
  'territory.population.profile-update',
  'faction.admission.apply',
  'faction.admission.withdraw',
  'faction.admission.approve',
  'faction.admission.reject',
  'faction.admission.interview.prepare',
  'faction.admission.interview.select',
  'faction.admission.interview.materialize',
  'faction.admission.interview.strategy.configure',
  'faction.admission.interview.evaluate',
  'faction.admission.interview.scene.commit',
  'faction.admission.interview.result.record',
  'faction.admission.interview.round.decision',
  'faction.admission.interview.salary.accept',
  'faction.cohort.member.materialize',
  'equipment.equip',
  'equipment.unequip',
  'combat.resolve-basic-attack',
  'combat.resolve-round',
  'combat.disposition',
  'crafting.execute',
  'economy.service.deliver',
  'economy.currency.transfer',
  'economy.asset.purchase',
  'economy.asset.sell',
  'inheritance.distribute',
  'npc-agent.decide',
  'npc.work.execute',
  'npc.social.execute',
  'npc.job.apply',
  'npc.job.review',
  'world.advance',
  'world.initialize',
  'relationship.set',
  'relationship.remove',
  'world.npc-schedule',
  'world.scheduled-task.enqueue',
  'world.scheduled-task.cancel',
  'world.events.add',
  'world.events.remove',
  'world.events.confirm',
  'world.events.confirm-all',
  'world.countries.set',
  'world.technique-library.create',
  'world.technique-library.bulk-create',
  'world.technique-library.snapshot-import',
  'world.technique-library.update',
  'world.technique-library.duplicate',
  'world.technique-library.retire',
  'world.technique-library.delete',
  'world.technique-example.create',
  'world.technique-example.update',
  'world.technique-example.duplicate',
  'world.technique-example.lock',
  'world.technique-example.retire',
  'world.technique-example.delete',
  'world.profession-library.create',
  'world.profession-library.bulk-create',
  'world.profession-library.update',
  'world.profession-library.activate',
  'world.profession-library.duplicate',
  'world.profession-library.retire',
  'world.profession-qualification-library.create',
  'world.profession-qualification-library.bulk-create',
  'world.profession-qualification-library.update',
  'world.profession-qualification-library.activate',
  'world.profession-qualification-library.duplicate',
  'world.profession-qualification-library.retire',
  'world.profession-qualification-issuer-registry.mutate',
  'world.profession-qualification-assessment.record',
  'world.profession-course-library.create',
  'world.profession-course-library.bulk-create',
  'world.profession-course-library.update',
  'world.profession-course-library.activate',
  'world.profession-course-library.duplicate',
  'world.profession-course-library.retire',
  'world.profession-course.offering.mutate',
  'world.profession-book-library.create',
  'world.profession-book-library.update',
  'world.profession-book-library.duplicate',
  'world.profession-book-library.activate',
  'world.profession-book-library.retire',
  'world.profession-tool-library.create',
  'world.profession-tool-library.update',
  'world.profession-tool-library.duplicate',
  'world.profession-tool-library.activate',
  'world.profession-tool-library.retire',
  'world.profession-facility-library.create',
  'world.profession-facility-library.bulk-create',
  'world.profession-facility-library.update',
  'world.profession-facility-library.duplicate',
  'world.profession-facility-library.retire',
  'world.profession-job-profile-library.create',
  'world.profession-job-profile-library.bulk-create',
  'world.profession-job-profile-library.update',
  'world.profession-job-profile-library.duplicate',
  'world.profession-job-profile-library.retire',
  'world.profession-job-profile-library.activate',
  'world.cultivation-map.set',
  'world.reset',
  'journal.goals.replace',
  'journal.goal.toggle-track',
  'journal.reset',
  'inventory.add',
  'item.transaction',
  'ability.skill.learn',
  'ability.skill.create',
  'ability.skill.forget',
  'ability.skill.train',
  'ability.skill.activate',
  'ability.skill.use',
  'ability.skill.teach',
  'inventory.rename',
  'inventory.remove',
  'inventory.reset',
  'economy.item.sell',
  'economy.book.purchase',
  'economy.income.settle',
  'profession.hire',
  'profession.terminate'
];

export function isGameCommandType(value: unknown): value is GameCommandType {
  return typeof value === 'string' && (GAME_COMMAND_TYPES as readonly string[]).includes(value);
}

function randomId(prefix: string): string {
  const cryptoApi = globalThis.crypto;
  return cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? `${prefix}_${cryptoApi.randomUUID()}`
    : `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function createGameCommand<TParameters extends Record<string, unknown>>(input: {
  commandType: GameCommandType;
  actorId?: string;
  targetId?: string | null;
  parameters?: TParameters;
  expectedWorldVersion: number;
  expectedEntityVersion?: number | null;
  origin: string;
  commandId?: string;
  eventId?: string;
  createdAt?: number;
}): GameCommand<TParameters> {
  return {
    schemaVersion: 1,
    commandId: input.commandId ?? randomId('cmd'),
    commandType: input.commandType,
    actorId: input.actorId ?? 'system',
    targetId: input.targetId ?? null,
    parameters: input.parameters ?? ({} as TParameters),
    expectedWorldVersion: input.expectedWorldVersion,
    expectedEntityVersion: input.expectedEntityVersion ?? null,
    origin: input.origin,
    eventId: input.eventId ?? randomId('evt'),
    createdAt: input.createdAt ?? Date.now(),
  };
}

export function validateGameCommand(value: unknown): GameCommandValidation {
  const errors: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, errors: ['GameCommand must be an object'] };
  const command = value as Record<string, any>;
  if (command.schemaVersion !== 1) errors.push('Unsupported GameCommand schema version');
  if (typeof command.commandId !== 'string' || !command.commandId.trim()) errors.push('Missing commandId');
  if (!isGameCommandType(command.commandType)) errors.push('Unknown commandType');
  if (typeof command.actorId !== 'string' || !command.actorId.trim()) errors.push('Missing actorId');
  if (!(command.targetId === null || (typeof command.targetId === 'string' && command.targetId.trim()))) errors.push('Invalid targetId');
  if (!command.parameters || typeof command.parameters !== 'object' || Array.isArray(command.parameters)) errors.push('parameters must be an object');
  else if (!isJsonValueSafely(command.parameters)) errors.push('parameters must contain only finite, acyclic plain JSON values');
  if (!Number.isSafeInteger(command.expectedWorldVersion) || command.expectedWorldVersion < 0) errors.push('Invalid expectedWorldVersion');
  if (!(command.expectedEntityVersion === null || (Number.isSafeInteger(command.expectedEntityVersion) && command.expectedEntityVersion >= 0))) errors.push('Invalid expectedEntityVersion');
  if (typeof command.origin !== 'string' || !command.origin.trim()) errors.push('Missing origin');
  if (typeof command.eventId !== 'string' || !command.eventId.trim()) errors.push('Missing eventId');
  if (!Number.isFinite(command.createdAt) || command.createdAt < 0) errors.push('Invalid createdAt');
  return { ok: errors.length === 0, errors };
}

export class GameCommandConflictError extends Error {
  constructor(message: string) { super(message); this.name = 'GameCommandConflictError'; }
}

/**
 * Synchronous command executor. It validates version preconditions and protects
 * against duplicate command IDs during the current process lifetime. The game
 * transaction layer remains responsible for durable rollback/persistence.
 */
export function fingerprintGameCommand(command: GameCommand): string {
  // Version fields are preconditions, not command semantics. Excluding them lets a
  // retry after a successful commit resolve to the original result instead of
  // appearing to be a different command merely because the world version advanced.
  const { createdAt: _createdAt, eventId: _eventId, expectedWorldVersion: _worldVersion,
    expectedEntityVersion: _entityVersion, ...semanticCommand } = command;
  if (!isJsonValueSafely(semanticCommand)) throw new TypeError('GameCommand cannot be fingerprinted: command contains non-JSON values');
  try { return canonicalJson(semanticCommand); }
  catch { throw new TypeError('GameCommand cannot be fingerprinted: command contains unsafe object properties'); }
}

export interface GameCommandCommitNotice {
  command: GameCommand;
  fingerprint: string;
  worldVersionBefore: number;
  worldVersionAfter: number;
  result: unknown;
}

export class GameCommandExecutor {
  private readonly completed = new Map<string, { fingerprint: string; result: unknown }>();
  private readonly inFlight = new Map<string, { fingerprint: string; promise: Promise<unknown> }>();
  private readonly maxCompleted = 20_000;
  private commitObserver: ((notice: GameCommandCommitNotice) => void) | null = null;

  setCommitObserver(observer: ((notice: GameCommandCommitNotice) => void) | null): void {
    this.commitObserver = observer;
  }

  restoreCompleted(records: readonly { commandId: string; fingerprint: string; result?: unknown }[]): void {
    this.completed.clear();
    for (const record of records.slice(-this.maxCompleted)) {
      if (typeof record.commandId !== 'string' || !record.commandId || typeof record.fingerprint !== 'string' || !record.fingerprint) continue;
      this.completed.set(record.commandId, { fingerprint: record.fingerprint, result: record.result });
    }
  }

  /** Checks a command's durable-in-this-process idempotency record before side effects. */
  getCompletedResult<T>(command: GameCommand): { found: true; result: T } | { found: false } {
    const validation = validateGameCommand(command);
    if (!validation.ok) throw new Error(`GameCommand rejected: ${validation.errors.join('; ')}`);
    const fingerprint = fingerprintGameCommand(command);
    const prior = this.completed.get(command.commandId);
    if (!prior) return { found: false };
    if (prior.fingerprint !== fingerprint) {
      throw new GameCommandConflictError(`Command ID ${command.commandId} was reused with a different payload`);
    }
    return { found: true, result: prior.result as T };
  }

  execute<T>(
    command: GameCommand,
    context: {
      getWorldVersion: () => number;
      getEntityVersion: (entityId: string) => number | undefined;
      incrementWorldVersion: () => void;
    },
    handler: () => T,
  ): T {
    const validation = validateGameCommand(command);
    if (!validation.ok) throw new Error(`GameCommand rejected: ${validation.errors.join('; ')}`);
    const fingerprint = fingerprintGameCommand(command);
    const prior = this.completed.get(command.commandId);
    if (prior) {
      if (prior.fingerprint !== fingerprint) throw new GameCommandConflictError(`Command ID ${command.commandId} was reused with a different payload`);
      return prior.result as T;
    }
    const pending = this.inFlight.get(command.commandId);
    if (pending) {
      if (pending.fingerprint !== fingerprint) {
        throw new GameCommandConflictError(`Command ID ${command.commandId} is in flight with a different payload`);
      }
      throw new GameCommandConflictError(`Command ID ${command.commandId} is in flight asynchronously; replay it through executeAsync`);
    }

    const actualWorldVersion = context.getWorldVersion();
    if (actualWorldVersion !== command.expectedWorldVersion) {
      throw new GameCommandConflictError(`World version conflict: expected ${command.expectedWorldVersion}, actual ${actualWorldVersion}`);
    }
    const actualEntityVersion = command.targetId ? context.getEntityVersion(command.targetId) : undefined;
    if (command.targetId && command.expectedEntityVersion !== null) {
      if (actualEntityVersion === undefined || actualEntityVersion !== command.expectedEntityVersion) {
        throw new GameCommandConflictError(`Entity version conflict for ${command.targetId}`);
      }
    }

    assertAuthoritativeCommandMetaLogic({
      commandId: command.commandId,
      commandType: command.commandType,
      actorId: command.actorId,
      targetId: command.targetId,
      expectedWorldVersion: command.expectedWorldVersion,
      actualWorldVersion,
      expectedEntityVersion: command.expectedEntityVersion,
      actualEntityVersion,
      eventId: command.eventId,
      fingerprint,
      handlerAvailable: typeof handler === 'function',
      phase: 'PRE_EXECUTION',
    });

    const result = handler();
    assertAuthoritativeCommandMetaLogic({
      commandId: command.commandId,
      commandType: command.commandType,
      actorId: command.actorId,
      targetId: command.targetId,
      expectedWorldVersion: command.expectedWorldVersion,
      actualWorldVersion,
      expectedEntityVersion: command.expectedEntityVersion,
      actualEntityVersion,
      eventId: command.eventId,
      fingerprint,
      handlerAvailable: typeof handler === 'function',
      phase: 'RESULT_CORRESPONDENCE',
      resultKnown: true,
      result,
    });
    context.incrementWorldVersion();
    this.completed.set(command.commandId, { fingerprint, result });
    try {
      this.commitObserver?.({
        command, fingerprint, worldVersionBefore: actualWorldVersion,
        worldVersionAfter: context.getWorldVersion(), result,
      });
    } catch (observerError) {
      // Audit observers must never leave a successful game mutation half-applied.
      console.error('[domain-event-journal] commit observer failed', observerError);
    }
    if (this.completed.size > this.maxCompleted) {
      const oldest = this.completed.keys().next().value;
      if (oldest) this.completed.delete(oldest);
    }
    return result;
  }

  /**
   * Async sibling of execute(). The handler is awaited before the command is
   * marked complete, worldVersion advances, or the commit observer journals it.
   * This is required for multi-store admission workflows and async domain services.
   */
  async executeAsync<T>(
    command: GameCommand,
    context: {
      getWorldVersion: () => number;
      getEntityVersion: (entityId: string) => number | undefined;
      incrementWorldVersion: () => void;
    },
    handler: () => T | Promise<T>,
  ): Promise<T> {
    const validation = validateGameCommand(command);
    if (!validation.ok) throw new Error(`GameCommand rejected: ${validation.errors.join('; ')}`);
    const fingerprint = fingerprintGameCommand(command);
    const prior = this.completed.get(command.commandId);
    if (prior) {
      if (prior.fingerprint !== fingerprint) {
        throw new GameCommandConflictError(`Command ID ${command.commandId} was reused with a different payload`);
      }
      return prior.result as T;
    }

    const pending = this.inFlight.get(command.commandId);
    if (pending) {
      if (pending.fingerprint !== fingerprint) {
        throw new GameCommandConflictError(`Command ID ${command.commandId} is in flight with a different payload`);
      }
      return pending.promise as Promise<T>;
    }

    const actualWorldVersion = context.getWorldVersion();
    if (actualWorldVersion !== command.expectedWorldVersion) {
      throw new GameCommandConflictError(`World version conflict: expected ${command.expectedWorldVersion}, actual ${actualWorldVersion}`);
    }
    const actualEntityVersion = command.targetId ? context.getEntityVersion(command.targetId) : undefined;
    if (command.targetId && command.expectedEntityVersion !== null) {
      if (actualEntityVersion === undefined || actualEntityVersion !== command.expectedEntityVersion) {
        throw new GameCommandConflictError(`Entity version conflict for ${command.targetId}`);
      }
    }

    assertAuthoritativeCommandMetaLogic({
      commandId: command.commandId,
      commandType: command.commandType,
      actorId: command.actorId,
      targetId: command.targetId,
      expectedWorldVersion: command.expectedWorldVersion,
      actualWorldVersion,
      expectedEntityVersion: command.expectedEntityVersion,
      actualEntityVersion,
      eventId: command.eventId,
      fingerprint,
      handlerAvailable: typeof handler === 'function',
      phase: 'PRE_EXECUTION',
    });

    const pendingPromise = (async (): Promise<T> => {
      const result = await handler();
      assertAuthoritativeCommandMetaLogic({
        commandId: command.commandId,
        commandType: command.commandType,
        actorId: command.actorId,
        targetId: command.targetId,
        expectedWorldVersion: command.expectedWorldVersion,
        actualWorldVersion,
        expectedEntityVersion: command.expectedEntityVersion,
        actualEntityVersion,
        eventId: command.eventId,
        fingerprint,
        handlerAvailable: typeof handler === 'function',
        phase: 'RESULT_CORRESPONDENCE',
        resultKnown: true,
        result,
      });
      context.incrementWorldVersion();
      this.completed.set(command.commandId, { fingerprint, result });
      try {
        this.commitObserver?.({
          command, fingerprint, worldVersionBefore: actualWorldVersion,
          worldVersionAfter: context.getWorldVersion(), result,
        });
      } catch (observerError) {
        console.error('[domain-event-journal] commit observer failed', observerError);
      }
      if (this.completed.size > this.maxCompleted) {
        const oldest = this.completed.keys().next().value;
        if (oldest) this.completed.delete(oldest);
      }
      return result;
    })();
    this.inFlight.set(command.commandId, { fingerprint, promise: pendingPromise });
    try {
      return await pendingPromise;
    } finally {
      if (this.inFlight.get(command.commandId)?.promise === pendingPromise) {
        this.inFlight.delete(command.commandId);
      }
    }
  }

  clearProcessCache(): void {
    this.completed.clear();
    this.inFlight.clear();
  }
}

export const gameCommandExecutor = new GameCommandExecutor();
