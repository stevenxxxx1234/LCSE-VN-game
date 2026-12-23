/**
 * Small, dependency-injected transaction lifecycle used by the authoritative
 * mutation coordinator. It keeps the rollback guarantee testable without UI,
 * browser storage, or Zustand dependencies.
 */

export interface TransactionStartGuardInput {
  transactionReserved: boolean;
  activeTransaction: boolean;
  isLoading: boolean;
  allowWhileLoading?: boolean;
}

/**
 * Loading normally blocks a new authoritative transaction. The only opt-in
 * exception is a guarded setup/world-initialization command; reservation and an
 * already-active transaction always remain blocking.
 */
export function canStartAuthoritativeTransaction(input: TransactionStartGuardInput): boolean {
  return !input.transactionReserved
    && !input.activeTransaction
    && (!input.isLoading || input.allowWhileLoading === true);
}

export interface TransactionLifecycleAdapter {
  begin: () => Promise<string>;
  commit: (transactionId: string) => Promise<void>;
  rollback: (transactionId: string) => Promise<void>;
}

export async function runTransactionLifecycle<T>(
  adapter: TransactionLifecycleAdapter,
  execute: (transactionId: string) => Promise<T>,
): Promise<T> {
  const transactionId = await adapter.begin();
  try {
    const result = await execute(transactionId);
    await adapter.commit(transactionId);
    return result;
  } catch (primaryError) {
    try {
      await adapter.rollback(transactionId);
    } catch (rollbackError) {
      throw new AggregateError(
        [primaryError, rollbackError],
        `Authoritative mutation failed and rollback did not complete (transaction ${transactionId})`,
      );
    }
    throw primaryError;
  }
}
