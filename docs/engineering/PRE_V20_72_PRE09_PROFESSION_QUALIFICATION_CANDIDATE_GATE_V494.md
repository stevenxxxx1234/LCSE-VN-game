# PRE-09/V494 — Profession Qualification Credential Candidate Gate

## Unit identity
- Unit: `PRE-09/V494`
- Parent: `b66dfc569d36d7b06f92e98bf8502125812681f4229ec14b0f0c2f1b36f024ae`
- Depends on: V492 exact Job Profile candidate boundary; V475 qualification credential rules; V493 Character-owned credential ledger.
- Requirement trace: PRE-09 profession entry requirements and V20.79 hiring/promotion chain in `VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展.docx`.

## Delivered
- Replaces the prior always-UNKNOWN qualification placeholder with a read-only check against the candidate's separately persisted V493 credential ledger.
- Required qualifications are the union of pinned Profession Definition entry requirements and exact Job Profile requirements.
- A matching credential must be integrity-valid, currently active at the authoritative world-hour snapshot, owned by this Character, and issued against the exact Profession Definition identity being hired into.
- A materialized empty ledger or missing/expired/revoked/wrong-profession qualification blocks the candidate. A legacy Character with no ledger, an invalid ledger, or missing world-hour evidence returns UNKNOWN, never a pass.
- Search, NPC application and C-layer hiring pass the same current world-hour snapshot into the gate; C-layer pre-write evaluates the current Character and vacancy again.
- Career-grade progression, prerequisite profession history, aptitude, course completion, book study, tool ownership and facility access remain UNKNOWN until their authoritative evidence ledgers/runtimes exist.

## Protected behavior
- No credential is inferred from legacy `professionQualifications`, skill tiers, contracts, course metadata, book/tool catalog entries, or AI text.
- Existing unbound vacancies continue to use their original rules.
- Existing position tier, quota, salary/payroll, employment and membership semantics are unchanged.
- The evaluator does not mutate credentials or decide issuer authority.

## Verification
Adds `test:v494-profession-qualification-candidate-gate` to the blocking workflow. Coverage includes active matching credential, empty/absent ledger, invalid fingerprint, missing world time, exact expiry boundary, revocation and wrong-profession mismatch.


## V494-R1 test-harness correction
The test now uses `null` (not `undefined`) for the missing world-hour case, because the local helper's default parameter otherwise replaces `undefined` with the normal world-hour. The expiry boundary now evaluates the *same expired credential* immediately before and at its expiry hour. The compilation command also includes the model-extension files used by the established V492 strict test compilation. Runtime policy is unchanged.


## V494-R2 cross-unit regression correction
After V494 replaced the V492 qualification placeholder with the Character-owned credential-ledger evaluator, the earlier V492 test still asserted the placeholder's old reason code. Its status assertion remained correct (`UNKNOWN`), but the reason changed to the more precise `CHARACTER_CREDENTIAL_LEDGER_NOT_MATERIALIZED`. The shared V492 regression now asserts the current V494 runtime contract; no production logic was modified by this repair.
