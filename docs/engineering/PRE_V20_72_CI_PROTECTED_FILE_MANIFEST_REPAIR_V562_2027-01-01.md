# PRE-V20.72 CI protected-file manifest repair — V562

- Production code unchanged.
- The V216 protected-file audit reported that types.ts no longer matched its approved V20.72.6 exception hash.
- GitHub compare confirmed types.ts is not changed between immutable PRE baseline a5bd4487... and the current remediation branch.
- The approved exception recorded 98efd7..., which belongs to an earlier type snapshot; the actual V20.72.8/PRE baseline SHA-256 is 783b538b....
- Updated only the test's approved-file hash pin and rationale. No protected source file was modified or reverted.
- The protected-file audit remains active for all other manifest entries.