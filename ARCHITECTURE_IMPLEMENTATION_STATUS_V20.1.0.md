# VN Simulator V20.1.0 — Architecture Implementation Status

This file is the iteration baseline for the next upgrade. It records implementation status, not a claim that the entire long-term architecture is finished.

## Architecture decisions now reflected in code

| Approved design | V20.1.0 implementation status |
|---|---|
| Canonical game state remains separate from AI output | Partial: existing stores remain authoritative; rollback snapshots capture major gameplay stores, but full Game Domain Kernel extraction is not yet done |
| AI returns candidate content rather than direct state authority | Partial: narrative provider paths now receive RuleProtocol prefix; existing merge/update code still requires a full command/proposal migration |
| LCSE controls structure/protocol/validation, not game math | Partial: protocol prefix is passed on story, interaction and cruise generation; no live LCSE service orchestration is integrated yet |
| Shared undo independent of story vs interaction mode | Implemented for `processPlayerAction`, relationship setup pre-mutation, and story cruise transaction flows |
| Mode-specific state participates in shared rollback | Implemented for `useEroticStatusStore.cards`, interaction targets, story targets and last interaction prompt; no adult generation logic was added |
| World snapshot / event journal / version concurrency | Partial: persisted turn snapshots and restoration markers added; full event-journal-backed world versioning and stale-command conflict checks remain future work |
| UI state separated from authoritative state | Partial: Zustand remains the current game state container and will need staged migration into query projections |
| World scheduler and NPC Simulation LOD | Not implemented |
| NPC cognitive memory layers | Not implemented |
| Game Domain Kernel modules | Not implemented as a complete independent layer; existing calculators and stores remain migration sources |
| SQLite transaction database | Not implemented; existing IndexedDB persistence remains |
| Unreal Engine client | Not implemented; current project remains React/Vite browser application |

## V20.1.0 rollback snapshot contract

The shared snapshot covers:
- game phase, full retained story history, world clock, start year and NPC update clock;
- all ECS character entities and protagonist pointer;
- inventory;
- world events, countries and cultivation system map;
- relation edges;
- journal goals, rumors and tracked goal;
- mode-status cards;
- interaction/story-interaction selections and last interaction prompt.

Explicitly excluded:
- API keys and model settings;
- static user media files and the media library;
- quick interaction button preferences;
- ephemeral video playback and continuous-play UI flags;
- transient blob URLs (portrait URLs are rebuilt from the media store).

The snapshot is captured before domain mutations in the shared action pipeline. On startup, after participating stores finish hydration, an interrupted pending/restoring turn is restored. The restore operation validates the entire snapshot structure before mutating stores.

## Current known limitations and follow-up risks

1. This is a multi-store recovery protocol, not a single physical cross-store database transaction. The durable `pending/restoring` marker supports recovery, but true ACID atomicity across all stores is not claimed.
2. Portrait media is stored separately. Rollback reconstructs portrait URLs from the media store; it cannot resurrect media files that some separate destructive operation has permanently deleted.
3. Manual state changes outside the shared action transaction pipeline are not automatically undoable. They should be classified as setup/configuration actions or wrapped in an application command transaction in later work.
4. `processPlayerAction` still has legacy action/adjudication paths and must be migrated gradually to typed `ActionProposal` → `GameCommand` execution.
5. The full `npm run typecheck` and `npm run build` were not verified in this environment because project dependencies are absent and npm registry access failed.

## Required checks before next release

- Install dependencies and pass `npm run typecheck`, `npm run build`, and `npm run test:turn-snapshot` on a network-enabled build host.
- Run browser/Windows smoke tests: new game, start year, normal story action, interaction action, cruise action, rollback each mode, rollback after a simulated interrupted turn, restart/new world, media library retained after new world.
- Add integration tests for store restoration, persistence restart recovery and concurrent action rejection.
- Continue migration toward a single command write boundary and domain-owned game state.
