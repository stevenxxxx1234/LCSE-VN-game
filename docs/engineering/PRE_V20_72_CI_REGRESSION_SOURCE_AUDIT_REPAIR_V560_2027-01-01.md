# PRE-V20.72 CI source-audit repair — V560

- Production code unchanged.
- Observed failing test: test:v216-source-audit, the source assertion for the world clock's authoritative command boundary.
- The production API now accepts an options object containing both the ordinary command ID and optional dual-cultivation scene context, then routes the clock mutation through executeAuthoritativeMutation.
- The old assertion hard-coded the earlier single-field options type and rejected the expanded API even though the authoritative transaction boundary remains in place.
- Updated the source assertion to accept the expanded options object while continuing to require the same authoritative transaction coordinator.
- No world-clock mutation, tick sequencing, transaction snapshot, recovery, or dual-mode behavior changed.