export type TurnAuditEntry = {
  ts: number;
  mode: string;
  intent: string;
  dualMode?: { ok: boolean; step: string; message: string };
  strippedFields?: string[];
  notes?: string[];
};

const MAX = 50;
let log: TurnAuditEntry[] = [];

export function auditAppend(e: TurnAuditEntry) {
  log = [...log.slice(-(MAX - 1)), e];
  if (typeof console !== 'undefined') {
    console.info('[turnAudit]', e.mode, e.dualMode?.ok === false ? e.dualMode : 'ok', e.strippedFields || []);
  }
}

export function auditList(): TurnAuditEntry[] {
  return [...log];
}

export function auditClear() {
  log = [];
}
