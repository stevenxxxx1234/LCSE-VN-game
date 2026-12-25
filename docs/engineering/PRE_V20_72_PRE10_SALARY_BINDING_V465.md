# PRE-V20.72.0 / PRE-10 / V465 — finished-round salary binding

Extends V464 with a pure binding function for the persisted interview progress. It requires passed status, a unique current-round receipt, an explicit finish-now decision bound to the result fingerprint, and exactly one selected job and matching profession-fit job. Each opening's own annual salary is used; no multi-job salary aggregation.

The caller must resolve the actual application and opening from authoritative world state. This function does not grant employment, persist a quote, pay money, or bypass the existing C-layer approval and contract workflow.

Tests cover selected jobs, per-job bases, missing or stale decisions, continued status and duplicate receipts. Blocking CI added.

Status: IMPLEMENTED / CI_PENDING / PRE10_PARTIAL. Next: authoritative service binding, quote persistence and readback, negotiation and contract workflow; remaining PRE-10 and other preparatory units are not complete.
