import type { GameTurnMode } from './turnSnapshotContract';
import { createGameCommand, gameCommandExecutor, type GameCommandType } from '../domain/gameCommand';
import { runTransactionLifecycle } from '../domain/transactionBoundary';
import { ecsManager } from './ecsManager';
import { beginTurnTransaction, commitTurnTransaction, rollbackTurnTransaction, hasActiveTurnTransaction } from './turnTransaction';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import type { Character } from '../types';

export interface AuthoritativeMutationInput<T> {
  mode: GameTurnMode;
  commandType: GameCommandType;
  actorId: string;
  targetId?: string | null;
  origin: string;
  parameters: Record<string, unknown>;
  commandId?: string;
  eventId?: string;
  /** Snapshot version captured when a multi-entity plan was prepared. */
  expectedWorldVersion?: number;
  beforeExecute?: () => Promise<void>;
  /** Explicit setup-only exception for world.initialize while the UI shows generation progress. */
  allowWhileLoading?: boolean;
  mutate: () => T | Promise<T>;
}

/**
 * Single command boundary for authoritative domain writes. Standalone mutations
 * create a durable cross-store rollback point; nested mutations join the parent
 * transaction. Committed command/event records are restored during app hydration.
 */
export async function executeAuthoritativeMutation<T>(input: AuthoritativeMutationInput<T>): Promise<T> {
  const targetId = input.targetId ?? null;
  const initialTarget = targetId ? ecsManager.getComponent<Character>(targetId, 'character') : undefined;
  const preliminaryCommand = createGameCommand({
    commandType: input.commandType,
    actorId: input.actorId,
    targetId,
    expectedWorldVersion: input.expectedWorldVersion ?? (useGameStore.getState().worldVersion || 0),
    expectedEntityVersion: null,
    origin: input.origin,
    parameters: input.parameters,
    commandId: input.commandId,
    eventId: input.eventId,
  });

  // Check the durable idempotency projection before any preflight side effect.
  const replay = gameCommandExecutor.getCompletedResult<T>(preliminaryCommand);
  if (replay.found) return replay.result;
  if (targetId && !initialTarget) throw new Error(`正式写入目标角色不存在：${targetId}`);

  const executeInside = async (): Promise<T> => {
    await input.beforeExecute?.();
    const target = targetId ? ecsManager.getComponent<Character>(targetId, 'character') : undefined;
    if (targetId && !target) throw new Error(`正式写入目标角色不存在：${targetId}`);
    const command = {
      ...preliminaryCommand,
      expectedWorldVersion: input.expectedWorldVersion ?? (useGameStore.getState().worldVersion || 0),
      expectedEntityVersion: target?.entityVersion ?? null,
    };
    return gameCommandExecutor.executeAsync(command, {
      getWorldVersion: () => useGameStore.getState().worldVersion || 0,
      getEntityVersion: id => ecsManager.getComponent<Character>(id, 'character')?.entityVersion,
      incrementWorldVersion: () => useGameStore.getState()._incrementWorldVersion(),
    }, input.mutate);
  };

  if (input.allowWhileLoading && input.commandType !== 'world.initialize') {
    throw new Error('仅 world.initialize 命令可以在加载状态下申请初始化事务');
  }

  // A nested call is still command-validated and event-journaled, but its caller
  // owns the snapshot and is responsible for the single final commit barrier.
  if (hasActiveTurnTransaction()) return executeInside();

  return runTransactionLifecycle({
    begin: () => beginTurnTransaction(input.mode, { allowWhileLoading: input.allowWhileLoading }),
    commit: commitTurnTransaction,
    rollback: rollbackTurnTransaction,
  }, async () => executeInside());
}
