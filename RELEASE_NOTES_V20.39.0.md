# VN Simulator V20.39.0 Release Notes

## Baseline and non-negotiable compatibility boundary

- Code baseline: the verified `VN-Simulator-V20.37.0-Windows-Source-Install.zip` from Library.
- Baseline SHA-256: `3a7fe88232c117a123499955a324a7580a84d4d51f2fccb9f89238875b8c195a`.
- V20.38.0 is treated as a failed regression reference, not as the source baseline.
- The V20.37.0 two-mode interaction flow is retained. No changes were made to `services/actionHandler.ts`, `services/aiService.ts`, `services/dualModeValidator.ts`, `prompts/eroticInteractionRules.ts`, or `prompts/storyInteractionRules.ts`.
- Story-mode and erotic-mode UI submission handlers remain byte-identical to V20.37.0. The erotic action dispatch in `useInteractionStore.handleInteractionAction` remains byte-identical.

## 1. Female NPC portrait frame restoration

- Reviewed the earliest Library source archive V20.1.0.
- For female NPC detail panels only, restored two full-width portrait frames stacked vertically: upper-body portrait first, full-body portrait second.
- Uses the original portrait frame ratios (3:4 and 9:16), without the V20.38 `max-height` restrictions.
- Does not change protagonist or male NPC portrait layout, portrait assets, upload flow, or portrait-library assignment.

## 2. Erotic video playback

- Playback is downstream of an appended `StorySegment` marked `isInteractionSegment === true`.
- Merely selecting or deselecting a female NPC target does not trigger AI progression or media playback.
- Ordinary story segments do not start erotic media.
- The filename matcher counts Han-character overlap only; digits, Latin letters, and punctuation do not contribute.
- The first two selections in a playback session search for at least two matching Han characters and choose randomly from matching videos.
- If there is no match, playback immediately falls back to a random video from the entire collection.
- The third and subsequent selections do not perform filename matching; they choose from the full collection.
- Unplayed clips are preferred until the current collection has been exhausted; a one-video collection remains playable.
- With continuous play enabled, video `ended` advances to the next clip.
- “切换” changes only the media URL and does not dispatch story/erotic actions or advance narrative state.
- “结束” stops and closes the media session and clears the scene lock.
- The media session is isolated from character, relationship, inventory, economy, world-time, and story-history writes.

## 3. Faction admission standards

- Ported and reviewed the admission-policy implementation from V20.38 without porting its two-mode interaction gate.
- Editor supports gender, age mode (default/unlimited/minimum/maximum/range), minimum height, female-only charm and charm aptitude, cultivation/spirit realm tiers, six character aptitude gates, and seven elemental affinity aptitude gates.
- Female charm gates apply only when the faction is configured as female-only.
- Existing organization-type rules, cultivation/profession qualification rules, and application fees remain in force.
- The editor persists the policy through the existing organization transaction.
- Application checks use the authoritative `resolveFactionAdmission` rule before the transaction and re-read character/faction state for a second check inside the transaction.
- All configured custom gates are conjunctive; invalid policies fail closed.
- Legacy faction records without an admission policy continue using legacy/default organization rules.

## Validation

- Full `npm test`: PASS (44 test groups, including historical regression suites).
- Focused video tests: PASS (two-search cap, random fallback, third-and-later whole-library selection, no-repeat rotation, single-video collection).
- Focused faction tests: PASS (all admission criteria, validation, legacy profile behavior).
- UI source guards: PASS.
- V20.37 dual-mode preservation guards: PASS.
- TypeScript/TSX syntax scan: 161 files, 0 diagnostics.
- `npm run typecheck`: BLOCKED by missing `vite/client` type definitions in the environment.
- `npm run build`: BLOCKED because Vite dependencies/executable are unavailable; dependency installation did not complete within the execution window.
- Windows native launch and browser IndexedDB/multi-tab/crash-recovery E2E are not certified in this environment.

Package type: Windows source-install ZIP, not a standalone EXE.
