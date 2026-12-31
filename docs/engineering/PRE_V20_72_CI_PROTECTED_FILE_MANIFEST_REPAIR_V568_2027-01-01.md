# PRE-V20.72 CI protected-file manifest repair — V568

- Production code unchanged.
- The V217 mode-dialog source audit contained a second copy of the stale approved types.ts digest (98efd7...).
- The actual immutable PRE baseline digest is 783b538b..., and compare confirms types.ts is unchanged between the protected baseline and current remediation branch.
- Updated only the test's approved-file digest pin. V216 and V217 protected-file audits now use the same verified baseline digest.