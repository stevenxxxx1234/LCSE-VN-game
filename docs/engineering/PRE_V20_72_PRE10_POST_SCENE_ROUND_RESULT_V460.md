# PRE-V20.72.0 / PRE-10 — V460 post-scene round result and AI hypothesis panel

## Starting checkpoint

Parent: `75fa8d9a62de6d5b5df57082bcf16728ca81e3205c65ca9e59a4d2f2be128f47` (V459 first-round scene and same-TurnTransaction receipt. V458 full CI #791 passed; the V459 compile and scene-transaction gates are independently enforced.)

## Implementation

- Adds an optional versioned round result to the existing round receipt; older saves/receipts without the field remain valid.
- Reads the exact scene by segment ID from StoryArchiveRepository's active generation. It does not depend on the bounded recent-story UI cache. ID, scene mode and content fingerprint must match the committed round receipt.
- Revalidates the protagonist-owned pending C-layer application, locked strategy/evaluation references, exact selected interviewer CharacterIds, living adult Character identities, active job openings, exact selected profession skill IDs/category/subcategory/tiers and current relationship directions.
- Computes interviewer→applicant and applicant→interviewer values from the existing RelationStore. Recomputes profession fit from the same selected C-layer skill IDs and applies the V457 direct/compensation threshold without changing the formula.
- Per-round pass/fail is based only on deterministic threshold output. It is explicitly a round result, not the final employment, membership, contract or hiring decision.
- AI receives the archived scene plus bounded profiles of the actual scene-target interviewers. It produces one possible-thought hypothesis per scene target, with verbatim scene evidence. The response is tagged `AI_HYPOTHESIS` and `non-authoritative-fictional-hypothesis`; it cannot write or claim authoritative NPC memory, personality, preference, relationship, employment or world state.
- Adds protagonist-only `faction.admission.interview.result.record`, optimistic source revalidation, idempotent request IDs, world-version guarding and result readback into the matching scene receipt.
- After scene commit the UI requests the asynchronous result. A durable retry button can recover if AI fails or the player reloads while waiting. The result UI clearly separates deterministic values from fictional AI hypotheses.

## Protected boundaries

No NPC mind/character state changes occur. V460 does not advance to another round, accept/reject the full C application, hire the player, create a contract, adjust salary, transfer item/cash, create equity or membership, or grant permissions. Existing C-layer reviewer authority remains the only hiring approval path.

## Verification

Adds `test:v460-player-interview-round-result-hypotheses` as a blocking CI step. Historical V450/V456/V459 command-sequence tests are synchronized with the newly registered result-record command.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; round continuation/stop choice, per-round strategy for rounds 2–7, terminal decision at round 7, offer settlement, salary negotiation, final C-layer hire approval and protagonist-only exceptional application remain subsequent PRE-10 units.


CI #797 TypeScript wiring repair: the round-context validator explicitly narrows the already-validated interviewer gender union, and the service imports the persisted `FactionAdmissionInterviewRoundResultV1` type. No runtime scoring, AI hypothesis or transaction semantics changed.
