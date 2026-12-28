# PRE-09/V523-02 — Authoritative Qualification Credential Issuance Transaction

**Status:** CLOSED / CI_VERIFIED  
**Unit boundary:** Character-owned qualification credential issuance only. This unit does not close PRE-09.

## Purpose

Consume the read-only V523-01 qualification evidence resolver and issue a Character-owned credential only when the complete evidence set is currently eligible. Keep the existing V493 Character credential ledger authoritative; do not introduce a second credential store or accept evidence supplied by a caller.

## Implementation

- Added `services/professionQualificationCredentialService.ts` with `issueProfessionQualificationCredentialV1`.
- The public request contains only Character, Profession Definition, Qualification, trusted Issuer, credential and request identities. It has no evidence payload.
- The service verifies the living protagonist as the issuing actor, resolves evidence from current authoritative Character/World state through V523-01, and returns the resolver's `BLOCKED`, `UNKNOWN` or `CONFLICT` result without writing when eligibility is not established.
- The authoritative command is `character.profession-qualification.credential.issue`, executed through `executeAuthoritativeMutation` with the existing protected Character-ledger origin.
- Inside the command preflight, actor identity/liveness, world time and the full qualification evidence are re-read. Evidence is assembled from the existing Profession skill tree and Character skills, V511 Course receipts, V522 Book-study receipts and RES-06 physical Book binding history, V521 assessment records, V520 issuer registry, and V493 prerequisite credentials.
- Credential creation uses the existing V493 credential schema and append-only Character ledger. The command's durable idempotency result is followed by authoritative Character readback and ledger validation; cached replay is verified from the ledger rather than trusting a missing in-memory preparation.
- Conflicting reuse of a request ID is rejected. A previously issued matching request is returned idempotently; a revoked matching request is not silently reissued.

## Files

- `services/professionQualificationCredentialService.ts`
- `tests/v523-profession-qualification-credential-issuance.test.mjs`
- `domain/gameCommand.ts` — existing command type registration
- `stores/useCharacterStore.ts` — existing protected Character-ledger write boundary
- `package.json` and `.github/workflows/verify-pre-01-02-technique.yml` — test/build verification wiring

## Acceptance and verification

- Contract test rejects caller-supplied evidence and verifies resolver use, protagonist/liveness authority, authoritative transaction boundary, request idempotency, expected world version, cached replay readback and Character-ledger validation.
- Full TypeScript check passed.
- Production build passed.
- V523-01 resolver, V523-02 issuance, V522 Book-study ledger/persistence/player+NPC integration, RES-06 physical Book binding, PRE-04 dual-mode and PRE-11 transaction recovery, and existing technique/NPC/mode/persistence regression gates passed.
- GitHub Actions Run **#1276**: **163/163 steps successful; 0 failures; 0 skipped**.
- Exact tested HEAD: `fd132bc25a95d328119d024a32b1f42e8d80600e5c621bbbd595a3da84a4f2dd`.
- Run: https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52311535902

## Explicit non-claims / next boundary

- This unit does not add a player-facing issuance workflow or browser/IndexedDB end-to-end coverage.
- It does not implement credential revocation/renewal orchestration; V493's existing ledger-level revocation rules are not a substitute for a separately authorized service workflow.
- It does not fabricate Course attendance, Book study, practice hours, skill evidence, assessment outcomes or issuer accreditation.
- It does not close the remaining PRE-09 education chain: verified learning acquisition, instructor/teacher authority, Facility instance/access evidence, Tool possession/use evidence, NPC autonomous learning, and browser persistence recovery still require their own distinct evidence-backed units.
- Existing dual-mode behavior, relationship ownership, book inventory/consumption semantics and NPC WorldTick transaction ownership are unchanged. Browser/IndexedDB manual E2E is not claimed.
