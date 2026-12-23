# Next Round Plan — V20.61.22

## Sole baseline

Use only `VN-Simulator-V20.61.21-Transaction-Rename-Boundary-Candidate.zip`. Verify its SHA-256, CRC, duplicate count, manifest and independent extraction before any edits. Re-read this round's handoff/audit documents and the four LCSE technical documents.

## Roadmap position

Remain in V20.61 Relation Graph authority preparation. Do not start V20.62 GoalContract runtime until relationship authority, real legacy-save compatibility and readback/recovery evidence meet the exit gates.

## Stop repeating completed work

- Do not repeat V289–V296 classification, scope, pair readback, pair atomicity, identity preconditions, reader-contract or rename differential work unless a new failing case is demonstrated.
- Do not refactor `domainEventJournal`, `turnTransaction`, Zustand Stores or IndexedDB persistence solely to create a test seam.
- Do not change the name-keyed `RelationEdge` schema or merge Character/Edge projections without authentic save fixtures and a separately accepted migration/rollback plan.

## Next meaningful work

1. If a real browser/IndexedDB-capable environment is available, exercise the existing production `idbStorage` path with controlled failures at journal write, snapshot commit marker, rollback status persistence and startup recovery. Record exact adapter and browser versions. If unavailable, skip runtime claims rather than simulate them.
2. Continue the M1 relationship authority gate only with authentic, user-provided or generated-from-real-format save fixtures that preserve provenance. Build a read-only before/after inventory and compatibility matrix; do not write migrations until conflicts, name reuse, purge, rename and directed-edge lineage can be resolved without guessing.
3. Shift implementation effort to a separate, well-scoped world-content expansion task from the roadmap only after identifying an existing gameplay/content surface that can be extended without touching protected mechanics. Prefer data/content additions over changing rule execution.
4. Run all existing `test:*` scripts after any approved change and on an independently extracted final ZIP.

## Protected boundaries

No changes to Story/Interaction/Cruise, affinity formulas/drift, first meeting, marriage/protagonist policy, Quick Gift/Goodwill, lifecycle, faction economy/payroll, item ownership, combat, AI prompts/adult-content policy or save schema without a separately reproduced defect and isolated acceptance. No Vite troubleshooting or browser-environment rebuild.

## Acceptance

- No repeated tests presented as new coverage.
- Any new production behavior is tied to a reproduced defect or explicit content requirement.
- Full regression suite, protected-file hash comparison, source diff, syntax diagnostics, ZIP CRC, manifest and SHA-256 are recorded.
- Real-browser, IndexedDB, authentic-save, full-project typecheck and AI limitations remain explicit.
