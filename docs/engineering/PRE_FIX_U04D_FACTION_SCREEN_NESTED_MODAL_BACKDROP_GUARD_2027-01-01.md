# PRE-FIX-U04d — FactionScreen nested-modal backdrop propagation

- Date: 2027-01-01
- Owner: PRE-FIX-U04 (faction technique catalog / organization UI integration)
- Requirement mapping: PRE-R04, PRE-R05, PRE-R12; PRE72-007, PRE72-023, PRE72-024.
- Evidence: after PRE-FIX-U04c removed the mount-time busy-lock collision, Windows and Linux story-playable E2E reached the technique-library picker. Clicking a canonical technique row caused the entire FactionScreen to close, so the picker disappeared before selection could be confirmed.
- Root cause: the FactionScreen backdrop root called `onClose()` on every bubbled click. Several nested modal components (`TechniqueLibraryPanel`, `ProfessionDefinitionLibraryPanel`, `FactionOrganizationEditor`, and `CharacterScreen`) are rendered as siblings of the inner content wrapper, still beneath the backdrop root. Their interactions therefore bubbled to the backdrop and closed the entire FactionScreen.
- Repair: the outer backdrop now closes only when `event.target === event.currentTarget`. Clicks inside nested modal content no longer close the parent; clicking the actual backdrop still closes it. The existing inner content propagation stop remains unchanged.
- Regression: the existing `prestage-story-playable-e2e.mjs` opens FactionScreen, opens the nested unified technique library, selects a canonical row, confirms adding it and verifies the faction catalog. This is the direct regression path; fresh Windows and Linux browser runs are required.
- Protected behavior: no faction rules, membership, hiring, technique progression, dual-mode behavior, content policy, relationship model or save format changed.
- Validation: pending typecheck/build and fresh Linux/Windows browser acceptance. This report does not claim PRE-stage acceptance.

- Linux fast-preflight run `53165680674` reached the post-confirmation assertion, proving the nested picker now remained open through selection and confirmation. It then exposed a fixture collision: the target 青云宗 faction was pre-seeded with the same default technique definition that the test attempted to add, so the service correctly returned “already associated” rather than “added”. The target catalog is now seeded empty while the source 赤焰门 retains the definition; this makes the add-flow test exercise a real new association. Test commit `4621a498f4a5a61f75c55c4c0f84f0ff39159fd3c2a6880fda947e1923f6b250`.

- Follow-up run `53165988871` still timed out on the “已添加统一功法” success message after the target catalog was seeded empty. The test now captures the actual FactionScreen message, target/source offer references and selected definition if the add path does not report success, to determine whether canonicalization re-links the definition, the handler reports a service error, or the UI message differs. Test commit `b5a3270a25a9ecf4f77b873ffb26891201d0c4adec33a4f997ba00214f5d4613`.
