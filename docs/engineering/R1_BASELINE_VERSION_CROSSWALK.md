# R1 baseline version crosswalk

## Frozen source baseline

- Archive label: `VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`
- SHA-256: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`
- `package.json`: `20.73.72+4`
- `VERSION`: `20.73.72.1`
- `domain/version.ts::APP_VERSION`: `20.73.72.1`
- Roadmap target: V20.72.0 through V20.80.0 expansion; roadmap stage is not encoded by npm build metadata.

## Interpretation

These are separate identifiers and must not be collapsed into one field:

1. Archive/candidate label identifies the supplied source package.
2. npm package version uses a three-component SemVer base plus numeric build metadata.
3. `VERSION` and `APP_VERSION` are the app-visible four-part game version and must match each other.
4. Roadmap stage and feature acceptance are tracked independently.
5. Baseline SHA-256 identifies the exact source bytes.

The older V20.73.72.1 audit note that mentioned package build `20.73.72+1` refers to an earlier artifact, not this R1 archive. The R1 source keeps the app-visible version at `20.73.72.1` and package build at `20.73.72+4`; no version file was silently rewritten.

## Test invariant

The V20.20 source-boundary test now verifies:
- `VERSION === APP_VERSION`;
- package SemVer base equals the first three numeric components of the app-visible version;
- package build metadata is a numeric identifier.

It intentionally does not assert string equality between the four-part game version and the npm package's SemVer/build-metadata representation.
