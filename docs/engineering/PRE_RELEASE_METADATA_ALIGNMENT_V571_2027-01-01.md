# PRE release metadata alignment — V571

- V220 P1 regression suite exposed a real release identity mismatch.
- Immutable PRE baseline package.json declared 20.73.72+4, while VERSION and domain/version.ts APP_VERSION both declared 20.73.72.1.
- Kept package.json as the release source of truth and aligned VERSION and APP_VERSION to 20.73.72+4.
- No production game mechanics or dependency metadata changed. The existing V220 assertion now checks the intended invariant.