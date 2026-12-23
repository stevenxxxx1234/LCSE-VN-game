export type TurnAuditEntry = {
  ts: number;
  mode: string;
  intent: string;
  dualMode?: { ok: boolean; step: string; message: string };
  /** Read-only trace of the normalized command request; does not grant authority. */
  actionRequest?: {
    requestId: string;
    source: string;
    schemaVersion: number;
    actionKind: string;
  };
  /** Summary of a validated narrative proposal; the audit record is not a commit receipt. */
  actionProposal?: {
    proposalId: string;
    accepted: boolean;
    changes: number;
  };
  actionKind?: string;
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
