# PRE-FIX-REL-11 — Windows Chromium technique-picker row selection evidence

- Date: 2027-01-01
- Unit: PRE-FIX-REL-11
- Evidence: Windows 2022 Chromium run `53154577502` passed initial template creation, actual opening generation, the ordinary story action, authoritative world advancement and archive recovery checks, and initial technique bootstrap. It then timed out in the combined playable E2E at the unified faction technique picker while trying to click `选择此定义`.
- Investigation: Windows run `53160046353` exposed the actual cause. The prior ordinary story action had `useGameStore.isLoading === false` while `isTurnTransactionActive() === true`; the UI correctly rejected the next interaction with `已有游戏行动正在执行，请等待当前行动结束`. The picker row was enabled but the game-level transaction gate prevented selection. This was an E2E sequencing race, not a defect in the picker or a reason to weaken the game interaction lock.
- Repair: the E2E now waits for both `!useGameStore.isLoading` and `!isTurnTransactionActive()` before entering the next UI workflow, includes transaction-idle state in the quiescence/stability checks, and verifies the canonical row is enabled and becomes selected before confirmation. The production interaction lock is preserved.
- Production application code unchanged. No technique identity/version, faction catalog, dual-mode, combat, relationship, content-policy, or save behavior changed.
- Diagnostic commits identified the idle-transaction race; the final transaction-aware test repair is committed as `f7386e6a05afbbd3e50c6e1b51f9ec70ae824d5b8d3c8354bcfb2bdc87d4f8f2`.
- Validation: pending new Windows browser diagnostics. This report does not claim PRE-stage acceptance.

- Diagnostic follow-up: Windows run `53159421268` on the role-based locator did not resolve the row button; the failure occurred before a click, indicating that the role locator was not a reliable way to identify the visible search-result text. The test now captures the exact text element, its nearest button (if any), ancestor markup, matching DOM elements/buttons and modal confirmation state, then clicks the visible text and requires the confirmation control to appear. Commit `21c492f7c12289baa1ea9e492ed27e4b66f7b4472ddbdbf511eca1b24a3d94a7`. This remains diagnostic, not a closed fix.

- Follow-up Windows run `53160503581` confirmed that the story-turn idle wait alone was insufficient: after selecting the test faction, faction technique-catalog canonicalization could itself still be inside an authoritative turn transaction. The E2E now also requires both the catalog references to be canonical and the faction-selection/catalog transaction to be idle before opening the unified picker. This preserves the game-wide lock and closes the second race window. Test commit `f57876d6dbeb300e6d3bee0760a386e2d13fe600793efecbe67b8373072c6728`. Fresh Windows verification pending.

- The faction-catalog quiescence predicate also requires `useGameStore.error` to be clear, so a blocked action cannot be mistaken for an idle/ready UI. Commit `38cad78976d50670e4947dadcac4756ccd49ab285a05bef2e5ab1e674fd9717c`.

- Windows run `53161292976` still showed the game-level busy error in the picker flow. Added an explicit idle/error-clear wait immediately after navigating to the 势力 tab and before selecting the faction, in addition to the existing post-selection catalog-idle wait. This isolates both UI transitions and prevents the second click from racing tab initialization. Test commit `0a431c22ac7a25aaf1832d700fdd6f588c2c0cfb3d39484d7778414dbe24f151`; fresh Windows run pending.
