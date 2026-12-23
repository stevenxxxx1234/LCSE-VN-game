import { createSaveOperationGate } from '../domain/saveOperationGate';
import {
  exportFullSave,
  importFullSave,
  restoreLatestPreImportBackup,
} from './persistentStorage';

/**
 * Single application entry point for player-facing save workflows.
 * Existing persistence, validation, migration, backup and atomic IDB logic
 * remain in their established modules; this layer only coordinates operations.
 */
const operationGate = createSaveOperationGate();

export const saveManager = Object.freeze({
  exportSave(): Promise<void> {
    return operationGate.runExclusive('导出存档', exportFullSave);
  },
  importSave(file: File): Promise<void> {
    return operationGate.runExclusive('导入存档', () => importFullSave(file));
  },
  restoreLatestPreImportBackup(): Promise<void> {
    return operationGate.runExclusive('恢复导入前备份', restoreLatestPreImportBackup);
  },
  isBusy(): boolean {
    return operationGate.isBusy();
  },
  currentOperation(): string | null {
    return operationGate.currentOperation();
  },
});
