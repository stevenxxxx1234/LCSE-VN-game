# VN Simulator V20.1.0

**Release type:** source upgrade package / first architecture-alignment iteration  
**Baseline:** VN Simulator V20 source archive  
**Scope:** shared cross-mode rollback foundation, transaction safety, and AI RuleProtocol consistency  
**Code changes:** yes  
**Adult content authoring:** none; this iteration does not create or edit adult prompts, text, images, video, or generation rules.

## What changed

### 1. Shared undo transaction across gameplay modes
- Added a persisted turn-history store and shared transaction service.
- A pre-action snapshot is captured before narrative, interaction, or story-cruise processing begins.
- Snapshots include the game clock and story history; all ECS character entities; inventory; world events, countries and cultivation mapping; relationship edges; journal goals and rumors; mode-status cards; interaction targets and the previous interaction prompt.
- The adult-mode status data is captured only as shared gameplay state for rollback consistency. No adult content-generation logic or content text was authored or revised.
- The last interaction prompt is now written only after the snapshot, so rollback restores its previous value.
- The video player and continuous-play flags remain transient UI state; media files and user preferences are not rolled back.

### 2. Safer transaction lifecycle
- Added a synchronous transaction reservation before asynchronous snapshot capture to prevent two concurrent actions from capturing the same pre-turn state.
- Supplied transaction IDs are validated before the operation proceeds.
- Failed restores retain a `restoring` marker and can be retried in-session or recovered on startup.
- Snapshot shape is validated in full before any live store is mutated.
- Undo history is bounded to the most recent 10 turns.
- Startup waits for participating stores to hydrate before attempting recovery of an interrupted action.
- Video object URLs are revoked when rollback hides the transient player, preventing stale blob URL leaks.

### 3. LCSE protocol alignment
- The normal story and interaction generation path now passes the generated RuleProtocol prefix into the AI provider call.
- Story-cruise generation now receives its own `mode=cruise` RuleProtocol prefix for both Gemini and OpenAI-compatible providers.
- Provider interfaces and adapters were updated together to keep their signatures aligned.

### 4. Additional consistency fixes
- Fixed the known missing third argument to `processPlayerAction` in the character lifecycle flow.
- Fixed the undefined template identity reference by using the template character's declared identity field.
- Corrected the postcheck protagonist lookup to use the current protagonist ID/name source rather than an absent `isProtagonist` field.
- Removed duplicate imports previously detected in `actionHandler.ts`.
- Fixed new-world reset ordering so the selected start year is not overwritten by the history reset.
- New-world/restart operations now reset world-scoped relationship and mode-status data in both branches.
- Interaction-store reset now clears per-world selections and playback state while preserving the user's media library and interaction preferences.

## Validation performed

| Check | Result | Notes |
|---|---|---|
| Rollback snapshot contract tests | PASS | 3 modes, 7 malformed-snapshot cases, latest-committed selection and retention behavior |
| TypeScript/TSX syntax transpilation | PASS | 82 `.ts` / `.tsx` source files, 0 syntax diagnostics, using installed global TypeScript 5.8.3 |
| Isolated strict type-check of snapshot contract | PASS | `turnSnapshotContract.ts` and `types.ts` |
| Full project typecheck | BLOCKED | Dependencies are absent; global `tsc` stops because `vite/client` type definitions are not installed |
| npm dependency installation | BLOCKED | npm registry DNS/network access failed in the build environment; no `node_modules` or lockfile exists in the supplied archive |
| Vite production build | NOT RUN | Cannot be honestly validated without installing project dependencies |
| Windows desktop runtime test | NOT RUN | No Windows runtime / installed dependency tree available in this environment |

## Important release limitation

This ZIP is a **complete source installation package**, not a precompiled standalone Windows `.exe` installer. On a Windows PC, install Node.js 18+ LTS, extract the ZIP, and run `start.bat`. The launcher installs npm dependencies on first start and opens the local game in a browser. The first install therefore requires network access to the npm registry.

The original V20 is preserved separately. This release does not claim that all gameplay systems in the approved P0–P8 roadmap are now complete. Combat, cultivation progression, equipment, careers, assets/economy, and full dynamic-world simulation remain future iterations in the approved roadmap.

## Next iteration baseline

Before V20.2.0, compare the current source and this release against:
1. `游戏内容完整优化表.docx`
2. `动态世界游戏系统架构设计方案.docx`
3. `V20.1.0` source archive and `ARCHITECTURE_IMPLEMENTATION_STATUS_V20.1.0.md`

Prioritize complete build/runtime verification, then proceed with the next approved Game Domain Kernel slice. Do not treat an unimplemented subsystem as complete merely because its data structure or panel exists.
