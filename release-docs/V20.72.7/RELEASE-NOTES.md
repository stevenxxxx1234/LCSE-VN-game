# VN Simulator V20.72.7 — Root-Cause Closure

- Parent snapshot: `VN-Simulator-V20.72.6-Root-Cause-Fixes-and-Regression-Candidate.zip`
- Original baseline: `VN-Simulator-V20.72.5-Four-Root-Fixes-and-Regression-Reaudit-Candidate.zip`
- V20.72.5 SHA-256: `b7392ca91f3b5acb87d33669cff4be003e31989da914faac385e1d0ba9201675`
- V20.72.6 SHA-256: `29d1a6307161e7f16e619e3bb744637b2f00d014b7e35df403225eb90b37f54c`
- Version: `20.72.7`
- Save schema: `28` (unchanged)
- Game save contract schema: `30` (unchanged)

## Changes

1. Spirit progression ruleset V4: signed setup offset, v2-save compatibility migration, 48 cultivation tier/sub-tier boundaries, sequential current-spirit-based active-technique breakthrough bonuses, one authoritative player/NPC Character Store path.
2. Geography registration: template faction placement now uses the shared ancestry-aware, stable-ID resolver; generic root descriptions remain root registrations; unknown paths, cross-root mismatches and ambiguous sibling paths fail closed.
3. The V20.72.6 startup archive/reset path, V20.72.3 scene retention fix, five-round sentence-preserving narrative repair, setup controls, filtered bulk policies and dual-mode implementation are retained.

See `BASELINE-AND-CLOSURE-REPORT.md` for the six-item audit, compatibility notes and runtime boundaries. See `PROTECTED-FILE-HASHES.md` and `TEST-RESULTS.md` for independent verification data.
