# PRE-FIX-U01 / V559 — Exhaustive technique numeric template matrix

- Canonical owner: PRE-FIX-U01; no duplicate numeric-template engineering unit.
- Scope: PRE72-005 numeric effects, template modes/scopes, quality and potential-tier bounds.
- The existing deterministic rules are versioned separately: technique runtime ruleset V1 and effect schema V2.
- Expanded the existing V406 regression from representative examples to all 25 registered family variants across 12 potential tiers and 5 quality tiers (1,500 built definitions).
- Each matrix cell validates canonical template identity/version, allowed effect mode/scope, female-only/dual flags, exact numeric profile bounds, ratios, lifespan units and no combat leakage from dual-cultivation definitions.
- Added monotonic growth/combat progression checks over every tier at each quality.
- Added V400 immutable-definition/runtime-profile and V406 numeric-matrix tests to the aggregate npm test suite; they were previously present as scripts but not part of the aggregate acceptance chain.
- Full TypeScript/build and aggregate CI remain pending; runtime consumers and actual combat/cultivation application still require the remaining integration acceptance.
- Corrected the matrix's mental-damage fixtures to use the repository's canonical AbilityDamageMode union (energy) together with combatChannel='mental'. This preserves the distinct mental-resistance channel without introducing an unsupported damageMode enum value.
