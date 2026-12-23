# Temporary source archive drop

Upload only the exact R1 ZIP here when preparing the source import workflow.

Expected archive:
- VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip
- SHA-256: ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31

After uploading, run the GitHub Actions workflow **Import exact R1 source baseline** from the work/pre-v20.72.0-preparatory-r1 branch. It verifies the hash and creates a separate source/r1-v20.73.72.4 branch. The workflow removes the ZIP from the resulting source branch after import; it does not change main.

Do not upload API keys, save files, personal data or user-specific configuration. This folder is a temporary import handoff, not a permanent asset store.
