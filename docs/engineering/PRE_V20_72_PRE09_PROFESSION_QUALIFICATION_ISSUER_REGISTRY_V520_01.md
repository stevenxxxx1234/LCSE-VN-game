# PRE-09/V520-01 — Trusted Profession Qualification Issuer Registry

## Unit identity
- Unit: PRE-09/V520-01
- Parent stage: V20.72.0 pre-stage / PRE-09 Profession, Education and Resource foundations
- Branch: feature/pre-01-02-technique-progression
- Verified checkpoint: f83da04e7f7881ef0b40cb61679c53e013056e3a36077d03be10316392d15f2f
- Verification: Run #1193 / 52060127001, **155/155 successful steps**, no failed or skipped steps
- Repository API pushed_at at verification checkpoint: 2026-12-27T05:01:38Z

## Problem found
V475 defined qualification issuer policy and a caller-shaped issuer snapshot with an accredited boolean; V493 added the Character-owned credential ledger, but neither supplied a persistent trusted source for issuer accreditation. A caller could otherwise claim accreditation when constructing the snapshot. The registry had to reuse the existing Qualification Definition and Character Credential ledgers, and it could not create another qualification catalog or invent a new institution entity model.

## Delivered
1. Added an append-only Profession Qualification Issuer Registry with a global revision and per-issuer version history. Each event stores stable issuer FactionId, immutable issuer-kind classification, action, derived status, world time, author CharacterId, reason and idempotency requestId.
2. Lifecycle transitions are constrained: register → registered; accredit → accredited; suspend → suspended; reinstate → accredited; revoke → revoked. Revoke is terminal. A suspended issuer must be explicitly reinstated; an already revoked issuer cannot be reactivated or re-registered.
3. The registry resolves issuer identity only through exactly one existing Faction with the same stable FactionId. Display name is derived from the current Faction name, not duplicated in registry state. Issuer kind is a registry classification of that existing Faction, not a new School/Government/Board entity type.
4. The trusted resolver derives the V475 issuer snapshot's accredited flag from registry status. A merely registered issuer resolves as not accredited; an accredited issuer resolves true; suspended and revoked issuers cannot resolve for new issuance. The qualification definition's allowedIssuerKinds and authorizedIssuerIds policies remain independently enforced by the existing evaluator.
5. Added a protagonist-only administrative mutation service using the existing GameCommand/TurnTransaction boundary, expected registry and issuer revisions, requestId idempotency, world-content-policy validation and authoritative readback. No mutation accepts a caller-supplied accredited boolean or caller-supplied next status.
6. Added the issuer accreditation panel reachable from the existing Profession Qualification Library. It displays the current status and append-only history, and exposes register/accredit/suspend/reinstate/revoke actions.
7. Added WorldStore state, SaveBundle validation and TurnSnapshot capture/restore. Legacy saves and snapshots that omit the registry remain compatible; null or malformed state fails closed. TurnSnapshot restore preserves the current registry when restoring a legacy snapshot without this field, but still validates that all issuer FactionIds exist in the restored world.
8. Any Faction with issuer-registry history, including a revoked issuer, is pinned against deletion. WorldStore country-graph replacement also rejects a world that would orphan a registered issuer Faction.

## Tests and verification
- tests/v520-profession-qualification-issuer-registry.test.mjs:
  - append-only lifecycle, legal/illegal transitions, idempotency and request conflict;
  - stable Faction identity, kind immutability and deletion-reference blocker;
  - suspended/revoked resolver rejection;
  - protagonist-only UI/service wiring and content-policy gate.
- tests/v520-profession-qualification-issuer-service.test.mjs:
  - protagonist identity and alive-state authorization;
  - GameCommand dispatch, expected revisions, readback;
  - command-journal failure and readback mismatch leave the registry unchanged.
- tests/v520-profession-qualification-issuer-snapshot.test.mjs:
  - legacy snapshot compatibility, empty/registered registry acceptance, null rejection and missing-Faction rejection.
- tests/v520-profession-qualification-issuer-save-bundle.test.mjs:
  - legacy and valid registry SaveBundle acceptance; missing-Faction and null registry fail closed.
- tests/v372-turn-archive-transaction.integration.test.mjs:
  - issuer registry mutation rolls back to exact prior append-only history, releases the transaction lock and creates no Undo entry.
- Run #1193 / 52060127001 passed **155/155** steps at the verified checkpoint above, with no failures or skipped steps. Full TypeScript check, production build, all four V520 tests, V372 rollback integration, V519 catalog snapshot closure, RES-06 persistence/UI/ownership gates and existing technique/NPC/dual-mode/persistence regressions passed.
- CI emitted PASS for issuer lifecycle/UI wiring, authoritative issuer mutation service, TurnSnapshot persistence and SaveBundle persistence.

## Preserved boundaries and remaining work
- Issuer IDs are stable existing FactionIds; the registry does not introduce parallel school, board, government or qualification entities.
- The protagonist-only registry administration is an authoring/administrative boundary, not a claim that autonomous NPC accreditation governance is complete.
- V520 does not issue, renew or revoke Character credentials. It provides the trusted issuer source/resolver only. The later credential service must use this resolver and must authenticate the issuing actor against the existing Faction controller/territorial authority rules; it must not accept an arbitrary issuer snapshot or accredited boolean.
- V475's assessment object remains a caller-shaped evidence snapshot until the next distinct assessment-ledger unit. Reviewer authority, assessment result provenance, and course/Book/practice evidence assembly remain separate; absent evidence stays UNKNOWN.
- No Profession eligibility, dual-mode, relationship SSOT, NPC action, world-content policy or existing game mechanic was weakened. Manual browser/IndexedDB acceptance is not claimed.

## Status
**CLOSED / CI_VERIFIED.** Do not recreate V520-01. The next distinct PRE-09 unit is V521-01: authoritative qualification assessment evidence and reviewer identity/authority. It must derive pass/fail from the immutable qualification assessment policy, validate reviewer identities and authority against existing world/organization rules, and remain separate from credential issuance.
