# PRE-V20.72 CI regression fixture repair — V557

- Production code unchanged.
- Observed failing test: test:v215-foundation, faction academy study gate assertion.
- The test intended to prove that category-level requiresCultivation=true cannot be bypassed by a legacy offer.requiresCultivation=false flag, but its applicant had cultivation tier 1.
- The current deterministic academy rule correctly requires at least cultivation tier 1 for technique-category offers; tier 1 therefore satisfies the category gate even if the individual offer has a legacy false flag.
- Updated only the test fixture for this assertion to use cultivation tier 0. The assertion now tests the intended denial case while preserving the existing minimum-tier semantics for V2 techniques.
- No production game rules, learning thresholds, profession eligibility, or legacy compatibility behavior changed.