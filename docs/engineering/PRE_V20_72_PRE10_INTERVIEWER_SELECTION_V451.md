# PRE-V20.72.0 / PRE-10 — V451 interviewer selection transaction and C-layer source isolation

## Root-cause correction

V450's source preflight reused `validateFactionAdmissionSelection(plan, application.selection)` and fingerprinted the entire combined A/B/C selection and dimension-status map. PRE-10 interview is a C-layer employment workflow, while A territorial affiliation and B membership are independent dimensions. An A/B approval could therefore stale a still-pending C interview panel even though none of its C opening, skill choice, job description or applicant identity had changed.

V451 introduces `validateFactionAdmissionCSelection`, a domain-level validator that validates only selected C job-opening IDs, the applicant-selected skill per opening, active employment conflicts and the optional interviewer preference. It deliberately ignores global A/B plan errors, territorial issuer/reference errors and membership-policy errors. The source fingerprint anchors faction description/type, C status/selection, selected C opening snapshots and the applicant identity/life state. A/B decisions are deliberately excluded.

Candidate-name safety remains explicit: selected preview names are checked against the live Character registry before committing the selection. Unrelated Character creation does not invalidate the panel unless it actually collides with a selected name.

## Selection command

- Extends the versioned `playerInterview` status lifecycle and makes its revision monotonic.
- Adds a regression proving a valid C-only selection remains valid when the combined admission plan carries unrelated A/B validation errors.
- Registers `faction.admission.interview.select` as a distinct GameCommand type.
- Adds `selectPlayerJobInterviewersForAdmission`, which is protagonist-only, requires a current pending C application and a prepared three-candidate panel, and accepts exactly one to three unique IDs from those three drafts.
- Rechecks the C source fingerprint and selected candidate names before executing the command.
- Persists only status, selected IDs and revision in the existing application record under `executeAuthoritativeMutation`; verifies the authoritative application readback.
- Does not create Character entities, CharacterIds, relationship edges, B membership, C employment contracts, salaries, assets, items or permissions.

## Compatibility

Existing A/B/C semantics remain independent. Older applications without `playerInterview` remain valid. Existing prepared preview states hydrate with the expanded type; `candidate-drafts-ready` remains a supported status. The PRE-10 state remains optional and does not alter save bundle structure or NPC employer-review behavior.

## Verification

- Extends V450 source contract checks to pin C-only validation and fingerprint fields.
- Adds `test:v451-player-interviewer-selection-transaction` for the registered command, 1–3 selection boundary, optimistic source revalidation, name collision guard, readback and no-world-character-write contract.
- The full blocking workflow retains TypeScript, production-build, V387–V450 and existing dual-mode/NPC/persistence regression gates.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; interview rounds, evaluation and authoritative hire remain subsequent units.