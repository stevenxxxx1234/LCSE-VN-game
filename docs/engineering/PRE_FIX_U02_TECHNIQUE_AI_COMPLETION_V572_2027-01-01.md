# PRE-FIX-U02 / V572 — Normalize female eligibility for dual-marked technique completion

- Owner: PRE-FIX-U02; follow-up to existing V555, not a new parallel engineering unit.
- Root invariant: `resolveTechniqueDefinitionMetadata` requires a dual-cultivation definition to be explicitly female-only and female-NPC-only; the existing editor save path already derives these flags from the dual marker.
- Defect: V555's AI preview path derived female-only only from the checkbox or erotic route. A dual marker/category could be active while the checkbox remained false, hiding the erotic action and producing a preview that later failed canonical import validation.
- Repair: derive female eligibility from the dual marker for single and batch candidates; expose erotic completion when the canonical dual branch implies female eligibility; use dual-cultivation examples for all dual-marked candidates, independent of story/erotic text route; set both UI flags on preview when dual is active.
- The route remains text-only and editable; numeric profiles, effect scopes, template identity and authoritative writes remain governed by the existing deterministic template/library path.
- Regression: V555 asserts single/batch normalization and the normalized erotic-route visibility.
- Acceptance: run targeted V555 and complete browser/CI validation before closing U02.
