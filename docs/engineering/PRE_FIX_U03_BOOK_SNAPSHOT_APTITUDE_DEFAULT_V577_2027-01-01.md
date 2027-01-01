# PRE-FIX-U03 / V577 — Normalize default aptitude requirement in book snapshot validation

- Owner: PRE-FIX-U03/V576 follow-up.
- Evidence: CI run 53069008510 reached the newly added V552 end-to-end book snapshot assertion and failed at minimumAptitudeTier after the elementalAffinity normalization succeeded.
- Root cause: resolveBookAbility consistently supplies minimumAptitudeTier=1 when the optional field is absent; the canonical definition may omit the field. The strict validator compared 1 and undefined literally.
- Repair: normalize the definition-side value to minimumAptitudeTier ?? 1. Non-default requirements remain exact and unchanged.
- Regression: V552 asserts the resolved book's default aptitude requirement and validates the full immutable snapshot.
- No changes to character eligibility or progression rules.
