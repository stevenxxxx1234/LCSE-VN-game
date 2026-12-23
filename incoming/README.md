# Temporary source archive drop

Upload only the exact R1 ZIP here when preparing the source import workflow.

Expected archive:
- VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip
- SHA-256: ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31

Commit the upload to the work/pre-v20.72.0-preparatory-r1 branch. The GitHub Actions workflow **Import exact R1 source baseline** triggers automatically on that incoming/*.zip push (manual dispatch is also configured where available). It verifies the hash and creates a separate source/r1-v20.73.72.4 branch. The ZIP is removed from the resulting source branch tree, but remains in the upload commit's history on the work branch; main is not changed.

Do not upload API keys, save files, personal data or user-specific configuration. This folder is a temporary import handoff, not a permanent asset store.
