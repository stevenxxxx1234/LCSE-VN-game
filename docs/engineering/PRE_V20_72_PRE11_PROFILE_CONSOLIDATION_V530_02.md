PRE-11/V530-02 — Long-cruise AI profile consolidation readback

Date: 2026-12-30

Scope

Close the unverified profile-consolidation path in the existing PRE-11 360-day / 3,600-day Cruise integration. This extends tests/pre11-real-worldtick-cruise.integration.test.mjs; it does not add a parallel Cruise harness.

Source-path finding

services/actionHandler.ts::updateCharacterInfo performs a bounded evidence lookup before asking AI for a profile candidate. It reads the active archive manifest, retrieves at most eight archived scenes by stable CharacterId, combines bounded recent scenes, period summaries, NPC memories and activity-timeline evidence, then writes the proposed current profile through updateCharacterAuthoritatively and verifies the authoritative Character Store readback. Initial profile fields remain separate and are not overwritten.

The archive repository was dynamically imported inside this path. The long-cruise test bundles actionHandler.ts as CommonJS and externalizes the repository so its deterministic adapter can be injected. Native dynamic import bypassed the harness Module._load adapter, causing the archive lookup to return before fetchUpdatedCharacterInfo was reached. The observed 3,600-day run therefore logged aiProfileCalls: 0; it did not prove profile consolidation.

Change

- Make storyArchiveRepository an explicit static module dependency in actionHandler.ts.
- Keep the same repository APIs, evidence bounds, fail-closed archive error behavior, AI candidate semantics, authoritative mutation service, and readback contract.
- Extend the existing long-cruise test to require at least one AI profile call and a positive protagonist lastProfileUpdateAtHours readback after 3,600 daily ticks.
- Log the number of profile-updated characters and the protagonist cursor for future checkpoint diagnosis.

Deliberately unchanged

CHARACTER_PROFILE_POLICY_V1.annualPeriodHours remains 365 days while Cruise/GameScreen year input remains 360 days. The observed 360/365 discrepancy (nine annual summaries and no decade summary after 3,600 days) is explicitly not changed here; it needs a separate compatibility/policy decision and migration analysis. No calendar semantics or age/lifespan rules are silently rewritten.

Acceptance

- Existing 360-day run remains valid without forcing a solar-year summary.
- The 3,600-day run reaches the production AI profile candidate call.
- The protagonist profile cursor and current profile snapshot read back through the authoritative Character Store.
- Full PRE workflow completes under the 120-minute CI budget.

Status: IMPLEMENTED / CI_PENDING. Source/test commits: 3cd7a66 and b867778. Run #1439 (52650123516) is queued for this source and test state.